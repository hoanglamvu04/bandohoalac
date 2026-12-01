import {test,expect} from '@playwright/test';

const places=Array.from({length:5},(_,i)=>({
  id:i+1,slug:'fixture-cafe-'+(i+1),name:i===0?'Cafe kiểm thử có một tên rất dài để hiển thị hai dòng':'Cafe kiểm thử '+(i+1),
  category:'Cafe',address:'Một địa chỉ kiểm thử rất dài tại Hòa Lạc, Hà Nội',rating:i===0?4.5:0,ratingCount:i===0?12:0,favoriteCount:0,
  lat:i===1?21.001:21.02+i*.01,lng:105.5,...(i===1?{lastVerifiedAt:'2026-11-25T09:00:00Z'}:{}),
  ...(i===0?{image:'/home-v14-fixture.svg'}:i===2?{image:'/home-v14-missing.svg'}:{})
}));
const textOnlyPlaces=[
  {id:21,slug:'fixture-experience-1',name:'Vườn hoa',category:'Trải nghiệm',address:'Sơn Tây, Hà Nội',ratingCount:0,favoriteCount:0},
  {id:22,slug:'fixture-experience-2',name:'Vườn hoa làng cổ Đường Lâm',category:'Trải nghiệm',address:'Một địa chỉ kiểm thử rất dài ở Đường Lâm, Hà Nội',ratingCount:0,favoriteCount:0}
];
async function mock(page){
  await page.route('**/home-v14-fixture.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="blue"/></svg>'}));
  await page.route('**/home-v14-missing.svg',route=>route.fulfill({status:404}));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/refresh')return route.fulfill({status:401,json:{}});
    if(path==='/api/places/home-sections')return route.fulfill({json:{sections:[{category:{slug:'cafe',name:'Cafe',totalCount:5},items:places},{category:{slug:'trai-nghiem',name:'Trải nghiệm',totalCount:2},items:textOnlyPlaces}]}});
    if(path==='/api/leaderboard')return route.fulfill({json:{items:[]}});
    return route.fulfill({json:{items:[],ok:true}});
  });
}
async function fits(locator,width){
  await expect(locator).toBeVisible();
  const box=await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);
}
for(const width of [320,390,430,1440]){
  test('V14 home compact discovery and leaderboard at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.goto('/');
    const home=page.locator('main.hm-home-v14');
    await fits(home,width);
    const quick=home.getByRole('navigation',{name:'Danh mục khám phá'});
    await expect(quick.getByRole('link')).toHaveCount(8);
    await expect(quick.getByRole('link',{name:'Cafe',exact:true})).toHaveAttribute('href','/map?category=cafe');
    await expect(home.getByRole('link',{name:'Tìm phòng trọ'})).toHaveAttribute('href','/map?vertical=housing&category=bat-dong-san');
    await expect(home.getByRole('link',{name:'Tìm quán ăn'})).toHaveAttribute('href','/map?vertical=food');
    const rail=home.getByRole('region',{name:'Danh sách Cafe'});
    await fits(rail,width);
    const cards=rail.locator('.hm-home-place');
    await expect(cards).toHaveCount(5);
    const [first,second]=await Promise.all([cards.nth(0).boundingBox(),cards.nth(1).boundingBox()]);
    const railBox=await rail.boundingBox();
    expect(first.x).toBeGreaterThanOrEqual(railBox.x-1);
    expect(second.x+second.width).toBeLessThanOrEqual(railBox.x+railBox.width+1);
    expect(Math.abs(first.width-second.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(first.height-second.height)).toBeLessThanOrEqual(1);
    expect(await rail.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    if(width<=760)expect(first.width).toBeGreaterThan(railBox.width*.44);
    await expect(cards.first().locator('img')).toBeVisible();
    const noPhoto=rail.locator('[data-place-id="2"]');
    const badPhoto=rail.locator('[data-place-id="3"]');
    await expect(noPhoto.getByText('Chưa có ảnh',{exact:true})).toBeVisible();
    await badPhoto.scrollIntoViewIfNeeded();
    await expect(badPhoto.getByText('Chưa có ảnh',{exact:true})).toBeVisible();
    await expect(noPhoto.getByText('Chưa đánh giá',{exact:true})).toBeVisible();
    await expect(cards.first().locator('.hm-home-place-name')).toHaveAttribute('href','/dia-diem/fixture-cafe-1');
    await expect(home.locator('.hm-home-rail-section').first().getByRole('link',{name:'Xem tất cả'})).toHaveAttribute('href','/map?category=cafe');
    expect(await cards.first().locator('.hm-home-place-name').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15);
    // Regress the owner screenshot: a one-line title must not reserve a
    // second empty line before the address. Missing-only rails are compact.
    const textRail=home.getByRole('region',{name:'Danh sách Trải nghiệm'});
    const textCards=textRail.locator('.hm-home-place');
    await expect(textCards).toHaveCount(2);
    await expect(home.locator('.hm-home-category-badge')).toHaveCount(0);
    const textBoxes=await Promise.all((await textCards.all()).map(card=>card.boundingBox()));
    expect(Math.abs(textBoxes[0].height-textBoxes[1].height)).toBeLessThanOrEqual(1);
    for(const card of await textCards.all()){
      const cover=await card.locator('.hm-home-cover').boundingBox();
      const name=await card.locator('.hm-home-place-name').boundingBox();
      const address=await card.locator('.hm-home-address').boundingBox();
      const button=await card.getByRole('button',{name:'Lưu địa điểm'}).boundingBox();
      expect(cover.height).toBeLessThanOrEqual(55);
      expect(address.y-name.y-name.height).toBeGreaterThanOrEqual(0);
      expect(address.y-name.y-name.height).toBeLessThanOrEqual(7);
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      expect((await card.boundingBox()).height).toBeLessThanOrEqual(180);
    }
    const shortName=textRail.locator('[data-place-id="21"] .hm-home-place-name');
    const lines=await shortName.evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight));
    expect(lines).toBeLessThanOrEqual(1.1);
    const deny=page.getByTestId('xhub-consent-deny');
    if(await deny.isVisible())await deny.click();
    const search=home.getByRole('search',{name:'Tìm trên HOLA Maps'});
    await search.getByRole('searchbox').fill('Cafe Hòa Lạc');
    await search.getByRole('searchbox').press('Enter');
    await expect(page).toHaveURL(/\/map\?q=Cafe/);
    await page.goto('/leaderboard');
    const board=page.locator('.hm-leaderboard-v14');
    await expect(board.getByRole('heading',{name:'Xếp hạng cộng đồng'})).toBeVisible();
    const nav=board.getByRole('navigation',{name:'Hệ sinh thái HOLA Maps'});
    await expect(nav.getByRole('link')).toHaveCount(5);
    const boxes=await Promise.all((await nav.getByRole('link').all()).map(link=>link.boundingBox()));
    for(const box of boxes){
      expect(Math.abs(box.y-boxes[0].y)).toBeLessThanOrEqual(1);
      expect(box.x+box.width).toBeLessThanOrEqual(width+1);
    }
    await expect(board.getByRole('button',{name:'Tháng này'})).toHaveAttribute('aria-pressed','true');
    await board.locator('.hm-leaderboard-values summary').evaluate(el=>el.click());
    await expect(board.getByText('Chia sẻ địa điểm',{exact:true})).toBeVisible();
  });
}


