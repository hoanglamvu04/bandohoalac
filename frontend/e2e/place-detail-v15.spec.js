import {test,expect} from '@playwright/test';

test.use({serviceWorkers:'block'});
import { renderPlaceSeoPage } from '../../backend/src/services/seoHtml.service.js';
import { loadBuiltPlaceAppEntry } from '../../backend/src/services/placeAppEntry.service.js';

const place={
  id:42,slug:'detail-v15',name:'Địa điểm kiểm thử HOLA có tên rất dài tại Thạch Thất',
  address:'Đường UBND xã Hữu Bằng - Thạch Thất - Hà Nội',
  category:'Ăn uống',categorySlug:'an-uong',source:'ADMIN',lat:21.03,lng:105.62,
  phone:'0900000000',website:'https://example.invalid/'+('verylongpath'.repeat(12)),
  description:'Thông tin kiểm thử bố cục.',rating:4.7,reviews:9,images:['/detail-v15-a.svg','/detail-v15-b.svg']
};
async function mock(page,{guest=false,empty=false}={}){
  await page.route('**/detail-v15-*.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#9ab"/></svg>'}));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/refresh')return guest?route.fulfill({status:401,json:{}}):route.fulfill({json:{token:'test-session',user:{id:7,role:'USER',name:'Tester'}}});
    if(path==='/api/places/slug/detail-v15'||path==='/api/places/42')return route.fulfill({json:empty?{...place,images:[],rating:0,reviews:0}:place});
    if(path==='/api/places/42/trust')return route.fulfill({json:{freshness:{status:'UNVERIFIED',isStale:true},community:{confirmations90d:0}}});
    if(path==='/api/places/42/me')return route.fulfill({json:{favorite:false}});
    if(path==='/api/places/42/favorite')return route.fulfill({json:{favorite:route.request().method()==='POST'}});
    if(path==='/api/places/nearby')return route.fulfill({json:{items:[{id:43,name:'Địa điểm gần đây '+('tên rất dài '.repeat(4)),category:'Cafe',distance:450,images:[]}]}});
    if(path.startsWith('/api/halo/v1/places/'))return route.fulfill({json:{item:null}});
    return route.fulfill({json:{items:[],ok:true}});
  });
}
async function assertNoOverflow(page,detail,width){
  const bounds=await detail.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(-1);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
  expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
}
for(const width of [320,390,430,1440]){
  test('Place detail V15 fits viewport and keeps controls available at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.goto('/dia-diem/detail-v15');
    const detail=page.locator('.place-v2-refresh');
    await expect(detail.getByRole('heading',{level:1,name:place.name})).toBeVisible();
    const gallery=detail.getByRole('region',{name:'Thư viện ảnh địa điểm'});
    const actions=detail.getByRole('navigation',{name:'Thao tác địa điểm'});
    await expect(gallery.getByTestId('place-primary-image')).toBeVisible();
    await expect(actions.getByRole('link',{name:'Chỉ đường'})).toBeVisible();
    await expect(actions.getByRole('link',{name:'Gọi',exact:true})).toHaveAttribute('href','tel:0900000000');
    await expect(actions.getByRole('link',{name:'Website'})).toHaveAttribute('href',place.website);
    const [gb,ab]=await Promise.all([gallery.boundingBox(),actions.boundingBox()]);
    expect(gb.y+gb.height).toBeLessThanOrEqual(ab.y+1);
    if(width<=760)expect(ab.height).toBeLessThanOrEqual(90);
    await gallery.getByRole('button',{name:'Ảnh tiếp theo'}).evaluate(el=>el.click());
    await expect(gallery.getByTestId('place-primary-image')).toHaveAttribute('src','/detail-v15-b.svg');
    await actions.getByRole('button',{name:'Lưu',exact:true}).evaluate(el=>el.click());
    await expect(actions.getByRole('button',{name:'Đã lưu'})).toHaveAttribute('aria-pressed','true');
    await expect(detail.getByText('Chưa xác minh',{exact:true})).toBeVisible();
    // Explicit semantic backgrounds, not nth-child alternation. Both public
    // detail routes use the same readable palette.
    const colors=await Promise.all(['.place-v2-about','.place-v2-local','.place-trust-card','.place-reviews-block','.place-contribution-block'].map(sel=>detail.locator(sel).evaluate(el=>getComputedStyle(el).backgroundColor)));
    expect(new Set(colors).size).toBe(5);
    expect(colors.every(color=>color!=='rgb(255, 255, 255)'&&color!=='rgba(0, 0, 0, 0)')).toBe(true);
    await detail.getByRole('button',{name:'Báo sai địa chỉ',exact:true}).evaluate(el=>el.click());
    await expect(detail.locator('.place-trust-report-form')).toBeVisible();
    await detail.getByRole('button',{name:'Đóng biểu mẫu'}).evaluate(el=>el.click());
    const editor=detail.locator('.place-contribution-block');
    await expect(editor.getByRole('button',{name:'Sửa thông tin',exact:true})).toBeVisible();
    await expect(editor.getByRole('button',{name:'Sửa thông tin',exact:true})).toHaveAttribute('aria-pressed','false');
    await expect(editor.locator('.place-contribution-editor')).toHaveCount(0);
    await editor.getByRole('button',{name:'Sửa thông tin',exact:true}).evaluate(el=>el.click());
    await expect(editor.getByRole('button',{name:'Sửa thông tin',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(editor.getByLabel('Website',{exact:true})).toHaveValue(place.website);
    await expect(editor.getByRole('button',{name:'Xem lại trước khi gửi'})).toBeVisible();
    await expect(detail.getByRole('button',{name:'Gửi đánh giá'})).toBeVisible();
    await expect(detail.getByRole('button',{name:'Hỏi đáp địa điểm'})).toBeVisible();
    await expect(detail.getByRole('button',{name:'Đóng góp sự kiện tại địa điểm này'})).toBeVisible();
    await assertNoOverflow(page,detail,width);
    const tabs=editor.locator('.place-contribution-actions');
    expect(await tabs.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await editor.getByRole('button',{name:'Giờ mở cửa',exact:true}).evaluate(el=>el.click());
    await expect(editor.getByLabel('Giờ mở cửa mới')).toBeVisible();
    await assertNoOverflow(page,detail,width);
  });
}
test('Place detail missing photos and guest controls remain compact on ID route',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page,{guest:true,empty:true});
  await page.goto('/place/42');
  const detail=page.locator('.place-v2-refresh');
  await expect(detail.getByTestId('place-gallery-fallback')).toBeVisible();
  await expect(detail.locator('.place-v2-rating-row')).toHaveText('Chưa có đánh giá');
  await expect(detail.locator('.place-v2-thumbs')).toHaveCount(0);
  expect((await detail.locator('.place-v2-gallery-main').boundingBox()).height).toBeLessThanOrEqual(150);
  await expect(detail.locator('.place-contribution-block').getByRole('link',{name:'Đăng nhập'})).toBeVisible();
  await expect(detail.locator('.place-reviews-block').getByRole('link',{name:'Đăng nhập'})).toBeVisible();
  await assertNoOverflow(page,detail,390);
});


test('Contribution form starts closed and requires review before posting',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  const sent=[];
  await page.route('**/api/contributions',route=>{
    if(route.request().method()!=='POST')return route.fulfill({json:{items:[]}});
    sent.push(route.request().postData());
    return route.fulfill({json:{id:99,status:'PENDING'}});
  });
  await page.goto('/place/42');
  const editor=page.locator('.place-contribution-block');
  const edit=editor.getByRole('button',{name:'Sửa thông tin',exact:true});
  await expect(edit).toHaveAttribute('aria-pressed','false');
  await expect(editor.locator('.place-contribution-editor')).toHaveCount(0);
  await edit.evaluate(el=>el.click());
  await expect(editor.locator('.place-contribution-editor')).toBeVisible();
  await edit.evaluate(el=>el.click());
  await expect(editor.locator('.place-contribution-editor')).toHaveCount(0);
  await edit.evaluate(el=>el.click());
  const reviewButton=editor.getByRole('button',{name:'Xem lại trước khi gửi'});
  await reviewButton.evaluate(el=>el.click());
  await expect(editor.getByRole('alert')).toHaveText('Bạn chưa thay đổi thông tin nào.');
  expect(sent).toHaveLength(0);
  const address=editor.getByLabel('Địa chỉ',{exact:true});
  await address.fill('Dia chi QA lan mot');
  await reviewButton.evaluate(el=>el.click());
  const dialog=page.getByRole('dialog',{name:'Xem lại trước khi gửi'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(place.address,{exact:true})).toBeVisible();
  await expect(dialog.getByText('Dia chi QA lan mot',{exact:true})).toBeVisible();
  expect(sent).toHaveLength(0);
  await expect(dialog.getByRole('button',{name:'Quay lại chỉnh sửa'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(address).toHaveValue('Dia chi QA lan mot');
  await address.fill('Dia chi QA lan hai');
  await reviewButton.evaluate(el=>el.click());
  await expect(dialog.getByText('Dia chi QA lan hai',{exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'Quay lại chỉnh sửa'}).click();
  await expect(address).toHaveValue('Dia chi QA lan hai');
  expect(sent).toHaveLength(0);
  await reviewButton.evaluate(el=>el.click());
  await dialog.getByRole('button',{name:'Xác nhận gửi'}).click();
  await expect.poll(()=>sent.length).toBe(1);
  expect(sent[0]).toContain('"address":"Dia chi QA lan hai"');
  expect(sent[0]).not.toContain('"phone":');
  await expect(dialog).toHaveCount(0);
  await expect(editor.locator('.place-contribution-editor')).toHaveCount(0);
  await expect(edit).toHaveAttribute('aria-pressed','false');
});

test('Report review preserves draft after server error and photo preview stays local',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  let requests=0;
  await page.route('**/api/contributions',route=>{
    requests++;
    return route.fulfill({status:400,json:{error:'QA validation failed'}});
  });
  await page.goto('/place/42');
  const block=page.locator('.place-contribution-block');
  await block.getByRole('button',{name:'Thêm ảnh',exact:true}).evaluate(el=>el.click());
  const next=block.getByRole('button',{name:'Xem lại trước khi gửi'});
  await next.evaluate(el=>el.click());
  await expect(block.getByRole('alert')).toHaveText('Vui lòng chọn ít nhất một ảnh.');
  await block.locator('input[type=file]').setInputFiles({name:'qa-photo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/1sAAAAASUVORK5CYII=','base64')});
  await next.evaluate(el=>el.click());
  const dialog=page.getByRole('dialog',{name:'Xem lại trước khi gửi'});
  await expect(dialog.getByText('qa-photo.png',{exact:true})).toBeVisible();
  expect(requests).toBe(0);
  await dialog.getByRole('button',{name:'Quay lại chỉnh sửa'}).click();
  await block.getByRole('button',{name:'Báo sai',exact:true}).evaluate(el=>el.click());
  await block.getByLabel('Nội dung báo cáo',{exact:true}).fill('Can kiem tra QA');
  await next.evaluate(el=>el.click());
  await expect(dialog.getByText('Can kiem tra QA',{exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'Xác nhận gửi'}).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(requests).toBe(1);
  await dialog.getByRole('button',{name:'Quay lại chỉnh sửa'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(block.getByRole('button',{name:'Báo sai',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(block.getByLabel('Nội dung báo cáo',{exact:true})).toHaveValue('Can kiem tra QA');
});


test('SEO document on direct URL and reload mounts the same detail and fullscreen image viewer',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await mock(page);
 const entry=await loadBuiltPlaceAppEntry();
 expect(entry).not.toBeNull();
 let documentLoads=0;
 await page.route('**/dia-diem/detail-v15',route=>{
   if(!route.request().isNavigationRequest())return route.continue();
   documentLoads++;
   return route.fulfill({contentType:'text/html; charset=utf-8',headers:{'Cache-Control':'no-store'},body:renderPlaceSeoPage(place,{appEntry:entry})});
 });
 await page.goto('/dia-diem/detail-v15');
 const detail=page.locator('.place-v2-refresh');
 const primary=detail.getByTestId('place-primary-image');
 await expect(detail.getByRole('heading',{level:1,name:place.name})).toBeVisible();
 await expect(page.locator('.seo-site-shell')).toHaveCount(0);
 await expect(page.locator('link[data-hola-seo-fallback]')).toHaveCount(0);
 await expect(primary).toHaveAttribute('src','/detail-v15-a.svg');
 await expect.poll(()=>primary.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
 await page.reload();
 await expect(detail.getByRole('heading',{level:1,name:place.name})).toBeVisible();
 await expect(primary).toHaveAttribute('src','/detail-v15-a.svg');
 expect(documentLoads).toBe(2);
 await detail.getByRole('button',{name:'Xem ảnh toàn màn hình'}).click();
 const viewer=page.getByRole('dialog',{name:'Xem ảnh toàn màn hình'});
 await expect(viewer).toBeVisible();
 const img=viewer.getByTestId('place-fullscreen-image');
 await expect(img).toHaveAttribute('src','/detail-v15-a.svg');
 await viewer.getByRole('button',{name:'Ảnh tiếp theo'}).click();
 await expect(img).toHaveAttribute('src','/detail-v15-b.svg');
 await page.keyboard.press('ArrowLeft');
 await expect(img).toHaveAttribute('src','/detail-v15-a.svg');
 await viewer.locator('.piv-stage').evaluate(el=>{
   const start=new Event('touchstart',{bubbles:true});Object.defineProperty(start,'touches',{value:[{clientX:260,clientY:250}]});el.dispatchEvent(start);
   const end=new Event('touchend',{bubbles:true});Object.defineProperty(end,'changedTouches',{value:[{clientX:90,clientY:255}]});el.dispatchEvent(end);
 });
 await expect(img).toHaveAttribute('src','/detail-v15-b.svg');
 await page.keyboard.press('Escape');
 await expect(viewer).toHaveCount(0);
 await expect(primary).toHaveAttribute('src','/detail-v15-b.svg');
 await expect(detail.getByRole('button',{name:'Xem ảnh toàn màn hình'})).toBeFocused();
});
