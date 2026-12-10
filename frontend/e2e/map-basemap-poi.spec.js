import {test,expect} from '@playwright/test';
import {resolveBasemapPoi,rankVisibleBasemapPois,searchVisibleBasemapPois,isBasemapTextQuery} from '../src/lib/basemapPoiSelection.js';
import {shareMapPinPath,decodeSharedMapPin} from '../src/lib/mapSavedViews.js';

const layer={id:'pois',source:'protomaps','source-layer':'pois',type:'symbol'};
const poi={source:'protomaps',sourceLayer:'pois',layer,geometry:{type:'Point',coordinates:[105.538347,21.012293]},properties:{'name:vi':'Cổng Khởi nghiệp',kind:'park'}};
const point={x:120,y:80};
function fakeMap(exact=[],nearby=[],layers=[layer]){
 return {getStyle:()=>({layers}),queryRenderedFeatures:(hit,options)=>{
   expect(options.layers).toEqual(['pois']);
   return Array.isArray(hit)?nearby:exact;
 }};
}
test('rendered Protomaps label selects source coordinate and name, not a road or HOLA marker',()=>{
 const result=resolveBasemapPoi(fakeMap([{...poi,sourceLayer:'roads'},poi]),point);
 expect(result).toMatchObject({title:'Cổng Khởi nghiệp',lat:21.012293,lng:105.538347,featureKind:'basemap-poi'});
 expect(result.subtitle).toContain('Chưa xác minh');
 expect(resolveBasemapPoi(fakeMap([{...poi,properties:{ref:'123'}}]),point)).toBeNull();
 expect(resolveBasemapPoi(fakeMap([{...poi,source:'hola-place-points'}]),point)).toBeNull();
 expect(resolveBasemapPoi(fakeMap([{...poi,geometry:{type:'LineString',coordinates:[]}}]),point)).toBeNull();
 expect(resolveBasemapPoi(fakeMap([],[],[]),point)).toBeNull();
});
test('small hit tolerance handles a single nearby label without guessing between different POIs',()=>{
 expect(resolveBasemapPoi(fakeMap([],[poi,poi]),point)?.title).toBe('Cổng Khởi nghiệp');
 expect(resolveBasemapPoi(fakeMap([],[poi,{...poi,properties:{name:'Khác'}}]),point)).toBeNull();
 expect(resolveBasemapPoi(fakeMap(),point)).toBeNull();
 expect(resolveBasemapPoi({getStyle:()=>{throw Error('style changed');}},point)).toBeNull();
});

test('map click opens read-only base POI card; blank click stays a normal coordinate pin',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/auth/refresh')return route.fulfill({status:401,json:{}});
  if(path.startsWith('/api/map-layers'))return route.fulfill({json:{type:'FeatureCollection',features:[]}});
  return route.fulfill({json:{items:[],total:0,ok:true}});
 });
 await page.goto('/map',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>Boolean(window.__HOLA_MAP_INSTANCE__?.getLayer('hm-place-point-label'))),{timeout:20000}).toBe(true);
 // Simulate vector tile hit results independently of external PMTiles/fonts.
 await page.evaluate(({layer,poi})=>{
  const map=window.__HOLA_MAP_INSTANCE__;
  const style=map.getStyle.bind(map),query=map.queryRenderedFeatures.bind(map);
  map.getStyle=()=>{const current=style();return {...current,layers:[...(current?.layers||[]).filter(l=>l.id!=='pois'),layer]};};
  map.queryRenderedFeatures=(geometry,options)=>options?.layers?.includes('pois')?[poi]:[];
  window.__restorePoiHit=()=>{map.getStyle=style;map.queryRenderedFeatures=query;};
  map.fire('click',{point:{x:120,y:80},lngLat:{lng:105.5384,lat:21.0124}});
 },{layer,poi});
 const card=page.getByRole('complementary',{name:'Địa điểm bản đồ nền'});
 await expect(card).toBeVisible();
 await expect(card).toContainText('Cổng Khởi nghiệp');
 await expect(card).toContainText('Chưa xác minh');
 await expect(card).toContainText('OpenStreetMap contributors');
 await expect(card).toContainText('21.012293');
 await expect(card).toContainText('105.538347');
 await expect(card.getByRole('link',{name:'Đóng góp'})).toHaveAttribute('href','/contribute?lat=21.012293&lng=105.538347');
 await card.getByRole('button',{name:'Bỏ ghim'}).click();
 await page.evaluate(()=>{
  const map=window.__HOLA_MAP_INSTANCE__;
  map.queryRenderedFeatures=()=>[];
  map.fire('click',{point:{x:300,y:200},lngLat:{lng:105.5384,lat:21.0124}});
 });
 const blank=page.getByRole('complementary',{name:'Điểm đã ghim'});
 await expect(blank).toContainText('Điểm đã ghim');
 await expect(blank).toContainText('21.012400');
 await expect(blank).not.toContainText('OpenStreetMap contributors');
 await page.evaluate(()=>window.__restorePoiHit());
});


