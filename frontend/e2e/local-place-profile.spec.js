import {test,expect} from '@playwright/test';
test('food detail displays recorded menu and known attributes without turning unknown price into zero',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const place={id:9422,name:'Quán ăn QA',slug:'quan-an-qa',status:'PUBLISHED',category:'Ăn uống',categorySlug:'an-uong',lat:21.015,lng:105.515,images:[],rating:0,reviews:0};
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/auth/refresh')return r.fulfill({status:401,json:{}});
  if(path==='/api/places/9422')return r.fulfill({json:place});
  if(path==='/api/places/9422/local-profile')return r.fulfill({json:{profile:{subtype:'rice',subtypeLabel:'Cơm',priceFromVnd:25000,priceToVnd:45000,attributes:{delivery:true,wifi:null},menu:[{name:'Cơm gà',group:'Món chính',priceVnd:35000},{name:'Món theo ngày',group:'Món chính',priceVnd:null}],sourceLabel:'Cơ sở cung cấp',observedOn:'2026-01-01'},attributeLabels:{delivery:'Giao hàng',wifi:'Wi-Fi'}}});
  return r.fulfill({json:{items:[],ok:true}});
 });
 await page.goto('/place/9422');
 const section=page.getByRole('region',{name:'Thông tin địa điểm chuyên sâu'});
 await expect(section.getByText('Cơm gà',{exact:true})).toBeVisible();
 await expect(section.getByText('35.000 đ',{exact:true})).toBeVisible();
 await expect(section.getByText('Chưa cập nhật giá',{exact:true})).toBeVisible();
 await expect(section.getByText('Giao hàng',{exact:true})).toBeVisible();
 await expect(section.getByText('Wi-Fi',{exact:true})).toHaveCount(0);
 await expect(section).toContainText('01/01/2026');
});
