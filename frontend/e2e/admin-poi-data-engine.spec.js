import {test,expect} from '@playwright/test';

test('Admin can audit coverage and scan/filter OSM candidates without publishing',async({page})=>{
 let scanned=null,filter=null,approval=0;
 const osm={id:'81',source:'OSM',externalId:'node/1234',name:'Chợ QA',basicCategory:'amenity=marketplace',mappedCategorySlug:'sieu-thi',address:'Hòa Lạc',lat:21.02,lng:105.51,confidence:null,importStatus:'REVIEW'};
 const stats={new:0,review:1,duplicates:0,approved:0,readyHighConfidence:0};
 const zones=['Yên Xuân','Hòa Lạc','Yên Bài','Đoài Phương','Thạch Thất','Hạ Bằng','Tây Phương','Kiều Phú','Phú Cát'].map((name,i)=>({id:String(i),name,published:i===1?2:0,pending:i===1?1:0,duplicates:0,zeroPriorityCategories:i===1?[]:['sieu-thi']}));
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url()),method=route.request().method();
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/categories')return route.fulfill({json:{items:[{slug:'sieu-thi',name:'Siêu thị & cửa hàng'}]}});
  if(url.pathname==='/api/admin/place-imports/coverage')return route.fulfill({json:{zones,totals:{published:2,pending:1,duplicates:0},generatedAt:'2026-12-04T00:00:00Z',warning:'Vùng phục vụ gần đúng'}});
  if(url.pathname==='/api/admin/place-imports/runs')return route.fulfill({json:{items:scanned?[{id:'5',source:'OSM',status:'SUCCESS',scanMode:'STAGING',review:1}]:[]}});
  if(url.pathname==='/api/admin/place-imports/scan'&&method==='POST'){scanned=route.request().postDataJSON();return route.fulfill({status:202,json:{run:{id:'5',source:'OSM',status:'QUEUED',scanMode:'STAGING'}}});}
  if(url.pathname==='/api/admin/place-imports'){
   filter=url.searchParams.get('source');
   return route.fulfill({json:{items:filter==='OSM'?[osm]:[],stats:filter==='OSM'?stats:{...stats,review:0}}});
  }
  if(url.pathname.endsWith('/approve')||url.pathname.endsWith('/approve-high-confidence'))approval++;
  return route.fulfill({json:{items:[],ok:true}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 await page.getByRole('button',{name:'Kiểm toán 9 vùng'}).click();
 await expect(page.locator('.admin-poi-table tbody tr')).toHaveCount(9);
 await expect(page.locator('.admin-poi-summary')).toContainText('2 POI công khai');
 await page.getByRole('button',{name:'Quét OSM',exact:true}).click();
 await expect.poll(()=>scanned).toEqual({source:'OSM',mode:'STAGING'});
 await expect(page.getByLabel('Nguồn dữ liệu')).toHaveValue('OSM');
 await expect.poll(()=>filter).toBe('OSM');
 const row=page.locator('.admin-import-row').filter({hasText:'Chợ QA'});
 await expect(row).toBeVisible();
 await expect(row.getByRole('link',{name:'Đối chiếu nguồn OSM'})).toHaveAttribute('href','https://www.openstreetmap.org/node/1234');
 await expect(row.getByRole('button',{name:'Chờ ODbL'})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Duyệt Overture ≥ 80%'})).toBeDisabled();
 expect(approval).toBe(0);
});


test('Admin gets coverage-driven discovery plan and ephemeral source links',async({page})=>{
 let search=null;
 const tasks=[{id:'hoa-lac:sieu-thi:0',zoneId:'hoa-lac',zoneName:'Hòa Lạc',categorySlug:'sieu-thi',categoryLabel:'Chợ, siêu thị',term:'chợ',query:'chợ "Hòa Lạc" Hà Nội',published:0,pending:0,priority:'GAP'}];
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/place-imports/discovery')return route.fulfill({json:{tasks,zones:[{id:'hoa-lac',name:'Hòa Lạc'}],categories:[{slug:'sieu-thi',label:'Chợ, siêu thị'}],provider:{enabled:true},licensedFeeds:{configured:false,sources:[]},warning:'Chỉ số độ phủ'}});
  if(url.pathname==='/api/admin/place-imports/discovery/search'){search=route.request().postDataJSON();return route.fulfill({json:{task:{id:tasks[0].id,query:tasks[0].query},links:[{url:'https://example.invalid/market',domain:'example.invalid'}],ephemeral:true}});}
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 await page.goto('/admin/place-imports');
 const panel=page.getByTestId('poi-discovery-panel');
 await panel.getByRole('button',{name:'Lập kế hoạch tìm nguồn'}).click();
 await expect(panel.getByRole('row').filter({hasText:'Chưa có POI công khai'})).toBeVisible();
 await panel.getByRole('button',{name:'Tìm nguồn',exact:true}).click();
 await expect.poll(()=>search).toEqual({taskId:'hoa-lac:sieu-thi:0'});
 await expect(panel.getByRole('link',{name:'https://example.invalid/market'})).toHaveAttribute('href','https://example.invalid/market');
 await expect(panel.getByText('Chưa cấu hình danh mục nguồn được cấp quyền.')).toBeVisible();
});


test('Admin configures Brave from POI shortcut, pauses, resumes and removes saved key',async({page})=>{
 const secret='qa-brave-ui-only-123456';
 const base={provider:'BRAVE_SEARCH',label:'Brave Search API',description:'Tìm nguồn địa điểm',configured:false,enabled:false,status:'NOT_CONFIGURED',source:null,masked:null};
 let provider={...base},saved=null,tests=0,states=[];
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url()),method=route.request().method();
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/integrations')return route.fulfill({json:{items:[provider]}});
  if(url.pathname==='/api/admin/integrations/BRAVE_SEARCH/test'){
   tests++;assertDraft(route.request().postDataJSON());
   return route.fulfill({json:{ok:true,provider:'BRAVE_SEARCH',source:'DRAFT',message:'Kết nối Brave Search thành công.'}});
  }
  if(url.pathname==='/api/admin/integrations/BRAVE_SEARCH'&&method==='PUT'){
   saved=route.request().postDataJSON();provider={...base,configured:true,enabled:true,source:'ADMIN_DB',status:'ACTIVE',masked:'••••••••3456',lastTestStatus:'SUCCESS'};
   return route.fulfill({json:{ok:true,item:provider}});
  }
  if(url.pathname==='/api/admin/integrations/brave-search/status'&&method==='PATCH'){
   const {enabled}=route.request().postDataJSON();states.push(enabled);provider={...provider,enabled,status:enabled?'ACTIVE':'DISABLED'};
   return route.fulfill({json:{ok:true,item:provider}});
  }
  if(url.pathname==='/api/admin/integrations/BRAVE_SEARCH'&&method==='DELETE'){
   provider={...base};return route.fulfill({json:{ok:true,item:provider}});
  }
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:0},settings:{}}});
 });
 function assertDraft(body){expect(body).toEqual({secret});}
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 await page.getByRole('link',{name:'Cấu hình API key Brave Search trong Admin'}).click();
 await expect(page).toHaveURL(/\/admin\/developer-api\?tab=integrations/);
 const card=page.locator('.integration-provider-card').filter({has:page.getByRole('heading',{name:'Brave Search API'})});
 const input=card.getByLabel('API key mới');
 await expect(input).toHaveAttribute('type','password');
 await input.fill(secret);
 await card.getByRole('button',{name:'Kiểm tra',exact:true}).click();
 await expect.poll(()=>tests).toBe(1);
 await card.getByRole('button',{name:'Kiểm tra, lưu & bật'}).click();
 await expect.poll(()=>saved).toEqual({secret});
 await expect(input).toHaveValue('');
 await expect(card.getByText('••••••••3456')).toBeVisible();
 await expect(card).toContainText('ĐÃ KẾT NỐI');
 await card.getByRole('button',{name:'Tạm dừng',exact:true}).click();
 await expect(card).toContainText('ĐÃ TẠM DỪNG');
 await expect(card.getByRole('button',{name:'Kiểm tra',exact:true})).toBeDisabled();
 await card.getByRole('button',{name:'Bật lại',exact:true}).click();
 await expect(card).toContainText('ĐÃ KẾT NỐI');
 expect(states).toEqual([false,true]);
 await card.getByRole('button',{name:'Xóa secret Admin'}).click();
 await expect(card).toContainText('CHƯA CẤU HÌNH');
 await expect(card.locator('code')).toHaveCount(0);
});


