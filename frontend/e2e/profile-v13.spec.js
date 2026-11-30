import {test,expect} from '@playwright/test';

const account={id:77,name:'Thành viên kiểm thử có tên rất dài',email:'qa@example.invalid',role:'USER',points:123456789,bio:'Giới thiệu kiểm thử dài để xác nhận bố cục không bị cắt.'};
const reputation={score:88,progress:.67,name:'New Explorer',nextLevel:{name:'Explorer'},confidence:{score:44,band:'MEDIUM'},freshness:{state:'ACTIVE'},expertise:{primaryArea:{label:'Khu vực kiểm thử',score:33,tier:'BUILDING'},badges:[]},history:[{id:1,type:'CONTRIBUTION_APPROVED',delta:2,createdAt:'2026-11-29T08:00:00Z'}]};
async function mock(page,approvalRate){
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/refresh')return route.fulfill({json:{token:'test-session',user:account}});
    if(path==='/api/users/77/profile')return route.fulfill({json:{user:account,stats:{placesContributed:6,photosContributed:3,approvalRate},contributedPlaces:[],contributedPhotos:[],recentActivity:[{id:1,place_name:'Địa điểm kiểm thử',type:'CREATE_PLACE',status:'APPROVED',points_awarded:20}],badges:[]}});
    if(path==='/api/contributions/reputation/me')return route.fulfill({json:{reputation}});
    return route.fulfill({json:{items:[],ok:true}});
  });
}
async function fits(locator,width){
  await expect(locator).toBeVisible();
  const box=await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);
}
for(const width of [320,360,390,414,430,1440]){
  test('Profile dashboard score, groups and expertise at '+width,async({page})=>{
    const approvalRate=width===1440 ? 0.8 : 1;
    await page.setViewportSize({width,height:844});await mock(page,approvalRate);
    await page.goto('/profile');
    const root=page.locator('.profile-v13');
    await expect(root.locator('h1')).toHaveText(account.name);
    await fits(root,width);
    await expect(root.locator('.profile-metric-card.reputation strong')).toContainText('88');
    await expect(root.locator('.profile-metric-card.points strong')).toContainText('123.456.789');
    const cards=root.locator('.profile-metric-card');
    await expect(cards).toHaveCount(2);
    for(const card of await cards.all()){
      await fits(card,width);
      expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    }
    const [left,right]=await Promise.all([cards.nth(0).boundingBox(),cards.nth(1).boundingBox()]);
    expect(Math.abs(left.y-right.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(left.width-right.width)).toBeLessThanOrEqual(1);
    const stats=root.locator('.hm-profile-stat-grid > .hm-profile-stat-card');
    await expect(stats).toHaveCount(3);
    const statBoxes=[];
    for(const stat of await stats.all()){
      await fits(stat,width);
      const heading=stat.locator('.hm-profile-stat-heading');
      const icon=await heading.locator('.hm-profile-stat-icon').boundingBox();
      const label=await heading.locator('.hm-profile-stat-label').boundingBox();
      const number=stat.locator('.hm-profile-stat-value');
      const value=await number.boundingBox();
      // Check actual rendered text lines, not just outer card geometry.
      const rendered=await number.evaluate(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        return {
          lines:range.getClientRects().length,
          height:el.getBoundingClientRect().height,
          lineHeight:parseFloat(getComputedStyle(el).lineHeight),
          whiteSpace:getComputedStyle(el).whiteSpace,
          fits:el.scrollWidth<=el.clientWidth+1
        };
      });
      expect(rendered.whiteSpace).toBe('nowrap');
      expect(rendered.lines).toBe(1);
      expect(rendered.height).toBeLessThanOrEqual(rendered.lineHeight+1);
      expect(rendered.fits).toBe(true);
      expect((await stat.boundingBox()).height).toBeLessThanOrEqual(106);
      expect(icon.x+icon.width).toBeLessThanOrEqual(label.x+1);
      expect(Math.abs(icon.y+icon.height/2-label.y-label.height/2)).toBeLessThanOrEqual(2);
      expect(value.y).toBeGreaterThanOrEqual(Math.max(icon.y+icon.height,label.y+label.height)-1);
      expect(await stat.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      statBoxes.push(await stat.boundingBox());
    }
    for(const box of statBoxes.slice(1)){
      expect(Math.abs(box.y-statBoxes[0].y)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.height-statBoxes[0].height)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.width-statBoxes[0].width)).toBeLessThanOrEqual(1);
    }
    await expect(stats.nth(0).locator('b')).toHaveText('6');
    await expect(stats.nth(1).locator('b')).toHaveText('3');
    await expect(stats.nth(2).locator('b')).toHaveText(approvalRate===1?'100%':'80%');
    const expertise=root.locator('.profile-reputation-details');
    await expect(expertise.locator('.explorer-expertise-v23')).toBeHidden();
    await expertise.locator('summary').evaluate(el=>el.click());
    await expect(expertise.getByText('Khu vực kiểm thử')).toBeVisible();
    await expect(expertise.getByText('Lịch sử uy tín gần đây')).toBeVisible();
    await expect(root.getByRole('progressbar')).toHaveAttribute('aria-valuenow','67');
    await expect(root.locator('.profile-activity-status')).toHaveText('Đã duyệt');
    await expect(root.locator('.profile-action-row')).toHaveCount(6);
    await expect(root.getByRole('link',{name:/HOLA Partner/})).toHaveAttribute('href','/doi-tac');
    await expect(root.getByRole('navigation',{name:'Hỗ trợ tài khoản'}).getByRole('link',{name:'Quyền riêng tư'})).toHaveAttribute('href','/quyen-rieng-tu');
    await expect(page.locator('footer.hola-footer-v13')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Thông báo',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Mở tài khoản',exact:true}).filter({visible:true})).toHaveCount(1);
    const deny=page.getByTestId('xhub-consent-deny');
    if(await deny.isVisible())await deny.click();
    await root.locator('.hm-profile-stat-grid button').first().evaluate(el=>el.click());
    const modal=page.getByRole('dialog',{name:'Địa điểm đã đóng góp'});
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
  });
}
