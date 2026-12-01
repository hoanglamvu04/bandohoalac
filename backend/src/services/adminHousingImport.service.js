import {createHmac,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {env} from '../config/env.js';
import {pool,withTransaction} from '../database/pool.js';
import {AppError} from '../utils/AppError.js';
import {readHousingCsv,csvNumber} from '../lib/housingImportCsv.js';
import {adminHousingIdSchema} from '../validators/adminHousing.validators.js';
import {contactCreateSchema,adminRoomUpdateSchema} from '../validators/adminHousingOps.validators.js';
import {createContributionSchema} from '../validators/contribution.validators.js';
import {roomTypesSchema} from '../validators/communityTools.validators.js';
import {findNearbyPropertyCandidates,isBlockingExactPropertyDuplicate,normalizePropertyPhone} from './realEstateDuplicates.service.js';
import {buildContributionFingerprint} from './contributionTrust.service.js';
import {createContribution} from './contribution.service.js';
import {createHousingContact,linkHousingContact,getHousingAsset,updateAdminRoomInventory} from './adminHousingOps.service.js';
import {projectRoomTypes} from './communityTools.service.js';
import {writeAuditLog} from './audit.service.js';
import {invalidatePlaceBoundsCache} from './place.service.js';

const request=z.object({mode:z.enum(['LISTINGS','CONTACTS','ROOMS']),csv:z.string().min(1).max(256*1024)}).strict();
const commitRequest=request.extend({ticket:z.string().regex(/^\d{13}\.[a-f0-9]{64}$/),confirmed:z.literal(true)}).strict();
const TTL=10*60*1000;
function admin(actor){if(actor?.role!=='ADMIN'||!actor.id)throw new AppError('Chỉ Admin được nhập dữ liệu hàng loạt.',403);}
function parse(schema,data){const r=schema.safeParse(data);if(!r.success)throw new AppError('Dữ liệu không hợp lệ: '+r.error.issues.map(i=>i.path.join('.')||'biểu mẫu').slice(0,5).join(', '),400);return r.data;}
const id=v=>parse(adminHousingIdSchema,v);
const keyText=s=>String(s||'').normalize('NFC').trim().toLocaleLowerCase('vi-VN');
const rowError=e=>e instanceof AppError&&e.statusCode<500?e.message:'Không thể kiểm tra dữ liệu.';
const num=(x,integer=false)=>csvNumber(x,{integer});
const safePhone=v=>{
 if(!/^\+?[0-9 ().-]{7,30}$/.test(v))throw new AppError('Số liên hệ không hợp lệ.',400);
 const p=normalizePropertyPhone(v);
 if(!/^\d{7,15}$/.test(p))throw new AppError('Số liên hệ không hợp lệ.',400);
 return p;
};
function listing(v){
 const tx=v.transaction_type;
 const amount=num(v.price_vnd,true);
 return parse(createContributionSchema,{
  type:'CREATE_PLACE',location:{lat:num(v.lat),lng:num(v.lng)},
  place:{name:v.name,categorySlug:'bat-dong-san',address:v.address,description:v.description,
   phone:safePhone(v.phone),realEstate:{
    transactionType:tx,propertyType:v.property_type,areaM2:num(v.area_m2),
    ...(tx==='SALE'?{totalPriceVnd:amount}:{monthlyRentVnd:amount}),
    contactName:v.contact_name,advertiserRole:v.advertiser_role||undefined,publicContactConsent:true
   }}
 });
}
function contact(v){return {
 contact:parse(contactCreateSchema,{name:v.name,role:v.role,phone:v.phone||null,permissionConfirmed:true}),
 placeId:v.place_id?id(v.place_id):null
};}
function room(v){return {placeId:id(v.place_id),type:{label:v.label,areaM2:num(v.area_m2),monthlyRentVnd:num(v.monthly_rent_vnd,true),
 depositVnd:v.deposit_vnd===''?null:num(v.deposit_vnd,true),totalRooms:num(v.total_rooms,true),availableRooms:num(v.available_rooms,true)}};}
function distance(a,b){
 const rad=x=>x*Math.PI/180;
 const d= Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lng-a.lng)/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,d)));
}
function asCandidate(x,other){
 const p=x.place,r=p.realEstate;
 return {name:p.name,phone:p.phone,listingType:r.transactionType,propertyType:r.propertyType,
  areaM2:r.areaM2,totalPriceVnd:r.totalPriceVnd,monthlyRent:r.monthlyRentVnd,distanceM:distance(x.location,other.location)};
}
function mac(value){return createHmac('sha256',env.jwtSecret).update('hola-housing-import-v1\0').update(JSON.stringify(value)).digest('hex');}
function signature(actor,x,plan,expires){return mac([String(actor.id),x.mode,x.csv,plan.snapshot,expires]);}
function publicPlan(plan,ticket=null){return {mode:plan.mode,rows:plan.rows,summary:plan.summary,ticket};}

