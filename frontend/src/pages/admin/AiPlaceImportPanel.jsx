import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {FileJson,Upload,RefreshCw,Check,AlertTriangle} from 'lucide-react';
import {previewAiPlaceImport,stageAiPlaceImport,getAiPlaceImports,createAiPlaceDraft,rejectAiPlaceImport,uploadAiPlacePhotos} from '../../services/api.js';
import {AiPlaceComparison,AiPlaceMapPreview,AiPlaceBatchReview,AiPlaceHistory,AiPlaceStaffGuide,aiIssueLabel} from './AiPlaceReviewTools.jsx';
import {reviewAiPlaceImport,enrichAiPlaceImport,rollbackAiPlaceImport,reopenAiPlaceImport} from '../../services/api.js';
import AiPlaceEditor,{localIssues,evidenceLabels,editablePlace} from './AiPlaceEditor.jsx';
import {saveAiPlaceReview} from '../../services/api.js';
import './ai-place-import.css';

const MAX_ROWS=100,MAX_BYTES=512*1024;
const labels={MISSING_CATEGORY:'Thiếu danh mục',MISSING_COORDINATES:'Thiếu tọa độ',OUTSIDE_COVERAGE:'Ngoài vùng phục vụ',MISSING_OBSERVATION_DATE:'Thiếu ngày ghi nhận',MISSING_EVIDENCE:'Thiếu nguồn xác minh/quyền sử dụng',PROFILE_SOURCE_MISMATCH:'Nguồn hồ sơ chuyên sâu không khớp',POSSIBLE_DUPLICATE:'Nghi trùng'};
const statusLabels={REVIEW:'Chờ kiểm tra',DRAFT_CREATED:'Đã tạo địa điểm chờ duyệt',REJECTED:'Đã bỏ qua',ENRICHED:'Đã bổ sung địa điểm',ROLLED_BACK:'Đã hoàn tác bổ sung'};
const example={schemaVersion:1,places:[{name:'Tên địa điểm thực tế',categorySlug:null,subtype:null,address:null,commune:null,lat:null,lng:null,phone:null,website:null,facebook:null,openingHours:null,description:null,priceLevel:null,referenceUrl:null,sources:[],images:[],observedOn:null,localProfile:null,verificationStatus:'UNVERIFIED',status:'PENDING'}]};
const pretty=v=>JSON.stringify(v,null,2);
function parseBatch(value){
 let parsed;try{parsed=JSON.parse(value);}catch{throw Error('JSON chưa hợp lệ. Chỉ dán JSON, không kèm dấu khối code hoặc văn bản ngoài JSON.');}
 if(!parsed||parsed.schemaVersion!==1||!Array.isArray(parsed.places)||Object.keys(parsed).some(k=>!['schemaVersion','places'].includes(k))||!parsed.places.length||parsed.places.length>MAX_ROWS)throw Error('Cần schemaVersion: 1 và places gồm 1–100 hồ sơ.');
 if(new TextEncoder().encode(JSON.stringify(parsed)).length>MAX_BYTES)throw Error('Mỗi lần nhập tối đa 512 KiB.');
 return parsed;
}
function Matches({matches=[]}){
 return !!matches.length&&<ul className="ai-import-matches">{matches.map(m=><li key={m.kind+':'+m.id}>
  {m.kind==='PLACE'?<Link to={'/admin/places?place='+m.id}>{m.name} — địa điểm #{m.id}</Link>:<span>{m.name} — {m.kind==='AI_QUEUE'?'hàng chờ AI':'hàng chờ nguồn'} #{m.id}</span>}
  {m.distanceMeters!=null?' · '+m.distanceMeters+' m':''} · {m.status}
 </li>)}</ul>;
}
function ReviewCard({item,onChanged,onSaved,onDirty,otherDirty}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(()=>pretty(item.reviewedData||item.data)),[confirmed,setConfirmed]=useState(false),[queueReviewed,setQueueReviewed]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[check,setCheck]=useState(null),[notice,setNotice]=useState('');
 const [mapOpen,setMapOpen]=useState(false);
 const [verified,setVerified]=useState(false);
 const [savedItem,setSavedItem]=useState(item);
 const version=savedItem.dataVersion;
 const dirty=draft!==pretty(savedItem.reviewedData||savedItem.data);
 const [photos,setPhotos]=useState([]),[rights,setRights]=useState(''),[permission,setPermission]=useState('');
 const fileRef=useRef(null);
 async function run(fn){setBusy(true);setError('');setNotice('');setCheck(null);setVerified(false);try{await fn();}catch(e){setError(e.message);setCheck(e.details||null);}finally{setBusy(false);}}
 function parseDraft(){let p;try{p=JSON.parse(draft);}catch{throw Error('JSON hồ sơ không hợp lệ.');}return p;}
 function edit(value){onDirty(item.id,value!==pretty(savedItem.reviewedData||savedItem.data));setVerified(false);setDraft(value);setConfirmed(false);setQueueReviewed(false);setCheck(null);setError('');setNotice('');setMapOpen(false);}
 async function verify(){await run(async()=>{const row=await reviewAiPlaceImport(item.id,{place:parseDraft(),dataVersion:version});setCheck(row);setVerified(true);setNotice('Đã đối chiếu dữ liệu hiện có. Chưa xác minh nguồn thay cho nhân sự.');});}
 async function save(){
  await run(async()=>{const saved=await saveAiPlaceReview(item.id,{place:parseDraft(),dataVersion:version});setSavedItem(saved);setDraft(pretty(saved.reviewedData||saved.data));setConfirmed(false);setQueueReviewed(false);setCheck(null);setNotice('Đã lưu hồ sơ đang bổ sung. Chưa công khai.');onDirty(item.id,false);onSaved(saved);});
 }
 function selectPhotos(files){
  const f=Array.from(files);if(f.length>5||f.some(v=>!['image/jpeg','image/png','image/webp'].includes(v.type))){setError('Chỉ chọn tối đa 5 ảnh JPG, PNG hoặc WEBP mỗi lượt.');setPhotos([]);if(fileRef.current)fileRef.current.value='';return;}
  setError('');setPhotos(f);
 }
 async function create(){
  if(otherDirty||!confirmed||!canCreate||!window.confirm('Tạo địa điểm PENDING từ hồ sơ đã đối chiếu? Chưa công khai lên bản đồ.'))return;
  await run(async()=>{const r=await createAiPlaceDraft(item.id,{place:parseDraft(),confirmed:true,queueMatchesReviewed:queueReviewed,dataVersion:version});setNotice('Đã tạo địa điểm #'+r.placeId+' ở trạng thái chờ duyệt.');onChanged();});
 }
 async function enrich(target,fields){
  if(otherDirty||!confirmed||!fields.length||!window.confirm('Bổ sung các trường còn trống đã chọn vào địa điểm #'+target.placeId+'? Không ghi đè trường đã có.'))return;
  await run(async()=>{await enrichAiPlaceImport(item.id,{place:parseDraft(),placeId:target.placeId,fields,version:target.version,confirmed:true,dataVersion:version});onChanged();});
 }
 async function rollback(){
  if(!window.confirm('Hoàn tác đúng các trường đã bổ sung? Hệ thống sẽ chặn nếu địa điểm đã thay đổi.'))return;
  await run(async()=>{await rollbackAiPlaceImport(item.id);onChanged();});
 }
 async function reopen(){
  if(!window.confirm('Mở lại hồ sơ đã bỏ qua?'))return;
  await run(async()=>{await reopenAiPlaceImport(item.id);onChanged();});
 }
 async function reject(){if(!window.confirm('Bỏ qua hồ sơ này? Không xóa địa điểm khác.'))return;await run(async()=>{await rejectAiPlaceImport(item.id);onChanged();});}
 async function upload(){
  if(!photos.length||!rights||!permission.trim())return;
  if(!window.confirm('Xác nhận bạn có quyền sử dụng và lưu trữ những ảnh đã chọn?'))return;
  await run(async()=>{const result=await uploadAiPlacePhotos(item.id,photos,{rights,permissionRef:permission.trim()});setPhotos([]);setRights('');setPermission('');if(fileRef.current)fileRef.current.value='';setNotice('Đã lưu '+result.count+' ảnh vào hồ sơ.');});
 }
 const p=savedItem.reviewedData||savedItem.data;
 let draftPoint=null;try{draftPoint=JSON.parse(draft);}catch{}
 const missing=localIssues(draftPoint);
 const canCreate=verified&&!!check&&missing.length===0&&(check.issues||[]).every(i=>i==='POSSIBLE_DUPLICATE')&&!(check.matches||[]).some(m=>m.kind==='PLACE')&&(!(check.matches||[]).length||queueReviewed);
 const assessment=savedItem.assessment;
 const readiness=assessment?.issues?.includes('POSSIBLE_DUPLICATE')?'Nghi trùng — cần đối chiếu':(assessment?.issues?.length||localIssues(p).length)?'Thiếu thông tin hoặc căn cứ':'Đủ dữ liệu cơ bản — cần đối chiếu';
 return <article className="ai-import-record">
  <div className="ai-import-record-head"><div><strong>{p.name}</strong><small>#{item.id} · {statusLabels[item.status]||item.status} · {p.categorySlug||'Chưa phân loại'}</small></div>
   {item.status==='REVIEW'&&<small className="ai-v3-readiness">{readiness}</small>}
   {item.placeId&&<Link to={'/admin/places?place='+item.placeId}>Mở địa điểm #{item.placeId}</Link>}
   {item.enrichedPlaceId&&<Link to={'/admin/places?place='+item.enrichedPlaceId}>Địa điểm đã bổ sung #{item.enrichedPlaceId}</Link>}
  </div>
  <p>{p.address||'Chưa có địa chỉ'} · {p.lat==null?'Chưa có tọa độ':p.lat+', '+p.lng}</p>
  <small>Nguồn: {p.sources?.length||0} · Ảnh tham khảo: {p.images?.length||0} · Ghi nhận: {p.observedOn||'Chưa rõ'}</small>
  {error&&<p role="alert" className="ai-import-error">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {check&&<><p>{(check.issues||[]).map(i=>labels[i]||i).join(' · ')||'Không có lỗi bắt buộc'}</p>
   {!!check.missingEvidence?.length&&<small>Thiếu căn cứ: {check.missingEvidence.map(k=>evidenceLabels[k]||k).join(', ')}</small>}<Matches matches={check.matches}/></>}
  {item.status==='ENRICHED'&&<div className="ai-import-actions"><small>Trường đã bổ sung: {item.enrichedFields?.join(', ')||'—'}</small><button type="button" className="secondary-action" disabled={busy||otherDirty||!item.enrichedPlaceId} onClick={rollback}>Hoàn tác bổ sung</button></div>}
  {item.status==='REJECTED'&&<div className="ai-import-actions"><button type="button" className="secondary-action" disabled={busy||otherDirty} onClick={reopen}>Mở lại hồ sơ</button></div>}
  {item.status==='REVIEW'&&<>
   <div className="ai-import-actions">
    <button type="button" className="secondary-action" disabled={busy} onClick={()=>{if(editing&&dirty&&!window.confirm('Hồ sơ chưa lưu. Đóng biểu mẫu và bỏ thay đổi?'))return;if(editing&&dirty){edit(pretty(savedItem.reviewedData||savedItem.data));}setEditing(x=>!x);}}>{editing?'Đóng hồ sơ':'Xem & bổ sung'}</button>
    <button type="button" className="secondary-action" disabled={busy||otherDirty||dirty} onClick={reject}>Bỏ qua</button>
   </div>
   {editing&&<div className="ai-import-editor">
    <AiPlaceEditor place={draftPoint} busy={busy} onChange={v=>edit(pretty(v))}/>
    <details><summary>Xem JSON nâng cao</summary><label>JSON hồ sơ đã đối chiếu<textarea rows={12} value={draft} disabled={busy} onChange={e=>edit(e.target.value)}/></label><button type="button" className="secondary-action" disabled={busy||!dirty} onClick={()=>{if(window.confirm('Bỏ chỉnh sửa chưa lưu và khôi phục bản đã lưu?'))edit(pretty(savedItem.reviewedData||savedItem.data));}}>Khôi phục bản đã lưu</button><details><summary>JSON gốc (chỉ đọc)</summary><textarea aria-label="JSON gốc" readOnly value={pretty(item.data)}/></details></details>
    <div className="ai-v3-checklist" role="status"><strong>{missing.length?'Cần bổ sung trước khi tạo địa điểm':'Đủ dữ liệu cơ bản — cần kiểm tra trên máy chủ'}</strong>{missing.length>0&&<ul>{missing.map(m=><li key={m}>{m}</li>)}</ul>}{dirty&&<p>Thay đổi chưa lưu. Duyệt nhóm chỉ dùng bản đã lưu.</p>}</div>
    <button type="button" className="secondary-action" disabled={busy||!dirty||!version||!editablePlace(draftPoint)} onClick={save}>Lưu hồ sơ đang bổ sung</button>
    <p>Điền tọa độ thực tế, nguồn được phép sử dụng và ngày ghi nhận. Giữ null nếu chưa biết. Các URL tham khảo không tự chứng minh quyền sử dụng.</p>
    <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={busy||!editablePlace(draftPoint)} onClick={verify}>Kiểm tra lại hồ sơ</button><button type="button" className="secondary-action" disabled={busy} aria-expanded={mapOpen} onClick={()=>setMapOpen(x=>!x)}>{mapOpen?'Đóng bản đồ':'Xem trước vị trí'}</button></div>
    {mapOpen&&<AiPlaceMapPreview place={draftPoint}/>}
    {verified&&check?.targets?.length>0&&<AiPlaceComparison targets={check.targets} confirmed={confirmed} busy={busy||otherDirty} onApply={enrich}/>}

    <label className="ai-import-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Tôi đã kiểm tra thông tin, tọa độ, nguồn độc lập và quyền sử dụng; dữ liệu không lấy trái phép từ Google Maps hay nguồn khác.</label>
    <label className="ai-import-check"><input type="checkbox" checked={queueReviewed} disabled={busy} onChange={e=>setQueueReviewed(e.target.checked)}/> Tôi đã đối chiếu các hồ sơ nghi trùng trong hàng chờ (nếu có).</label>
    <button type="button" className="primary-action" disabled={busy||otherDirty||!confirmed||!canCreate} onClick={create}>Tạo địa điểm chờ duyệt</button>
   </div>}
  </>}
  {item.status==='DRAFT_CREATED'&&item.placeStatus==='PENDING'&&<div className="ai-import-editor">
   <h4>Ảnh được phép sử dụng</h4>
   <p>Chọn tối đa 5 file JPG, PNG hoặc WEBP mỗi lượt. Không tải từ URL, không ảnh chưa được cấp quyền.</p>
   {!!p.images?.length&&<details><summary>URL ảnh tham khảo ({p.images.length})</summary><ul>{p.images.map((image,i)=><li key={i}><small>{image.url} — {image.rights}</small></li>)}</ul></details>}
   <div className="ai-v3-drop" tabIndex={0} aria-label="Kéo thả hoặc dán ảnh" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)selectPhotos(e.dataTransfer.files);}} onPaste={e=>{if(!busy&&e.clipboardData.files.length){e.preventDefault();selectPhotos(e.clipboardData.files);}}}><p>Kéo thả hoặc dán ảnh vào đây (Ctrl+V)</p><label>Chọn ảnh<input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp" multiple disabled={busy} onChange={e=>selectPhotos(e.target.files||[])}/></label></div>{photos.length>0&&<ul>{photos.map((f,i)=><li key={i}>{f.name} <button type="button" disabled={busy} onClick={()=>{setPhotos(old=>old.filter((_,j)=>i!==j));if(fileRef.current)fileRef.current.value='';}}>Bỏ ảnh</button></li>)}</ul>}
   <label>Quyền sử dụng<select aria-label="Quyền sử dụng" value={rights} disabled={busy} onChange={e=>setRights(e.target.value)}><option value="">Chọn căn cứ</option><option value="SELF_CREATED">Ảnh tự chụp</option><option value="OWNER_PERMISSION">Chủ sở hữu cho phép</option><option value="LICENSED">Giấy phép sử dụng phù hợp</option></select></label>
   <label>Căn cứ quyền (không nhập thông tin riêng tư)<input value={permission} maxLength={240} disabled={busy} onChange={e=>setPermission(e.target.value)} placeholder="Ví dụ: mã biên bản bàn giao ảnh"/></label>
   <button className="primary-action" type="button" disabled={busy||!photos.length||!rights||!permission.trim()} onClick={upload}><Upload size={16}/> Lưu {photos.length||''} ảnh</button>
  </div>}
 </article>;
}

export default function AiPlaceImportPanel(){
 const [expanded,setExpanded]=useState(false),[text,setText]=useState(''),[preview,setPreview]=useState(null),[result,setResult]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[fileInfo,setFileInfo]=useState('');
 const [readinessFilter,setReadinessFilter]=useState('ALL');
 const [dirtyIds,setDirtyIds]=useState([]);
 function markDirty(id,dirty){setDirtyIds(old=>dirty?(old.includes(id)?old:[...old,id]):old.filter(x=>x!==id));}
 const hasDirty=dirtyIds.length>0;
 useEffect(()=>{if(!hasDirty)return;const warn=e=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[hasDirty]);
 const [items,setItems]=useState([]),[status,setStatus]=useState('REVIEW'),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  if(!expanded)return;
  let active=true;setLoading(true);setLoadError('');
  getAiPlaceImports({status,offset}).then(data=>{if(active){setItems(data.items||[]);setMore(Boolean(data.hasMore));}}).catch(e=>{if(active){setItems([]);setMore(false);setLoadError(e.message);}}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[expanded,status,offset,refresh]);
 function change(value){setText(value);setPreview(null);setResult(null);setError('');}
 async function readFiles(e){
  const files=Array.from(e.target.files||[]);e.target.value='';
  if(!files.length)return;
  setBusy(true);setError('');setFileInfo('');
  try{
   if(files.length>20||files.reduce((n,f)=>n+f.size,0)>MAX_BYTES)throw Error('Tối đa 20 file JSON và tổng 512 KiB.');
   const places=[];
   for(const file of files){
    if(!file.name.toLowerCase().endsWith('.json'))throw Error('Chỉ nhận file .json.');
    const doc=parseBatch(await file.text());places.push(...doc.places);
   }
   const combined={schemaVersion:1,places};parseBatch(JSON.stringify(combined));
   change(pretty(combined));setFileInfo('Đã gộp '+files.length+' file, '+places.length+' hồ sơ.');
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function runPreview(){setBusy(true);setError('');setPreview(null);setResult(null);try{const payload=parseBatch(text);setPreview(await previewAiPlaceImport(payload));}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function stage(){
  if(hasDirty||!preview?.newCount||!window.confirm('Lưu '+preview.newCount+' hồ sơ hợp lệ mới vào hàng chờ? Hồ sơ lỗi không nhập, không tự xuất bản.'))return;
  setBusy(true);setError('');
  try{const r=await stageAiPlaceImport(parseBatch(text));setResult(r);setPreview(null);setStatus('REVIEW');setOffset(0);setRefresh(x=>x+1);}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const readyKind=item=>item.assessment?.issues?.includes('POSSIBLE_DUPLICATE')?'DUPLICATE':(item.assessment?.issues?.length||localIssues(item.reviewedData||item.data).length)?'INCOMPLETE':'READY';
 const visibleItems=items.filter(item=>readinessFilter==='ALL'||(item.status==='REVIEW'&&readyKind(item)===readinessFilter));
 return <section className="admin-import-panel ai-place-import" aria-label="HOLA AI Data Import">
  <div className="ai-import-header"><FileJson size={24}/><div><h3>HOLA AI Data Import</h3><p>Dán JSON từ ChatGPT hoặc chọn nhiều file. Hàng chờ riêng cho tiện ích địa phương; không tự đăng.</p></div><button type="button" className="secondary-action" disabled={hasDirty} aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{expanded?'Thu gọn':'Mở nhập JSON'}</button></div>
  {expanded&&<>
   <div className="ai-import-actions"><label className="secondary-action ai-import-file"><Upload size={16}/> Chọn nhiều file JSON<input aria-label="Chọn nhiều file JSON" type="file" accept=".json,application/json" multiple disabled={busy} onChange={readFiles}/></label>
    <button type="button" className="secondary-action" disabled={busy} onClick={()=>{if(!text.trim()||window.confirm('Thay nội dung bằng mẫu trống?')){change(pretty(example));setFileInfo('');}}}>Dùng mẫu trống</button></div>
   {fileInfo&&<small>{fileInfo}</small>}
   <label className="ai-import-editor">Nội dung JSON<textarea aria-label="Nội dung JSON" rows={8} placeholder='{"schemaVersion":1,"places":[...]}' value={text} disabled={busy} onChange={e=>{change(e.target.value);setFileInfo('');}}/></label>
   <small>Tối đa 100 hồ sơ/512 KiB. Chưa biết tọa độ vẫn có thể lưu chờ. Không chấp nhận dữ liệu BĐS trong luồng này.</small>
   <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={busy||!text.trim()} onClick={runPreview}>Kiểm tra JSON</button>
    <button type="button" className="primary-action" disabled={busy||hasDirty||!preview?.newCount} onClick={stage}>Nhập vào hàng chờ</button></div>
   {error&&<p className="ai-import-error" role="alert">{error}</p>}
   {preview&&<div role="status"><strong>{preview.validCount} đúng cấu trúc · {preview.newCount} hồ sơ mới</strong><p>Đủ dữ liệu để đối chiếu: {preview.rows.filter(r=>r.valid&&!r.issues?.length).length} · Cần bổ sung hoặc nghi trùng: {preview.rows.filter(r=>r.valid&&r.issues?.length).length}. Đúng cấu trúc không có nghĩa đã đủ điều kiện tạo địa điểm.</p><div className="ai-import-preview">{preview.rows.map(r=><div key={r.index}><b>{r.index+1}. {r.name||'Hồ sơ lỗi'}</b>
    <small>{r.valid?r.alreadyStaged?'Đã có / trùng trong file':r.issues.length?r.issues.map(i=>labels[i]||i).join(' · '):'Đủ cấu trúc, cần nhân sự đối chiếu':r.error}</small>{r.zone&&<small>Vùng sản phẩm: {r.zone.name}</small>}<Matches matches={r.matches}/></div>)}</div></div>}
   {result&&<div role="status"><Check size={16}/> Đã lưu {result.stagedCount} hồ sơ; {result.rows.filter(r=>r.status==='EXISTS').length} đã có; {result.rows.filter(r=>r.status==='INVALID').length} lỗi. Chưa công khai.</div>}
   <div className="ai-import-queue-head"><h4>Hàng chờ AI</h4><select aria-label="Trạng thái hàng chờ AI" disabled={hasDirty} value={status} onChange={e=>{setStatus(e.target.value);setReadinessFilter('ALL');setOffset(0);}}><option value="REVIEW">Chờ kiểm tra</option><option value="DRAFT_CREATED">Đã tạo địa điểm</option><option value="REJECTED">Đã bỏ qua</option><option value="ENRICHED">Đã bổ sung</option><option value="ROLLED_BACK">Đã hoàn tác</option><option value="ALL">Tất cả</option></select><button type="button" className="secondary-action" disabled={hasDirty} onClick={()=>setRefresh(x=>x+1)}><RefreshCw size={15}/> Làm mới</button></div>
   {hasDirty&&<p className="ai-v3-warning" role="status">Có {dirtyIds.length} hồ sơ chưa lưu. Hãy lưu hoặc đóng và bỏ chỉnh sửa trước khi đổi trang, làm mới hay duyệt nhóm.</p>}
   <label>Phân loại hồ sơ trên trang này<select disabled={hasDirty} value={readinessFilter} onChange={e=>setReadinessFilter(e.target.value)}><option value="ALL">Tất cả</option><option value="READY">Đủ dữ liệu cơ bản</option><option value="INCOMPLETE">Thiếu thông tin</option><option value="DUPLICATE">Nghi trùng</option></select></label>
   <AiPlaceStaffGuide/>
   <AiPlaceHistory refresh={refresh}/>
   {!loading&&!loadError&&items.some(item=>item.status==='REVIEW')&&<AiPlaceBatchReview key={status+':'+offset+':'+refresh+':'+items.map(i=>i.dataVersion||i.id).join(',')} blocked={hasDirty} items={visibleItems.filter(item=>item.status==='REVIEW')} onChanged={()=>{setStatus('ALL');setOffset(0);setRefresh(x=>x+1);}}/>}
   {loadError&&<p role="alert"><AlertTriangle size={16}/> {loadError}</p>}
   {loading?<p>Đang tải…</p>:visibleItems.length?visibleItems.map(item=><ReviewCard key={item.id+':'+item.status+':'+refresh} item={item} onDirty={markDirty} otherDirty={dirtyIds.some(id=>id!==item.id)} onSaved={saved=>{setReadinessFilter('ALL');setItems(old=>old.map(x=>x.id===saved.id?saved:x));}} onChanged={()=>{setDirtyIds([]);setReadinessFilter('ALL');setStatus('ALL');setOffset(0);setRefresh(x=>x+1);}}/>):<p>Chưa có hồ sơ.</p>}
   <div className="ai-import-actions"><button type="button" className="secondary-action" disabled={loading||hasDirty||offset===0} onClick={()=>setOffset(x=>Math.max(0,x-25))}>Trang trước</button><small>Trang {offset/25+1}</small><button type="button" className="secondary-action" disabled={loading||hasDirty||!more} onClick={()=>setOffset(x=>x+25)}>Trang sau</button></div>
  </>}
 </section>;
}
