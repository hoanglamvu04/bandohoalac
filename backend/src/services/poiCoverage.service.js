import {pool} from '../database/pool.js';
import {SERVICE_AREA_ZONES} from '../config/mapCoverage.js';
import {POI_QUALITY_ISSUES} from './poiQualityRules.js';
const priority=['sieu-thi','truong-hoc','y-te','co-quan','giao-thong','nhien-lieu-sac','ngan-hang-atm','an-uong','cafe','dich-vu'];
export async function getPoiCoverageAudit(client=pool){
 const input=SERVICE_AREA_ZONES.map(z=>({id:z.id,lng:z.center[0],lat:z.center[1],radius:z.radiusMeters}));
 const {rows}=await client.query(`WITH zones AS (
  SELECT id,ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography AS center,radius
  FROM jsonb_to_recordset($1::jsonb) AS x(id text,lng float8,lat float8,radius int)
 ), inventory AS (
  SELECT p.source,c.slug AS category,p.location,'PUBLISHED'::text AS state,
    NULLIF(BTRIM(COALESCE(p.address,'')),'') IS NULL AS missing_address,
    FALSE AS missing_category,FALSE AS stale,FALSE AS closed,
    NULLIF(BTRIM(COALESCE(p.opening_hours,'')),'') IS NULL AS missing_hours,
    NOT EXISTS(SELECT 1 FROM place_images pi WHERE pi.place_id=p.id AND NULLIF(BTRIM(pi.url),'') IS NOT NULL) AS missing_photo,
    (p.last_verified_at IS NULL OR p.last_verified_at<NOW()-INTERVAL '90 days') AS needs_verification
  FROM places p JOIN categories c ON c.id=p.category_id
  WHERE p.status='PUBLISHED' AND c.slug<>'bat-dong-san' AND p.slug NOT LIKE 'demo-thach-that-2026-%'
  UNION ALL
  SELECT ip.source,COALESCE(ip.mapped_category_slug,'unmapped'),ip.location,ip.import_status,
    (${POI_QUALITY_ISSUES.MISSING_ADDRESS}),
    (${POI_QUALITY_ISSUES.MISSING_CATEGORY}),
    (${POI_QUALITY_ISSUES.STALE}),
    (${POI_QUALITY_ISSUES.CLOSED}),FALSE,FALSE,FALSE
  FROM imported_places ip
  WHERE ip.source IN ('OSM','OVERTURE','LICENSED_FEED') AND ip.mapped_category_slug IS DISTINCT FROM 'bat-dong-san'
 )
 SELECT z.id AS zone,i.category,i.source,i.state,COUNT(*)::int AS count,
  COUNT(*) FILTER(WHERE i.missing_address)::int AS missing_address,
  COUNT(*) FILTER(WHERE i.missing_category)::int AS missing_category,
  COUNT(*) FILTER(WHERE i.stale)::int AS stale,
  COUNT(*) FILTER(WHERE i.closed)::int AS closed,
  COUNT(*) FILTER(WHERE i.missing_hours)::int AS missing_hours,
  COUNT(*) FILTER(WHERE i.missing_photo)::int AS missing_photo,
  COUNT(*) FILTER(WHERE i.needs_verification)::int AS needs_verification,
  COUNT(*) FILTER(WHERE NOT i.missing_address AND NOT i.missing_hours AND NOT i.missing_photo AND NOT i.needs_verification)::int AS essentials_complete
 FROM inventory i CROSS JOIN LATERAL (
  SELECT id FROM zones WHERE ST_DWithin(i.location::geography,center,radius,false)
  ORDER BY ST_Distance(i.location::geography,center,false),id LIMIT 1
 ) z GROUP BY z.id,i.category,i.source,i.state ORDER BY z.id,i.category,i.source,i.state`,[JSON.stringify(input)]);
 const totals=()=>({published:0,pending:0,duplicates:0,approved:0,rejected:0});
 const quality=()=>({pendingMissingAddress:0,pendingMissingCategory:0,pendingStale:0,pendingClosed:0,publishedMissingAddress:0,publishedMissingHours:0,publishedMissingPhoto:0,publishedNeedsVerification:0,publishedEssentialsComplete:0});
 const qualityBySource=Object.create(null);
 const zones=SERVICE_AREA_ZONES.map(z=>({id:z.id,name:z.name,...totals(),quality:quality(),categories:Object.create(null),sources:Object.create(null),zeroPriorityCategories:[]}));
 const index=new Map(zones.map(z=>[z.id,z]));
 for(const row of rows){
  const z=index.get(row.zone),metric=({PUBLISHED:'published',NEW:'pending',REVIEW:'pending',DUPLICATE:'duplicates',APPROVED:'approved',REJECTED:'rejected'})[row.state];
  if(!z||!metric)continue;
  const n=Number(row.count)||0,c=z.categories[row.category]||={published:0,pending:0,quality:quality()},source=z.sources[row.source]||=totals();
  z[metric]+=n;source[metric]+=n;if(metric==='published'||metric==='pending')c[metric]+=n;
  const qs=qualityBySource[row.source]||=quality();
  const values=metric==='pending'?{pendingMissingAddress:row.missing_address,pendingMissingCategory:row.missing_category,pendingStale:row.stale,pendingClosed:row.closed}:
    metric==='published'?{publishedMissingAddress:row.missing_address,publishedMissingHours:row.missing_hours,publishedMissingPhoto:row.missing_photo,publishedNeedsVerification:row.needs_verification,publishedEssentialsComplete:row.essentials_complete}:{};
  for(const [key,value] of Object.entries(values)){const count=Number(value)||0;z.quality[key]+=count;qs[key]+=count;c.quality[key]+=count;}
 }
 for(const z of zones)z.zeroPriorityCategories=priority.filter(c=>!z.categories[c]?.published);
 return {generatedAt:new Date().toISOString(),scope:'NON_HOUSING_POI_PRODUCT_ZONES',zones,
  totals:zones.reduce((a,z)=>{for(const k of Object.keys(a))a[k]+=z[k];return a;},totals()),
  quality:zones.reduce((a,z)=>{for(const k of Object.keys(a))a[k]+=z.quality[k];return a;},quality()),qualityBySource,
  qualityNote:'Các lỗi có thể cùng nằm trên một hồ sơ. Dữ liệu chưa thấy trong 90 ngày cần kiểm tra lại, không có nghĩa cửa hàng đã đóng. Giờ mở cửa trống là thiếu thông tin, không phải đóng cửa. Có ảnh nghĩa là có bản ghi ảnh, chưa chứng minh ảnh thật. Hồ sơ đủ cơ bản có địa chỉ, giờ mở cửa, ảnh và xác minh trong 90 ngày.',
  warning:'Số đếm trong kho HOLA, không phải tổng địa điểm thực tế; vùng phục vụ gần đúng, không phải địa giới hành chính.'};
}
