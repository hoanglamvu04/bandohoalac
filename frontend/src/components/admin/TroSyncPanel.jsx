import {useEffect,useState} from 'react';
import {getTroSyncStatus,issueTroSyncKey,revokeTroSyncKey} from '../../services/api.js';
export default function TroSyncPanel(){
 const [status,setStatus]=useState(null),[secret,setSecret]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(){setError('');try{setStatus(await getTroSyncStatus());}catch(e){setError(e.message);}}
 useEffect(()=>{void load();},[]);
 async function issue(){
  if(!window.confirm('Cấp khóa ghi mới cho TRỌ HÒA LẠC? Khóa cũ sẽ mất hiệu lực ngay.'))return;
  setBusy(true);setSecret('');setError('');
  try{const data=await issueTroSyncKey();setSecret(data.key);await load();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function revoke(){
  if(!window.confirm('Thu hồi khóa ghi? Các tin đã đồng bộ sẽ hết hiệu lực theo thời hạn snapshot.'))return;
  setBusy(true);setSecret('');setError('');
  try{await revokeTroSyncKey();await load();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const date=v=>v?new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa có';
 return <section className="devapi-panel" aria-label="Đồng bộ TRỌ HÒA LẠC">
  <h2>Khóa ghi HM9 — TRỌ HÒA LẠC</h2><p>Chỉ dùng trên backend TRỌ HÒA LẠC. Khóa đọc và khóa nhúng không có quyền ghi.</p>
  <p><code>PUT /api/integrations/v1/trohoalac/snapshot</code></p>
  {error&&<p role="alert">{error}</p>}
  {status&&<><p><b>{status.keyActive?'Khóa đang hoạt động':'Chưa có khóa hoạt động'}</b>{status.last4?' · ••••'+status.last4:''}</p>
  <p>Tin đang hiệu lực: <b>{status.activeCount}</b> · Snapshot gần nhất: {status.lastSnapshotCount} tin</p>
  <p>Ghi nhận: {date(status.generatedAt)} · Hết hạn: {date(status.expiresAt)} · Dùng khóa gần nhất: {date(status.lastUsedAt)}</p></>}
  <button type="button" className="primary-action" disabled={busy} onClick={issue}>{status?.keyActive?'Xoay khóa ghi':'Cấp khóa ghi'}</button>{' '}
  <button type="button" className="secondary-action" disabled={busy||!status?.keyActive} onClick={revoke}>Thu hồi khóa</button>{' '}
  <button type="button" className="secondary-action" disabled={busy} onClick={load}>Làm mới</button>
  {secret&&<div role="status"><p><b>Sao chép ngay. Khóa chỉ hiển thị một lần.</b> Không đưa vào HTML, URL, Git hoặc chat.</p>
  <input aria-label="Khóa ghi mới" readOnly value={secret} onFocus={e=>e.currentTarget.select()}/>
  <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(secret);}catch{setError('Không sao chép tự động được; hãy chọn khóa và sao chép.');}}}>Sao chép</button>
  <button type="button" onClick={()=>setSecret('')}>Ẩn khóa</button></div>}
  <p>Hệ thống chỉ nhận snapshot đúng hợp đồng, 500 tin / 1 MiB. Tin hết hạn 15 phút; dữ liệu người dùng đăng thông thường vẫn phải duyệt.</p>
 </section>;
}
