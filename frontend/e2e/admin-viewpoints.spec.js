import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
test.use({serviceWorkers:'block'});

test('Admin creates explicit draft, confirms rights and publishes then hides a native viewpoint',async({page})=>{
  const id='12345678-0000-4000-8000-123456789abc';
  let record=null,posted=null;
  await page.route('**/api/**',r=>{
    const u=new URL(r.request().url()),method=r.request().method();
    if(u.pathname==='/api/auth/refresh')return r.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
    if(u.pathname==='/api/admin/viewpoints'&&method==='GET')return r.fulfill({json:{items:record?[{...record,imageCount:record.images.length}]:[],hasMore:false}});
    if(u.pathname==='/api/admin/viewpoints'&&method==='POST'){
      posted=r.request().postDataJSON();
      record={...posted,id,status:'DRAFT',version:1,images:[]};
      return r.fulfill({json:record});
    }
    if(u.pathname==='/api/admin/viewpoints/'+id+'/images'&&method==='POST'){
      record={...record,version:2,images:[{id:'12345678-0000-4000-8000-123456789abd'}]};
      return r.fulfill({json:record});
    }
    if(u.pathname.includes('/images/'))return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4u8AAAAASUVORK5CYII=','base64')});
    if(u.pathname==='/api/admin/viewpoints/'+id+'/status'){
      const action=r.request().postDataJSON();expect(action.confirmed).toBe(true);expect(action.version).toBe(record.version);
      record={...record,status:action.status,version:record.version+1};
      return r.fulfill({json:record});
    }
    return r.fulfill({json:{items:[],ok:true}});
  });
  page.on('dialog',d=>d.accept());
  await page.route('**/maps/*.pmtiles*',r=>r.abort());
  await page.route('**/styles/liberty',r=>r.fulfill({json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e8e8dc'}}]}}));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/viewpoints');
  await page.getByRole('button',{name:'Thêm góc nhìn'}).click();
  await page.getByLabel('Tên góc nhìn').fill('Hồ Tân Xã QA');
  await page.getByLabel('Tác giả / nguồn ghi công').fill('HOLA QA');
  await page.getByLabel('Căn cứ quyền sử dụng toàn bộ ảnh', {exact:false}).fill('Ảnh tự chụp');
  // The standalone picker stylesheet can remain loaded after visiting /picker.
  await page.addStyleTag({content:readFileSync(new URL('../src/location-picker-embed.css',import.meta.url),'utf8')});
  await page.getByRole('button',{name:'Chọn vị trí trên bản đồ'}).click();
  const stage=page.locator('.viewpoints-admin .location-picker-stage');
  await expect(stage).toBeVisible();
  await stage.scrollIntoViewIfNeeded();
  expect((await stage.boundingBox()).height).toBeGreaterThanOrEqual(310);
  const canvas=stage.locator('canvas');
  await expect(canvas).toBeVisible({timeout:15000});
  await expect(page.getByLabel('Vĩ độ')).toHaveValue('');
  await expect(page.getByLabel('Kinh độ')).toHaveValue('');
  const box=await canvas.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(300);
  await page.mouse.move(box.x+box.width*0.45,box.y+box.height*0.55);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*0.65,box.y+box.height*0.55,{steps:12});
  await page.mouse.up();
  await expect(page.getByLabel('Vĩ độ')).not.toHaveValue('');
  await expect(page.getByLabel('Kinh độ')).not.toHaveValue('');
  await page.getByRole('button',{name:'Đóng bản đồ'}).click();
  await page.getByLabel('Vĩ độ').fill('21.015');
  await page.getByLabel('Kinh độ').fill('105.515');
  await page.getByRole('button',{name:'Lưu bản nháp'}).click();
  await expect.poll(()=>record?.status).toEqual('DRAFT');
  expect(posted.lat).toBe(21.015);
  await expect(page.getByRole('button',{name:'Xuất bản góc nhìn'})).toBeDisabled();
  await expect(page.getByText('Chọn ảnh JPG, PNG, WebP (tối đa 20 MB/ảnh)')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({name:'too-large.png',mimeType:'image/png',buffer:Buffer.alloc(20*1024*1024+1)});
  await expect(page.getByRole('alert')).toContainText('20 MB');
  await expect(page.getByRole('button',{name:/^Tải.*ảnh$/})).toBeDisabled();
  await page.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4u8AAAAASUVORK5CYII=','base64')});
  await page.getByRole('button',{name:'Tải 1 ảnh'}).click();
  await expect(page.getByRole('checkbox',{name:'Tôi xác nhận có quyền công bố tất cả ảnh và nội dung.'})).toBeEnabled();
  await expect(page.getByRole('button',{name:'Xuất bản góc nhìn'})).toBeDisabled();
  await page.getByRole('checkbox',{name:'Tôi xác nhận có quyền công bố tất cả ảnh và nội dung.'}).check();
  await page.getByRole('button',{name:'Xuất bản góc nhìn'}).click();
  await expect(page.getByRole('link',{name:'Mở góc nhìn công khai'})).toHaveAttribute('href','/halo?spot=native-'+id);
  await expect(page.getByRole('button',{name:'Lưu thay đổi'})).toBeDisabled();
  await page.getByRole('button',{name:'Ẩn góc nhìn'}).click();
  await expect.poll(()=>record?.status).toEqual('HIDDEN');
  await expect(page.getByRole('button',{name:'Lưu thay đổi'})).toBeEnabled();
});
