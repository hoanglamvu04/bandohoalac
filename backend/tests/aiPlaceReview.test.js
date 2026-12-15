import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {stageAiPlacesInTransaction,rejectAiPlaceInTransaction,listAiPlaces,createAiDraftInTransaction} from '../src/services/aiPlaceImport.service.js';
import {compareAiFields,reviewAiPlace,enrichAiPlaceInTransaction,rollbackAiEnrichmentInTransaction,reopenAiPlaceInTransaction,previewAiBatch,createAiBatchInTransaction,aiPlaceHistory,saveAiReviewInTransaction} from '../src/services/aiPlaceReview.service.js';
import {createPlace} from '../src/services/place.service.js';
import {capturePlaceSnapshot} from '../src/services/placeRevision.service.js';

const doc=places=>({schemaVersion:1,places});
function sample(extra={}){
 return {name:'QA '+randomUUID(),categorySlug:'truong-hoc',lat:21.015,lng:105.515,observedOn:'2026-01-01',
 sources:[{kind:'FIELD_SURVEY',permissionRef:'QA survey',fields:['name','coordinates','address','phone','description','openingHours']}],...extra};
}
test('comparison preserves old data and unknown values',()=>{
 const fields=compareAiFields({address:null,phone:'123',description:'old',openingHours:'  '},{address:'new',phone:'123',description:'new',openingHours:'8h'});
 const map=Object.fromEntries(fields.map(f=>[f.key,f.state]));
 assert.deepEqual(map,{address:'FILL',description:'CONFLICT',phone:'SAME',website:'UNKNOWN',priceLevel:'UNKNOWN',openingHours:'FILL'});
});
test('PG AI review: compare, explicit fill, stale preview, rollback guard, batch and history',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  const categoryId=(await db.query("SELECT id FROM categories WHERE slug='truong-hoc'")).rows[0].id;
  const p=sample({address:'QA address',phone:'0123456789',description:'New description'});
  const placeId=String(await createPlace({...p,categoryId,address:null,phone:null,description:'Existing description',source:'ADMIN',status:'PUBLISHED'},db));
  const id=(await stageAiPlacesInTransaction(doc([p]),null,db)).rows[0].id;
  const review=await reviewAiPlace(id,{place:p},db);
  const target=review.targets.find(r=>r.placeId===placeId);
  assert.ok(target?.eligible);
  assert.equal(target.fields.find(f=>f.key==='description').state,'CONFLICT');
  assert.equal(target.fields.find(f=>f.key==='address').state,'FILL');
  assert.equal(review.matches.some(m=>m.kind==='AI_QUEUE'&&m.id===id),false);
  const payload={place:p,placeId,version:target.version,fields:['address'],confirmed:true};
  await assert.rejects(enrichAiPlaceInTransaction(id,{...payload,fields:['description']},null,db),e=>e.statusCode===409);
  await assert.rejects(enrichAiPlaceInTransaction(id,{...payload,fields:['status']},null,db),e=>e.statusCode===400);
  await db.query("UPDATE places SET opening_hours='QA updated' WHERE id=$1",[placeId]);
  await assert.rejects(enrichAiPlaceInTransaction(id,payload,null,db),e=>e.statusCode===409);
  const fresh=(await reviewAiPlace(id,{place:p},db)).targets.find(r=>r.placeId===placeId);
  await enrichAiPlaceInTransaction(id,{...payload,version:fresh.version,fields:['address','phone']},null,db);
  let current=await capturePlaceSnapshot(placeId,db);
  assert.equal(current.status,'PUBLISHED');assert.equal(current.address,p.address);assert.equal(current.phone,p.phone);assert.equal(current.description,'Existing description');
  await rollbackAiEnrichmentInTransaction(id,{confirmed:true},null,db);
  current=await capturePlaceSnapshot(placeId,db);
  assert.equal(current.address,null);assert.equal(current.phone,null);assert.equal(current.openingHours,'QA updated');assert.equal(current.status,'PUBLISHED');
  await assert.rejects(rollbackAiEnrichmentInTransaction(id,{confirmed:true},null,db),e=>e.statusCode===409);

  const p2=sample({address:'QA second address'});
  const place2=String(await createPlace({...p2,categoryId,address:null,source:'ADMIN',status:'PENDING'},db));
  const id2=(await stageAiPlacesInTransaction(doc([p2]),null,db)).rows[0].id;
  const second=(await reviewAiPlace(id2,{place:p2},db)).targets.find(r=>r.placeId===place2);
  await enrichAiPlaceInTransaction(id2,{place:p2,placeId:place2,version:second.version,fields:['address'],confirmed:true},null,db);
  await db.query("UPDATE places SET opening_hours='Changed later' WHERE id=$1",[place2]);
  await assert.rejects(rollbackAiEnrichmentInTransaction(id2,{confirmed:true},null,db),e=>e.statusCode===409);
  assert.equal((await capturePlaceSnapshot(place2,db)).address,p2.address);

  const good=sample(),missing=sample({lat:null,lng:null,sources:[]}),stale=sample();
  const staged=await stageAiPlacesInTransaction(doc([good,missing,stale]),null,db);
  const ids=staged.rows.map(r=>r.id);
  const batch=await previewAiBatch({ids},db);
  assert.equal(batch.eligibleCount,2);
  assert.ok(batch.rows[1].issues.includes('MISSING_COORDINATES'));
  await rejectAiPlaceInTransaction(ids[2],null,db);
  const result=await createAiBatchInTransaction({items:batch.rows.filter(r=>r.eligible).map(r=>({id:r.id,version:r.version})),confirmed:true},null,db);
  assert.equal(result.createdCount,1);assert.equal(result.skippedCount,1);
  const created=await capturePlaceSnapshot(result.rows[0].placeId,db);assert.equal(created.status,'PENDING');
  await reopenAiPlaceInTransaction(ids[2],{confirmed:true},null,db);
  assert.equal((await previewAiBatch({ids:[ids[2]]},db)).eligibleCount,1);
  const history=await aiPlaceHistory({},db);
  assert.ok(history.items.some(r=>r.action==='AI_POI_ENRICH_UNDO'&&r.intakeId===id));
  assert.ok(history.items.some(r=>r.action==='AI_POI_BATCH_DRAFT'));
  assert.ok(history.items.some(r=>r.action==='AI_POI_REOPEN'));
 }finally{await db.query('ROLLBACK');db.release();}
});
test('PG V3 saves incomplete edits, preserves original, rejects stale writes and batches saved data',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  const original=sample({lat:null,lng:null,observedOn:null,sources:[]});
  const id=(await stageAiPlacesInTransaction(doc([original]),null,db)).rows[0].id;
  const get=async()=> (await listAiPlaces({status:'REVIEW'},db)).items.find(x=>x.id===id);
  const initial=await get();
  const partial={...original,name:original.name+' revised'};
  const saved=await saveAiReviewInTransaction(id,{place:partial,dataVersion:initial.dataVersion},null,db);
  assert.equal(saved.status,'REVIEW');assert.equal(saved.data.name,original.name);assert.equal(saved.reviewedData.name,partial.name);
  assert.ok(saved.assessment.issues.includes('MISSING_COORDINATES'));
  assert.equal((await get()).dataVersion,saved.dataVersion);
  await assert.rejects(saveAiReviewInTransaction(id,{place:partial,dataVersion:initial.dataVersion},null,db),e=>e.statusCode===409);
  await assert.rejects(createAiDraftInTransaction(id,{place:partial,confirmed:true,dataVersion:saved.dataVersion},null,db),e=>e.statusCode===400);
  assert.equal((await previewAiBatch({ids:[id]},db)).eligibleCount,0);
  const complete={...partial,lat:21.015,lng:105.515,observedOn:'2026-01-01',sources:[{kind:'FIELD_SURVEY',permissionRef:'QA survey',fields:['name','coordinates']}]};
  const ready=await saveAiReviewInTransaction(id,{place:complete,dataVersion:saved.dataVersion},null,db);
  assert.deepEqual(ready.assessment.issues,[]);
  const preview=await previewAiBatch({ids:[id]},db);
  assert.equal(preview.eligibleCount,1);
  const updated=await saveAiReviewInTransaction(id,{place:{...complete,address:'QA address',sources:[{kind:'FIELD_SURVEY',permissionRef:'QA survey',fields:['name','coordinates','address']}]},dataVersion:ready.dataVersion},null,db);
  assert.equal((await createAiBatchInTransaction({items:[{id,version:preview.rows[0].version}],confirmed:true},null,db)).createdCount,0);
  const fresh=await previewAiBatch({ids:[id]},db);
  const result=await createAiBatchInTransaction({items:[{id,version:fresh.rows[0].version}],confirmed:true},null,db);
  assert.equal(result.createdCount,1);
  const place=await capturePlaceSnapshot(result.rows[0].placeId,db);
  assert.equal(place.status,'PENDING');assert.equal(place.name,partial.name);assert.equal(place.address,'QA address');
  await assert.rejects(saveAiReviewInTransaction(id,{place:complete,dataVersion:updated.dataVersion},null,db),e=>e.statusCode===409);
  assert.ok((await aiPlaceHistory({},db)).items.some(x=>x.action==='AI_POI_SAVE_REVIEW'&&x.intakeId===id));
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
