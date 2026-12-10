import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {getImportedPlacesStats,selectHighConfidenceImportIds,approveHighConfidenceImportedPlaces,approveImportedPlaceInTransaction} from '../src/services/placeImport.service.js';

test('bulk counts and selection use shared gates',async()=>{
 const db={query:async(sql,args)=>{
  assert.match(sql,/ST_DWithin/);assert.match(sql,/jsonb_to_recordset/);
  assert.match(sql,/ip\.source='OVERTURE'/);assert.match(sql,/ip\.duplicate_of_place_id IS NULL/);
  assert.match(sql,/categories c WHERE c.slug=ip.mapped_category_slug/);
  assert.match(sql,/temporarily_closed/);assert.match(sql,/permanently_closed/);
  assert.equal(JSON.parse(args[0]).length,9);
  return {rows:sql.includes('ready_high_confidence')?[{ready_high_confidence:2}]:[{id:1},{id:2}]};
 }};
 assert.equal((await getImportedPlacesStats({source:'OVERTURE'},db)).readyHighConfidence,2);
 assert.deepEqual((await selectHighConfidenceImportIds({},db)).rows,[{id:1},{id:2}]);
});
test('bulk result separates approved, duplicates, prior approvals and safe errors',async()=>{
 const rows=[1,2,3,4,5].map(id=>({id}));
 const result=await approveHighConfidenceImportedPlaces({reviewerId:'7'},{client:{query:async()=>({rows})},approveOne:async(id,reviewer,options)=>{
  assert.equal(reviewer,'7');assert.equal(options.bulk,true);assert.equal(options.minConfidence,0.8);
  if(id===1)return {importedPlaceId:'1',placeId:'11'};
  if(id===2)return {skipped:true,reasonCode:'DUPLICATE'};
  if(id===3)return {alreadyApproved:true};
  if(id===4)throw Object.assign(new Error('private row contents'),{code:'23514'});
  throw Error('private connection string');
 }});
 assert.equal(result.requested,5);assert.equal(result.approvedCount,1);assert.equal(result.skippedCount,2);assert.equal(result.duplicateCount,1);assert.equal(result.failedCount,2);
 assert.ok(result.reasons.some(x=>x.message.includes('23514')));
 assert.ok(!JSON.stringify(result).includes('private'));
});
test('PG bulk selector excludes invalid and locked candidates; publishes Overture and classifies late duplicate',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const token=randomUUID(),base='QA bulk '+token;
  const insert=async(suffix,{source='OVERTURE',category='sieu-thi',status='NEW',operating=null,lng=105.51716,lat=21.0268665,name=base+' '+suffix}={})=>{
   const {rows}=await db.query("INSERT INTO imported_places(source,external_id,name,mapped_category_slug,location,confidence,import_status,operating_status) VALUES($1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326),1,$7,$8) RETURNING id",[source,token+':'+suffix,name,category,lng,lat,status,operating]);return String(rows[0].id);
  };
  const before=await getImportedPlacesStats({source:'OVERTURE'},db);
  const valid=await insert('valid'),duplicate=await insert('duplicate',{name:base+' valid'});
  const excluded=[];
  for(const [id,opts] of [['outside',{lng:105.8,lat:21.5}],['badcategory',{category:'not-a-category'}],['closed',{operating:'temporarily_closed'}],['osm',{source:'OSM'}],['licensed',{source:'LICENSED_FEED'}],['rejected',{status:'REJECTED'}],['housing',{category:'bat-dong-san'}]])excluded.push(await insert(id,opts));
  const after=await getImportedPlacesStats({source:'OVERTURE'},db);assert.equal(after.readyHighConfidence-before.readyHighConfidence,2);
  const ids=(await selectHighConfidenceImportIds({minConfidence:1,limit:200},db)).rows.map(x=>String(x.id));
  assert.ok(ids.includes(valid));assert.ok(ids.includes(duplicate));assert.ok(excluded.every(id=>!ids.includes(id)));
  const first=await approveImportedPlaceInTransaction(valid,null,db,{bulk:true,minConfidence:1});assert.ok(first.placeId);
  const second=await approveImportedPlaceInTransaction(duplicate,null,db,{bulk:true,minConfidence:1});assert.equal(second.reasonCode,'DUPLICATE');assert.equal(second.skipped,true);
  const {rows:[state]}=await db.query('SELECT import_status,duplicate_of_place_id FROM imported_places WHERE id=$1',[duplicate]);assert.equal(state.import_status,'DUPLICATE');assert.equal(String(state.duplicate_of_place_id),first.placeId);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM places WHERE external_source=$1 AND external_id LIKE $2',['OVERTURE',token+':%'])).rows[0].n,1);
  assert.equal((await getImportedPlacesStats({source:'OVERTURE'},db)).readyHighConfidence,before.readyHighConfidence);
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
