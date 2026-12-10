import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/database/pool.js';
import {poiQualityFilter} from '../src/services/poiQualityRules.js';
import {listImportedPlaces} from '../src/services/placeImport.service.js';
test('quality filters are allowlisted and limited to pending non-housing candidates',async()=>{
 assert.equal(poiQualityFilter(),null);
 assert.match(poiQualityFilter('MISSING_ADDRESS'),/BTRIM/);
 assert.match(poiQualityFilter('MISSING_CATEGORY'),/NOT EXISTS/);
 assert.match(poiQualityFilter('STALE'),/90 days/);
 assert.match(poiQualityFilter('CLOSED'),/permanently_closed/);
 for(const key of ['__proto__','DROP TABLE','constructor',null])assert.throws(()=>poiQualityFilter(key));
 await listImportedPlaces({source:'OSM',quality:'STALE',zoneId:'hoa-lac',limit:20},{query:async(sql,args)=>{
  assert.match(sql,/ip.import_status IN \('NEW','REVIEW'\)/);assert.match(sql,/bat-dong-san/);
  assert.match(sql,/ORDER BY ST_Distance/);assert.match(sql,/90 days/);
  assert.equal(args[1],'hoa-lac');assert.equal(args[2],'OSM');assert.equal(args[3],20);return {rows:[]};
 }});
 await assert.rejects(listImportedPlaces({zoneId:'not-real'},{query:()=>assert.fail()}),/Vùng phục vụ/);
 await assert.rejects(listImportedPlaces({quality:'DROP TABLE'},{query:()=>assert.fail()}),/Bộ lọc/);
});
test.after(async()=>pool.end());
