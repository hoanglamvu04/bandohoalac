import {useEffect,useRef,useState} from 'react';
import {getAdminPoiCandidateReview} from '../../services/api.js';

const FLAGS={OUTSIDE_PRODUCT_ZONE:'Ngoài vùng phục vụ',MISSING_ADDRESS:'Thiếu địa chỉ',SOURCE_COORDINATE_CHANGED:'Tọa độ mới lệch hồ sơ hiện tại',SOURCE_NAME_CHANGED:'Tên nguồn khác hồ sơ',SOURCE_ADDRESS_DIFFERS:'Địa chỉ nguồn khác hồ sơ',APPROXIMATE_CENTER:'Tâm vùng, chưa xác minh lối vào',PUBLICATION_LOCKED:'Chưa được xuất bản'};
const EVIDENCE={OSM_APPROXIMATE_CENTER:'Tâm vùng OSM (ước tính)',OSM_REPORTED_POINT:'Điểm từ OSM',SCHEMA_ORG_REPORTED:'Tọa độ website công bố',FEED_REPORTED:'Tọa độ danh mục cung cấp',OVERTURE_REPORTED:'Tọa độ Overture cung cấp'};
const SIGNAL={STRONG_NAME_CATEGORY_NEARBY:'Tên và nhóm giống, gần nhau',SIMILAR_NAME_NEARBY:'Tên tương tự, gần nhau',CHECK_MANUALLY:'Cần đối chiếu thêm'};
export default function PoiCandidateReview({itemId}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function load(){
  if(busy)return;setOpen(true);setBusy(true);setError('');setData(null);
  try{const response=await getAdminPoiCandidateReview(itemId);if(alive.current)setData(response);}
  catch(e){if(alive.current)setError(e.message||'Không tải được đối chiếu.');}
  finally{if(alive.current)setBusy(false);}
 }
 return <div className="admin-poi-candidate-review">
  <button type="button" className="secondary-action" disabled={busy} aria-expanded={open} onClick={()=>open?setOpen(false):load()}>{busy?'Đang đối chiếu…':open?'Đóng đối chiếu':'Đối chiếu tọa độ & nguồn'}</button>
  {open&&<div className="admin-poi-review-details">
   {error&&<p role="alert">{error}</p>}
   {data&&<>
    <b>{EVIDENCE[data.coordinates.evidence]||'Tọa độ nguồn cung cấp'}</b>
    <span>{data.coordinates.zone?.name||'Ngoài vùng phục vụ'} · {data.coordinates.lat?.toFixed(6)}, {data.coordinates.lng?.toFixed(6)}</span>
    {data.coordinates.sourceDriftMeters!==null&&<small>Độ lệch so với lần quan sát gần nhất: {data.coordinates.sourceDriftMeters} m</small>}
    {!!data.flags.length&&<div className="admin-poi-review-flags">{data.flags.map(flag=><small key={flag}>{FLAGS[flag]||flag}</small>)}</div>}
    <b>Ứng viên tương tự trong kho</b>
    {data.matches.length?data.matches.map(match=><div key={match.kind+':'+match.id} className="admin-poi-review-match"><strong>{match.name}</strong><span>{match.source} · {match.kind==='PUBLIC'?'Công khai':'Hàng chờ'} · #{match.id} · {match.distanceMeters} m</span><small>{SIGNAL[match.signal]||'Cần kiểm tra'}</small></div>):<small>Không thấy ứng viên tên tương tự trong mẫu tìm kiếm giới hạn 250 m. Không chứng minh không có trùng.</small>}
    <small>{data.notice}</small><button className="secondary-action" type="button" disabled={busy} onClick={load}>Kiểm tra lại</button>
   </>}
  </div>}
 </div>;
}
