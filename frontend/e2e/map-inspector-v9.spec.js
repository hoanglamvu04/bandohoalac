import { test, expect } from '@playwright/test';

const photo = '/__qa_v9_photo.svg';
const photo2 = '/__qa_v9_photo2.svg';
const basePlace = {
  id: 9101, name: 'Cafe kiểm thử V9', slug: 'cafe-kiem-thu-v9', category: 'Cafe',
  categorySlug: 'cafe', address: 'Tân Xã, Hòa Lạc', lat: 21.01354, lng: 105.52522,
  status: 'PUBLISHED', rating: 0, reviews: 0, description: 'Không gian cà phê và sân vườn.'
};
async function openPlace(page, width, height, images) {
  const place = {...basePlace, images, cardImages: images};
  await page.setViewportSize({width,height});
  await page.route('**/__qa_v9_photo*.svg', route => route.fulfill({
    contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#79a88d"/></svg>'
  }));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/refresh') return route.fulfill({status:401,json:{}});
    if (path === '/api/places/9101') return route.fulfill({json:place});
    if (path === '/api/places/bounds' || path === '/api/places') return route.fulfill({json:{items:[place],total:1,hasMore:false}});
    if (path.startsWith('/api/map-layers')) return route.fulfill({json:{type:'FeatureCollection',features:[]}});
    return route.fulfill({json:{items:[],total:0,ok:true}});
  });
  await page.goto('/map', {waitUntil:'domcontentloaded'});
  await page.locator('.hm-place-row').first().click();
  const card = page.locator('.hm-place-inspector.hm-inspector-v9');
  await expect(card).toBeVisible();
  return card;
}
for (const [width,height,expected,expectedTop,targetWidth] of [
  [1440,900,220,90,390],
  [1280,800,195,86,380],
  [1024,720,170,116,380],
  [800,820,195,116,380]
]) {
  test('V9 larger gallery and bounded card at ' + width + 'px', async ({page}) => {
    const card = await openPlace(page,width,height,[photo,photo2]);
    const hero = card.locator('.hm-inspector-hero');
    const img = card.locator('.hm-inspector-gallery-main img');
    await expect(img).toBeVisible();
    await expect.poll(async () => (await hero.boundingBox()).height).toBe(expected);
    expect(await img.evaluate(el=>getComputedStyle(el).objectFit)).toBe('cover');
    const rect = await card.boundingBox(), gps = await page.locator('.hm-locate').boundingBox();
    const workspace = await page.locator('.hm-workspace').boundingBox();
    const rail = await page.locator('.hm-left-panel').boundingBox();
    expect(Math.abs(rect.y - workspace.y - expectedTop)).toBeLessThanOrEqual(2);
    expect(Math.abs(rect.width - Math.min(targetWidth, width-rail.width-84))).toBeLessThanOrEqual(2);
    expect(rect.y+rect.height).toBeLessThanOrEqual(Math.min(height,workspace.y+workspace.height)+1);
    expect(rect.x+rect.width).toBeLessThanOrEqual(gps.x+1);
    expect(rect.x).toBeGreaterThanOrEqual(rail.x+rail.width-1);
    for (const control of await page.locator('.hm-discovery-filters > .hm-quick-filter:visible, .hm-discovery-filters .hm-filter-trigger:visible, .hm-discovery-filters .hm-report-status:visible').all()) {
      const b=await control.boundingBox();
      expect(rect.x>=b.x+b.width-1 || rect.y>=b.y+b.height-1 || rect.x+rect.width<=b.x+1 || rect.y+rect.height<=b.y+1).toBe(true);
    }
    await expect(card.locator('.hm-gallery-count')).toHaveText(/1\/2/);
    await card.getByRole('button',{name:'Ảnh tiếp theo'}).click();
    await expect(card.locator('.hm-gallery-count')).toHaveText(/2\/2/);
    await card.getByRole('button',{name:'Ảnh trước'}).click();
    await expect(card.locator('.hm-gallery-count')).toHaveText(/1\/2/);
    const directions = card.getByRole('button',{name:'Chỉ đường'});
    await directions.scrollIntoViewIfNeeded();
    await expect(directions).toBeInViewport();
    await expect(card.getByRole('link',{name:'Chi tiết'})).toBeVisible();
    await card.getByRole('button',{name:'Đóng địa điểm'}).click();
    await expect(card).toHaveCount(0);
  });
}
test('V9 no photo uses compact category strip and no empty stat boxes', async ({page}) => {
  const card=await openPlace(page,1440,900,[]);
  await expect(card.locator('.hm-inspector-gallery-main')).toHaveCount(0);
  expect((await card.locator('.hm-inspector-hero').boundingBox()).height).toBeLessThanOrEqual(66);
  await expect(card.getByText('Chưa có đánh giá')).toBeVisible();
  await expect(card.locator('.hm-inspector-stats')).toHaveCount(0);
  await expect(card.getByText('Mức giá:',{exact:false})).toHaveCount(0);
  await expect(card.getByRole('button',{name:'Thêm vào HOLA Trip'})).toBeVisible();
  await expect(card.getByRole('button',{name:'Thêm vào bộ sưu tập'})).toBeVisible();
  const body = await card.locator('.hm-inspector-body').evaluate(el=>({scroll:el.scrollHeight,client:el.clientHeight}));
  expect(body.scroll).toBeLessThanOrEqual(body.client+2);
});