test('Home quick filters use real suggestion data, update counts and reset',async({page})=>{
  await page.setViewportSize({width:320,height:844});
  await mock(page);
  await page.goto('/');
  const home=page.locator('.hm-home-v14');
  const filters=home.getByRole('region',{name:'Bộ lọc nhanh địa điểm'});
  await expect(filters).toBeVisible();
  const cafe=home.getByRole('region',{name:'Danh sách Cafe'});
  await expect(cafe.locator('.hm-home-place')).toHaveCount(5);
  await filters.getByRole('button',{name:'Có ảnh',exact:true}).evaluate(el=>el.click());
  await expect(filters.getByRole('button',{name:'Có ảnh',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(cafe.locator('.hm-home-place')).toHaveCount(1);
  await expect(cafe.locator('[data-place-id="1"] img')).toBeVisible();
  await expect(home.getByRole('region',{name:'Danh sách Trải nghiệm'})).toHaveCount(0);
  await expect(filters.getByText('1 kết quả trong các gợi ý')).toBeVisible();
  await filters.getByLabel('Khu vực',{exact:true}).selectOption('Phú Cát');
  await expect(home.getByText('Không có gợi ý phù hợp',{exact:true})).toBeVisible();
  await filters.getByRole('button',{name:'Đặt lại',exact:true}).evaluate(el=>el.click());
  await expect(cafe.locator('.hm-home-place')).toHaveCount(5);
  await filters.getByLabel('Khu vực',{exact:true}).selectOption('Hòa Lạc');
  await expect(home.getByRole('region',{name:'Danh sách Trải nghiệm'})).toHaveCount(0);
  await expect(cafe.locator('.hm-home-place')).toHaveCount(5);
  await expect(home.locator('.hm-home-rail-section').first().getByRole('link',{name:'Xem tất cả'})).toHaveAttribute('href','/map?category=cafe&region=hoa-lac');
  await filters.getByLabel('Sắp xếp',{exact:true}).selectOption('rating');
  await expect(cafe.locator('.hm-home-place').first()).toHaveAttribute('data-place-id','1');
  await filters.getByRole('button',{name:'Yêu thích',exact:true}).evaluate(el=>el.click());
  await expect(home.getByText('Đăng nhập để xem địa điểm đã lưu.')).toBeVisible();
  await expect(home.getByRole('link',{name:'Đăng nhập',exact:true}).last()).toHaveAttribute('href','/login');
  expect(await filters.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});


test('Verified home filter and nearby sort request location only by user choice',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  await page.addInitScript(()=>{
    window.__homeLocationRequests=0;
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
      getCurrentPosition(success){window.__homeLocationRequests++;success({coords:{latitude:21,longitude:105.5}});}
    }});
  });
  const requests=[];
  page.on('request',request=>{if(request.url().includes('/api/'))requests.push({url:request.url(),body:request.postData()||''});});
  await page.goto('/');
  const home=page.locator('.hm-home-v14');
  const filters=home.getByRole('region',{name:'Bộ lọc nhanh địa điểm'});
  const cafe=home.getByRole('region',{name:'Danh sách Cafe'});
  await expect(cafe.locator('.hm-home-place')).toHaveCount(5);
  expect(await page.evaluate(()=>window.__homeLocationRequests)).toBe(0);
  await filters.getByRole('button',{name:'Đã xác minh',exact:true}).evaluate(el=>el.click());
  await expect(cafe.locator('.hm-home-place')).toHaveCount(1);
  await expect(cafe.locator('.hm-home-place')).toHaveAttribute('data-place-id','2');
  await filters.getByRole('button',{name:'Đặt lại',exact:true}).evaluate(el=>el.click());
  await filters.getByLabel('Sắp xếp',{exact:true}).selectOption('near');
  await expect(cafe.locator('.hm-home-place').first()).toHaveAttribute('data-place-id','2');
  await expect(filters.getByText('Đã sắp xếp theo khoảng cách trong các gợi ý.')).toBeVisible();
  expect(await page.evaluate(()=>window.__homeLocationRequests)).toBe(1);
  expect(requests.some(r=>/105\.5|(?:lat|lng|latitude|longitude)=/.test(r.url)||/105\.5/.test(r.body))).toBe(false);
  await filters.getByRole('button',{name:'Đặt lại',exact:true}).evaluate(el=>el.click());
  await expect(filters.getByLabel('Sắp xếp',{exact:true})).toHaveValue('recommended');
  await expect(cafe.locator('.hm-home-place').first()).toHaveAttribute('data-place-id','1');
});
test('Nearby permission denied keeps discovery usable',async({page})=>{
  await mock(page);
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
      getCurrentPosition(success,fail){fail({code:1});}
    }});
  });
  await page.goto('/');
  const filters=page.getByRole('region',{name:'Bộ lọc nhanh địa điểm'});
  await filters.getByLabel('Sắp xếp',{exact:true}).selectOption('near');
  await expect(filters.getByText('Không lấy được vị trí. Đã chuyển về Đề xuất.')).toBeVisible();
  await expect(filters.getByLabel('Sắp xếp',{exact:true})).toHaveValue('recommended');
  await expect(page.getByRole('region',{name:'Danh sách Cafe'}).locator('.hm-home-place')).toHaveCount(5);
});
