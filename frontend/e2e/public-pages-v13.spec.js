import {test,expect} from '@playwright/test';

async function mock(page){
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/refresh')return route.fulfill({status:401,json:{}});
    return route.fulfill({json:{items:[],ok:true,total:0}});
  });
}
async function fits(locator,width){
  await expect(locator).toBeVisible();
  const box=await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);
}
const size=el=>parseFloat(getComputedStyle(el).fontSize);
for(const width of [320,390,1440]){
  test('Partner and contributor landing design at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    for(const path of ['/doi-tac','/cong-tac-vien']){
      await page.goto(path);
      const root=page.locator('main.hm-pages-v13');
      const hero=root.locator('.commercial-hero'),cards=root.locator('.commercial-benefit-grid article');
      await fits(hero,width);
      await expect(cards).toHaveCount(4);
      await expect(root.locator('.hm-program-flow>div')).toHaveCount(3);
      expect(await hero.locator('p').evaluate(size)).toBeGreaterThanOrEqual(15);
      expect(await cards.first().locator('p').evaluate(size)).toBeGreaterThanOrEqual(14);
      const border=await cards.first().evaluate(el=>getComputedStyle(el).borderLeftStyle);
      expect(border).toBe('solid');
      const nav=root.getByRole('navigation',{name:'Hệ sinh thái HOLA Maps'});
      await expect(nav.getByRole('link')).toHaveCount(5);
      await expect(nav.locator('[aria-current=page]')).toHaveAttribute('href',path);
      await expect(root.locator('.commercial-actions a.primary')).toHaveAttribute('href',path==='/doi-tac'?'/map':'/register');
      await fits(root.locator('.commercial-cta'),width);
      for(const card of await cards.all())await fits(card,width);
    }
  });
  test('Information pages, auth, missions and rewards readable at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    await page.goto('/huong-dan');
    const info=page.locator('main.public-info-page.hm-pages-v13');
    await expect(info).toBeVisible();
    const toc=info.getByRole('navigation',{name:'Mục lục'});
    const first=info.locator('#info-section-1');
    await expect(toc.getByRole('link').first()).toHaveAttribute('href','#info-section-1');
    expect(await first.locator('p').evaluate(size)).toBeGreaterThanOrEqual(16);
    await fits(first,width);
    await page.goto('/quyen-rieng-tu');
    await expect(page.getByTestId('housing-metrics-choice')).toBeVisible();
    for(const [path,selector] of [['/missions','.missions-hero'],['/rewards','.rewards-hero'],['/developers','.developer-docs-hero']]){
      await page.goto(path);
      const hero=page.locator('main.hm-pages-v13 '+selector);
      await fits(hero,width);
      expect(await hero.locator('p').evaluate(size)).toBeGreaterThanOrEqual(15);
    }
    for(const path of ['/login','/register']){
      await page.goto(path);
      const form=page.locator('main.hm-pages-v13 .auth-card');
      await fits(form,width);
      expect(await form.locator('input[name=email]').evaluate(size)).toBeGreaterThanOrEqual(16);
      expect((await form.locator('button[type=submit]').boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  });
}
