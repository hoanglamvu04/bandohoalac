import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

// Original, schematic swatches: never fetch another provider's imagery just
// for a thumbnail. Actual basemap and overlays remain owned by MapPage.
function BasemapSwatch({ mode }) {
  const imagery = mode === 'satellite' || mode === 'hybrid';
  const dark = mode === 'dark';
  const neutral = mode === 'contrast' || mode === 'clean';
  const ground = imagery ? '#73846a' : dark ? '#263a3b' : neutral ? '#e8eaed' : '#e9f0e3';
  const park = imagery ? '#405b3c' : dark ? '#36534b' : neutral ? '#d5d9df' : '#b5dbc1';
  const water = imagery ? '#426f85' : dark ? '#365c77' : neutral ? '#c5d7e5' : '#8bd6ed';
  const road = imagery ? '#c1bdac' : dark ? '#a4afb0' : '#fff';
  return <svg viewBox="0 0 72 72" aria-hidden="true" focusable="false">
    <rect width="72" height="72" fill={ground}/>
    <path d="M0 0H38L25 22 0 30Z M43 45L72 31V72H33Z" fill={park}/>
    <path d="M60 -6C38 12 53 22 40 37S18 52 23 78H6C1 49 25 39 26 27S35 3 42 -6Z" fill={water}/>
    <path d="M-5 58L77 12 M8 -5L65 78 M-4 20L72 51" fill="none" stroke={imagery?'#4d514b':'#bac6cb'} strokeWidth="7"/>
    <path d="M-5 58L77 12 M8 -5L65 78 M-4 20L72 51" fill="none" stroke={road} strokeWidth="4.5"/>
    {imagery && <g fill="#b0a28e" opacity=".85">
      <path d="M2 3H12V10H2Z M50 5H64V13H50Z M51 53H65V65H51Z M4 35H13V43H4Z"/>
      <path d="M5 16L14 11 20 19 11 24Z M37 54L43 49 49 59 43 64Z"/>
    </g>}
    {mode === 'hybrid' && <path d="M-5 58L77 12" stroke="#fce38e" strokeWidth="2.8" fill="none"/>}
  </svg>;
}

export default function MobileMapLayers({ options, layers, mode, activeLayers, onModeChange, onToggleLayer, onClose }) {
  const [more, setMore] = useState(() => !['streets','satellite','hybrid'].includes(mode));
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const panel = ref.current;
    panel?.querySelector('button')?.focus({preventScroll:true});
    function key(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      } else if (event.key === 'Tab' && panel) {
        const controls = [...panel.querySelectorAll('button:not(:disabled)')].filter(el => el.getClientRects().length);
        if (!controls.length) return;
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (previous?.isConnected) previous.focus({preventScroll:true});
    };
  }, []);
  const shown = more ? options : options.filter(item => ['streets','satellite','hybrid'].includes(item.id));
  const labelFor = item => item.id === 'streets' ? 'Mặc định' : item.id === 'hybrid' ? 'Vệ tinh + đường' : item.label;
  return createPortal(
    <div className="hm-mobile-layers-modal">
      <button className="hm-mobile-layers-backdrop" type="button" tabIndex={-1}
        aria-label="Đóng bảng lớp bản đồ" onClick={onClose}/>
      <section ref={ref} id="hm-mobile-layers-panel" className="hm-mobile-layers-panel"
        role="dialog" aria-modal="true" aria-labelledby="hm-mobile-layers-title">
        <header className="hm-mobile-layers-heading">
          <h2 id="hm-mobile-layers-title">Loại bản đồ</h2>
          <button type="button" aria-label="Đóng lớp bản đồ" onClick={onClose}><X size={23}/></button>
        </header>
        <div className="hm-mobile-basemap-grid" role="group" aria-label="Nền bản đồ">
          {shown.map(item => <button type="button" key={item.id} className="hm-mobile-basemap-tile"
            aria-pressed={mode === item.id} onClick={() => onModeChange(item.id)} title={item.description}>
            <span className="hm-mobile-basemap-swatch">
              <BasemapSwatch mode={item.id}/>
              {mode === item.id && <span className="hm-mobile-layer-check"><Check size={12}/></span>}
            </span>
            <span>{labelFor(item)}</span>
          </button>)}
        </div>
        <button type="button" className="hm-mobile-basemap-more" aria-expanded={more}
          onClick={() => setMore(value => !value)}>
          {more ? 'Thu gọn kiểu nền' : 'Thêm kiểu nền'} <ChevronDown size={15}/>
        </button>
        <div className="hm-mobile-layer-details">
          <h3>Chi tiết bản đồ</h3>
          <div className="hm-mobile-overlay-grid" role="group" aria-label="Lớp dữ liệu">
            {layers.map(({type,label,icon:Icon,tone}) => {
              const active = activeLayers.includes(type);
              return <button key={type} type="button" className={'hm-mobile-overlay-tile tone-' + tone}
                aria-pressed={active} onClick={() => onToggleLayer(type)}>
                <span className="hm-mobile-overlay-swatch">
                  <Icon size={25} strokeWidth={1.8} aria-hidden="true"/>
                  {active && <span className="hm-mobile-layer-check"><Check size={12}/></span>}
                </span>
                <span>{label}</span>
              </button>;
            })}
          </div>
          <p className="hm-mobile-layer-hint">Các lớp được hiển thị khi có dữ liệu và ở mức thu phóng phù hợp.</p>
        </div>
      </section>
    </div>, document.body
  );
}
