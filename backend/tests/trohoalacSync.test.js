import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import express from 'express';
import {pool} from '../src/database/pool.js';
import {AppError} from '../src/utils/AppError.js';
import {validateTroSnapshot,applyTroSnapshotInTransaction,authenticateTroKey,issueTroKeyInTransaction,revokeTroKeyInTransaction,troSyncStatus,ORIGIN,MAX_BYTES} from '../src/services/trohoalacSync.service.js';
import {createTroSyncRouter} from '../src/routes/trohoalacSync.routes.js';
import {listHousingListings} from '../src/services/housing.service.js';
import {groupTroMapPlaces,troFresh,troAvailability,troDetailUrl} from '../../frontend/src/lib/trohoalacMap.js';

const facility=randomUUID();
function rental(overrides={}){
 const external_id=overrides.external_id||randomUUID();
 return {external_id,facility_id:facility,title:'Phòng test HM9',area:'Hòa Lạc',room_type:'Khép kín',offer_kind:'rent',latitude:21.01354,longitude:105.52522,
 price_vnd:2500000,area_m2:25,status:'available',available_rooms:2,available_spots:0,
 images:[ORIGIN+'/media/'+randomUUID()+'.webp'],detail_url:ORIGIN+'/#/room/'+external_id,updated_at:'2026-12-01T10:15:42.123456Z',...overrides};
}
function snapshot(items,at=Date.now()-1000){
 const payload={schema_version:1,source:'trohoalac',generated_at:new Date(at).toISOString(),expires_at:new Date(at+900000).toISOString(),items};
 return {...payload,snapshot_id:createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
}
const code=n=>e=>e.statusCode===n;
after(async()=>pool.end());

test('HM9 validates exact producer format, hash, bounds and private fields',()=>{
 const a=rental(),valid=snapshot([a]);
 assert.deepEqual(validateTroSnapshot(valid),valid);
 assert.equal(validateTroSnapshot(snapshot([])).items.length,0);
 for(const item of [
  {...a,external_id:'not-uuid'},{...a,detail_url:'https://evil.invalid/#/room/'+a.external_id},
  {...a,images:['https://evil.invalid/room.webp']},{...a,latitude:91},{...a,price_vnd:-1},
  {...a,status:'unknown'},{...a,status:'upcoming'},{...a,offer_kind:'bed'},
  {...a,available_rooms:1.5},{...a,available_spots:1},{...a,phone:'private'},
  {...a,title:'Contact test@example.invalid'}
 ])assert.throws(()=>validateTroSnapshot(snapshot([item])),code(400));
 assert.throws(()=>validateTroSnapshot(snapshot([a,a])),code(400));
 assert.throws(()=>validateTroSnapshot({...valid,snapshot_id:'a'.repeat(64)}),code(400));
 assert.throws(()=>validateTroSnapshot({...valid,source:'other'}),code(400));
 assert.throws(()=>validateTroSnapshot(snapshot(Array.from({length:501},()=>rental()))),code(400));
});

test('HM9 receiver HTTP authentication, no browser write, size and JSON limits',async()=>{
 const key='hs_live_'+'x'.repeat(43);
 const app=express();
 app.use('/api/integrations/v1/trohoalac',createTroSyncRouter({
  authenticate:async raw=>{if(raw!==key)throw new AppError('Unauthorized',401);},
  apply:async(_raw,body)=>{const data=validateTroSnapshot(body);return {source:data.source,snapshot_id:data.snapshot_id,active_count:data.items.length};}
 }));
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/api/integrations/v1/trohoalac/snapshot';
  const data=snapshot([rental()]);
  const put=(token,body=JSON.stringify(data),extra={})=>fetch(url,{method:'PUT',headers:{'Content-Type':'application/json',...(token?{'X-Hola-Sync-Key':token}:{}),...extra},body});
  for(const invalid of [null,'hm_live_'+'a'.repeat(43),'he_'+'a'.repeat(43)])assert.equal((await put(invalid)).status,401);
  const browser=await put(key,JSON.stringify(data),{Origin:ORIGIN});assert.equal(browser.status,403);assert.equal(browser.headers.get('access-control-allow-origin'),null);
  assert.equal((await fetch(url,{method:'OPTIONS',headers:{Origin:ORIGIN}})).status,403);
  assert.equal((await put(key,'{')).status,400);
  assert.equal((await put(key,'{"x":"'+('x'.repeat(MAX_BYTES))+'"}')).status,413);
  const ack=await put(key);assert.equal(ack.status,200);assert.equal(ack.headers.get('cache-control'),'no-store');
  assert.deepEqual(await ack.json(),{source:'trohoalac',snapshot_id:data.snapshot_id,active_count:1});
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('HM9 atomic PostgreSQL lifecycle, source filters and key rotation',async()=>{
 assert.equal(process.env.NODE_ENV,'test','Integration test must run only in test environment');
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  const nativeBefore=(await db.query('SELECT count(*)::int AS n FROM places')).rows[0].n;
  const {key}=await issueTroKeyInTransaction(null,db);
  assert.match(key,/^hs_live_/);await authenticateTroKey(key,db);
  const status=await troSyncStatus(db);assert.equal(status.keyActive,true);assert.equal(status.last4,key.slice(-4));assert.equal('key_hash' in status,false);assert.equal('key' in status,false);
  await assert.rejects(authenticateTroKey('hm_live_'+'a'.repeat(43),db),code(401));
  const a=rental(),b=rental({offer_kind:'bed',available_rooms:0,available_spots:3,price_vnd:1200000}),u=rental({status:'unknown',available_rooms:0});
  const now=Date.now()-10000,s1=snapshot([a,b,u],now);
  const ack1=await applyTroSnapshotInTransaction(key,s1,db);
  assert.deepEqual(ack1,{source:'trohoalac',snapshot_id:s1.snapshot_id,active_count:3});
  assert.deepEqual(await applyTroSnapshotInTransaction(key,s1,db),ack1);
  let list=await listHousingListings({source:'trohoalac',fullMirror:true,limit:500},db);
  assert.equal(list.items.length,3);assert.equal(list.meta.total,3);
  const original=list.items.find(x=>x.externalId===a.external_id);
  assert.ok(Number(original.id)<0);assert.equal(original.detailUrl,a.detail_url);assert.equal(original.housing.monthlyRent,a.price_vnd);assert.equal(original.housing.listingType,'RENT');
  assert.equal(original.housing.viewingAvailable,false);assert.equal(original.housing.contactName,null);assert.deepEqual(original.images,a.images);
  assert.equal(list.items.find(x=>x.externalId===b.external_id).availableSpots,3);
  assert.equal(list.items.find(x=>x.externalId===u.external_id).housing.availabilityStatus,'UNKNOWN');
  assert.equal((await listHousingListings({source:'trohoalac',availableOnly:'true'},db)).items.length,2);
  assert.equal((await listHousingListings({source:'trohoalac',minAvailableRooms:1},db)).items.length,1);
  assert.equal((await listHousingListings({source:'trohoalac',maxRent:1500000},db)).items[0].externalId,b.external_id);
  assert.equal((await listHousingListings({source:'trohoalac',roomType:'khép kín',minArea:20,maxDistanceFpt:500},db)).items.length,3);
  assert.equal((await listHousingListings({source:'trohoalac',listingType:'SALE'},db)).items.length,0);
  const s2=snapshot([{...a,price_vnd:3000000}],now+1000);
  await applyTroSnapshotInTransaction(key,s2,db);
  list=await listHousingListings({source:'trohoalac'},db);
  assert.equal(list.items.length,1);assert.equal(list.items[0].id,original.id);assert.equal(list.items[0].housing.monthlyRent,3000000);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM trohoalac_rentals WHERE source=$1 AND external_id=$2',['trohoalac',a.external_id])).rows[0].n,1);
  await assert.rejects(applyTroSnapshotInTransaction(key,s1,db),code(409));
  await assert.rejects(applyTroSnapshotInTransaction(key,snapshot([b],now+1000),db),code(409));
  await assert.rejects(applyTroSnapshotInTransaction(key,snapshot([],Date.now()-901000),db),code(409));
  await assert.rejects(applyTroSnapshotInTransaction(key,snapshot([],Date.now()+60000),db),code(409));
  await db.query("UPDATE trohoalac_rentals SET expires_at=NOW()-interval '1 second' WHERE source='trohoalac'");
  assert.equal((await listHousingListings({source:'trohoalac'},db)).items.length,0);
  const empty=snapshot([],now+2000);assert.equal((await applyTroSnapshotInTransaction(key,empty,db)).active_count,0);
  assert.equal((await troSyncStatus(db)).activeCount,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM places')).rows[0].n,nativeBefore);
  const rotated=await issueTroKeyInTransaction(null,db);
  await assert.rejects(authenticateTroKey(key,db),code(401));
  await authenticateTroKey(rotated.key,db);
  await revokeTroKeyInTransaction(null,db);await assert.rejects(authenticateTroKey(rotated.key,db),code(401));
 }finally{await db.query('ROLLBACK');db.release();}
});

test('HM9 map grouping preserves distinct facility/location, counts and expiry',()=>{
 const id=randomUUID(),make=(i,price,over={})=>({id:String(-i),externalSource:'trohoalac',externalId:id,detailUrl:ORIGIN+'/#/room/'+id,facilityId:facility,lat:21.01,lng:105.52,snapshotExpiresAt:new Date(Date.now()+900000).toISOString(),sourceStatus:'available',housing:{monthlyRent:price,availableRooms:1},...over});
 const a=make(1,2500000),b=make(2,1500000),c=make(3,2000000,{lat:21.02});
 const grouped=groupTroMapPlaces([a,b,c,{id:'7'}],null);
 assert.equal(grouped.length,3);assert.equal(grouped.find(x=>x.id==='-2').housing.monthlyRent,1500000);assert.equal(grouped.find(x=>x.id==='-2').housing.roomTypeCount,2);
 assert.equal(groupTroMapPlaces([a,b],'-1')[0].id,'-1');
 assert.ok(troFresh(a));assert.equal(troFresh({...a,snapshotExpiresAt:new Date(Date.now()-1).toISOString()}),false);
 assert.equal(troAvailability({...a,sourceStatus:'unknown'}),'Chưa xác nhận');
 assert.equal(troAvailability({...a,housing:{availableRooms:0},availableSpots:2}),'2 chỗ còn trống');
 assert.equal(troDetailUrl({...a,detailUrl:'https://evil.invalid/'}),'');
});
