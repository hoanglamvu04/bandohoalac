import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,symlink,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {approvedPoiFeedConfig,licensedPoiFeedStatus,normalizeLicensedPoi,collectLicensedPoiFeeds} from '../src/services/licensedPoiFeed.service.js';

const source={id:'shop-demo',file:'directory.json',name:'QA directory',permissionRef:'QA-agreement',stagingPermissionConfirmed:true};
const env={HOLA_POI_FEED_DIR:'/tmp/hola-test',HOLA_POI_FEEDS_JSON:JSON.stringify([source])};
const poi={id:'market-1',name:'Chợ QA',categorySlug:'sieu-thi',lat:21.0268665,lng:105.51716,address:'QA Hòa Lạc',phone:'0999999999',sourceUrl:'https://example.invalid/shop?secret=x'};
test('registry is operator-only, bounded and explicitly permissioned',()=>{
 assert.deepEqual(approvedPoiFeedConfig({}).feeds,[]);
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
