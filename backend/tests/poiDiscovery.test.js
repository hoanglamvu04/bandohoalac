import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDiscoveryTasks,discoveryTask,discoveryProviderStatus,searchPoiTask} from '../src/services/poiDiscovery.service.js';
test('fixed 9-zone discovery plan prioritizes gaps; excludes housing and arbitrary queries',()=>{
 const tasks=buildDiscoveryTasks({zones:[{id:'hoa-lac',categories:{'sieu-thi':{published:5,pending:1}}}]});
 assert.equal(new Set(tasks.map(t=>t.zoneId)).size,9);
 assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length);
 assert.ok(tasks.length>200);
 assert.equal(tasks[0].published,0);
 assert.equal(tasks.find(t=>t.id==='hoa-lac:sieu-thi:0').published,5);
 assert.ok(tasks.every(t=>t.categorySlug!=='bat-dong-san'));
 assert.match(discoveryTask('hoa-lac:sieu-thi:0').query,/chợ "Hòa Lạc" Hà Nội/);
 assert.throws(()=>discoveryTask('arbitrary private search'));
});
test('provider is off by default; only fixed endpoint and ephemeral sanitized links',async()=>{
 const disabled=async()=>({secret:null,source:null});
 assert.equal((await discoveryProviderStatus({resolveSecret:disabled})).enabled,false);
 await assert.rejects(searchPoiTask('hoa-lac:sieu-thi:0',{resolveSecret:disabled,fetchImpl:()=>assert.fail('disabled')}),/Chưa cấu hình/);
 const resolveSecret=async(provider,options)=>{assert.equal(provider,'BRAVE_SEARCH');assert.equal(options.allowEnvFallback,false);return {secret:'test-key',source:'ADMIN_DB'};};
 const status=await discoveryProviderStatus({resolveSecret});assert.equal(status.enabled,true);assert.equal(status.source,'ADMIN_DB');assert.ok(!JSON.stringify(status).includes('test-key'));
 const result=await searchPoiTask('hoa-lac:sieu-thi:0',{resolveSecret,fetchImpl:async(url,options)=>{
  const parsed=new URL(url);
  assert.equal(parsed.origin,'https://api.search.brave.com');assert.equal(parsed.pathname,'/res/v1/web/search');assert.equal(parsed.searchParams.get('q'),'chợ "Hòa Lạc" Hà Nội');assert.equal(options.redirect,'error');assert.equal(options.headers['X-Subscription-Token'],'test-key');
  return new Response(JSON.stringify({web:{results:[{url:'https://example.org/store?secret=x#hash',title:'Do not retain',description:'private'}, {url:'https://example.org/store'},{url:'javascript:alert(1)'},{url:'https://user:pass@example.org/store'}]}}));
 }});
 assert.deepEqual(result.links,[{url:'https://example.org/store',domain:'example.org'}]);assert.equal(result.ephemeral,true);assert.ok(!JSON.stringify(result).includes('test-key'));assert.ok(!JSON.stringify(result).includes('private'));
 await assert.rejects(searchPoiTask('hoa-lac:sieu-thi:0',{resolveSecret,fetchImpl:async()=>new Response('',{status:429})}),/HTTP 429/);
 await assert.rejects(searchPoiTask('hoa-lac:sieu-thi:0',{resolveSecret,fetchImpl:async()=>new Response('{}',{headers:{'content-length':'2000000'}})}),/quá lớn/);
});
