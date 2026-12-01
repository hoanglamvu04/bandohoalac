import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/database/pool.js';
import {listHomeSections} from '../src/services/place.service.js';

test('Home sections select actual verification time while retaining public area and bounded result scope',async t=>{
  const verified='2026-11-25T09:00:00.000Z';
  const query=t.mock.method(pool,'query',async(sql,params)=>{
    assert.match(sql,/p\.last_verified_at,/);
    assert.match(sql,/\(p\.last_verified_at IS NOT NULL\) DESC/);
    assert.match(sql,/p\.status = 'PUBLISHED'/);
    assert.match(sql,/ST_Intersects/);
    assert.equal(params[1],16);
    return {rows:[
      {id:1,category_slug:'cafe',category:'Cafe',category_total:2,last_verified_at:verified,lat:21,lng:105.5},
      {id:2,category_slug:'cafe',category:'Cafe',category_total:2,last_verified_at:null,lat:21,lng:105.5}
    ]};
  });
  const sections=await listHomeSections({limit:100});
  assert.equal(query.mock.callCount(),1);
  assert.equal(sections[0].category.totalCount,2);
  assert.equal(sections[0].items[0].lastVerifiedAt,verified);
  assert.equal(sections[0].items[1].lastVerifiedAt,null);
});
