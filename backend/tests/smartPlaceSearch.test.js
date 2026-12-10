import assert from 'node:assert/strict';
import test from 'node:test';
import {
  anchorCandidates,
  foldSearchText,
  inferCategory,
  splitProximityQuery,
  selectBestAnchorMatch
} from '../src/services/smartPlaceSearch.service.js';

test('FPT alias tries the university canonical name before the raw keyword', () => {
  const candidates = anchorCandidates('FPT');
  assert.equal(candidates[0].query, 'Trường Đại học FPT');
  assert.equal(candidates[0].preferredCategory, 'truong-hoc');
});

test('FPT anchor prefers the university over a shop or bank carrying FPT keyword', () => {
  const candidate = anchorCandidates('FPT')[0];
  const selected = selectBestAnchorMatch([
    {
      id: 'shop',
      name: 'FPT Shop 03 Nguyễn Thái Học',
      categorySlug: 'sieu-thi',
      lat: 21.01,
      lng: 105.52
    },
    {
      id: 'bank',
      name: 'TPBank LiveBank FPT Polytechnic',
      categorySlug: 'ngan-hang-atm',
      lat: 21.02,
      lng: 105.53
    },
    {
      id: 'university',
      name: 'Trường Đại học FPT',
      categorySlug: 'truong-hoc',
      lat: 21.013,
      lng: 105.527
    }
  ], candidate);

  assert.equal(selected.id, 'university');
});

test('ĐHQG alias prefers an education landmark', () => {
  const candidate = anchorCandidates('đại học quốc gia')[0];
  const selected = selectBestAnchorMatch([
    {
      id: 'cafe',
      name: 'Cafe Đại học Quốc gia',
      categorySlug: 'cafe',
      lat: 21.01,
      lng: 105.5
    },
    {
      id: 'vnu',
      name: 'Đại học Quốc gia Hà Nội',
      categorySlug: 'truong-hoc',
      lat: 21.04,
      lng: 105.51
    }
  ], candidate);

  assert.equal(selected.id, 'vnu');
});

test('road anchors are valid search anchors with coordinates', () => {
  const candidate = anchorCandidates('Đường 420')[0];
  const selected = selectBestAnchorMatch([
    {
      id: 'map:420',
      resultType: 'road',
      name: 'Đường 420',
      categorySlug: 'duong',
      lat: 20.995,
      lng: 105.51
    },
    {
      id: 'place:420',
      name: 'Quán 420',
      categorySlug: 'an-uong',
      lat: 20.996,
      lng: 105.511
    }
  ], candidate);

  assert.equal(selected.id, 'map:420');
});

test('search folding handles Vietnamese street names consistently', () => {
  assert.equal(foldSearchText('Đường Tỉnh 420'), 'duong tinh 420');
  assert.equal(foldSearchText('ĐT.420'), 'dt 420');
});


test('local service intents use full phrases, longest match and unaccented queries',()=>{
 const queries=[['quán cơm','an-uong'],['tra sua','cafe'],['chợ','sieu-thi'],['cho thuê','bat-dong-san'],['cửa hàng sửa xe','dich-vu'],['nhà văn hóa','co-quan'],['sân cầu lông','the-thao'],['nhà thuốc','y-te'],['banh mi','an-uong']];
 for(const [query,category] of queries)assert.equal(inferCategory(query),category,query);
 assert.equal(inferCategory('đặt lịch'),null);
 assert.equal(inferCategory('đất'),'bat-dong-san');
 assert.equal(inferCategory('bán đất'),'bat-dong-san');
 assert.deepEqual(splitProximityQuery('quán cơm xung quanh Đại học FPT'),{intent:'quán cơm',anchor:'Đại học FPT'});
 assert.deepEqual(splitProximityQuery('quan com gan FPT'),{intent:'quan com',anchor:'FPT'});
 assert.equal(splitProximityQuery('Chợ Hòa Lạc'),null);
});
test('explicit shop names do not expand university aliases, and invalid anchors fall back safely',()=>{
 const explicit=anchorCandidates('FPT Shop')[0];assert.equal(explicit.query,'FPT Shop');assert.equal(explicit.preferredCategory,null);
 const candidate=anchorCandidates('ĐHQG Hòa Lạc')[0];assert.equal(candidate.preferredCategory,'truong-hoc');
 const shop={name:'FPT Shop',categorySlug:'sieu-thi',lat:21.01,lng:105.52};
 const cafe={name:'Cafe Đại học Quốc gia Hà Nội',categorySlug:'cafe',lat:21.02,lng:105.52};
 assert.equal(selectBestAnchorMatch([shop,cafe],candidate),null);
 assert.equal(selectBestAnchorMatch([{name:'Đại học Quốc gia Hà Nội',categorySlug:'truong-hoc',lat:null,lng:105.52}],candidate),null);
 assert.equal(selectBestAnchorMatch([{name:'Trường khác',categorySlug:'truong-hoc',lat:21.02,lng:105.52}],candidate),null);
 assert.equal(selectBestAnchorMatch([shop],explicit),shop);
});
