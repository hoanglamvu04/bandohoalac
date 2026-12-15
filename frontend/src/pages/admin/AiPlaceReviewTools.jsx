import {lazy,Suspense,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {isInsideServiceCoverage} from '../../mapConfig.js';
import {previewAiPlaceBatch,createAiPlaceBatch,getAiPlaceHistory} from '../../services/api.js';
import staffPrompt from './ai-place-staff-prompt.txt?raw';

const LocationPicker=lazy(()=>import('../../components/LocationPicker.jsx'));
const issueLabels={MISSING_CATEGORY:'Thiếu danh mục',MISSING_COORDINATES:'Thiếu tọa độ',OUTSIDE_COVERAGE:'Ngoài vùng phục vụ',MISSING_OBSERVATION_DATE:'Thiếu ngày ghi nhận',MISSING_EVIDENCE:'Thiếu căn cứ nguồn',PROFILE_SOURCE_MISMATCH:'Nguồn hồ sơ chuyên sâu không khớp',POSSIBLE_DUPLICATE:'Nghi trùng',NO_LONGER_REVIEW:'Đã được xử lý',NOT_FOUND:'Không tìm thấy',INVALID:'Sai định dạng',STALE_PREVIEW:'Cần kiểm tra lại',REVIEW_REQUIRED:'Cần kiểm tra riêng'};
export const aiIssueLabel=key=>issueLabels[key]||key;
const fieldLabels={address:'Địa chỉ',description:'Mô tả',phone:'Số cơ sở',website:'Website',priceLevel:'Khoảng giá',openingHours:'Giờ mở cửa'};
const stateLabels={FILL:'Có thể bổ sung',SAME:'Trùng khớp',CONFLICT:'Khác dữ liệu hiện tại',UNKNOWN:'Chưa có dữ liệu mới'};
const actionLabels={AI_POI_STAGE:'Nhập hàng chờ',AI_POI_SAVE_REVIEW:'Lưu hồ sơ đang bổ sung',AI_POI_DRAFT:'Tạo hồ sơ chờ duyệt',AI_POI_REJECT:'Bỏ qua',AI_POI_PHOTOS:'Lưu ảnh',AI_POI_ENRICH:'Bổ sung địa điểm',AI_POI_ENRICH_UNDO:'Hoàn tác bổ sung',AI_POI_REOPEN:'Mở lại hồ sơ',AI_POI_BATCH_DRAFT:'Tạo hồ sơ theo nhóm'};
export function AiPlaceMapPreview({place}){
 const lat=place?.lat,lng=place?.lng;
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||!isInsideServiceCoverage(lng,lat))return <p role="status">Chưa có tọa độ hợp lệ trong vùng phục vụ. Không tạo vị trí mặc định.</p>;
 return <section aria-label="Bản đồ xem trước địa điểm" className="ai-review-map">
  <small>Vĩ độ {lat} · Kinh độ {lng} — chỉ xem trước, không tự xác minh hoặc xuất bản.</small>
  <Suspense fallback={<p>Đang tải bản đồ…</p>}><LocationPicker key={lat+':'+lng} lat={lat} lng={lng} readOnly/></Suspense>
  <small>© OpenStreetMap contributors · Protomaps · HOLA Maps</small>
 </section>;
}
export function AiPlaceComparison({targets,confirmed,busy,onApply}){
 const [targetId,setTargetId]=useState(targets[0]?.placeId||''),[fields,setFields]=useState([]);
 const target=targets.find(t=>t.placeId===targetId)||targets[0];
 if(!target)return null;
 function toggle(key){setFields(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key]);}
 return <section aria-label="So sánh dữ liệu địa điểm" className="ai-review-box">
  <h4>Đối chiếu địa điểm hiện có</h4>
  <label>Chọn địa điểm đối chiếu<select aria-label="Chọn địa điểm đối chiếu" disabled={busy} value={target.placeId} onChange={e=>{setTargetId(e.target.value);setFields([]);}}>{targets.map(t=><option key={t.placeId} value={t.placeId}>{t.name} #{t.placeId} · {t.distanceMeters} m</option>)}</select></label>
  <p>{target.status} · {target.categorySlug} · {target.distanceMeters} m · <Link to={'/admin/places?place='+target.placeId}>Mở địa điểm cũ</Link></p>
  {!target.eligible&&<p>Chưa đủ tín hiệu cùng địa điểm hoặc còn thiếu nguồn xác minh. Chỉ đối chiếu, không ghi dữ liệu.</p>}
  <div className="ai-review-compare">{target.fields.map(f=><div className="ai-review-field" key={f.key}>
   <div><label><input type="checkbox" checked={fields.includes(f.key)} disabled={busy||!target.eligible||f.state!=='FILL'} onChange={()=>toggle(f.key)}/>{fieldLabels[f.key]||f.key}</label><small>{stateLabels[f.state]}</small></div>
   <div><small>Hiện tại</small>{f.oldValue||'—'}</div><div><small>JSON mới</small>{f.newValue||'—'}</div>
  </div>)}</div>
  <small>Không ghi đè dữ liệu cũ, tên, vị trí, danh mục, trạng thái xuất bản hoặc ảnh. Cần đối chiếu đúng cơ sở trước khi xác nhận.</small>
  <button type="button" className="primary-action" disabled={busy||!confirmed||!target.eligible||!fields.length} onClick={()=>onApply(target,fields)}>Bổ sung trường đã chọn ({fields.length})</button>
 </section>;
}
export function AiPlaceBatchReview({items,onChanged,blocked=false}){
 const [open,setOpen]=useState(false),[ids,setIds]=useState([]),[preview,setPreview]=useState(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null);
 function toggle(id){setIds(old=>old.includes(id)?old.filter(v=>v!==id):old.length<20?[...old,id]:old);setPreview(null);setConfirmed(false);setResult(null);}
 async function runPreview(){setBusy(true);setError('');setPreview(null);setConfirmed(false);setResult(null);try{setPreview(await previewAiPlaceBatch(ids));}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function create(){
  const selected=preview?.rows.filter(r=>r.eligible).map(r=>({id:r.id,version:r.version}))||[];
  if(blocked||!selected.length||!confirmed||!window.confirm('Tạo '+selected.length+' địa điểm PENDING từ hồ sơ đã lưu và đối chiếu? Không tự công khai.'))return;
  setBusy(true);setError('');
  try{setResult(await createAiPlaceBatch(selected));setPreview(null);setConfirmed(false);setIds([]);}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="ai-review-box" aria-label="Duyệt nhóm AI">
  <div className="ai-import-actions"><strong>Duyệt nhóm hồ sơ</strong><button type="button" className="secondary-action" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Thu gọn duyệt nhóm':'Mở duyệt nhóm'}</button></div>
  {open&&<>
   <small>Chọn tối đa 20 hồ sơ đã lưu đang hiển thị trên trang. Hồ sơ thiếu căn cứ hoặc nghi trùng phải xử lý riêng. Thay đổi sau lần kiểm tra sẽ phải kiểm tra lại.</small>
   <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={busy||blocked||!items.length} onClick={()=>{setIds(items.filter(i=>i.assessment?.issues?.length===0).slice(0,20).map(i=>i.id));setPreview(null);setConfirmed(false);setResult(null);}}>Chọn tối đa 20 hồ sơ đủ dữ liệu</button><button type="button" className="secondary-action" disabled={busy||blocked||!ids.length} onClick={()=>{setIds([]);setPreview(null);setConfirmed(false);setResult(null);}}>Bỏ chọn</button></div>
   <div className="ai-review-list">{items.map(item=><label className="ai-review-check" key={item.id}><input type="checkbox" checked={ids.includes(item.id)} disabled={busy||blocked||(!ids.includes(item.id)&&ids.length>=20)} onChange={()=>toggle(item.id)}/>{(item.reviewedData||item.data).name} #{item.id}</label>)}</div>
   <button type="button" className="secondary-action" disabled={busy||blocked||!ids.length} onClick={runPreview}>Kiểm tra nhóm ({ids.length})</button>
   {error&&<p role="alert" className="ai-import-error">{error}</p>}
   {preview&&<>
    <p role="status">{preview.eligibleCount}/{preview.rows.length} hồ sơ đủ điều kiện tạo PENDING</p>
    <div className="ai-review-list">{preview.rows.map(r=><div key={r.id}><b>{r.name||'#'+r.id}</b><small>{r.eligible?'Đủ điều kiện cấu trúc — cần xác nhận thực tế':r.issues.map(aiIssueLabel).join(' · ')}</small></div>)}</div>
    <label className="ai-review-check"><input type="checkbox" checked={confirmed} disabled={busy||!preview.eligibleCount} onChange={e=>setConfirmed(e.target.checked)}/> Tôi đã kiểm tra từng hồ sơ đủ điều kiện, tọa độ, nguồn độc lập và quyền sử dụng.</label>
    <button type="button" className="primary-action" disabled={busy||blocked||!confirmed||!preview.eligibleCount} onClick={create}>Tạo nhóm chờ duyệt ({preview.eligibleCount})</button>
   </>}
   {result&&<div role="status"><p>Đã tạo {result.createdCount} · Bỏ qua {result.skippedCount} · Chưa công khai.</p>
    <div className="ai-review-list">{result.rows.map(r=><div key={r.id}>{r.name||'#'+r.id} — {r.placeId?<Link to={'/admin/places?place='+r.placeId}>Địa điểm #{r.placeId}</Link>:(r.issues||[]).map(aiIssueLabel).join(' · ')}</div>)}</div>
    <button type="button" className="secondary-action" disabled={blocked} onClick={onChanged}>Làm mới hàng chờ</button></div>}
  </>}
 </section>;
}
export function AiPlaceHistory({refresh}){
 const [open,setOpen]=useState(false),[offset,setOffset]=useState(0),[state,setState]=useState({items:[],hasMore:false}),[loading,setLoading]=useState(false),[error,setError]=useState(''),[nonce,setNonce]=useState(0);
 useEffect(()=>{if(!open)return;let active=true;setLoading(true);setError('');getAiPlaceHistory({offset}).then(d=>{if(active)setState(d);}).catch(e=>{if(active){setState({items:[],hasMore:false});setError(e.message);}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[open,offset,refresh,nonce]);
 return <section className="ai-review-box" aria-label="Lịch sử nhập AI">
  <div className="ai-import-actions"><strong>Lịch sử thao tác</strong><button type="button" className="secondary-action" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Đóng lịch sử':'Xem lịch sử'}</button></div>
  {open&&<>
   {error&&<p role="alert">{error}</p>}
   {loading?<p>Đang tải lịch sử…</p>:<div className="ai-review-list">{state.items.length?state.items.map(r=><div key={r.id}><b>{actionLabels[r.action]||r.action}</b><small>{r.actorName} · {new Date(r.createdAt).toLocaleString('vi-VN')} {r.intakeId?' · hồ sơ #'+r.intakeId:''}</small>{r.details?.placeId&&<Link to={'/admin/places?place='+r.details.placeId}>Địa điểm #{r.details.placeId}</Link>}{r.details?.fields?.length>0&&<small>{r.details.fields.map(k=>fieldLabels[k]||k).join(', ')}</small>}{r.details?.stagedCount!=null&&<small>Đã nhập {r.details.stagedCount} / {r.details.received}</small>}{r.details?.createdCount!=null&&<small>Đã tạo {r.details.createdCount} / {r.details.requested}</small>}</div>):<p>Chưa có thao tác.</p>}</div>}
   <small>Hoàn tác bổ sung chỉ thực hiện từ hồ sơ Đã bổ sung, khi địa điểm chưa thay đổi. Mở lại hồ sơ đã bỏ qua. Không xóa ảnh, không tự ẩn địa điểm đã công khai.</small>
   <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={loading||!offset} onClick={()=>setOffset(v=>Math.max(0,v-25))}>Lịch sử trước</button><button type="button" className="secondary-action" disabled={loading||!state.hasMore} onClick={()=>setOffset(v=>v+25)}>Lịch sử sau</button><button type="button" className="secondary-action" disabled={loading} onClick={()=>setNonce(v=>v+1)}>Tải lại lịch sử</button></div>
  </>}
 </section>;
}
export function AiPlaceStaffGuide(){
 const [notice,setNotice]=useState('');
 async function copy(){try{await navigator.clipboard.writeText(staffPrompt);setNotice('Đã sao chép hướng dẫn.');}catch{setNotice('Không sao chép tự động được. Chọn nội dung trong ô để sao chép.');}}
 return <details className="ai-review-box ai-review-guide"><summary>Hướng dẫn nhân sự & prompt ChatGPT</summary><p>1. Thu thập thông tin được phép sử dụng. 2. Dán JSON từ ChatGPT. 3. Mở Xem & bổ sung, điền form, lưu hồ sơ chưa đủ dữ liệu. 4. Kiểm tra lại, xác nhận và tạo PENDING; sau đó thêm ảnh, duyệt xuất bản riêng.</p><textarea aria-label="Prompt nhập liệu HOLA Maps" readOnly value={staffPrompt}/><div className="ai-import-actions"><button type="button" className="secondary-action" onClick={copy}>Sao chép prompt</button>{notice&&<small role="status">{notice}</small>}</div></details>;
}
