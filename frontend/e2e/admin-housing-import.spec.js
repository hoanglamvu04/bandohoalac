import {test,expect} from '@playwright/test';
test('Admin CSV preview blocks commit until confirmation, then shows pending queue link',async({page})=>{
 let sent=null;
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(path==='/api/admin/housing/import/preview')return route.fulfill({json:{mode:'LISTINGS',rows:[{row:2,label:'QA',errors:[],warnings:[]}],summary:{rows:1,valid:1,errors:0,warnings:0,operations:1},ticket:'preview-ticket'}});
  if(path==='/api/admin/housing/import/commit'){sent=route.request().postDataJSON();return route.fulfill({json:{mode:'LISTINGS',rows:1,operations:1,ids:['91'],replayed:false}});}
  return route.fulfill({json:{items:[],ok:true}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/housing/import');
 await page.getByLabel('File CSV UTF-8').setInputFiles({name:'qa.csv',mimeType:'text/csv',buffer:Buffer.from('name,address,lat,lng,transaction_type,property_type,area_m2,price_vnd,contact_name,phone,advertiser_role,description\nQA,QA,21.01354,105.52522,RENT,HOUSE,30,2000000,QA,0900000000,OWNER,QA')});
 await page.getByRole('button',{name:'Kiểm tra dữ liệu'}).click();
 const save=page.getByRole('button',{name:'Xác nhận nhập 1 hồ sơ'});
 await expect(save).toBeDisabled();await page.getByLabel(/Tôi đã xác minh vị trí/).check();await save.click();
 await expect.poll(()=>sent?.confirmed).toBe(true);await expect(page.getByRole('link',{name:'Xem kết quả'})).toHaveAttribute('href','/admin/contributions?housing=1');
});
