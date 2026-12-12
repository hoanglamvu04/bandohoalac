import { useEffect, useRef, useState } from 'react';
import { Clipboard, MapPin, Navigation, Plus, Share2, X } from 'lucide-react';
import * as maplibre from 'maplibre-gl';
import { Link, useLocation } from 'react-router-dom';
import { getHolaMapInstance } from '../mapInteractionBridge.js';
import {shareMapPinPath} from '../lib/mapSavedViews.js';

function formatCoordinate(value) {
  return Number(value).toFixed(6);
}

export default function MapPinOverlay() {
  const embedded = useLocation().pathname === '/embed';
  const [pin, setPin] = useState(null);
  const [shareState,setShareState]=useState(null);
  const markerRef = useRef(null);

  useEffect(() => {
    const handlePin = (event) => {
      const detail = event?.detail || {};
      const lat = Number(detail.lat);
      const lng = Number(detail.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      setShareState(null);
      setPin({
        lat,
        lng,
        title: detail.title || 'Điểm đã ghim',
        subtitle: detail.subtitle || 'Tọa độ trên Hola Maps',
        source: detail.source || 'map',
        basemapPoi:detail.featureKind==='basemap-poi'
      });
    };

    const clearPin = () => {setPin(null);setShareState(null);};
    window.addEventListener('hola-map-pin', handlePin);
    window.addEventListener('hola-map-pin-clear', clearPin);
    return () => {
      window.removeEventListener('hola-map-pin', handlePin);
      window.removeEventListener('hola-map-pin-clear', clearPin);
    };
  }, []);

  useEffect(() => {
    markerRef.current?.remove();
    markerRef.current = null;
    if (!pin) return undefined;

    const map = getHolaMapInstance();
    if (!map) return undefined;

    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'hm-free-pin-marker';
    element.setAttribute('aria-label', pin.title);
    element.innerHTML = '<span></span>';

    markerRef.current = new maplibre.Marker({
      element,
      anchor: 'bottom'
    })
      .setLngLat([pin.lng, pin.lat])
      .addTo(map);

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [pin]);

  async function copyCoordinates() {
    if (!pin) return;
    const text = formatCoordinate(pin.lat) + ', ' + formatCoordinate(pin.lng);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
  }

  async function sharePin(){
    const path=shareMapPinPath(pin);
    if(!path)return;
    const url=window.location.origin+path;
    setShareState({url,copied:false});
    try{await navigator.clipboard.writeText(url);setShareState(current=>current?.url===url?{url,copied:true}:current);}catch{/* manual copy field remains available */}
  }

  function openDirections() {
    if (!pin) return;
    const url = 'https://www.google.com/maps/dir/?api=1&destination=' +
      encodeURIComponent(pin.lat + ',' + pin.lng);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  if (!pin) return null;

  return (
    <aside className="hm-pin-card" aria-label={pin.basemapPoi ? "Địa điểm bản đồ nền" : "Điểm đã ghim"}>
      <div className="hm-pin-card-head">
        <span className="hm-pin-card-icon"><MapPin size={18} /></span>
        <div>
          <strong>{pin.title}</strong>
          <small>{pin.subtitle}</small>
          {pin.basemapPoi&&<small>© OpenStreetMap contributors · Protomaps</small>}
        </div>
        <button type="button" onClick={() => {setPin(null);setShareState(null);}} aria-label="Bỏ ghim"><X size={16} /></button>
      </div>

      <div className="hm-pin-coordinates">
        <span>{formatCoordinate(pin.lat)}</span>
        <span>{formatCoordinate(pin.lng)}</span>
      </div>

      <div className="hm-pin-actions">
        <button type="button" onClick={copyCoordinates}><Clipboard size={15} /> Sao chép</button>
        <button type="button" onClick={openDirections}><Navigation size={15} /> Chỉ đường</button>
        <Link target={embedded ? '_blank' : undefined} rel={embedded ? 'noopener noreferrer' : undefined} to={'/contribute?lat=' + encodeURIComponent(pin.lat) + '&lng=' + encodeURIComponent(pin.lng)}>
          <Plus size={15} /> {pin.basemapPoi ? "Đóng góp" : "Thêm địa điểm"}
        </Link>
      </div>
      {shareMapPinPath(pin)&&<div className="hm-pin-share"><button type="button" onClick={sharePin}><Share2 size={15}/> Chia sẻ vị trí này</button>{shareState&&<div><label>Liên kết vị trí<input readOnly value={shareState.url} onFocus={e=>e.target.select()}/></label><small role="status">{shareState.copied?'Đã sao chép liên kết.':'Sao chép liên kết bên trên để gửi.'}</small></div>}</div>}
    </aside>
  );
}
