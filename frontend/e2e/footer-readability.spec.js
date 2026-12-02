import { test, expect } from '@playwright/test';

for (const width of [320,390,1440]) {
  test('footer links and coverage remain accessible at '+width, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>{
      if(new URL(route.request().url()).pathname==='/api/auth/refresh')return route.fulfill({status:401,json:{error:'unauthenticated'}});
      return route.fulfill({json:{items:[],ok:true}});
    });
    await page.goto('/');
    const footer=page.locator('footer.hola-footer-v13');
    await expect(footer).toBeVisible();
    const logo=footer.locator('.footer-logo img');
    await expect(logo).toBeVisible();
    await expect.poll(()=>logo.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
    const explore=footer.getByRole('navigation',{name:'Khám phá',exact:true});
    const support=footer.getByRole('navigation',{name:'Hỗ trợ và tin cậy',exact:true});
    await expect(explore.getByRole('link',{name:'Đăng tin bất động sản'})).toHaveAttribute('href','/dang-tin-bat-dong-san');
    for(const [label,path] of [['Quyền riêng tư','/quyen-rieng-tu'],['Điều khoản sử dụng','/dieu-khoan'],['Gửi góp ý / báo lỗi','/gop-y']]){
      await expect(support.getByRole('link',{name:label,exact:true})).toHaveAttribute('href',path);
    }
    const rect=await footer.boundingBox(), left=await explore.boundingBox(),right=await support.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x+rect.width).toBeLessThanOrEqual(width+1);
    expect(Math.abs(left.y-right.y)).toBeLessThanOrEqual(1);
    expect(left.x+left.width).toBeLessThanOrEqual(right.x);
    expect(right.x+right.width).toBeLessThanOrEqual(rect.x+rect.width+1);
    expect(await support.getByRole('link',{name:'Quyền riêng tư'}).evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
    const coverage=footer.locator('.footer-coverage');
    // Direct DOM activation avoids the separate fixed consent panel during
    // geometry testing; the native summary itself remains keyboard accessible.
    await coverage.locator('summary').evaluate(el=>el.click());
    await expect(coverage.locator('.footer-tags span')).toHaveCount(9);
    await expect(coverage.locator('.footer-tags').getByText('Hạ Bằng',{exact:true})).toBeVisible();
    await coverage.locator('summary').evaluate(el=>el.click());
    await expect(coverage.locator('.footer-tags')).toBeHidden();
    await expect(footer.getByRole('link',{name:'Media X Space'})).toHaveAttribute('href','https://media.xspace.vn/');
    if(width<=760){
      expect((await support.getByRole('link',{name:'Quyền riêng tư'}).boundingBox()).height).toBeGreaterThanOrEqual(44);
      // Explicitly dismiss the optional consent prompt, then ensure copyright
      // can scroll clear of the floating bottom navigation and consent launcher.
      const deny=page.getByTestId('xhub-consent-deny');
      if(await deny.isVisible())await deny.click();
      await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      const copy=footer.locator('.footer-copy');
      await expect(copy).toBeInViewport({ratio:1});
      const nav=page.locator('.bottom-nav');
      await expect(nav).toBeVisible();
      expect((await copy.boundingBox()).y+(await copy.boundingBox()).height).toBeLessThan((await nav.boundingBox()).y);
      // The footer border should end just above the bar, not one extra
      // navigation-height (or more) above it. Keep a reachable final link.
      await expect.poll(async()=>{
        const f=await footer.boundingBox(),n=await nav.boundingBox();
        return Math.round(n.y-f.y-f.height);
      }).toBeLessThanOrEqual(32);
      expect((await footer.boundingBox()).y+(await footer.boundingBox()).height).toBeLessThanOrEqual((await nav.boundingBox()).y);
    }
  });
}
