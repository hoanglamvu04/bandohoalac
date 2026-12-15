import {test,expect} from '@playwright/test';
test.use({serviceWorkers:'block'});
test('AI V2 compares without overwriting, rolls back, batches pending records and shows history',async({page})=>{
 const p={name:'QA trường A',categorySlug:'truong-hoc',lat:21.015,lng:105.515,address:'Địa chỉ mới',description:'Mô tả mới',observedOn:'2026-01-01',sources:[{kind:'FIELD_SURVEY',permissionRef:'QA survey',fields:['name','coordinates','address','description']}]};
 const q={name:'QA trường B',categorySlug:'truong-hoc',lat:21.016,lng:105.516};
 const m={name:'QA chưa tọa độ',lat:null,lng:null};
 let queue=[{id:'1',status:'REVIEW',data:p},{id:'2',status:'REVIEW',data:q},{id:'3',status:'REVIEW',data:m}],enrich=null,undo=0,batch=null;
 const version='a'.repeat(64);
 await page.route('**/api/**',r=>{
  const u=new URL(r.request().url());
  if(u.pathname==='/api/auth/refresh')return r.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(u.pathname==='/api/admin/ai-place-imports/1/review')return r.fulfill({json:{issues:['POSSIBLE_DUPLICATE'],matches:[{kind:'PLACE',id:'99',name:p.name,status:'PUBLISHED',distanceMeters:12}],targets:[{placeId:'99',name:p.name,categorySlug:p.categorySlug,status:'PUBLISHED',distanceMeters:12,eligible:true,version,fields:[{key:'address',oldValue:null,newValue:p.address,state:'FILL'},{key:'description',oldValue:'Mô tả cũ',newValue:p.description,state:'CONFLICT'}]}]}});
  if(u.pathname==='/api/admin/ai-place-imports/1/enrich'){enrich=r.request().postDataJSON();queue[0]={...queue[0],status:'ENRICHED',enrichedPlaceId:'99',enrichedFields:['address']};return r.fulfill({json:{id:'1',status:'ENRICHED'}});}
  if(u.pathname==='/api/admin/ai-place-imports/1/rollback'){undo++;queue[0]={...queue[0],status:'ROLLED_BACK'};return r.fulfill({json:{id:'1',status:'ROLLED_BACK'}});}
  if(u.pathname==='/api/admin/ai-place-imports/batch-preview')return r.fulfill({json:{eligibleCount:1,rows:[{id:'2',name:q.name,eligible:true,version,issues:[]},{id:'3',name:m.name,eligible:false,issues:['MISSING_COORDINATES']}]}});
  if(u.pathname==='/api/admin/ai-place-imports/batch-draft'){batch=r.request().postDataJSON();queue[1]={...queue[1],status:'DRAFT_CREATED',placeId:'100',placeStatus:'PENDING'};return r.fulfill({json:{createdCount:1,skippedCount:0,rows:[{id:'2',name:q.name,status:'DRAFT_CREATED',placeId:'100'}]}});}
  if(u.pathname==='/api/admin/ai-place-imports/history')return r.fulfill({json:{items:[{id:'1',action:'AI_POI_ENRICH_UNDO',intakeId:'1',actorName:'Admin QA',createdAt:'2026-01-01T00:00:00Z',details:{placeId:'99',fields:['address']}}],hasMore:false}});
  if(u.pathname==='/api/admin/ai-place-imports')return r.fulfill({json:{items:queue,hasMore:false}});
  return r.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 const panel=page.getByRole('region',{name:'HOLA AI Data Import'});
 await panel.getByRole('button',{name:'Mở nhập JSON'}).click();
 const row=panel.locator('.ai-import-record').filter({hasText:p.name});
 await row.getByRole('button',{name:'Xem & bổ sung'}).click();
 await row.getByRole('button',{name:'Kiểm tra lại hồ sơ'}).click();
 const comparison=row.getByRole('region',{name:'So sánh dữ liệu địa điểm'});
 await expect(comparison.getByText('Mô tả cũ')).toBeVisible();
 await expect(comparison.getByRole('checkbox',{name:'Mô tả',exact:true})).toBeDisabled();
 await comparison.getByRole('checkbox',{name:'Địa chỉ',exact:true}).check();
 await expect(comparison.getByRole('button',{name:'Bổ sung trường đã chọn (1)'})).toBeDisabled();
 await row.getByLabel(/Tôi đã kiểm tra thông tin/).check();
 await comparison.getByRole('button',{name:'Bổ sung trường đã chọn (1)'}).click();
 await expect.poll(()=>enrich?.fields).toEqual(['address']);expect(enrich.version).toBe(version);
 await row.getByRole('button',{name:'Hoàn tác bổ sung'}).click();
 await expect.poll(()=>undo).toBe(1);
 await expect(row.getByText(/Đã hoàn tác bổ sung/)).toBeVisible();
 const missing=panel.locator('.ai-import-record').filter({hasText:m.name});
 await missing.getByRole('button',{name:'Xem & bổ sung'}).click();
 await missing.getByRole('button',{name:'Xem trước vị trí'}).click();
 await expect(missing.getByText(/Không tạo vị trí mặc định/)).toBeVisible();
 const bulk=panel.getByRole('region',{name:'Duyệt nhóm AI'});
 await bulk.getByRole('button',{name:'Mở duyệt nhóm'}).click();
 await bulk.getByRole('checkbox',{name:q.name+' #2',exact:true}).check();
 await bulk.getByRole('checkbox',{name:m.name+' #3',exact:true}).check();
 await bulk.getByRole('button',{name:'Kiểm tra nhóm (2)'}).click();
 await expect(bulk.getByText('1/2 hồ sơ đủ điều kiện tạo PENDING')).toBeVisible();
 await expect(bulk.getByRole('button',{name:'Tạo nhóm chờ duyệt (1)'})).toBeDisabled();
 await bulk.getByLabel(/Tôi đã kiểm tra từng hồ sơ/).check();
 await bulk.getByRole('button',{name:'Tạo nhóm chờ duyệt (1)'}).click();
 await expect.poll(()=>batch?.items).toEqual([{id:'2',version}]);
 await expect(bulk.getByText(/Đã tạo 1 · Bỏ qua 0/)).toBeVisible();
 await bulk.getByRole('button',{name:'Làm mới hàng chờ'}).click();
 await panel.getByRole('button',{name:'Xem lịch sử'}).click();
 await expect(panel.getByRole('region',{name:'Lịch sử nhập AI'}).getByText('Hoàn tác bổ sung',{exact:true})).toBeVisible();
 await panel.getByText('Hướng dẫn nhân sự & prompt ChatGPT',{exact:true}).click();
 await expect(panel.getByLabel('Prompt nhập liệu HOLA Maps')).toContainText('schemaVersion');
});
