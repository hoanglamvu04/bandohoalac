import { test, expect } from '@playwright/test';

const image = '/__mobile_v10_test.svg';
const place = {
  id:9201, name:'Cafe kiểm thử mobile', slug:'cafe-kiem-thu-mobile', category:'Cafe',
  categorySlug:'cafe', address:'Tân Xã, Hòa Lạc', lat:21.01354,lng:105.52522,
  status:'PUBLISHED', rating:4.6,reviews:12,images:[image],cardImages:[image],
  description:'Cà phê và không gian sân vườn.'
};
async function mock(page, signedIn=false) {
  await page.route('**/__mobile_v10_test.svg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#97b5a9"/></svg>'}));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/auth/refresh') return r.fulfill(signedIn?{json:{token:'mobile-test-token',user:{id:7,name:'QA',email:'qa@example.invalid',role:'USER'}}}:{status:401,json:{}});
    if(path==='/api/places/9201') return r.fulfill({json:place});
    if(path==='/api/directions') return r.fulfill({json:{provider:'OSRM',distanceMeters:4200,durationSeconds:240,geometry:{type:'LineString',coordinates:[[105.52,21.01],[105.52522,21.01354]]},hazards:[]}});
    if(path==='/api/places/bounds'||path==='/api/places') return r.fulfill({json:{items:[place],total:1,hasMore:false}});
    if(path.startsWith('/api/map-layers')) return r.fulfill({json:{type:'FeatureCollection',features:[]}});
    return r.fulfill({json:{items:[],total:0,ok:true}});
  });
}
for(const width of [320,390,430]) {
  test('V10 mobile search, chip strip and full sheet do not overlap at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.goto('/map',{waitUntil:'domcontentloaded'});
    const search=page.locator('.navbar .hm-search-v2');
    const header=page.locator('.navbar');
    const chips=page.locator('.hm-discovery-filters');
    const rail=page.locator('.hm-sidebar-v6');
    await expect(search).toBeVisible();
    await expect(page.locator('.hm-search-v2')).toHaveCount(1);
    const logo=header.locator('.brand-logo-main');
    await expect(logo).toBeVisible();
    await expect(header.locator('.brand-logo-compact')).toBeHidden();
    await expect.poll(() => logo.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
    const gps=page.locator('#hm-mobile-location-slot .hm-my-location-filter');
    await expect(gps).toBeVisible();
    await expect(gps).toHaveText('Vị trí của tôi');
    const gpsRect=await gps.boundingBox(), labelRect=await gps.locator('span').boundingBox();
    expect(labelRect.x).toBeGreaterThanOrEqual(gpsRect.x);
    expect(labelRect.x+labelRect.width).toBeLessThanOrEqual(gpsRect.x+gpsRect.width+1);
    expect(gpsRect.x+gpsRect.width).toBeLessThanOrEqual(width+1);
    expect(gpsRect.height).toBeGreaterThanOrEqual(44);
    const all=page.locator('.hm-map-topbar > .hm-mobile-mode-all');
    await expect(all).toBeInViewport({ratio:1});
    const ar=await all.boundingBox();
    expect(ar.x).toBeGreaterThanOrEqual(0);
    const icon=gps.locator('svg');
    await expect(icon).toBeVisible();
    const ir=await icon.boundingBox();
    expect(ir.width).toBeGreaterThanOrEqual(22);
    expect(ir.x).toBeGreaterThanOrEqual(gpsRect.x);
    expect(ir.x+ir.width).toBeLessThanOrEqual(labelRect.x+1);
    expect(await gps.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })).toBe(true);
    const sr=await search.boundingBox(),hr=await header.boundingBox(),cr=await chips.boundingBox();
    expect(sr.y).toBeGreaterThanOrEqual(hr.y-1);
    expect(sr.y+sr.height).toBeLessThanOrEqual(hr.y+hr.height+1);
    expect(cr.y).toBeGreaterThanOrEqual(hr.y+hr.height-1);
    expect(cr.x).toBeGreaterThanOrEqual(ar.x+ar.width-1);
    expect(cr.x+cr.width).toBeLessThanOrEqual(width+1);
    expect(await search.locator('input').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await chips.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    const toggle=page.locator('.hm-mobile-list-toggle');
    if(!(await rail.getAttribute('class')).includes('open')) await toggle.click();
    await expect(rail).toHaveClass(/open/);
    await rail.getByRole('button',{name:'Công cụ',exact:true}).click();
    await expect(rail).toHaveClass(/sheet-full/);
    const rb=await rail.boundingBox(),bottom=await page.locator('.bottom-nav').boundingBox();
    expect(rb.y).toBeGreaterThanOrEqual(cr.y+cr.height-2);
    expect(rb.y+rb.height).toBeLessThanOrEqual(bottom.y+2);
    await rail.getByRole('button',{name:'Chuyển về bản đồ'}).click();
    await expect(rail).not.toHaveClass(/\bopen\b/);
  });
}
test('V10 filter dialog opens independently and closes on Escape or results',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page);
  await page.goto('/map?vertical=food');
  const trigger=page.getByRole('button',{name:'Mở bộ lọc địa điểm'});
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:'Bộ lọc địa điểm'});
  await expect(dialog).toBeVisible();
  await expect(page.locator('.hm-mobile-filter-modal')).toBeVisible();
  const cafe=dialog.getByRole('group',{name:'Loại ăn uống'}).getByRole('button',{name:'Cafe',exact:true});
  await cafe.click();
  await expect(cafe).toHaveAttribute('aria-pressed','true');
  await expect(dialog.locator('.hm-mobile-filter-active')).toContainText('Cafe');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await trigger.click();
  await dialog.getByRole('button',{name:'Xem kết quả'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.hm-sidebar-v6')).toHaveClass(/open/);
});
test('V10 mobile place preview prioritizes actions before photo and can expand',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page);
  await page.goto('/map?vertical=food');
  const rail=page.locator('.hm-sidebar-v6');
  if(!(await rail.getAttribute('class')).includes('open')) await page.locator('.hm-mobile-list-toggle').click();
  await page.locator('.hm-place-row').first().click();
  const card=page.locator('.hm-place-inspector.hm-inspector-v9');
  await expect(card).toBeVisible();
  const heading=await card.locator('.hm-inspector-heading').boundingBox();
  const actions=await card.locator('.hm-inspector-actions').boundingBox();
  const hero=await card.locator('.hm-inspector-hero').boundingBox();
  expect(heading.y).toBeLessThan(actions.y);
  expect(actions.y+actions.height).toBeLessThanOrEqual(hero.y+1);
  expect(hero.height).toBe(200);
  const expand=card.getByRole('button',{name:'Mở rộng xem nhanh'});
  await expand.click();
  await expect(card).toHaveClass(/hm-inspector-expanded/);
  await card.getByRole('button',{name:'Đóng địa điểm'}).click();
  await expect(card).toHaveCount(0);
});
test('V10 authenticated mobile account menu remains above chips and has readable links',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page,true);
  await page.goto('/map');
  await page.locator('.mobile-account-button').click();
  const menu=page.locator('.compact-mobile-account-menu');
  await expect(menu).toBeVisible();
  const item=menu.getByRole('link',{name:'Trang cá nhân'});
  await expect(item).toBeVisible();
  expect(await item.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  const hit=await item.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
  expect(hit).toBe(true);
  await item.click();
  await expect(page).toHaveURL(/\/profile/);
});

