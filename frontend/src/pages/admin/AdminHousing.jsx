import { ROOM_LABEL } from '../../lib/propertyDetails.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Building2, Plus, RefreshCw, Search } from 'lucide-react';
import { client, manageMyHousingListing } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import './admin-housing.css';

const TYPES={LAND:'Đất',HOUSE:'Nhà (tất cả)',ROOM:ROOM_LABEL,APARTMENT:'Căn hộ',VILLA:'Biệt thự',COMMERCIAL:'Mặt bằng',OTHER:'Khác'};
const STATES={ACTIVE:'Đang hiển thị',PAUSED:'Tạm ẩn',SOLD:'Đã bán',RENTED:'Đã cho thuê',EXPIRED:'Hết hạn',HIDDEN:'Đã ẩn',PENDING:'Chờ duyệt',REJECTED:'Từ chối',INCOMPLETE:'Thiếu hồ sơ'};
const INITIAL={q:'',transactionType:'',propertyType:'',status:''};
const PAGE=25;
const currency=v=>v==null?'Chưa có giá':new Intl.NumberFormat('vi-VN').format(v)+' đ';
const errorText=e=>e?.response?.data?.error||e?.message||'Không thực hiện được thao tác.';
const editable=item=>item.status==='ACTIVE'&&Boolean(item.propertyType);
const manageable=item=>item.placeStatus==='PUBLISHED'&&item.listingStatus==='ACTIVE'&&Boolean(item.propertyType);

