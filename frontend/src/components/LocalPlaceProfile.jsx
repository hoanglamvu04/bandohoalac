import {useEffect,useState} from 'react';
import {getLocalPlaceProfile,getAdminLocalPlaceProfile,saveAdminLocalPlaceProfile} from '../services/api.js';
import {useAuth} from '../context/AuthContext.jsx';
import '../local-place-profile.css';

const supported=new Set(['an-uong','cafe','sieu-thi','y-te','dich-vu','the-thao','truong-hoc','trai-nghiem']);
const fmt=n=>Number(n).toLocaleString('vi-VN')+' đ';
const number=value=>value===''||value===null||value===undefined?null:Number(value);
const empty=()=>({subtype:'',priceFromVnd:'',priceToVnd:'',attributes:{},menu:[],source:'',observedOn:''});
function toDraft(profile){
 if(!profile)return empty();
 return {subtype:profile.subtype||'',priceFromVnd:profile.priceFromVnd??'',priceToVnd:profile.priceToVnd??'',
 attributes:{...profile.attributes},menu:(profile.menu||[]).map(x=>({...x,priceVnd:x.priceVnd??''})),
 source:profile.source||'',observedOn:profile.observedOn||''};
}
function dateLabel(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split('-').reverse().join('/'):'Chưa rõ';}
function priceLabel(p){
 if(p.priceFromVnd!=null&&p.priceToVnd!=null)return p.priceFromVnd===p.priceToVnd?fmt(p.priceFromVnd):fmt(p.priceFromVnd)+' – '+fmt(p.priceToVnd);
 if(p.priceFromVnd!=null)return 'Từ '+fmt(p.priceFromVnd);
 if(p.priceToVnd!=null)return 'Đến '+fmt(p.priceToVnd);
 return null;
}

