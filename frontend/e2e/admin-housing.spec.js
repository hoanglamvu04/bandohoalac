import {test,expect} from '@playwright/test';

test('Admin housing catalog filters, edits and opens reviewed creation flow',async({page})=>{
  let patch=null,filtered=false;
  const item={id:'91',name:'Phòng trọ QA',address:'Hòa Lạc',description:'QA',listingType:'RENT',propertyType:'HOUSE',subtype:'ROOM',
    status:'ACTIVE',placeStatus:'PUBLISHED',listingStatus:'ACTIVE',priceVnd:2500000,areaM2:30,roomTypeCount:0,version:'1|2',hasContact:true};
  await page.route('**/api/**',route=>{
    const url=new URL(route.request().url()),method=route.request().method();
    if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
    if(url.pathname==='/api/admin/housing'){
      if(url.searchParams.get('transactionType')==='RENT'&&url.searchParams.get('propertyType')==='HOUSE'&&url.searchParams.get('subtype')==='ROOM')filtered=true;
      return route.fulfill({json:{items:[item],hasMore:false}});
    }
    if(url.pathname==='/api/admin/housing/91'&&method==='PATCH'){
      patch=route.request().postDataJSON();item.priceVnd=patch.priceVnd;
      return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:{items:[],ok:true}});
  });
  page.on('dialog',d=>d.accept());
  await page.goto('/admin/housing');
  const row=page.getByTestId('admin-housing-91');
  await expect(row).toBeVisible();
  await expect(page.getByRole('link',{name:'Tin chờ duyệt'})).toHaveAttribute('href','/admin/contributions?housing=1');
  await expect(row).toContainText('Nhà trọ / Phòng trọ');
  await page.getByLabel('Giao dịch').selectOption('RENT');
  await page.getByLabel('Loại tài sản').selectOption('ROOM');
  await page.getByRole('button',{name:'Lọc',exact:true}).click();
  await expect.poll(()=>filtered).toBe(true);
  await row.getByRole('button',{name:'Chỉnh sửa'}).click();
  await page.getByLabel('Giá thuê / tháng (VND)').fill('3000000');
  await page.getByRole('button',{name:'Lưu thay đổi'}).click();
  await expect.poll(()=>patch).toEqual({expectedVersion:'1|2',confirmed:true,priceVnd:3000000});
  await page.getByRole('link',{name:'Thêm bất động sản'}).click();
  await expect(page).toHaveURL(/\/admin\/housing\/new$/);
  await expect(page.getByRole('heading',{name:'Thêm bất động sản từ Admin'})).toBeVisible();
});
