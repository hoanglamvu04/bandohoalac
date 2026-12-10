import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/database/pool.js';
import {poiAdminAllowedHosts,composePoiSources,getEffectivePoiFeedConfig,changePoiSourceRegistry,getPoiSourceRegistry} from '../src/services/poiSourceRegistry.service.js';

const env={HOLA_POI_ADMIN_ALLOWED_HOSTS:'example.org,*.example.org,127.0.0.1,https://bad.org,shop.example.org',HOLA_POI_FEEDS_JSON:'[]'};
const input={name:'QA approved source',permissionRef:'QA-123',pages:['https://example.org/shop'],stagingPermissionConfirmed:true,crawlPermissionConfirmed:true,robotsReviewed:true};
const record={...input,id:'admin-'+'a'.repeat(32),enabled:true};
test('registry fails closed for unapproved hosts, invalid source and cross-registry duplicate pages',()=>{
 assert.deepEqual(poiAdminAllowedHosts(env),['example.org','shop.example.org']);
 assert.equal(composePoiSources({feeds:[]},[record],env).feeds.length,1);
 assert.equal(composePoiSources({feeds:[]},[record],{}).feeds.length,0);
 assert.equal(composePoiSources({feeds:[]},[{...record,pages:['https://sub.example.org/shop']}],env).feeds.length,0);
 for(const change of [{pages:['https://example.org/?key=secret']},{pages:['https://127.0.0.1/a']},{pages:['https://example.org/a','https://shop.example.org/a']},{robotsReviewed:false},{permissionRef:'https://example.org'}])assert.throws(()=>composePoiSources({feeds:[]},[{...record,...change}],env));
 assert.throws(()=>composePoiSources({feeds:[{id:'existing',pages:record.pages}]},[record],env),/đăng ký/);
 const many=Array.from({length:6},(_,i)=>({...record,id:'admin-'+String(i).repeat(32),pages:['https://example.org/'+i]}));
 assert.throws(()=>composePoiSources({feeds:[]},many,env),/Tối đa/);
});
test('create is paused; explicit enable, operator withdrawal and removal; no arbitrary URL scan',async()=>{
 let row={enabled:false,config:{mode:'STAGING'}},audits=[];
 const client={query:async(sql,args)=>{
  if(sql.startsWith('SELECT config'))return {rows:[row]};
  if(sql.startsWith('UPDATE data_sources')){row={...row,config:{...row.config,adminWebsiteSources:JSON.parse(args[1])}};return {rows:[]};}
  if(sql.includes('INSERT INTO audit_logs')){audits.push(args);return {rows:[{id:1}]};}
  assert.fail(sql);
 }};
 const opts={env,transaction:fn=>fn(client)};
 const created=await changePoiSourceRegistry('CREATE',{...input,enabled:true},{actorUserId:1},opts);
 const source=created.sources[0];assert.equal(source.enabled,false);assert.equal(created.configured,false);assert.equal(source.hostAllowed,true);
 await assert.rejects(getEffectivePoiFeedConfig({client,env,sourceId:source.id}),/chưa được/);
 await assert.rejects(changePoiSourceRegistry('STATUS',{id:source.id,enabled:true},null,{...opts,env:{}}),/tên miền|Tên miền/);
 const enabled=await changePoiSourceRegistry('STATUS',{id:source.id,enabled:true},null,opts);
 assert.equal(enabled.configured,true);assert.equal(enabled.sources[0].active,true);
 assert.equal((await getEffectivePoiFeedConfig({client,env,sourceId:source.id})).feeds[0].id,source.id);
 assert.equal((await getEffectivePoiFeedConfig({client,env:{}})).feeds.length,0);
 await assert.rejects(getEffectivePoiFeedConfig({client,env,sourceId:'https://127.0.0.1/'}),/chưa được/);
 await assert.rejects(changePoiSourceRegistry('REMOVE',{id:source.id},null,opts),/Tạm dừng/);
 await changePoiSourceRegistry('STATUS',{id:source.id,enabled:false},null,opts);
 const removed=await changePoiSourceRegistry('REMOVE',{id:source.id},null,opts);assert.equal(removed.sources.length,0);
 assert.equal(row.config.mode,'STAGING');assert.equal(audits.length,4);assert.ok(!JSON.stringify(audits).includes('https://example.org/shop'));
});
test('PG source registry persists inside existing config, audit and rollback; no place writes',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const options={env,transaction:fn=>fn(client)};
  const before=await getPoiSourceRegistry({client,env});
  const result=await changePoiSourceRegistry('CREATE',{...input,pages:['https://example.org/qa-registry']},null,options);
  const created=result.sources.find(s=>!before.sources.some(b=>b.id===s.id));
  assert.ok(created);assert.equal(created.active,false);
  await changePoiSourceRegistry('STATUS',{id:created.id,enabled:true},null,options);
  assert.equal((await getEffectivePoiFeedConfig({client,env,sourceId:created.id})).feeds.length,1);
  assert.equal((await client.query("SELECT count(*)::int AS n FROM imported_places WHERE external_id LIKE $1",[created.id+':%'])).rows[0].n,0);
  assert.equal((await client.query("SELECT count(*)::int AS n FROM audit_logs WHERE entity_type='POI_SOURCE' AND entity_id=$1",[created.id])).rows[0].n,2);
 }finally{await client.query('ROLLBACK');client.release();}
});
test.after(async()=>pool.end());
