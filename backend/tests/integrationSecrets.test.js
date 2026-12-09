import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/database/pool.js';
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
  maskIntegrationSecret,
  normalizeIntegrationProvider,
  testIntegrationSecret,
  saveIntegrationSecret,
  resolveIntegrationSecret,
  setBraveSearchEnabled,
  deleteIntegrationSecret
} from '../src/services/integrationSecrets.service.js';

test('integration secret encryption round-trips without exposing plaintext', () => {
  const secret = 'fsq_demo_service_key_1234567890';
  const encrypted = encryptIntegrationSecret(secret, 'FOURSQUARE');

  assert.notEqual(encrypted.ciphertext, secret);
  assert.equal(encrypted.ciphertext.includes(secret), false);
  assert.ok(encrypted.iv.length > 8);
  assert.ok(encrypted.authTag.length > 8);
  assert.equal(decryptIntegrationSecret(encrypted, 'FOURSQUARE'), secret);
});

test('integration secret authentication rejects tampered ciphertext', () => {
  const encrypted = encryptIntegrationSecret('another-demo-secret-12345', 'FOURSQUARE');
  const bytes = Buffer.from(encrypted.ciphertext, 'base64');
  bytes[0] ^= 1;

  assert.throws(() => decryptIntegrationSecret({
    ...encrypted,
    ciphertext: bytes.toString('base64')
  }, 'FOURSQUARE'));
});

test('integration secret mask only exposes the final four characters', () => {
  assert.equal(maskIntegrationSecret('abcdefgh1234'), '••••••••1234');
  assert.equal(maskIntegrationSecret(''), null);
});

test('provider normalization is stable', () => {
  assert.equal(normalizeIntegrationProvider(' foursquare '), 'FOURSQUARE');
  assert.equal(normalizeIntegrationProvider(' halo_hola '), 'HALO_HOLA');
});

test('HALO HOLA shared secret encrypts with provider-bound AAD', () => {
  const secret = 'halo_hola_shared_secret_demo_2026';
  const encrypted = encryptIntegrationSecret(secret, 'HALO_HOLA');

  assert.equal(decryptIntegrationSecret(encrypted, 'HALO_HOLA'), secret);
  assert.throws(() => decryptIntegrationSecret(encrypted, 'FOURSQUARE'));
});

test('HALO HOLA integration validation requires a strong shared secret', async () => {
  const weak = await testIntegrationSecret('HALO_HOLA', { secret: 'too-short' });
  assert.equal(weak.ok, false);

  const strong = await testIntegrationSecret('HALO_HOLA', {
    secret: 'halo_hola_shared_secret_demo_2026'
  });
  assert.equal(strong.ok, true);
  assert.match(strong.message, /HALO HOLA/i);
});


test('Brave test validates fixed endpoint, never returns key or provider response',async()=>{
  const secret='qa-brave-token-123456';
  const result=await testIntegrationSecret('BRAVE_SEARCH',{secret,fetchImpl:async(url,options)=>{
    assert.equal(new URL(url).origin,'https://api.search.brave.com');
    assert.equal(new URL(url).pathname,'/res/v1/web/search');
    assert.equal(options.headers['X-Subscription-Token'],secret);
    assert.equal(options.redirect,'error');
    return new Response(JSON.stringify({private:secret}));
  }});
  assert.equal(result.ok,true);assert.equal(result.source,'DRAFT');
  assert.ok(!JSON.stringify(result).includes(secret));
  const fail=await testIntegrationSecret('BRAVE_SEARCH',{secret,fetchImpl:async()=>new Response(secret,{status:429})});
  assert.equal(fail.ok,false);assert.equal(fail.statusCode,429);assert.ok(!JSON.stringify(fail).includes(secret));
  await assert.rejects(testIntegrationSecret('BRAVE_SEARCH',{secret:'abc\ninvalid-key',fetchImpl:()=>assert.fail()}),/không hợp lệ/);
});