test('V10.1 location is a visible floating action and requests GPS only on tap',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude:21.01354,longitude:105.52522,accuracy:15});
  await page.addInitScript(()=>{
    window.__v101GpsRequests=0;
    for (const name of ['watchPosition','getCurrentPosition']) {
      const original=navigator.geolocation[name].bind(navigator.geolocation);
      navigator.geolocation[name]=(...args)=>{window.__v101GpsRequests++;return original(...args);};
    }
  });
  await mock(page);
  await page.goto('/map');
  const button=page.locator('#hm-mobile-location-slot .hm-my-location-filter');
  await expect(button).toHaveText('Vị trí của tôi');
  expect(await page.evaluate(()=>window.__v101GpsRequests)).toBe(0);
  await button.click();
  await expect(button).toHaveText('Đã định vị',{timeout:15000});
  await expect(button.locator('svg.lucide-locate-fixed')).toBeVisible();
  expect(await page.evaluate(()=>window.__v101GpsRequests)).toBeGreaterThan(0);
  await expect(page.locator('.hm-location-notice.success')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>{
    const map=window.__HOLA_MAP_INSTANCE__;
    return map && !map.isMoving() ? Number(map.getZoom().toFixed(1)) : null;
  }),{timeout:10000}).toBe(12.8);
  const camera=await page.evaluate(()=>{
    const center=window.__HOLA_MAP_INSTANCE__.getCenter();
    return {lng:center.lng,lat:center.lat};
  });
  expect(camera.lng).toBeCloseTo(105.52522,3);
  expect(camera.lat).toBeCloseTo(21.01354,3);
});
test('V10.1 all map mixes ordinary, food and approved housing data without duplicate pins',async({page})=>{
  const home={id:9202,name:'Nhà đất kiểm thử chung',slug:'nha-dat-kiem-thu',category:'Bất động sản',categorySlug:'bat-dong-san',address:'Hòa Lạc',lat:21.0137,lng:105.5256,status:'PUBLISHED',rating:0,images:[]};
  const structured={...home,phone:null,housing:{listingType:'RENT',monthlyRent:2500000,areaM2:25,availabilityStatus:'AVAILABLE',listingStatus:'ACTIVE',contactName:'QA'}};
  const school={...place,id:9203,name:'Trường kiểm thử chung',category:'Giáo dục',categorySlug:'giao-duc',images:[],cardImages:[]};
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  const boundsRequests=[],housingRequests=[];
  await page.route('**/api/places/bounds?**',r=>{
    const p=new URL(r.request().url()).searchParams;
    boundsRequests.push(p.get('category'));
    const items=p.get('category')==='cafe'?[place]:p.get('category')==='an-uong'?[]:[place,school,home];
    return r.fulfill({json:{items,total:items.length,hasMore:false}});
  });
  await page.route('**/api/housing?**',r=>{
    housingRequests.push(Object.fromEntries(new URL(r.request().url()).searchParams));
    return r.fulfill({json:{items:[structured],meta:{total:1,hasMore:false}}});
  });
  await page.goto('/map?vertical=food&category=cafe');
  const all=page.getByRole('link',{name:'Bản đồ chung — tất cả địa điểm'});
  await all.click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(all).toHaveAttribute('aria-current','page');
  await expect.poll(()=>housingRequests.some(p=>p.west&&p.east&&p.south&&p.north)).toBe(true);
  await expect.poll(()=>boundsRequests.includes('all')).toBe(true);
  const rail=page.locator('.hm-sidebar-v6');
  if(!(await rail.getAttribute('class')).includes('open')) await page.locator('.hm-mobile-list-toggle').click();
  await expect(rail.getByRole('button',{name:/Nhà đất kiểm thử chung/})).toHaveCount(1);
  await expect(rail.getByRole('button',{name:/Cafe kiểm thử mobile/})).toBeVisible();
  await expect(rail.getByRole('button',{name:/Trường kiểm thử chung/})).toBeVisible();
  const property=rail.getByRole('button',{name:/Nhà đất kiểm thử chung/});
  await expect(property).toContainText('2,5 triệu/tháng');
  await expect.poll(async ()=>{
    try {
      return await page.evaluate(async ()=>{
        const map=window.__HOLA_MAP_INSTANCE__;
        const source=map?.getSource('hola-place-points');
        if(!source || !map?.getLayer('hm-housing-price-label')) return '';
        const data=await source.getData();
        const feature=data?.features?.find(f=>String(f.properties?.placeId)==='9202');
        return feature?.properties?.priceLabel || '';
      });
    } catch { return ''; }
  },{timeout:20000}).toBe('2,5 tr/th');
  await property.click();
  const card=page.locator('.hm-inspector-v9');
  await expect(card.locator('.hm-inspector-price')).toContainText('2,5 triệu/tháng');
  await expect(card.getByRole('link',{name:'Đăng nhập để hiện số'})).toBeVisible();
});

