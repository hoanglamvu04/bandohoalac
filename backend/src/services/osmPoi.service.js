import {setTimeout as sleep} from 'node:timers/promises';
import {SERVICE_AREA_BOUNDS,isInsideServiceCoverage} from '../config/mapCoverage.js';

export const OSM_ENDPOINT='https://overpass-api.de/api/interpreter';
export const OSM_PROVIDERS=Object.freeze({
 FOSSGIS:OSM_ENDPOINT,
 PRIVATE_COFFEE:'https://overpass.private.coffee/api/interpreter'
});
export function resolveOsmEndpoint(provider='FOSSGIS'){
 if(typeof provider!=='string'||!Object.hasOwn(OSM_PROVIDERS,provider))throw Error('Invalid OSM provider');
 return OSM_PROVIDERS[provider];
}
export const OSM_LICENSE='https://www.openstreetmap.org/copyright';
export const OSM_MAX_ELEMENTS=8000;
const MAX_BYTES=12*1024*1024;
// Named public POIs, not housing advertisements or inferred availability.
const rules=[
 ['amenity','marketplace','sieu-thi'],
 ['shop','supermarket|convenience|grocery|general|department_store|mall|bakery|clothes|hardware|electronics|furniture|greengrocer|butcher|books|stationery|florist|mobile_phone|variety_store','sieu-thi'],
 ['amenity','school|kindergarten|college|university|library','truong-hoc'],
 ['amenity','hospital|clinic|doctors|dentist|pharmacy|veterinary','y-te'],
 ['healthcare','hospital|clinic|doctor|dentist|pharmacy','y-te'],
 ['amenity','bank|atm','ngan-hang-atm'],
 ['amenity','fuel|charging_station','nhien-lieu-sac'],
 ['amenity','townhall|community_centre|social_centre|police|fire_station|post_office|courthouse|public_building','co-quan'],
 ['office','government','co-quan'],
 ['amenity','bus_station|parking|taxi|ferry_terminal','giao-thong'],
 ['highway','bus_stop','giao-thong'],
 ['public_transport','station|platform|stop_position','giao-thong'],
 ['railway','station|halt','giao-thong'],
 ['amenity','cafe|ice_cream','cafe'],
 ['amenity','restaurant|fast_food|food_court|bar|pub','an-uong'],
 ['amenity','place_of_worship','check-in'],
 ['historic','monument|memorial|temple|castle|archaeological_site','check-in'],
 ['tourism','attraction|viewpoint','check-in'],
 ['tourism','museum|gallery|zoo|camp_site','trai-nghiem'],
 ['leisure','park|garden','check-in'],
 ['leisure','sports_centre|stadium|fitness_centre|pitch|swimming_pool|golf_course','the-thao'],
 ['tourism','theme_park','khu-du-lich'],
 ['shop','hairdresser|beauty|car_repair|motorcycle_repair|laundry|copyshop','dich-vu']
].map(([key,values,category])=>[key,values.split('|'),category]);
const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
export function normalizeOsmElement(element){
 const type=element?.type,id=element?.id,tags=element?.tags;
 if(!['node','way','relation'].includes(type)||!Number.isSafeInteger(id)||id<=0||!tags||typeof tags!=='object'||Array.isArray(tags))return null;
 if(['private','no'].includes(tags.access)||['yes','true','1'].some(v=>['disused','abandoned','demolished','construction','proposed'].some(k=>tags[k]===v)))return null;
 const rule=rules.find(([key,values])=>values.includes(tags[key]));
 const name=clean(tags['name:vi'],200)||clean(tags.name,200);
 if(!rule||!name)return null;
 const location=type==='node'?element:element.center;
 const lng=location?.lon,lat=location?.lat;
 if(!Number.isFinite(lng)||!Number.isFinite(lat)||!isInsideServiceCoverage(lng,lat))return null;
 const [key,,category]=rule,externalId=type+'/'+id;
 const address=[clean(tags['addr:housenumber'],40),clean(tags['addr:street'],140),clean(tags['addr:place'],100),clean(tags['addr:city'],100)].filter(Boolean).join(', ').slice(0,300)||null;
 return {source:'OSM',externalId,name,lng,lat,address,basicCategory:key+'='+tags[key],mappedCategorySlug:category,confidence:null,phone:null,website:null,
 rawPayload:{license:'ODbL-1.0',attribution:'© OpenStreetMap contributors',licenseUrl:OSM_LICENSE,sourceUrl:'https://www.openstreetmap.org/'+externalId,geometry:type==='node'?'POINT':'BOUNDING_BOX_CENTER',name,lng,lat,tag:key+'='+tags[key]}};
}
export function osmQueryTiles(){
 const [w,s,e,n]=SERVICE_AREA_BOUNDS,mx=(w+e)/2,my=(s+n)/2;
 return [[w,s,mx,my],[mx,s,e,my],[w,my,mx,n],[mx,my,e,n]];
}
export function buildOsmQuery(bounds){
 if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite))throw Error('Invalid OSM bounds');
 const [w,s,e,n]=bounds,[minX,minY,maxX,maxY]=SERVICE_AREA_BOUNDS;
 if(w<minX||s<minY||e>maxX||n>maxY||w>=e||s>=n)throw Error('OSM bounds outside coverage');
 const bbox=[s,w,n,e].join(','),byKey=new Map(),filters=[];
 for(const [key,values] of rules){const set=byKey.get(key)||new Set();values.forEach(v=>set.add(v));byKey.set(key,set);}
 for(const [key,values] of byKey)for(const nameKey of ['name','name:vi'])
  filters.push('nwr["'+nameKey+'"]["'+key+'"~"^('+[...values].join('|')+')$"]('+bbox+');');
 return '[out:json][timeout:25][maxsize:134217728];('+filters.join('')+');out center;';
}
async function readBoundedJson(response){
 if(!response.ok){
  const advised=response.headers.has('retry-after');
  await response.body?.cancel().catch(()=>{});
  throw Error('OSM HTTP '+response.status+(advised?' (Retry-After)':''));
 }
 if(Number(response.headers.get('content-length')||0)>MAX_BYTES||!response.body)throw Error('OSM response invalid or too large');
 const reader=response.body.getReader(),chunks=[];let length=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
   if(length>MAX_BYTES)throw Error('OSM response invalid or too large');chunks.push(Buffer.from(value));}
 }catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('OSM invalid JSON');}
 if(data?.remark||!Array.isArray(data?.elements))throw Error('OSM incomplete response');
 return data.elements;
}
// Fixed endpoint, at most one delayed retry on a gateway 502 per entire
// scan, never retry 429/503/504 or an explicit Retry-After. No partial staging.
export async function fetchOsmElements({fetchImpl=globalThis.fetch,pause=sleep,provider='FOSSGIS'}={}){
 const endpoint=resolveOsmEndpoint(provider);
 const seen=new Map(),tiles=osmQueryTiles();
 let gatewayRetryUsed=false;
 for(let i=0;i<tiles.length;i++){
  if(i)await pause(1500);
  const request=()=>fetchImpl(endpoint,{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json','User-Agent':'HOLA-Maps-POI-Importer/1.0 (maps.dothihoalac.vn)'},
   body:new URLSearchParams({data:buildOsmQuery(tiles[i])}),signal:AbortSignal.timeout(45000)});
  let response=await request();
  if(response.status===502&&!response.headers.has('retry-after')&&!gatewayRetryUsed){
   gatewayRetryUsed=true;
   await response.body?.cancel().catch(()=>{});
   await pause(20000);
   response=await request();
  }
  const rows=await readBoundedJson(response);
  if(rows.length>OSM_MAX_ELEMENTS)throw Error('OSM candidate limit exceeded');
  for(const row of rows){
   if(!row||!['node','way','relation'].includes(row.type)||!Number.isSafeInteger(row.id)||row.id<=0)continue;
   // Keep only eligible elements in temporary memory; the staging writer
   // persists a minimal normalized payload, not raw OSM tags.
   const normalized=normalizeOsmElement(row);
   if(normalized)seen.set(normalized.externalId,row);
   if(seen.size>OSM_MAX_ELEMENTS)throw Error('OSM candidate limit exceeded');
  }
 }
 if(!seen.size)throw Error('OSM empty scan; verify source before retrying');
 return [...seen.values()];
}
