import {test,expect} from '@playwright/test';
test.use({serviceWorkers:'block'});
const origin='https://tro.dothihoalac.vn';
const facility='22222222-2222-4222-8222-222222222222';
const filter='vertical=housing&category=bat-dong-san&listingType=RENT&source=trohoalac';
function room(id,price,name){
 const externalId='11111111-1111-4111-8111-'+String(-id).padStart(12,'0');
 return {id:String(id),externalId,facilityId:facility,externalSource:'trohoalac',sourceLabel:'TRỌ HÒA LẠC',roomType:'Khép kín',offerKind:'rent',sourceStatus:'available',availableSpots:0,
 detailUrl:origin+'/#/room/'+externalId,snapshotExpiresAt:new Date(Date.now()+900000).toISOString(),name,category:'Bất động sản',categorySlug:'bat-dong-san',status:'PUBLISHED',
 lat:21.01354,lng:105.52522,address:'Hòa Lạc',images:[],housing:{listingType:'RENT',monthlyRent:price,areaM2:25,availabilityStatus:'AVAILABLE',listingStatus:'ACTIVE',availableRooms:1}};
}
for(const width of [390,1440])test('HM9 grouped price markers, source details and real iframe at '+width,async({page})=>{
 test.setTimeout(60000);
 const a=room(-101,2000000,'HM9 phòng A'),b=room(-102,3000000,'HM9 phòng B'),expired={...room(-103,1000000,'HM9 hết hạn'),snapshotExpiresAt:new Date(Date.now()-1000).toISOString()};
 const items=[a,b,expired],requests=[];
 // Delay the ordinary paged listing response only on the deep-link load.
 // This reproduces the regression: the detail and full mirror arrive first.
 let delayHousing=false, releaseHousing;
 const housingGate=new Promise(resolve=>{releaseHousing=resolve;});
 await page.setViewportSize({width,height:844});
 await page.route('**/api/**',async r=>{
  const u=new URL(r.request().url());
  if(u.pathname==='/api/auth/refresh')return r.fulfill({status:401,json:{}});
  if(['/api/housing','/api/housing/trohoalac-map'].includes(u.pathname)){
   requests.push(Object.fromEntries(u.searchParams));
   if(delayHousing&&u.pathname==='/api/housing')await housingGate;
   return r.fulfill({json:{items,meta:{total:items.length,count:items.length,hasMore:false}}});
  }
  if(u.pathname==='/api/housing/'+a.id)return r.fulfill({json:{item:a}});
  if(u.pathname==='/api/housing/'+b.id)return r.fulfill({json:{item:b}});
  if(u.pathname.startsWith('/api/map-layers'))return r.fulfill({json:{type:'FeatureCollection',features:[]}});
  return r.fulfill({json:{items:[],total:0,ok:true}});
 });
 const markers=async frame=>{
  try{return await frame.evaluate(async()=>{
   const map=window.__HOLA_MAP_INSTANCE__,source=map?.getSource('hola-place-points');
   if(!source||!map.getLayer('hm-housing-price-label'))return [];
   return (await source.getData()).features.filter(f=>String(f.properties.placeId).startsWith('-')).map(f=>f.properties.priceLabel).sort();
  });}catch{return [];}
 };
 await page.goto('/map?'+filter);
 await expect.poll(()=>markers(page),{timeout:20000}).toEqual(['Từ 2 tr/th']);
 const key='he_E2E_PLACEHOLDER';
 await page.route('**/__hm9_host',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{width:100%;height:100vh;border:0}</style><iframe title="HOLA Maps" src="/embed?key='+key+'&'+filter+'"></iframe>'}));
 requests.length=0;
 await page.goto('/__hm9_host');
 const embed=page.frameLocator('iframe');
 await expect(embed.locator('.map-ui-v8')).toBeVisible();
 await expect(embed.locator('.navbar,.bottom-nav')).toHaveCount(0);
 const frame=page.frames().find(f=>f.url().includes('/embed?'));assertFrame(frame);
 await expect.poll(()=>markers(frame),{timeout:20000}).toEqual(['Từ 2 tr/th']);
 expect(requests.some(p=>p.source==='trohoalac'&&p.listingType==='RENT')).toBe(true);
 expect(new URL(frame.url()).searchParams.get('key')).toBe(key);
 await expect(embed.getByText('HM9 hết hạn')).toHaveCount(0);
 // Clicking a marker's selected listing is represented by the same public
 // deep link used by map selection, without calling the native contact API.
 delayHousing=true;
 const latePageResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/housing'&&r.frame()===frame);
 const group=embed.getByRole('region',{name:'Các tin cùng cơ sở'});
 try{
  await frame.goto('/embed?key='+key+'&'+filter+'&place='+a.id);
  await expect(embed.getByRole('link',{name:'Xem tại TRỌ HÒA LẠC'})).toHaveAttribute('href',a.detailUrl);
  await expect(group).toContainText('2 tin cùng cơ sở');
 }finally{releaseHousing();}
 await (await latePageResponse).finished();
 // Give the response handler/React render a turn, then exercise the actual
 // inspector, including the second link after the delayed list replacement.
 await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(group).toBeVisible();
 await expect(embed.getByRole('link',{name:'Xem tại TRỌ HÒA LẠC'})).toHaveAttribute('href',a.detailUrl);
 if(width<=760){
  await embed.getByRole('button',{name:'Mở rộng xem nhanh',exact:true}).click();
  await expect(embed.getByRole('button',{name:'Thu gọn xem nhanh',exact:true})).toHaveAttribute('aria-expanded','true');
 }
 const links=group.getByRole('link');
 await expect(links).toHaveCount(2);
 for(const offer of [a,b]){
  const link=group.getByRole('link',{name:offer.name,exact:true});
  await expect(link).toHaveAttribute('href',offer.detailUrl);
  await expect(link).toHaveAttribute('target','_blank');
  await expect(link).toBeVisible();
  await expect(link).toContainText(offer.name);
  await expect(link).toContainText(offer.housing.monthlyRent/1000000+' triệu/tháng');
 }
 // Check that the second offer really is reachable, not just present in DOM.
 const second=group.getByRole('link',{name:b.name,exact:true});
 await second.scrollIntoViewIfNeeded();
 await second.click({trial:true});
});
function assertFrame(frame){if(!frame)throw Error('Embed iframe missing');}
