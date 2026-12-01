import {test,expect} from '@playwright/test';

test('Admin operations keeps internal contacts separate and reviews room inventory by asset',async({page})=>{
 let linked=null,patched=null,created=null;
 const contact={id:'7',name:'Chủ trọ QA',role:'LANDLORD',status:'ACTIVE',version:0,assetCount:0,hasPhone:true};
 const room={label:'Phòng tiêu chuẩn',areaM2:25,monthlyRentVnd:2000000,depositVnd:null,totalRooms:8,availableRooms:3};
 const asset={id:'91',name:'Nhà trọ QA',address:'Hòa Lạc',propertyType:'HOUSE',listingType:'RENT',posterId:'3',declaredRole:'OWNER',inventoryStatus:'VACANT',availableRooms:3,totalRooms:8,roomTypeCount:1,priceVnd:2000000,areaM2:25,roomVersion:1,version:'1|2',canEditRooms:true,contactCount:0,types:[room],contacts:[],pending:null};
 await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname,m=route.request().method();
   if(path==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
   if(path==='/api/admin/housing/contacts/search')return route.fulfill({json:{items:[contact],hasMore:false}});
   if(path==='/api/admin/housing/contacts'&&m==='POST'){created=route.request().postDataJSON();return route.fulfill({json:{...contact,id:'8'}});}
   if(path==='/api/admin/housing/assets/search')return route.fulfill({json:{items:[asset],hasMore:false}});
   if(path==='/api/admin/housing/assets/91')return route.fulfill({json:asset});
   if(path==='/api/admin/housing/assets/91/contacts'&&m==='POST'){linked=route.request().postDataJSON();asset.contacts=[contact];return route.fulfill({json:{ok:true}});}
   if(path==='/api/admin/housing/assets/91/rooms'&&m==='PATCH'){patched=route.request().postDataJSON();asset.types=patched.types;asset.availableRooms=patched.types[0].availableRooms;asset.roomVersion++;return route.fulfill({json:{ok:true}});}
   return route.fulfill({json:{items:[],ok:true}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/housing/operations?view=contacts');
 await expect(page.getByTestId('housing-contact-7')).toBeVisible();
 await page.getByRole('button',{name:'Thêm liên hệ'}).click();
 await page.getByLabel('Họ tên / tên đơn vị').fill('Môi giới QA');
 await page.getByLabel('Vai trò liên hệ').selectOption('BROKER');
 await expect(page.getByRole('button',{name:'Lưu liên hệ'})).toBeDisabled();
 await page.getByLabel('Tôi xác nhận có quyền lưu và sử dụng thông tin liên hệ này cho công việc nội bộ.').check();
 await page.getByRole('button',{name:'Lưu liên hệ'}).click();
 await expect.poll(()=>created).toEqual({name:'Môi giới QA',role:'BROKER',phone:null,permissionConfirmed:true});
 await page.getByRole('link',{name:'Tòa nhà & phòng trống',exact:true}).click();
 await page.getByTestId('housing-building-91').getByRole('link',{name:'Quản lý'}).click();
 await expect(page.getByRole('heading',{name:'Nhà trọ QA'})).toBeVisible();
 await page.getByLabel('Chọn liên hệ có sẵn').selectOption('7');
 await page.getByRole('button',{name:'Gắn liên hệ'}).click();
 await expect.poll(()=>linked).toEqual({contactId:'7',action:'LINK',confirmed:true});
 await expect(page.getByText('Chủ trọ QA',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cập nhật danh sách phòng'}).click();
 await page.getByLabel('Còn trống',{exact:true}).fill('2');
 await expect(page.getByRole('button',{name:'Xác nhận & lưu tồn phòng'})).toBeDisabled();
 await page.getByLabel('Đã xác nhận giá, số lượng thực tế và quyền cập nhật với người phụ trách tòa nhà.').check();
 await page.getByRole('button',{name:'Xác nhận & lưu tồn phòng'}).click();
 await expect.poll(()=>patched).toEqual({baseVersion:1,expectedVersion:'1|2',checkedInventory:true,types:[{...room,availableRooms:2}]});
});
