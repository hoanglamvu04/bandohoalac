import { test, expect } from '@playwright/test';

async function mock(page) {
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/refresh') return route.fulfill({json:{token:'test-session',user:{id:77,name:'QA',role:'USER'}}});
    return route.fulfill({json:{items:[],ok:true}});
  });
}
const font = el => parseFloat(getComputedStyle(el).fontSize);
async function withinWidth(locator,width) {
  const box=await locator.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);
}
for(const width of [320,390,430]){
  test('public forms remain readable and usable at '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await mock(page);
    await page.goto('/dang-tin-bat-dong-san');
    const form=page.getByTestId('estate-submission-form');
    await expect(form).toBeVisible();
    const steps=form.getByRole('navigation',{name:'Các phần biểu mẫu'});
    const input=form.locator('input[name="name"]');
    expect(await input.evaluate(font)).toBeGreaterThanOrEqual(16);
    await steps.getByRole('button',{name:'Thông tin',exact:true}).click();
    await expect(form.locator('#estate-details')).toBeFocused();
    await input.fill('Nhà kiểm thử');
    await steps.getByRole('button',{name:'Liên hệ & ảnh'}).click();
    await expect(form.locator('#estate-contact')).toBeFocused();
    await expect(input).toHaveValue('Nhà kiểm thử');
    const submit=form.getByRole('button',{name:'Gửi yêu cầu chờ duyệt'});
    expect((await submit.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await withinWidth(form,width);
    await expect(page.locator('.bottom-nav')).toBeVisible();
    await page.goto('/contribute');
    const contribution=page.locator('form.contribution-form');
    await expect(contribution).toBeVisible();
    const shortcuts=page.getByRole('navigation',{name:'Các cách đóng góp khác'});
    const estateLink=shortcuts.getByRole('link',{name:/Đăng tin bất động sản/});
    const feedbackLink=shortcuts.getByRole('link',{name:/Góp ý \/ báo lỗi/});
    await expect(estateLink).toBeVisible();
    await expect(feedbackLink).toBeVisible();
    await expect(estateLink).toHaveAttribute('href','/dang-tin-bat-dong-san');
    await expect(feedbackLink).toHaveAttribute('href','/gop-y');
    const [left,right,group]=await Promise.all([estateLink.boundingBox(),feedbackLink.boundingBox(),shortcuts.boundingBox()]);
    expect(Math.abs(left.y-right.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(left.width-right.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(left.height-right.height)).toBeLessThanOrEqual(1);
    expect(left.x+left.width).toBeLessThan(right.x);
    expect(Math.abs(left.x-group.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(right.x+right.width-group.x-group.width)).toBeLessThanOrEqual(1);
    expect(group.width).toBeGreaterThanOrEqual(width-32);
    await withinWidth(shortcuts,width);
    await contribution.getByRole('button',{name:'Thông tin',exact:true}).click();
    await expect(contribution.locator('#contribute-details')).toBeFocused();
    const picker=contribution.locator('.category-picker-trigger');
    await picker.click();
    const search=contribution.getByRole('textbox',{name:'Tìm danh mục'});
    await expect(search).toBeVisible();
    expect(await search.evaluate(font)).toBeGreaterThanOrEqual(16);
    await withinWidth(contribution.locator('.category-picker-menu'),width);
    await page.goto('/gop-y');
    const feedback=page.locator('.soft-feedback-form');
    await expect(feedback).toBeVisible();
    expect(await feedback.locator('textarea').evaluate(font)).toBeGreaterThanOrEqual(16);
    await withinWidth(feedback,width);
    await page.goto('/tin-bat-dong-san-cua-toi');
    const manager=page.locator('.estate-manager-page');
    await expect(manager).toBeVisible();
    const newListing=manager.getByRole('link',{name:/Đăng bất động sản mới/});
    expect((await newListing.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await withinWidth(manager.locator('.estate-manager-wrap'),width);
  });
}