test('viewport search supports accents, one typo and nearby same-name dedupe, not proximity or housing',()=>{
 const rename=(name,lng=105.538347)=>({...poi,geometry:{type:'Point',coordinates:[lng,21.012293]},properties:{name}});
 const candidates=[rename('Cổng Khởi nghiệp'),rename('Cổng Khởi nghiệp',105.53835),rename('Cổng Khởi nghiệp',105.541),rename('Cổng Khởi nghiệp',0),rename('Cổng khác')];
 expect(rankVisibleBasemapPois(candidates,'cong khoi nghiep')).toHaveLength(2);
 expect(rankVisibleBasemapPois(candidates,'cong khoi nghiep',[{name:'Cổng Khởi nghiệp',lng:105.538347,lat:21.012293}])).toHaveLength(1);
 expect(rankVisibleBasemapPois(candidates,'cong khoi nghiepp')).toHaveLength(2);
 expect(isBasemapTextQuery('quán ăn gần FPT')).toBe(false);
 expect(isBasemapTextQuery('phòng trọ')).toBe(false);
 const map={getContainer:()=>({isConnected:true}),getStyle:()=>({layers:[layer]}),getCanvas:()=>({clientWidth:500,clientHeight:300}),queryRenderedFeatures:(bounds,options)=>{
  expect(bounds).toEqual([[0,0],[500,300]]);expect(options.layers).toEqual(['pois']);return candidates;
 }};
 expect(searchVisibleBasemapPois(map,'cong khoi nghiep')).toHaveLength(2);
 expect(searchVisibleBasemapPois({...map,getContainer:()=>({isConnected:false})},'cong khoi nghiep')).toEqual([]);
});
test('pin share includes coordinates only, is bounded, and cannot claim an identity',()=>{
 const path=shareMapPinPath({lng:105.538347,lat:21.012293,title:'Unverified POI',secret:'test-private'});
 const params=new URLSearchParams(path.split('?')[1]);
 expect(decodeSharedMapPin(params.get('pin'))).toEqual({lng:105.538347,lat:21.012293});
 expect([...params.keys()].sort()).toEqual(['mapView','pin']);
 expect(path).not.toContain('private');
 expect(path).not.toContain('Unverified');
 expect(decodeSharedMapPin('0,0')).toBeNull();
 expect(decodeSharedMapPin('105.538347,21.012293,extra')).toBeNull();
 expect(shareMapPinPath({lng:0,lat:0})).toBeNull();
});
test('search shows local basemap fallback separately and opens its card',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/auth/refresh')return route.fulfill({status:401,json:{}});
  if(path.startsWith('/api/map-layers'))return route.fulfill({json:{type:'FeatureCollection',features:[]}});
  return route.fulfill({json:{items:[],total:0,ok:true}});
 });
 await page.goto('/map',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>Boolean(window.__HOLA_MAP_INSTANCE__?.getLayer('hm-place-point-label'))),{timeout:20000}).toBe(true);
 await page.evaluate(({layer,poi})=>{
  const map=window.__HOLA_MAP_INSTANCE__;
  const style=map.getStyle.bind(map),query=map.queryRenderedFeatures.bind(map);
  map.getStyle=()=>{const current=style();return {...current,layers:[...(current?.layers||[]).filter(l=>l.id!=='pois'),layer]};};
  map.queryRenderedFeatures=(geometry,options)=>options?.layers?.includes('pois')?[poi]:[];
  window.__restorePoiHit=()=>{map.getStyle=style;map.queryRenderedFeatures=query;};
 },{layer,poi});
 await page.getByRole('textbox',{name:'Tìm kiếm Hola Maps'}).fill('cong khoi nghiep');
 const section=page.getByRole('region',{name:'Kết quả bản đồ nền'});
 const result=section.getByRole('button',{name:/Cổng Khởi nghiệp/});
 await expect(result).toBeVisible();
 await expect(result).toContainText('Chưa xác minh');
 await result.click();
 await expect(page.getByRole('complementary',{name:'Địa điểm bản đồ nền'})).toContainText('Cổng Khởi nghiệp');
 await page.getByRole('button',{name:'Chia sẻ vị trí này'}).click();
 const url=await page.getByLabel('Liên kết vị trí').inputValue();
 expect(new URL(url).searchParams.get('pin')).toBe('105.538347,21.012293');
 await page.evaluate(()=>window.__restorePoiHit());
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('complementary',{name:'Điểm đã ghim'})).toContainText('Điểm được chia sẻ');
 await expect(page.getByRole('complementary',{name:'Điểm đã ghim'})).toContainText('21.012293');
});
