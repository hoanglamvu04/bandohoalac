import {useEffect,useMemo,useRef,useState} from 'react';
import {ExternalLink,Search,RefreshCw} from 'lucide-react';
import {Link} from 'react-router-dom';
import {getAdminPoiDiscovery,searchAdminPoiDiscovery} from '../../services/api.js';

const PRIORITY={GAP:'Chưa có POI công khai',REVIEW_PENDING:'Có dữ liệu chờ duyệt',ENRICH:'Bổ sung độ phủ'};

export default function PoiDiscoveryPanel(){
 const [plan,setPlan]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [zone,setZone]=useState('ALL'),[category,setCategory]=useState('ALL'),[onlyGaps,setOnlyGaps]=useState(true);
 const [page,setPage]=useState(0),[result,setResult]=useState(null),[busy,setBusy]=useState('');
 const seq=useRef(0),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;seq.current++;};},[]);
 async function load(){
  if(loading||busy)return;
  setLoading(true);setError('');setResult(null);setPage(0);
  try{const next=await getAdminPoiDiscovery();if(mounted.current)setPlan(next);}
  catch(e){if(mounted.current)setError(e.message||'Chưa tải được kế hoạch tìm nguồn.');}
  finally{if(mounted.current)setLoading(false);}
 }
 const tasks=useMemo(()=>(plan?.tasks||[]).filter(t=>(zone==='ALL'||t.zoneId===zone)&&(category==='ALL'||t.categorySlug===category)&&(!onlyGaps||t.published===0)),[plan,zone,category,onlyGaps]);
 function reset(){setPage(0);setResult(null);setError('');}
 async function search(task){
  if(busy||!plan?.provider?.enabled)return;
  const token=++seq.current;setBusy(task.id);setError('');setResult(null);
  try{const data=await searchAdminPoiDiscovery(task.id);if(mounted.current&&token===seq.current)setResult(data);}
  catch(e){if(mounted.current&&token===seq.current)setError(e.message||'Tìm nguồn thất bại.');}
  finally{if(mounted.current&&token===seq.current)setBusy('');}
 }
 return <section className="admin-import-panel admin-poi-discovery" data-testid="poi-discovery-panel">
  <div className="admin-import-history-head">
   <div><b>Tìm nguồn địa điểm theo khu vực</b><span>Ưu tiên cửa hàng, chợ, dịch vụ và tiện ích còn thiếu trong kho HOLA.</span></div>
   <button className="secondary-action" type="button" disabled={loading||Boolean(busy)} onClick={load}><RefreshCw size={15}/>{loading?'Đang lập kế hoạch…':'Lập kế hoạch tìm nguồn'}</button>
  </div>
  <p><Link to="/admin/developer-api?tab=integrations">Cấu hình API key Brave Search trong Admin</Link> · Lưu, bật/tắt và kiểm tra kết nối; không cần chỉnh .env.</p>
  {error&&<p role="alert">{error}</p>}
  {plan&&<>
   <p className="admin-poi-summary">{plan.tasks.length} truy vấn theo {plan.zones.length} vùng · {plan.provider.enabled?'Đã bật tìm kiếm web':'Brave Search chưa cấu hình hoặc đang tạm dừng — mở Nguồn ngoài để bật'}</p>
   <div className="admin-poi-discovery-filters">
    <label>Khu vực<select value={zone} disabled={Boolean(busy)} onChange={e=>{setZone(e.target.value);reset();}}><option value="ALL">Tất cả</option>{plan.zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
    <label>Nhóm địa điểm<select value={category} disabled={Boolean(busy)} onChange={e=>{setCategory(e.target.value);reset();}}><option value="ALL">Tất cả</option>{plan.categories.map(c=><option key={c.slug} value={c.slug}>{c.label}</option>)}</select></label>
    <label className="admin-poi-gap"><input type="checkbox" checked={onlyGaps} disabled={Boolean(busy)} onChange={e=>{setOnlyGaps(e.target.checked);reset();}}/> Chỉ nhóm chưa có POI công khai</label>
   </div>
   {plan.licensedFeeds&&<p>{plan.licensedFeeds.configured?'Danh mục nguồn đã đăng ký: '+plan.licensedFeeds.sources.map(s=>s.name+(s.kind==='WEBSITE'?' ('+s.pageCount+' trang web)':'')).join(', '):'Chưa cấu hình danh mục nguồn được cấp quyền.'}</p>}
   <small>{plan.warning} · Kết quả tìm kiếm chỉ hiện tạm thời để đối chiếu, không tự nhập hoặc đăng công khai.</small>
   <div className="admin-poi-table-wrap"><table className="admin-poi-table">
    <thead><tr><th>Từ khóa</th><th>Vùng</th><th>Công khai / chờ</th><th>Ưu tiên</th><th>Thao tác</th></tr></thead>
    <tbody>{tasks.slice(page*15,page*15+15).map(t=><tr key={t.id}>
     <td>{t.term}</td><td>{t.zoneName}</td><td>{t.published} / {t.pending}</td><td>{PRIORITY[t.priority]||t.priority}</td>
     <td><button className="secondary-action" type="button" disabled={Boolean(busy)||!plan.provider.enabled} onClick={()=>search(t)}><Search size={14}/>{busy===t.id?'Đang tìm…':'Tìm nguồn'}</button></td>
    </tr>)}</tbody>
   </table>{!tasks.length&&<p>Không có nhóm phù hợp bộ lọc.</p>}</div>
   <div className="admin-poi-pagination"><button type="button" className="secondary-action" disabled={page===0||Boolean(busy)} onClick={()=>{setPage(p=>p-1);setResult(null);}}>Trang trước</button><span>{tasks.length} truy vấn · Trang {page+1}</span><button type="button" className="secondary-action" disabled={(page+1)*15>=tasks.length||Boolean(busy)} onClick={()=>{setPage(p=>p+1);setResult(null);}}>Trang sau</button></div>
   {result&&<div className="admin-poi-discovery-results" role="status">
    <b>Nguồn tìm được: {result.task.query}</b>
    {result.links.length?result.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> {link.url}</a>):<p>Không có kết quả phù hợp.</p>}
    <small>Kiểm tra website gốc và quyền sử dụng. Chỉ tạo hồ sơ địa điểm sau khi xác minh thực tế tên, danh mục, địa chỉ và tọa độ.</small>
   </div>}
  </>}
 </section>;
}
