import {test,expect} from '@playwright/test';

const photo='/home-v14-fixture.svg';
const broken='/home-v14-missing.svg';
const places=Array.from({length:5},(_,i)=>({
  id:i+1,slug:'fixture-cafe-'+(i+1),name:i===0?'Cafe kiểm thử có một tên rất dài để hiển thị hai dòng':'Cafe kiểm thử '+(i+1),
  category:'Cafe',address:'Một địa chỉ kiểm thử rất dài tại Hòa Lạc, Hà Nội',rating:i===0?4.5:0,ratingCount:i===0?12:0,favoriteCount:i===0?3:0,
  ...(i===0?{image:photo}:i===2?{image:broken}:i===3?{image:photo}:{})
}));
function fixture(id,slug,name,image){
  return {id,slug,name,address:'Một địa chỉ kiểm thử rất dài ở Hòa Lạc, Hà Nội',ratingCount:0,favoriteCount:0,...(image?{image}:{})};
}
const textOnlyPlaces=[
  {...fixture(21,'fixture-experience-1','Vườn hoa'),address:'Sơn Tây, Hà Nội'},
  fixture(22,'fixture-experience-2','Vườn hoa làng cổ Đường Lâm')
];
const stays=Array.from({length:7},(_,i)=>fixture(31+i,'fixture-stay-'+(i+1),'Homestay kiểm thử '+(i+1),i===1||i===3?photo:undefined));
const villas=[fixture(41,'fixture-villa-1','Villa ảnh lỗi',broken),fixture(42,'fixture-villa-2','Villa có ảnh',photo),fixture(43,'fixture-villa-3','Villa không có ảnh')];
const sections=[
  {category:{slug:'cafe',name:'Cafe',totalCount:5},items:places},
  {category:{slug:'trai-nghiem',name:'Trải nghiệm',totalCount:2},items:textOnlyPlaces},
  {category:{slug:'an-uong',name:'Ăn uống',totalCount:2},items:[fixture(51,'fixture-food-1','Quán ăn kiểm thử',photo),fixture(52,'fixture-food-2','Quán ăn chưa có ảnh')]},
  {category:{slug:'homestay',name:'Homestay',totalCount:7},items:stays},
  {category:{slug:'villa',name:'Villa',totalCount:3},items:villas},
  {category:{slug:'check-in',name:'Check-in',totalCount:2},items:[fixture(61,'fixture-check-1','Điểm check-in',photo),fixture(62,'fixture-check-2','Điểm check-in chưa có ảnh')]}
];
async function mock(page,authenticated=false){
  const saved=new Set();
  await page.route('**/home-v14-fixture.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="240"><rect width="300" height="240" fill="blue"/></svg>'}));
  await page.route('**/home-v14-missing.svg',route=>route.fulfill({status:404}));
  await page.route('**/api/**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(path==='/api/auth/refresh')return authenticated?route.fulfill({json:{token:'test-session',user:{id:77,name:'QA',role:'USER'}}}):route.fulfill({status:401,json:{}});
    if(path==='/api/places/home-sections')return route.fulfill({json:{sections}});
    if(path==='/api/places/favorites/me')return route.fulfill({json:{items:[...saved].map(id=>({id}))}});
    const match=path.match(/\/api\/places\/(\d+)\/favorite$/);
    if(match && authenticated){
      const favorite=request.method()==='POST';
      if(favorite)saved.add(match[1]);else saved.delete(match[1]);
      return route.fulfill({json:{favorite}});
    }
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
async function naturalSpacing(card){
  const name=await card.locator('.hm-home-place-name').boundingBox();
  const address=await card.locator('.hm-home-address').boundingBox();
  const button=await card.locator('.hm-home-favorite').boundingBox();
  expect(address.y-name.y-name.height).toBeGreaterThanOrEqual(-1);
  expect(address.y-name.y-name.height).toBeLessThanOrEqual(7);
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.height).toBeGreaterThanOrEqual(44);
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
}
for(const width of [320,390,430,1440]){
  test('V14.2 home galleries and local guides at '+width,async({page})=>{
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
    for(const title of ['Cafe','Ăn uống','Check-in']){
      const gallery=home.getByRole('region',{name:'Danh sách '+title,exact:true});
      await expect(gallery).toHaveClass('hm-home-rail');
      await fits(gallery,width);
    }
    const rail=home.getByRole('region',{name:'Danh sách Cafe',exact:true});
    const cards=rail.locator('.hm-home-place');
    await expect(cards).toHaveCount(5);
    const [first,second]=await Promise.all([cards.nth(0).boundingBox(),cards.nth(1).boundingBox()]);
    const railBox=await rail.boundingBox();
    expect(first.x).toBeGreaterThanOrEqual(railBox.x-1);
    expect(second.x+second.width).toBeLessThanOrEqual(railBox.x+railBox.width+1);
    expect(Math.abs(first.width-second.width)).toBeLessThanOrEqual(1);
    expect(await rail.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    if(width<=760)expect(first.width).toBeGreaterThan(railBox.width*.44);
    const cover=cards.first().locator('.hm-home-cover');
    await expect(cover.locator('img')).toBeVisible();
    const photoBox=await cover.boundingBox();
    expect(Math.abs(photoBox.width/photoBox.height-1.25)).toBeLessThan(.05);
    expect(await cards.first().evaluate(el=>getComputedStyle(el).borderTopWidth)).toBe('0px');
    await expect(cards.first().locator('.hm-home-rating')).toContainText('4.5');
    await expect(cards.first().locator('.hm-home-saves')).toHaveText('3');
    await expect(cards.nth(1).getByText('Chưa có ảnh',{exact:true})).toBeVisible();
    await expect(cards.nth(1).locator('.hm-home-cover')).toHaveCount(0);
    await expect(cards.nth(1).locator('.hm-home-saves')).toHaveCount(0);
    await cards.nth(2).scrollIntoViewIfNeeded();
    await expect(cards.nth(2).getByText('Chưa có ảnh',{exact:true})).toBeVisible();
    await expect(cards.nth(2).locator('img')).toHaveCount(0);
    await expect(cards.first().locator('.hm-home-place-name')).toHaveAttribute('href','/dia-diem/fixture-cafe-1');
    await expect(home.locator('.hm-home-rail-section').first().getByRole('link',{name:'Xem tất cả'})).toHaveAttribute('href','/map?category=cafe');
    expect(await cards.first().locator('.hm-home-place-name').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15);
    await naturalSpacing(cards.nth(1));
    await expect(home.locator('.hm-home-category-badge')).toHaveCount(0);

    // All-missing categories must be truly compact, including the old
    // failing 320px fixture (not a relaxed height threshold).
    const textRail=home.getByRole('region',{name:'Danh sách Trải nghiệm'});
    await expect(textRail).toHaveClass('hm-home-local-guide');
    const textCards=textRail.locator('.hm-home-place--list');
    await expect(textCards).toHaveCount(2);
    await expect(textRail.locator('img,.hm-home-cover')).toHaveCount(0);
    for(const card of await textCards.all()){
      await fits(card,width);
      await naturalSpacing(card);
      expect((await card.boundingBox()).height).toBeLessThanOrEqual(180);
    }
    const shortName=textCards.first().locator('.hm-home-place-name');
    const lines=await shortName.evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight));
    expect(lines).toBeLessThanOrEqual(1.1);

    const guide=home.getByRole('region',{name:'Danh sách Homestay'});
    const lead=guide.locator('.hm-home-place--feature');
    await expect(lead).toHaveAttribute('data-place-id','32');
    await expect(guide.locator('.hm-home-place--list')).toHaveCount(4);
    await expect(lead.locator('img')).toBeVisible();
    const leadPhoto=await lead.locator('.hm-home-cover').boundingBox();
    expect(Math.abs(leadPhoto.width/leadPhoto.height-16/9)).toBeLessThan(.05);
    const listFirst=guide.locator('.hm-home-place--list').first();
    await expect(listFirst).toHaveAttribute('data-place-id','31');
    await fits(lead,width);
    await fits(listFirst,width);
    const leadBox=await lead.boundingBox(),listBox=await listFirst.boundingBox();
    if(width<=760)expect(listBox.y).toBeGreaterThanOrEqual(leadBox.y+leadBox.height-1);
    else expect(listBox.x).toBeGreaterThanOrEqual(leadBox.x+leadBox.width-1);
    const more=home.getByRole('button',{name:'Xem thêm 2 địa điểm',exact:true});
    await more.evaluate(el=>el.click());
    await expect(guide.locator('.hm-home-place--list')).toHaveCount(6);
    await expect(home.getByRole('button',{name:'Thu gọn',exact:true})).toHaveAttribute('aria-expanded','true');
    await home.getByRole('button',{name:'Thu gọn',exact:true}).evaluate(el=>el.click());
    await expect(guide.locator('.hm-home-place--list')).toHaveCount(4);
    const villa=home.getByRole('region',{name:'Danh sách Villa'});
    await villa.scrollIntoViewIfNeeded();
    await expect(villa.locator('.hm-home-place--feature')).toHaveAttribute('data-place-id','42');
    await expect(villa.locator('[data-place-id="41"] .hm-home-cover')).toHaveCount(0);
    await expect(villa.locator('.hm-home-place')).toHaveCount(3);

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

test('Home guide preserves a saved place after collapsing and reopening its list',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page,true);
  await page.goto('/');
  const home=page.locator('main.hm-home-v14');
  const guide=home.getByRole('region',{name:'Danh sách Homestay'});
  await expect(guide.locator('.hm-home-place--feature')).toBeVisible();
  const more=home.getByRole('button',{name:'Xem thêm 2 địa điểm',exact:true});
  await more.evaluate(el=>el.click());
  const card=guide.locator('[data-place-id="37"]');
  await card.getByRole('button',{name:'Lưu địa điểm',exact:true}).evaluate(el=>el.click());
  await expect(card.getByRole('button',{name:'Bỏ lưu địa điểm'})).toHaveAttribute('aria-pressed','true');
  await home.getByRole('button',{name:'Thu gọn',exact:true}).evaluate(el=>el.click());
  await expect(card).toHaveCount(0);
  await more.evaluate(el=>el.click());
  await expect(card.getByRole('button',{name:'Bỏ lưu địa điểm'})).toHaveAttribute('aria-pressed','true');
  await card.getByRole('button',{name:'Bỏ lưu địa điểm'}).evaluate(el=>el.click());
  await expect(card.getByRole('button',{name:'Lưu địa điểm',exact:true})).toHaveAttribute('aria-pressed','false');
});
