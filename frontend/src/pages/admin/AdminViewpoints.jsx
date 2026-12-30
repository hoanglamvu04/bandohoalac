import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Eye, EyeOff, ImagePlus, MapPin, Plus, RefreshCw, Save, Star, Trash2 } from 'lucide-react';
import { client } from '../../services/api.js';
import LocationPicker from '../../components/LocationPicker.jsx';
import { isInsideServiceCoverage } from '../../mapConfig.js';
import './admin-viewpoints.css';

const URL='/admin/viewpoints';
const MAX_VIEWPOINT_IMAGE_MB=20;
const MAX_VIEWPOINT_IMAGE_BYTES=MAX_VIEWPOINT_IMAGE_MB*1024*1024;
const empty={title:'',address:'',caption:'',author:'',rightsEvidence:'',takenOn:'',lat:'',lng:''};
const statuses={DRAFT:'Bản nháp',HIDDEN:'Đã ẩn',PUBLISHED:'Đang công khai'};
const errorText=e=>e?.response?.status===413?'Máy chủ từ chối dung lượng ảnh. Vui lòng báo Admin kiểm tra giới hạn tải lên.':(e?.response?.data?.error || e.message || 'Không thực hiện được thao tác.');
function formFrom(item){return Object.fromEntries(Object.keys(empty).map(k=>[k,item[k]??'']));}
function PrivateImage({itemId,imageId}){
  const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();let objectUrl;
    setUrl('');setFailed(false);
    client.get(URL+'/'+itemId+'/images/'+imageId,{responseType:'blob',signal:controller.signal}).then(({data})=>{
      if(controller.signal.aborted)return;
      objectUrl=window.URL.createObjectURL(data);setUrl(objectUrl);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>{controller.abort();if(objectUrl)window.URL.revokeObjectURL(objectUrl);};
  },[itemId,imageId]);
  return url&&!failed?<img src={url} alt="Ảnh góc nhìn" onError={()=>setFailed(true)}/>:<div className="viewpoint-photo-placeholder"><Camera size={22}/>{failed?'Không tải được ảnh':'Đang tải ảnh…'}</div>;
}

