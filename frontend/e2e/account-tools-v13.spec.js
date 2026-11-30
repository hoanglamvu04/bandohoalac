import {test,expect} from '@playwright/test';
const ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
async function mock(page){
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/refresh')return route.fulfill({json:{token:'test-session',user:{id:77,name:'QA',role:'USER'}}});
    if(path==='/api/auth/security')return route.fulfill({json:{security:{twoFactorEnabled:false},sessions:[{id:'1',current:true,userAgent:ua},{id:'2',current:false,userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36'}],events:[{id:'1',type:'SESSION_CREATED',severity:'INFO',userAgent:ua,createdAt:'2026-11-30T09:00:00Z'},{id:'2',type:'LOGIN_SUCCESS',severity:'INFO',userAgent:ua,createdAt:'2026-11-30T09:00:00Z'}]}});
    return route.fulfill({json:{items:[],ok:true}});
  });
}
async function fits(locator,width){
  await expect(locator).toBeVisible();
  const box=await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);
}
for(const width of [320,390,1440]){
  test('Account security readable labels and owner workspace at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await mock(page);
    await page.goto('/security');
    const security=page.locator('main.security-page.hm-account-tools');
    await fits(security,width);
    await expect(security.getByText('Đã tạo phiên đăng nhập',{exact:true})).toBeVisible();
    await expect(security.getByText('SESSION_CREATED',{exact:true})).toHaveCount(0);
    await expect(security.locator('.security-sessions').getByText('iPhone · Safari · iOS 18.7',{exact:true})).toBeVisible();
    await expect(security.locator('.security-sessions').getByText('Windows · Chrome',{exact:true})).toBeVisible();
    await expect(security.getByText(/Mozilla\/5.0/)).toHaveCount(0);
    expect(await security.locator('.security-event time').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13);
    expect(await security.locator('input[type=password]').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    await expect(security.getByRole('button',{name:'Thiết lập 2FA'})).toBeVisible();
    await expect(security.getByRole('button',{name:'Thu hồi phiên'})).toHaveCount(2);
    await expect(security.getByRole('button',{name:'Đăng xuất tất cả thiết bị'})).toBeVisible();
    for(const card of await security.locator('.security-card').all())await fits(card,width);
    await expect(page.locator('footer.hola-footer-v13')).toHaveCount(0);
    await expect(security.getByRole('link',{name:'Quyền riêng tư'})).toHaveAttribute('href','/quyen-rieng-tu');
    await page.goto('/tin-bat-dong-san-cua-toi');
    const estate=page.locator('main.estate-manager-page.hm-account-tools');
    await fits(estate,width);
    await expect(estate.locator('.hm-estate-count b')).toHaveText(['0','0','0']);
    await expect(estate.getByRole('link',{name:/Đăng bất động sản mới/})).toHaveAttribute('href','/dang-tin-bat-dong-san');
    const viewings=estate.getByTestId('housing-viewing-manager');
    await fits(viewings,width);
    await expect(viewings.getByText('Chưa có yêu cầu xem nhà.',{exact:true})).toBeVisible();
    await expect(viewings.getByRole('button',{name:'Tải lại lịch'})).toBeVisible();
    const cards=estate.locator('.hm-estate-count');
    const boxes=await Promise.all((await cards.all()).map(card=>card.boundingBox()));
    for(const box of boxes.slice(1))expect(Math.abs(box.y-boxes[0].y)).toBeLessThanOrEqual(1);
    await expect(page.locator('footer.hola-footer-v13')).toHaveCount(0);
  });
}


test('Password confirmation prevents mismatch and preserves the existing API payload',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  const submitted=[];
  await page.route('**/api/auth/security/password',route=>{
    submitted.push(route.request().postDataJSON());
    return route.fulfill({status:400,json:{error:'Kiểm thử: không thay đổi mật khẩu thực tế.'}});
  });
  await page.goto('/security');
  const form=page.locator('.security-password-card form');
  const current=form.getByLabel('Mật khẩu hiện tại',{exact:true});
  const next=form.getByLabel('Mật khẩu mới',{exact:true});
  const confirmation=form.getByLabel('Nhập lại mật khẩu mới',{exact:true});
  const submit=form.getByRole('button',{name:'Đổi mật khẩu an toàn'});
  await expect(confirmation).toHaveAttribute('autocomplete','new-password');
  await expect(submit).toBeDisabled();
  await current.fill('FixtureOldPassword123!');
  await next.fill('FixtureNewPassword123!');
  await expect(submit).toBeDisabled();
  await confirmation.fill('FixtureWrongPassword123!');
  await expect(form.getByRole('alert')).toHaveText('Hai mật khẩu mới không trùng khớp.');
  await expect(confirmation).toHaveAttribute('aria-invalid','true');
  await expect(submit).toBeDisabled();
  // Even a directly dispatched submit event must not send a mismatch.
  await form.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(submitted).toHaveLength(0);
  await confirmation.fill('FixtureNewPassword123!');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await expect(submit).toBeEnabled();
  await next.fill('FixtureNewPassword456!');
  await expect(submit).toBeDisabled();
  await confirmation.fill('FixtureNewPassword456!');
  await expect(submit).toBeEnabled();
  await form.evaluate(el=>el.requestSubmit());
  await expect.poll(()=>submitted.length).toBe(1);
  expect(submitted[0]).toEqual({currentPassword:'FixtureOldPassword123!',newPassword:'FixtureNewPassword456!'});
});