test('V10.1 a generic property preview loads public housing item only when selected',async({page})=>{
  const home={id:9204,name:'Nhà kiểm thử chi tiết chung',slug:'nha-kiem-thu-chi-tiet',category:'Bất động sản',categorySlug:'bat-dong-san',lat:21.01354,lng:105.52522,status:'PUBLISHED',images:[]};
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  let detailCalls=0,privateCalls=0;
  await page.route('**/api/places/bounds?**',r=>r.fulfill({json:{items:[home],total:1,hasMore:false}}));
  await page.route('**/api/housing/9204',r=>{detailCalls++;return r.fulfill({json:{item:{...home,phone:null,housing:{listingType:'RENT',monthlyRent:3000000,areaM2:30,availabilityStatus:'AVAILABLE'}}}});});
  await page.route('**/api/housing/9204/contact',r=>{privateCalls++;return r.fulfill({status:403,json:{}});});
  await page.goto('/map');
  await page.locator('.hm-mobile-list-toggle').click();
  const row=page.getByRole('button',{name:/Nhà kiểm thử chi tiết chung/});
  await expect(row).toBeVisible();
  expect(detailCalls).toBe(0);
  await row.click();
  await expect(page.locator('.hm-inspector-price')).toContainText('3 triệu/tháng');
  await expect(page.getByRole('link',{name:'Đăng nhập để hiện số'})).toBeVisible();
  expect(detailCalls).toBe(1);
  expect(privateCalls).toBe(0);
});

