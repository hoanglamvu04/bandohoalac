import {test,expect} from '@playwright/test';

const places=Array.from({length:5},(_,i)=>({
  id:i+1,slug:'fixture-cafe-'+(i+1),name:i===0?'Cafe kiểm thử có một tên rất dài để hiển thị hai dòng':'Cafe kiểm thử '+(i+1),
  category:'Cafe',address:'Một địa chỉ kiểm thử rất dài tại Hòa Lạc, Hà Nội',rating:i===0?4.5:0,ratingCount:i===0?12:0,favoriteCount:i===0?18:0,
  ...(i===0?{image:'/home-v14-fixture.svg',images:['/home-v14-fixture.svg','/home-v14-fixture.svg'],thumbnails:['/home-v14-fixture.svg'],cardImages:['/home-v14-fixture.svg']}:i===2?{image:'/home-v14-missing.svg'}:{})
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
    const ratedCard=rail.locator('[data-place-id="1"]');
    await expect(ratedCard.locator('.hm-home-rating-overlay')).toHaveText('4.5(12)');
    await expect(ratedCard.locator('.hm-home-photo-count')).toHaveText('1 ảnh');
    await expect(ratedCard.locator('.hm-home-saves')).toHaveText('Đã lưu 18');
    await expect(noPhoto.locator('.hm-home-rating,.hm-home-photo-count,.hm-home-saves,.hm-home-place-meta')).toHaveCount(0);
    await expect(badPhoto.locator('.hm-home-photo-count')).toHaveCount(0);
    await expect(home.getByText('Chưa đánh giá',{exact:true})).toHaveCount(0);
    const photo=await ratedCard.locator('.hm-home-cover').boundingBox();
    // V14.6: 5:4 cover is 20% taller than 3:2 at the same width.
    expect(photo.width/photo.height).toBeGreaterThan(1.22);
    expect(photo.width/photo.height).toBeLessThan(1.28);
    const imageBox=await ratedCard.locator('.hm-home-cover img').boundingBox();
    expect(Math.abs(imageBox.height-photo.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(imageBox.width-photo.width)).toBeLessThanOrEqual(1);
    const ratingBox=await ratedCard.locator('.hm-home-rating-overlay').boundingBox();
    const heartBox=await ratedCard.getByRole('button',{name:'Lưu địa điểm'}).boundingBox();
    expect(ratingBox.x+ratingBox.width).toBeLessThanOrEqual(heartBox.x+1);
    await expect(cards.first().locator('.hm-home-place-name')).toHaveAttribute('href','/dia-diem/fixture-cafe-1');
    await expect(home.locator('.hm-home-rail-section').first().getByRole('link',{name:'Xem tất cả'})).toHaveAttribute('href','/map?category=cafe');
    expect(await cards.first().locator('.hm-home-place-name').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15);
    // Keep the address on one line across photo and text-only cards.
    for(const address of await home.locator('.hm-home-address span').all()){
      const metrics=await address.evaluate(el=>{
        const style=getComputedStyle(el);
        return {height:el.getBoundingClientRect().height,lineHeight:parseFloat(style.lineHeight),whiteSpace:style.whiteSpace,overflow:style.overflow,textOverflow:style.textOverflow};
      });
      expect(metrics.height).toBeLessThanOrEqual(metrics.lineHeight+1);
      expect(metrics.whiteSpace).toBe('nowrap');
      expect(metrics.overflow).toBe('hidden');
      expect(metrics.textOverflow).toBe('ellipsis');
    }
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


test('Home omits missing addresses and truncates long addresses without changing the full value',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  const longAddress='  Khu Công nghệ cao Hòa Lạc, xã Hòa Lạc, thành phố Hà Nội, Việt Nam  ';
  const items=[
    {...places[0],address:longAddress},
    {...places[1],address:null},
    {...places[2],address:'   '},
    {...places[3],address:undefined},
    {...places[4],address:'Phú Kim'}
  ];
  await page.route('**/api/places/home-sections**',route=>route.fulfill({json:{sections:[{category:{slug:'cafe',name:'Cafe',totalCount:5},items}]}}));
  await page.goto('/');
  const rail=page.getByRole('region',{name:'Danh sách Cafe'});
  await expect(rail.locator('.hm-home-place')).toHaveCount(5);
  const address=rail.locator('[data-place-id="1"] .hm-home-address');
  await expect(address).toHaveAttribute('title',longAddress.trim());
  await expect(address.locator('span')).toHaveText(longAddress.trim());
  expect(await address.locator('span').evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
  for(const id of [2,3,4]){
    const card=rail.locator('[data-place-id="'+id+'"]');
    await expect(card.locator('.hm-home-address')).toHaveCount(0);
    await expect(card.locator('.hm-home-place-name')).toHaveCount(1);
    await expect(card.locator('.hm-home-place-meta')).toHaveCount(0);
  }
  const shortAddress=rail.locator('[data-place-id="5"] .hm-home-address span');
  await expect(shortAddress).toHaveText('Phú Kim');
  expect(await shortAddress.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('Home uses real rating and save data on no-photo cards without inventing image counts',async({page})=>{
  await page.setViewportSize({width:320,height:844});
  await mock(page);
  const items=[
    {...textOnlyPlaces[0],rating:4.2,ratingCount:9,favoriteCount:7},
    {...textOnlyPlaces[1],rating:4.8,ratingCount:0,favoriteCount:0}
  ];
  await page.route('**/api/places/home-sections**',route=>route.fulfill({json:{sections:[{category:{slug:'trai-nghiem',name:'Trải nghiệm',totalCount:2},items}]}}));
  await page.goto('/');
  const rail=page.getByRole('region',{name:'Danh sách Trải nghiệm'});
  const known=rail.locator('[data-place-id="21"]');
  await expect(known.locator('.hm-home-place-meta .hm-home-rating')).toHaveText('4.2(9)');
  await expect(known.locator('.hm-home-saves')).toHaveText('Đã lưu 7');
  await expect(rail.locator('.hm-home-rating-overlay,.hm-home-photo-count')).toHaveCount(0);
  await expect(rail.locator('[data-place-id="22"] .hm-home-place-meta')).toHaveCount(0);
  expect(await known.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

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
