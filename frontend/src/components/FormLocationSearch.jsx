import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { getPlaces } from '../services/api.js';
import { REGION_PRESETS, isInsideServiceCoverage } from '../mapConfig.js';
import './form-location-search.css';

const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
function inside(lat, lng) {
  return lat != null && lng != null && String(lat).trim() !== '' && String(lng).trim() !== ''
    && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && isInsideServiceCoverage(Number(lng), Number(lat));
}
function regionMatches(term) {
  const needle = fold(term);
  return REGION_PRESETS.filter(region => region.id !== 'all' && fold(region.label).includes(needle))
    .map(region => ({ key: 'region:' + region.id, name: region.label, lat: region.center[1], lng: region.center[0], address: '', approximate: true }))
    .filter(point => inside(point.lat, point.lng));
}
function normalize(payload) {
  const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.items) ? payload.items : []);
  const seen = new Set();
  return rows.flatMap(row => {
    if (!inside(row?.lat, row?.lng)) return [];
    const lat = Number(row.lat), lng = Number(row.lng);
    const name = String(row.name || row.address || 'Vị trí trên HOLA Maps');
    const key = 'place:' + name + ':' + lat + ':' + lng;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ key, name, lat, lng, address: typeof row.address === 'string' ? row.address : '', approximate: false }];
  }).slice(0, 10);
}

export default function FormLocationSearch({ position, onPick, onUseAddress, disabled }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const requestId = useRef(0);
  const inputRef = useRef(null);
  useEffect(() => () => { requestId.current += 1; request.current?.abort(); }, []);

  function cancelSearch() {
    requestId.current += 1;
    request.current?.abort();
    request.current = null;
    setBusy(false);
  }

  function pick(point) {
    if (disabled || !inside(point.lat, point.lng)) return;
    cancelSearch();
    setQuery(point.name);
    setSelected(point);
    setResults([]);
    setStatus('');
    onPick({ lat: Number(point.lat), lng: Number(point.lng) });
  }

  async function search() {
    if (disabled) return;
    cancelSearch();
    setResults([]);
    setSelected(null);
    const term = query.trim();
    if (!term) { setStatus('Nhập tên, địa chỉ hoặc tọa độ cần tìm.'); return; }
    // Decimal lat,lng input never goes through the remote text-search API.
    const pair = term.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;]\s*([+-]?\d+(?:\.\d+)?)$/);
    if (pair) {
      const lat = Number(pair[1]), lng = Number(pair[2]);
      if (!inside(lat, lng)) { setStatus('Tọa độ không nằm trong vùng HOLA Maps hỗ trợ. Nhập theo thứ tự vĩ độ, kinh độ.'); return; }
      pick({ key:'coordinates', name:lat.toFixed(6) + ', ' + lng.toFixed(6), lat, lng, address:'', approximate:false });
      return;
    }
    if (term.length < 2) { setStatus('Nhập ít nhất 2 ký tự để tìm.'); return; }
    const regions = regionMatches(term);
    const controller = new AbortController();
    request.current = controller;
    const id = ++requestId.current;
    setBusy(true);
    setStatus('');
    try {
      const payload = await getPlaces({ q:term, limit:10 }, { signal:controller.signal });
      if (id !== requestId.current || controller.signal.aborted) return;
      const matches = [...regions, ...normalize(payload)].slice(0,12);
      setResults(matches);
      if (!matches.length) setStatus('Không tìm thấy trong dữ liệu HOLA Maps. Thử tên đường, địa danh gần đó hoặc nhập tọa độ.');
    } catch {
      if (id !== requestId.current || controller.signal.aborted) return;
      setResults(regions);
      setStatus('Chưa tải được kết quả địa điểm. Bạn vẫn có thể nhập tọa độ hoặc chọn thủ công.');
    } finally {
      if (id === requestId.current) { request.current = null; setBusy(false); }
    }
  }

  const stillSelected = selected && position && Math.abs(Number(position.lat)-selected.lat)<1e-6 && Math.abs(Number(position.lng)-selected.lng)<1e-6;
  return <section className="hm-form-location-search" aria-label="Tìm và chọn vị trí">
    <div className="hm-location-search-label">
      <span>Tìm vị trí trên bản đồ</span>
      <span className="hm-location-search-row">
        <Search size={18} aria-hidden="true"/>
        <input ref={inputRef} value={query} maxLength={180} disabled={disabled}
          aria-label="Tìm vị trí trên bản đồ" placeholder="Tên, đường, địa chỉ..."
          inputMode="search" enterKeyHint="search" autoComplete="off"
          onChange={event => { cancelSearch(); setQuery(event.target.value); setSelected(null); setResults([]); setStatus(''); }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); search(); }
            if (event.key === 'Escape') { cancelSearch(); setResults([]); setStatus(''); }
          }} />
        {query && <button type="button" className="hm-location-clear" aria-label="Xóa tìm kiếm vị trí" disabled={disabled}
          onClick={() => { cancelSearch(); setQuery(''); setSelected(null); setResults([]); setStatus(''); inputRef.current?.focus(); }}><X size={17}/></button>}
        <button type="button" className="hm-location-search-button" onClick={search} disabled={disabled || busy}>{busy ? 'Đang tìm' : 'Tìm'}</button>
      </span>
    </div>
    <small className="hm-location-search-help">Tìm trong HOLA Maps hoặc nhập vĩ độ, kinh độ. Ví dụ: 21.013540, 105.525220</small>
    {busy && <p role="status">Đang tìm vị trí…</p>}
    {status && <p role="status">{status}</p>}
    {results.length > 0 && <div className="hm-location-results" role="group" aria-label="Kết quả tìm vị trí">
      {results.map(point => <button type="button" key={point.key} onClick={()=>pick(point)} disabled={disabled}>
        <MapPin size={19} aria-hidden="true"/><span><b>{point.name}</b><small>{point.approximate ? 'Tâm khu vực tham khảo — cần chỉnh ghim' : point.address || 'Vị trí tham khảo trên HOLA Maps'}</small></span>
      </button>)}
    </div>}
    {stillSelected && <div className="hm-location-selected" role="status">
      <b>Đã chọn: {selected.name}</b>
      <small>{selected.approximate ? 'Đây là tâm khu vực tham khảo.' : 'Đã đặt vị trí trên bản đồ.'} Kiểm tra và chỉnh ghim trước khi xác nhận.</small>
      {selected.address && onUseAddress && <button type="button" disabled={disabled} onClick={()=>onUseAddress(selected.address)}>Điền địa chỉ gợi ý</button>}
    </div>}
  </section>;
}