for (const width of [320,390,430]) {
  test('V11 map layer sheet has reachable styles and all ten toggles at ' + width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.goto('/map');
    const open=page.getByRole('button',{name:'Mở lớp bản đồ',exact:true});
    await expect(open).toBeInViewport({ratio:1});
    await expect(page.locator('.hm-basemap-switcher')).toHaveCount(0);
    await open.click();
    const dialog=page.getByRole('dialog',{name:'Loại bản đồ'});
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal','true');
    expect((await dialog.boundingBox()).width).toBeLessThanOrEqual(width+1);
    const styles=dialog.getByRole('group',{name:'Nền bản đồ'});
    await expect(styles.getByRole('button')).toHaveCount(3);
    await expect(styles.getByRole('button',{name:'Mặc định',exact:true})).toHaveAttribute('aria-pressed','true');
    const details=dialog.getByRole('group',{name:'Lớp dữ liệu'});
    await expect(details.getByRole('button')).toHaveCount(10);
    const terrain=details.getByRole('button',{name:'Địa hình',exact:true});
    const initial=await terrain.getAttribute('aria-pressed');
    await terrain.click();
    await expect(terrain).toHaveAttribute('aria-pressed',initial==='true'?'false':'true');
    await dialog.getByRole('button',{name:'Thêm kiểu nền'}).click();
    await expect(styles.getByRole('button')).toHaveCount(6);
    await styles.getByRole('button',{name:'Ban đêm',exact:true}).click();
    await expect(styles.getByRole('button',{name:'Ban đêm',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(styles.getByRole('button',{name:'Mặc định',exact:true})).toHaveAttribute('aria-pressed','false');
    await dialog.getByRole('button',{name:'Đóng lớp bản đồ',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    await open.click();
    await expect(dialog.getByRole('button',{name:'Ban đêm',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(terrain).toHaveAttribute('aria-pressed',initial==='true'?'false':'true');
    await styles.getByRole('button',{name:'Mặc định',exact:true}).click();
    await terrain.click();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
    await expect(page.locator('.hm-sidebar-v6')).not.toHaveClass(/\bopen\b/);
  });
}
test('V11 list layers shortcut uses same independent picker without replacing the list tab',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  await page.goto('/map');
  await page.locator('.hm-mobile-list-toggle').click();
  const rail=page.locator('.hm-sidebar-v6');
  await expect(rail).toHaveClass(/open/);
  await rail.getByRole('button',{name:'Lớp bản đồ',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Loại bản đồ'});
  await expect(dialog).toBeVisible();
  await expect(rail.locator('#hm-sidebar-layers')).toBeHidden();
  await dialog.getByRole('button',{name:'Đóng lớp bản đồ',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(rail.getByRole('button',{name:'Địa điểm',exact:true})).toHaveAttribute('aria-pressed','true');
});

for(const width of [320,390,430]){
  test('V11.1 filter tiles retain state and sticky actions at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    await page.goto('/map?vertical=food');
    await page.getByRole('button',{name:'Mở bộ lọc địa điểm'}).click();
    const dialog=page.getByRole('dialog',{name:'Bộ lọc địa điểm'});
    const food=dialog.getByRole('group',{name:'Loại ăn uống'});
    const rating=dialog.getByRole('group',{name:'Đánh giá'});
    const sort=dialog.getByRole('group',{name:'Sắp xếp'});
    const reset=dialog.getByRole('button',{name:'Đặt lại',exact:true});
    const results=dialog.getByRole('button',{name:'Xem kết quả'});
    await expect(reset).toBeDisabled();
    await food.getByRole('button',{name:'Cafe',exact:true}).click();
    await rating.getByRole('button',{name:'★ 4.5+',exact:true}).click();
    await sort.getByRole('button',{name:'Mới cập nhật',exact:true}).click();
    await expect(dialog.locator('.hm-mobile-filter-context')).toContainText('3 bộ lọc đang bật');
    await expect(page).toHaveURL(/rating=4.5/);
    await expect(page).toHaveURL(/sort=recent/);
    await expect(sort.getByRole('button',{name:'Gần vị trí tôi'})).toBeDisabled();
    await expect(results).toBeInViewport({ratio:1});
    const bounds=await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
    await reset.click();
    await expect(dialog).toBeVisible();
    await expect(rating.getByRole('button',{name:'Mọi đánh giá'})).toHaveAttribute('aria-pressed','true');
    await expect(sort.getByRole('button',{name:'Phù hợp'})).toHaveAttribute('aria-pressed','true');
    await expect(reset).toBeDisabled();
    await results.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.hm-sidebar-v6')).toHaveClass(/open/);
  });
}
test('V11.1 tool cards keep their real accordion actions and readable icons',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page);
  await page.goto('/map');
  await page.locator('.hm-mobile-list-toggle').click();
  const rail=page.locator('.hm-sidebar-v6');
  await rail.getByRole('button',{name:'Công cụ',exact:true}).click();
  const tools=rail.locator('#hm-sidebar-tools');
  const area=tools.locator('.hm-tool-area');
  await expect(area.locator('summary')).toBeVisible();
  const swatch=area.locator('.hm-tool-symbol');
  expect((await swatch.boundingBox()).width).toBe(48);
  await area.locator('summary').click();
  await expect(area).toHaveAttribute('open','');
  await expect(area.getByRole('button',{name:'Thống kê vùng này'})).toBeVisible();
  await area.locator('summary').click();
  await expect(area).not.toHaveAttribute('open','');
  const saved=tools.getByTestId('saved-map-views');
  await expect(saved.locator('.hm-mobile-tool-meta')).toHaveText('Chưa lưu góc nhìn');
  await saved.locator('summary').click();
  await expect(saved.getByRole('button',{name:'Lưu góc nhìn hiện tại'})).toBeVisible();
  await tools.getByRole('button',{name:/Khám phá theo phút lái xe/}).click();
  await expect(tools.getByRole('group',{name:'Giới hạn thời gian lái xe'})).toBeVisible();
});

for(const [width,height] of [[320,568],[390,844],[430,932]]) {
  test('V11.2 road report owns foreground and keeps send reachable at '+width,async({page})=>{
    await page.setViewportSize({width,height});
    await mock(page,true);
    await page.goto('/map');
    const trigger=page.getByRole('button',{name:'Báo ngập, đường cấm hoặc sự cố'});
    await trigger.click();
    const dialog=page.getByRole('dialog',{name:'Báo tình trạng khu vực'});
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal','true');
    await expect(page.locator('body > .hm-mobile-status-surface')).toHaveCount(1);
    await expect(page.locator('.hm-map-topbar')).toBeHidden();
    await expect(page.locator('.hm-mobile-layers-fab')).toBeHidden();
    await expect(page.locator('.hm-mobile-location-slot')).toBeHidden();
    // Privacy choices now live on /quyen-rieng-tu, not over the map.
    await expect(page.getByTestId('xhub-consent')).toHaveCount(0);
    expect(await page.locator('.map-app-shell').evaluate(el=>el.inert)).toBe(true);
    const close=dialog.getByRole('button',{name:'Đóng',exact:true});
    const send=dialog.getByRole('button',{name:'Gửi báo cáo cộng đồng'});
    const body=dialog.locator('.hm-status-form-body');
    await expect(close).toBeFocused();
    const hit=el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));};
    expect(await close.evaluate(hit)).toBe(true);
    expect(await send.evaluate(hit)).toBe(true);
    const panelRect=await dialog.boundingBox(), header=await page.locator('.navbar').boundingBox(), nav=await page.locator('.bottom-nav').boundingBox();
    expect(panelRect.y).toBeGreaterThanOrEqual(header.y+header.height-2);
    expect(panelRect.y+panelRect.height).toBeLessThanOrEqual(nav.y+2);
    expect(panelRect.width).toBeLessThanOrEqual(width+1);
    await dialog.getByLabel('Loại tình trạng').selectOption('REPORT_ROAD_CLOSURE');
    await dialog.getByLabel('Mức độ').selectOption('HIGH');
    await dialog.getByLabel('Mô tả thực tế').fill('Báo cáo kiểm thử giao diện');
    await body.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await expect(send).toBeInViewport({ratio:1});
    expect(await send.evaluate(hit)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.hm-map-topbar')).toBeVisible();
    await expect(page.locator('.hm-mobile-layers-fab')).toBeVisible();
    await expect(page.locator('.hm-mobile-location-slot')).toBeVisible();
    // Closing a road report must not restore the retired floating consent UI.
    await expect(page.getByTestId('xhub-consent')).toHaveCount(0);
    expect(await page.locator('.map-app-shell').evaluate(el=>el.inert)).toBe(false);
    await trigger.click();
    await expect(dialog.getByLabel('Mô tả thực tế')).toHaveValue('Báo cáo kiểm thử giao diện');
    await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
    await expect(dialog).toHaveCount(0);
  });
}
test('V11.2 signed-out report preserves login gate without showing submission',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page);
  await page.goto('/map');
  await page.getByRole('button',{name:'Báo ngập, đường cấm hoặc sự cố'}).click();
  const dialog=page.getByRole('dialog',{name:'Báo tình trạng khu vực'});
  await expect(dialog.getByText('Cần đăng nhập để gửi báo cáo')).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Gửi báo cáo cộng đồng'})).toHaveCount(0);
  await expect(dialog.getByRole('link',{name:'Đăng nhập'})).toBeVisible();
  await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
  await expect(dialog).toHaveCount(0);
});

for(const width of [320,390,430]){
  test('V11.3 housing budget presets and mixed map scope at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    const requestParams=[];
    const property={...place,id:9250,name:'Nhà ở QA',category:'Bất động sản',categorySlug:'bat-dong-san',housing:{listingType:'RENT',monthlyRent:2500000,areaM2:25,availabilityStatus:'AVAILABLE'}};
    await page.route('**/api/housing?**',r=>{
      requestParams.push(Object.fromEntries(new URL(r.request().url()).searchParams));
      return r.fulfill({json:{items:[property],meta:{total:1,hasMore:false}}});
    });
    await page.goto('/map?vertical=housing&category=bat-dong-san&listingType=RENT&minRent=1000000');
    await page.getByRole('button',{name:'Mở bộ lọc địa điểm'}).click();
    const dialog=page.getByRole('dialog',{name:'Bộ lọc địa điểm'});
    const modes=dialog.getByRole('group',{name:'Phạm vi bản đồ'});
    await expect(modes.getByRole('button',{name:'Bất động sản',exact:true})).toHaveAttribute('aria-pressed','true');
    const budget=dialog.locator('.hm-mobile-budget');
    await budget.getByRole('button',{name:'1,5–3 triệu',exact:true}).click();
    await expect(page).toHaveURL(/minRent=1500000/);
    await expect(page).toHaveURL(/maxRent=3000000/);
    await expect.poll(()=>requestParams.some(p=>p.minRent==='1500000'&&p.maxRent==='3000000')).toBe(true);
    await budget.getByLabel('Giá từ',{exact:true}).selectOption('2000000');
    await expect(page).toHaveURL(/minRent=2000000/);
    const send=dialog.getByRole('button',{name:'Xem kết quả'});
    await expect(send).toBeInViewport({ratio:1});
    await dialog.getByRole('group',{name:'Giao dịch'}).getByRole('button',{name:'Cần bán'}).click();
    await expect(budget.getByText('Khoảng giá bán',{exact:true})).toBeVisible();
    await expect(page).not.toHaveURL(/minRent=/);
    await budget.getByRole('button',{name:'2–5 tỷ',exact:true}).click();
    await expect(page).toHaveURL(/minPrice=2000000000/);
    await expect(page).toHaveURL(/maxPrice=5000000000/);
    await expect.poll(()=>requestParams.some(p=>p.listingType==='SALE'&&p.minPrice==='2000000000'&&p.maxPrice==='5000000000')).toBe(true);
    await modes.getByRole('button',{name:'Bản đồ chung',exact:true}).click();
    await expect(page).toHaveURL(/\/map$/);
    await expect(dialog).toBeVisible();
    await expect(modes.getByRole('button',{name:'Bản đồ chung',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(budget).toHaveCount(0);
    await expect(dialog.getByRole('group',{name:'Danh mục'})).toBeVisible();
    await send.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Bản đồ chung — tất cả địa điểm'})).toHaveAttribute('aria-current','page');
    await expect(page.locator('.hm-sidebar-v6').getByRole('button',{name:/Cafe kiểm thử mobile/})).toBeVisible();
    await expect(page.locator('.hm-sidebar-v6').getByRole('button',{name:/Nhà ở QA/})).toHaveCount(1);
  });
}

// V11.4: active scope is not a reset; each applied filter is visible and
// independently removable (existing parent/child dependencies still apply).
for(const width of [320,390,430]){
  test('V11.4 applied housing filters can be removed without resetting scope at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    await page.goto('/map?vertical=housing&category=bat-dong-san&listingType=RENT&minRent=1500000&maxRent=3000000&parking=true');
    await page.getByRole('button',{name:'Mở bộ lọc địa điểm'}).click();
    const dialog=page.getByRole('dialog',{name:'Bộ lọc địa điểm'});
    const applied=dialog.getByRole('group',{name:'Tiêu chí đang áp dụng'});
    const scope=dialog.getByRole('group',{name:'Phạm vi bản đồ'});
    await expect(applied.getByRole('button')).toHaveCount(4);
    await scope.getByRole('button',{name:'Bất động sản',exact:true}).click();
    await expect(page).toHaveURL(/minRent=1500000/);
    await expect(applied.getByRole('button')).toHaveCount(4);
    const parking=applied.getByRole('button',{name:'Bỏ lọc: Chỗ để xe'});
    const box=await parking.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width+1);
    await parking.click();
    await expect(page).not.toHaveURL(/parking=/);
    await expect(page).toHaveURL(/maxRent=3000000/);
    await expect(applied.getByRole('button')).toHaveCount(3);
    await applied.getByRole('button',{name:/Bỏ lọc: Thuê từ/}).click();
    await expect(page).not.toHaveURL(/minRent=/);
    await expect(page).toHaveURL(/maxRent=3000000/);
    await expect(dialog.locator('.hm-mobile-budget').getByLabel('Giá từ',{exact:true})).toHaveValue('');
    await expect(applied.getByRole('button')).toHaveCount(2);
    await expect(dialog.getByRole('button',{name:'Xem kết quả'})).toBeInViewport({ratio:1});
    await applied.getByRole('button',{name:'Bỏ lọc: Cho thuê'}).click();
    await expect(page).not.toHaveURL(/listingType=|maxRent=/);
    await expect(page).toHaveURL(/vertical=housing/);
    await expect(applied).toHaveCount(0);
  });
}
test('V11.4 reselecting food scope preserves filters and removing rating keeps category',async({page})=>{
  await page.setViewportSize({width:390,height:844});await mock(page);
  await page.goto('/map?vertical=food&category=cafe&rating=4.5');
  await page.getByRole('button',{name:'Mở bộ lọc địa điểm'}).click();
  const dialog=page.getByRole('dialog',{name:'Bộ lọc địa điểm'});
  await dialog.getByRole('group',{name:'Phạm vi bản đồ'}).getByRole('button',{name:'Ăn uống',exact:true}).click();
  const applied=dialog.getByRole('group',{name:'Tiêu chí đang áp dụng'});
  await expect(applied.getByRole('button')).toHaveCount(2);
  await applied.getByRole('button',{name:'Bỏ lọc: ★ 4.5+'}).click();
  await expect(page).not.toHaveURL(/rating=/);
  await expect(page).toHaveURL(/category=cafe/);
  await expect(applied.getByRole('button',{name:'Bỏ lọc: Cafe'})).toBeVisible();
  await expect(dialog.getByRole('group',{name:'Đánh giá'}).getByRole('button',{name:'Mọi đánh giá'})).toHaveAttribute('aria-pressed','true');
});

// Public homepage shares the map's legible account text but keeps its own
// page layout. Verify computed font sizes and scroll reachability on short phones.
for(const [width,height] of [[320,568],[390,844],[430,932]]){
  test('Mobile readable homepage and account menu at '+width,async({page})=>{
    await page.setViewportSize({width,height});await mock(page,true);
    await page.goto('/');
    const intro=page.locator('.hm-home-intro p');
    await expect(intro).toBeVisible();
    const font=el=>parseFloat(getComputedStyle(el).fontSize);
    expect(await intro.evaluate(font)).toBeGreaterThanOrEqual(15);
    expect(await page.locator('.hm-home-welcome .hm-home-primary').evaluate(font)).toBeGreaterThanOrEqual(14);
    const nav=page.locator('.bottom-nav');
    const label=nav.getByRole('link',{name:'Trang chủ'}).locator('span');
    expect(await label.evaluate(font)).toBeGreaterThanOrEqual(12);
    await page.locator('.mobile-account-control .mobile-account-button').click();
    const menu=page.locator('.mobile-account-control .compact-mobile-account-menu');
    await expect(menu).toBeVisible();
    const profile=menu.getByRole('link',{name:'Trang cá nhân'});
    expect(await profile.evaluate(font)).toBeGreaterThanOrEqual(15);
    expect(await menu.locator('.compact-account-summary b').evaluate(font)).toBeGreaterThanOrEqual(16);
    expect(await menu.locator('.compact-account-summary small').evaluate(font)).toBeGreaterThanOrEqual(13);
    const bounds=await menu.boundingBox(), bottom=await nav.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
    expect(bounds.y+bounds.height).toBeLessThanOrEqual(bottom.y+2);
    await menu.getByRole('button',{name:'Đăng xuất'}).scrollIntoViewIfNeeded();
    await expect(menu.getByRole('button',{name:'Đăng xuất'})).toBeInViewport({ratio:1});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}

// Smart navigation uses actual vertical scroll and preserves map chrome.
test('Smart mobile navigation and official compact mark',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page,true);
  await page.goto('/');
  const shell=page.locator('.app-shell');
  const header=page.locator('.navbar'),nav=page.locator('.bottom-nav');
  const reveal=page.getByRole('button',{name:'Hiện menu điều hướng'});
  await expect(page.locator('.reference-home')).toBeVisible();
  // Guarantee scrollable height independent of inventory.
  await page.locator('.reference-home').evaluate(el=>{el.style.minHeight='2600px';});
  await expect(nav).toBeVisible();
  await page.evaluate(()=>window.scrollTo({top:1100,behavior:'instant'}));
  await expect(shell).toHaveClass(/smart-nav-hidden/);
  await expect(nav).toBeHidden();
  await expect(header).toBeHidden();
  await expect(reveal).toBeVisible();
  await page.evaluate(()=>window.scrollTo({top:980,behavior:'instant'}));
  await expect(shell).not.toHaveClass(/smart-nav-hidden/);
  await expect(header).toBeVisible();
  await expect(nav).toBeVisible();
  const compact=header.locator('.brand-logo-compact');
  await expect(compact).toBeVisible();
  await expect(compact).toHaveAttribute('src','/logo-compact.svg');
  await expect.poll(()=>compact.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
  await page.evaluate(()=>window.scrollTo({top:1350,behavior:'instant'}));
  await expect(reveal).toBeVisible();
  await reveal.click();
  await expect(nav).toBeVisible();
  await expect(reveal).toBeHidden();
  await nav.getByRole('link',{name:'Bản đồ'}).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(shell).not.toHaveClass(/smart-mobile-nav/);
  await expect(nav).toBeVisible();
  await expect(header.locator('.brand-logo-main')).toBeVisible();
});


// V12.5: realistic notifications, including a long title/message and unread state.
for(const [width,height] of [[320,568],[390,844],[430,932],[1440,900]]){
  test('Readable scrollable notification panel at '+width,async({page})=>{
    await page.setViewportSize({width,height});
    await mock(page,true);
    await page.route(/\/api\/notifications(?:\?|$)/,route=>route.fulfill({json:{
      unreadCount:2,items:Array.from({length:8},(_,i)=>({
        id:i+1,title:'Đóng góp đã được duyệt '+(i+1),
        message:'Đóng góp địa điểm của bạn đã được kiểm tra, phê duyệt và cộng 20 điểm. Cảm ơn bạn đã giúp cộng đồng Hòa Lạc.',
        createdAt:'2026-11-29T08:00:00Z',readAt:i<2?null:'2026-11-29T09:00:00Z'
      }))
    }}));
    await page.goto('/');
    const bell=page.getByRole('button',{name:'Thông báo',exact:true});
    await expect(bell).toBeVisible();
    const deny=page.getByTestId('xhub-consent-deny');
    if(await deny.isVisible())await deny.click();
    await bell.click();
    await expect(bell).toHaveAttribute('aria-expanded','true');
    const menu=page.getByRole('region',{name:'Danh sách thông báo'});
    await expect(menu.locator('.nav-notification-item')).toHaveCount(8);
    const font=el=>parseFloat(getComputedStyle(el).fontSize);
    expect(await menu.locator('.nav-notification-head b').evaluate(font)).toBeGreaterThanOrEqual(18);
    const first=menu.locator('.nav-notification-item').first();
    expect(await first.locator('b').evaluate(font)).toBeGreaterThanOrEqual(16);
    expect(await first.locator('p').evaluate(font)).toBeGreaterThanOrEqual(15);
    expect(await first.locator('small').evaluate(font)).toBeGreaterThanOrEqual(13);
    const rect=await menu.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(-1);
    expect(rect.x+rect.width).toBeLessThanOrEqual(width+1);
    const nav=page.locator('.bottom-nav');
    if(width<=760)expect(rect.y+rect.height).toBeLessThanOrEqual((await nav.boundingBox()).y+1);
    expect(await menu.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    await menu.evaluate(el=>el.scrollTop=el.scrollHeight);
    await expect(menu.locator('.nav-notification-item').last().locator('small')).toBeInViewport({ratio:1});
    await expect(menu.locator('.nav-notification-head')).toBeInViewport({ratio:1});
    await bell.click();
    await expect(menu).toHaveCount(0);
  });
}

for(const width of [320,390,430]){
  test('V16 routing is the only foreground card and respects the safe viewport at '+width,async({page,context})=>{
    await page.setViewportSize({width,height:844});
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({latitude:21.01,longitude:105.52,accuracy:15});
    await mock(page);
    await page.goto('/map?place=9201');
    const card=page.locator('.hm-place-inspector.hm-inspector-v9');
    await expect(card).toBeVisible();
    await card.getByRole('button',{name:'Chỉ đường',exact:true}).click();
    const panel=page.getByRole('complementary',{name:'Tuyến đường đến địa điểm'});
    await expect(panel).toBeVisible();
    await expect(panel.locator('.hm-route-metrics')).toBeVisible({timeout:15000});
    const overlays=page.locator('.hm-map-preview-card,.hm-mobile-place-fallback,.hm-pin-card,.hm-place-inspector.discovery-v3,.hm-live-status-card');
    await expect(overlays).toHaveCount(0);
    await page.evaluate(()=>{
      window.dispatchEvent(new CustomEvent('hola-map-pin',{detail:{lat:21.02,lng:105.56,title:'Điểm thử nghiệm'}}));
    });
    await expect(overlays).toHaveCount(0);
    await expect(panel).toBeVisible();
    const r=await panel.boundingBox(),nav=await page.locator('.bottom-nav').boundingBox(),chips=await page.locator('.hm-discovery-filters').boundingBox();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x+r.width).toBeLessThanOrEqual(width+1);
    expect(r.y).toBeGreaterThanOrEqual(chips.y+chips.height-1);
    expect(r.y+r.height).toBeLessThanOrEqual(nav.y+1);
    const close=panel.getByRole('button',{name:'Đóng chỉ đường'});
    await expect(close).toBeVisible();
    expect(await close.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
    await close.click();
    await expect(panel).toHaveCount(0);
    await expect(page).not.toHaveURL(/place=9201/);
    await expect(overlays).toHaveCount(0);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('hola-map-pin',{detail:{lat:21.02,lng:105.56,title:'Điểm thử nghiệm'}})));
    await expect(page.locator('.hm-pin-card')).toBeVisible();
  });
}

test('V16.1 mobile map highlights only the current navigation route',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page,true);
  for(const path of ['/map','/map?vertical=food','/map?vertical=housing&category=bat-dong-san']){
    await page.goto(path);
    const nav=page.locator('.bottom-nav');
    const active=nav.locator('.bottom-link.active');
    const mapLink=nav.getByRole('link',{name:'Bản đồ',exact:true});
    const action=nav.getByRole('link',{name:path.includes('housing')?'Đăng tin':'Đóng góp',exact:true});
    await expect(nav).toBeVisible();
    await expect(active).toHaveCount(1);
    await expect(mapLink).toHaveAttribute('aria-current','page');
    await expect(mapLink).toHaveCSS('background-color','rgb(234, 242, 255)');
    await expect(action).not.toHaveClass(/\bactive\b/);
    await expect(action).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(action).toHaveCSS('color','rgb(100, 116, 139)');
    await expect(action).toHaveCSS('box-shadow','none');
    await expect(action).toHaveCSS('margin-top','0px');
    const mapBox=await mapLink.boundingBox(),actionBox=await action.boundingBox();
    expect(Math.abs(mapBox.y-actionBox.y)).toBeLessThanOrEqual(1);
    await action.hover();
    await expect(action).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(mapLink).toHaveAttribute('aria-current','page');
  }
});


// The preview server does not run the production Nginx embed gateway. These
// tests cover an actual iframe, React UI and URL/data parity, not CSP policy.
for (const width of [390, 1440]) {
  test('Approved embed shares discovery UI and housing markers at '+width, async({page})=>{
    test.setTimeout(60000);
    const housing = {...place, id:9290, name:'Nhà trọ kiểm thử nhúng', category:'Bất động sản',
      categorySlug:'bat-dong-san', housing:{listingType:'RENT',monthlyRent:2500000,
      areaM2:25,availabilityStatus:'AVAILABLE',listingStatus:'ACTIVE'}};
    const key = 'he_E2E_PLACEHOLDER';
    const filters = 'vertical=housing&category=bat-dong-san';
    const requests = [];
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.route('**/api/housing?**',r=>{
      requests.push(Object.fromEntries(new URL(r.request().url()).searchParams));
      return r.fulfill({json:{items:[housing],meta:{total:1,hasMore:false}}});
    });
    await page.route('**/api/places/bounds?**',r=>r.fulfill({json:{items:[housing],total:1,hasMore:false}}));
    const markerPrice = async context => {
      try {
        return await context.evaluate(async()=>{
          const map=window.__HOLA_MAP_INSTANCE__;
          const source=map?.getSource('hola-place-points');
          if(!source||!map.getLayer('hm-housing-price-label'))return '';
          const data=await source.getData();
          return data?.features?.find(f=>String(f.properties?.placeId)==='9290')?.properties?.priceLabel||'';
        });
      } catch { return ''; }
    };
    await page.goto('/map?'+filters);
    await expect.poll(()=>markerPrice(page),{timeout:20000}).toBe('2,5 tr/th');
    const nativeRequest = requests[requests.length-1];
    // Mount an actual iframe in a blank host, not an intercepted SPA route.
    const embedUrl = new URL('/embed?key='+key+'&'+filters,page.url()).href;
    await page.goto('about:blank');
    requests.length=0;
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style>');
    await page.evaluate(url=>{
      const iframe=document.createElement('iframe');
      iframe.title='HOLA Maps';iframe.src=url;iframe.allow='geolocation';
      document.body.appendChild(iframe);
    },embedUrl);
    const embed=page.frameLocator('iframe');
    await expect(embed.locator('.map-ui-v8')).toBeVisible();
    await expect(embed.locator('body')).toHaveClass(/public-map-v10/);
    await expect(embed.locator('.navbar,.bottom-nav')).toHaveCount(0);
    await expect(embed.locator('.hm-search-v2')).toHaveCount(1);
    await expect(embed.locator('.hm-search-v2')).toBeVisible();
    const frame=page.frames().find(f=>f.url().includes('/embed?'));
    expect(frame).toBeTruthy();
    const param=name=>new URL(frame.url()).searchParams.get(name);
    const verifyKey=()=>{
      expect(new URL(frame.url()).pathname).toBe('/embed');
      expect(param('key')).toBe(key);
    };
    await expect.poll(()=>markerPrice(frame),{timeout:20000}).toBe('2,5 tr/th');
    expect(requests).toContainEqual(nativeRequest);
    const search=await embed.locator('.hm-search-v2').boundingBox();
    const chips=await embed.locator('.hm-discovery-filters').boundingBox();
    expect(search.x).toBeGreaterThanOrEqual(0);
    expect(search.y).toBeGreaterThanOrEqual(0);
    expect(search.x+search.width).toBeLessThanOrEqual(width+1);
    expect(chips.y).toBeGreaterThanOrEqual(search.y+search.height-2);
    const trigger=embed.getByRole('button',{name:'Mở bộ lọc địa điểm'});
    if(width<=760){
      await expect(embed.locator('#hm-mobile-location-slot .hm-my-location-filter')).toBeVisible();
      await embed.getByRole('button',{name:'Mở lớp bản đồ',exact:true}).click();
      const layers=embed.getByRole('dialog',{name:'Loại bản đồ'});
      await expect(layers).toBeVisible();
      await expect(layers.getByRole('group',{name:'Nền bản đồ'}).getByRole('button')).toHaveCount(3);
      await frame.locator('body').press('Escape');
      await expect(layers).toHaveCount(0);
      await trigger.click();
      const dialog=embed.getByRole('dialog',{name:'Bộ lọc địa điểm'});
      await expect(dialog).toBeVisible();
      const rent=dialog.getByRole('group',{name:'Giao dịch'}).getByRole('button',{name:'Cho thuê',exact:true});
      await rent.click();
      await expect.poll(()=>param('listingType')).toBe('RENT');
      verifyKey();
      await dialog.locator('.hm-mobile-budget').getByRole('button',{name:'1,5–3 triệu',exact:true}).click();
      await expect.poll(()=>param('minRent')).toBe('1500000');
      verifyKey();
      await dialog.getByRole('button',{name:'Đặt lại',exact:true}).click();
      await expect.poll(()=>param('minRent')).toBe(null);
      verifyKey();
      await dialog.getByRole('button',{name:'Xem kết quả'}).click();
      await expect(embed.locator('.hm-place-row').filter({hasText:housing.name})).toContainText('2,5 triệu/tháng');
      await trigger.click();
      await dialog.getByRole('group',{name:'Phạm vi bản đồ'}).getByRole('button',{name:'Bản đồ chung',exact:true}).click();
      await expect.poll(()=>param('vertical')).toBe(null);
      verifyKey();
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button',{name:'Xem kết quả'}).click();
      await expect(embed.getByRole('link',{name:'Bản đồ chung — tất cả địa điểm'})).toHaveAttribute('aria-current','page');
      const housingLink=embed.getByRole('link',{name:'Bản đồ bất động sản'});
      await expect(housingLink).toHaveAttribute('href',/\/embed\?key=he_E2E_PLACEHOLDER&vertical=housing&category=bat-dong-san/);
      await housingLink.click();
      await expect.poll(()=>param('vertical')).toBe('housing');
      verifyKey();
      await embed.getByRole('link',{name:'Bản đồ chung — tất cả địa điểm'}).click();
      await expect.poll(()=>param('vertical')).toBe(null);
      verifyKey();
      await housingLink.click();
      await expect.poll(()=>param('vertical')).toBe('housing');
    }else{
      await expect(embed.locator('.hm-place-row').filter({hasText:housing.name})).toContainText('2,5 triệu/tháng');
      await trigger.click();
      const panel=embed.locator('#hm-discovery-filter-panel');
      await expect(panel).toBeVisible();
      await panel.locator('.hm-filter-select-field').filter({hasText:'Giao dịch'}).locator('summary').click();
      await panel.getByRole('listbox',{name:'Giao dịch'}).getByRole('option',{name:'Cho thuê',exact:true}).click();
      await expect.poll(()=>param('listingType')).toBe('RENT');
      verifyKey();
      await panel.getByRole('button',{name:'Đặt lại',exact:true}).click();
      await expect.poll(()=>param('listingType')).toBe(null);
      verifyKey();
      await trigger.click();
      const modes=panel.getByRole('group',{name:'Phạm vi bản đồ'});
      await modes.getByRole('button',{name:'Bản đồ chung',exact:true}).click();
      await expect.poll(()=>param('vertical')).toBe(null);
      verifyKey();
      await modes.getByRole('button',{name:'Bất động sản',exact:true}).click();
      await expect.poll(()=>param('vertical')).toBe('housing');
    }
    verifyKey();
    await frame.goto(frame.url());
    await expect(embed.locator('.map-ui-v8')).toBeVisible();
    verifyKey();
    await expect(embed.locator('.navbar,.bottom-nav')).toHaveCount(0);
  });
}