test('bulk approval exposes actionable error details instead of silent zero',async({page})=>{
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/place-imports/approve-high-confidence')return route.fulfill({json:{requested:2,approvedCount:0,skippedCount:1,failedCount:1,duplicateCount:1,reasons:[{reasonCode:'DUPLICATE',message:'Nghi trùng địa điểm đã có',count:1},{reasonCode:'DATABASE_ERROR',message:'Lỗi xử lý database (23514)',count:1}],failed:[{id:'88',error:'Lỗi xử lý database (23514)'}]}});
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:2}}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 await page.getByRole('button',{name:'Duyệt Overture ≥ 80%'}).click();
 const report=page.getByRole('status',{name:'Kết quả duyệt hàng loạt'});
 await expect(report).toContainText('Đã chọn 2 · Đã duyệt 0 · Bỏ qua 1 · Lỗi 1');
 await expect(report).toContainText('Lỗi xử lý database (23514): 1');
 await report.getByText('Chi tiết lỗi hồ sơ (1)').click();
 await expect(report).toContainText('#88');
});


test('Admin explicitly selects alternate OSM provider, never automatically changes endpoint',async({page})=>{
 let scan=null;
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/place-imports/scan'){
   scan=route.request().postDataJSON();
   return route.fulfill({status:202,json:{run:{id:'91',source:'OSM',provider:'PRIVATE_COFFEE',status:'QUEUED'}}});
  }
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 const select=page.getByLabel('Máy chủ quét OSM');
 await expect(select).toHaveValue('FOSSGIS');
 await select.selectOption('PRIVATE_COFFEE');
 await page.getByRole('button',{name:'Quét OSM',exact:true}).click();
 await expect.poll(()=>scan).toEqual({source:'OSM',mode:'STAGING',provider:'PRIVATE_COFFEE'});
});


