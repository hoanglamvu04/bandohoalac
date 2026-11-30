import { test, expect } from '@playwright/test';

const densePins = Array.from({ length: 65 }, (_, i) => ({
  id: 6000 + i,
  name: 'Điểm công khai giả lập ' + i,
  category: 'Quán cà phê',
  categorySlug: 'cafe',
  status: 'PUBLISHED',
  lng: 105.525 + (i % 13) * 0.00001,
  lat: 21.015 + Math.floor(i / 13) * 0.00001,
  images: [], address: 'Hòa Lạc'
}));

for (const [width,height] of [[390,844],[1440,900]]) {
test('dense public POIs use count-free overview dots and show actual pins at normal zoom: ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/refresh') {
      return route.fulfill({ status: 401, json: {} });
    }
    if (url.pathname === '/api/places' || url.pathname === '/api/places/bounds') {
      return route.fulfill({ json: {
        items: densePins,
        meta: { total: densePins.length, count: densePins.length, hasMore: false }
      } });
    }
    if (url.pathname === '/api/map-layers') {
      return route.fulfill({ json: { type:'FeatureCollection', features: [] } });
    }
    return route.fulfill({ json: { items: [], ok: true } });
  });

  await page.goto('/map', { waitUntil:'domcontentloaded' });
  await expect(page.locator('.hm-map-shell')).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    Boolean(window.__HOLA_MAP_INSTANCE__?.getSource('hola-place-points'))
  ), { timeout: 20000 }).toBe(true);

  await page.evaluate(() => window.__HOLA_MAP_INSTANCE__.jumpTo({
    center: [105.52505,21.01503], zoom: 11.9
  }));

  const clusters = () => page.evaluate(() => {
    const map = window.__HOLA_MAP_INSTANCE__;
    if (!map?.getLayer('hm-place-cluster-circle')) return 0;
    return map.queryRenderedFeatures({ layers:['hm-place-cluster-circle'] })
      .filter((feature) => Number(feature.properties?.point_count) > 1).length;
  });

  await expect.poll(clusters, { timeout:20000 }).toBeGreaterThan(0);
  const policy = () => page.evaluate(() => {
    const map = window.__HOLA_MAP_INSTANCE__;
    const source = map.getStyle().sources['hola-place-points'];
    return {
      cluster: source.cluster,
      radius: source.clusterRadius,
      maxZoom: source.clusterMaxZoom,
      countLayer: Boolean(map.getLayer('hm-place-cluster-count')),
      countSymbols: map.getStyle().layers.filter(layer =>
        layer.source === 'hola-place-points' && layer.type === 'symbol' &&
        JSON.stringify(layer.layout?.['text-field'] || '').includes('point_count')).length
    };
  });
  expect(await policy()).toEqual({cluster:true,radius:28,maxZoom:11,countLayer:false,countSymbols:0});
  if (width <= 760) {
  // V10 keeps the result sheet mounted, but excludes it from accessibility
  // and pointer interaction until the user opens it.
  const rail = page.locator('#hm-place-list-panel');
  await expect(rail).toHaveCount(1);
  await expect(rail).toBeHidden();
  await expect(page.getByRole('complementary', { name: 'Danh sách địa điểm' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mở danh sách địa điểm' })).toBeVisible();
  }

  await page.evaluate(() => window.__HOLA_MAP_INSTANCE__.jumpTo({
    center:[105.52505,21.01503],zoom:12.8
  }));
  await expect.poll(async () => page.evaluate(() => {
    const map = window.__HOLA_MAP_INSTANCE__;
    return map.getLayer('hm-place-point-label')
      ? map.queryRenderedFeatures({ layers:['hm-place-point-label'] }).length
      : 0;
  }), { timeout:20000 }).toBeGreaterThan(1);
  await expect.poll(clusters,{timeout:20000}).toBe(0);
  expect((await policy()).countLayer).toBe(false);
});
}
