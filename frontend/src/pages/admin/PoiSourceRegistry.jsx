import {useEffect,useRef,useState} from 'react';
import {getAdminPoiSources,createAdminPoiSource,setAdminPoiSourceStatus,removeAdminPoiSource} from '../../services/api.js';

const empty=()=>({name:'',permissionRef:'',pagesText:'',stagingPermissionConfirmed:false,crawlPermissionConfirmed:false,robotsReviewed:false});
export default function PoiSourceRegistry({onScan,scanBusy}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[draft,setDraft]=useState(empty);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 function change(key,value){setDraft(d=>({...d,[key]:value}));}
 async function action(fn,reset=false){
  if(busy)return;setBusy(true);setError('');
  try{const result=await fn();if(mounted.current){setData(result);if(reset)setDraft(empty());}}
  catch(e){if(mounted.current)setError(e.message||'Không xử lý được nguồn dữ liệu.');}
  finally{if(mounted.current)setBusy(false);}
 }
 function add(e){
  e.preventDefault();
  const {pagesText,...rest}=draft;
  action(()=>createAdminPoiSource({...rest,pages:pagesText.split('\n').map(s=>s.trim()).filter(Boolean)}),true);
 }
 return <section className="admin-import-panel admin-poi-source-registry" data-testid="poi-source-registry">
  <div className="admin-import-history-head"><div><b>Quản lý nguồn website địa phương</b><span>Đăng ký từng trang đã được cấp quyền; quét định kỳ hoặc theo từng nguồn vào hàng chờ.</span></div><button type="button" className="secondary-action" disabled={busy} onClick={()=>action(getAdminPoiSources)}>{data?'Làm mới nguồn':'Mở quản lý nguồn'}</button></div>
  {error&&<p role="alert">{error}</p>}
  {data&&<>
   <p>Máy chủ được phép: {data.allowedHosts.length?data.allowedHosts.join(', '):'Chưa có — người vận hành cần cấu hình HOLA_POI_ADMIN_ALLOWED_HOSTS một lần.'}</p>
   <small>Không tự quét kết quả Brave Search. Chỉ quét URL cụ thể đã có quyền; nguồn mới luôn tạm dừng. Tắt nguồn không hủy yêu cầu đang chạy. Không nhập ảnh, số điện thoại hoặc tự xuất bản.</small>
   <p>Lịch tự động chung: {data.scheduleEnabled?'Đang bật':'Đang tắt'} · <a href="/admin/ingestion">Trung tâm Auto Ingestion</a></p>
   <form onSubmit={add} className="admin-poi-source-form">
    <label>Tên nguồn<input required maxLength={120} value={draft.name} onChange={e=>change('name',e.target.value)} disabled={busy}/></label>
    <label>Mã hồ sơ cấp quyền<input required maxLength={120} pattern="[A-Za-z0-9_.-]+" value={draft.permissionRef} onChange={e=>change('permissionRef',e.target.value)} disabled={busy}/></label>
    <label>Trang HTTPS được cấp quyền (mỗi dòng một URL)<textarea required rows={3} maxLength={15100} value={draft.pagesText} onChange={e=>change('pagesText',e.target.value)} disabled={busy} placeholder="https://example.org/cua-hang"/></label>
    <small>Chỉ dùng mã hồ sơ, không dán mật khẩu, API key hoặc thông tin cá nhân.</small>
    { [['crawlPermissionConfirmed','Đã có quyền thu thập các trang này'],['stagingPermissionConfirmed','Đã có quyền lưu dữ liệu vào hàng chờ'],['robotsReviewed','Đã kiểm tra robots.txt và điều khoản']].map(([key,label])=><label className="admin-poi-source-check" key={key}><input type="checkbox" required checked={draft[key]} onChange={e=>change(key,e.target.checked)} disabled={busy}/>{label}</label>)}
    <button type="submit" className="secondary-action" disabled={busy||!draft.name.trim()||!draft.permissionRef.trim()||!draft.pagesText.trim()||!draft.crawlPermissionConfirmed||!draft.stagingPermissionConfirmed||!draft.robotsReviewed}>Đăng ký nguồn (tạm dừng)</button>
   </form>
   <div className="admin-poi-source-list">
    {data.sources.map(source=><article key={source.id}>
     <b>{source.name}</b><span>{source.host} · {source.pageCount} trang · {source.active?'Đang bật':source.hostAllowed?'Tạm dừng':'Chưa được phép truy cập'}</span>
     <small>Mã hồ sơ: {source.permissionRef}</small>
     <details><summary>Trang đã đăng ký</summary>{source.pages.map(url=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}</details>
     <div className="admin-poi-source-actions">
      <button type="button" className="secondary-action" disabled={busy||(!source.enabled&&!source.hostAllowed)} onClick={()=>action(()=>setAdminPoiSourceStatus(source.id,!source.enabled))}>{source.enabled?'Tạm dừng':'Bật nguồn'}</button>
      <button type="button" className="secondary-action" disabled={busy||scanBusy||!source.active} onClick={()=>onScan(source.id)}>Quét nguồn này</button>
      <button type="button" className="secondary-action" disabled={busy||source.enabled} onClick={()=>{if(window.confirm('Xóa đăng ký nguồn? Không xóa hồ sơ đã nhập.'))action(()=>removeAdminPoiSource(source.id));}}>Xóa đăng ký</button>
     </div>
    </article>)}
    {data.operatorSources.map(source=><article key={source.id}><b>{source.name}</b><span>Nguồn người vận hành · {source.kind}</span><button className="secondary-action" type="button" disabled={busy||scanBusy} onClick={()=>onScan(source.id)}>Quét nguồn này</button></article>)}
    {!data.sources.length&&!data.operatorSources.length&&<p>Chưa đăng ký nguồn nào. Dùng nguồn thực tế có quyền thu thập, không dùng ví dụ làm dữ liệu.</p>}
   </div>
  </>}
 </section>;
}