// Read-only plan. Recomputed on commit, including existing duplicate candidates
// and room versions; no raw telephone or external candidate details returned.
async function buildPlan(actor,x,db){
 const records=readHousingCsv(x.mode,x.csv);
 const resultRows=[],items=[],snapshot=[],seen=[],groups=new Map(),plannedLinks=new Map();
 const entry=(row,label='')=>{const r={row,label,errors:[],warnings:[]};resultRows.push(r);return r;};
 for(const {row,values:v} of records){
  const r=entry(row,x.mode==='ROOMS'?'Tòa nhà #'+v.place_id:v.name.slice(0,160));
  try{
   if(x.mode==='LISTINGS'){
    const data=listing(v),payload={place:data.place,location:data.location,photos:[],photoAssets:[]};
    if(seen.some(o=>isBlockingExactPropertyDuplicate(asCandidate(o,data),data.place)))throw new AppError('Trùng tài sản trong file; kiểm tra lại mã căn/lô.',409);
    seen.push(data);
    const nearby=await findNearbyPropertyCandidates({payload,client:db});
    if(nearby.items.some(c=>isBlockingExactPropertyDuplicate(c,data.place)))throw new AppError('Có tin gần như trùng hoàn toàn đang công khai hoặc chờ duyệt.',409);
    if(nearby.items.length)r.warnings.push('Có '+nearby.items.length+' tin gần vị trí; cần đối chiếu ở bước duyệt.');
    snapshot.push([row,nearby.items.map(c=>[c.source,c.id,c.risk,c.confidence]).sort((a,b)=>String(a).localeCompare(String(b)))]);
    items.push({row,payload});
   }else if(x.mode==='CONTACTS'){
    const data=contact(v),c=data.contact;
    if(seen.some(o=>(c.phone&&normalizePropertyPhone(o.phone)===normalizePropertyPhone(c.phone))||(keyText(o.name)===keyText(c.name)&&o.role===c.role)))throw new AppError('Liên hệ có số điện thoại hoặc tên/vai trò trùng trong file.',409);
    seen.push(c);
    const {rows}=await db.query("SELECT id FROM housing_admin_contacts WHERE (lower(btrim(display_name))=lower($1) AND contact_role=$2) OR ($3::text IS NOT NULL AND CASE WHEN regexp_replace(COALESCE(phone,''),'[^0-9]','','g') ~ '^84[0-9]{9,10}$' THEN '0'||substring(regexp_replace(phone,'[^0-9]','','g') FROM 3) ELSE regexp_replace(COALESCE(phone,''),'[^0-9]','','g') END=$3) LIMIT 1",[c.name,c.role,c.phone?normalizePropertyPhone(c.phone):null]);
    if(rows.length)throw new AppError('Có liên hệ tương tự trong sổ. Hãy chọn hồ sơ có sẵn để tránh tạo trùng.',409);
    if(data.placeId){
     const asset=await getHousingAsset(actor,data.placeId,db);
     const planned=plannedLinks.get(asset.id)||0;
     if(asset.contactCount+planned>=20)throw new AppError('Tài sản sẽ vượt giới hạn 20 liên hệ sau khi nhập lô.',409);
     plannedLinks.set(asset.id,planned+1);
     snapshot.push([row,asset.id,asset.contactCount]);
    }else snapshot.push([row,null]);
    items.push({row,...data});
   }else{
    const data=room(v);
    const g=groups.get(data.placeId)||[];
    g.push({row:r,type:data.type});
    groups.set(data.placeId,g);
   }
  }catch(e){
   if(!(e instanceof AppError)||e.statusCode>=500)throw e;
   r.errors.push(rowError(e));
  }
 }
 if(x.mode==='ROOMS'){
  // Each place is one full replacement catalog; rows for it are validated
  // and committed together, never interpreted as a partial inventory patch.
  for(const [placeId,g] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
   try{
    const types=parse(roomTypesSchema,g.map(x=>x.type));
    const a=await getHousingAsset(actor,placeId,db);
    if(!a.canEditRooms)throw new AppError('Tin không phải nhà cho thuê đang hoạt động hoặc đã hết hạn.',409);
    if(a.pending)throw new AppError('Có đề xuất loại phòng chờ duyệt. Hãy xử lý trước.',409);
    const data=parse(adminRoomUpdateSchema,{baseVersion:a.roomVersion,expectedVersion:a.version,checkedInventory:true,types});
    const p=projectRoomTypes(types);
    g[0].row.warnings.push('Thay toàn bộ '+a.roomTypeCount+' loại phòng bằng '+types.length+' loại; tồn phòng '+(a.availableRooms??'?')+' → '+p.availableRooms+' / '+p.totalRooms+'.');
    snapshot.push([placeId,a.roomVersion,a.version,a.contactCount]);
    items.push({placeId,data});
   }catch(e){
    if(!(e instanceof AppError)||e.statusCode>=500)throw e;
    for(const x of g)x.row.errors.push(rowError(e));
   }
  }
 }
 const errors=resultRows.filter(r=>r.errors.length).length;
 const warnings=resultRows.filter(r=>r.warnings.length).length;
 return {mode:x.mode,rows:resultRows,items,snapshot,summary:{rows:records.length,valid:records.length-errors,errors,warnings,operations:items.length}};
}

