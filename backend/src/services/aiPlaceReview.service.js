import {createHash} from 'node:crypto';
import {pool,withTransaction} from '../database/pool.js';
import {AppError} from '../utils/AppError.js';
import {isInsideServiceCoverage} from '../config/mapCoverage.js';
import {capturePlaceSnapshot,recordPlaceRevision} from './placeRevision.service.js';
import {updatePlaceFields,invalidatePlaceBoundsCache} from './place.service.js';
import {writeAuditLog} from './audit.service.js';
import {normalizeAiPlace,inspectAiRow,createAiDraftInTransaction,aiIntakeVersion,assertAiIntakeVersion,mapAiIntake} from './aiPlaceImport.service.js';

const error=(message,status=400,details)=>new AppError(message,status,details);
const idOf=v=>{const id=String(v);if(!/^[1-9]\d{0,14}$/.test(id))throw error('Mã hồ sơ không hợp lệ.');return id;};
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const blank=v=>v===null||v===undefined||(typeof v==='string'&&!v.trim());
const fieldMap=Object.freeze({address:'address',description:'description',phone:'phone',website:'website',priceLevel:'price_level',openingHours:'opening_hours'});
const keys=Object.keys(fieldMap);
const has=(o,k)=>Object.hasOwn(o,k);
const exact=(obj,allowed)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
const versionOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const MAX_BATCH=20;
async function intake(id,db,lock=false){
 const {rows:[row]}=await db.query('SELECT * FROM ai_place_intakes WHERE id=$1'+(lock?' FOR UPDATE':''),[idOf(id)]);
 if(!row)throw error('Không tìm thấy hồ sơ.',404);
 return row;
}
const ensureReview=row=>{if(row.status!=='REVIEW')throw error('Hồ sơ không còn chờ kiểm tra.',409);};
async function lastRevision(id,db){
 const {rows:[row]}=await db.query('SELECT MAX(id)::text AS id FROM place_revisions WHERE place_id=$1',[id]);
 return row.id||null;
}
export function compareAiFields(current,incoming){
 return keys.map(key=>{
  const oldValue=current[key]??null,newValue=incoming[key]??null;
  const state=blank(newValue)?'UNKNOWN':blank(oldValue)?'FILL':String(oldValue).trim()===String(newValue).trim()?'SAME':'CONFLICT';
  return {key,oldValue,newValue,state};
 });
}
// Strong identity for automatic fill suggestions only; weaker matches still
// remain visible in V1 and must be edited manually by an administrator.
async function targetComparison(p,id,db,{lock=false,check}={}){
 const {rows:[row]}=await db.query('SELECT id,slug FROM places WHERE id=$1'+(lock?' FOR UPDATE':''),[idOf(id)]);
 if(!row)return null;
 const current=await capturePlaceSnapshot(id,db);
 if(!current||!['PENDING','PUBLISHED'].includes(current.status)||!current.categorySlug||current.categorySlug==='bat-dong-san'||String(row.slug).startsWith('demo-')||!isInsideServiceCoverage(current.lng,current.lat))return null;
 const matches=check.matches.filter(m=>m.kind==='PLACE'&&m.id===String(id));
 if(!matches.length)return null;
 const distance=matches[0].distanceMeters;
 const eligible=check.issues.every(i=>i==='POSSIBLE_DUPLICATE')&&current.categorySlug===p.categorySlug&&fold(current.name)===fold(p.name)&&distance<=100;
 const fields=compareAiFields(current,p);
 const revision=await lastRevision(id,db);
 return {placeId:String(id),name:current.name,categorySlug:current.categorySlug,status:current.status,lat:current.lat,lng:current.lng,distanceMeters:distance,
  eligible,fields,version:digest({current,revision,incoming:p}),current,revision};
}
function visibleComparison(c){if(!c)return null;const {current,revision,...view}=c;return view;}
export async function reviewAiPlace(id,input,db=pool){
 if(!exact(input,['place','dataVersion']))throw error('Hồ sơ xem trước không hợp lệ.');
 const row=await intake(id,db);ensureReview(row);assertAiIntakeVersion(row,input.dataVersion);
 const p=normalizeAiPlace(input.place),check=await inspectAiRow(p,db,String(row.id));
 const targets=[];
 for(const m of check.matches.filter(x=>x.kind==='PLACE').slice(0,5)){
  const c=await targetComparison(p,m.id,db,{check});
  if(c)targets.push(visibleComparison(c));
 }
 return {...check,targets,coordinates:{lat:p.lat,lng:p.lng},canCreate:check.issues.length===0};
}
// Save partial REVIEW data only. Preserve the original payload and fingerprint.
export async function saveAiReviewInTransaction(id,input,actor,db){
 if(!exact(input,['place','dataVersion'])||!versionOk(input.dataVersion))throw error('Cần phiên bản hồ sơ hợp lệ để lưu.');
 const p=normalizeAiPlace(input.place);
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const row=await intake(id,db,true);ensureReview(row);assertAiIntakeVersion(row,input.dataVersion);
 const {rows:[saved]}=await db.query(`UPDATE ai_place_intakes SET reviewed_data=$2::jsonb,name_key=$3,
  location=CASE WHEN $4::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($4,$5),4326) END,
  reviewed_by=$6,reviewed_at=clock_timestamp() WHERE id=$1 RETURNING *`,[row.id,JSON.stringify(p),fold(p.name),p.lng,p.lat,actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_SAVE_REVIEW',entityType:'AI_PLACE_INTAKE',entityId:row.id});
 return {...mapAiIntake(saved),assessment:await inspectAiRow(p,db,String(row.id))};
}
export const saveAiReview=(id,input,actor)=>withTransaction(db=>saveAiReviewInTransaction(id,input,actor,db));

export async function enrichAiPlaceInTransaction(id,input,actor,db){
 if(!exact(input,['place','placeId','version','fields','confirmed','dataVersion'])||input.confirmed!==true||!versionOk(input.version)||!Array.isArray(input.fields)||!input.fields.length||input.fields.length>keys.length||new Set(input.fields).size!==input.fields.length||input.fields.some(k=>!has(fieldMap,k)))throw error('Cần chọn trường còn thiếu và xác nhận đối chiếu.');
 const p=normalizeAiPlace(input.place),targetId=idOf(input.placeId);
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const row=await intake(id,db,true);ensureReview(row);assertAiIntakeVersion(row,input.dataVersion);
 // Lock the native row before building the comparison, then recompute all
 // eligibility signals. Never accept a client-supplied current value.
 await db.query('SELECT id FROM places WHERE id=$1 FOR UPDATE',[targetId]);
 const check=await inspectAiRow(p,db,String(row.id));
 const comparison=await targetComparison(p,targetId,db,{check});
 if(!comparison?.eligible||comparison.version!==input.version)throw error('Dữ liệu hoặc tín hiệu trùng đã thay đổi. Kiểm tra lại hồ sơ.',409);
 const selected=comparison.fields.filter(f=>input.fields.includes(f.key)&&f.state==='FILL');
 if(selected.length!==input.fields.length)throw error('Chỉ bổ sung trường đang trống, không ghi đè dữ liệu đã có.',409);
 const before=comparison.current;
 await updatePlaceFields(targetId,Object.fromEntries(selected.map(f=>[fieldMap[f.key],f.newValue])),db);
 const after=await capturePlaceSnapshot(targetId,db);
 const revision=await recordPlaceRevision({placeId:targetId,action:'UPDATE',beforeSnapshot:before,afterSnapshot:after,actorUserId:actor,reason:'AI intake #'+row.id+' — bổ sung trường trống đã xác nhận'},db);
 await db.query("UPDATE ai_place_intakes SET status='ENRICHED',enriched_place_id=$2,enrichment_revision_id=$3,enrichment_after_hash=$4,enriched_fields=$5::text[],reviewed_data=$6::jsonb,reviewed_by=$7,reviewed_at=now() WHERE id=$1",[row.id,targetId,revision.id,digest(after),selected.map(f=>f.key),JSON.stringify(p),actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_ENRICH',entityType:'AI_PLACE_INTAKE',entityId:row.id,metadata:{placeId:targetId,revisionId:revision.id,fields:selected.map(f=>f.key)}});
 return {id:String(row.id),placeId:targetId,status:'ENRICHED',fields:selected.map(f=>f.key)};
}
export async function enrichAiPlace(id,input,actor){const value=await withTransaction(db=>enrichAiPlaceInTransaction(id,input,actor,db));invalidatePlaceBoundsCache();return value;}

export async function rollbackAiEnrichmentInTransaction(id,input,actor,db){
 if(!exact(input,['confirmed'])||input.confirmed!==true)throw error('Cần xác nhận hoàn tác.');
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const row=await intake(id,db,true);
 if(row.status!=='ENRICHED'||!row.enriched_place_id||!row.enrichment_revision_id||!row.enrichment_after_hash||!row.enriched_fields?.length||row.enriched_fields.some(k=>!has(fieldMap,k)))throw error('Không có lần bổ sung hợp lệ để hoàn tác.',409);
 const placeId=String(row.enriched_place_id);
 await db.query('SELECT id FROM places WHERE id=$1 FOR UPDATE',[placeId]);
 const current=await capturePlaceSnapshot(placeId,db);
 const revisionId=String(row.enrichment_revision_id);
 if(!current||digest(current)!==row.enrichment_after_hash||await lastRevision(placeId,db)!==revisionId)throw error('Địa điểm đã thay đổi sau lần bổ sung; không hoàn tác tự động.',409);
 const {rows:[revision]}=await db.query("SELECT before_snapshot,after_snapshot FROM place_revisions WHERE id=$1 AND place_id=$2 AND action='UPDATE'",[revisionId,placeId]);
 if(!revision?.before_snapshot||!revision.after_snapshot||row.enriched_fields.some(k=>!blank(revision.before_snapshot[k])||blank(revision.after_snapshot[k])||current[k]!==revision.after_snapshot[k]))throw error('Không xác nhận được bản ghi hoàn tác.',409);
 // Restore ONLY the exact fields filled by this operation.
 await updatePlaceFields(placeId,Object.fromEntries(row.enriched_fields.map(k=>[fieldMap[k],revision.before_snapshot[k]??null])),db);
 const after=await capturePlaceSnapshot(placeId,db);
 const undo=await recordPlaceRevision({placeId,action:'ROLLBACK',beforeSnapshot:current,afterSnapshot:after,actorUserId:actor,rolledBackFromRevisionId:revisionId,reason:'AI intake #'+row.id+' — hoàn tác bổ sung trường trống'},db);
 await db.query("UPDATE ai_place_intakes SET status='ROLLED_BACK',reviewed_by=$2,reviewed_at=now() WHERE id=$1",[row.id,actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_ENRICH_UNDO',entityType:'AI_PLACE_INTAKE',entityId:row.id,metadata:{placeId,revisionId:undo.id,fields:row.enriched_fields}});
 return {id:String(row.id),placeId,status:'ROLLED_BACK'};
}
export async function rollbackAiEnrichment(id,input,actor){const value=await withTransaction(db=>rollbackAiEnrichmentInTransaction(id,input,actor,db));invalidatePlaceBoundsCache();return value;}
export async function reopenAiPlaceInTransaction(id,input,actor,db){
 if(!exact(input,['confirmed'])||input.confirmed!==true)throw error('Cần xác nhận mở lại.');
 const row=await intake(id,db,true);
 if(row.status!=='REJECTED'||row.place_id||row.enriched_place_id)throw error('Chỉ mở lại hồ sơ bị bỏ qua, chưa tạo/cập nhật địa điểm.',409);
 await db.query("UPDATE ai_place_intakes SET status='REVIEW',reviewed_by=$2,reviewed_at=now() WHERE id=$1",[row.id,actor]);
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_REOPEN',entityType:'AI_PLACE_INTAKE',entityId:row.id});
 return {id:String(row.id),status:'REVIEW'};
}
export const reopenAiPlace=(id,input,actor)=>withTransaction(db=>reopenAiPlaceInTransaction(id,input,actor,db));

function batchIds(ids){
 if(!Array.isArray(ids)||ids.length<1||ids.length>MAX_BATCH)throw error('Chọn 1–20 hồ sơ.');
 const clean=ids.map(idOf);if(new Set(clean).size!==clean.length)throw error('Mã hồ sơ bị lặp.');return clean;
}
async function batchItem(id,db,lock=false){
 const row=await intake(id,db,lock);
 if(row.status!=='REVIEW')return {id,name:row.data.name,eligible:false,issues:['NO_LONGER_REVIEW']};
 let p;try{p=normalizeAiPlace(row.reviewed_data||row.data);}catch(e){if(!e.isOperational)throw e;return {id,name:row.data.name,eligible:false,issues:['INVALID']};}
 const check=await inspectAiRow(p,db,id);
 return {id,name:p.name,eligible:check.issues.length===0,issues:check.issues,missingEvidence:check.missingEvidence,matches:check.matches,version:digest({id,place:p,dataVersion:aiIntakeVersion(row)}),dataVersion:aiIntakeVersion(row),place:p};
}
export async function previewAiBatch(input,db=pool){
 if(!exact(input,['ids']))throw error('Yêu cầu duyệt nhóm không hợp lệ.');
 const ids=batchIds(input.ids),rows=[];
 for(const id of ids){
  try{const {place,...r}=await batchItem(id,db);rows.push(r);}catch(e){if(e.statusCode!==404)throw e;rows.push({id,eligible:false,issues:['NOT_FOUND']});}
 }
 return {rows,eligibleCount:rows.filter(r=>r.eligible).length};
}
export async function createAiBatchInTransaction(input,actor,db){
 if(!exact(input,['items','confirmed'])||input.confirmed!==true||!Array.isArray(input.items)||input.items.some(i=>!exact(i,['id','version'])||!versionOk(i.version)))throw error('Cần xác nhận danh sách đã xem trước.');
 const ids=batchIds(input.items.map(i=>i.id));
 await db.query('SELECT pg_advisory_xact_lock(864321,2)');
 const rows=[];
 for(let i=0;i<ids.length;i++){
  const id=ids[i];
  await db.query('SAVEPOINT ai_batch_item');
  try{
   const r=await batchItem(id,db,true);
   if(!r.eligible||r.version!==input.items[i].version){rows.push({id,name:r.name,status:'SKIPPED',issues:r.issues.length?r.issues:['STALE_PREVIEW']});}
   else{
    const created=await createAiDraftInTransaction(id,{place:r.place,confirmed:true,queueMatchesReviewed:false,dataVersion:r.dataVersion},actor,db);
    rows.push({id,name:r.name,status:'DRAFT_CREATED',placeId:created.placeId});
   }
   await db.query('RELEASE SAVEPOINT ai_batch_item');
  }catch(e){
   await db.query('ROLLBACK TO SAVEPOINT ai_batch_item');await db.query('RELEASE SAVEPOINT ai_batch_item');
   if(!e.isOperational)throw e;
   rows.push({id,status:'SKIPPED',issues:[e.statusCode===404?'NOT_FOUND':'REVIEW_REQUIRED']});
  }
 }
 const createdCount=rows.filter(r=>r.status==='DRAFT_CREATED').length;
 await writeAuditLog({client:db,actorUserId:actor,action:'AI_POI_BATCH_DRAFT',entityType:'AI_PLACE_INTAKE',metadata:{requested:ids.length,createdCount,skippedCount:ids.length-createdCount}});
 return {rows,createdCount,skippedCount:ids.length-createdCount};
}
export async function createAiBatch(input,actor){const value=await withTransaction(db=>createAiBatchInTransaction(input,actor,db));invalidatePlaceBoundsCache();return value;}

export async function aiPlaceHistory({offset=0}={},db=pool){
 if(!/^\d{1,8}$/.test(String(offset)))throw error('Trang không hợp lệ.');
 const {rows}=await db.query(`SELECT a.id,a.action,a.entity_id,a.created_at,a.metadata,u.name AS actor_name FROM audit_logs a
 LEFT JOIN users u ON u.id=a.actor_user_id WHERE a.entity_type='AI_PLACE_INTAKE'
 ORDER BY a.id DESC LIMIT 26 OFFSET $1`,[Number(offset)]);
 return {items:rows.slice(0,25).map(r=>({id:String(r.id),action:r.action,intakeId:r.entity_id||null,createdAt:r.created_at,actorName:r.actor_name||'Hệ thống',
  details:Object.fromEntries(['placeId','fields','received','stagedCount','existingCount','invalidCount','requested','createdCount','skippedCount','count'].filter(k=>has(r.metadata||{},k)).map(k=>[k,r.metadata[k]]))})),hasMore:rows.length>25};
}