test('Admin key lifecycle is encrypted, masked, no env fallback, dynamic pause/resume and deletion',async()=>{
 const secret='qa-brave-token-123456';
 let row=null,calls=0;
 const client={query:async(sql,args)=>{
  if(sql.includes('INSERT INTO integration_secrets')){
   assert.equal(args[0],'BRAVE_SEARCH');assert.ok(!JSON.stringify(args).includes(secret));
   row={provider:args[0],ciphertext:args[1],iv:args[2],auth_tag:args[3],last4:args[4],status:'ACTIVE',last_test_status:'SUCCESS'};
   return {rows:[row]};
  }
  if(sql.includes('SET status=$2')){
   if(!row)return {rows:[]};
   row={...row,status:args[1]};return {rows:[row]};
  }
  if(sql.includes('DELETE FROM integration_secrets')){row=null;return {rows:[]};}
  if(sql.includes('SELECT provider, ciphertext'))return {rows:row?[row]:[]};
  assert.fail(sql);
 }};
 const fetchImpl=async()=>{calls++;return new Response('{}');};
 const before=await resolveIntegrationSecret('BRAVE_SEARCH',{client});assert.equal(before.secret,null);
 const saved=await saveIntegrationSecret('BRAVE_SEARCH',secret,null,{client,fetchImpl});
 assert.equal(saved.enabled,true);assert.equal(saved.configured,true);assert.equal(saved.source,'ADMIN_DB');
 assert.equal(saved.masked,'••••••••3456');assert.ok(!JSON.stringify(saved).includes(secret));assert.ok(!JSON.stringify(saved).includes(row.ciphertext));
 assert.equal(decryptIntegrationSecret(row,'BRAVE_SEARCH'),secret);assert.throws(()=>decryptIntegrationSecret(row,'FOURSQUARE'));
 assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client})).secret,secret);
 const old=row.ciphertext;
 const paused=await setBraveSearchEnabled(false,null,{client});
 assert.equal(paused.enabled,false);assert.equal(paused.configured,true);assert.equal(paused.status,'DISABLED');
 assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client,allowEnvFallback:true})).secret,null);
 const resumed=await setBraveSearchEnabled(true,null,{client});
 assert.equal(resumed.enabled,true);assert.equal(row.ciphertext,old);
 assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client})).secret,secret);
 assert.equal(calls,1);
 const deleted=await deleteIntegrationSecret('BRAVE_SEARCH',{client});
 assert.equal(deleted.enabled,false);assert.equal(deleted.configured,false);assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client})).secret,null);
 await assert.rejects(setBraveSearchEnabled('false',null,{client}),/không hợp lệ/);
 await assert.rejects(setBraveSearchEnabled(true,null,{client}),/Chưa lưu/);
});


test('PG Admin Brave key survives new reads and disable/delete block discovery',async t=>{
  if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
  const db=await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query("DELETE FROM integration_secrets WHERE provider='BRAVE_SEARCH'");
    const secret='qa-brave-integration-rollback-only';
    const saved=await saveIntegrationSecret('BRAVE_SEARCH',secret,null,{client:db,fetchImpl:async()=>new Response('{}')});
    assert.equal(saved.enabled,true);
    const {rows:[row]}=await db.query("SELECT ciphertext,iv,auth_tag,status FROM integration_secrets WHERE provider='BRAVE_SEARCH'");
    assert.notEqual(row.ciphertext,secret);
    assert.equal(decryptIntegrationSecret(row,'BRAVE_SEARCH'),secret);
    assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client:db})).secret,secret);
    await setBraveSearchEnabled(false,null,{client:db});
    assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client:db})).secret,null);
    await setBraveSearchEnabled(true,null,{client:db});
    assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client:db})).secret,secret);
    await deleteIntegrationSecret('BRAVE_SEARCH',{client:db});
    assert.equal((await resolveIntegrationSecret('BRAVE_SEARCH',{client:db})).secret,null);
  }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
