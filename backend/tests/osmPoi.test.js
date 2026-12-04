import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {stageOsmElements,approveImportedPlaceInTransaction} from '../src/services/placeImport.service.js';
import {normalizeOsmElement,buildOsmQuery,osmQueryTiles,fetchOsmElements,OSM_ENDPOINT} from '../src/services/osmPoi.service.js';
import {getPoiCoverageAudit} from '../src/services/poiCoverage.service.js';
import {pool} from '../src/database/pool.js';
const poi=(tags={},extra={})=>({type:'node',id:123456,lon:105.51716,lat:21.0268665,tags:{name:'QA market',amenity:'marketplace',...tags},...extra});
test('OSM uses stable ID, real public tags and source attribution, no confidence or contacts',()=>{
 const r=normalizeOsmElement(poi({'name:vi':'Chợ QA',phone:'0987654321'}));
 assert.equal(r.name,'Chợ QA');assert.equal(r.source,'OSM');assert.equal(r.externalId,'node/123456');assert.equal(r.mappedCategorySlug,'sieu-thi');assert.equal(r.confidence,null);assert.equal(r.phone,null);assert.equal(r.rawPayload.license,'ODbL-1.0');assert.ok(!JSON.stringify(r.rawPayload).includes('0987654321'));
 const w=normalizeOsmElement(poi({amenity:undefined,shop:'supermarket'},{type:'way',center:{lon:105.518,lat:21.026}}));
 assert.equal(w.externalId,'way/123456');assert.equal(w.mappedCategorySlug,'sieu-thi');assert.equal(w.rawPayload.geometry,'BOUNDING_BOX_CENTER');
 for(const x of [poi({name:''}),poi({access:'private'}),poi({disused:'yes'}),poi({amenity:undefined,tourism:'hotel'}),poi({amenity:undefined,building:'apartments'}),poi({},{lon:0,lat:0}),poi({},{lon:null}),poi({},{id:'1'})])assert.equal(normalizeOsmElement(x),null);
});
test('OSM fetch is fixed, sequential, bounded, rejects partial and oversized responses',async()=>{
 assert.equal(osmQueryTiles().length,4);assert.match(buildOsmQuery(osmQueryTiles()[0]),/marketplace/);assert.match(buildOsmQuery(osmQueryTiles()[0]),/supermarket/);assert.throws(()=>buildOsmQuery([0,0,180,90]));
 let calls=0,pauses=0;
 const elements=await fetchOsmElements({pause:async()=>{pauses++},fetchImpl:async(url,options)=>{calls++;assert.equal(url,OSM_ENDPOINT);assert.equal(options.redirect,'error');assert.equal(options.method,'POST');assert.ok(options.body.get('data').includes('out center'));return new Response(JSON.stringify({elements:[poi()]}));}});
 assert.equal(calls,4);assert.equal(pauses,3);assert.equal(elements.length,1);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response(JSON.stringify({remark:'timeout',elements:[poi()]}))}),/incomplete/);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response('',{status:429})}),/429/);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response('{}',{headers:{'content-length':'99999999'}})}),/too large/);
});
test('Coverage includes nine zones, no housing, separate public and review counts',async()=>{
 const report=await getPoiCoverageAudit({query:async(sql,args)=>{assert.match(sql,/ST_DWithin/);assert.match(sql,/LIMIT 1/);assert.match(sql,/bat-dong-san/);assert.equal(JSON.parse(args[0]).length,9);
 return {rows:[{zone:'hoa-lac',category:'sieu-thi',source:'ADMIN',state:'PUBLISHED',count:2},{zone:'hoa-lac',category:'sieu-thi',source:'OSM',state:'REVIEW',count:3}]};}});
 assert.equal(report.zones.length,9);assert.equal(report.totals.published,2);assert.equal(report.totals.pending,3);assert.ok(!report.zones.find(z=>z.id==='hoa-lac').zeroPriorityCategories.includes('sieu-thi'));
});
test('OSM approval is blocked even with a reviewer and a mapped category',async()=>{
 let calls=0;
 await assert.rejects(approveImportedPlaceInTransaction('1','7',{query:async(sql)=>{
  calls++;
  if(calls===1){assert.match(sql,/pg_advisory_xact_lock/);return {rows:[]};}
  assert.match(sql,/FOR UPDATE/);return {rows:[{id:'1',source:'OSM',import_status:'REVIEW',mapped_category_slug:'sieu-thi',lng:105.526,lat:21.017}]};
 }}),error=>Number(error.statusCode||error.status)===403);
 assert.equal(calls,2);
});
test('PG OSM stages only, deduplicates and preserves review decisions',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const token=randomUUID(),id=Date.now()*100+Math.floor(Math.random()*100),name='QA OSM '+token,item=poi({name},{id,lon:105.526,lat:21.017}),ext='node/'+id;
  const a=await stageOsmElements([item,item],{client:db});assert.equal(a.staged,1);assert.equal(a.review,1);assert.equal(a.skipped,1);
  await db.query("UPDATE imported_places SET name='Reviewer corrected',import_status='REJECTED' WHERE source='OSM' AND external_id=$1",[ext]);
  await stageOsmElements([item],{client:db});
  const {rows:[r]}=await db.query("SELECT name,import_status,confidence,phone FROM imported_places WHERE source='OSM' AND external_id=$1",[ext]);
  assert.equal(r.name,'Reviewer corrected');assert.equal(r.import_status,'REJECTED');assert.equal(r.confidence,null);assert.equal(r.phone,null);
  assert.equal((await db.query("SELECT id FROM places WHERE external_source='OSM' AND external_id=$1",[ext])).rowCount,0);
  await db.query("INSERT INTO places(name,slug,category_id,location,status,source) VALUES($1,$2,(SELECT id FROM categories WHERE slug='sieu-thi'),ST_SetSRID(ST_MakePoint(105.526,21.017),4326),'PUBLISHED','ADMIN')",[name,token]);
  const b=await stageOsmElements([{...item,id:id+1}],{client:db});assert.equal(b.duplicates,1);
  assert.equal((await getPoiCoverageAudit(db)).zones.length,9);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM data_sources WHERE source_key='OSM_PLACES' AND enabled=false AND auto_publish_threshold IS NULL")).rows[0].n,1);
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