export async function previewHousingImport(actor,input,db=pool){
 admin(actor);const x=parse(request,input),plan=await buildPlan(actor,x,db);
 if(plan.summary.errors)return publicPlan(plan);
 const expires=Date.now()+TTL;
 return publicPlan(plan,expires+'.'+signature(actor,x,plan,expires));
}
export async function commitHousingImport(actor,input,transaction=withTransaction){
 admin(actor);const x=parse(commitRequest,input);
 const [expiresText,provided]=x.ticket.split('.'),expires=Number(expiresText);
 if(expires<=Date.now()||expires>Date.now()+TTL)throw new AppError('Bản kiểm tra đã hết hạn. Hãy kiểm tra lại file.',409);
 const result=await transaction(async db=>{
  await db.query("SET LOCAL lock_timeout='5s'");
  await db.query("SET LOCAL statement_timeout='15s'");
  // Serialize imports; row-level services also lock the canonical asset.
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('hola:admin:housing:import:v1',0))");
  const receipt=mac([String(actor.id),x.mode,x.csv,x.ticket]);
  const {rows:[prior]}=await db.query("SELECT metadata FROM audit_logs WHERE action='ADMIN_HOUSING_IMPORT_COMMITTED' AND entity_type='HOUSING_IMPORT' AND entity_id=$1 LIMIT 1",[receipt]);
  if(prior)return {...prior.metadata,replayed:true};
  const plan=await buildPlan(actor,x,db);
  const expected=signature(actor,x,plan,expires);
  if(plan.summary.errors||!timingSafeEqual(Buffer.from(provided,'hex'),Buffer.from(expected,'hex')))
   throw new AppError('File hoặc dữ liệu hệ thống đã thay đổi. Kiểm tra lại trước khi nhập.',409);
  const ids=[];
  for(const item of plan.items){
   if(x.mode==='LISTINGS'){
    const contributionId=await createContribution({
      userId:actor.id,type:'CREATE_PLACE',payload:item.payload,
      fingerprint:buildContributionFingerprint({type:'CREATE_PLACE',payload:item.payload})
    },db);
    ids.push(String(contributionId));
   }else if(x.mode==='CONTACTS'){
    const c=await createHousingContact(actor,item.contact,fn=>fn(db));
    if(item.placeId)await linkHousingContact(actor,item.placeId,{contactId:c.id,action:'LINK',confirmed:true},fn=>fn(db));
    ids.push(c.id);
   }else{
    await updateAdminRoomInventory(actor,item.placeId,item.data,fn=>fn(db));
    ids.push(item.placeId);
   }
  }
  const metadata={mode:x.mode,rows:plan.summary.rows,operations:ids.length,ids};
  await writeAuditLog({actorUserId:actor.id,action:'ADMIN_HOUSING_IMPORT_COMMITTED',entityType:'HOUSING_IMPORT',entityId:receipt,metadata,client:db});
  return {...metadata,replayed:false};
 });
 invalidatePlaceBoundsCache();
 return result;
}
