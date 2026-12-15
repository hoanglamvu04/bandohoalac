import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {z} from 'zod';
import {pool,withTransaction} from '../database/pool.js';
import {isInsideServiceCoverage,serviceZoneForPoint} from '../config/mapCoverage.js';
import {AppError} from '../utils/AppError.js';
import {createPlace,addPlaceImageAssets} from './place.service.js';
import {capturePlaceSnapshot,recordPlaceRevision} from './placeRevision.service.js';
import {writeAuditLog} from './audit.service.js';
import {localProfileOptions,validateLocalProfile,saveLocalProfileInTransaction} from './localPlaceProfile.service.js';

export const AI_IMPORT_MAX_ROWS=100,AI_IMPORT_MAX_BYTES=512*1024;
const CATEGORIES=['an-uong','cafe','sieu-thi','truong-hoc','y-te','co-quan','ngan-hang-atm','nhien-lieu-sac','giao-thong','dich-vu','the-thao','check-in','trai-nghiem','khu-du-lich','villa','homestay'];
const evidenceFields=['name','coordinates','address','commune','phone','website','facebook','openingHours','description','priceLevel','localProfile'];
const error=(msg,status=400)=>new AppError(msg,status);
const text=(n,min=1)=>z.string().trim().min(min).max(n).refine(v=>!/[<>\u0000-\u001f\u007f]/.test(v),'Chỉ dùng văn bản thuần.');
const nullable=n=>text(n).nullable().optional().default(null);
const hostMatches=(host,base)=>host===base||host.endsWith('.'+base);
function restrictedHost(host){
 return /(^|\.)google\.[a-z.]+$/.test(host)||['goo.gl','gstatic.com','googleusercontent.com','googleapis.com','openstreetmap.org','osm.org'].some(base=>hostMatches(host,base));
}
// URLs are evidence only. No requests, embeds, image tags or proxy fetches.
function cleanUrl(raw){
 if(raw==null)return null;
 let url;try{url=new URL(raw);}catch{throw error('URL nguồn không hợp lệ.');}
 const host=url.hostname.toLowerCase().replace(/\.$/,'');
 if(url.protocol!=='https:'||url.username||url.password||url.port||isIP(host.replace(/^\[|\]$/g,''))||!host.includes('.')||/\.(local|internal|localhost|test|invalid|example)$/.test(host))throw error('Chỉ nhận URL HTTPS công khai, không chứa thông tin đăng nhập.');
 url.search='';url.hash='';
 if(url.href.length>1000)throw error('URL nguồn quá dài.');
 return url.href;
}
const url=z.string().max(2000).nullable().optional().default(null);
const sourceSchema=z.object({
 kind:z.enum(['REFERENCE_ONLY','FIELD_SURVEY','BUSINESS_PROVIDED','AUTHORIZED_PUBLIC_SOURCE']),
 url,permissionRef:nullable(240),fields:z.array(z.enum(evidenceFields)).max(evidenceFields.length).optional().default([])
}).strict();
const imageSchema=z.object({url,rights:z.enum(['UNKNOWN','SELF_CREATED','OWNER_PERMISSION','LICENSED']).optional().default('UNKNOWN'),permissionRef:nullable(240)}).strict();
const rowSchema=z.object({
 name:text(160,2),categorySlug:z.enum(CATEGORIES).nullable().optional().default(null),
 subtype:nullable(40),address:nullable(300),commune:nullable(120),
 lat:z.number().finite().min(-90).max(90).nullable().optional().default(null),
 lng:z.number().finite().min(-180).max(180).nullable().optional().default(null),
 phone:nullable(30),website:url,facebook:url,openingHours:nullable(120),description:nullable(2000),priceLevel:nullable(120),
 referenceUrl:url,sources:z.array(sourceSchema).max(8).optional().default([]),
 images:z.array(imageSchema).max(10).optional().default([]),
 observedOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
 localProfile:z.unknown().nullable().optional().default(null),
 verificationStatus:z.literal('UNVERIFIED').optional().default('UNVERIFIED'),
 status:z.literal('PENDING').optional().default('PENDING')
}).strict();
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
const coords=p=>p.lat!==null&&p.lng!==null;
const fingerprint=p=>createHash('sha256').update(JSON.stringify([fold(p.name),coords(p)?[p.lat.toFixed(5),p.lng.toFixed(5)]:[fold(p.address),p.referenceUrl||'']])).digest('hex');
const idOf=id=>{const s=String(id);if(!/^[1-9]\d{0,14}$/.test(s))throw error('Mã hồ sơ không hợp lệ.');return s;};
export function normalizeAiPlace(input){
 const parsed=rowSchema.safeParse(input);
 if(!parsed.success)throw error('Sai định dạng: '+parsed.error.issues.slice(0,5).map(i=>i.path.join('.')||'hồ sơ').join(', '));
 const p=parsed.data;
 if((p.lat===null)!==(p.lng===null))throw error('Tọa độ phải gồm cả lat và lng hoặc cả hai là null.');
 for(const key of ['referenceUrl','website','facebook'])p[key]=cleanUrl(p[key]);
 if(p.phone&&!/^\+?[0-9 ()-]{7,30}$/.test(p.phone))throw error('Số điện thoại cơ sở không hợp lệ.');
 if(p.observedOn){
  const d=new Date(p.observedOn+'T00:00:00Z'),today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==p.observedOn||p.observedOn<'1900-01-01'||p.observedOn>today)throw error('Ngày ghi nhận không hợp lệ.');
 }
 p.sources=p.sources.map(s=>{
  const u=cleanUrl(s.url);
  if(s.kind!=='REFERENCE_ONLY'){
   if(!s.permissionRef||!s.fields.length||(s.kind==='AUTHORIZED_PUBLIC_SOURCE'&&!u))throw error('Nguồn sử dụng cần căn cứ quyền, trường dữ liệu và URL nếu là nguồn công khai.');
   if(u&&restrictedHost(new URL(u).hostname))throw error('Google/OSM chỉ được lưu tham khảo trong luồng này; cần nguồn độc lập có quyền sử dụng.');
  }
  return {...s,url:u,fields:[...new Set(s.fields)]};
 });
 p.images=p.images.map(i=>{
  const u=cleanUrl(i.url);
  if(!u)throw error('Ảnh tham khảo cần URL.');
  if(i.rights!=='UNKNOWN'&&(!i.permissionRef||restrictedHost(new URL(u).hostname)))throw error('Không xác nhận quyền ảnh Google/OSM hoặc ảnh thiếu căn cứ.');
  return {...i,url:u};
 });
 const options=localProfileOptions(p.categorySlug);
 if(p.subtype&&!options?.subtypes.some(s=>s.value===p.subtype))throw error('Danh mục con không hợp lệ.');
 if(p.localProfile!==null){
  p.localProfile=validateLocalProfile(p.categorySlug,p.localProfile);
  if(p.localProfile.subtype!==p.subtype||p.localProfile.observedOn!==p.observedOn)throw error('Danh mục con/ngày hồ sơ chuyên sâu phải khớp hồ sơ chính.');
 }
 if(Buffer.byteLength(JSON.stringify(p))>60000)throw error('Hồ sơ quá lớn.');
 return p;
}
export function aiPlaceIssues(p){
 const issues=[];
 if(!p.categorySlug)issues.push('MISSING_CATEGORY');
 if(!coords(p))issues.push('MISSING_COORDINATES');
 else if(!isInsideServiceCoverage(p.lng,p.lat))issues.push('OUTSIDE_COVERAGE');
 if(!p.observedOn)issues.push('MISSING_OBSERVATION_DATE');
 const usable=p.sources.filter(s=>s.kind!=='REFERENCE_ONLY');
 const covered=new Set(usable.flatMap(s=>s.fields));
 const required=['name','coordinates',...['address','commune','phone','website','facebook','openingHours','description','priceLevel','localProfile'].filter(k=>p[k]!==null)];
 const missing=required.filter(f=>!covered.has(f));
 if(missing.length)issues.push('MISSING_EVIDENCE');
 if(p.localProfile&&!usable.some(s=>s.kind===p.localProfile.source&&s.fields.includes('localProfile')))issues.push('PROFILE_SOURCE_MISMATCH');
 return {issues,missingEvidence:missing};
}
function batchRows(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||input.schemaVersion!==1||Object.keys(input).some(k=>!['schemaVersion','places'].includes(k))||!Array.isArray(input.places)||input.places.length<1||input.places.length>AI_IMPORT_MAX_ROWS||Buffer.byteLength(JSON.stringify(input))>AI_IMPORT_MAX_BYTES)throw error('Cần schemaVersion:1, places từ 1–100 hồ sơ; tối đa 512 KiB.');
 return input.places;
}
async function matches(p,db,exclude=null){
 const key=fold(p.name);
 const results=[];
 if(coords(p)){
  const {rows}=await db.query(`SELECT p.id,p.name,p.status,ST_Distance(p.location::geography,o.pt::geography) AS distance
   FROM places p CROSS JOIN (SELECT ST_SetSRID(ST_MakePoint($1,$2),4326) AS pt)o
   WHERE p.status IN ('PENDING','PUBLISHED') AND p.location && ST_Expand(o.pt,0.003)
     AND ST_DWithin(p.location::geography,o.pt::geography,150)
   ORDER BY distance,p.id LIMIT 100`,[p.lng,p.lat]);
  const tokens=new Set(key.split(' '));
  for(const r of rows){
   const other=new Set(fold(r.name).split(' '));const common=[...tokens].filter(t=>other.has(t)).length;
   const sim=2*common/(tokens.size+other.size);
   if(fold(r.name)===key||(sim>=0.84&&Number(r.distance)<=70))
    results.push({kind:'PLACE',id:String(r.id),name:r.name,status:r.status,distanceMeters:Math.round(Number(r.distance))});
  }
  const {rows:imports}=await db.query(`SELECT id,name,import_status,ST_Distance(location::geography,o.pt::geography) AS distance
   FROM imported_places CROSS JOIN(SELECT ST_SetSRID(ST_MakePoint($1,$2),4326) AS pt)o
   WHERE import_status IN ('NEW','REVIEW','DUPLICATE') AND mapped_category_slug IS DISTINCT FROM 'bat-dong-san'
   AND location && ST_Expand(o.pt,0.003) AND ST_DWithin(location::geography,o.pt::geography,100)
   ORDER BY distance,id LIMIT 100`,[p.lng,p.lat]);
  for(const r of imports)if(fold(r.name)===key)results.push({kind:'SOURCE_QUEUE',id:String(r.id),name:r.name,status:r.import_status,distanceMeters:Math.round(Number(r.distance))});
 }
 const {rows}=await db.query(`SELECT id,COALESCE(reviewed_data,data)->>'name' AS name,status FROM ai_place_intakes WHERE name_key=$1 AND status='REVIEW'
  AND ($2::bigint IS NULL OR id<>$2::bigint)
  AND (location IS NULL OR $3::float8 IS NULL OR ST_DWithin(location::geography,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,150))
  ORDER BY id DESC LIMIT 12`,[key,exclude,p.lng,p.lat]);
 for(const r of rows)results.push({kind:'AI_QUEUE',id:String(r.id),name:r.name,status:r.status,distanceMeters:null});
 return results.slice(0,15);
}
async function inspectRow(p,db,exclude=null){
 const assessment=aiPlaceIssues(p);
 if(p.categorySlug&&!(await db.query('SELECT 1 FROM categories WHERE slug=$1',[p.categorySlug])).rowCount)assessment.issues.push('MISSING_CATEGORY');
 const duplicates=await matches(p,db,exclude);
 if(duplicates.length)assessment.issues.push('POSSIBLE_DUPLICATE');
 const zone=coords(p)?serviceZoneForPoint(p.lng,p.lat):null;
 return {...assessment,matches:duplicates,zone:zone?{id:zone.id,name:zone.name}:null};
}
export async function previewAiPlaces(input,db=pool){
 const records=batchRows(input),seen=new Set(),rows=[];
 for(let index=0;index<records.length;index++){
  let p;try{p=normalizeAiPlace(records[index]);}catch(e){if(!e.isOperational)throw e;rows.push({index,valid:false,error:e.message});continue;}
  const key=fingerprint(p),duplicateInBatch=seen.has(key);seen.add(key);
  const existing=(await db.query('SELECT id,status FROM ai_place_intakes WHERE fingerprint=$1',[key])).rows[0];
  rows.push({index,valid:true,name:p.name,alreadyStaged:Boolean(existing||duplicateInBatch),existingId:existing?String(existing.id):null,...await inspectRow(p,db)});
 }
 return {rows,validCount:rows.filter(r=>r.valid).length,newCount:rows.filter(r=>r.valid&&!r.alreadyStaged).length};
}
export async function stageAiPlacesInTransaction(input,actor,db){
 const records=batchRows(input);
 // Shared POI approval lock; no writes into existing public/source rows.
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const rows=[];
 for(let index=0;index<records.length;index++){
  let p;try{p=normalizeAiPlace(records[index]);}catch(e){if(!e.isOperational)throw e;rows.push({index,status:'INVALID',error:e.message});continue;}
  const key=fingerprint(p);
  const {rows:[row]}=await db.query(`INSERT INTO ai_place_intakes(fingerprint,data,name_key,location,created_by)
   VALUES($1,$2::jsonb,$3,CASE WHEN $4::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($4,$5),4326) END,$6)
   ON CONFLICT(fingerprint) DO NOTHING RETURNING id`,[key,JSON.stringify(p),fold(p.name),p.lng,p.lat,actor]);
  const existing=row|| (await db.query('SELECT id FROM ai_place_intakes WHERE fingerprint=$1',[key])).rows[0];
  rows.push({index,id:String(existing.id),name:p.name,status:row?'STAGED':'EXISTS'});
 }
 const stagedCount=rows.filter(r=>r.status==='STAGED').length;
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_STAGE',entityType:'AI_PLACE_INTAKE',metadata:{received:records.length,stagedCount,existingCount:rows.filter(r=>r.status==='EXISTS').length,invalidCount:rows.filter(r=>r.status==='INVALID').length}});
 return {rows,stagedCount};
}
export const stageAiPlaces=(input,actor)=>withTransaction(db=>stageAiPlacesInTransaction(input,actor,db));
export const aiIntakeVersion=r=>createHash('sha256').update(JSON.stringify([String(r.id),r.status,r.reviewed_data||r.data,r.reviewed_at||null])).digest('hex');
export function assertAiIntakeVersion(row,version){
 if(version==null&&!row.reviewed_data)return; // V1/V2 unsaved intake compatibility.
 if(typeof version!=='string'||version!==aiIntakeVersion(row))throw error('Hồ sơ đã thay đổi. Làm mới hàng chờ trước khi tiếp tục.',409);
}
export function mapAiIntake(r){return {id:String(r.id),data:r.data,reviewedData:r.reviewed_data||null,dataVersion:aiIntakeVersion(r),status:r.status,placeId:r.place_id?String(r.place_id):null,placeStatus:r.place_status||null,enrichedPlaceId:r.enriched_place_id?String(r.enriched_place_id):null,enrichedFields:r.enriched_fields||[],createdAt:r.created_at,reviewedAt:r.reviewed_at};}
export async function listAiPlaces({status='REVIEW',offset=0}={},db=pool){
 if(!['ALL','REVIEW','DRAFT_CREATED','REJECTED','ENRICHED','ROLLED_BACK'].includes(status)||!/^\d{1,8}$/.test(String(offset)))throw error('Bộ lọc không hợp lệ.');
 const {rows}=await db.query(`SELECT a.*,p.status AS place_status FROM ai_place_intakes a LEFT JOIN places p ON p.id=a.place_id
 WHERE ($1='ALL' OR a.status=$1) ORDER BY a.id DESC LIMIT 26 OFFSET $2`,[status,Number(offset)]);
 const items=[];
 for(const row of rows.slice(0,25)){
  const item=mapAiIntake(row);
  if(row.status==='REVIEW')item.assessment=await inspectRow(row.reviewed_data||row.data,db,String(row.id));
  items.push(item);
 }
 return {items,hasMore:rows.length>25};
}
async function locked(id,db){
 const {rows:[r]}=await db.query('SELECT * FROM ai_place_intakes WHERE id=$1 FOR UPDATE',[idOf(id)]);
 if(!r)throw error('Không tìm thấy hồ sơ.',404);return r;
}
export async function createAiDraftInTransaction(id,input,actor,db){
 if(input?.confirmed!==true||Object.keys(input||{}).some(k=>!['confirmed','place','queueMatchesReviewed','dataVersion'].includes(k)))throw error('Cần xác nhận đã kiểm tra dữ liệu và quyền sử dụng.');
 const p=normalizeAiPlace(input.place);
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const r=await locked(id,db);
 if(r.status==='DRAFT_CREATED'&&r.place_id)return {id:String(r.id),placeId:String(r.place_id),alreadyCreated:true};
 if(r.status!=='REVIEW')throw error('Hồ sơ không còn chờ duyệt.',409);
 assertAiIntakeVersion(r,input.dataVersion);
 const check=await inspectRow(p,db,String(r.id));
 if(check.issues.some(i=>i!=='POSSIBLE_DUPLICATE'))throw new AppError('Hồ sơ chưa đủ thông tin hoặc căn cứ sử dụng.',400,check);
 if(check.matches.some(m=>m.kind==='PLACE'))throw new AppError('Nghi trùng địa điểm hiện có; hãy cập nhật địa điểm cũ thay vì tạo mới.',409,check);
 if(check.matches.length&&input.queueMatchesReviewed!==true)throw new AppError('Có hồ sơ trùng trong hàng chờ; cần đối chiếu thủ công.',409,check);
 const {rows:[category]}=await db.query('SELECT id FROM categories WHERE slug=$1',[p.categorySlug]);
 const placeId=await createPlace({...p,categoryId:category.id,status:'PENDING',source:'ADMIN',createdBy:actor},db);
 if(p.localProfile)await saveLocalProfileInTransaction(placeId,actor,p.localProfile,db);
 else if(p.subtype){
  const source=p.sources.find(s=>s.kind!=='REFERENCE_ONLY'&&s.fields.includes('name'));
  await saveLocalProfileInTransaction(placeId,actor,{subtype:p.subtype,priceFromVnd:null,priceToVnd:null,attributes:{},menu:[],source:source.kind,observedOn:p.observedOn},db);
 }
 await recordPlaceRevision({placeId,action:'CREATE',beforeSnapshot:null,afterSnapshot:await capturePlaceSnapshot(placeId,db),actorUserId:actor,reason:'AI JSON intake #'+r.id+' — Admin đã xác nhận nguồn, tạo PENDING'},db);
 await db.query("UPDATE ai_place_intakes SET status='DRAFT_CREATED',place_id=$2,reviewed_data=$3::jsonb,reviewed_by=$4,reviewed_at=NOW() WHERE id=$1",[r.id,placeId,JSON.stringify(p),actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_DRAFT',entityType:'AI_PLACE_INTAKE',entityId:r.id,metadata:{placeId:String(placeId),queueMatchesReviewed:input.queueMatchesReviewed===true}});
 return {id:String(r.id),placeId:String(placeId),alreadyCreated:false};
}
export const createAiDraft=(id,input,actor)=>withTransaction(db=>createAiDraftInTransaction(id,input,actor,db));
export async function rejectAiPlaceInTransaction(id,actor,db){
 const r=await locked(id,db);
 if(r.status!=='REVIEW')throw error('Chỉ bỏ qua hồ sơ đang chờ.',409);
 await db.query("UPDATE ai_place_intakes SET status='REJECTED',reviewed_by=$2,reviewed_at=NOW() WHERE id=$1",[r.id,actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_REJECT',entityType:'AI_PLACE_INTAKE',entityId:r.id});
 return {id:String(r.id),status:'REJECTED'};
}
export const rejectAiPlace=(id,actor)=>withTransaction(db=>rejectAiPlaceInTransaction(id,actor,db));
export function validateAiPhotoRights(input){
 const parsed=z.object({rights:z.enum(['SELF_CREATED','OWNER_PERMISSION','LICENSED']),permissionRef:text(240)}).strict().safeParse(input);
 if(!parsed.success)throw error('Cần xác nhận quyền sử dụng ảnh và căn cứ cụ thể.');
 return parsed.data;
}
export async function aiPhotoTarget(id,db=pool,lock=false){
 const {rows:[r]}=await db.query('SELECT a.id,a.place_id,p.status FROM ai_place_intakes a JOIN places p ON p.id=a.place_id WHERE a.id=$1 AND a.status=$2'+(lock?' FOR UPDATE OF a,p':''),[idOf(id),'DRAFT_CREATED']);
 if(!r||r.status!=='PENDING')throw error('Chỉ tải ảnh cho địa điểm AI đã tạo và còn PENDING.',409);
 return r;
}
export async function attachAiPhotoAssets(id,assets,rights,actor,db){
 const permission=validateAiPhotoRights(rights),r=await aiPhotoTarget(id,db,true);
 const {rows:[count]}=await db.query('SELECT COUNT(*)::int AS n FROM place_images WHERE place_id=$1',[r.place_id]);
 if(!assets.length||assets.length>5||count.n+assets.length>20)throw error('Tối đa 5 ảnh mỗi lượt và 20 ảnh mỗi hồ sơ.');
 const before=await capturePlaceSnapshot(r.place_id,db);
 await addPlaceImageAssets(r.place_id,assets,actor,db);
 const after=await capturePlaceSnapshot(r.place_id,db);
 await recordPlaceRevision({placeId:r.place_id,action:'IMAGE_ADD',beforeSnapshot:before,afterSnapshot:after,actorUserId:actor,reason:'Ảnh AI intake #'+r.id+' — quyền sử dụng đã được Admin xác nhận'},db);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_PHOTOS',entityType:'AI_PLACE_INTAKE',entityId:r.id,metadata:{placeId:String(r.place_id),rights:permission.rights,permissionRef:permission.permissionRef,count:assets.length,assetIds:assets.map(a=>a.publicId||a.filename||null)}});
 return {placeId:String(r.place_id),count:assets.length};
}

export {inspectRow as inspectAiRow};