export function AdminLocalPlaceProfile({placeId,categorySlug,disabled=false}){
 const {user}=useAuth();
 if(user?.role!=='ADMIN'||!placeId||!supported.has(categorySlug))return null;
 return <AdminProfileEditor key={String(placeId)+':'+categorySlug} placeId={placeId} categorySlug={categorySlug} disabled={disabled}/>;
}
function AdminProfileEditor({placeId,categorySlug,disabled}){
 const [options,setOptions]=useState(null),[draft,setDraft]=useState(empty),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const [loadKey,setLoadKey]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');setOptions(null);setSaved(false);
  getAdminLocalPlaceProfile(placeId,{signal:controller.signal}).then(data=>{
   if(controller.signal.aborted)return;
   if(data.categorySlug!==categorySlug||!data.options)throw Error('Danh mục đã thay đổi. Hãy lưu địa điểm và tải lại.');
   setOptions(data.options);setDraft(toDraft(data.profile));
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Không tải được hồ sơ.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[placeId,categorySlug,loadKey]);
 function field(key,value){setSaved(false);setDraft(d=>({...d,[key]:value}));}
 function menuField(index,key,value){setSaved(false);setDraft(d=>({...d,menu:d.menu.map((item,i)=>i===index?{...item,[key]:value}:item)}));}
 async function save(){
  if(saving||disabled||!options)return;
  setError('');setSaved(false);
  if(!draft.source||!draft.observedOn){setError('Cần chọn nguồn và ngày ghi nhận thực tế.');return;}
  const payload={subtype:draft.subtype||null,priceFromVnd:options.food?number(draft.priceFromVnd):null,
   priceToVnd:options.food?number(draft.priceToVnd):null,attributes:options.food?draft.attributes:{},
   menu:options.food?draft.menu.map(item=>({name:item.name.trim(),group:item.group.trim(),priceVnd:number(item.priceVnd)})):[],
   source:draft.source,observedOn:draft.observedOn};
  if(payload.menu.some(x=>!x.name)){setError('Điền tên từng món hoặc xóa dòng chưa dùng.');return;}
  const prices=[payload.priceFromVnd,payload.priceToVnd,...payload.menu.map(x=>x.priceVnd)];
  if(prices.some(x=>x!==null&&(!Number.isInteger(x)||x<0||x>100000000))||(payload.priceFromVnd!==null&&payload.priceToVnd!==null&&payload.priceFromVnd>payload.priceToVnd)){setError('Giá phải là số nguyên VND hợp lệ, giá từ không vượt giá đến.');return;}
  setSaving(true);
  try{const result=await saveAdminLocalPlaceProfile(placeId,payload);setDraft(toDraft(result.profile));setSaved(true);}
  catch(e){setError(e.message||'Chưa lưu được hồ sơ.');}finally{setSaving(false);}
 }
 return <section className="local-profile local-profile-admin" aria-label="Hồ sơ địa điểm chuyên sâu">
  <h3>Hồ sơ địa điểm chuyên sâu</h3><p>Danh mục con và thông tin thực tế. Lưu riêng cho địa điểm đã chọn; không tự đổi trạng thái công khai hoặc dấu xác minh.</p>
  {loading&&<p>Đang tải…</p>}{error&&<p role="alert">{error}</p>}
  {!loading&&!options&&<button className="secondary-action" type="button" onClick={()=>setLoadKey(x=>x+1)}>Tải lại hồ sơ</button>}
  {options&&<fieldset disabled={saving||disabled}>
   <div className="local-profile-grid">
    <label>Danh mục con<select value={draft.subtype} onChange={e=>field('subtype',e.target.value)}><option value="">Chưa xác định</option>{options.subtypes.map(x=><option value={x.value} key={x.value}>{x.label}</option>)}</select></label>
    <label>Nguồn ghi nhận<select value={draft.source} onChange={e=>field('source',e.target.value)}><option value="">Chọn nguồn</option>{Object.entries(options.sources).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Ngày ghi nhận<input type="date" value={draft.observedOn} onChange={e=>field('observedOn',e.target.value)}/></label>
    {options.food&&<>
     <label>Giá từ (đ/người)<input type="number" min="0" max="100000000" step="1" placeholder="Chưa rõ" value={draft.priceFromVnd} onChange={e=>field('priceFromVnd',e.target.value)}/></label>
     <label>Giá đến (đ/người)<input type="number" min="0" max="100000000" step="1" placeholder="Chưa rõ" value={draft.priceToVnd} onChange={e=>field('priceToVnd',e.target.value)}/></label>
     {Object.entries(options.attributes).map(([key,label])=><label key={key}>{label}<select value={draft.attributes[key]==null?'':String(draft.attributes[key])} onChange={e=>field('attributes',{...draft.attributes,[key]:e.target.value===''?null:e.target.value==='true'})}><option value="">Chưa rõ</option><option value="true">Có</option><option value="false">Không</option></select></label>)}
    </>}
   </div>
   {options.food&&<div className="local-menu-editor"><h4>Thực đơn tham khảo</h4><p>Nhập món và giá đã ghi nhận, giá để trống nếu chưa biết. Tối đa 40 món.</p>
    {draft.menu.map((item,i)=><div key={i} className="local-menu-edit-row">
     <label>Tên món {i+1}<input maxLength="120" value={item.name} onChange={e=>menuField(i,'name',e.target.value)}/></label>
     <label>Nhóm món<input maxLength="60" placeholder="Ví dụ: Món chính" value={item.group} onChange={e=>menuField(i,'group',e.target.value)}/></label>
     <label>Giá (đ)<input type="number" min="0" max="100000000" step="1" value={item.priceVnd} onChange={e=>menuField(i,'priceVnd',e.target.value)}/></label>
     <button type="button" className="secondary-action" aria-label={'Xóa món '+(i+1)} onClick={()=>field('menu',draft.menu.filter((_,j)=>j!==i))}>Xóa</button>
    </div>)}
    <button type="button" className="secondary-action" disabled={draft.menu.length>=40} onClick={()=>field('menu',[...draft.menu,{name:'',group:'',priceVnd:''}])}>Thêm món</button>
   </div>}
   <div className="local-profile-actions"><button type="button" className="primary-action" onClick={save}>{saving?'Đang lưu…':'Lưu hồ sơ chuyên sâu'}</button>{saved&&<span role="status">Đã lưu hồ sơ.</span>}</div>
  </fieldset>}
 </section>;
}

export function PublicLocalPlaceProfile({placeId,categorySlug}){
 const [data,setData]=useState(null);
 useEffect(()=>{
  setData(null);if(!supported.has(categorySlug)||!placeId)return;
  const controller=new AbortController();
  getLocalPlaceProfile(placeId,{signal:controller.signal}).then(result=>{if(!controller.signal.aborted)setData(result);}).catch(()=>{});
  return()=>controller.abort();
 },[placeId,categorySlug]);
 const p=data?.profile;
 if(!p)return null;
 const price=priceLabel(p),facts=Object.entries(p.attributes||{}).filter(([key,value])=>typeof value==='boolean'&&data.attributeLabels?.[key]);
 const groups=new Map();
 for(const item of p.menu||[]){const key=item.group||'Thực đơn';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);}
 if(!p.subtypeLabel&&!price&&!facts.length&&!groups.size)return null;
 return <section className="place-v2-section local-profile local-profile-public" aria-label="Thông tin địa điểm chuyên sâu">
  <h2>Thông tin chi tiết</h2>
  <div className="local-profile-facts">
   {p.subtypeLabel&&<div><small>Loại hình</small><strong>{p.subtypeLabel}</strong></div>}
   {price&&<div><small>Khoảng giá tham khảo / người</small><strong>{price}</strong></div>}
   {facts.map(([key,value])=><div key={key}><small>{data.attributeLabels[key]}</small><strong>{value?'Có':'Không'}</strong></div>)}
  </div>
  {!!groups.size&&<div className="local-menu-public"><h3>Thực đơn tham khảo</h3>{[...groups].map(([group,items])=><div key={group}>
   <h4>{group}</h4><ul>{items.map((item,i)=><li key={i}><span>{item.name}</span><strong>{item.priceVnd==null?'Chưa cập nhật giá':fmt(item.priceVnd)}</strong></li>)}</ul>
  </div>)}</div>}
  <small className="local-profile-source">{p.sourceLabel} · Ghi nhận {dateLabel(p.observedOn)}. Giá và tiện ích có thể thay đổi; kiểm tra lại với cơ sở.</small>
 </section>;
}
