import { test, expect } from '@playwright/test';

test('unauthenticated visitors must sign in before submitting real estate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/**', async (route) => {
    return route.fulfill({
      status: route.request().url().includes('/auth/refresh') ? 401 : 200,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Authentication required.', items: [] })
    });
  });

  await page.goto('/dang-tin-bat-dong-san', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('estate-login-required')).toBeVisible();
  await expect(page.getByTestId('estate-login-required').getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  await expect(page.getByTestId('estate-submission-form')).toHaveCount(0);
});

test('mobile sale request goes to PENDING moderation instead of publishing directly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let submittedPayload = '';

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/refresh') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'test-session',
          user: { id: 77, name: 'Người gửi thử nghiệm', role: 'USER' }
        })
      });
    }

    if (url.pathname === '/api/contributions' && route.request().method() === 'POST') {
      submittedPayload = route.request().postData() || '';
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: 415, status: 'PENDING' })
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], ok: true })
    });
  });

  await page.goto('/dang-tin-bat-dong-san?lat=21.013540&lng=105.525220', {
    waitUntil: 'domcontentloaded'
  });
  await expect(page.getByTestId('estate-submission-form')).toBeVisible();
  await page.locator('input[name="name"]').fill('Nhà 3 tầng gần Đại học FPT');
  await page.locator('input[name="address"]').fill('Hòa Lạc, Hà Nội');
  await page.locator('input[name="areaM2"]').fill('100');
  await page.locator('input[name="priceVnd"]').fill('3500000000');
  await page.locator('input[name="contactName"]').fill('Nguyễn An');
  await page.locator('input[name="phone"]').fill('0987654321');
  await page.locator('button.estate-confirm').click();
  const submitButton = page.getByRole('button', { name: 'Gửi yêu cầu chờ duyệt' });
  await expect(page.locator('input[name="publicContactConsent"]')).not.toBeChecked();
  await submitButton.click();
  await expect(page.getByTestId('estate-submission-form')).toBeVisible();
  await page.locator('input[name="publicContactConsent"]').check();
  await page.getByRole('button', { name: 'Gửi yêu cầu chờ duyệt' }).click();

  await expect(page.getByTestId('estate-submitted')).toContainText('CHỜ DUYỆT');
  expect(submittedPayload).toContain('CREATE_PLACE');
  expect(submittedPayload).toContain('bat-dong-san');
  expect(submittedPayload).toContain('"transactionType":"SALE"');
  expect(submittedPayload).toContain('"publicContactConsent":true');
  expect(submittedPayload).toContain('"totalPriceVnd":3500000000');
  expect(submittedPayload).toContain('21.01354');
});


test('Nhà trọ is a primary choice and submits existing HOUSE/ROOM subtype', async ({page})=>{
 let sent='';
 await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/api/auth/refresh')return route.fulfill({json:{token:'qa',user:{id:77,name:'QA',role:'USER'}}});
   if(path==='/api/contributions'&&route.request().method()==='POST'){
     sent=route.request().postData()||'';
     return route.fulfill({status:201,json:{id:415,status:'PENDING'}});
   }
   return route.fulfill({json:{items:[],ok:true}});
 });
 await page.goto('/dang-tin-bat-dong-san?lat=21.013540&lng=105.525220');
 const type=page.locator('select[name=propertyType]');
 await page.locator('select[name=transactionType]').selectOption('RENT');
 await expect(type.locator('option[value=ROOM]')).toHaveText('Nhà trọ / Phòng trọ');
 await type.selectOption('ROOM');
 await expect(type).toHaveValue('ROOM');
 await expect(page.getByLabel('Loại hình chi tiết',{exact:true})).toHaveCount(0);
 await type.selectOption('HOUSE');
 await expect(page.getByLabel('Loại hình chi tiết',{exact:true})).toHaveValue('');
 await type.selectOption('ROOM');
 await page.locator('input[name=name]').fill('Nhà trọ QA');
 await page.locator('input[name=address]').fill('Hòa Lạc, Hà Nội');
 await page.locator('input[name=areaM2]').fill('30');
 await page.locator('input[name=priceVnd]').fill('2500000');
 await page.getByRole('button',{name:'Lưu nháp'}).click();
 await page.reload();
 await page.getByRole('button',{name:'Khôi phục nháp'}).click();
 await expect(type).toHaveValue('ROOM');
 await page.locator('input[name=contactName]').fill('QA');
 await page.locator('input[name=phone]').fill('0900000000');
 await page.locator('button.estate-confirm').click();
 await page.locator('input[name=publicContactConsent]').check();
 await page.getByRole('button',{name:'Gửi yêu cầu chờ duyệt'}).click();
 await expect(page.getByTestId('estate-submitted')).toContainText('CHỜ DUYỆT');
 expect(sent).toContain('"propertyType":"HOUSE"');
 expect(sent).toContain('"subtype":"ROOM"');
 expect(sent).toContain('"transactionType":"RENT"');
 expect(sent).toContain('"monthlyRentVnd":2500000');
});
