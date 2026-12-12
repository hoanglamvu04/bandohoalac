import {randomUUID} from 'node:crypto';
import {pool,withTransaction} from '../database/pool.js';
import {AppError} from '../utils/AppError.js';
import {approvedPoiFeedConfig} from './licensedPoiFeed.service.js';
import {approvedWebsitePage,MAX_WEBSITE_PAGES} from './approvedPoiWebsite.service.js';
import {writeAuditLog} from './audit.service.js';

const KEY='LICENSED_POI_FEEDS',MAX_REGISTERED=10,MAX_ACTIVE=5;
const bad=message=>new AppError(message,400);
const clean=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():'';
const idPattern=/^admin-[a-f0-9]{32}$/;

// A deployment-controlled exact host allowlist is an independent network
// authorization boundary. No wildcard, subdomain inheritance or IP literal.
export function poiAdminAllowedHosts(env=process.env){
 const raw=env.HOLA_POI_ADMIN_ALLOWED_HOSTS||'';
 if(raw.length>2048)return [];
 return [...new Set(raw.split(',').map(x=>x.trim().toLowerCase()).filter(host=>{
  if(!/^[a-z0-9.-]+$/.test(host))return false;
  const url=approvedWebsitePage('https://'+host+'/');
  return Boolean(url&&new URL(url).hostname===host);
 }))].slice(0,20);
}
function validateSource(input,id){
 if(!input||typeof input!=='object'||Array.isArray(input)||!idPattern.test(id))throw bad('Nguồn không hợp lệ.');
 const name=clean(input.name,120),permissionRef=clean(input.permissionRef,120);
 // Reference identifier, not a document, secret, personal contact or URL.
 if(!name||!/^[A-Za-z0-9_.-]{1,120}$/.test(permissionRef))throw bad('Nhập tên nguồn và mã hồ sơ cấp quyền (chữ, số, dấu chấm, gạch ngang hoặc gạch dưới).');
 if(input.stagingPermissionConfirmed!==true||input.crawlPermissionConfirmed!==true||input.robotsReviewed!==true)throw bad('Phải xác nhận quyền thu thập, lưu hàng chờ và kiểm tra robots trước.');
 if(!Array.isArray(input.pages)||input.pages.length<1||input.pages.length>MAX_WEBSITE_PAGES)throw bad('Mỗi nguồn cần từ 1 đến 10 trang HTTPS cụ thể.');
 const pages=input.pages.map(approvedWebsitePage);
 if(pages.some(p=>!p)||new Set(pages).size!==pages.length||new Set(pages.map(p=>new URL(p).hostname)).size!==1)throw bad('Chỉ dùng URL HTTPS công khai cùng tên miền, không query, fragment, tài khoản hoặc trùng URL.');
 return {id,name,permissionRef,pages,stagingPermissionConfirmed:true,crawlPermissionConfirmed:true,robotsReviewed:true,enabled:input.enabled===true};
}
export function composePoiSources(operator,stored,env=process.env){
 if(!Array.isArray(stored)||stored.length>MAX_REGISTERED)throw bad('Danh sách nguồn Admin không hợp lệ.');
 const allowedHosts=poiAdminAllowedHosts(env),allowed=new Set(allowedHosts);
 const registered=stored.map(item=>validateSource(item,item?.id));
 const allIds=new Set(),pages=new Set();
 for(const feed of [...operator.feeds,...registered]){
  if(allIds.has(feed.id))throw bad('Mã nguồn bị trùng.');
  allIds.add(feed.id);
  for(const page of feed.pages||[]){if(pages.has(page))throw bad('Trang nguồn đã được đăng ký.');pages.add(page);}
 }
 const sources=registered.map(feed=>{
  const host=new URL(feed.pages[0]).hostname,hostAllowed=allowed.has(host);
  return {...feed,host,hostAllowed,active:feed.enabled&&hostAllowed};
 });
 const feeds=[...operator.feeds,...sources.filter(s=>s.active).map(({id,name,permissionRef,pages})=>({id,name,permissionRef,pages}))];
 if(feeds.length>MAX_ACTIVE||feeds.reduce((n,s)=>n+(s.pages?.length||0),0)>MAX_WEBSITE_PAGES)throw bad('Tối đa 5 nguồn hoạt động và 10 trang web cho toàn bộ bộ quét. Hãy tạm dừng nguồn khác.');
 return {directory:operator.directory,feeds,sources,allowedHosts};
}
async function readRow(client,lock=false){
 const {rows}=await client.query("SELECT config,enabled FROM data_sources WHERE source_key=$1"+(lock?' FOR UPDATE':''),[KEY]);
 if(!rows[0])throw new AppError('Thiếu cấu hình nguồn ingestion; kiểm tra migration 420.',503);
 return rows[0];
}
function storedSources(row){
 const list=row.config?.adminWebsiteSources;
 return list===undefined?[]:list;
}
function publicStatus(effective,row){
 return {configured:effective.feeds.length>0,scheduleEnabled:Boolean(row.enabled),allowedHosts:effective.allowedHosts,
  operatorSources:effective.feeds.filter(f=>!effective.sources.some(s=>s.id===f.id)).map(({id,name,pages})=>({id,name,kind:pages?'WEBSITE':'JSON_FILE',pageCount:pages?.length||0})),
  sources:effective.sources.map(({id,name,pages,host,hostAllowed,active,enabled,permissionRef})=>({id,name,pages,host,hostAllowed,active,enabled,permissionRef,kind:'WEBSITE',pageCount:pages.length})),
  maxRegistered:MAX_REGISTERED,maxActive:MAX_ACTIVE,maxPages:MAX_WEBSITE_PAGES};
}
export async function getPoiSourceRegistry({client=pool,env=process.env}={}){
 const row=await readRow(client);
 return publicStatus(composePoiSources(approvedPoiFeedConfig(env),storedSources(row),env),row);
}
export async function getEffectivePoiFeedConfig({client=pool,env=process.env,sourceId=null}={}){
 const row=await readRow(client);
 const effective=composePoiSources(approvedPoiFeedConfig(env),storedSources(row),env);
 if(sourceId!==null){
  if(typeof sourceId!=='string'||!effective.feeds.some(f=>f.id===sourceId))throw bad('Nguồn chưa được bật hoặc chưa được phép quét.');
  return {directory:effective.directory,feeds:effective.feeds.filter(f=>f.id===sourceId)};
 }
 return {directory:effective.directory,feeds:effective.feeds};
}
export async function getEffectivePoiFeedStatus(options={}){
 try{
  const {feeds}=await getEffectivePoiFeedConfig(options);
  return {configured:feeds.length>0,sources:feeds.map(({id,name,pages})=>({id,name,kind:pages?'WEBSITE':'JSON_FILE',pageCount:pages?.length||0}))};
 }catch{return {configured:false,sources:[],configurationError:true};}
}
export async function changePoiSourceRegistry(action,input,actor,{transaction=withTransaction,env=process.env}={}){
 return transaction(async client=>{
  const row=await readRow(client,true),operator=approvedPoiFeedConfig(env);
  const before=composePoiSources(operator,storedSources(row),env);
  let next=before.sources.map(({id,name,pages,permissionRef,enabled})=>({id,name,pages,permissionRef,enabled,stagingPermissionConfirmed:true,crawlPermissionConfirmed:true,robotsReviewed:true}));
  let id;
  if(action==='CREATE'){
   if(next.length>=MAX_REGISTERED)throw bad('Đã đạt giới hạn nguồn đăng ký.');
   id='admin-'+randomUUID().replaceAll('-','');
   next.push(validateSource({...input,enabled:false},id));
  }else{
   id=input?.id;
   const source=before.sources.find(s=>s.id===id);
   if(!source)throw new AppError('Không tìm thấy nguồn do Admin đăng ký.',404);
   if(action==='STATUS'){
    if(typeof input.enabled!=='boolean')throw bad('Trạng thái nguồn không hợp lệ.');
    if(input.enabled&&!source.hostAllowed)throw bad('Tên miền chưa được người vận hành cho phép truy cập.');
    next=next.map(s=>s.id===id?{...s,enabled:input.enabled}:s);
   }else if(action==='REMOVE'){
    if(source.enabled)throw bad('Tạm dừng nguồn trước khi xóa đăng ký.');
    next=next.filter(s=>s.id!==id);
   }else throw bad('Thao tác nguồn không hợp lệ.');
  }
  const effective=composePoiSources(operator,next,env);
  await client.query(`UPDATE data_sources SET config=jsonb_set(COALESCE(config,'{}'::jsonb),'{adminWebsiteSources}',$2::jsonb,true),
    updated_by=$3,updated_at=NOW() WHERE source_key=$1`,[KEY,JSON.stringify(next),actor?.actorUserId||null]);
  await writeAuditLog({actorUserId:actor?.actorUserId,action:'POI_SOURCE_'+action,entityType:'POI_SOURCE',entityId:id,
    metadata:action==='STATUS'?{enabled:input.enabled}:{},client});
  return publicStatus(effective,row);
 });
}
