import {lazy,Suspense,useState} from 'react';
import {isInsideServiceCoverage} from '../../mapConfig.js';
const LocationPicker=lazy(()=>import('../../components/LocationPicker.jsx'));
const categories={'an-uong':'Ăn uống',cafe:'Cà phê','sieu-thi':'Siêu thị & cửa hàng','truong-hoc':'Trường học','y-te':'Y tế','co-quan':'Cơ quan','ngan-hang-atm':'Ngân hàng & ATM','nhien-lieu-sac':'Nhiên liệu & sạc','giao-thong':'Giao thông','dich-vu':'Dịch vụ','the-thao':'Thể thao','check-in':'Check-in','trai-nghiem':'Trải nghiệm','khu-du-lich':'Khu du lịch',villa:'Villa',homestay:'Homestay'};
const subtypes={'an-uong':'rice,pho,bun,hotpot,grill,snack,banhmi,restaurant,other',cafe:'coffee,milk_tea,garden,work,dessert,other','sieu-thi':'market,supermarket,grocery,convenience,clothing,other','y-te':'pharmacy,clinic,dental,hospital,health_station,other','dich-vu':'laundry,motorbike,hair,copy,building_supply,other','the-thao':'gym,football,badminton,pickleball,swimming,other','truong-hoc':'preschool,school,university,training,other','trai-nghiem':'billiards,karaoke,gaming,museum,camping,other'};
export const evidenceLabels={name:'Tên địa điểm',coordinates:'Tọa độ',address:'Địa chỉ',commune:'Xã',phone:'Điện thoại cơ sở',website:'Website',facebook:'Facebook',openingHours:'Giờ mở cửa',description:'Mô tả',priceLevel:'Mức giá',localProfile:'Hồ sơ chuyên sâu'};
const kinds={REFERENCE_ONLY:'Chỉ tham khảo',FIELD_SURVEY:'Khảo sát thực tế',BUSINESS_PROVIDED:'Cơ sở cung cấp',AUTHORIZED_PUBLIC_SOURCE:'Nguồn công khai được phép sử dụng'};
const limits={name:160,address:300,commune:120,phone:30,website:2000,facebook:2000,openingHours:120,description:2000,priceLevel:120,referenceUrl:2000};
export function editablePlace(p){
 return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(limits).concat(['categorySlug','subtype','observedOn']).every(k=>p[k]==null||typeof p[k]==='string')&&['lat','lng'].every(k=>p[k]==null||typeof p[k]==='number')&&(p.sources==null||(Array.isArray(p.sources)&&p.sources.every(s=>s&&typeof s==='object'&&!Array.isArray(s)&&['kind','url','permissionRef'].every(k=>s[k]==null||typeof s[k]==='string')&&(s.fields==null||(Array.isArray(s.fields)&&s.fields.every(k=>typeof k==='string'))))))&&(p.localProfile==null||(typeof p.localProfile==='object'&&!Array.isArray(p.localProfile)));
}
export function localIssues(p){
 if(!editablePlace(p))return ['JSON hồ sơ chưa hợp lệ'];
 const issues=[];
 if(typeof p.name!=='string'||p.name.trim().length<2)issues.push('Thiếu tên địa điểm');
 if(!p.categorySlug||!Object.hasOwn(categories,p.categorySlug))issues.push('Thiếu hoặc sai danh mục');
 if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))issues.push('Thiếu tọa độ');
 else if(!isInsideServiceCoverage(p.lng,p.lat))issues.push('Ngoài vùng phục vụ');
 if(!p.observedOn)issues.push('Thiếu ngày ghi nhận');
 else if(!/^\d{4}-\d{2}-\d{2}$/.test(p.observedOn))issues.push('Ngày ghi nhận chưa hợp lệ');
 const sourceList=p.sources||[];
 if(sourceList.some(s=>!Object.hasOwn(kinds,s.kind)))issues.push('Loại nguồn chưa hợp lệ');
 if(sourceList.some(s=>s.kind!=='REFERENCE_ONLY'&&(!s.permissionRef?.trim()||!s.fields?.length||(s.kind==='AUTHORIZED_PUBLIC_SOURCE'&&!s.url))))issues.push('Nguồn xác nhận cần căn cứ, trường dữ liệu và URL nếu là nguồn công khai');
 const covered=new Set((Array.isArray(p.sources)?p.sources:[]).filter(s=>s&&s.kind!=='REFERENCE_ONLY'&&s.permissionRef?.trim()).flatMap(s=>s.fields||[]));
 const required=['name','coordinates',...Object.keys(evidenceLabels).filter(k=>!['name','coordinates'].includes(k)&&p[k]!=null&&p[k]!=='')];
 const missing=required.filter(k=>!covered.has(k));
 if(missing.length)issues.push('Thiếu nguồn xác nhận: '+missing.map(k=>evidenceLabels[k]).join(', '));
 return issues;
}
function coordinatePair(raw){
 const m=raw.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/);
 if(!m)return null;
 const lat=Number(m[1]),lng=Number(m[2]);
 return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
}
export default function AiPlaceEditor({place:p,onChange,busy}){
 const [pair,setPair]=useState(''),[pairError,setPairError]=useState(''),[map,setMap]=useState(false),[candidate,setCandidate]=useState(null);
 
 if(!editablePlace(p))return <p role="alert">JSON nâng cao có trường sai kiểu dữ liệu. Hãy sửa lại hoặc khôi phục bản đã lưu.</p>;
 const update=(patch)=>onChange({...p,...patch});
 const sources=Array.isArray(p.sources)?p.sources:[];
 const setSource=(i,patch)=>update({sources:sources.map((s,j)=>j===i?{...s,...patch}:s)});
 function setPoint(point){update(point);}
 function changeCoord(key,value){
  const n=value.trim()===''?null:Number(value);
  if(n===null||Number.isFinite(n))update({[key]:n});
 }
 function applyPair(){const point=coordinatePair(pair);if(!point){setPairError('Nhập đúng vĩ độ, kinh độ dạng số, ví dụ 21.015, 105.515.');return;}setPairError('');setPoint(point);}
 const input=(k,title)=> <label key={k}>{title}<input disabled={busy} value={p[k]??''} maxLength={limits[k]} onChange={e=>update({[k]:e.target.value||null})}/></label>;
 return <div className="ai-v3-editor">
  <div className="ai-v3-grid">{input('name','Tên địa điểm')}
   <label>Danh mục<select disabled={busy} value={p.categorySlug||''} onChange={e=>{if(p.localProfile&&!window.confirm('Đổi danh mục sẽ bỏ hồ sơ chuyên sâu đang chỉnh. Tiếp tục?'))return;update({categorySlug:e.target.value||null,subtype:null,localProfile:null});}}><option value="">Chọn danh mục</option>{Object.entries(categories).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
   <label>Danh mục con<select disabled={busy} value={p.subtype||''} onChange={e=>{if(p.localProfile&&!window.confirm('Đổi danh mục con sẽ bỏ hồ sơ chuyên sâu đang chỉnh. Tiếp tục?'))return;update({subtype:e.target.value||null,localProfile:null});}}><option value="">Chưa xác định</option>{(subtypes[p.categorySlug]||'').split(',').filter(Boolean).map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   {input('address','Địa chỉ')}{input('commune','Xã')}
   <label>Ngày ghi nhận<input type="date" disabled={busy} value={p.observedOn||''} onChange={e=>{const date=e.target.value||null;update({observedOn:date,...(p.localProfile?{localProfile:{...p.localProfile,observedOn:date}}:{})});}}/></label>
  </div>
  <section className="ai-review-box"><h4>Vị trí địa điểm</h4><div className="ai-v3-grid">
   <label>Vĩ độ<input type="number" step="any" disabled={busy} value={p.lat??''} onChange={e=>changeCoord('lat',e.target.value)}/></label>
   <label>Kinh độ<input type="number" step="any" disabled={busy} value={p.lng??''} onChange={e=>changeCoord('lng',e.target.value)}/></label>
  </div><label>Dán cặp tọa độ (vĩ độ, kinh độ)<input disabled={busy} value={pair} onChange={e=>setPair(e.target.value)} placeholder="21.015, 105.515"/></label>
  {pairError&&<p role="alert">{pairError}</p>}
  <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={busy||!pair.trim()} onClick={applyPair}>Áp dụng tọa độ</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>{setMap(v=>!v);setCandidate(Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&isInsideServiceCoverage(p.lng,p.lat)?{lat:p.lat,lng:p.lng}:null);}}>{map?'Đóng chọn vị trí':'Chọn vị trí trên bản đồ'}</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>setPoint({lat:null,lng:null})}>Xóa tọa độ</button></div>
  {map&&<div className="ai-review-map"><p>Di chuyển bản đồ đến đúng vị trí thực tế, sau đó xác nhận. Tâm mặc định không được tự lưu.</p><Suspense fallback={<p>Đang tải bản đồ…</p>}><LocationPicker lat={candidate?.lat??p.lat} lng={candidate?.lng??p.lng} onChange={v=>{if(!v.initial&&Number.isFinite(v.lat)&&Number.isFinite(v.lng)&&isInsideServiceCoverage(v.lng,v.lat))setCandidate({lat:v.lat,lng:v.lng});}}/></Suspense><button type="button" className="secondary-action" disabled={busy||!candidate} onClick={()=>{setPoint(candidate);setMap(false);setCandidate(null);}}>Dùng vị trí đã chọn</button></div>}
  </section>
  <details><summary>Thông tin bổ sung</summary><div className="ai-v3-grid">{input('phone','Điện thoại cơ sở')}{input('website','Website')}{input('facebook','Facebook')}{input('openingHours','Giờ mở cửa')}{input('priceLevel','Mức giá')}{input('referenceUrl','Link tham khảo')}<label>Mô tả<textarea disabled={busy} rows={3} maxLength={2000} value={p.description||''} onChange={e=>update({description:e.target.value||null})}/></label></div></details>
  <section className="ai-review-box"><h4>Nguồn xác nhận thông tin</h4><p>Nguồn tham khảo không xác nhận dữ liệu. Chỉ chọn trường thực sự được nguồn xác minh; không tự tạo mã căn cứ.</p>
   {sources.map((s,i)=><div className="ai-v3-source" key={i}><label>Loại nguồn {i+1}<select disabled={busy} value={s.kind||'REFERENCE_ONLY'} onChange={e=>setSource(i,{kind:e.target.value,permissionRef:null,fields:[]})}>{Object.entries(kinds).map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label>
    <label>URL nguồn<input disabled={busy} value={s.url||''} maxLength={2000} onChange={e=>setSource(i,{url:e.target.value||null})}/></label>
    {s.kind!=='REFERENCE_ONLY'&&<><label>Căn cứ sử dụng<input disabled={busy} maxLength={240} value={s.permissionRef||''} onChange={e=>setSource(i,{permissionRef:e.target.value||null})} placeholder="Mã phiếu khảo sát hoặc căn cứ thật"/></label><div className="ai-v3-fields">{Object.entries(evidenceLabels).map(([k,t])=><label key={k} className="ai-import-check"><input type="checkbox" disabled={busy} checked={(s.fields||[]).includes(k)} onChange={e=>setSource(i,{fields:e.target.checked?[...(s.fields||[]),k]:(s.fields||[]).filter(v=>v!==k)})}/>{t}</label>)}</div></>}
    <button type="button" className="secondary-action" disabled={busy} onClick={()=>update({sources:sources.filter((_,j)=>j!==i)})}>Xóa nguồn {i+1}</button></div>)}
   <button type="button" className="secondary-action" disabled={busy||sources.length>=8} onClick={()=>update({sources:[...sources,{kind:'REFERENCE_ONLY',url:null,permissionRef:null,fields:[]}]})}>Thêm nguồn xác nhận</button>
  </section>
 </div>;
}
