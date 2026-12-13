import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {pool,withTransaction} from '../database/pool.js';
import {AppError} from '../utils/AppError.js';
import {writeAuditLog} from './audit.service.js';
import {invalidatePlaceBoundsCache} from './place.service.js';

export const SOURCE='trohoalac';
export const ORIGIN='https://tro.dothihoalac.vn';
export const MAX_BYTES=1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO=/^https:\/\/tro\.dothihoalac\.vn\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;
const KEY=/^hs_live_[A-Za-z0-9_-]{32,200}$/;
const sha=value=>createHash('sha256').update(value).digest('hex');
const bad=()=>new AppError('Invalid HM9 snapshot.',400);
const denied=()=>new AppError('HM9 write key required.',401);
const conflict=()=>new AppError('Snapshot expired, future-dated or superseded.',409);
const plain=max=>z.string().min(1).max(max).refine(s=>s.trim().length>0&&!/[\u0000-\u001f\u007f<>]/.test(s)&&!/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\+?84|0)(?:[ .-]*\d){9,10}\b)/i.test(s));
const number=z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER);
const timestamp=z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/).refine(s=>Number.isFinite(Date.parse(s)));
const itemSchema=z.object({
 external_id:z.string().regex(UUID),facility_id:z.string().regex(UUID),title:plain(200),area:plain(120),room_type:plain(100).nullable(),
 offer_kind:z.enum(['rent','transfer','roommate','bed']),
 latitude:z.number().finite().min(-90).max(90),longitude:z.number().finite().min(-180).max(180),
 price_vnd:number.nullable(),area_m2:number.nullable(),
 status:z.enum(['available','upcoming','unknown']),available_rooms:number,available_spots:number,
 images:z.array(z.string().regex(PHOTO).refine(s=>s.startsWith(ORIGIN+'/media/'))).max(5),
 detail_url:z.string().max(150),updated_at:timestamp
}).strict().superRefine((i,ctx)=>{
 if(i.detail_url!==ORIGIN+'/#/room/'+i.external_id)ctx.addIssue({code:'custom',path:['detail_url'],message:'Invalid detail URL'});
 if((i.status!=='available'&&(i.available_rooms!==0||i.available_spots!==0))||
 ((i.offer_kind==='roommate'||i.offer_kind==='bed')&&i.available_rooms!==0)||
 ((i.offer_kind==='rent'||i.offer_kind==='transfer')&&i.available_spots!==0))ctx.addIssue({code:'custom',path:['available_rooms'],message:'Invalid availability'});
 if(!Number.isSafeInteger(i.available_rooms)||!Number.isSafeInteger(i.available_spots))ctx.addIssue({code:'custom',path:['available_rooms'],message:'Counts must be integers'});
});
const schema=z.object({schema_version:z.literal(1),source:z.literal(SOURCE),generated_at:timestamp,expires_at:timestamp,items:z.array(itemSchema).max(500),snapshot_id:z.string().regex(/^[0-9a-f]{64}$/)}).strict();

