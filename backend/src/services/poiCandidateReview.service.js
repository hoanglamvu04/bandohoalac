import {pool} from '../database/pool.js';
import {serviceZoneForPoint} from '../config/mapCoverage.js';
import {AppError} from '../utils/AppError.js';

const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
function similarity(a,b){
 const left=new Set(normalize(a).split(' ').filter(Boolean)),right=new Set(normalize(b).split(' ').filter(Boolean));
 if(!left.size||!right.size)return 0;
 let common=0;for(const word of left)if(right.has(word))common++;
 return 2*common/(left.size+right.size);
}
const number=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null;
const flag=(condition,key,arr)=>{if(condition)arr.push(key);};
const haversine=(a,b,c,d)=>{
 const rad=Math.PI/180,x=(d-b)*rad,y=(c-a)*rad;
 const v=Math.sin(y/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin(x/2)**2;
 return Math.round(6371000*2*Math.asin(Math.sqrt(Math.min(1,v))));
};

// This is an evidence report, never a verified flag, permission grant, merge,
// public correction or estimated probability of identity.
export function assessPoiCandidate(item,neighbors=[]){
 const lat=number(item.lat),lng=number(item.lng),payload=item.raw_payload||{};
 const zone=lat===null||lng===null?null:serviceZoneForPoint(lng,lat);
 const flags=[];
 flag(!zone,'OUTSIDE_PRODUCT_ZONE',flags);
 flag(!String(item.address||'').trim(),'MISSING_ADDRESS',flags);
 const knownPayload=item.source==='OSM'||item.source==='LICENSED_FEED';
 const sourceLat=knownPayload?number(payload.lat):null,sourceLng=knownPayload?number(payload.lng):null;
 const drift=sourceLat===null||sourceLng===null||lat===null||lng===null?null:haversine(lat,lng,sourceLat,sourceLng);
 flag(drift!==null&&drift>=30,'SOURCE_COORDINATE_CHANGED',flags);
 flag(knownPayload&&payload.name&&normalize(payload.name)!==normalize(item.name),'SOURCE_NAME_CHANGED',flags);
 flag(item.source==='LICENSED_FEED'&&payload.address&&normalize(payload.address)!==normalize(item.address),'SOURCE_ADDRESS_DIFFERS',flags);
 const coordinateEvidence=item.source==='OSM'&&payload.geometry==='BOUNDING_BOX_CENTER'?'OSM_APPROXIMATE_CENTER':item.source==='OSM'?'OSM_REPORTED_POINT':item.source==='LICENSED_FEED'&&payload.coordinateEvidence==='SCHEMA_ORG_REPORTED'?'SCHEMA_ORG_REPORTED':item.source==='LICENSED_FEED'?'FEED_REPORTED':'OVERTURE_REPORTED';
 flag(coordinateEvidence==='OSM_APPROXIMATE_CENTER','APPROXIMATE_CENTER',flags);
 flag(item.source!=='OVERTURE','PUBLICATION_LOCKED',flags);
 const matches=[];
 for(const row of neighbors){
  const distance=number(row.distance_m);
  if(distance===null||distance<0||distance>250)continue;
  const score=similarity(item.name,row.name),sameCategory=Boolean(item.mapped_category_slug&&item.mapped_category_slug===row.category_slug);
  const sameName=Boolean(normalize(item.name)&&normalize(item.name)===normalize(row.name));
  // A nearby point alone, generic name or same chain is insufficient.
  if(score<0.5&&!sameName)continue;
  const signal=sameName&&sameCategory&&distance<=80?'STRONG_NAME_CATEGORY_NEARBY':score>=0.75&&distance<=140?'SIMILAR_NAME_NEARBY':'CHECK_MANUALLY';
  matches.push({id:String(row.id),kind:row.kind,source:row.source,name:row.name,categorySlug:row.category_slug||null,distanceMeters:Math.round(distance),
   sameCategory,signal,status:row.state});
 }
 matches.sort((a,b)=>({STRONG_NAME_CATEGORY_NEARBY:0,SIMILAR_NAME_NEARBY:1,CHECK_MANUALLY:2}[a.signal])-({STRONG_NAME_CATEGORY_NEARBY:0,SIMILAR_NAME_NEARBY:1,CHECK_MANUALLY:2}[b.signal])||a.distanceMeters-b.distanceMeters);
 return {id:String(item.id),name:item.name,source:item.source,status:item.import_status,
  coordinates:{lat,lng,evidence:coordinateEvidence,zone:zone?{id:zone.id,name:zone.name}:null,sourceDriftMeters:drift},
  lastSeenAt:item.last_seen_at||null,flags,matches:matches.slice(0,12),
  notice:'Chỉ là tín hiệu đối chiếu nội bộ, không chứng minh cùng địa điểm, địa giới hành chính, vị trí chính xác hoặc quyền xuất bản.'};
}
export async function getPoiCandidateReview(id,client=pool){
 if(typeof id!=='string'||!/^[1-9]\d{0,18}$/.test(id)||BigInt(id)>9223372036854775807n)throw new AppError('Mã địa điểm không hợp lệ.',400);
 const {rows:[item]}=await client.query(`SELECT ip.id,ip.name,ip.source,ip.external_id,ip.mapped_category_slug,ip.address,ip.raw_payload,
  ip.import_status,ip.last_seen_at,ST_X(ip.location) AS lng,ST_Y(ip.location) AS lat
  FROM imported_places ip WHERE ip.id=$1 AND ip.source IN ('OVERTURE','OSM','LICENSED_FEED')
  AND ip.mapped_category_slug IS DISTINCT FROM 'bat-dong-san'`,[id]);
 if(!item)throw new AppError('Không tìm thấy địa điểm chờ đối chiếu.',404);
 const {rows}=await client.query(`WITH origin AS (SELECT ST_SetSRID(ST_MakePoint($1,$2),4326) AS point)
 SELECT * FROM (
  (SELECT 'PUBLIC'::text AS kind,p.id,p.source,p.name,c.slug AS category_slug,p.status AS state,
    ST_Distance(p.location::geography,o.point::geography) AS distance_m
   FROM places p JOIN categories c ON c.id=p.category_id CROSS JOIN origin o
   WHERE p.status='PUBLISHED' AND c.slug<>'bat-dong-san'
     AND p.location && ST_Expand(o.point,0.004)
     AND ST_DWithin(p.location::geography,o.point::geography,250)
   ORDER BY distance_m,p.id LIMIT 40)
  UNION ALL
  (SELECT 'STAGING'::text,ip.id,ip.source,ip.name,ip.mapped_category_slug,ip.import_status,
    ST_Distance(ip.location::geography,o.point::geography)
   FROM imported_places ip CROSS JOIN origin o
   WHERE ip.id<>$3 AND ip.source IN ('OVERTURE','OSM','LICENSED_FEED')
     AND ip.import_status IN ('NEW','REVIEW','DUPLICATE')
     AND ip.mapped_category_slug IS DISTINCT FROM 'bat-dong-san'
     AND ip.location && ST_Expand(o.point,0.004)
     AND ST_DWithin(ip.location::geography,o.point::geography,250)
   ORDER BY ST_Distance(ip.location::geography,o.point::geography),ip.id LIMIT 40)
 ) nearby`,[Number(item.lng),Number(item.lat),id]);
 return assessPoiCandidate(item,rows);
}