export default function AdminViewpoints(){
  const [items,setItems]=useState([]),[offset,setOffset]=useState(0),[more,setMore]=useState(false);
  const [item,setItem]=useState(null),[editing,setEditing]=useState(false),[form,setForm]=useState(empty);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [preview,setPreview]=useState(false),[showMap,setShowMap]=useState(false),[selectedFiles,setSelectedFiles]=useState([]);
  const [confirmed,setConfirmed]=useState(false);
  const dirty=editing&&JSON.stringify(form)!==JSON.stringify(item?formFrom(item):empty);
  const locked=item?.status==='PUBLISHED';
  const lat=form.lat===''?null:Number(form.lat),lng=form.lng===''?null:Number(form.lng);
  const located=lat!==null&&lng!==null&&isInsideServiceCoverage(lng,lat);
  const ready=Boolean(item&&!dirty&&located&&form.author.trim()&&form.rightsEvidence.trim()&&item.images.length);
  async function load(page=offset){const {data}=await client.get(URL,{params:{offset:page}});setItems(data.items);setMore(data.hasMore);setOffset(page);}
  useEffect(()=>{let active=true;setBusy(true);client.get(URL).then(({data})=>{if(active){setItems(data.items);setMore(data.hasMore);}}).catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[]);
  function reset(next){setItem(next);setForm(next?formFrom(next):{...empty});setEditing(true);setPreview(false);setConfirmed(false);setShowMap(false);setSelectedFiles([]);}
  function canLeave(){return !(dirty||selectedFiles.length)||window.confirm('Bỏ các thay đổi chưa lưu?');}
  async function run(work){if(busy)return;setBusy(true);setError('');setMessage('');try{await work();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  function newItem(){if(canLeave()){reset(null);setError('');setMessage('');}}
  function open(id){if(canLeave())run(async()=>{const {data}=await client.get(URL+'/'+id);reset(data);});}
  function set(k,v){setForm(prev=>({...prev,[k]:v}));setConfirmed(false);}
  function save(e){e.preventDefault();if((lat!==null||lng!==null)&&!located){setError('Hãy chọn đủ tọa độ hợp lệ trong vùng HOLA Maps hoặc để trống cả hai.');return;}
    run(async()=>{
      const payload={...form,lat,lng,takenOn:form.takenOn||null};
      const {data}=item?await client.put(URL+'/'+item.id,{...payload,version:item.version}):await client.post(URL,payload);
      reset(data);setMessage('Đã lưu góc nhìn. Ảnh và xuất bản được quản lý bên dưới.');await load();
    });
  }
  function chooseFiles(e){
    const files=Array.from(e.target.files||[]);
    e.target.value='';
    setConfirmed(false);
    setMessage('');
    const oversized=files.filter(file=>file.size>MAX_VIEWPOINT_IMAGE_BYTES);
    if(oversized.length){
      setSelectedFiles([]);
      setError('Ảnh vượt quá '+MAX_VIEWPOINT_IMAGE_MB+' MB: '+oversized.map(file=>file.name).join(', ')+'. Vui lòng chọn lại.');
      return;
    }
    setError('');
    setSelectedFiles(files.slice(0,Math.min(5,10-item.images.length)));
  }
  function upload(){if(!item||dirty||!selectedFiles.length)return;
    run(async()=>{
      let current=item;let remaining=[...selectedFiles];
      for(const file of selectedFiles){
        const data=new FormData();data.append('version',String(current.version));data.append('image',file);
        const result=await client.post(URL+'/'+current.id+'/images',data);
        current=result.data;remaining=remaining.slice(1);setItem(current);setSelectedFiles(remaining);
      }
      setMessage('Đã tải ảnh an toàn.');await load();
    });
  }
  function imageAction(id,action){if(action==='remove'&&!window.confirm('Xóa ảnh này khỏi góc nhìn?'))return;
    run(async()=>{const {data}=await client.post(URL+'/'+item.id+'/images/'+id,{action,confirmed:true,version:item.version});setItem(data);await load();});
  }
  function status(next){
    if(next==='PUBLISHED'&&(!ready||!confirmed))return;
    if(!window.confirm(next==='PUBLISHED'?'Xuất bản góc nhìn và các ảnh đã xác nhận quyền lên bản đồ công khai?':'Ẩn góc nhìn và toàn bộ ảnh khỏi bản đồ công khai?'))return;
    run(async()=>{const {data}=await client.post(URL+'/'+item.id+'/status',{status:next,confirmed:true,version:item.version});reset(data);setMessage(next==='PUBLISHED'?'Đã xuất bản lên Góc nhìn Hòa Lạc.':'Đã ẩn góc nhìn.');await load();});
  }
  return <main className="admin-page page-container viewpoints-admin">
    <div className="viewpoints-heading">
      <div><Link to="/admin" className="secondary-action"><ArrowLeft size={16}/> Admin</Link><h1>Quản lý Góc nhìn Hòa Lạc</h1><p>Đăng câu chuyện và hình ảnh lên lớp Góc nhìn, độc lập với dữ liệu HALO HOLA.</p></div>
      <div className="viewpoint-actions"><Link to="/halo" className="secondary-action"><Eye size={16}/> Xem bản đồ</Link><button className="primary-action" disabled={busy} onClick={newItem}><Plus size={17}/> Thêm góc nhìn</button></div>
    </div>
    <div aria-live="polite" className="viewpoint-notices">{error&&<p role="alert" className="viewpoint-error">{error}</p>}{message&&<p className="viewpoint-success">{message}</p>}</div>
    <div className="viewpoints-layout">
      <section className="viewpoints-panel">
        <div className="viewpoints-panel-heading"><h2>Góc nhìn do Admin đăng</h2><button type="button" className="secondary-action" disabled={busy} onClick={()=>run(()=>load())}><RefreshCw size={16}/> Làm mới</button></div>
        {!items.length&&!busy&&<p>Chưa có góc nhìn. Chọn “Thêm góc nhìn” để bắt đầu.</p>}
        {items.map(row=><button className={'viewpoint-list-item'+(item?.id===row.id?' selected':'')} key={row.id} onClick={()=>open(row.id)} disabled={busy}>
          <Camera size={21}/><span><strong>{row.title}</strong><small>{row.address||'Chưa có địa chỉ'} · {row.imageCount} ảnh</small></span><b className={'viewpoint-status '+row.status.toLowerCase()}>{statuses[row.status]}</b>
        </button>)}
        <div className="viewpoint-actions"><button className="secondary-action" disabled={busy||offset===0} onClick={()=>run(()=>load(Math.max(0,offset-30)))}>Trang trước</button><button className="secondary-action" disabled={busy||!more} onClick={()=>run(()=>load(offset+30))}>Trang sau</button></div>
        <Link className="secondary-action" to="/admin/halo-sync">Theo dõi dữ liệu đồng bộ HALO HOLA</Link>
      </section>
      {editing&&<section className="viewpoints-panel">
        <div className="viewpoints-panel-heading"><h2>{item?'Chỉnh sửa góc nhìn':'Tạo góc nhìn mới'}</h2>{item&&<b className={'viewpoint-status '+item.status.toLowerCase()}>{statuses[item.status]}</b>}</div>
        {locked&&<p>Góc nhìn đang công khai. Hãy ẩn trước khi chỉnh sửa để tránh thay đổi trực tiếp nội dung đã xuất bản.</p>}
        <form onSubmit={save}>
          <fieldset disabled={busy||locked} className="viewpoint-fields">
            <label>Tên góc nhìn<input required maxLength={200} value={form.title} onChange={e=>set('title',e.target.value)}/></label>
            <label>Địa chỉ<input maxLength={500} value={form.address} onChange={e=>set('address',e.target.value)}/></label>
            <label>Câu chuyện / mô tả<textarea rows={4} maxLength={4000} value={form.caption} onChange={e=>set('caption',e.target.value)}/></label>
            <label>Tác giả / nguồn ghi công<input maxLength={200} value={form.author} onChange={e=>set('author',e.target.value)}/></label>
            <label>Ngày chụp<input type="date" value={form.takenOn} onChange={e=>set('takenOn',e.target.value)}/></label>
            <label>Căn cứ quyền sử dụng toàn bộ ảnh (chỉ Admin xem)<textarea rows={3} maxLength={1000} value={form.rightsEvidence} onChange={e=>set('rightsEvidence',e.target.value)} placeholder="Ảnh tự chụp, văn bản đồng ý hoặc giấy phép…"/></label>
            <div className="viewpoint-coordinates"><label>Vĩ độ<input type="number" step="any" value={form.lat} onChange={e=>set('lat',e.target.value)}/></label><label>Kinh độ<input type="number" step="any" value={form.lng} onChange={e=>set('lng',e.target.value)}/></label></div>
            <button type="button" className="secondary-action" aria-expanded={showMap} onClick={()=>setShowMap(v=>!v)}><MapPin size={16}/> {showMap?'Đóng bản đồ':'Chọn vị trí trên bản đồ'}</button>
            {showMap&&<><p>Kéo bản đồ đến đúng vị trí. Không dùng vị trí mặc định nếu chưa xác nhận.</p><LocationPicker lat={lat} lng={lng} onChange={p=>{if(!p.initial){setForm(f=>({...f,lat:p.lat,lng:p.lng}));setConfirmed(false);}}}/></>}
            <small>{located?'Đã có tọa độ hợp lệ':'Chưa có tọa độ hợp lệ (có thể lưu nháp)'}</small>
            <button className="primary-action" type="submit"><Save size={16}/> {item?'Lưu thay đổi':'Lưu bản nháp'}</button>
          </fieldset>
        </form>
        {item&&<div className="viewpoint-media">
          <h3>Ảnh ({item.images.length}/10)</h3>
          <div className="viewpoint-image-grid">{item.images.map((image,index)=><article key={image.id}><PrivateImage itemId={item.id} imageId={image.id}/><div><button type="button" disabled={busy||locked||index===0||dirty} onClick={()=>imageAction(image.id,'cover')} aria-label={index===0?'Ảnh đại diện':'Đặt làm ảnh đại diện'}><Star size={15} fill={index===0?'currentColor':'none'}/></button><button type="button" disabled={busy||locked||dirty} onClick={()=>imageAction(image.id,'remove')} aria-label="Xóa ảnh"><Trash2 size={15}/></button></div></article>)}</div>
          {!locked&&<><label className="viewpoint-file"><ImagePlus size={18}/> Chọn ảnh JPG, PNG, WebP (tối đa {MAX_VIEWPOINT_IMAGE_MB} MB/ảnh)<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||dirty||item.images.length>=10} onChange={chooseFiles}/></label>
          {!!selectedFiles.length&&<p>{selectedFiles.map(f=>f.name).join(' · ')}</p>}<button className="secondary-action" disabled={busy||dirty||!selectedFiles.length} onClick={upload}>Tải {selectedFiles.length||''} ảnh</button></>}
          <div className="viewpoint-publish">
            <button className="secondary-action" disabled={busy} onClick={()=>setPreview(v=>!v)}><Eye size={16}/> {preview?'Đóng xem trước':'Xem trước'}</button>
            {preview&&<div className="viewpoint-preview"><h3>{form.title}</h3>{item.images[0]&&<PrivateImage itemId={item.id} imageId={item.images[0].id}/>}<p>{form.address}</p><p>{form.caption}</p><small>{form.author} {form.takenOn}</small></div>}
            {locked?<><button className="secondary-action" disabled={busy} onClick={()=>status('HIDDEN')}><EyeOff size={16}/> Ẩn góc nhìn</button><Link to={'/halo?spot=native-'+item.id}>Mở góc nhìn công khai</Link></>:<>
              <label className="viewpoint-confirm"><input type="checkbox" checked={confirmed} disabled={busy||!ready||!!selectedFiles.length} onChange={e=>setConfirmed(e.target.checked)}/> Tôi xác nhận có quyền công bố tất cả ảnh và nội dung.</label>
              <button className="primary-action" disabled={busy||!ready||!confirmed||!!selectedFiles.length} onClick={()=>status('PUBLISHED')}>Xuất bản góc nhìn</button>
              {!ready&&<small>Để xuất bản: lưu thông tin, tọa độ, tác giả, căn cứ quyền ảnh và tối thiểu một ảnh.</small>}
            </>}
          </div>
        </div>}
      </section>}
    </div>
  </main>;
}