export function validateTroSnapshot(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Buffer.byteLength(JSON.stringify(input))>MAX_BYTES)throw bad();
 const parsed=schema.safeParse(input);
 if(!parsed.success)throw bad();
 const data=parsed.data,{snapshot_id,...payload}=input;
 // Producer signs JSON.stringify(payload), including the original item field order.
 if(sha(JSON.stringify(payload))!==snapshot_id)throw bad();
 if(new Set(data.items.map(i=>i.external_id.toLowerCase())).size!==data.items.length)throw bad();
 const generated=Date.parse(data.generated_at),expires=Date.parse(data.expires_at);
 if(new Date(generated).toISOString()!==data.generated_at||new Date(expires).toISOString()!==data.expires_at||expires-generated!==900000)throw bad();
 return data;
}
function keyMatches(raw,row){
 return typeof raw==='string'&&KEY.test(raw)&&row&&!row.revoked_at&&
  timingSafeEqual(Buffer.from(sha(raw),'hex'),Buffer.from(row.key_hash,'hex'));
}
export async function authenticateTroKey(raw,db=pool){
 if(typeof raw!=='string'||!KEY.test(raw))throw denied();
 const {rows:[row]}=await db.query('SELECT key_hash,revoked_at FROM trohoalac_sync_keys WHERE source=$1',[SOURCE]);
 if(!keyMatches(raw,row))throw denied();
}
async function lockState(db){
 const {rows:[row]}=await db.query('SELECT * FROM trohoalac_sync_state WHERE source=$1 FOR UPDATE',[SOURCE]);
 if(!row)throw new AppError('HM9 migration required.',503);
 return row;
}
const ack=data=>({source:SOURCE,snapshot_id:data.snapshot_id,active_count:data.items.length});
export async function applyTroSnapshotInTransaction(raw,input,db){
 const data=validateTroSnapshot(input),state=await lockState(db);
 // Recheck after locking, so rotation/revocation and publishing serialize.
 await authenticateTroKey(raw,db);
 const {rows:[clock]}=await db.query('SELECT clock_timestamp() AS now');
 const now=new Date(clock.now).getTime(),generated=Date.parse(data.generated_at),expires=Date.parse(data.expires_at);
 if(generated>now||expires<=now)throw conflict();
 const last=state.generated_at?new Date(state.generated_at).getTime():null;
 if(last!==null&&generated<=last){
  if(generated===last&&state.snapshot_id===data.snapshot_id){
   // Exact retry is idempotent, never renews expiry.
   return ack(data);
  }
  throw conflict();
 }
 await db.query(`INSERT INTO trohoalac_rentals(source,external_id,facility_id,title,area,room_type,offer_kind,location,price_vnd,area_m2,status,available_rooms,available_spots,images,detail_url,updated_at,expires_at,active)
 SELECT $1,x.external_id,x.facility_id,x.title,x.area,x.room_type,x.offer_kind,ST_SetSRID(ST_MakePoint(x.longitude,x.latitude),4326),x.price_vnd,x.area_m2,x.status,x.available_rooms,x.available_spots,x.images,x.detail_url,x.updated_at,$3::timestamptz,true
 FROM jsonb_to_recordset($2::jsonb) AS x(external_id uuid,facility_id uuid,title text,area text,room_type text,offer_kind text,longitude float8,latitude float8,price_vnd numeric,area_m2 numeric,status text,available_rooms numeric,available_spots numeric,images jsonb,detail_url text,updated_at timestamptz)
 ON CONFLICT(source,external_id) DO UPDATE SET facility_id=EXCLUDED.facility_id,title=EXCLUDED.title,area=EXCLUDED.area,room_type=EXCLUDED.room_type,offer_kind=EXCLUDED.offer_kind,location=EXCLUDED.location,price_vnd=EXCLUDED.price_vnd,area_m2=EXCLUDED.area_m2,status=EXCLUDED.status,available_rooms=EXCLUDED.available_rooms,available_spots=EXCLUDED.available_spots,images=EXCLUDED.images,detail_url=EXCLUDED.detail_url,updated_at=EXCLUDED.updated_at,expires_at=EXCLUDED.expires_at,active=true`,[SOURCE,JSON.stringify(data.items),data.expires_at]);
 await db.query('UPDATE trohoalac_rentals SET active=false WHERE source=$1 AND active AND NOT (external_id=ANY($2::uuid[]))',[SOURCE,data.items.map(i=>i.external_id)]);
 await db.query('UPDATE trohoalac_sync_state SET generated_at=$2,expires_at=$3,snapshot_id=$4,active_count=$5 WHERE source=$1',[SOURCE,data.generated_at,data.expires_at,data.snapshot_id,data.items.length]);
 await db.query('UPDATE trohoalac_sync_keys SET last_used_at=clock_timestamp() WHERE source=$1',[SOURCE]);
 return ack(data);
}
export async function applyTroSnapshot(raw,input){
 const result=await withTransaction(db=>applyTroSnapshotInTransaction(raw,input,db));
 invalidatePlaceBoundsCache();
 return result;
}
export async function troSyncStatus(db=pool){
 const {rows:[row]}=await db.query(`SELECT s.generated_at,s.expires_at,s.snapshot_id,s.active_count,k.last4,k.created_at,k.revoked_at,k.last_used_at,
 CASE WHEN s.expires_at>now() THEN s.active_count ELSE 0 END AS visible_count
 FROM trohoalac_sync_state s LEFT JOIN trohoalac_sync_keys k USING(source) WHERE s.source=$1`,[SOURCE]);
 if(!row)throw new AppError('HM9 migration required.',503);
 return {source:SOURCE,keyActive:Boolean(row.last4&&!row.revoked_at),last4:row.last4||null,createdAt:row.created_at||null,revokedAt:row.revoked_at||null,lastUsedAt:row.last_used_at||null,generatedAt:row.generated_at,expiresAt:row.expires_at,snapshotId:row.snapshot_id,activeCount:Number(row.visible_count),lastSnapshotCount:Number(row.active_count)};
}
export async function issueTroKeyInTransaction(actor,db){
 await lockState(db);
 const key='hs_live_'+randomBytes(32).toString('base64url'),last4=key.slice(-4);
 await db.query(`INSERT INTO trohoalac_sync_keys(source,key_hash,last4) VALUES($1,$2,$3)
 ON CONFLICT(source) DO UPDATE SET key_hash=EXCLUDED.key_hash,last4=EXCLUDED.last4,created_at=clock_timestamp(),revoked_at=NULL,last_used_at=NULL`,[SOURCE,sha(key),last4]);
 await writeAuditLog({client:db,actorUserId:actor,action:'HM9_KEY_ROTATE',entityType:'INTEGRATION',entityId:SOURCE,metadata:{last4}});
 return {key,last4,source:SOURCE};
}
export function issueTroKey(actor){return withTransaction(db=>issueTroKeyInTransaction(actor,db));}
export async function revokeTroKeyInTransaction(actor,db){
 await lockState(db);
 await db.query('UPDATE trohoalac_sync_keys SET revoked_at=COALESCE(revoked_at,clock_timestamp()) WHERE source=$1',[SOURCE]);
 await writeAuditLog({client:db,actorUserId:actor,action:'HM9_KEY_REVOKE',entityType:'INTEGRATION',entityId:SOURCE,metadata:{}});
 return {source:SOURCE,revoked:true};
}
export function revokeTroKey(actor){return withTransaction(db=>revokeTroKeyInTransaction(actor,db));}
