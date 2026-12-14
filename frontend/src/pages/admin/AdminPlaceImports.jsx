import AiPlaceImportPanel from './AiPlaceImportPanel.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Database,
  ExternalLink,
  Landmark,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TriangleAlert
} from 'lucide-react';
import {
  approveAdminHighConfidencePlaceImports,
  approveAdminPlaceImport,
  getAdminPlaceImportRuns,
  getAdminPlaceImports,
  getAdminPoiCoverage,
  getCategories,
  rejectAdminPlaceImport,
  startAdminOverturePlaceScan,
  updateAdminPlaceImport
} from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import '../../admin-place-imports.css';
import PoiDiscoveryPanel from './PoiDiscoveryPanel.jsx';
import PoiSourceRegistry from './PoiSourceRegistry.jsx';
import PoiCandidateReview from './PoiCandidateReview.jsx';

const STATUSES = ['ALL', 'NEW', 'REVIEW', 'DUPLICATE', 'APPROVED', 'REJECTED'];
const PAGE_SIZE = 100;

function percent(value) {
  if (value === null || value === undefined) return '—';
  return Math.round(Number(value) * 100) + '%';
}

function runStatusLabel(status) {
  if (status === 'QUEUED') return 'Đang chờ';
  if (status === 'RUNNING') return 'Đang quét';
  if (status === 'SUCCESS') return 'Hoàn tất';
  if (status === 'FAILED') return 'Lỗi';
  return status || '—';
}

function formatRunTime(value) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value));
  } catch {
    return String(value);
  }
}

function foundationPublishCount(run) {
  const match = String(run?.logExcerpt || '').match(/FOUNDATION_PUBLISHED:\s*(\d+)/i);
  return match ? Number(match[1]) : 0;
}

