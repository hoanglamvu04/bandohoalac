import {pool} from '../database/pool.js';
import {SERVICE_AREA_ZONES} from '../config/mapCoverage.js';
const priority=['sieu-thi','truong-hoc','y-te','co-quan','giao-thong','nhien-lieu-sac','ngan-hang-atm','an-uong','cafe','dich-vu'];
export async function getPoiCoverageAudit(client=pool){
 const input=SERVICE_AREA_ZONES.map(z=>({id:z.id,lng:z.center[0],lat:z.center[1],radius:z.radiusMeters}));
 const {rows}=await client.query(`WITH zones AS (
  SELECT id,ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography AS center,radius
  FROM jsonb_to_recordset($1::jsonb) AS x(id text,lng float8,lat float8,radius int)
 ), inventory AS (
  SELECT p.source,c.slug AS category,p.location,'PUBLISHED'::text AS state
  FROM places p JOIN categories c ON c.id=p.category_id
  WHERE p.status='PUBLISHED' AND c.slug<>'bat-dong-san' AND p.slug NOT LIKE 'demo-thach-that-2026-%'
  UNION ALL
  SELECT source,COALESCE(mapped_category_slug,'unmapped'),location,import_status FROM imported_places
  WHERE source IN ('OSM','OVERTURE','LICENSED_FEED') AND mapped_category_slug IS DISTINCT FROM 'bat-dong-san'
 )
 SELECT z.id AS zone,i.category,i.source,i.state,COUNT(*)::int AS count
 FROM inventory i CROSS JOIN LATERAL (
  SELECT id FROM zones WHERE ST_DWithin(i.location::geography,center,radius)
  ORDER BY ST_Distance(i.location::geography,center),id LIMIT 1
 ) z GROUP BY z.id,i.category,i.source,i.state ORDER BY z.id,i.category,i.source,i.state`,[JSON.stringify(input)]);
 const totals=()=>({published:0,pending:0,duplicates:0,approved:0,rejected:0});
 const zones=SERVICE_AREA_ZONES.map(z=>({id:z.id,name:z.name,...totals(),categories:Object.create(null),sources:Object.create(null),zeroPriorityCategories:[]}));
 const index=new Map(zones.map(z=>[z.id,z]));
 for(const row of rows){
  const z=index.get(row.zone),metric=({PUBLISHED:'published',NEW:'pending',REVIEW:'pending',DUPLICATE:'duplicates',APPROVED:'approved',REJECTED:'rejected'})[row.state];
  if(!z||!metric)continue;
  const n=Number(row.count)||0,c=z.categories[row.category]||={published:0,pending:0},source=z.sources[row.source]||=totals();
  z[metric]+=n;source[metric]+=n;if(metric==='published'||metric==='pending')c[metric]+=n;
 }
 for(const z of zones)z.zeroPriorityCategories=priority.filter(c=>!z.categories[c]?.published);
 return {generatedAt:new Date().toISOString(),scope:'NON_HOUSING_POI_PRODUCT_ZONES',zones,
  totals:zones.reduce((a,z)=>{for(const k of Object.keys(a))a[k]+=z[k];return a;},totals()),
  warning:'Số đếm trong kho HOLA, không phải tổng địa điểm thực tế; vùng phục vụ gần đúng, không phải địa giới hành chính.'};
}
