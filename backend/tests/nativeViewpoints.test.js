import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';
import { signAccessToken } from '../src/utils/jwt.js';
import { pool } from '../src/database/pool.js';
import { normalizeViewpoint,createNative,updateNative,setNativeStatus,readNativeSpot,readNativeImage,listNativeFeatures,changeNativeImage } from '../src/services/nativeViewpoints.service.js';

test('native viewpoint input never invents coordinates or allows malformed date, outside coverage or invalid rights',()=>{
  assert.deepEqual(normalizeViewpoint({title:'Hồ QA'}).slice(-2),[null,null]);
  for(const body of [{title:''},{title:'QA',lat:21.015},{title:'QA',lat:'21.015',lng:105.515},{title:'QA',lat:0,lng:0},{title:'QA',takenOn:'2026-02-31'},{title:'QA',rightsEvidence:[]}]){
    assert.throws(()=>normalizeViewpoint(body),e=>e.statusCode===400);
  }
});
test('PG native draft/private photos -> published feature -> hidden, with version and image ownership guards',async t=>{
  if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated PostGIS');return;}
  let id,otherId,actor,server;
  try{
    const {rows:[u]}=await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Admin viewpoint QA',$1,'test-only','ADMIN') RETURNING id",[randomUUID()+'@example.invalid']);actor=u.id;
    const body={title:'QA '+randomUUID(),author:'QA',lat:21.015,lng:105.515,rightsEvidence:'Ảnh tự chụp (QA)',caption:'Test',takenOn:'2026-12-01'};
    let draft=await createNative(body,actor);id=draft.id;
    const other=await createNative({title:'QA khác'},actor);otherId=other.id;
    assert.equal(draft.status,'DRAFT');
    await assert.rejects(setNativeStatus(id,{status:'PUBLISHED',confirmed:true,version:draft.version},actor),e=>e.statusCode===400);
    await assert.rejects(readNativeSpot(id),e=>e.statusCode===404);
    const {createApp}=await import('../src/app.js');
    server=http.createServer(createApp());await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    const sid=randomUUID();
    await pool.query("INSERT INTO auth_sessions(id,user_id,refresh_token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[sid,actor,randomBytes(32).toString('hex')]);
    const headers={authorization:'Bearer '+signAccessToken({id:actor,sid})};
    assert.equal((await fetch(base+'/api/admin/viewpoints',{headers})).status,403);
    await pool.query('INSERT INTO user_security(user_id,two_factor_enabled) VALUES($1,TRUE) ON CONFLICT(user_id) DO UPDATE SET two_factor_enabled=TRUE',[actor]);
    await pool.query('UPDATE auth_sessions SET two_factor_verified_at=NOW() WHERE id=$1',[sid]);
    assert.equal((await fetch(base+'/api/admin/viewpoints',{headers})).status,200);
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAJHRFWHRTb3VyY2VHUFMAU0VOU0lUSVZFX0dQU18yMS4wMV8xMDUuNTJ9xYppAAAAFklEQVR4nGPkqHjGwMDAxMDAwMDAAAAQFAFq2fdUdgAAAABJRU5ErkJggg==','base64');
    const upload=new FormData();upload.append('version',String(draft.version));upload.append('image',new Blob([png],{type:'image/png'}),'qa.png');
    const uploaded=await fetch(base+'/api/admin/viewpoints/'+id+'/images',{method:'POST',headers,body:upload});
    assert.equal(uploaded.status,201,await uploaded.clone().text());
    draft=await uploaded.json();
    const imageId=draft.images[0].id;
    const bytes=await readNativeImage(imageId,{admin:true,viewpointId:id});
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(bytes.includes(Buffer.from('SENSITIVE_GPS_')),false);
    await pool.query("UPDATE users SET role='CTV' WHERE id=$1",[actor]);
    assert.equal((await fetch(base+'/api/admin/viewpoints/'+id+'/images/'+imageId,{headers})).status,403);
    await pool.query("UPDATE users SET role='ADMIN' WHERE id=$1",[actor]);
    await assert.rejects(readNativeImage(imageId),e=>e.statusCode===404);
    assert.deepEqual(await readNativeImage(imageId,{admin:true,viewpointId:id}),bytes);
    await assert.rejects(readNativeImage(imageId,{admin:true,viewpointId:otherId}),e=>e.statusCode===404);
    await assert.rejects(changeNativeImage(otherId,imageId,{version:other.version,confirmed:true,action:'remove'},actor),e=>e.statusCode===404);
    await assert.rejects(updateNative(id,{...body,version:draft.version-1},actor),e=>e.statusCode===409);
    await assert.rejects(setNativeStatus(id,{status:'PUBLISHED',confirmed:false,version:draft.version},actor),e=>e.statusCode===400);
    const published=await setNativeStatus(id,{status:'PUBLISHED',confirmed:true,version:draft.version},actor);
    const spot=await readNativeSpot(id);
    assert.equal(spot.source,'HOLA_MAPS');assert.equal(spot.id,'native-'+id);
    assert.equal(spot.media[0].metadata.takenOn,body.takenOn);
    assert.ok(!JSON.stringify(spot).includes(body.rightsEvidence));
    assert.equal((await listNativeFeatures({west:105.50,south:21,east:105.53,north:21.03})).some(f=>f.properties.haloSpotId==='native-'+id),true);
    assert.equal((await listNativeFeatures({west:105.60,south:21,east:105.62,north:21.03})).some(f=>f.properties.haloSpotId==='native-'+id),false);
    assert.deepEqual(await readNativeImage(imageId),bytes);
    await assert.rejects(updateNative(id,{...body,version:published.version},actor),e=>e.statusCode===409);
    const publicMedia=await fetch(base+spot.media[0].url);
    assert.equal(publicMedia.status,200);assert.equal(publicMedia.headers.get('cache-control'),'no-store');
    assert.equal((await fetch(base+'/api/admin/viewpoints')).status,401);
    assert.equal((await fetch(base+'/api/admin/viewpoints/'+id+'/images/'+imageId)).status,401);
    await setNativeStatus(id,{status:'HIDDEN',confirmed:true,version:published.version},actor);
    assert.equal((await fetch(base+spot.media[0].url)).status,404);
    assert.equal((await fetch(base+'/api/halo/v1/spots/native-'+id)).status,404);
    assert.equal((await listNativeFeatures()).some(f=>f.properties.haloSpotId==='native-'+id),false);
  } finally{
    if(server) await new Promise(resolve=>server.close(resolve));
    for(const key of [id,otherId].filter(Boolean)){
      await pool.query("DELETE FROM audit_logs WHERE entity_type='NATIVE_VIEWPOINT' AND entity_id=$1",[key]);
      await pool.query('DELETE FROM native_viewpoints WHERE id=$1',[key]);
    }
    if(actor)await pool.query('DELETE FROM users WHERE id=$1',[actor]);
  }
});
test.after(async()=>pool.end());
