import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {normalizeAiPlace,aiPlaceIssues,previewAiPlaces,stageAiPlacesInTransaction,createAiDraftInTransaction,rejectAiPlaceInTransaction,listAiPlaces,validateAiPhotoRights,attachAiPhotoAssets,aiPhotoTarget} from '../src/services/aiPlaceImport.service.js';

const date='2026-01-01';
const base={name:'QA '+randomUUID(),categorySlug:'truong-hoc',subtype:'preschool',lat:21.015,lng:105.515,observedOn:date,sources:[{kind:'FIELD_SURVEY',url:null,permissionRef:'QA synthetic survey',fields:['name','coordinates']}],images:[]};
const doc=places=>({schemaVersion:1,places});
test('AI import: optional fields remain null, reference-only never authorizes data, strict schema',()=>{
 const lead=normalizeAiPlace({name:'Lead QA',referenceUrl:'https://www.google.com/maps/place/QA?token=discard'});
 assert.equal(lead.lat,null);assert.equal(lead.lng,null);assert.equal(lead.status,'PENDING');assert.equal(lead.referenceUrl,'https://www.google.com/maps/place/QA');
 assert.ok(aiPlaceIssues(lead).issues.includes('MISSING_COORDINATES'));
 assert.ok(aiPlaceIssues(lead).issues.includes('MISSING_EVIDENCE'));
 assert.deepEqual(aiPlaceIssues(normalizeAiPlace(base)).issues,[]);
 const reference=normalizeAiPlace({...base,sources:[{kind:'REFERENCE_ONLY',url:'https://maps.app.goo.gl/qa',fields:['name','coordinates']}]});
 assert.ok(aiPlaceIssues(reference).issues.includes('MISSING_EVIDENCE'));
 for(const change of [
  {lat:null},{lat:'21.015'},{categorySlug:'bat-dong-san'},{subtype:'universityx'},{status:'PUBLISHED'},{verificationStatus:'VERIFIED'},
  {observedOn:'2026-02-30'},{observedOn:'2999-01-01'},{website:'javascript:alert(1)'},{website:'https://127.0.0.1/a'},
  {sources:[{kind:'AUTHORIZED_PUBLIC_SOURCE',url:'https://www.google.com/maps/place/QA',permissionRef:'QA',fields:['name','coordinates']}]},
  {images:[{url:'https://lh3.googleusercontent.com/photo',rights:'LICENSED',permissionRef:'QA'}]},
  {images:[{url:'https://example.org/image.jpg',rights:'OWNER_PERMISSION'}]},
  {description:'<script>test</script>'},{external_id:'anything'}
 ])assert.throws(()=>normalizeAiPlace({...base,...change}),e=>e.statusCode===400);
 assert.ok(aiPlaceIssues(normalizeAiPlace({...base,address:'QA address'})).missingEvidence.includes('address'));
 assert.ok(aiPlaceIssues(normalizeAiPlace({...base,lat:10,lng:100})).issues.includes('OUTSIDE_COVERAGE'));
 assert.throws(()=>validateAiPhotoRights({rights:'UNKNOWN',permissionRef:'QA'}));
 assert.throws(()=>validateAiPhotoRights({rights:'LICENSED',permissionRef:''}));
 assert.equal(validateAiPhotoRights({rights:'SELF_CREATED',permissionRef:'QA survey photo'}).rights,'SELF_CREATED');
});
test('AI import bounded envelope rejects oversize, missing and invalid schema without querying',async()=>{
 const db={query:()=>assert.fail('DB must not be queried')};
 for(const input of [{schemaVersion:2,places:[base]},doc([]),doc(Array.from({length:101},()=>base)),doc([{...base,description:'x'.repeat(600000)}]),{...doc([base]),publish:true}])await assert.rejects(previewAiPlaces(input,db),e=>e.statusCode===400);
});
test('PG AI intake preview, idempotent staging, missing evidence gate, pending creation, photo rights and duplicate recheck',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  const lead={name:'Lead '+randomUUID(),referenceUrl:'https://www.google.com/maps/place/QA'};
  const input=doc([base,lead,{...base,status:'PUBLISHED'},base]);
  const preview=await previewAiPlaces(input,db);
  assert.equal(preview.validCount,3);assert.equal(preview.newCount,2);
  assert.equal(preview.rows[3].alreadyStaged,true);
  const staged=await stageAiPlacesInTransaction(input,null,db);
  assert.equal(staged.stagedCount,2);assert.equal(staged.rows[2].status,'INVALID');assert.equal(staged.rows[3].status,'EXISTS');
  assert.equal((await stageAiPlacesInTransaction(input,null,db)).stagedCount,0);
  const id=staged.rows[0].id,leadId=staged.rows[1].id;
  assert.equal((await db.query('SELECT place_id FROM ai_place_intakes WHERE id=$1',[id])).rows[0].place_id,null);
  await assert.rejects(createAiDraftInTransaction(leadId,{place:lead,confirmed:true},null,db),e=>e.statusCode===400);
  await assert.rejects(createAiDraftInTransaction(id,{place:base,confirmed:false},null,db),e=>e.statusCode===400);
  const result=await createAiDraftInTransaction(id,{place:base,confirmed:true},null,db);
  const {rows:[place]}=await db.query('SELECT status,source,last_verified_at FROM places WHERE id=$1',[result.placeId]);
  assert.equal(place.status,'PENDING');assert.equal(place.source,'ADMIN');assert.equal(place.last_verified_at,null);
  const profile=(await db.query('SELECT data FROM local_place_profiles WHERE place_id=$1',[result.placeId])).rows[0];
  assert.equal(profile.data.subtype,'preschool');
  assert.equal((await createAiDraftInTransaction(id,{place:base,confirmed:true},null,db)).alreadyCreated,true);
  const nearby={...base,lat:base.lat+0.0002};
  const second=await stageAiPlacesInTransaction(doc([nearby]),null,db);
  await assert.rejects(createAiDraftInTransaction(second.rows[0].id,{place:nearby,confirmed:true,queueMatchesReviewed:true},null,db),e=>e.statusCode===409&&e.details.matches.some(m=>m.kind==='PLACE'));
  const rights={rights:'SELF_CREATED',permissionRef:'QA photo survey'};
  await assert.rejects(aiPhotoTarget(leadId,db),e=>e.statusCode===409);
  await assert.rejects(attachAiPhotoAssets(id,[{url:'/uploads/qa.webp'}],{rights:'UNKNOWN',permissionRef:'QA'},null,db),e=>e.statusCode===400);
  await attachAiPhotoAssets(id,[{url:'/uploads/qa.webp',provider:'local',filename:'qa.webp'}],rights,null,db);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM place_images WHERE place_id=$1',[result.placeId])).rows[0].n,1);
  const audit=(await db.query("SELECT metadata FROM audit_logs WHERE entity_type='AI_PLACE_INTAKE' AND entity_id=$1 AND action='AI_POI_PHOTOS'",[id])).rows[0].metadata;
  assert.equal(audit.rights,'SELF_CREATED');assert.equal(audit.permissionRef,rights.permissionRef);
  await db.query("UPDATE places SET status='PUBLISHED' WHERE id=$1",[result.placeId]);
  await assert.rejects(aiPhotoTarget(id,db),e=>e.statusCode===409);
  await rejectAiPlaceInTransaction(leadId,null,db);
  assert.ok((await listAiPlaces({status:'REJECTED'},db)).items.some(x=>x.id===leadId));
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
