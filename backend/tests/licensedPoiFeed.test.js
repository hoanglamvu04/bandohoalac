import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,symlink,rm} from 'node:fs/promises';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {stageLicensedPoiFeed,approveImportedPlaceInTransaction} from '../src/services/placeImport.service.js';
import path from 'node:path';
import {approvedPoiFeedConfig,licensedPoiFeedStatus,normalizeLicensedPoi,collectLicensedPoiFeeds} from '../src/services/licensedPoiFeed.service.js';

const source={id:'shop-demo',file:'directory.json',name:'QA directory',permissionRef:'QA-agreement',stagingPermissionConfirmed:true};
const env={HOLA_POI_FEED_DIR:'/tmp/hola-test',HOLA_POI_FEEDS_JSON:JSON.stringify([source])};
const poi={id:'market-1',name:'Chợ QA',categorySlug:'sieu-thi',lat:21.0268665,lng:105.51716,address:'QA Hòa Lạc',phone:'0999999999',sourceUrl:'https://example.invalid/shop?secret=x'};
test('registry is operator-only, bounded and explicitly permissioned',()=>{
 assert.deepEqual(approvedPoiFeedConfig({}).feeds,[]);
 assert.deepEqual(approvedPoiFeedConfig({HOLA_POI_FEEDS_JSON:'[]'}).feeds,[]);
 assert.equal(licensedPoiFeedStatus(env).configured,true);
 for(const entry of [{...source,file:'../private.json'},{...source,file:'https://example.org/a.json'},{...source,permissionRef:''},{...source,stagingPermissionConfirmed:false}])assert.throws(()=>approvedPoiFeedConfig({...env,HOLA_POI_FEEDS_JSON:JSON.stringify([entry])}));
 assert.equal(licensedPoiFeedStatus({...env,HOLA_POI_FEEDS_JSON:'bad'}).configurationError,true);
});
test('normalization refuses fabricated coordinates, housing and unsafe links; no raw PII',()=>{
 const record=normalizeLicensedPoi(poi,source);
 assert.equal(record.externalId,'shop-demo:market-1');assert.equal(record.phone,null);assert.equal(record.confidence,null);assert.equal(record.rawPayload.sourceUrl,'https://example.invalid/shop');assert.ok(!JSON.stringify(record).includes('0999999999'));
 assert.equal(normalizeLicensedPoi({...poi,categorySlug:'bat-dong-san'},source),null);
 assert.equal(normalizeLicensedPoi({...poi,lat:'21.02'},source),null);
 assert.equal(normalizeLicensedPoi({...poi,lat:0},source),null);
 assert.equal(normalizeLicensedPoi({...poi,sourceUrl:'javascript:alert(1)'},source).rawPayload.sourceUrl,null);
});
test('approved local feed is read atomically, deduplicated and symlinks refused',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'hola-poi-qa-'));
 try{
  const config=approvedPoiFeedConfig({...env,HOLA_POI_FEED_DIR:directory});
  await writeFile(path.join(directory,source.file),JSON.stringify({version:1,sourceId:source.id,records:[poi,poi,{...poi,id:'invalid',categorySlug:'bat-dong-san'}]}));
  const batch=await collectLicensedPoiFeeds(config);assert.equal(batch.received,3);assert.equal(batch.records.length,1);assert.equal(batch.skipped,2);
  await symlink(path.join(directory,source.file),path.join(directory,'link.json'));
  await assert.rejects(collectLicensedPoiFeeds({...config,feeds:[{...source,file:'link.json'}]}),/Không đọc được/);
  await writeFile(path.join(directory,source.file),JSON.stringify({version:1,sourceId:'wrong',records:[poi]}));
  await assert.rejects(collectLicensedPoiFeeds(config),/Không đọc được/);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('PG approved feed is idempotent, retains review state and cannot publish',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const tag=randomUUID(),candidate=normalizeLicensedPoi({...poi,id:tag,name:'QA feed '+tag},source);
  const batch={records:[candidate],received:1,skipped:0};
  const first=await stageLicensedPoiFeed(batch,{client:db});assert.equal(first.review,1);
  const {rows:[row]}=await db.query("SELECT id,phone,confidence,raw_payload FROM imported_places WHERE source='LICENSED_FEED' AND external_id=$1",[candidate.externalId]);
  assert.equal(row.phone,null);assert.equal(row.confidence,null);assert.equal(row.raw_payload.permissionRef,source.permissionRef);
  await assert.rejects(approveImportedPlaceInTransaction(row.id,'7',db),e=>e.statusCode===403);
  await db.query("UPDATE imported_places SET name='Reviewer corrected',import_status='REJECTED' WHERE id=$1",[row.id]);
  await stageLicensedPoiFeed(batch,{client:db});
  const {rows:[current]}=await db.query('SELECT name,import_status FROM imported_places WHERE id=$1',[row.id]);
  assert.equal(current.name,'Reviewer corrected');assert.equal(current.import_status,'REJECTED');
  assert.equal((await db.query("SELECT id FROM places WHERE external_source='LICENSED_FEED' AND external_id=$1",[candidate.externalId])).rowCount,0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM data_sources WHERE source_key='LICENSED_POI_FEEDS' AND enabled=false AND auto_publish_threshold IS NULL")).rows[0].n,1);
 }finally{await db.query('ROLLBACK');db.release();}
});
test('feed skip diagnostics are bounded counts and all-invalid batch fails with reasons',async()=>{
 const config=approvedPoiFeedConfig(env);
 const rows=[poi,poi,{...poi,id:'missing',lat:null},{...poi,id:'outside',lat:0},{...poi,id:'housing',categorySlug:'bat-dong-san'},{id:'invalid'}];
 const batch=await collectLicensedPoiFeeds(config,{read:async()=>rows});
 assert.equal(batch.received,6);assert.equal(batch.skipped,5);
 assert.deepEqual(batch.diagnostics,{invalid:1,unsupportedCategory:1,missingCoordinates:1,outsideCoverage:1,duplicateId:1});
 await assert.rejects(collectLicensedPoiFeeds(config,{read:async()=>[{...poi,lat:null}]}),e=>e.details.received===1&&e.details.feedDiagnostics.missingCoordinates===1);
});
test.after(async()=>pool.end());
