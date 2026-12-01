import {useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,FileSpreadsheet,Download,CheckCircle,Upload} from 'lucide-react';
import {client} from '../../services/api.js';
import './admin-housing.css';
import './admin-housing-ops.css';
import './admin-housing-import.css';

const modes={
 LISTINGS:{label:'Tin bất động sản',header:'name,address,lat,lng,transaction_type,property_type,area_m2,price_vnd,contact_name,phone,advertiser_role,description',help:'SALE hoặc RENT; property_type: LAND, HOUSE, APARTMENT, VILLA, COMMERCIAL, OTHER. advertiser_role: OWNER, BROKER, MANAGER, OTHER (hoặc trống). Giá VND; nếu thuê là giá tháng. Tọa độ phải đúng phạm vi bản đồ. Tin nhập mới luôn chờ duyệt.'},
 CONTACTS:{label:'Chủ nhà / chủ trọ / môi giới',header:'name,role,phone,place_id',help:'role: OWNER, LANDLORD, BROKER, MANAGER, OTHER. phone có thể trống. place_id có thể trống; nếu nhập, liên hệ được gắn với đúng hồ sơ có sẵn. Không tự chuyển quyền sở hữu.'},
 ROOMS:{label:'Danh mục phòng theo tòa nhà',header:'place_id,label,area_m2,monthly_rent_vnd,deposit_vnd,total_rooms,available_rooms',help:'place_id là ID tin cho thuê hiện có. Mỗi loại phòng một dòng. Phải đưa đủ toàn bộ loại phòng của mỗi tòa nhà, vì đây là thay thế danh mục đã duyệt, không phải cập nhật từng phần. deposit_vnd có thể trống.'}
};
const error=e=>e?.response?.data?.error||e?.message||'Có lỗi khi xử lý.';
function template(mode){
 const blob=new Blob(['\uFEFF'+modes[mode].header+'\r\n'],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='hola-housing-'+mode.toLowerCase()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function AdminHousingImport(){
 const [mode,setMode]=useState('LISTINGS'),[csv,setCsv]=useState(''),[name,setName]=useState('');
 const [preview,setPreview]=useState(null),[receipt,setReceipt]=useState(null),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const fileRef=useRef(null);
 function reset(){setCsv('');setName('');setPreview(null);setReceipt(null);setChecked(false);setMessage('');if(fileRef.current)fileRef.current.value='';}
 function switchMode(value){setMode(value);reset();}
 async function loadFile(e){
  const file=e.target.files?.[0];reset();if(!file)return;
  if(!/\.csv$/i.test(file.name)||file.size>256*1024){setMessage('Chọn CSV UTF-8 không quá 256 KB. Với Excel, Save As → CSV UTF-8.');return;}
  setBusy(true);
  try{const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());setCsv(raw);setName(file.name);}
  catch{setMessage('File không phải CSV UTF-8 hợp lệ.');}
  finally{setBusy(false);}
 }
 async function check(){
  if(!csv||busy)return;setBusy(true);setChecked(false);setPreview(null);setReceipt(null);setMessage('');
  try{const {data}=await client.post('/admin/housing/import/preview',{mode,csv});setPreview(data);}
  catch(e){setMessage(error(e));}finally{setBusy(false);}
 }
 async function commit(){
  if(!preview?.ticket||!checked||busy)return;
  if(!window.confirm('Xác nhận nhập cả lô dữ liệu đã kiểm tra?'))return;
  setBusy(true);setMessage('');
  try{const {data}=await client.post('/admin/housing/import/commit',{mode,csv,ticket:preview.ticket,confirmed:true});setReceipt(data);setPreview(null);setChecked(false);setCsv('');setName('');if(fileRef.current)fileRef.current.value='';}
  catch(e){setMessage(error(e));if(e?.response?.status===409){setPreview(null);setChecked(false);}}
  finally{setBusy(false);}
 }
 return <main className="admin-page page-container ah-page ahi-page">
  <Link className="ah-back" to="/admin/housing"><ArrowLeft size={16}/> Quản lý bất động sản</Link>
  <header className="ah-header"><div><span className="eyebrow">HOLA MAPS · DỮ LIỆU</span><h1><FileSpreadsheet size={27}/> Nhập bất động sản hàng loạt</h1><p>Kiểm tra toàn bộ CSV trước khi ghi. Không tự công khai tin mới hoặc gộp hồ sơ trùng.</p></div></header>
  <div className="aho-section">
   <h2>1. Chọn loại dữ liệu</h2>
   <label>Loại dữ liệu<select disabled={busy} value={mode} onChange={e=>switchMode(e.target.value)}>{Object.entries(modes).map(([k,m])=><option key={k} value={k}>{m.label}</option>)}</select></label>
   <p>{modes[mode].help}</p>
   <p>Excel: lưu theo định dạng CSV UTF-8, phân cách bằng dấu phẩy. Giữ nguyên tên cột; nhập số thuần, dấu chấm cho số thập phân; cột điện thoại và ID định dạng Text để không mất số 0 hoặc làm tròn. Tối đa 50 dòng/lô.</p>
   <button type="button" className="ah-secondary ahi-fit" disabled={busy} onClick={()=>template(mode)}><Download size={16}/> Tải mẫu CSV</button>
   <h2>2. Chọn file và kiểm tra</h2>
   <label>File CSV UTF-8<input type="file" ref={fileRef} disabled={busy} accept=".csv,text/csv" onChange={loadFile}/></label>
   {name&&<p>{name}</p>}
   <button type="button" className="ah-primary ahi-fit" disabled={!csv||busy} onClick={check}><Upload size={16}/> {busy?'Đang xử lý…':'Kiểm tra dữ liệu'}</button>
   {message&&<p className="ah-error" role="alert">{message}</p>}
  </div>
  {preview&&<section className="aho-section">
   <h2>3. Kết quả kiểm tra (chưa ghi dữ liệu)</h2>
   <div className="aho-metrics"><div><small>Tổng dòng</small><strong>{preview.summary.rows}</strong></div><div><small>Hợp lệ</small><strong>{preview.summary.valid}</strong></div><div><small>Dòng lỗi</small><strong>{preview.summary.errors}</strong></div></div>
   <p>{preview.summary.warnings} dòng có lưu ý. Dữ liệu lỗi sẽ chặn cả lô; sửa file rồi kiểm tra lại.</p>
   <div className="aho-room-table"><table><thead><tr><th>Dòng</th><th>Hồ sơ</th><th>Kết quả</th></tr></thead><tbody>{preview.rows.map(r=><tr key={r.row}><td>{r.row}</td><td>{r.label}</td><td className={r.errors.length?'ah-error':''}>{r.errors.length?r.errors.join('; '):r.warnings.length?r.warnings.join('; '):'Hợp lệ'}</td></tr>)}</tbody></table></div>
   {preview.ticket&&<><p className="ah-policy">Kết quả kiểm tra có hiệu lực 10 phút. Hệ thống kiểm tra lại khi nhập. Nếu dữ liệu đã đổi, phải kiểm tra lại. {mode==='LISTINGS'?'Tin mới chỉ vào hàng chờ duyệt.':mode==='ROOMS'?'Toàn bộ loại phòng của từng hồ sơ sẽ được thay thế sau xác nhận.':'Chỉ tạo liên hệ mới, không sửa liên hệ có sẵn.'}</p>
    <label className="aho-check"><input type="checkbox" checked={checked} disabled={busy} onChange={e=>setChecked(e.target.checked)}/> {mode==='LISTINGS'?'Tôi đã xác minh vị trí, thông tin, quyền sử dụng dữ liệu và sự đồng ý hiển thị thông tin liên hệ của từng tin; đã đọc các lưu ý.':mode==='CONTACTS'?'Tôi có quyền lưu và sử dụng các liên hệ này, đã kiểm tra chính xác tài sản liên kết.':'Tôi đã xác nhận với người phụ trách toàn bộ loại phòng, giá, số phòng thực tế; đồng ý thay danh mục cũ.'}</label>
    <button type="button" className="ah-primary ahi-fit" disabled={!checked||busy} onClick={commit}>Xác nhận nhập {preview.summary.operations} hồ sơ</button>
   </>}
  </section>}
  {receipt&&<section className="aho-section" role="status"><h2><CheckCircle size={20}/> {receipt.replayed?'Lô này đã được ghi trước đó':'Đã nhập thành công'}</h2><p>{receipt.rows} dòng, {receipt.operations} hồ sơ. {mode==='LISTINGS'?'Chưa xuất bản tin mới; chuyển tới hàng chờ duyệt.':'Đã cập nhật dữ liệu theo lô.'}</p><Link className="ah-secondary ahi-fit" to={mode==='LISTINGS'?'/admin/contributions?housing=1':'/admin/housing/operations?view='+(mode==='CONTACTS'?'contacts':'buildings')}>Xem kết quả</Link></section>}
 </main>;
}
