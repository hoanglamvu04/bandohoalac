import test from 'node:test';
import assert from 'node:assert/strict';
import {assessPoiCandidate,getPoiCandidateReview} from '../src/services/poiCandidateReview.service.js';
const item={id:1,name:'Chợ Hòa Lạc',source:'OSM',lat:21.0268665,lng:105.51716,address:null,mapped_category_slug:'sieu-thi',import_status:'REVIEW',raw_payload:{geometry:'BOUNDING_BOX_CENTER',name:'Chợ Hòa Lạc cũ',lat:21.0278665,lng:105.51716}};
test('coordinate and name drift flags are evidence, not public confirmation',()=>{
 const result=assessPoiCandidate(item,[{id:2,name:'Cho Hoa Lac',kind:'PUBLIC',source:'ADMIN',category_slug:'sieu-thi',state:'PUBLISHED',distance_m:35},{id:3,name:'Quán ăn khác',kind:'STAGING',source:'OVERTURE',category_slug:'an-uong',distance_m:5},{id:4,name:'Chợ Hòa Lạc',kind:'STAGING',source:'LICENSED_FEED',category_slug:'sieu-thi',distance_m:251}]);
 assert.equal(result.coordinates.evidence,'OSM_APPROXIMATE_CENTER');assert.ok(result.coordinates.zone);assert.ok(result.coordinates.sourceDriftMeters>100);
 for(const flag of ['MISSING_ADDRESS','SOURCE_NAME_CHANGED','SOURCE_COORDINATE_CHANGED','APPROXIMATE_CENTER','PUBLICATION_LOCKED'])assert.ok(result.flags.includes(flag));
 assert.equal(result.matches.length,1);assert.equal(result.matches[0].signal,'STRONG_NAME_CATEGORY_NEARBY');assert.match(result.notice,/không chứng minh/);
 assert.equal(assessPoiCandidate({...item,lat:null,lng:null}).coordinates.zone,null);
});
test('review API uses only bounded read queries, rejects invalid ID and missing row',async()=>{
 let calls=0;
 const result=await getPoiCandidateReview('1',{query:async(sql,args)=>{calls++;assert.match(sql,/SELECT/);assert.doesNotMatch(sql,/INSERT INTO|UPDATE imported_places|DELETE FROM/);
  if(calls===1){assert.deepEqual(args,['1']);return {rows:[item]};}
  assert.match(sql,/ST_DWithin/);assert.match(sql,/250/);assert.match(sql,/LIMIT 40/);assert.match(sql,/bat-dong-san/);return {rows:[]};
 }});
 assert.equal(result.id,'1');assert.equal(calls,2);
 await assert.rejects(getPoiCandidateReview('1 OR 1=1',{query:()=>assert.fail()}),/không hợp lệ/);
 await assert.rejects(getPoiCandidateReview('9223372036854775808',{query:()=>assert.fail()}),/không hợp lệ/);
 await assert.rejects(getPoiCandidateReview('9',{query:async()=>({rows:[]})}),/Không tìm thấy/);
});
