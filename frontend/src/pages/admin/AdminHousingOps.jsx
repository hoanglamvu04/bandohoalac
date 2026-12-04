import { ROOM_LABEL } from '../../lib/propertyDetails.js';
import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,Building2,Users,Plus,Search,RefreshCw,DoorOpen} from 'lucide-react';
import {client,reviewRoomTypes} from '../../services/api.js';
import './admin-housing.css';
import './admin-housing-ops.css';

const API='/admin/housing/';
const ROLES={OWNER:'Chủ nhà / chủ đất',LANDLORD:'Chủ trọ',BROKER:'Môi giới',MANAGER:'Quản lý',OTHER:'Khác'};
const AVAIL={VACANT:'Còn phòng',FULL:'Hết phòng',UNKNOWN:'Chưa cập nhật',INACTIVE:'Tin không hoạt động',NOT_APPLICABLE:'Không áp dụng'};
const TYPES={LAND:'Đất',HOUSE:'Nhà / nhà trọ',APARTMENT:'Căn hộ',VILLA:'Biệt thự',COMMERCIAL:'Mặt bằng',OTHER:'Khác'};
const ERROR=e=>e?.response?.data?.error||e?.message||'Không thể tải dữ liệu.';
const cash=v=>v==null?'Chưa rõ':Number(v).toLocaleString('vi-VN')+' đ';
const date=v=>v?new Date(v).toLocaleDateString('vi-VN'):'Chưa xác nhận';
const safeId=v=>/^[1-9]\d{0,18}$/.test(v||'')?v:null;
const blankContact=()=>({name:'',role:'LANDLORD',phone:'',status:'ACTIVE'});
const emptyRoom=()=>({label:'',areaM2:'',monthlyRentVnd:'',depositVnd:'',totalRooms:'',availableRooms:''});
const roomFields=[['label','Tên loại phòng'],['areaM2','Diện tích (m²)'],['monthlyRentVnd','Giá thuê / tháng (đ)'],['depositVnd','Tiền cọc (đ)'],['totalRooms','Tổng phòng'],['availableRooms','Còn trống']];
const PAGE=25;
const nonempty=(x)=>Object.fromEntries(Object.entries(x).filter(([,v])=>v!==''&&v!=null));

