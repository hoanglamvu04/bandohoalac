import { test, expect } from '@playwright/test';

async function mock(page) {
  const queries=[];
  await page.route('**/api/**', route => {
    const url=new URL(route.request().url());
    if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'test-session',user:{id:77,name:'QA',role:'USER'}}});
    if(url.pathname==='/api/places' && url.searchParams.has('q')){
      queries.push(url.searchParams.get('q'));
      return route.fulfill({json:{items:[
        {id:1,name:'Đại học FPT kiểm thử',address:'Đường kiểm thử, Hòa Lạc',lat:21.01354,lng:105.52522},
        {id:2,name:'Ngoài vùng kiểm thử',address:'Ngoài vùng',lat:10,lng:106}
      ]}});
    }
    return route.fulfill({json:{items:[],ok:true}});
  });
  return queries;
}

test('estate form searches a map point, preserves form and re-confirms coordinates',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const queries=await mock(page);
  await page.goto('/dang-tin-bat-dong-san');
  const form=page.getByTestId('estate-submission-form');
  await expect(form).toBeVisible();
  await form.locator('input[name="name"]').fill('Nhà kiểm thử');
  await form.getByRole('button',{name:'Xác nhận vị trí',exact:true}).click();
  const search=form.getByRole('region',{name:'Tìm và chọn vị trí'});
  const input=search.getByRole('textbox',{name:'Tìm vị trí trên bản đồ'});
  await input.fill('FPT');
  await input.press('Enter');
  await search.getByRole('button',{name:/Đại học FPT kiểm thử/}).click();
  await expect(search.getByText('Đã chọn: Đại học FPT kiểm thử')).toBeVisible();
  await expect(search.getByText('Ngoài vùng kiểm thử')).toHaveCount(0);
  await expect(form.locator('.estate-position-controls')).toContainText('21.013540, 105.525220');
  await expect(form.locator('.estate-position-controls')).toContainText('Chưa xác nhận tọa độ');
  await search.getByRole('button',{name:'Điền địa chỉ gợi ý'}).click();
  await expect(form.locator('input[name="address"]')).toHaveValue('Đường kiểm thử, Hòa Lạc');
  await expect(form.locator('input[name="name"]')).toHaveValue('Nhà kiểm thử');
  await input.fill('10, 106');
  await input.press('Enter');
  await expect(search.getByText(/Tọa độ không nằm trong vùng/)).toBeVisible();
  await expect(form.locator('.estate-position-controls')).toContainText('21.013540, 105.525220');
  await input.fill('21.025, 105.515');
  await search.getByRole('button',{name:'Tìm',exact:true}).click();
  await expect(form.locator('.estate-position-controls')).toContainText('21.025000, 105.515000');
  expect(queries).toEqual(['FPT']);
  await form.getByRole('button',{name:'Xác nhận vị trí',exact:true}).click();
  await expect(form.locator('.estate-position-controls')).toContainText('Đã xác nhận tọa độ');
  await expect(form).toBeVisible();
});

test('contribution search opens map with a pending location and explicit confirmation',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page);
  await page.goto('/contribute');
  const form=page.locator('form.contribution-form');
  await expect(form).toBeVisible();
  const search=form.getByRole('region',{name:'Tìm và chọn vị trí'});
  await search.getByRole('textbox',{name:'Tìm vị trí trên bản đồ'}).fill('FPT');
  await search.getByRole('button',{name:'Tìm',exact:true}).click();
  await search.getByRole('button',{name:/Đại học FPT kiểm thử/}).click();
  await expect(form.locator('.location-picker')).toBeVisible();
  await expect(form.locator('.gps-card')).toContainText('Chưa xác nhận vị trí');
  await search.getByRole('button',{name:'Điền địa chỉ gợi ý'}).click();
  await expect(form.locator('input[name="address"]')).toHaveValue('Đường kiểm thử, Hòa Lạc');
  await form.getByRole('button',{name:'Xác nhận vị trí',exact:true}).click();
  await expect(form.locator('.gps-card')).not.toHaveClass(/needs-confirm/);
  await expect(form.locator('.gps-card')).toContainText('21.013540, 105.525220');
  await expect(form.locator('input[name="address"]')).toHaveValue('Đường kiểm thử, Hòa Lạc');
});