export default function AdminPlaceImports() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('NEW');
  const [source, setSource] = useState('OVERTURE');
  const [quality,setQuality]=useState('ALL');
  const [qualityZone,setQualityZone]=useState('ALL');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [coverage, setCoverage] = useState(null);
  const [coverageBusy, setCoverageBusy] = useState(false);
  const loadSequence = useRef(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [runs, setRuns] = useState([]);
  const [scanBusy, setScanBusy] = useState(false);
  const [osmProvider,setOsmProvider]=useState('FOSSGIS');
  const [foundationBusy, setFoundationBusy] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.slug, category.name])),
    [categories]
  );
  const hasActiveRun = runs.some((run) => run.status === 'QUEUED' || run.status === 'RUNNING');
  const canScan = user?.role === 'ADMIN';

  function load() {
    const sequence = ++loadSequence.current;
    setLoading(true);
    return getAdminPlaceImports({
      status, source,quality,zoneId:qualityZone,
      q: query.trim() || undefined,
      limit: PAGE_SIZE + 1, offset: page * PAGE_SIZE
    })
      .then((data) => {
        if(sequence !== loadSequence.current) return;
        const next = Array.isArray(data?.items) ? data.items : [];
        setItems(next.slice(0,PAGE_SIZE));
        setHasMore(next.length > PAGE_SIZE);
        setStats(data?.stats || null);
      })
      .catch((error) => {
        if(sequence !== loadSequence.current) return;
        setItems([]);setHasMore(false);setStats(null);
        showToast(error.message, 'error');
      })
      .finally(() => {if(sequence === loadSequence.current) setLoading(false);});
  }

  useEffect(() => {
    getCategories()
      .then((data) => setCategories(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setCategories([]));
  }, []);

  async function loadRuns({ refreshPlaces = false } = {}) {
    try {
      const data = await getAdminPlaceImportRuns({ limit: 8 });
      const nextRuns = Array.isArray(data?.items) ? data.items : [];
      setRuns(nextRuns);
      if (refreshPlaces) await load();
      return nextRuns;
    } catch (error) {
      showToast(error.message, 'error');
      return [];
    }
  }

  useEffect(() => {
    loadRuns();
  }, []);

  useEffect(() => {
    if (!hasActiveRun) return undefined;

    const timer = window.setInterval(async () => {
      const nextRuns = await loadRuns();
      const stillActive = nextRuns.some(
        (run) => run.status === 'QUEUED' || run.status === 'RUNNING'
      );
      if (!stillActive) await load();
    }, 2500);

    return () => window.clearInterval(timer);
  }, [hasActiveRun, source, status, query, page,quality,qualityZone]);

  useEffect(() => {
    setItems([]);setHasMore(false);setLoading(true);
    const timer = window.setTimeout(load, query.trim() ? 250 : 0);
    return () => {window.clearTimeout(timer);loadSequence.current++;};
  }, [status, query, source, page,quality,qualityZone]);

  async function remap(item, mappedCategorySlug) {
    setBusyId(item.id);
    try {
      await updateAdminPlaceImport(item.id, { mappedCategorySlug });
      showToast('Đã cập nhật danh mục.', 'success');
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function approve(item) {
    setBusyId(item.id);
    try {
      await approveAdminPlaceImport(item.id);
      showToast('Đã đưa địa điểm lên Hola Maps.', 'success');
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function reject(item) {
    if (!window.confirm('Bỏ qua địa điểm này khỏi hàng chờ import?')) return;

    setBusyId(item.id);
    try {
      await rejectAdminPlaceImport(item.id);
      showToast('Đã loại địa điểm khỏi hàng chờ.', 'info');
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  function prependRun(data) {
    if (!data?.run) return;
    setRuns((current) => [
      data.run,
      ...current.filter((item) => item.id !== data.run.id)
    ].slice(0, 8));
  }

  function filterQuality(issue,zone='ALL'){
    setSource('ALL');setStatus('ALL');setQuery('');setQuality(issue);setQualityZone(zone);setPage(0);
    document.getElementById('poi-review-queue')?.scrollIntoView({behavior:'smooth',block:'start'});
  }

  async function loadCoverage() {
    if(coverageBusy || !canScan)return;
    setCoverageBusy(true);
    try{setCoverage(await getAdminPoiCoverage());}
    catch(error){setCoverage(null);showToast(error.message,'error');}
    finally{setCoverageBusy(false);}
  }

  async function startLicensedFeedScan(sourceId=null) {
    if(!canScan||scanBusy||foundationBusy||hasActiveRun)return;
    if(!window.confirm('Nhập danh mục nguồn đã được cấp quyền vào hàng chờ? Không tự công khai.'))return;
    setScanBusy(true);
    try{const data=await startAdminOverturePlaceScan({source:'LICENSED_FEED',mode:'STAGING',...(sourceId?{sourceId}:{})});prependRun(data);setSource('LICENSED_FEED');setStatus('REVIEW');setQuality('ALL');setQualityZone('ALL');setPage(0);showToast('Đã bắt đầu nhập danh mục nguồn.','success');}
    catch(error){showToast(error.message,'error');await loadRuns();}finally{setScanBusy(false);}
  }

  async function startOsmScan() {
    if(!canScan || scanBusy || foundationBusy || hasActiveRun)return;
    if(!window.confirm('Quét POI OpenStreetMap qua '+(osmProvider==='PRIVATE_COFFEE'?'Private.coffee':'FOSSGIS')+' vào hàng chờ ODbL? Không tự công khai địa điểm.'))return;
    setScanBusy(true);
    try{
      const data=await startAdminOverturePlaceScan({source:'OSM',mode:'STAGING',...(osmProvider==='PRIVATE_COFFEE'?{provider:osmProvider}:{})});
      prependRun(data);setSource('OSM');setStatus('REVIEW');setQuality('ALL');setQualityZone('ALL');setPage(0);
      showToast('Đã bắt đầu quét OSM vào hàng chờ.','success');
    }catch(error){showToast(error.message,'error');await loadRuns();}
    finally{setScanBusy(false);}
  }

  async function startScan() {
    if (!canScan || scanBusy || foundationBusy || hasActiveRun) return;

    setScanBusy(true);
    try {
      const data = await startAdminOverturePlaceScan({
        minConfidence: 0.55,
        mode: 'STAGING'
      });
      prependRun(data);
      showToast('Đã bắt đầu quét Overture vào hàng chờ.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
      await loadRuns();
    } finally {
      setScanBusy(false);
    }
  }

  async function startFoundationScan() {
    if (!canScan || scanBusy || foundationBusy || hasActiveRun) return;
    if (!window.confirm(
      'Quét POI nền sẽ tự public các mốc và dịch vụ đủ độ tin cậy sau khi chống trùng. Các điểm chưa chắc chắn vẫn ở hàng chờ. Tiếp tục?'
    )) return;

    setFoundationBusy(true);
    try {
      const data = await startAdminOverturePlaceScan({
        minConfidence: 0.72,
        mode: 'FOUNDATION'
      });
      prependRun(data);
      showToast('Đã bắt đầu quét POI nền cho tìm kiếm quanh địa điểm.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
      await loadRuns();
    } finally {
      setFoundationBusy(false);
    }
  }

  async function approveHighConfidence() {
    if (!window.confirm('Duyệt tối đa 200 địa điểm Overture từ 80%, đã map danh mục và không bị trùng trên toàn vùng? Không duyệt OSM hoặc danh mục nguồn.')) {
      return;
    }

    setBulkBusy(true);
    setBulkResult(null);
    try {
      const result = await approveAdminHighConfidencePlaceImports({
        minConfidence: 0.8,
        limit: 200
      });
      setBulkResult(result);
      const approved=Number(result?.approvedCount||0);
      const failed=Number(result?.failedCount||0);
      const skipped=Number(result?.skippedCount||0);
      showToast(
        approved?'Đã duyệt '+approved+' địa điểm; '+skipped+' bỏ qua, '+failed+' lỗi.':
          Number(result?.requested||0)?'Chưa duyệt được địa điểm nào. Xem chi tiết kết quả bên dưới.':'Không còn hồ sơ đủ điều kiện duyệt nhóm.',
        approved&&!failed&&!skipped?'success':'info'
      );
      await load();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBulkBusy(false);
    }
  }

  const statCards = [
    ['Mới', stats?.new || 0],
    ['Cần xem', stats?.review || 0],
    ['Trùng', stats?.duplicates || 0],
    ['Đã duyệt', stats?.approved || 0]
  ];
  const lastRun = runs.find(run => run.source === 'OVERTURE') || null;
  const lastOsmRun = runs.find(run => run.source === 'OSM') || null;

  return (
    <main className="admin-page admin-place-imports page-container">
      <div className="section-heading admin-import-heading">
        <div>
          <span className="eyebrow">DATA IMPORT</span>
          <h2>Nhập địa điểm hàng loạt</h2>
          <p>Overture và OpenStreetMap → kiểm tra trùng → phân loại → kiểm duyệt.</p>
        </div>

        <div className="admin-import-heading-actions">
          <button type="button" className="secondary-action" onClick={()=>{load();loadRuns();}} disabled={loading}>
            <RefreshCw size={16} /> Làm mới
          </button>
          <button
            type="button"
            className="primary-action"
            onClick={approveHighConfidence}
            disabled={bulkBusy || !stats?.readyHighConfidence}
          >
            <ShieldCheck size={17} />
            {bulkBusy ? 'Đang duyệt...' : 'Duyệt Overture ≥ 80%'}
          </button>
        </div>
      </div>

      {canScan&&<AiPlaceImportPanel/>}

      {bulkResult&&<section className="admin-import-panel admin-bulk-result" role="status" aria-label="Kết quả duyệt hàng loạt">
        <div className="admin-import-history-head"><div><b>Kết quả duyệt Overture</b><span>Đối chiếu tại thời điểm duyệt, không phải chỉ dựa vào điểm tin cậy.</span></div><button type="button" className="secondary-action" onClick={()=>setBulkResult(null)}>Đóng</button></div>
        <p>Đã chọn {bulkResult.requested||0} · Đã duyệt {bulkResult.approvedCount||0} · Bỏ qua {bulkResult.skippedCount||0} · Lỗi {bulkResult.failedCount||0}</p>
        {bulkResult.reasons?.length>0&&<ul>{bulkResult.reasons.map((reason,i)=><li key={reason.reasonCode+':'+i}>{reason.message}: {reason.count}</li>)}</ul>}
        {bulkResult.duplicateCount>0&&<small>{bulkResult.duplicateCount} hồ sơ đã được chuyển sang nhóm nghi trùng, không tạo điểm mới.</small>}
        {!!bulkResult.failed?.length&&<details><summary>Chi tiết lỗi hồ sơ ({bulkResult.failed.length})</summary><ul>{bulkResult.failed.slice(0,20).map(item=><li key={item.id}>#{item.id} — {item.error}</li>)}</ul></details>}
        {!bulkResult.requested&&<small>Kiểm tra nguồn, vùng phục vụ, danh mục, trạng thái và dữ liệu trùng.</small>}
      </section>}

      <section className="admin-import-runbook admin-import-scan-card">
        <Database size={22} />
        <div>
          <b>Quét dữ liệu Overture trực tiếp</b>
          <span>
            Chế độ thường chỉ đưa dữ liệu vào staging để duyệt thủ công.
          </span>
          <small>
            {lastRun
              ? 'Lần gần nhất: ' + formatRunTime(lastRun.createdAt) + ' · ' + runStatusLabel(lastRun.status)
              : 'Chưa có lịch sử quét từ Admin.'}
          </small>
          {lastRun?.status==='FAILED'&&<small role="status">{lastRun.errorMessage?.includes('ENOENT')?'Thiếu overturemaps CLI trên VPS. Cài tại /opt/overture-venv/bin/overturemaps, rồi quét lại.':lastRun.errorMessage||'Lần quét gần nhất thất bại.'}</small>}
        </div>
        <button
          type="button"
          className={hasActiveRun ? 'admin-import-scan-button running' : 'admin-import-scan-button'}
          onClick={startScan}
          disabled={!canScan || scanBusy || foundationBusy || hasActiveRun}
          title={canScan ? 'Quét Overture Places vào hàng chờ' : 'Chỉ ADMIN được chạy quét dữ liệu'}
        >
          <RefreshCw size={17} />
          {hasActiveRun ? 'Đang quét…' : scanBusy ? 'Đang khởi tạo…' : 'Quét hàng chờ'}
        </button>
      </section>

      <section className="admin-import-runbook admin-import-scan-card">
        <MapPin size={22}/>
        <div>
          <b>Quét OpenStreetMap — chợ, siêu thị, trường học, dịch vụ</b>
          <span>Quét POI có tên trong 4 vùng nhỏ tuần tự. Không nhập tin nhà trọ, số liên hệ hoặc tự công khai.</span>
          <small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL</a> · Xuất bản đang khóa đến khi rà soát điều kiện phân phối dữ liệu.</small>
          {lastOsmRun&&<small>Lần gần nhất: {formatRunTime(lastOsmRun.createdAt)} · {lastOsmRun.provider==='PRIVATE_COFFEE'?'Private.coffee':'FOSSGIS'} · {runStatusLabel(lastOsmRun.status)}</small>}
          {canScan&&<label className="admin-osm-provider">Máy chủ quét OSM <select value={osmProvider} disabled={scanBusy||foundationBusy||hasActiveRun} onChange={e=>setOsmProvider(e.target.value)}><option value="FOSSGIS">FOSSGIS (overpass-api.de)</option><option value="PRIVATE_COFFEE">Private.coffee</option></select></label>}
          {osmProvider==='PRIVATE_COFFEE'&&<small>Chọn máy chủ riêng cho lần quét này; không tự chuyển nguồn khi bị giới hạn. <a href="https://overpass.private.coffee/" target="_blank" rel="noopener noreferrer">Điều khoản sử dụng</a></small>}
          {lastOsmRun?.status==='FAILED'&&<small role="status">{lastOsmRun.errorMessage==='OSM HTTP 502'?'Máy chủ Overpass trả HTTP 502. Có thể thử lại sau ít nhất 5 phút kể từ khi lỗi; tối đa 3 lần quét/giờ.':(lastOsmRun.errorMessage||'Lần quét thất bại.')+' · Nghỉ giữa các lần quét 1 giờ.'}</small>}
        </div>
        <button type="button" className="admin-import-scan-button" onClick={startOsmScan}
          disabled={!canScan||scanBusy||foundationBusy||hasActiveRun}><RefreshCw size={17}/>{scanBusy?'Đang khởi tạo…':'Quét OSM'}</button>
      </section>

      {canScan && <section className="admin-import-panel admin-poi-coverage">
        <div className="admin-import-history-head">
          <div><b>Độ phủ địa điểm theo vùng phục vụ</b><span>Đếm dữ liệu thực trong kho HOLA; không phải tổng số địa điểm thực tế.</span></div>
          <button type="button" className="secondary-action" disabled={coverageBusy} onClick={loadCoverage}>{coverageBusy?'Đang kiểm toán…':'Kiểm toán 9 vùng'}</button>
        </div>
        {coverage && <>
          <p className="admin-poi-summary">{coverage.totals.published.toLocaleString('vi-VN')} POI công khai · {coverage.totals.pending.toLocaleString('vi-VN')} chờ duyệt · {coverage.totals.duplicates.toLocaleString('vi-VN')} nghi trùng</p>
          <div className="admin-poi-table-wrap"><table className="admin-poi-table"><thead><tr><th>Vùng</th><th>Công khai</th><th>Chờ duyệt</th><th>Trùng</th><th>Nhóm chưa có POI</th></tr></thead>
            <tbody>{coverage.zones.map(zone=><tr key={zone.id}><th scope="row">{zone.name}</th><td>{zone.published}</td><td>{zone.pending}</td><td>{zone.duplicates}</td><td>{zone.zeroPriorityCategories.map(slug=>categoryMap.get(slug)||slug).join(', ')||'—'}</td></tr>)}</tbody>
          </table></div>
          {coverage.quality&&<div className="admin-poi-quality">
            <b>Chất lượng dữ liệu & hàng chờ xử lý</b>
            <div className="admin-poi-quality-cards">{[['MISSING_ADDRESS','Thiếu địa chỉ','pendingMissingAddress'],['MISSING_CATEGORY','Thiếu danh mục','pendingMissingCategory'],['STALE','Chưa thấy lại ≥ 90 ngày','pendingStale'],['CLOSED','Nguồn báo đóng cửa','pendingClosed']].map(([issue,label,key])=><button type="button" className="secondary-action" key={issue} onClick={()=>filterQuality(issue)}><small>{label}</small><strong>{coverage.quality[key].toLocaleString('vi-VN')}</strong><span>Xem hàng chờ</span></button>)}</div>
            <p>Công khai: {coverage.quality.publishedMissingAddress.toLocaleString('vi-VN')} thiếu địa chỉ · {coverage.quality.publishedMissingHours.toLocaleString('vi-VN')} thiếu giờ mở cửa</p>
             {Number.isInteger(coverage.quality.publishedMissingPhoto)&&<><p>{coverage.quality.publishedMissingPhoto.toLocaleString('vi-VN')} chưa có ảnh · {coverage.quality.publishedNeedsVerification.toLocaleString('vi-VN')} chưa xác minh hoặc quá 90 ngày · {coverage.quality.publishedEssentialsComplete.toLocaleString('vi-VN')}/{coverage.totals.published.toLocaleString('vi-VN')} đủ thông tin cơ bản</p>
             <details><summary>Độ đầy đủ theo vùng và danh mục</summary><div className="admin-poi-table-wrap"><table className="admin-poi-table"><thead><tr><th>Vùng</th><th>Danh mục</th><th>Công khai</th><th>Chờ duyệt</th><th>Thiếu ảnh</th><th>Cần xác minh</th><th>Đủ cơ bản</th></tr></thead><tbody>{coverage.zones.flatMap(zone=>Object.entries(zone.categories||{}).filter(([,c])=>c.published||c.pending).map(([slug,c])=><tr key={zone.id+':'+slug}><th>{zone.name}</th><td>{categoryMap.get(slug)||slug}</td><td>{c.published}</td><td>{c.pending}</td><td>{c.quality?.publishedMissingPhoto??'—'}</td><td>{c.quality?.publishedNeedsVerification??'—'}</td><td>{c.quality?.publishedEssentialsComplete??'—'}</td></tr>))}</tbody></table></div></details></>}
            <div className="admin-poi-table-wrap"><table className="admin-poi-table"><thead><tr><th>Vùng</th><th>Thiếu địa chỉ</th><th>Thiếu danh mục</th><th>Cũ ≥ 90 ngày</th><th>Nguồn báo đóng</th></tr></thead><tbody>{coverage.zones.map(zone=><tr key={zone.id}><th scope="row">{zone.name}</th>{[['MISSING_ADDRESS','pendingMissingAddress'],['MISSING_CATEGORY','pendingMissingCategory'],['STALE','pendingStale'],['CLOSED','pendingClosed']].map(([issue,key])=><td key={issue}><button type="button" className="admin-poi-quality-link" disabled={!zone.quality?.[key]} onClick={()=>filterQuality(issue,zone.id)}>{zone.quality?.[key]||0}</button></td>)}</tr>)}</tbody></table></div>
            <details><summary>Chất lượng theo nguồn</summary><div className="admin-poi-table-wrap"><table className="admin-poi-table"><thead><tr><th>Nguồn</th><th>Thiếu địa chỉ (chờ)</th><th>Thiếu danh mục (chờ)</th><th>Cũ (chờ)</th><th>Thiếu giờ mở cửa (công khai)</th></tr></thead><tbody>{Object.entries(coverage.qualityBySource||{}).map(([key,value])=><tr key={key}><th>{key}</th><td>{value.pendingMissingAddress}</td><td>{value.pendingMissingCategory}</td><td>{value.pendingStale}</td><td>{value.publishedMissingHours}</td></tr>)}</tbody></table></div></details>
            <small>{coverage.qualityNote}</small>
          </div>}
          <small>{coverage.warning} · {formatRunTime(coverage.generatedAt)}</small>
        </>}
      </section>}

      {canScan && <section className="admin-import-runbook admin-import-scan-card">
        <Database size={22}/>
        <div><b>Nhập danh mục địa điểm được cấp quyền</b><span>Tự đọc danh mục JSON hoặc trang web HTTPS đã được đăng ký và cấp quyền: tên, địa chỉ, nhóm cửa hàng, tọa độ được nguồn cung cấp. Không lấy số liên hệ hoặc tự xuất bản.</span><small>Có thể bật lịch chạy tại Trung tâm Auto Ingestion sau khi cấu hình nguồn.</small></div>
        <button type="button" className="admin-import-scan-button" disabled={scanBusy||foundationBusy||hasActiveRun} onClick={()=>startLicensedFeedScan()}><RefreshCw size={17}/>Nhập danh mục nguồn</button>
      </section>}
      {canScan && <PoiSourceRegistry onScan={startLicensedFeedScan} scanBusy={scanBusy||foundationBusy||hasActiveRun}/>}
      {canScan && <PoiDiscoveryPanel />}

      <section className="admin-import-runbook admin-import-scan-card foundation-scan-card">
        <Landmark size={22} />
        <div>
          <b>Quét POI nền cho Smart Search</b>
          <span>
            Ưu tiên trường học, y tế, cơ quan, giao thông, địa danh; sau đó cafe, ăn uống, lưu trú và tiện ích.
            Điểm đủ confidence được tự public sau khi chống trùng, điểm mơ hồ vẫn chờ duyệt.
          </span>
          <small>Giúp các câu như “cafe gần FPT”, “trường quanh ĐHQG” có mốc và POI thật để tìm.</small>
        </div>
        <button
          type="button"
          className={hasActiveRun ? 'admin-import-scan-button running' : 'admin-import-scan-button foundation'}
          onClick={startFoundationScan}
          disabled={!canScan || scanBusy || foundationBusy || hasActiveRun}
          title={canScan ? 'Quét và bổ sung POI nền có kiểm soát' : 'Chỉ ADMIN được chạy quét dữ liệu'}
        >
          <Landmark size={17} />
          {hasActiveRun ? 'Đang quét…' : foundationBusy ? 'Đang khởi tạo…' : 'Quét POI nền'}
        </button>
      </section>

      <section className="admin-import-stats">
        {statCards.map(([label, value]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </article>
        ))}
        <article className="ready">
          <small>Overture đủ điều kiện ≥80%</small>
          <b>{stats?.readyHighConfidence || 0}</b>
        </article>
      </section>

      <section className="admin-import-history">
        <div className="admin-import-history-head">
          <div>
            <b>Lịch sử quét</b>
            <span>Theo dõi các lần quét Overture, OpenStreetMap và nguồn website được cấp quyền.</span>
          </div>
          {hasActiveRun && <small className="running">TỰ ĐỘNG CẬP NHẬT</small>}
        </div>

        <div className="admin-import-run-list">
          {!runs.length && <span className="admin-import-no-runs">Chưa có lần quét nào.</span>}
          {runs.map((run) => {
            const published = foundationPublishCount(run);
            return (
              <article className={'run-' + String(run.status || '').toLowerCase()} key={run.id}>
                <div className="admin-import-run-status">
                  <i />
                  <span>
                    <b>{runStatusLabel(run.status)}</b>
                    <small>
                      #{run.id} · {run.source}{run.source==='OSM'?' / '+(run.provider==='PRIVATE_COFFEE'?'Private.coffee':'FOSSGIS'):''} · {formatRunTime(run.createdAt)}
                      {run.scanMode === 'FOUNDATION' ? ' · POI nền' : ''}
                      {run.source==='LICENSED_FEED'?' · '+(run.feedScope==='ALL'?'Tất cả nguồn':run.feedScope||'Tất cả nguồn'):''}
                    </small>
                  </span>
                </div>

                <div className="admin-import-run-metrics">
                  <span><b>{run.received || 0}</b><small>Nhận</small></span>
                  <span><b>{run.new || 0}</b><small>Mới</small></span>
                  <span><b>{run.review || 0}</b><small>Xem lại</small></span>
                  <span><b>{run.duplicates || 0}</b><small>Trùng</small></span>
                  <span><b>{published || 0}</b><small>Auto public</small></span>
                </div>

                <div className="admin-import-run-note">
                  {run.status === 'FAILED'
                    ? <span>{run.errorMessage || 'Lần quét gặp lỗi.'}</span>
                    : run.status === 'SUCCESS'
                      ? <span>
                          {run.scanMode === 'FOUNDATION'
                            ? 'POI nền hoàn tất · đã tự public ' + published + ' điểm đủ chuẩn'
                            : run.source==='LICENSED_FEED'?'Đã đưa vào hàng chờ nguồn được cấp quyền':run.source==='OSM'?'Đã đưa vào hàng chờ ODbL, không có confidence số':'Hoàn tất với confidence ≥ ' + percent(run.minConfidence)}
                        </span>
                      : <span>Đang xử lý dữ liệu nền…</span>}
                  {run.feedDiagnostics&&<div className="admin-poi-feed-diagnostics"><b>Không nhập: {run.skipped||0}</b>{[['missingCoordinates','Thiếu tọa độ'],['outsideCoverage','Ngoài vùng'],['unsupportedCategory','Không hỗ trợ danh mục'],['invalid','Hồ sơ không hợp lệ'],['duplicateId','Trùng mã nguồn']].map(([key,label])=><small key={key}>{label}: {run.feedDiagnostics[key]||0}</small>)}</div>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="admin-import-panel" id="poi-review-queue">
        <div className="admin-import-toolbar">
          <div className="admin-import-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => {setQuery(event.target.value);setPage(0);}}
              placeholder="Tìm tên, địa chỉ, category..."
            />
          </div>

          <label className="admin-poi-source">Nguồn dữ liệu <select aria-label="Nguồn dữ liệu" value={source} onChange={event=>{const next=event.target.value;setSource(next);setStatus(next==='OSM'||next==='LICENSED_FEED'?'REVIEW':next==='OVERTURE'?'NEW':'ALL');setPage(0);}}>
            <option value="ALL">Tất cả nguồn</option><option value="OVERTURE">Overture</option><option value="OSM">OpenStreetMap</option><option value="LICENSED_FEED">Danh mục được cấp quyền</option>
          </select></label>
          <label className="admin-poi-source">Chất lượng <select aria-label="Chất lượng hồ sơ" value={quality} onChange={e=>{setQuality(e.target.value);if(e.target.value!=='ALL')setStatus('ALL');setPage(0);}}>
            <option value="ALL">Tất cả</option><option value="MISSING_ADDRESS">Thiếu địa chỉ</option><option value="MISSING_CATEGORY">Thiếu danh mục</option><option value="STALE">Chưa thấy lại ≥ 90 ngày</option><option value="CLOSED">Nguồn báo đóng cửa</option>
          </select></label>
          {coverage&&<label className="admin-poi-source">Vùng <select aria-label="Vùng kiểm toán" value={qualityZone} onChange={e=>{setQualityZone(e.target.value);setPage(0);}}><option value="ALL">Tất cả vùng</option>{coverage.zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
          {(quality!=='ALL'||qualityZone!=='ALL')&&<button type="button" className="secondary-action" onClick={()=>{setQuality('ALL');setQualityZone('ALL');setPage(0);}}>Xóa lọc chất lượng/vùng</button>}
          <div className="admin-import-tabs">
            {STATUSES.map((value) => (
              <button
                type="button"
                className={status === value ? 'active' : ''}
                key={value}
                onClick={() => {setStatus(value);setPage(0);}}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        {loading && <div className="loading-card">Đang tải dữ liệu import...</div>}

        {!loading && !items.length && (
          <div className="empty-state">
            <Database size={26} />
            <b>Chưa có địa điểm trong nhóm này</b>
            <span>Quét Overture / OpenStreetMap hoặc đổi bộ lọc.</span>
          </div>
        )}

        <div className="admin-import-list">
          {items.map((item) => {
            const busy = busyId === item.id;
            const canApprove = item.importStatus !== 'DUPLICATE' &&
              item.importStatus !== 'APPROVED' &&
              item.importStatus !== 'REJECTED' &&
              Boolean(item.mappedCategorySlug) && item.source==='OVERTURE';

            return (
              <article className={'admin-import-row status-' + item.importStatus.toLowerCase()} key={item.id}>
                <div className="admin-import-row-main">
                  <div className="admin-import-row-title">
                    <span className="admin-import-pin"><MapPin size={18} /></span>
                    <div>
                      <small>
                        {item.source==='LICENSED_FEED'?(item.sourceName||'Danh mục nguồn'):item.source} · {item.basicCategory || item.taxonomyPrimary || 'chưa phân loại'}
                      </small>
                      <b>{item.name}</b>
                      <span>{item.address || 'Chưa có địa chỉ'}</span>
                    </div>
                  </div>

                  <div className="admin-import-meta">
                    <span>
                      <strong>{percent(item.confidence)}</strong>
                      độ tin cậy
                    </span>
                    <span>
                      <strong>{item.operatingStatus || 'unknown'}</strong>
                      trạng thái nguồn
                    </span>
                    {item.source==='OSM'&&/^(node|way|relation)\/\d+$/.test(item.externalId)&&<a href={'https://www.openstreetmap.org/'+item.externalId} target="_blank" rel="noreferrer">Đối chiếu nguồn OSM <ExternalLink size={12}/></a>}
                    {item.source==='LICENSED_FEED'&&typeof item.sourceUrl==='string'&&item.sourceUrl.startsWith('https://')&&<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Đối chiếu danh mục gốc <ExternalLink size={12}/></a>}
                    {item.source==='LICENSED_FEED'&&item.sourceOpeningHours?.length>0&&<span><strong>Giờ nguồn cung cấp (chưa xác minh): </strong>{item.sourceOpeningHours.map(h=>h.day+' '+h.opens+'–'+h.closes).join('; ')}</span>}
                    {item.phone && <span><strong>{item.phone}</strong> điện thoại</span>}
                    {item.website && (
                      <a href={item.website} target="_blank" rel="noreferrer">
                        Website <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  {canScan && item.mappedCategorySlug !== 'bat-dong-san' && <PoiCandidateReview key={item.id+':'+(item.updatedAt||'')} itemId={item.id} />}
                </div>

                <div className="admin-import-category">
                  <label>
                    Danh mục Hola Maps
                    <select
                      value={item.mappedCategorySlug || ''}
                      disabled={busy || item.importStatus === 'APPROVED' || item.importStatus === 'REJECTED'}
                      onChange={(event) => remap(item, event.target.value)}
                    >
                      <option value="">Chưa map</option>
                      {categories.map((category) => (
                        <option value={category.slug} key={category.slug}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {item.mappedCategorySlug && (
                    <small>→ {categoryMap.get(item.mappedCategorySlug) || item.mappedCategorySlug}</small>
                  )}
                </div>

                <div className="admin-import-status">
                  <span>{item.importStatus}</span>
                  {item.duplicateOfPlaceId && (
                    <small className="duplicate">
                      <TriangleAlert size={13} />
                      Trùng #{item.duplicateOfPlaceId} {item.duplicatePlaceName || ''}
                    </small>
                  )}
                  {item.approvedPlaceId && (
                    <small className="approved">
                      <Check size={13} /> Place #{item.approvedPlaceId}
                    </small>
                  )}
                </div>

                <div className="admin-import-actions">
                  <button
                    type="button"
                    className="admin-import-approve"
                    disabled={!canApprove || busy}
                    onClick={() => approve(item)}
                  >
                    <Check size={15} /> {item.source==='OSM'?'Chờ ODbL':item.source==='LICENSED_FEED'?'Chờ quyền xuất bản':'Duyệt'}
                  </button>
                  <button
                    type="button"
                    className="admin-import-reject"
                    disabled={busy || item.importStatus === 'APPROVED' || item.importStatus === 'REJECTED'}
                    onClick={() => reject(item)}
                  >
                    <Trash2 size={15} /> Bỏ
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="admin-poi-pagination">
          <button type="button" className="secondary-action" disabled={loading||page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>Trang trước</button>
          <span>Trang {page+1}</span>
          <button type="button" className="secondary-action" disabled={loading||!hasMore} onClick={()=>setPage(p=>p+1)}>Trang sau</button>
        </div>
      </section>
    </main>
  );
}