function Pager({offset,more,busy,onChange}){
 return <nav className="ah-pagination" aria-label="Phân trang hồ sơ">
  <button type="button" className="ah-secondary" disabled={!offset||busy} onClick={()=>onChange(Math.max(0,offset-PAGE))}>Trang trước</button>
  <span>Trang {offset/PAGE+1}</span>
  <button type="button" className="ah-secondary" disabled={!more||busy} onClick={()=>onChange(offset+PAGE)}>Trang sau</button>
 </nav>;
}
function useList(path,params,refresh){
 const [state,setState]=useState({items:[],hasMore:false,loading:true,error:''});
 useEffect(()=>{
  const controller=new AbortController();
  setState({items:[],hasMore:false,loading:true,error:''});
  client.post(API+path,params,{signal:controller.signal}).then(({data})=>{
   if(!controller.signal.aborted)setState({items:Array.isArray(data.items)?data.items:[],hasMore:!!data.hasMore,loading:false,error:''});
  }).catch(e=>{if(!controller.signal.aborted)setState({items:[],hasMore:false,loading:false,error:ERROR(e)});});
  return()=>controller.abort();
 },[path,params,refresh]);
 return state;
}
function Directory({onChanged,refresh}){
 const [draftFilter,setDraftFilter]=useState({q:'',role:'',status:'ACTIVE'});
 const [query,setQuery]=useState({status:'ACTIVE',limit:PAGE,offset:0});
 const list=useList('contacts/search',query,refresh);
 const [selected,setSelected]=useState(null),[form,setForm]=useState(null);
 const [permission,setPermission]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 function start(){setSelected(null);setForm(blankContact());setPermission(false);setError('');}
 function close(){setSelected(null);setForm(null);setPermission(false);}
 async function open(item){
  setBusy(true);setError('');close();
  try{const {data}=await client.get(API+'contacts/'+encodeURIComponent(item.id));setSelected(data);
   setForm({name:data.name,role:data.role,phone:data.phone||'',status:data.status});}
  catch(e){setError(ERROR(e));}finally{setBusy(false);}
 }
 async function save(e){
  e.preventDefault();if(busy||!permission)return;
  setBusy(true);setError('');
  try{
   const payload={name:form.name.trim(),role:form.role,phone:form.status==='ARCHIVED'?null:form.phone.trim()||null,permissionConfirmed:true};
   if(selected)await client.patch(API+'contacts/'+encodeURIComponent(selected.id),{...payload,status:form.status,expectedVersion:selected.version});
   else await client.post(API+'contacts',payload);
   close();onChanged();
  }catch(e){setError(ERROR(e));}finally{setBusy(false);}
 }
 const set=(k,v)=>{setForm(s=>({...s,[k]:v,...(k==='status'&&v==='ARCHIVED'?{phone:''}:{})}));setPermission(false);};
 return <section className="aho-section">
  <div className="aho-heading"><div><h2>Sổ liên hệ nội bộ</h2><p>Hồ sơ độc lập với tài khoản HOLA; không tự gán quyền sở hữu hay công khai số điện thoại.</p></div><button type="button" className="ah-primary" disabled={busy} onClick={start}><Plus size={16}/> Thêm liên hệ</button></div>
  <form className="aho-filters" onSubmit={e=>{e.preventDefault();setQuery({...nonempty(draftFilter),limit:PAGE,offset:0});}}>
   <label>Tìm liên hệ<input maxLength={100} value={draftFilter.q} onChange={e=>setDraftFilter(s=>({...s,q:e.target.value}))} placeholder="Tên hoặc mã liên hệ"/></label>
   <label>Vai trò<select value={draftFilter.role} onChange={e=>setDraftFilter(s=>({...s,role:e.target.value}))}><option value="">Tất cả</option>{Object.entries(ROLES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label>Trạng thái<select value={draftFilter.status} onChange={e=>setDraftFilter(s=>({...s,status:e.target.value}))}><option value="">Tất cả</option><option value="ACTIVE">Đang dùng</option><option value="ARCHIVED">Đã lưu trữ</option></select></label>
   <button className="ah-primary" disabled={busy}><Search size={16}/> Lọc liên hệ</button>
  </form>
  {error&&<p role="alert" className="ah-error">{error}</p>}
  {form&&<form className="ah-editor aho-contact-editor" onSubmit={save} aria-label="Biểu mẫu liên hệ">
   <h3>{selected?'Sửa liên hệ #'+selected.id:'Thêm người liên hệ'}</h3>
   <div className="ah-edit-grid">
    <label>Họ tên / tên đơn vị<input required minLength={2} maxLength={120} value={form.name} onChange={e=>set('name',e.target.value)} /></label>
    <label>Vai trò liên hệ<select value={form.role} onChange={e=>set('role',e.target.value)}>{Object.entries(ROLES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>Số điện thoại nội bộ<input type="tel" maxLength={30} autoComplete="off" disabled={form.status==='ARCHIVED'} value={form.phone} onChange={e=>set('phone',e.target.value)}/></label>
    {selected&&<label>Trạng thái liên hệ<select value={form.status} onChange={e=>set('status',e.target.value)}><option value="ACTIVE">Đang dùng</option><option value="ARCHIVED">Lưu trữ (xóa số điện thoại)</option></select></label>}
   </div>
   <label className="aho-check"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required/> Tôi xác nhận có quyền lưu và sử dụng thông tin liên hệ này cho công việc nội bộ.</label>
   <div className="ah-header-actions"><button className="ah-primary" disabled={busy||!permission}>Lưu liên hệ</button><button className="ah-secondary" type="button" disabled={busy} onClick={close}>Đóng</button></div>
  </form>}
  {list.error?<p className="ah-error" role="alert">{list.error}</p>:list.loading?<p>Đang tải liên hệ…</p>:!list.items.length?<p>Chưa có liên hệ phù hợp.</p>:<div className="aho-list">
   {list.items.map(item=><article className="aho-contact-row" key={item.id} data-testid={'housing-contact-'+item.id}>
    <div><small>#{item.id} · {ROLES[item.role]} · {item.status==='ACTIVE'?'Đang dùng':'Đã lưu trữ'}</small><h3>{item.name}</h3><p>{item.assetCount} tài sản đã liên kết · {item.hasPhone?'Có số liên hệ':'Chưa có số'}</p></div>
    <div className="ah-row-actions"><button type="button" className="ah-secondary" disabled={busy} onClick={()=>open(item)}>Chi tiết / sửa</button><Link className="ah-secondary" to={'/admin/housing/operations?view=assets&contactId='+encodeURIComponent(item.id)}>Xem tài sản</Link></div>
   </article>)}
  </div>}
  <Pager offset={query.offset} more={list.hasMore} busy={list.loading||busy} onChange={offset=>setQuery(s=>({...s,offset}))}/>
 </section>;
}

function AssetList({view,contactId,refresh}){
 const [form,setForm]=useState({q:'',availability:''});
 const [query,setQuery]=useState({limit:PAGE,offset:0});
 const [params,setParams]=useState(()=>({...query,kind:view==='assets'?'ALL':'BUILDINGS',...(contactId?{contactId}:{})}));
 useEffect(()=>{setForm({q:'',availability:''});setQuery({limit:PAGE,offset:0});setParams({limit:PAGE,offset:0,kind:view==='assets'?'ALL':'BUILDINGS',...(contactId?{contactId}:{})});},[view,contactId]);
 const list=useList('assets/search',params,refresh);
 function apply(e){e.preventDefault();const next={...nonempty({q:form.q,availability:view==='assets'?'':form.availability}),limit:PAGE,offset:0,kind:view==='assets'?'ALL':'BUILDINGS',...(contactId?{contactId}:{})};setQuery(next);setParams(next);}
 function move(offset){setQuery(s=>({...s,offset}));setParams(s=>({...s,offset}));}
 return <section className="aho-section">
  <div className="aho-heading"><div><h2>{view==='assets'?'Tài sản đã có hồ sơ':'Tòa nhà & tồn phòng'}</h2><p>Mỗi dòng là một hồ sơ BĐS hiện có; chưa tự gộp các tin cùng địa chỉ thành một tòa nhà.</p></div>{contactId&&<Link className="ah-secondary" to={'/admin/housing/operations?view='+view}>Bỏ lọc liên hệ #{contactId}</Link>}</div>
  <form className="aho-filters" onSubmit={apply}>
   <label>Tìm tài sản<input maxLength={100} value={form.q} onChange={e=>setForm(s=>({...s,q:e.target.value}))} placeholder="Tên, địa chỉ hoặc ID"/></label>
   {view!=='assets'&&<label>Tồn phòng<select value={form.availability} onChange={e=>setForm(s=>({...s,availability:e.target.value}))}><option value="">Tất cả</option>{Object.entries(AVAIL).filter(([k])=>k!=='NOT_APPLICABLE').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
   <button className="ah-primary"><Search size={16}/> Lọc tài sản</button>
  </form>
  {list.error?<p className="ah-error" role="alert">{list.error}</p>:list.loading?<p>Đang tải tài sản…</p>:!list.items.length?<p>Không có hồ sơ phù hợp.</p>:<div className="aho-list">
   {list.items.map(item=><article className="aho-building-row" key={item.id} data-testid={'housing-building-'+item.id}>
    <div><small>#{item.id} · {item.subtype==='ROOM'?ROOM_LABEL:(TYPES[item.propertyType]||'BĐS')} · {item.listingType==='SALE'?'Bán':'Cho thuê'}</small><h3>{item.name}</h3><p>{item.address||'Chưa có địa chỉ'} · {item.contactCount} liên hệ</p></div>
    <div><strong>{item.inventoryStatus==='NOT_APPLICABLE'?cash(item.priceVnd):item.inventoryStatus==='INACTIVE'?'Không hoạt động':(item.availableRooms??'?')+' / '+(item.totalRooms??'?')+' phòng trống'}</strong><p>{AVAIL[item.inventoryStatus]}{item.inventoryStatus!=='NOT_APPLICABLE'?' · '+item.roomTypeCount+' loại phòng':''}</p></div>
    <Link className="ah-secondary" to={'/admin/housing/operations?view='+view+(contactId?'&contactId='+encodeURIComponent(contactId):'')+'&asset='+encodeURIComponent(item.id)}>Quản lý</Link>
   </article>)}
  </div>}
  <Pager offset={query.offset} more={list.hasMore} busy={list.loading} onChange={move}/>
 </section>;
}

function RoomTable({types=[]}){
 return <div className="aho-room-table"><table><thead><tr><th>Loại phòng</th><th>Diện tích</th><th>Giá/tháng</th><th>Cọc</th><th>Trống/Tổng</th></tr></thead><tbody>{types.map((t,i)=><tr key={i}><td>{t.label}</td><td>{t.areaM2} m²</td><td>{cash(t.monthlyRentVnd)}</td><td>{cash(t.depositVnd)}</td><td>{t.availableRooms}/{t.totalRooms}</td></tr>)}</tbody></table></div>;
}
function AssetDetail({assetId,onChanged,back}){
 const [asset,setAsset]=useState(null),[reload,setReload]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [rooms,setRooms]=useState(null),[checked,setChecked]=useState(false);
 const [contactQuery,setContactQuery]=useState(''),[search,setSearch]=useState({limit:25,offset:0,status:'ACTIVE'}),[contactId,setContactId]=useState('');
 const choices=useList('contacts/search',search,reload);
 useEffect(()=>{
  const controller=new AbortController();setAsset(null);setRooms(null);setChecked(false);setError('');
  client.get(API+'assets/'+encodeURIComponent(assetId),{signal:controller.signal}).then(({data})=>{if(!controller.signal.aborted)setAsset(data);}).catch(e=>{if(!controller.signal.aborted)setError(ERROR(e));});
  return()=>controller.abort();
 },[assetId,reload]);
 function changed(message){setNotice(message);setContactId('');setReload(x=>x+1);onChanged();}
 async function link(id,action){
  if(busy||!id||!window.confirm(action==='LINK'?'Xác nhận đã đối chiếu người liên hệ với tài sản này?':'Gỡ liên kết nội bộ khỏi tài sản này?'))return;
  setBusy(true);setError('');setNotice('');
  try{await client.post(API+'assets/'+encodeURIComponent(assetId)+'/contacts',{contactId:id,action,confirmed:true});changed(action==='LINK'?'Đã gắn liên hệ.':'Đã gỡ liên hệ.');}
  catch(e){setError(ERROR(e));}finally{setBusy(false);}
 }
 function startRooms(){
  const draft=asset.types.length?asset.types.map(t=>({...t,depositVnd:t.depositVnd??''})):
   [{...emptyRoom(),areaM2:asset.areaM2??'',monthlyRentVnd:asset.priceVnd??'',depositVnd:asset.depositVnd??'',totalRooms:asset.totalRooms??'',availableRooms:asset.availableRooms??''}];
  setRooms(draft);setChecked(false);
 }
 async function saveRooms(e){
  e.preventDefault();if(busy||!checked||!asset.canEditRooms||asset.pending)return;
  const types=rooms.map(t=>({label:t.label.trim(),areaM2:Number(t.areaM2),monthlyRentVnd:Number(t.monthlyRentVnd),depositVnd:t.depositVnd===''?null:Number(t.depositVnd),totalRooms:Number(t.totalRooms),availableRooms:Number(t.availableRooms)}));
  setBusy(true);setError('');setNotice('');
  try{await client.patch(API+'assets/'+encodeURIComponent(assetId)+'/rooms',{baseVersion:asset.roomVersion,expectedVersion:asset.version,checkedInventory:true,types});changed('Đã cập nhật tồn phòng và giá đại diện trên hồ sơ.');}
  catch(e){setError(ERROR(e));}finally{setBusy(false);}
 }
 async function review(action){
  if(busy||!window.confirm(action==='APPROVE'?'Xác nhận đã kiểm tra toàn bộ loại phòng, giá và tồn phòng trước khi duyệt?':'Từ chối yêu cầu cập nhật phòng?'))return;
  setBusy(true);setError('');
  try{await reviewRoomTypes(asset.pending.id,action);changed('Đã xử lý yêu cầu loại phòng.');}
  catch(e){setError(ERROR(e));}finally{setBusy(false);}
 }
 return <section className="aho-section aho-asset-detail">
  <div className="aho-heading"><Link to={back} className="ah-secondary"><ArrowLeft size={15}/> Về danh sách</Link><button type="button" className="ah-secondary" disabled={busy} onClick={()=>setReload(x=>x+1)}><RefreshCw size={15}/> Tải lại hồ sơ</button></div>
  {notice&&<p role="status" className="ah-policy">{notice}</p>}{error&&<p role="alert" className="ah-error">{error}</p>}
  {!asset?!error&&<p>Đang tải hồ sơ…</p>:<>
   <div><small>Hồ sơ #{asset.id} · {asset.subtype==='ROOM'?ROOM_LABEL:TYPES[asset.propertyType]} · {asset.listingType==='SALE'?'Cần bán':'Cho thuê'}</small><h2>{asset.name}</h2><p>{asset.address}</p>
    <p>Tài khoản đăng: {asset.posterId?'#'+asset.posterId:'Không rõ'} · Vai trò tự khai: {ROLES[asset.declaredRole]||'Chưa khai báo'}</p>
    <p><small>Liên hệ nội bộ không chuyển quyền tài khoản, không chứng minh quyền sở hữu và không đổi số điện thoại công khai.</small></p>
   </div>
   <div className="aho-subpanel"><h3><Users size={18}/> Chủ nhà, chủ trọ & môi giới</h3>
    {asset.contacts.length?asset.contacts.map(c=><div className="aho-link-row" key={c.id}><div><b>{c.name}</b><small> · {ROLES[c.role]} · #{c.id}{c.status==='ARCHIVED'?' · Đã lưu trữ':''}</small></div><button className="ah-secondary" type="button" disabled={busy} onClick={()=>link(c.id,'UNLINK')}>Gỡ liên kết</button></div>):<p>Chưa có liên hệ được gắn thủ công.</p>}
    <form className="aho-filters" onSubmit={e=>{e.preventDefault();setContactId('');setSearch({...nonempty({q:contactQuery}),limit:25,offset:0,status:'ACTIVE'});}}>
     <label>Tìm người để liên kết<input maxLength={100} value={contactQuery} onChange={e=>setContactQuery(e.target.value)} placeholder="Tên hoặc mã liên hệ"/></label>
     <button className="ah-secondary" disabled={busy}>Tìm liên hệ</button>
    </form>
    {choices.error&&<p className="ah-error">{choices.error}</p>}
    <div className="aho-filters"><label>Chọn liên hệ có sẵn<select value={contactId} onChange={e=>setContactId(e.target.value)}><option value="">Chọn hồ sơ</option>{choices.items.filter(c=>!asset.contacts.some(a=>a.id===c.id)).map(c=><option key={c.id} value={c.id}>{c.name} · {ROLES[c.role]} #{c.id}</option>)}</select></label>
     <button type="button" className="ah-primary" disabled={!contactId||busy} onClick={()=>link(contactId,'LINK')}>Gắn liên hệ</button>
     <Link to="/admin/housing/operations?view=contacts" className="ah-secondary">Sổ liên hệ</Link>
    </div>
   </div>
   {asset.inventoryStatus!=='NOT_APPLICABLE'&&<div className="aho-subpanel"><h3><DoorOpen size={18}/> Tồn phòng theo loại</h3>
    <div className="aho-metrics"><div><small>Tổng số phòng</small><strong>{asset.totalRooms??'Chưa rõ'}</strong></div><div><small>Còn trống theo hồ sơ</small><strong>{asset.availableRooms??'Chưa rõ'}</strong></div><div><small>Trạng thái</small><strong>{AVAIL[asset.inventoryStatus]}</strong></div></div>
    <p>Ngày xác nhận gần nhất: {date(asset.lastConfirmedAt)} · Hạn tin: {date(asset.expiresAt)}</p>
    {asset.inventoryStatus==='INACTIVE'&&<p>Tin không hoạt động. Số phòng là dữ liệu lịch sử, không phải phòng còn cho thuê.</p>}
    {asset.types.length?<RoomTable types={asset.types}/>:<p>Chưa có danh sách loại phòng đã duyệt. Không suy ra số phòng từ giá hoặc diện tích.</p>}
    {asset.pending?<div className="aho-pending"><h4>Yêu cầu từ người đăng #{asset.pending.id} đang chờ duyệt</h4><RoomTable types={asset.pending.types}/><div className="ah-row-actions"><button className="ah-primary" type="button" disabled={busy||!asset.canEditRooms} onClick={()=>review('APPROVE')}>Duyệt cập nhật phòng</button><button className="ah-secondary" type="button" disabled={busy} onClick={()=>review('REJECT')}>Từ chối yêu cầu</button></div></div>:asset.canEditRooms&&!rooms&&<button type="button" className="ah-primary" disabled={busy} onClick={startRooms}>Cập nhật danh sách phòng</button>}
    {rooms&&!asset.pending&&<form onSubmit={saveRooms} className="aho-room-editor" aria-label="Cập nhật tồn phòng">
     <p>Thay đổi được Admin kiểm tra trước khi lưu; hệ thống đồng bộ giá từ loại còn trống rẻ nhất và xác nhận hạn tin 30 ngày.</p>
     {rooms.map((r,i)=><fieldset key={i} disabled={busy}><legend>Loại phòng {i+1}</legend><div className="aho-room-fields">{roomFields.map(([k,label])=><label key={k}>{label}<input type={k==='label'?'text':'number'} required={k!=='depositVnd'} maxLength={k==='label'?60:undefined} step={k==='areaM2'?'0.01':k==='label'?undefined:'1'} min={k==='label'?undefined:k==='depositVnd'||k==='availableRooms'?0:1} value={r[k]} onChange={e=>{setChecked(false);setRooms(a=>a.map((v,j)=>i===j?{...v,[k]:e.target.value}:v));}}/></label>)}</div>{rooms.length>1&&<button type="button" className="ah-secondary" onClick={()=>{setChecked(false);setRooms(a=>a.filter((_,j)=>j!==i));}}>Xóa loại</button>}</fieldset>)}
     <button className="ah-secondary" type="button" disabled={busy||rooms.length>=20} onClick={()=>{setChecked(false);setRooms(s=>[...s,emptyRoom()]);}}><Plus size={15}/> Thêm loại phòng</button>
     <label className="aho-check"><input type="checkbox" required checked={checked} onChange={e=>setChecked(e.target.checked)}/> Đã xác nhận giá, số lượng thực tế và quyền cập nhật với người phụ trách tòa nhà.</label>
     <div className="ah-row-actions"><button className="ah-primary" disabled={busy||!checked}>Xác nhận & lưu tồn phòng</button><button className="ah-secondary" type="button" disabled={busy} onClick={()=>setRooms(null)}>Hủy</button></div>
    </form>}
   </div>}
  </>}
 </section>;
}

export default function AdminHousingOps(){
 const [params]=useSearchParams(),[refresh,setRefresh]=useState(0);
 const view=['contacts','assets'].includes(params.get('view'))?params.get('view'):'buildings';
 const assetId=view==='contacts'?null:safeId(params.get('asset'));
 const contactId=safeId(params.get('contactId'));
 const changed=()=>setRefresh(x=>x+1);
 const back='/admin/housing/operations?view='+view+(contactId?'&contactId='+encodeURIComponent(contactId):'');
 return <main className="admin-page page-container ah-page aho-page">
  <Link className="ah-back" to="/admin/housing"><ArrowLeft size={16}/> Quản lý bất động sản</Link>
  <header className="ah-header"><div><span className="eyebrow">HOLA MAPS · VẬN HÀNH BẤT ĐỘNG SẢN</span><h1><Building2 size={26}/> Người liên hệ & tòa nhà</h1><p>Quản lý danh bạ nội bộ, tài sản đang phụ trách và phòng trống theo từng hồ sơ.</p></div></header>
  <nav className="aho-tabs" aria-label="Quản lý vận hành nhà đất">
   {[['buildings','Tòa nhà & phòng trống'],['contacts','Chủ nhà & môi giới'],['assets','Tất cả tài sản']].map(([key,label])=><Link key={key} aria-current={view===key?'page':undefined} className={view===key?'ah-primary':'ah-secondary'} to={'/admin/housing/operations?view='+key}>{label}</Link>)}
  </nav>
  {view==='contacts'?<Directory onChanged={changed} refresh={refresh}/>:assetId?<AssetDetail key={assetId} assetId={assetId} onChanged={changed} back={back}/>:<AssetList key={view+':'+(contactId||'')} view={view} contactId={contactId} refresh={refresh}/>}
 </main>;
}