export default function AdminHousing(){
  const {showToast}=useToast();
  const [draftFilters,setDraftFilters]=useState(INITIAL);
  const [filters,setFilters]=useState(INITIAL);
  const [offset,setOffset]=useState(0);
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState({items:[],hasMore:false});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(null);
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    const params={limit:PAGE,offset,...Object.fromEntries(Object.entries(filters).filter(([,v])=>v!==''))};
    if(params.propertyType==='ROOM'){params.propertyType='HOUSE';params.subtype='ROOM';}
    client.get('/admin/housing',{params,signal:controller.signal}).then(({data})=>{
      if(!controller.signal.aborted)setData({items:Array.isArray(data.items)?data.items:[],hasMore:data.hasMore===true});
    }).catch(e=>{if(!controller.signal.aborted){setError(errorText(e));setData({items:[],hasMore:false});}})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[filters,offset,refresh]);

  function startEdit(item){
    setEditing(item);
    setDraft({name:item.name||'',address:item.address||'',description:item.description||'',
      priceVnd:item.priceVnd==null?'':String(item.priceVnd),areaM2:item.areaM2==null?'':String(item.areaM2)});
  }
  function closeEdit(){setEditing(null);setDraft(null);}
  function reload(){closeEdit();setRefresh(n=>n+1);}
  function submitFilters(e){e.preventDefault();closeEdit();setOffset(0);setFilters({...draftFilters,q:draftFilters.q.trim()});}
  async function save(e){
    e.preventDefault();
    if(!editing||busy)return;
    const payload={expectedVersion:editing.version,confirmed:true};
    for(const key of ['name','address','description']){
      if(draft[key].trim()!==(editing[key]||''))payload[key]=draft[key].trim();
    }
    if(!editing.roomTypeCount){
      for(const key of ['priceVnd','areaM2']){
        if(draft[key]!==String(editing[key]??'')){
          const value=Number(draft[key]);
          if(!draft[key].trim()||!Number.isFinite(value)||value<=0){showToast('Vui lòng nhập giá và diện tích hợp lệ.','error');return;}
          payload[key]=value;
        }
      }
    }
    if(Object.keys(payload).length===2){closeEdit();return;}
    if(!window.confirm('Bạn đã kiểm tra thông tin và muốn lưu thay đổi cho tin công khai này?'))return;
    setBusy(true);
    try{
      await client.patch('/admin/housing/'+encodeURIComponent(editing.id),payload);
      showToast('Đã cập nhật bất động sản.','success');reload();
    }catch(e){showToast(errorText(e),'error');}
    finally{setBusy(false);}
  }
  async function action(item,value,label){
    if(busy||!window.confirm('Xác nhận '+label.toLowerCase()+' cho tin #'+item.id+'?'))return;
    setBusy(true);
    try{await manageMyHousingListing(item.id,value);showToast('Đã cập nhật trạng thái tin.','success');reload();}
    catch(e){showToast(errorText(e),'error');}
    finally{setBusy(false);}
  }
  const update=(k,v)=>setDraft(current=>({...current,[k]:v}));
  return <main className="admin-page page-container ah-page">
    <Link to="/admin" className="ah-back"><ArrowLeft size={16}/> Trung tâm quản trị</Link>
    <header className="ah-header">
      <div><span className="eyebrow">HOLA MAPS · QUẢN LÝ NHÀ ĐẤT</span>
        <h1><Building2 size={27}/> Quản lý bất động sản</h1>
        <p>Nhập tin mới, quản lý tin bán và cho thuê, giá, diện tích và tình trạng hoạt động.</p>
      </div>
      <div className="ah-header-actions">
        <Link to="/admin/housing/operations?view=contacts" className="ah-secondary">Chủ nhà & môi giới</Link>
        <Link to="/admin/housing/operations" className="ah-secondary">Tòa nhà & phòng trống</Link>
        <Link to="/admin/contributions?housing=1" className="ah-secondary">Tin chờ duyệt</Link>
        <Link to="/admin/housing/new" className="ah-primary"><Plus size={18}/> Thêm bất động sản</Link>
      </div>
    </header>
    <div className="ah-policy">Tin mới phải qua kiểm duyệt và đối chiếu trùng trước khi công khai. Số điện thoại không xuất hiện trong danh sách này.</div>
    <form onSubmit={submitFilters} className="ah-filters" aria-label="Bộ lọc bất động sản">
      <label>Tìm kiếm<input value={draftFilters.q} maxLength={100} placeholder="Tên, địa chỉ hoặc ID" onChange={e=>setDraftFilters({...draftFilters,q:e.target.value})}/></label>
      <label>Giao dịch<select value={draftFilters.transactionType} onChange={e=>setDraftFilters({...draftFilters,transactionType:e.target.value})}><option value="">Tất cả</option><option value="SALE">Cần bán</option><option value="RENT">Cho thuê</option></select></label>
      <label>Loại tài sản<select value={draftFilters.propertyType} onChange={e=>setDraftFilters({...draftFilters,propertyType:e.target.value})}><option value="">Tất cả</option>{Object.entries(TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>Trạng thái<select value={draftFilters.status} onChange={e=>setDraftFilters({...draftFilters,status:e.target.value})}><option value="">Tất cả</option>{Object.entries(STATES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className="ah-primary" disabled={busy}><Search size={16}/> Lọc</button>
      <button type="button" className="ah-secondary" disabled={busy} onClick={reload} aria-label="Tải lại danh sách"><RefreshCw size={17}/></button>
    </form>
    {editing&&draft&&<form className="ah-editor" onSubmit={save} aria-label="Chỉnh sửa bất động sản">
      <h2>Chỉnh sửa tin #{editing.id}</h2>
      <div className="ah-edit-grid">
        <label>Tên tin<input required minLength={2} maxLength={160} value={draft.name} onChange={e=>update('name',e.target.value)}/></label>
        <label>Địa chỉ<input maxLength={300} value={draft.address} onChange={e=>update('address',e.target.value)}/></label>
        <label>Giá {editing.listingType==='RENT'?'thuê / tháng':'bán'} (VND)<input type="number" min="1" step="1" disabled={editing.roomTypeCount>0} value={draft.priceVnd} onChange={e=>update('priceVnd',e.target.value)}/></label>
        <label>Diện tích (m²)<input type="number" min="0.01" max="99999.99" step="0.01" disabled={editing.roomTypeCount>0} value={draft.areaM2} onChange={e=>update('areaM2',e.target.value)}/></label>
        <label className="ah-full">Mô tả<textarea rows="4" maxLength={2000} value={draft.description} onChange={e=>update('description',e.target.value)}/></label>
      </div>
      {editing.roomTypeCount>0&&<p>Giá và diện tích đại diện của tin nhiều loại phòng phải thay đổi qua luồng duyệt loại phòng.</p>}
      <div className="ah-header-actions"><button className="ah-primary" disabled={busy}>Lưu thay đổi</button><button type="button" className="ah-secondary" disabled={busy} onClick={closeEdit}>Hủy</button></div>
    </form>}
    {error&&<p role="alert" className="ah-error">{error}</p>}
    <section aria-label="Danh sách bất động sản" className="ah-list" aria-busy={loading}>
      {loading?<p>Đang tải bất động sản…</p>:!data.items.length?<p>Không có bất động sản phù hợp.</p>:data.items.map(item=><article className="ah-row" key={item.id} data-testid={'admin-housing-'+item.id}>
        <div className="ah-info">
          <span className="ah-meta">#{item.id} · {item.listingType==='SALE'?'Cần bán':item.listingType==='RENT'?'Cho thuê':'Chưa phân loại'} · {item.subtype==='ROOM'?ROOM_LABEL:(TYPES[item.propertyType]||'Thiếu loại tài sản')}</span>
          <h3>{item.name}</h3><p>{item.address||'Chưa có địa chỉ'}</p>
          <span className="ah-meta">{item.hasContact?'Có liên hệ':'Thiếu liên hệ'}{item.roomTypeCount>0?' · '+item.roomTypeCount+' loại phòng':''}</span>
        </div>
        <div className="ah-price"><strong>{currency(item.priceVnd)}{item.listingType==='RENT'&&item.priceVnd!=null?'/tháng':''}</strong><span>{item.areaM2==null?'Chưa có diện tích':item.areaM2+' m²'}{item.availableRooms!=null?' · '+item.availableRooms+' phòng trống':''}</span></div>
        <div className="ah-state"><span data-state={item.status}>{STATES[item.status]||item.status}</span>{item.expiresAt&&<small>Hạn: {new Date(item.expiresAt).toLocaleDateString('vi-VN')}</small>}</div>
        <div className="ah-row-actions">
          {item.propertyType&&<Link to={'/admin/housing/operations?view=assets&asset='+encodeURIComponent(item.id)} className="ah-secondary">Liên hệ & phòng</Link>}
          {item.status==='ACTIVE'&&<Link to={'/place/'+encodeURIComponent(item.id)} className="ah-secondary">Xem tin</Link>}
          {editable(item)&&<button type="button" className="ah-secondary" disabled={busy} onClick={()=>startEdit(item)}>Chỉnh sửa</button>}
          {manageable(item)&&<>
            <button type="button" className="ah-secondary" disabled={busy} onClick={()=>action(item,'CONFIRM_ACTIVE','Xác nhận còn hiệu lực 30 ngày')}>Xác nhận còn tin</button>
            <button type="button" className="ah-secondary" disabled={busy} onClick={()=>action(item,'PAUSE','Tạm ẩn')}>Tạm ẩn</button>
            <button type="button" className="ah-secondary" disabled={busy} onClick={()=>action(item,item.listingType==='SALE'?'SOLD':'RENTED',item.listingType==='SALE'?'Đã bán':'Đã cho thuê')}>{item.listingType==='SALE'?'Đã bán':'Đã cho thuê'}</button>
          </>}
          {!manageable(item)&&<span className="ah-meta">Cần rà soát trước khi đăng lại</span>}
        </div>
      </article>)}
    </section>
    <nav className="ah-pagination" aria-label="Phân trang bất động sản">
      <button className="ah-secondary" disabled={offset===0||loading||busy} onClick={()=>{closeEdit();setOffset(o=>Math.max(0,o-PAGE));}}>Trang trước</button>
      <span>Trang {offset/PAGE+1}</span>
      <button className="ah-secondary" disabled={!data.hasMore||loading||busy} onClick={()=>{closeEdit();setOffset(o=>o+PAGE);}}>Trang sau</button>
    </nav>
  </main>;
}
