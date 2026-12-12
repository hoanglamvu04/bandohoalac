import {SERVICE_AREA_ZONES} from '../config/mapCoverage.js';
import {AppError} from '../utils/AppError.js';
import {getPoiCoverageAudit} from './poiCoverage.service.js';
import {getEffectivePoiFeedStatus} from './poiSourceRegistry.service.js';
import {resolveIntegrationSecret} from './integrationSecrets.service.js';

// Only fixed, non-housing public-business terms, no personal search strings.
export const DISCOVERY_CATEGORIES=Object.freeze([
 ['sieu-thi','Chợ, siêu thị, cửa hàng',['chợ','siêu thị','cửa hàng tạp hóa','cửa hàng tiện lợi']],
 ['an-uong','Ăn uống',['quán ăn','nhà hàng','quán cơm','quán phở','quán bún','quán lẩu','quán nướng','quán ăn vặt','quán bánh mì']],
 ['cafe','Cà phê',['quán cà phê','trà sữa','cafe học bài','cafe sân vườn']],
 ['truong-hoc','Giáo dục',['trường học','trung tâm ngoại ngữ']],
 ['y-te','Y tế',['nhà thuốc','phòng khám','trạm y tế']],
 ['co-quan','Cơ quan, công cộng',['ủy ban','nhà văn hóa','bưu điện']],
 ['ngan-hang-atm','Ngân hàng',['ngân hàng','ATM']],
 ['nhien-lieu-sac','Nhiên liệu',['cây xăng','trạm sạc xe điện']],
 ['giao-thong','Giao thông',['điểm dừng xe buýt','bãi đỗ xe']],
 ['dich-vu','Dịch vụ',['sửa xe','salon tóc','giặt là','cửa hàng vật liệu xây dựng','photocopy','cắt tóc']],
 ['the-thao','Thể thao',['sân bóng','phòng gym','sân cầu lông','sân pickleball']],
 ['check-in','Địa danh',['di tích','công viên']],
 ['trai-nghiem','Trải nghiệm',['bảo tàng','khu cắm trại']],
 ['khu-du-lich','Du lịch',['khu du lịch']]
].map(([slug,label,terms])=>Object.freeze({slug,label,terms:Object.freeze(terms)})));

export function buildDiscoveryTasks(report){
 const byId=new Map((report?.zones||[]).map(zone=>[zone.id,zone]));
 return SERVICE_AREA_ZONES.flatMap(zone=>DISCOVERY_CATEGORIES.flatMap(category=>{
   const counts=byId.get(zone.id)?.categories?.[category.slug];
   const published=Number(counts?.published)||0,pending=Number(counts?.pending)||0;
   return category.terms.map((term,index)=>({
    id:zone.id+':'+category.slug+':'+index,zoneId:zone.id,zoneName:zone.name,
    categorySlug:category.slug,categoryLabel:category.label,term,
    query:term+' "'+zone.name+'" Hà Nội',
    published,pending,priority:published===0?(pending===0?'GAP':'REVIEW_PENDING'):'ENRICH'
   }));
 })).sort((a,b)=>({GAP:0,REVIEW_PENDING:1,ENRICH:2}[a.priority])-({GAP:0,REVIEW_PENDING:1,ENRICH:2}[b.priority])||a.published-b.published||a.pending-b.pending||a.id.localeCompare(b.id));
}
const taskIndex=new Map(buildDiscoveryTasks(null).map(t=>[t.id,t]));
export function discoveryTask(id){
 const task=typeof id==='string'?taskIndex.get(id):null;
 if(!task)throw new AppError('Từ khóa/khu vực không hợp lệ.',400);
 return task;
}
const ENDPOINT='https://api.search.brave.com/res/v1/web/search';
const MAX_BYTES=1024*1024;
const safeUrl=value=>{
 try{const url=new URL(value);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||url.href.length>2000)return null;
  // No tracking/query values copied into the source links.
  url.search='';url.hash='';return url.href;
 }catch{return null;}
};
async function boundedJson(response){
 if(!response.ok)throw new AppError('Dịch vụ tìm kiếm chưa trả kết quả (HTTP '+response.status+').',502);
 if(!response.body||Number(response.headers.get('content-length')||0)>MAX_BYTES)throw new AppError('Phản hồi tìm kiếm quá lớn.',502);
 const reader=response.body.getReader(),chunks=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BYTES)throw new AppError('Phản hồi tìm kiếm quá lớn.',502);chunks.push(Buffer.from(value));}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new AppError('Phản hồi tìm kiếm không hợp lệ.',502);}
}
export async function discoveryProviderStatus({resolveSecret=resolveIntegrationSecret}={}){
 const resolved=await resolveSecret('BRAVE_SEARCH',{allowEnvFallback:false});
 return {provider:'Brave Search',enabled:Boolean(resolved?.secret),source:resolved?.source||null,
  mode:'EPHEMERAL_LINKS_ONLY',maxResults:10};
}
export async function getPoiDiscoveryPlan(client){
 const report=await getPoiCoverageAudit(client);
 return {generatedAt:report.generatedAt,zones:SERVICE_AREA_ZONES.map(({id,name})=>({id,name})),
 categories:DISCOVERY_CATEGORIES.map(({slug,label})=>({slug,label})),tasks:buildDiscoveryTasks(report),provider:await discoveryProviderStatus(),licensedFeeds:await getEffectivePoiFeedStatus({client}),
 warning:'Nhóm trống trong HOLA là tín hiệu ưu tiên khảo sát, không chứng minh địa phương không có địa điểm.'};
}
export async function searchPoiTask(id,{fetchImpl=globalThis.fetch,resolveSecret=resolveIntegrationSecret}={}){
 const task=discoveryTask(id);
 const resolved=await resolveSecret('BRAVE_SEARCH',{allowEnvFallback:false});
 if(!resolved?.secret)throw new AppError('Chưa cấu hình hoặc đã tạm tắt Brave Search trong Admin.',503);
 const url=new URL(ENDPOINT);
 url.search=new URLSearchParams({q:task.query,count:'10',country:'ALL',search_lang:'vi',safesearch:'strict',text_decorations:'false',result_filter:'web'}).toString();
 let response;
 try{response=await fetchImpl(url.href,{method:'GET',redirect:'error',headers:{'Accept':'application/json','X-Subscription-Token':resolved.secret},signal:AbortSignal.timeout(15000)});}
 catch{throw new AppError('Không kết nối được dịch vụ tìm kiếm.',502);}
 let data;try{data=await boundedJson(response);}catch(error){if(error instanceof AppError)throw error;throw new AppError('Không đọc được phản hồi tìm kiếm.',502);}
 const seen=new Set(),links=[];
 for(const result of (Array.isArray(data?.web?.results)?data.web.results:[]).slice(0,10)){
  if(typeof result?.url!=='string')continue;
  const href=safeUrl(result.url);if(!href||seen.has(href))continue;seen.add(href);
  // No snippets, titles, images, contact fields or raw response persisted.
  links.push({url:href,domain:new URL(href).hostname});
 }
 return {task:{id:task.id,query:task.query},provider:'Brave Search',links,ephemeral:true};
}