test('coverage quality cell opens the matching pending review filters',async({page})=>{
 let filters;
 const quality={pendingMissingAddress:3,pendingMissingCategory:1,pendingStale:2,pendingClosed:0,publishedMissingAddress:1,publishedMissingHours:4};
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/place-imports/coverage')return route.fulfill({json:{generatedAt:'2026-12-10T00:00:00Z',totals:{published:5,pending:7,duplicates:0},zones:[{id:'hoa-lac',name:'Hòa Lạc',published:5,pending:7,duplicates:0,zeroPriorityCategories:[],quality}],quality,qualityBySource:{OSM:quality},qualityNote:'Không phải tổng hồ sơ',warning:'Vùng phục vụ'}});
  if(url.pathname==='/api/admin/place-imports')filters=Object.fromEntries(url.searchParams);
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 await page.goto('/admin/place-imports');
 await page.getByRole('button',{name:'Kiểm toán 9 vùng'}).click();
 await expect(page.locator('.admin-poi-quality')).toContainText('4 thiếu giờ mở cửa');
 await page.locator('.admin-poi-quality tbody tr').filter({hasText:'Hòa Lạc'}).getByRole('button',{name:'3',exact:true}).click();
 await expect(page.getByLabel('Chất lượng hồ sơ')).toHaveValue('MISSING_ADDRESS');
 await expect(page.getByLabel('Vùng kiểm toán')).toHaveValue('hoa-lac');
 await expect.poll(()=>filters?.quality).toBe('MISSING_ADDRESS');
 await expect.poll(()=>filters?.zoneId).toBe('hoa-lac');
 await expect.poll(()=>filters?.source).toBe('ALL');
});


