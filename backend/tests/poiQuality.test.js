import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/database/pool.js';
import {randomUUID} from 'node:crypto';
import {SERVICE_AREA_ZONES} from '../src/config/mapCoverage.js';
import {getPoiCoverageAudit} from '../src/services/poiCoverage.service.js';
import {poiQualityFilter} from '../src/services/poiQualityRules.js';
import {listImportedPlaces} from '../src/services/placeImport.service.js';
test('quality filters are allowlisted and limited to pending non-housing candidates',async()=>{
 assert.equal(poiQualityFilter(),null);
 assert.match(poiQualityFilter('MISSING_ADDRESS'),/BTRIM/);
 assert.match(poiQualityFilter('MISSING_CATEGORY'),/NOT EXISTS/);
 assert.match(poiQualityFilter('STALE'),/90 days/);
 assert.match(poiQualityFilter('CLOSED'),/permanently_closed/);
 for(const key of ['__proto__','DROP TABLE','constructor',null])assert.throws(()=>poiQualityFilter(key));
 await listImportedPlaces({source:'OSM',quality:'STALE',zoneId:'hoa-lac',limit:20},{query:async(sql,args)=>{
  assert.match(sql,/ip.import_status IN \('NEW','REVIEW'\)/);assert.match(sql,/bat-dong-san/);
  assert.match(sql,/ORDER BY ST_Distance/);assert.match(sql,/90 days/);
  assert.equal(args[1],'hoa-lac');assert.equal(args[2],'OSM');assert.equal(args[3],20);return {rows:[]};
 }});
 await assert.rejects(listImportedPlaces({zoneId:'not-real'},{query:()=>assert.fail()}),/Vùng phục vụ/);
 await assert.rejects(listImportedPlaces({quality:'DROP TABLE'},{query:()=>assert.fail()}),/Bộ lọc/);
});
test('PG quality counts and filtered queue agree for overlapping issues, zone and pending-only rows',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const zone=SERVICE_AREA_ZONES.find(z=>z.id==='hoa-lac'),[lng,lat]=zone.center,token=randomUUID();
  const before=await getPoiCoverageAudit(db);
  const insert=async(suffix,{status='NEW',category='sieu-thi',address=null,old=false,operating=null}={})=>{
   const {rows}=await db.query("INSERT INTO imported_places(source,external_id,name,mapped_category_slug,address,location,confidence,import_status,operating_status,last_seen_at) VALUES('OVERTURE',$1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326),0.9,$7,$8,CASE WHEN $9 THEN NOW()-INTERVAL '100 days' ELSE NOW() END) RETURNING id",[token+':'+suffix,'QA '+token+' '+suffix,category,address,lng,lat,status,operating,old]);
   return String(rows[0].id);
  };
  const stale=await insert('stale',{old:true}),missing=await insert('missing',{category:null,address:'QA address',operating:'temporarily_closed',status:'REVIEW'});
  await insert('rejected',{old:true,category:null,status:'REJECTED'});
  await insert('complete',{address:'QA address'});
  const {rows:[publicPlace]}=await db.query("INSERT INTO places(name,slug,category_id,location,status,source,last_verified_at) SELECT $1,$2,id,ST_SetSRID(ST_MakePoint($3,$4),4326),'PUBLISHED','ADMIN',NULL FROM categories WHERE slug='an-uong' RETURNING id",['QA '+token,'qa-'+token,lng,lat]);
  assert.ok(publicPlace.id);
  const after=await getPoiCoverageAudit(db);
  assert.equal(after.quality.publishedMissingPhoto-before.quality.publishedMissingPhoto,1);
  assert.equal(after.quality.publishedNeedsVerification-before.quality.publishedNeedsVerification,1);
  assert.equal(after.quality.publishedEssentialsComplete-before.quality.publishedEssentialsComplete,0);
  assert.equal(after.quality.pendingMissingAddress-before.quality.pendingMissingAddress,1);
  assert.equal(after.quality.pendingMissingCategory-before.quality.pendingMissingCategory,1);
  assert.equal(after.quality.pendingStale-before.quality.pendingStale,1);
  assert.equal(after.quality.pendingClosed-before.quality.pendingClosed,1);
  for(const [quality,id] of [['MISSING_ADDRESS',stale],['MISSING_CATEGORY',missing],['STALE',stale],['CLOSED',missing]]){
   const rows=await listImportedPlaces({quality,zoneId:zone.id,source:'OVERTURE',q:token},db);
   assert.deepEqual(rows.map(x=>String(x.id)),[id]);
  }
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
