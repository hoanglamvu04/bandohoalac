import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedWebsitePage,isPublicWebsiteIPv4,pinnedWebsiteAddress,extractApprovedWebsiteRecords,collectApprovedWebsiteRows} from '../src/services/approvedPoiWebsite.service.js';
import {approvedPoiFeedConfig,collectLicensedPoiFeeds} from '../src/services/licensedPoiFeed.service.js';

const page='https://example.org/market';
const entry={id:'market-site',name:'QA Directory',permissionRef:'QA agreement',stagingPermissionConfirmed:true,crawlPermissionConfirmed:true,robotsReviewed:true,pages:[page]};
const entity={'@type':['Store','GroceryStore'],'@id':'#market',name:'Chợ QA',address:{streetAddress:'Đường QA',addressLocality:'Hòa Lạc'},geo:{latitude:'21.0268665',longitude:'105.51716'},telephone:'0999999999',image:'https://example.org/photo.jpg'};
const html=data=>'<html><script type="application/ld+json">'+JSON.stringify(data)+'</script><script>neverExecuted()</script></html>';
test('website registry permits exact pre-authorized public pages only',()=>{
 const config=approvedPoiFeedConfig({HOLA_POI_FEEDS_JSON:JSON.stringify([entry])});
 assert.deepEqual(config.feeds[0].pages,[page]);
 for(const url of ['http://example.org/a','https://127.0.0.1/a','https://[::1]/','https://internal.local/a','https://example.org/a?token=1','https://user:pass@example.org/a','https://example.org:8443/a'])assert.equal(approvedWebsitePage(url),null);
 for(const change of [{robotsReviewed:false},{crawlPermissionConfirmed:false},{file:'data.json'},{pages:[page,'https://other.org/x']},{pages:[page,page]}])assert.throws(()=>approvedPoiFeedConfig({HOLA_POI_FEEDS_JSON:JSON.stringify([{...entry,...change}])}));
});
test('DNS pinning denies private and reserved addresses including mixed DNS answers',async()=>{
 for(const ip of ['0.1.2.3','10.0.0.1','127.0.0.1','100.64.1.1','169.254.169.254','172.16.0.1','192.168.1.1','192.0.2.1','198.18.1.1','198.51.100.1','203.0.113.1','224.0.0.1','::ffff:127.0.0.1'])assert.equal(isPublicWebsiteIPv4(ip),false);
 assert.equal(await pinnedWebsiteAddress('example.org',async()=>['93.184.216.34']),'93.184.216.34');
 await assert.rejects(pinnedWebsiteAddress('example.org',async()=>['93.184.216.34','10.0.0.1']));
 await assert.rejects(pinnedWebsiteAddress('example.org',async()=>[]));
});
test('extractor reads structured public POI only; no inferred coordinates or contact fields',()=>{
 const rows=extractApprovedWebsiteRecords(html({'@graph':[entity,{...entity,'@id':'#house','@type':['House','Store']},{...entity,'@id':'#generic','@type':'LocalBusiness'},{...entity,'@id':'#missing',geo:undefined}]}),page);
 assert.equal(rows.length,2);assert.equal(rows[0].name,'Chợ QA');assert.equal(rows[0].categorySlug,'sieu-thi');assert.equal(rows[0].lat,21.0268665);assert.equal(rows[1].lat,null);assert.equal(rows[0].coordinateEvidence,'SCHEMA_ORG_REPORTED');
 assert.equal(extractApprovedWebsiteRecords(html({...entity,name:'Changed name'}),page)[0].id,rows[0].id);
 assert.ok(!JSON.stringify(rows).includes('0999999999'));assert.ok(!JSON.stringify(rows).includes('photo.jpg'));
 assert.equal(extractApprovedWebsiteRecords(html([{...entity,'@id':undefined},{...entity,'@id':undefined}]),page).length,0);
 assert.equal(extractApprovedWebsiteRecords('<script>window.data={}</script>',page).length,0);
 assert.throws(()=>extractApprovedWebsiteRecords('x'.repeat(1024*1024+1),page));
});
test('website uses exact configured pages sequentially and existing feed normalization',async()=>{
 const config=approvedPoiFeedConfig({HOLA_POI_FEEDS_JSON:JSON.stringify([{...entry,pages:[page,'https://example.org/shop']}])});
 const calls=[];let pauses=0;
 const batch=await collectLicensedPoiFeeds(config,{readWebsite:feed=>collectApprovedWebsiteRows(feed,{pause:async()=>{pauses++},fetchHtml:async url=>{
  calls.push(url);return html(url===page?entity:{...entity,geo:undefined});
 }})});
 assert.deepEqual(calls,config.feeds[0].pages);assert.equal(pauses,1);assert.equal(batch.received,2);assert.equal(batch.skipped,1);assert.equal(batch.records.length,1);
 assert.equal(batch.records[0].source,'LICENSED_FEED');assert.equal(batch.records[0].rawPayload.coordinateEvidence,'SCHEMA_ORG_REPORTED');assert.equal(batch.records[0].confidence,null);
 await assert.rejects(collectLicensedPoiFeeds(config,{readWebsite:feed=>collectApprovedWebsiteRows(feed,{pause:async()=>{},fetchHtml:async url=>{if(url!==page)throw Error('upstream failed');return html(entity);}})}),/upstream failed/);
});


test('typed ItemList branches extract stable POIs and structured weekly hours only',()=>{
 const spec={dayOfWeek:['https://schema.org/Monday','Tuesday'],opens:'09:00',closes:'18:30'};
 const list={'@type':'ItemList',itemListElement:[{'@type':'ListItem',item:{...entity,openingHoursSpecification:[spec,{...spec,validFrom:'2026-12-01'},{...spec,opens:'not a time'},{...spec,dayOfWeek:'Wednesday',opens:'00:00',closes:'00:00'}]}},{'@type':'ListItem',item:{...entity,'@id':'#branch2',name:'Chi nhánh QA'}},{'@type':'ListItem',item:{...entity,'@id':'#house','@type':'House'}}]};
 const rows=extractApprovedWebsiteRecords(html(list),page);
 assert.equal(rows.length,2);
 assert.deepEqual(rows[0].openingHours,[{day:'Mo',opens:'09:00',closes:'18:30'},{day:'Tu',opens:'09:00',closes:'18:30'}]);
 assert.equal(rows[1].name,'Chi nhánh QA');
 assert.equal(extractApprovedWebsiteRecords(html({arbitraryNestedData:entity}),page).length,0);
});
