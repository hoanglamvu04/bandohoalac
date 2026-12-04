import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeOsmElement,buildOsmQuery,osmQueryTiles,fetchOsmElements,OSM_ENDPOINT} from '../src/services/osmPoi.service.js';
import {getPoiCoverageAudit} from '../src/services/poiCoverage.service.js';
import {pool} from '../src/database/pool.js';
const poi=(tags={},extra={})=>({type:'node',id:123456,lon:105.51716,lat:21.0268665,tags:{name:'QA market',amenity:'marketplace',...tags},...extra});
test('OSM uses stable ID, real public tags and source attribution, no confidence or contacts',()=>{
 const r=normalizeOsmElement(poi({'name:vi':'Chợ QA',phone:'0987654321'}));
 assert.equal(r.name,'Chợ QA');assert.equal(r.source,'OSM');assert.equal(r.externalId,'node/123456');assert.equal(r.mappedCategorySlug,'sieu-thi');assert.equal(r.confidence,null);assert.equal(r.phone,null);assert.equal(r.rawPayload.license,'ODbL-1.0');assert.ok(!JSON.stringify(r.rawPayload).includes('0987654321'));
 const w=normalizeOsmElement(poi({amenity:undefined,shop:'supermarket'},{type:'way',center:{lon:105.518,lat:21.026}}));
 assert.equal(w.externalId,'way/123456');assert.equal(w.mappedCategorySlug,'sieu-thi');assert.equal(w.rawPayload.geometry,'BOUNDING_BOX_CENTER');
 for(const x of [poi({name:''}),poi({access:'private'}),poi({disused:'yes'}),poi({amenity:undefined,tourism:'hotel'}),poi({amenity:undefined,building:'apartments'}),poi({},{lon:0,lat:0}),poi({},{lon:null}),poi({},{id:'1'})])assert.equal(normalizeOsmElement(x),null);
});
test('OSM fetch is fixed, sequential, bounded, rejects partial and oversized responses',async()=>{
 assert.equal(osmQueryTiles().length,4);assert.match(buildOsmQuery(osmQueryTiles()[0]),/marketplace/);assert.match(buildOsmQuery(osmQueryTiles()[0]),/supermarket/);assert.throws(()=>buildOsmQuery([0,0,180,90]));
 let calls=0,pauses=0;
 const elements=await fetchOsmElements({pause:async()=>{pauses++},fetchImpl:async(url,options)=>{calls++;assert.equal(url,OSM_ENDPOINT);assert.equal(options.redirect,'error');assert.equal(options.method,'POST');assert.ok(options.body.get('data').includes('out center'));return new Response(JSON.stringify({elements:[poi()]}));}});
 assert.equal(calls,4);assert.equal(pauses,3);assert.equal(elements.length,1);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response(JSON.stringify({remark:'timeout',elements:[poi()]}))}),/incomplete/);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response('',{status:429})}),/429/);
 await assert.rejects(fetchOsmElements({pause:async()=>{},fetchImpl:async()=>new Response('{}',{headers:{'content-length':'99999999'}})}),/too large/);
});
test('Coverage includes nine zones, no housing, separate public and review counts',async()=>{
 const report=await getPoiCoverageAudit({query:async(sql,args)=>{assert.match(sql,/ST_DWithin/);assert.match(sql,/LIMIT 1/);assert.match(sql,/bat-dong-san/);assert.equal(JSON.parse(args[0]).length,9);
 return {rows:[{zone:'hoa-lac',category:'sieu-thi',source:'ADMIN',state:'PUBLISHED',count:2},{zone:'hoa-lac',category:'sieu-thi',source:'OSM',state:'REVIEW',count:3}]};}});
 assert.equal(report.zones.length,9);assert.equal(report.totals.published,2);assert.equal(report.totals.pending,3);assert.ok(!report.zones.find(z=>z.id==='hoa-lac').zeroPriorityCategories.includes('sieu-thi'));
});
test.after(async()=>pool.end());