test('Admin registers paused authorized website, enables it, scans one source and sees skipped counts',async({page})=>{
 const id='admin-'+'b'.repeat(32);
 let sources=[],scan=null,payload=null;
 const response=()=>({allowedHosts:['example.org'],operatorSources:[],sources,configured:sources.some(s=>s.active),scheduleEnabled:false,maxRegistered:10,maxActive:5,maxPages:10});
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url()),method=route.request().method();
  if(url.pathname==='/api/auth/refresh')return route.fulfill({json:{token:'qa-admin',user:{id:22,name:'Admin QA',role:'ADMIN',security:{adminTwoFactorSetupRequired:false}}}});
  if(url.pathname==='/api/admin/place-imports/sources'){
   if(method==='POST'){payload=route.request().postDataJSON();sources=[{id,name:payload.name,permissionRef:payload.permissionRef,pages:payload.pages,host:'example.org',hostAllowed:true,enabled:false,active:false,pageCount:1}];}
   return route.fulfill({json:response()});
  }
  if(url.pathname==='/api/admin/place-imports/sources/'+id+'/status'){
   const {enabled}=route.request().postDataJSON();sources=sources.map(s=>({...s,enabled,active:enabled}));return route.fulfill({json:response()});
  }
  if(url.pathname==='/api/admin/place-imports/scan'){
   scan=route.request().postDataJSON();return route.fulfill({status:202,json:{run:{id:'99',source:'LICENSED_FEED',feedScope:id,status:'QUEUED'}}});
  }
  if(url.pathname==='/api/admin/place-imports/runs')return route.fulfill({json:{items:scan?[{id:'99',source:'LICENSED_FEED',status:'SUCCESS',feedScope:id,received:3,skipped:2,review:1,feedDiagnostics:{missingCoordinates:1,outsideCoverage:1}}]:[]}});
  return route.fulfill({json:{items:[],stats:{readyHighConfidence:0}}});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin/place-imports');
 const panel=page.getByTestId('poi-source-registry');
 await panel.getByRole('button',{name:'Mở quản lý nguồn'}).click();
 await panel.getByLabel('Tên nguồn',{exact:true}).fill('QA danh mục');
 await panel.getByLabel('Mã hồ sơ cấp quyền').fill('QA-123');
 await panel.getByLabel('Trang HTTPS được cấp quyền').fill('https://example.org/shop');
 await expect(panel.getByRole('button',{name:'Đăng ký nguồn (tạm dừng)'})).toBeDisabled();
 for(const label of ['Đã có quyền thu thập các trang này','Đã có quyền lưu dữ liệu vào hàng chờ','Đã kiểm tra robots.txt và điều khoản'])await panel.getByLabel(label).check();
 await panel.getByRole('button',{name:'Đăng ký nguồn (tạm dừng)'}).click();
 await expect(panel.getByRole('button',{name:'Quét nguồn này'})).toBeDisabled();
 expect(payload.pages).toEqual(['https://example.org/shop']);
 await panel.getByRole('button',{name:'Bật nguồn'}).click();
 await panel.getByRole('button',{name:'Quét nguồn này'}).click();
 await expect.poll(()=>scan).toEqual({source:'LICENSED_FEED',mode:'STAGING',sourceId:id});
 await expect(page.locator('.admin-poi-feed-diagnostics')).toContainText('Thiếu tọa độ: 1',{timeout:15000});
});
