import {test,expect} from '@playwright/test';
test.use({serviceWorkers:'block'});
test('AI place imports merge JSON files, preview, stage, review and upload authorized photo',async({page})=>{
 let staged=null,draft=null,preview=null,uploaded=0,photoRequest=null,queue=[];
 const first={name:'QA trường học',categorySlug:'truong-hoc',lat:21.015,lng:105.515,observedOn:'2026-01-01',sources:[{kind:'FIELD_SURVEY',permissionRef:'QA survey',fields:['name','coordinates']}],images:[]};
 const second={name:'QA quán ăn',categorySlug:'an-uong',lat:null,lng:null,sources:[],images:[]};
 const doc=places=>({schemaVersion:1,places});
 await page.route('**/api/**',r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname==='/api/auth/refresh')return r.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(u.pathname==='/api/admin/ai-place-imports/preview'){
   preview=r.request().postDataJSON();
   return r.fulfill({json:{validCount:preview.places.length,newCount:preview.places.length,rows:preview.places.map((p,index)=>({index,valid:true,name:p.name,issues:p.lat==null?['MISSING_COORDINATES']:[],matches:[]}))}});
  }
  if(u.pathname==='/api/admin/ai-place-imports'&&method==='POST'){
   staged=r.request().postDataJSON();queue=staged.places.map((data,i)=>({id:String(i+1),data,status:'REVIEW'}));
   return r.fulfill({json:{stagedCount:queue.length,rows:queue.map(x=>({id:x.id,status:'STAGED'}))}});
  }
  if(u.pathname==='/api/admin/ai-place-imports/1/draft'){
   draft=r.request().postDataJSON();queue[0]={...queue[0],reviewedData:draft.place,status:'DRAFT_CREATED',placeId:'999',placeStatus:'PENDING'};
   return r.fulfill({json:{id:'1',placeId:'999'}});
  }
  if(u.pathname==='/api/admin/ai-place-imports/1/photos'){
   uploaded++;photoRequest={type:r.request().headers()['content-type'],body:r.request().postDataBuffer()?.toString('utf8')};
   return r.fulfill({json:{count:1,placeId:'999'}});
  }
  if(u.pathname==='/api/admin/ai-place-imports')return r.fulfill({json:{items:queue,hasMore:false}});
  return r.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 const panel=page.getByRole('region',{name:'HOLA AI Data Import'});
 await panel.getByRole('button',{name:'Mở nhập JSON'}).click();
 await panel.getByLabel('Nội dung JSON',{exact:true}).fill(JSON.stringify(doc([first])));
 await panel.getByRole('button',{name:'Kiểm tra JSON',exact:true}).click();
 await expect(panel.getByText('1 hợp lệ · 1 hồ sơ mới')).toBeVisible();
 await panel.getByLabel('Chọn nhiều file JSON',{exact:true}).setInputFiles([
  {name:'school.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc([first])))},
  {name:'food.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc([second])))}
 ]);
 await expect(panel.getByText('Đã gộp 2 file, 2 hồ sơ.')).toBeVisible();
 await expect(panel.getByRole('button',{name:'Nhập vào hàng chờ'})).toBeDisabled();
 await panel.getByRole('button',{name:'Kiểm tra JSON',exact:true}).click();
 await expect(panel.getByText('2 hợp lệ · 2 hồ sơ mới')).toBeVisible();
 await expect(panel.getByText('Thiếu tọa độ',{exact:true})).toBeVisible();
 await panel.getByRole('button',{name:'Nhập vào hàng chờ'}).click();
 await expect.poll(()=>staged).toEqual(doc([first,second]));
 await expect(panel.getByText(/Đã lưu 2 hồ sơ/)).toBeVisible();
 let row=panel.locator('.ai-import-record').filter({hasText:first.name});
 await row.getByRole('button',{name:'Xem & bổ sung'}).click();
 await expect(row.getByRole('button',{name:'Tạo địa điểm chờ duyệt'})).toBeDisabled();
 await row.getByLabel(/Tôi đã kiểm tra thông tin/).check();
 await row.getByRole('button',{name:'Tạo địa điểm chờ duyệt'}).click();
 await expect.poll(()=>draft?.confirmed).toBe(true);
 expect(draft.place).toEqual(first);
 await expect(row.getByRole('link',{name:'Mở địa điểm #999'})).toHaveAttribute('href','/admin/places?place=999');
 await row.getByLabel('Chọn ảnh',{exact:true}).setInputFiles({name:'qa.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS3sAAAAASUVORK5CYII=','base64')});
 await expect(row.getByRole('button',{name:'Lưu 1 ảnh'})).toBeDisabled();
 const rightsSelect=row.getByRole('combobox',{name:'Quyền sử dụng',exact:true});
 await expect(rightsSelect).toBeVisible();
 await expect(rightsSelect).toBeEnabled();
 await rightsSelect.selectOption('SELF_CREATED');
 await expect(rightsSelect).toHaveValue('SELF_CREATED');
 await expect(row.getByRole('button',{name:'Lưu 1 ảnh'})).toBeDisabled();
 await row.getByLabel(/Căn cứ quyền/).fill('QA survey photo');
 await expect(row.getByRole('button',{name:'Lưu 1 ảnh'})).toBeEnabled();
 await row.getByRole('button',{name:'Lưu 1 ảnh'}).click();
 await expect(row.getByText('Đã lưu 1 ảnh vào hồ sơ.')).toBeVisible();
 expect(uploaded).toBe(1);
 expect(photoRequest.type).toMatch(/^multipart\/form-data;\s*boundary=/i);
 expect(photoRequest.body).toMatch(/name="rights"\r\n\r\nSELF_CREATED\r\n/);
 expect(photoRequest.body).toMatch(/name="permissionRef"\r\n\r\nQA survey photo\r\n/);
 expect(photoRequest.body).toContain('name="photos"; filename="qa.png"');
 expect(photoRequest.body).toContain('Content-Type: image/png');
});
