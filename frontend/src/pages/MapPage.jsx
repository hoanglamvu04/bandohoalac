import {isTroListing,isTroId,troFresh,troDetailUrl,troGroupKey,troAvailability,troOfferLabel,groupTroMapPlaces} from '../lib/trohoalacMap.js';
import '../hm9-tro-map.css';
import { decodeSharedMapView,decodeSharedMapPin } from '../lib/mapSavedViews.js';
import { SUBTYPES, FURNISHINGS, ROOM_LABEL } from '../lib/propertyDetails.js';
import { AreaProfile,HousingAreaResults,RouteNearbyPlaces,LocalActivityFeed } from '../components/SpatialDiscovery.jsx';
import { searchHousingArea } from '../services/api.js';
import MapSavedViews from '../components/MapSavedViews.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  BookmarkPlus,
  Building2,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Compass,
  Construction,
  Dumbbell,
  Fuel,
  GraduationCap,
  HeartPulse,
  House,
  Heart,
  ExternalLink,
  Landmark,
  Layers,
  Map as MapIcon,
  MapPin,
  Mountain,
  PanelLeftOpen,
  Navigation,
  Plus,
  Route,
  Search,
  Satellite,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  TriangleAlert,
  UtensilsCrossed,
  Waves,
  Wrench,
  X
} from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import MapView from '../components/MapView.jsx';
import MobileMapLayers from '../components/MobileMapLayers.jsx';
import TripPlanner from '../components/TripPlanner.jsx';
import TravelTimeDiscovery from '../components/TravelTimeDiscovery.jsx';
import HousingIntelligencePanel from '../components/HousingIntelligencePanel.jsx';
import HousingContactReveal from '../components/HousingContactReveal.jsx';
import CollectionPicker from '../components/CollectionPicker.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  addFavorite,
  confirmRoadStatus,
  createContribution,
  getCategories,
  getDirections,
  getTripDirections,
  getHousingListings,
  getHousingListing,
  getTroMapHousing,
  getMapLayers,
  getLocalSeoPage,
  getNearbyPlaces,
  getPlace,
  getPlaceMe,
  getPlaces,
  getPlacesInBounds,
  removeFavorite
} from '../services/api.js';
import { LOCAL_BASEMAP_OPTIONS as BASEMAP_OPTIONS } from '../localBasemap.js';
import { focusHolaMapPoint, getHolaMapInstance } from '../mapInteractionBridge.js';
import { publicPlaceKey, trackXHubEvent } from '../lib/xhubAnalytics.js';
import { getBestBrowserLocation } from '../utils/geolocation.js';
import { distanceMeters, formatOpenStatus, isPlaceOpenNow } from '../utils/placeDiscovery.js';
import { REGION_PRESETS } from '../mapConfig.js';
import '../local-seo-map.css';

const LAYERS = [
  { type: 'TERRAIN', label: 'Địa hình', icon: Mountain, tone: 'green' },
  { type: 'ROAD', label: 'Đường nội bộ', icon: Route, tone: 'slate' },
  { type: 'WATER', label: 'Sông / hồ', icon: Waves, tone: 'blue' },
  { type: 'BUILDING', label: 'Công trình', icon: Building2, tone: 'stone' },
  { type: 'LANDMARK', label: 'Địa danh', icon: Landmark, tone: 'green' },
  { type: 'FLOOD', label: 'Vùng ngập', icon: Waves, tone: 'cyan' },
  { type: 'ROAD_CLOSURE', label: 'Đường cấm', icon: Construction, tone: 'red' },
  { type: 'ALERT', label: 'Cảnh báo', icon: TriangleAlert, tone: 'orange' },
  { type: 'PLANNING', label: 'Quy hoạch', icon: MapIcon, tone: 'violet' },
  { type: 'EVENT', label: 'Sự kiện', icon: CalendarDays, tone: 'purple' }
];

const DEFAULT_ACTIVE = ['TERRAIN', 'WATER', 'BUILDING', 'LANDMARK', 'FLOOD', 'ROAD_CLOSURE', 'ALERT'];

const LAYER_MIN_ZOOM = {
  TERRAIN: 12,
  WATER: 12,
  PLANNING: 12.5,
  FLOOD: 12.5,
  LANDMARK: 12.5,
  ROAD: 13,
  ROAD_CLOSURE: 13,
  ALERT: 13,
  EVENT: 13,
  BUILDING: 14
};

const CATEGORY_GROUPS = [
  { id: 'food', label: 'Ăn & uống', icon: '🍽️', slugs: ['cafe', 'an-uong'] },
  {
    id: 'tourism',
    label: 'Du lịch & lưu trú',
    icon: '🏝️',
    slugs: ['homestay', 'villa', 'khu-du-lich', 'check-in', 'trai-nghiem']
  },
  {
    id: 'utilities',
    label: 'Tiện ích',
    icon: '🏥',
    slugs: ['y-te', 'truong-hoc', 'sieu-thi', 'ngan-hang-atm']
  },
  {
    id: 'mobility',
    label: 'Di chuyển',
    icon: '🚌',
    slugs: ['giao-thong', 'nhien-lieu-sac']
  },
  {
    id: 'lifestyle',
    label: 'Đời sống',
    icon: '🏟️',
    slugs: ['the-thao', 'dich-vu', 'co-quan']
  },
  {
    id: 'property',
    label: 'Nhà đất',
    icon: '🏢',
    slugs: ['bat-dong-san']
  }
];

const MOBILE_SHEET_LEVELS = ['peek', 'half', 'full'];

const PLACE_PAGE_SIZE = 45;
const VIRTUAL_LIST_OVERSCAN = 6;
const VIEWPORT_PREFETCH_RATIO = 0.35;
const MAX_LOADED_VIEWPORTS = 24;
// Small pan gestures on mobile should reuse a padded, bounded GeoJSON view.
// Keep the TTL short: road closures and flood alerts can change quickly.
const MAP_LAYER_PREFETCH_RATIO = 0.15;
const MAX_CACHED_LAYER_VIEWPORTS = 4;
const MAP_LAYER_CACHE_TTL_MS = 60_000;

function expandViewport(viewport, ratio = VIEWPORT_PREFETCH_RATIO) {
  const width = Math.max(0, Number(viewport.east) - Number(viewport.west));
  const height = Math.max(0, Number(viewport.north) - Number(viewport.south));
  const padX = width * ratio;
  const padY = height * ratio;

  return {
    west: Number(viewport.west) - padX,
    south: Number(viewport.south) - padY,
    east: Number(viewport.east) + padX,
    north: Number(viewport.north) + padY,
    zoom: Number(viewport.zoom)
  };
}

function viewportContains(outer, inner) {
  if (!outer || !inner) return false;
  return (
    Number(inner.west) >= Number(outer.west) &&
    Number(inner.south) >= Number(outer.south) &&
    Number(inner.east) <= Number(outer.east) &&
    Number(inner.north) <= Number(outer.north)
  );
}

function placeInsideViewport(place, viewport) {
  if (!viewport) return false;
  const lng = Number(place?.lng);
  const lat = Number(place?.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;

  return (
    lng >= Number(viewport.west) &&
    lng <= Number(viewport.east) &&
    lat >= Number(viewport.south) &&
    lat <= Number(viewport.north)
  );
}

function mergeProgressivePlaces(current, incoming) {
  const merged = new Map();

  // New viewport results go first so the sidebar feels relevant to where the
  // user has just moved, while older loaded places remain available.
  for (const place of [...incoming, ...current]) {
    if (!place?.id || merged.has(String(place.id))) continue;
    merged.set(String(place.id), place);
  }

  return Array.from(merged.values());
}

function appendPagedPlaces(current, incoming) {
  const merged = new Map();

  // Paged search results append after the existing page to preserve order.
  for (const place of [...current, ...incoming]) {
    if (!place?.id || merged.has(String(place.id))) continue;
    merged.set(String(place.id), place);
  }

  return Array.from(merged.values());
}

function normalizeViewport(viewport) {
  const round = (value, digits = 4) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    const factor = 10 ** digits;
    return Math.round(n * factor) / factor;
  };

  return {
    west: round(viewport.west),
    south: round(viewport.south),
    east: round(viewport.east),
    north: round(viewport.north),
    zoom: round(viewport.zoom, 2)
  };
}

function viewportKey(viewport) {
  const normalized = normalizeViewport(viewport);
  return [
    normalized.west,
    normalized.south,
    normalized.east,
    normalized.north,
    normalized.zoom
  ].join(':');
}


const PLACE_CATEGORY_VISUALS = [
  { key: 'cafe', tone: 'cafe', icon: Coffee, aliases: ['cafe', 'coffee', 'ca phe'] },
  { key: 'food', tone: 'food', icon: UtensilsCrossed, aliases: ['an uong', 'food', 'restaurant', 'nha hang', 'quan an'] },
  { key: 'homestay', tone: 'stay', icon: House, aliases: ['homestay', 'luu tru', 'hotel', 'resort'] },
  { key: 'villa', tone: 'stay', icon: Building2, aliases: ['villa', 'biet thu'] },
  { key: 'tourism', tone: 'tourism', icon: Mountain, aliases: ['khu du lich', 'tourism', 'tourist', 'du lich'] },
  { key: 'checkin', tone: 'checkin', icon: Camera, aliases: ['check in', 'checkin', 'chup anh'] },
  { key: 'experience', tone: 'experience', icon: Compass, aliases: ['trai nghiem', 'vui choi', 'giai tri', 'experience'] },
  { key: 'school', tone: 'school', icon: GraduationCap, aliases: ['truong', 'school', 'giao duc'] },
  { key: 'health', tone: 'health', icon: HeartPulse, aliases: ['y te', 'hospital', 'medical', 'benh vien', 'phong kham'] },
  { key: 'market', tone: 'market', icon: ShoppingBag, aliases: ['sieu thi', 'cua hang', 'shop', 'market'] },
  { key: 'bank', tone: 'bank', icon: Landmark, aliases: ['ngan hang', 'atm', 'bank'] },
  { key: 'fuel', tone: 'fuel', icon: Fuel, aliases: ['nhien lieu', 'tram xang', 'cay xang', 'sac', 'fuel'] },
  { key: 'government', tone: 'government', icon: Landmark, aliases: ['co quan', 'government', 'ubnd', 'hanh chinh'] },
  { key: 'sport', tone: 'sport', icon: Dumbbell, aliases: ['the thao', 'sport', 'gym', 'fitness'] },
  { key: 'service', tone: 'service', icon: Wrench, aliases: ['dich vu', 'service', 'spa', 'salon'] },
  { key: 'transport', tone: 'transport', icon: Route, aliases: ['giao thong', 'transport', 'ben xe', 'tram xe'] },
  { key: 'property', tone: 'property', icon: Building2, aliases: ['bat dong san', 'real estate', 'nha dat'] }
];

function normalizePlaceCategory(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// The mobile filter is outside the scrollable chip row, with its own
// scrolling surface and focus scope. Desktop/embed keep the existing popover.
function MobileFilterSurface({ mobile, onClose, children }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!mobile) return undefined;
    const previous = document.activeElement;
    const dialog = document.getElementById('hm-discovery-filter-panel');
    dialog?.querySelector('button')?.focus({ preventScroll: true });
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')]
        .filter(el => el.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [mobile]);
  if (!mobile) return children;
  return createPortal(
    <div className="hm-mobile-filter-modal">
      <button type="button" tabIndex={-1} className="hm-mobile-filter-backdrop" aria-label="Đóng bộ lọc ngoài panel" onClick={onClose} />
      {children}
    </div>, document.body
  );
}

// Keep report input above every map control and outside the map stacking
// context. Desktop retains the legacy surface and form behavior.
function RoadReportSurface({ mobile, onClose, children }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!mobile) return undefined;
    const panel = document.getElementById('hm-road-report-panel');
    const shell = document.querySelector('.map-app-shell');
    const previous = document.activeElement?.closest('.hm-report-status')
      || document.querySelector('.hm-report-status');
    const wasInert = shell?.inert;
    if (shell) shell.inert = true;
    panel?.querySelector('button')?.focus({ preventScroll: true });
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
        .filter(el => el.getClientRects().length > 0);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (shell) shell.inert = wasInert;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [mobile]);
  if (!mobile) return <div className="hm-status-modal-backdrop" role="presentation" onMouseDown={onClose}>{children}</div>;
  return createPortal(
    <div className="hm-mobile-status-surface">
      <button type="button" tabIndex={-1} className="hm-mobile-status-shade"
        aria-label="Đóng báo cáo ngoài panel" onClick={onClose}/>
      {children}
    </div>, document.body
  );
}

// Mobile choices use the same icon tile / blue check visual language as the
// V11 layer picker. Values and callbacks come from the existing filter schema.
function MobileFilterTiles({ label, value, options, onChange, searchable, searchPlaceholder }) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const categoryField = label === 'Danh mục' || label === 'Loại ăn uống';
  const ordered = categoryField ? [...options].sort((a,b) => {
    const priority = ['all','an-uong','cafe','bat-dong-san'];
    const rank = item => priority.includes(item.value) ? priority.indexOf(item.value) : priority.length;
    return rank(a)-rank(b);
  }) : options;
  const canExpand = ordered.length > 8;
  const needle = normalizePlaceCategory(search);
  const chosen = ordered.find(option => String(option.value) === String(value));
  let shown = expanded ? ordered : ordered.slice(0,8);
  if (!expanded && chosen && !shown.includes(chosen)) shown = [...shown.slice(0,7),chosen];
  if (expanded && needle) shown = shown.filter(option => normalizePlaceCategory(option.label).includes(needle));
  function visual(option) {
    if (categoryField) {
      if (option.value === 'all') return {icon:MapIcon,tone:'blue'};
      return getPlaceCategoryVisual({categorySlug:option.value,category:option.label});
    }
    if (label === 'Đánh giá') return {icon:Star,tone:'gold'};
    return {icon:({relevant:Sparkles,nearest:Navigation,rating:Star,recent:Clock3})[option.value] || SlidersHorizontal,tone:option.value === 'rating' ? 'gold' : 'blue'};
  }
  return <section className="hm-mobile-filter-section">
    <h3>{label}</h3>
    {expanded && searchable && <div className="hm-mobile-filter-search">
      <Search size={16} aria-hidden="true"/>
      <input value={search} onChange={event=>setSearch(event.target.value)}
        placeholder={searchPlaceholder} aria-label={searchPlaceholder}/>
    </div>}
    <div className={'hm-mobile-filter-tiles' + (categoryField ? ' category-tiles' : '')} role="group" aria-label={label}>
      {shown.map(option=>{
        const active=String(option.value)===String(value);
        const {icon:Icon,tone}=visual(option);
        return <button type="button" key={String(option.value)} aria-pressed={active}
          disabled={option.disabled} className={'hm-mobile-filter-tile tone-'+tone}
          onClick={()=>onChange(option.value)}>
          <span className="hm-mobile-filter-swatch">
            <Icon size={22} strokeWidth={1.8} aria-hidden="true"/>
            {active && <span className="hm-mobile-layer-check" aria-hidden="true"><Check size={12}/></span>}
          </span>
          <span>{option.label}</span>
        </button>;
      })}
    </div>
    {shown.length===0 && <p className="hm-mobile-filter-empty">Không tìm thấy lựa chọn phù hợp.</p>}
    {canExpand && <button type="button" className="hm-mobile-filter-more" aria-expanded={expanded}
      onClick={()=>{setExpanded(!expanded);setSearch('');}}>
      {expanded ? 'Thu gọn danh mục' : 'Xem tất cả danh mục'} <ChevronDown size={15} aria-hidden="true"/>
    </button>}
  </section>;
}

// Mobile housing budget: reuse the established VND URL/API fields. Never
// mix monthly rent and total sale price in a single range.
function MobileHousingPrice({ sale, min, max, onChange }) {
  const minimums = sale ? [1000000000,2000000000,3000000000,5000000000] : [1000000,1500000,2000000,2500000,3000000];
  const maximums = sale ? [2000000000,3000000000,5000000000,10000000000] : [1500000,2000000,2500000,3000000,4000000,5000000];
  const presets = sale
    ? [['','', 'Mọi mức giá'],['','2000000000','Dưới / đến 2 tỷ'],['2000000000','5000000000','2–5 tỷ'],['5000000000','','Từ 5 tỷ']]
    : [['','','Mọi mức giá'],['','1500000','Đến 1,5 triệu'],['1500000','3000000','1,5–3 triệu'],['3000000','','Từ 3 triệu']];
  const format = value => sale ? formatHousingSalePrice(value) : formatHousingRent(value).replace('/tháng','');
  const optionsFor = (numbers,value) => [...new Set([...numbers.map(String),...(value ? [String(value)] : [])])].sort((a,b)=>Number(a)-Number(b));
  const low = String(min || ''), high = String(max || '');
  const invalid = low && high && Number(low)>Number(high);
  return <section className="hm-mobile-budget">
    <div className="hm-mobile-budget-heading">
      <span className="hm-mobile-budget-icon"><Building2 size={22} aria-hidden="true"/></span>
      <div><h3>{sale ? 'Khoảng giá bán' : 'Khoảng giá thuê'}</h3>
      <small>{sale ? 'Tổng giá trị bất động sản' : 'VNĐ / tháng · Chọn Cần bán để xem giá bán'}</small></div>
    </div>
    <div className="hm-mobile-budget-current">{low || high ? (low ? format(low) : 'Không giới hạn')+' – '+(high ? format(high) : 'Không giới hạn') : 'Mọi mức giá'}</div>
    <div className="hm-mobile-budget-presets" role="group" aria-label={sale ? 'Khoảng giá bán nhanh' : 'Khoảng giá thuê nhanh'}>
      {presets.map(([lo,hi,label])=><button key={label} type="button" aria-pressed={low===lo&&high===hi}
        onClick={()=>onChange(lo,hi)}>{label}{low===lo&&high===hi&&<Check size={14} aria-hidden="true"/>}</button>)}
    </div>
    <div className="hm-mobile-budget-range">
      <label><span>{sale ? 'Giá bán từ' : 'Giá từ'}</span>
        <select aria-label={sale ? 'Giá bán từ' : 'Giá từ'} value={low} onChange={event=>onChange(event.target.value,high)}>
          <option value="">Không giới hạn</option>
          {optionsFor(minimums,low).map(value=><option key={value} value={value} disabled={!!high&&Number(value)>Number(high)}>{format(value)}</option>)}
        </select>
      </label>
      <label><span>{sale ? 'Giá bán tối đa' : 'Giá tối đa'}</span>
        <select aria-label={sale ? 'Giá bán tối đa' : 'Giá tối đa'} value={high} onChange={event=>onChange(low,event.target.value)}>
          <option value="">Không giới hạn</option>
          {optionsFor(maximums,high).map(value=><option key={value} value={value} disabled={!!low&&Number(value)<Number(low)}>{format(value)}</option>)}
        </select>
      </label>
    </div>
    {invalid&&<p role="alert">Giá tối thiểu không được lớn hơn giá tối đa. Chọn lại khoảng giá.</p>}
  </section>;
}

function MapFilterSelect({
  label,
  value,
  options,
  onChange,
  searchable = false,
  searchPlaceholder = 'Tìm lựa chọn...',
  mobileTiles = false
}) {
  const detailsRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const selected = options.find((option) => String(option.value) === String(value)) ||
    (value && /^\d+$/.test(String(value)) ? {value,label:new Intl.NumberFormat('vi-VN').format(Number(value))+' (tùy chọn)'} : options[0]) || null;
  const needle = normalizePlaceCategory(searchQuery);
  const visibleOptions = needle
    ? options.filter((option) => normalizePlaceCategory(option.label).includes(needle))
    : options;

  function choose(option) {
    if (option.disabled) return;
    onChange(option.value);
    setSearchQuery('');
    detailsRef.current?.removeAttribute('open');
  }

  if (mobileTiles) return <MobileFilterTiles label={label} value={value} options={options}
    onChange={onChange} searchable={searchable} searchPlaceholder={searchPlaceholder}/>;

  const FieldIcon = label === 'Đánh giá' ? Star : label === 'Sắp xếp' ? SlidersHorizontal
    : label.includes('Giá') ? Building2 : label.includes('Diện tích') ? MapIcon
      : label.includes('FPT') ? Navigation : label === 'Tình trạng' ? BadgeCheck
        : label === 'Nội thất' ? Landmark : label === 'Loại hình chi tiết' ? Layers : House;
  return (
    <div className="hm-filter-field hm-filter-select-field">
      <span>{label}</span>
      <details
        className="hm-filter-select"
        ref={detailsRef}
        onToggle={(event) => {
          if (!event.currentTarget.open) setSearchQuery('');
        }}
      >
        <summary>
          <span className="hm-filter-summary-icon" hidden><FieldIcon size={17} aria-hidden="true"/></span>
          <strong>{selected?.label || 'Chọn'}</strong>
          <ChevronDown size={14} />
        </summary>

        <div className="hm-filter-select-menu">
          {searchable && (
            <div className="hm-filter-select-search">
              <Search size={14} />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={searchPlaceholder}
                onClick={(event) => event.stopPropagation()}
                aria-label={searchPlaceholder}
              />
            </div>
          )}

          <div className="hm-filter-select-options" role="listbox" aria-label={label}>
            {visibleOptions.map((option) => {
              const active = String(option.value) === String(value);
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active ? 'active' : ''}
                  disabled={option.disabled}
                  onClick={() => choose(option)}
                >
                  <span>{option.label}</span>
                  {active && <Check size={14} />}
                </button>
              );
            })}

            {!visibleOptions.length && (
              <div className="hm-filter-select-empty">Không tìm thấy lựa chọn phù hợp.</div>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}

function getPlaceCategoryVisual(place) {
  const categoryValue = typeof place?.category === 'object'
    ? [place.category?.name, place.category?.slug].filter(Boolean).join(' ')
    : place?.category;
  const haystack = normalizePlaceCategory([
    categoryValue,
    place?.categorySlug,
    place?.category_slug
  ].filter(Boolean).join(' '));

  return PLACE_CATEGORY_VISUALS.find((item) =>
    item.aliases.some((alias) => haystack.includes(alias))
  ) || { key: 'default', tone: 'default', icon: MapPin };
}

function getPlaceListImage(place) {
  const candidates = [
    place?.thumbnails?.[0],
    place?.thumbnail,
    place?.cardImages?.[0],
    place?.cardImage,
    place?.images?.[0]
  ];
  return candidates.find((value) => typeof value === 'string' && value.trim()) || '';
}

function PlaceCategoryIcon({ place, size = 24 }) {
  const visual = getPlaceCategoryVisual(place);
  const Icon = visual.icon;
  return <Icon size={size} strokeWidth={2.25} aria-hidden="true" />;
}

function formatDistance(meters) {
  const value = Number(meters) || 0;
  return value >= 1000 ? (value / 1000).toFixed(1) + ' km' : Math.round(value) + ' m';
}

function formatDuration(seconds) {
  const minutes = Math.max(1, Math.round((Number(seconds) || 0) / 60));
  if (minutes < 60) return minutes + ' phút';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours + ' giờ' + (rest ? ' ' + rest + ' phút' : '');
}

function formatPlaceAge(value) {
  if (!value) return '';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000));
  if (days === 0) return 'hôm nay';
  if (days === 1) return 'hôm qua';
  if (days < 30) return days + ' ngày trước';
  const months = Math.floor(days / 30);
  if (months < 12) return months + ' tháng trước';
  const years = Math.floor(months / 12);
  return years + ' năm trước';
}

function getPlaceFreshness(place) {
  const verifiedAt = place?.lastVerifiedAt;
  const fallbackAt = place?.updatedAt || place?.createdAt;
  const date = verifiedAt || fallbackAt;
  const timestamp = date ? new Date(date).getTime() : NaN;
  const days = Number.isFinite(timestamp)
    ? Math.max(0, Math.floor((Date.now() - timestamp) / 86400000))
    : null;

  if (verifiedAt) {
    return {
      verified: true,
      tone: days !== null && days <= 60 ? 'verified' : 'verified-old',
      label: 'Đã xác minh' + (date ? ' · ' + formatPlaceAge(date) : ''),
      shortLabel: 'Đã xác minh'
    };
  }

  if (days === null) {
    return { verified: false, tone: 'unknown', label: 'Dữ liệu cộng đồng', shortLabel: 'Cộng đồng' };
  }

  if (days <= 30) {
    return { verified: false, tone: 'fresh', label: 'Mới cập nhật · ' + formatPlaceAge(date), shortLabel: 'Mới cập nhật' };
  }
  if (days <= 180) {
    return { verified: false, tone: 'recent', label: 'Cập nhật ' + formatPlaceAge(date), shortLabel: 'Đã cập nhật' };
  }
  return { verified: false, tone: 'stale', label: 'Có thể cần cập nhật · ' + formatPlaceAge(date), shortLabel: 'Cần cập nhật' };
}

function placeDistanceLabel(place, placeScope) {
  if (Number.isFinite(Number(place?.distanceFromUser))) {
    return formatDistance(place.distanceFromUser);
  }
  if (placeScope === 'nearby' && Number.isFinite(Number(place?.distance))) {
    return formatDistance(place.distance);
  }
  return '';
}

function mergeUniquePlaces(items = []) {
  const merged = new Map();
  for (const place of items.flat()) {
    if (!place?.id) continue;
    const key = String(place.id);
    if (!merged.has(key)) merged.set(key, place);
  }
  return Array.from(merged.values());
}

function formatHousingRent(value) {
  if (value === null || value === undefined || value === '') return 'Chưa cập nhật giá';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Chưa cập nhật giá';
  if (amount >= 1000000) {
    return (amount / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu/tháng';
  }
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ/tháng';
}

function formatHousingSalePrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return 'Liên hệ giá';
  if (amount >= 1000000000) return (amount / 1000000000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ';
  if (amount >= 1000000) return (amount / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function formatHousingPrice(housing) {
  return housing?.listingType === 'SALE'
    ? formatHousingSalePrice(housing.totalPriceVnd)
    : (housing?.roomTypeCount>0?'Từ ':'')+formatHousingRent(housing?.monthlyRent);
}

function realEstatePropertyLabel(type) {
  return ({ LAND: 'Đất', HOUSE: 'Nhà ở', APARTMENT: 'Căn hộ', VILLA: 'Biệt thự', COMMERCIAL: 'Mặt bằng', OTHER: 'Bất động sản' })[type] || 'Bất động sản';
}

function housingAvailabilityLabel(status) {
  if (status === 'AVAILABLE') return 'Còn phòng';
  if (status === 'LIMITED') return 'Sắp hết';
  if (status === 'FULL') return 'Hết phòng';
  return 'Chưa xác nhận';
}

function housingAmenityLabels(housing) {
  if (!housing) return [];
  return [
    [housing.hasAirConditioner, 'Điều hòa'],
    [housing.hasWaterHeater, 'Nóng lạnh'],
    [housing.hasPrivateBathroom, 'Khép kín'],
    [housing.hasLoft, 'Có gác'],
    [housing.hasBalcony, 'Ban công'],
    [housing.hasParking, 'Chỗ để xe'],
    [housing.allowsPets, 'Thú cưng']
  ].filter(([enabled]) => enabled === true).map(([, label]) => label);
}

function stripHousingIntent(value) {
  return String(value || '')
    .replace(/(?:phòng|phong)\s*(?:trọ|tro)/gi, ' ')
    .replace(/(?:nhà|nha)\s*(?:trọ|tro)/gi, ' ')
    .replace(/(?:phòng|phong|nhà|nha)\s*(?:cho\s*)?(?:thuê|thue)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function MapPage({ routeDestination, setRouteDestination }) {
  const location = useLocation();
  const [mobileViewport, setMobileViewport] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  );
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const sync = () => setMobileViewport(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const officialEmbed = location.pathname === '/embed';
  const publicDiscovery = location.pathname === '/map' || officialEmbed;
  const mobileV10 = publicDiscovery && mobileViewport;
  const inEmbed = location.pathname === '/embed' || location.pathname.startsWith('/embed/') || location.pathname.startsWith('/local-map/');
  const { isModerator, user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [places, setPlaces] = useState([]);
  const [areaDrawing,setAreaDrawing]=useState(false);
  const [areaVertices,setAreaVertices]=useState([]);
  const [areaResult,setAreaResult]=useState(null);
  const [areaError,setAreaError]=useState('');
  const [areaBusy,setAreaBusy]=useState(false);
  const areaRequestRef=useRef(0);
  function clearHousingArea(){
    areaRequestRef.current++;setAreaDrawing(false);setAreaVertices([]);setAreaResult(null);setAreaError('');setAreaBusy(false);
  }
  async function finishHousingArea(){
    const id=++areaRequestRef.current;setAreaBusy(true);setAreaError('');
    try {
      const filters=Object.fromEntries(Object.entries(housingRequestParams({includeQuery:true})).filter(([k,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)]));
      const result=await searchHousingArea({points:areaVertices,filters});
      if(id!==areaRequestRef.current)return;
      setAreaResult(result);setAreaDrawing(false);setSidebarTab('tools');setLeftOpen(true);
      if (isMobileMapViewport()) setMobileSheetLevel('full');
    }catch(e){if(id===areaRequestRef.current)setAreaError(e.response?.data?.error||'Vùng tìm kiếm chưa hợp lệ.');}
    finally{if(id===areaRequestRef.current)setAreaBusy(false);}
  }
  const [localSeoView, setLocalSeoView] = useState(null);
  const [visiblePlaceCount, setVisiblePlaceCount] = useState(PLACE_PAGE_SIZE);
  const [listPagination, setListPagination] = useState({
    kind: 'none',
    offset: 0,
    total: null,
    hasMore: false,
    params: null
  });
  const [loadingMorePlaces, setLoadingMorePlaces] = useState(false);
  const [listScrollTop, setListScrollTop] = useState(0);
  const [listViewportHeight, setListViewportHeight] = useState(600);
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState(() => searchParams.get('category') || 'all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const keepFilterOnModeSwitch = useRef(false);
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);
  useEffect(() => { if (!mobileV10) setMobileLayersOpen(false); }, [mobileV10]);
  const [minRating, setMinRating] = useState(() => searchParams.get('rating') || '');
  const [openNow, setOpenNow] = useState(() => searchParams.get('open') === '1');
  const [sortMode, setSortMode] = useState(() => searchParams.get('sort') || 'relevant');
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredPlaceId, setHoveredPlaceId] = useState(null);
  const [mobileSheetLevel, setMobileSheetLevel] = useState('half');
  const [activeLayers, setActiveLayers] = useState(DEFAULT_ACTIVE);
  const [basemapMode, setBasemapMode] = useState('streets');
  const [mapData, setMapData] = useState({ type: 'FeatureCollection', features: [] });
  const [viewport, setViewport] = useState(null);
  const [marketGrid,setMarketGrid]=useState(null);
  const sharedViewRef=useRef('');
  const sharedPinRef=useRef('');
  const sharedPinParam=searchParams.get('pin')||'';
  const sharedViewParam=searchParams.get('mapView')||'';
  useEffect(()=>{
    if(!sharedViewParam){sharedViewRef.current='';return;}
    if(!viewport||!publicDiscovery||sharedViewRef.current===sharedViewParam)return;
    const v=decodeSharedMapView(sharedViewParam),map=getHolaMapInstance();
    if(v&&map?.getContainer()?.isConnected){sharedViewRef.current=sharedViewParam;map.jumpTo({center:[v.lng,v.lat],zoom:v.zoom});}
  },[viewport,sharedViewParam,publicDiscovery]);
  useEffect(()=>{
    if(!sharedPinParam){sharedPinRef.current='';return;}
    if(!viewport||!publicDiscovery||sharedPinRef.current===sharedPinParam||searchParams.get('place')||searchParams.get('trip'))return;
    const pin=decodeSharedMapPin(sharedPinParam),map=getHolaMapInstance();
    if(!pin||!map?.getContainer()?.isConnected)return;
    sharedPinRef.current=sharedPinParam;
    map.jumpTo({center:[pin.lng,pin.lat],zoom:17.5});
    window.dispatchEvent(new CustomEvent('hola-map-pin',{detail:{...pin,source:'shared-pin',title:'Điểm được chia sẻ',subtitle:'Tọa độ do người gửi chọn · Chưa xác minh'}}));
  },[viewport,sharedPinParam,publicDiscovery,searchParams]);
  const [dataLoading, setDataLoading] = useState(false);
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window === 'undefined'
      ? true
      : !window.matchMedia('(max-width: 760px)').matches
  );
  const [sidebarTab, setSidebarTab] = useState('places');
  const [userLocation, setUserLocation] = useState(null);
  const [placeScope, setPlaceScope] = useState('viewport');
  const [placeScopeLoading, setPlaceScopeLoading] = useState(false);
  const [nearbyRadius, setNearbyRadius] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [inspectorExpanded, setInspectorExpanded] = useState(false);
  const inspectorDragRef = useRef(null);
  const inspectorDraggedRef = useRef(false);
  const [favorite, setFavorite] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState('REPORT_FLOOD');
  const [reportSeverity, setReportSeverity] = useState('MEDIUM');
  const [reportReason, setReportReason] = useState('');
  const [reportLocation, setReportLocation] = useState(null);
  const [reportPhotos, setReportPhotos] = useState([]);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [selectedStatusFeature, setSelectedStatusFeature] = useState(null);
  const [statusConfirming, setStatusConfirming] = useState(false);
  const [statusRefreshKey, setStatusRefreshKey] = useState(0);

  const routeRequestRef = useRef(0);
  useEffect(() => () => { routeRequestRef.current++; }, []);
  const [routeData, setRouteData] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [tripStops, setTripStops] = useState([]);
  const [tripRouteData, setTripRouteData] = useState(null);
  const [tripPlannerOpen, setTripPlannerOpen] = useState(false);
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState('');
  const [collectionPickerOpen, setCollectionPickerOpen] = useState(false);

  const lastPlacesRequestKeyRef = useRef('');
  const loadedPlaceBoundsRef = useRef([]);
  const boundsPaginationRef = useRef(new Map());
  const layerViewportCacheRef = useRef([]);
  const layerCacheRefreshKeyRef = useRef(statusRefreshKey);
  const galleryTouchStartRef = useRef(null);
  const placeRowRefs = useRef(new Map());
  const placeListRef = useRef(null);
  const loadingMorePlacesRef = useRef(false);
  const sheetDragRef = useRef(null);
  const sheetDragMovedRef = useRef(false);

  const regionId = searchParams.get('region') || 'all';
  const requestedPlaceId = searchParams.get('place') || '';
  const sharedTripParam = searchParams.get('trip') || '';
  const localSeoSlug = location.pathname.startsWith('/local-map/')
    ? decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '')
    : '';
  const focusRegion = REGION_PRESETS.find((item) => item.id === regionId) || REGION_PRESETS[0];
  const categoryBySlug = useMemo(
    () => new Map(categories.map((item) => [item.slug, item])),
    [categories]
  );
  const activeCategoryGroup = useMemo(
    () => CATEGORY_GROUPS.find((group) => group.slugs.includes(category)) || null,
    [category]
  );
  const verticalMode = searchParams.get('vertical') || '';
  const isHousingMode = verticalMode === 'housing';
  useEffect(()=>{if(!isHousingMode)clearHousingArea();},[isHousingMode]);
  useEffect(()=>()=>{areaRequestRef.current++;},[]);
  const isFoodMode = verticalMode === 'food';
  const isCommonMode = publicDiscovery && !verticalMode && category === 'all';
  const discoveryNeedle = query.trim();
  const viewportReady = Boolean(viewport);
  // Search and housing queries have no spatial parameters. Panning should
  // only restart the request for unfiltered map browsing.
  const discoveryBounds = isHousingMode || discoveryNeedle ? null : viewport;
  const discoverySort = isHousingMode ? sortMode : '';
  const housingListingType = searchParams.get('listingType') || '';
  const housingSource = ['native','trohoalac'].includes(searchParams.get('source'))?searchParams.get('source'):'';
  const housingRoomType = (searchParams.get('roomType')||'').slice(0,100);
  const housingOfferKind = ['rent','transfer','roommate','bed'].includes(searchParams.get('offerKind'))?searchParams.get('offerKind'):'';
  const housingMinAvailableRooms = /^\d+$/.test(searchParams.get('minAvailableRooms')||'')?searchParams.get('minAvailableRooms'):'';
  const [mirrorView,setMirrorView]=useState(null);
  const [mirrorClock,setMirrorClock]=useState(Date.now);
  const housingPropertyType = searchParams.get('propertyType') || '';
  useEffect(()=>{setMarketGrid(null);},[isHousingMode,housingListingType,housingPropertyType]);
  const housingSubtype = searchParams.get('subtype') || '';
  const housingFurnishing = searchParams.get('furnishing') || '';
  const housingMinArea = searchParams.get('minArea') || '';
  const housingMaxArea = searchParams.get('maxArea') || '';
  const housingSubmissionLink = viewport
    ? '/dang-tin-bat-dong-san?lat=' + ((Number(viewport.north) + Number(viewport.south)) / 2).toFixed(6) +
      '&lng=' + ((Number(viewport.east) + Number(viewport.west)) / 2).toFixed(6)
    : '/dang-tin-bat-dong-san';
  const housingMinRent = searchParams.get('minRent') || '';
  const housingMinPrice = searchParams.get('minPrice') || '';
  const housingMaxPrice = searchParams.get('maxPrice') || '';
  const housingMaxRent = searchParams.get('maxRent') || '';
  const housingMaxDistanceFpt = searchParams.get('maxDistanceFpt') || '';
  const housingAvailability = searchParams.get('availability') || '';
  const housingAvailableOnly = searchParams.get('availableOnly') === 'true';
  const housingPartnerOnly = searchParams.get('partnerOnly') === 'true';
  const housingPrivateBathroom = searchParams.get('privateBathroom') === 'true';
  const housingParking = searchParams.get('parking') === 'true';
  const housingFilterSignature = [
    housingListingType,housingSource,housingRoomType,housingOfferKind,housingMinAvailableRooms, housingPropertyType, housingSubtype, housingFurnishing, housingMinArea, housingMaxArea,
    housingMinRent,
    housingMaxRent,
    housingMinPrice,
    housingMaxPrice,
    housingMaxDistanceFpt,
    housingAvailability,
    housingAvailableOnly ? '1' : '0',
    housingPartnerOnly ? '1' : '0',
    housingPrivateBathroom ? '1' : '0',
    housingParking ? '1' : '0'
  ].join(':');
  const activeCategoryLabel = isHousingMode
    ? 'Bất động sản'
    : isFoodMode && category === 'all'
      ? 'Ăn uống'
      : category === 'all'
        ? 'Danh mục'
        : categoryBySlug.get(category)?.name || activeCategoryGroup?.label || 'Danh mục';
  const advancedFilterCount = [
    category !== 'all' && !isHousingMode,
    Boolean(minRating),
    sortMode !== 'relevant',
    isHousingMode && Boolean(housingListingType),
    isHousingMode&&Boolean(housingSource),isHousingMode&&Boolean(housingRoomType),isHousingMode&&Boolean(housingOfferKind),isHousingMode&&Boolean(housingMinAvailableRooms),
    isHousingMode && Boolean(housingPropertyType),
    isHousingMode && Boolean(housingSubtype),
    isHousingMode && Boolean(housingFurnishing),
    isHousingMode && Boolean(housingMinArea),
    isHousingMode && Boolean(housingMaxArea),
    isHousingMode && Boolean(housingMinRent),
    isHousingMode && Boolean(housingMaxRent),
    isHousingMode && Boolean(housingMinPrice),
    isHousingMode && Boolean(housingMaxPrice),
    isHousingMode && Boolean(housingMaxDistanceFpt),
    isHousingMode && Boolean(housingAvailability),
    isHousingMode && housingAvailableOnly,
    isHousingMode && housingPartnerOnly,
    isHousingMode && housingPrivateBathroom,
    isHousingMode && housingParking
  ].filter(Boolean).length;
  // The mobile summary mirrors advancedFilterCount, including URL-loaded
  // housing filters. Use the existing change handlers for removal so their
  // dependent-filter clearing and request invalidation rules stay intact.
  const mobileActiveFilters = mobileV10 ? [
    category !== 'all' && !isHousingMode && ['category', categoryBySlug.get(category)?.name || ({cafe:'Cafe','an-uong':'Quán ăn'})[category] || category, () => handleCategoryChange('all')],
    minRating && ['rating', '★ '+minRating+'+', () => handleRatingChange('')],
    sortMode !== 'relevant' && ['sort', ({nearest:'Gần vị trí tôi',rating:'Đánh giá cao',recent:'Mới cập nhật','rent-asc':'Giá thuê thấp trước','rent-desc':'Giá thuê cao trước','price-asc':'Giá bán thấp trước','price-desc':'Giá bán cao trước','fpt-distance':'Gần ĐH FPT trước'})[sortMode] || 'Sắp xếp riêng', () => handleSortChange('relevant')],
    ...(isHousingMode ? [
      ['listingType',housingListingType,({SALE:'Cần bán',RENT:'Cho thuê'})[housingListingType] || 'Giao dịch riêng'],
      ['source',housingSource,housingSource==='trohoalac'?'TRỌ HÒA LẠC':'Nguồn HOLA khác'],
      ['roomType',housingRoomType,'Loại phòng: '+housingRoomType],['offerKind',housingOfferKind,troOfferLabel(housingOfferKind)],
      ['minAvailableRooms',housingMinAvailableRooms,'Ít nhất '+housingMinAvailableRooms+' phòng còn'],
      ['propertyType',housingPropertyType,realEstatePropertyLabel(housingPropertyType)],
      ['subtype',housingSubtype,SUBTYPES.find(item=>item[0]===housingSubtype)?.[1] || 'Loại hình chi tiết'],
      ['furnishing',housingFurnishing,FURNISHINGS.find(item=>item[0]===housingFurnishing)?.[1] || 'Nội thất'],
      ['minArea',housingMinArea,'Diện tích từ '+housingMinArea+' m²'],
      ['maxArea',housingMaxArea,'Diện tích đến '+housingMaxArea+' m²'],
      ['minRent',housingMinRent,'Thuê từ '+Number(housingMinRent).toLocaleString('vi-VN')+' đ/tháng'],
      ['maxRent',housingMaxRent,'Thuê đến '+Number(housingMaxRent).toLocaleString('vi-VN')+' đ/tháng'],
      ['minPrice',housingMinPrice,'Bán từ '+Number(housingMinPrice).toLocaleString('vi-VN')+' đ'],
      ['maxPrice',housingMaxPrice,'Bán đến '+Number(housingMaxPrice).toLocaleString('vi-VN')+' đ'],
      ['maxDistanceFpt',housingMaxDistanceFpt,'Cách ĐH FPT ≤ '+(Number(housingMaxDistanceFpt)/1000).toLocaleString('vi-VN')+' km'],
      ['availability',housingAvailability,({AVAILABLE:'Tình trạng: còn phòng',LIMITED:'Sắp hết',FULL:'Hết phòng',UNKNOWN:'Chưa xác nhận'})[housingAvailability] || 'Tình trạng riêng'],
      ['availableOnly',housingAvailableOnly,'Chỉ còn phòng'],
      ['partnerOnly',housingPartnerOnly,'HOLA Partner'],
      ['privateBathroom',housingPrivateBathroom,'Khép kín'],
      ['parking',housingParking,'Chỗ để xe']
    ].filter(([,value])=>Boolean(value)).map(([key,,label])=>[key,label,()=>handleHousingFilterChange(key,null)]) : [])
  ].filter(Boolean) : [];
  const hasActiveFilters = Boolean(
    query.trim() ||
    (category !== 'all' && !isHousingMode) ||
    openNow ||
    minRating ||
    (isHousingMode && advancedFilterCount)
  );

  function housingRequestParams({ includeQuery = true } = {}) {
    const cleanQuery = includeQuery ? stripHousingIntent(query) : '';
    const housingSort = sortMode === 'rent-asc'
      ? 'rent_asc'
      : sortMode === 'rent-desc'
        ? 'rent_desc'
        : sortMode === 'price-asc'
          ? 'price_asc'
          : sortMode === 'price-desc'
            ? 'price_desc'
            : sortMode === 'fpt-distance'
          ? 'distance'
          : sortMode === 'recent'
            ? 'freshest'
            : 'recommended';

    return {
      q: cleanQuery || undefined,
      listingType: housingListingType || undefined,
      source:housingSource||undefined,roomType:housingRoomType||undefined,offerKind:housingOfferKind||undefined,minAvailableRooms:housingMinAvailableRooms||undefined,
      propertyType: housingPropertyType || undefined,
      subtype: housingSubtype || undefined,
      furnishing: housingFurnishing || undefined,
      minArea: housingMinArea || undefined,
      maxArea: housingMaxArea || undefined,
      minRent: housingMinRent || undefined,
      maxRent: housingMaxRent || undefined,
      minPrice: housingMinPrice || undefined,
      maxPrice: housingMaxPrice || undefined,
      maxDistanceFpt: housingMaxDistanceFpt || undefined,
      availability: housingAvailability || undefined,
      availableOnly: housingAvailableOnly ? 'true' : undefined,
      partnerOnly: housingPartnerOnly ? 'true' : undefined,
      privateBathroom: housingPrivateBathroom ? 'true' : undefined,
      parking: housingParking ? 'true' : undefined,
      sort: housingSort,
      limit: PLACE_PAGE_SIZE
    };
  }

  // Full bounded mirror in the same filters, independent of native pagination.
  const mirrorParams=isHousingMode&&!localSeoSlug&&placeScope==='viewport'&&housingSource!=='native'&&housingListingType!=='SALE'
    ? housingRequestParams()
    : isCommonMode&&!localSeoSlug&&placeScope==='viewport'&&!discoveryNeedle&&viewport&&
      viewport.east>viewport.west&&viewport.north>viewport.south&&viewport.east-viewport.west<=0.6&&viewport.north-viewport.south<=0.6
      ? {west:viewport.west,east:viewport.east,south:viewport.south,north:viewport.north,listingType:'RENT'}:null;
  const mirrorKey=mirrorParams?JSON.stringify(mirrorParams):'';
  // Wake at the next actual expiry instead of rebuilding every marker and
  // inspector each second. Expired rows must disappear even offline.
  useEffect(()=>{
    const deadlines=[...places,...(mirrorView?.items||[])]
      .filter(isTroListing).map(p=>Date.parse(p.snapshotExpiresAt))
      .filter(t=>Number.isFinite(t)&&t>mirrorClock);
    const next=deadlines.length?Math.min(...deadlines):null;
    if(next===null)return;
    const timer=window.setTimeout(()=>setMirrorClock(Date.now()),Math.max(0,next-Date.now())+1);
    return()=>window.clearTimeout(timer);
  },[places,mirrorView,mirrorClock]);
  useEffect(()=>{
    const tick=()=>setMirrorClock(Date.now());
    document.addEventListener('visibilitychange',tick);
    return()=>document.removeEventListener('visibilitychange',tick);
  },[]);
  useEffect(()=>{
    if(!mirrorKey)return;
    const controller=new AbortController();let inFlight=false;
    async function refresh(){
      if(inFlight||controller.signal.aborted)return;
      inFlight=true;
      try{
        const data=await getTroMapHousing(JSON.parse(mirrorKey),{signal:controller.signal});
        if(!controller.signal.aborted&&Array.isArray(data?.items))setMirrorView({key:mirrorKey,items:data.items.filter(isTroListing)});
      }catch{/* Do not extend snapshot expiry on error. */}
      finally{inFlight=false;if(!controller.signal.aborted)setMirrorClock(Date.now());}
    }
    const start=window.setTimeout(refresh,300),timer=window.setInterval(refresh,60000);
    const visible=()=>{if(document.visibilityState==='visible')void refresh();};
    document.addEventListener('visibilitychange',visible);
    return()=>{controller.abort();window.clearTimeout(start);window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
  },[mirrorKey]);

  function foodCategorySlugs() {
    if (category === 'cafe' || category === 'an-uong') return [category];
    return ['an-uong', 'cafe'];
  }

  useEffect(() => {
    getCategories()
      .then((data) => setCategories(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!sharedTripParam) return undefined;

    const ids = Array.from(new Set(
      sharedTripParam.split('.').map((value) => value.trim()).filter(Boolean)
    )).slice(0, 12);
    if (ids.length < 2) return undefined;

    let active = true;
    Promise.all(ids.map((id) => getPlace(id).catch(() => null)))
      .then((results) => {
        if (!active) return;
        const loaded = mergeUniquePlaces(results.filter((place) => place?.id));
        setTripStops(loaded);
        setTripRouteData(null);
        resetDirections();
        setTripError('');
        setTripPlannerOpen(true);

        if (loaded.length !== ids.length) {
          showToast('Một số địa điểm trong lịch trình chia sẻ không còn khả dụng.', 'error');
        } else {
          showToast('Đã mở lịch trình được chia sẻ.', 'success');
        }

        if (loaded.length >= 2) {
          setTripLoading(true);
          getTripDirections({
            stops: loaded.map((stop) => ({
              id: String(stop.id),
              name: stop.name,
              lat: Number(stop.lat),
              lng: Number(stop.lng)
            })),
            optimize: false,
            profile: 'driving'
          })
            .then((route) => {
              if (active) setTripRouteData(route);
            })
            .catch((error) => {
              if (active) setTripError(error.message || 'Không tính được lịch trình chia sẻ.');
            })
            .finally(() => {
              if (active) setTripLoading(false);
            });
        }
      })
      .catch(() => {
        if (active) showToast('Không tải được lịch trình chia sẻ.', 'error');
      });

    return () => { active = false; };
  }, [sharedTripParam]);

  useEffect(() => {
    setListPagination({
      kind: 'none',
      offset: 0,
      total: null,
      hasMore: false,
      params: null
    });
  }, [
    regionId,
    category,
    minRating,
    query,
    verticalMode,
    housingFilterSignature
  ]);

  useEffect(() => {
    setVisiblePlaceCount(PLACE_PAGE_SIZE);
    setListScrollTop(0);
    if (placeListRef.current) placeListRef.current.scrollTop = 0;
  }, [
    regionId,
    category,
    minRating,
    query,
    openNow,
    sortMode,
    placeScope,
    verticalMode,
    housingFilterSignature
  ]);

  useEffect(() => {
    const node = placeListRef.current;
    if (!node || !leftOpen || sidebarTab !== 'places') return undefined;

    const updateHeight = () => setListViewportHeight(node.clientHeight || 600);
    updateHeight();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateHeight);
      return () => window.removeEventListener('resize', updateHeight);
    }

    const observer = new ResizeObserver(updateHeight);
    observer.observe(node);
    return () => observer.disconnect();
  }, [leftOpen, sidebarTab]);

  useEffect(() => {
    setSidebarTab('places');
  }, [regionId, category, minRating, query, openNow, sortMode, verticalMode, housingFilterSignature]);

  useEffect(() => {
    // Vertical navigation should immediately reveal the discovery list instead
    // of leaving Housing/Food hidden behind a previously closed side panel.
    const keepOpen = keepFilterOnModeSwitch.current;
    keepFilterOnModeSwitch.current = false;
    if (!verticalMode || keepOpen) return;

    setFilterMenuOpen(false);
    setLeftOpen(true);
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 760px)').matches
    ) {
      setMobileSheetLevel('half');
    }
  }, [verticalMode]);

  useEffect(() => {
    if (!requestedPlaceId) return undefined;

    let active = true;

    (isTroId(requestedPlaceId)?getHousingListing(requestedPlaceId).then(data=>data?.item):getPlace(requestedPlaceId))
      .then((place) => {
        if (!active || !place?.id) return;

        setPlaces((current) => {
          const existing = current.find((item) => String(item.id) === String(place.id));
          const mergedPlace = existing
            ? { ...existing, ...place, housing: existing.housing || place.housing || null }
            : place;
          return mergeProgressivePlaces(current, [mergedPlace]);
        });
        setSelectedId(place.id);
        setPlaceScope('viewport');
        setNearbyRadius(0);

        if (
          typeof window !== 'undefined' &&
          window.matchMedia('(max-width: 760px)').matches
        ) {
          setLeftOpen(false);
        }
      })
      .catch((error) => {
        if (!active) return;
        console.warn('[Hola Maps] requested place could not be loaded:', error);
      });

    return () => {
      active = false;
    };
  }, [requestedPlaceId]);

  useEffect(() => {
    if (!localSeoSlug) {
      setLocalSeoView(null);
      return undefined;
    }

    let active = true;
    setLocalSeoView({ loading: true, page: null, places: [], error: '' });

    getLocalSeoPage(localSeoSlug)
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result?.places) ? result.places : [];
        setLocalSeoView(result);
        setPlaces(items);
        setPlaceScope('all');
        setNearbyRadius(0);
        setSelectedId(null);
        setVisiblePlaceCount(Math.max(PLACE_PAGE_SIZE, items.length));
        setListPagination({
          kind: 'local-seo',
          offset: items.length,
          total: items.length,
          hasMore: false,
          params: null
        });
        setLeftOpen(true);
      })
      .catch((error) => {
        if (!active) return;
        setLocalSeoView({
          loading: false,
          page: null,
          places: [],
          error: error.message || 'Không thể tải dữ liệu bản đồ địa phương.'
        });
        setPlaces([]);
      });

    return () => { active = false; };
  }, [localSeoSlug]);

  useEffect(() => {
    if (localSeoSlug) return;
    // Region/filter changes start a new progressive discovery session. Within
    // that session, panning keeps already loaded places instead of replacing
    // them on every bounds request.
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    boundsPaginationRef.current.clear();
    setPlaces([]);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    setSelectedId(null);
    setListPagination({
      kind: 'none',
      offset: 0,
      total: null,
      hasMore: false,
      params: null
    });
  }, [regionId, category, minRating, verticalMode, housingFilterSignature]);

  useEffect(() => {
    const nextQuery = searchParams.get('q') || '';
    if (nextQuery !== query) setQuery(nextQuery);

    const nextCategory = searchParams.get('category') || 'all';
    if (nextCategory !== category) setCategory(nextCategory);

    const nextRating = searchParams.get('rating') || '';
    if (nextRating !== minRating) setMinRating(nextRating);

    const nextOpen = searchParams.get('open') === '1';
    if (nextOpen !== openNow) setOpenNow(nextOpen);

    const nextSort = searchParams.get('sort') || 'relevant';
    if (nextSort !== sortMode) setSortMode(nextSort);
  }, [searchParams]);

  useEffect(() => {
    if (localSeoSlug || !viewportReady) return undefined;

    const needle = discoveryNeedle;
    if (!needle && placeScope !== 'viewport') return undefined;

    let active = true;
    const controller = new AbortController();
    const filterKey = ':category=' + category + ':rating=' + minRating;

    // Housing is a first-class map vertical. Load its structured dataset once
    // per filter/search state, then let the map viewport only control ordering.
    if (isHousingMode) {
      const requestKey =
        'housing:' + stripHousingIntent(needle).toLowerCase() +
        ':rating=' + minRating +
        ':filters=' + housingFilterSignature +
        ':sort=' + discoverySort;

      if (lastPlacesRequestKeyRef.current === requestKey) {
        return () => controller.abort();
      }

      const housingParams = {
        ...housingRequestParams(),
        limit: PLACE_PAGE_SIZE,
        offset: 0
      };

      const timer = window.setTimeout(() => {
        getHousingListings(housingParams, { signal: controller.signal })
          .then((data) => {
            if (!active) return;
            lastPlacesRequestKeyRef.current = requestKey;
            const items = Array.isArray(data?.items) ? data.items : [];
            // A deep link or a selected HM9 marker can resolve before this
            // paginated request. Replacing the list must not dismiss it.
            // Explicit filter/selection actions still clear the inspector;
            // the authoritative full mirror/TTL decides if the item remains visible.
            setPlaces(items);
            setSelectedId(current=>isTroId(current)?current:null);
            setListPagination({
              kind: 'housing',
              offset: items.length,
              total: Number(data?.meta?.total) || null,
              hasMore: Boolean(data?.meta?.hasMore),
              params: housingParams
            });

            if (
              needle &&
              typeof window !== 'undefined' &&
              window.matchMedia('(max-width: 760px)').matches
            ) {
              setLeftOpen(true);
            }
          })
          .catch((error) => {
            if (!active || error?.name === 'AbortError') return;
            console.warn('[Hola Maps] housing map request failed:', error);
          });
      }, 220);

      return () => {
        active = false;
        window.clearTimeout(timer);
        controller.abort();
      };
    }

    // Search is intentionally replacement-based because each query is a new
    // result set. Normal map exploration is progressive and cached.
    if (needle) {
      const requestKey = 'q:' + needle.toLowerCase() + filterKey;
      if (lastPlacesRequestKeyRef.current === requestKey) {
        return () => controller.abort();
      }

      const searchCategories = isFoodMode ? foodCategorySlugs() : null;
      const searchParams = {
        q: needle,
        category,
        minRating: minRating || undefined
      };

      const timer = window.setTimeout(() => {
        const searchRequest = isFoodMode
          ? Promise.all(
              searchCategories.map((slug) =>
                getPlaces(
                  {
                    q: needle,
                    category: slug,
                    minRating: minRating || undefined,
                    limit: PLACE_PAGE_SIZE,
                    offset: 0
                  },
                  { signal: controller.signal }
                )
              )
            ).then((responses) => ({
              items: mergeUniquePlaces(
                responses.map((data) => Array.isArray(data?.items) ? data.items : [])
              ),
              meta: {
                total: responses.reduce((sum, data) => sum + (Number(data?.meta?.total) || 0), 0),
                hasMore: responses.some((data) => Boolean(data?.meta?.hasMore))
              }
            }))
          : getPlaces(
              {
                q: needle,
                category,
                minRating: minRating || undefined,
                limit: PLACE_PAGE_SIZE,
                offset: 0
              },
              { signal: controller.signal }
            );

        searchRequest
          .then((data) => {
            if (!active) return;

            const items = Array.isArray(data?.items) ? data.items : [];
            lastPlacesRequestKeyRef.current = requestKey;
            setPlaces(items);
            setListPagination({
              kind: isFoodMode ? 'search-food' : 'search',
              offset: PLACE_PAGE_SIZE,
              total: Number(data?.meta?.total) || null,
              hasMore: Boolean(data?.meta?.hasMore),
              params: isFoodMode
                ? {
                    q: needle,
                    categories: searchCategories,
                    minRating: minRating || undefined,
                    radius: Number(data?.meta?.radius) || undefined
                  }
                : {
                    ...searchParams,
                    radius: Number(data?.meta?.radius) || undefined
                  }
            });

            // Search is a discovery list first. Never auto-select a strong
            // match: users choose the place explicitly, then the detail card
            // and map focus open from that list item.
            setSelectedId(null);

            if (
              typeof window !== 'undefined' &&
              window.matchMedia('(max-width: 760px)').matches
            ) {
              setLeftOpen(true);
            }
          })
          .catch((error) => {
            if (!active || error?.name === 'AbortError') return;
            if (error?.status === 429) {
              console.warn('[Hola Maps] search rate-limited; keeping previous results');
              return;
            }
            console.warn('[Hola Maps] places search failed:', error);
          });
      }, 320);

      return () => {
        active = false;
        window.clearTimeout(timer);
        controller.abort();
      };
    }

    const normalizedViewport = normalizeViewport(discoveryBounds);

    // Already fetched a padded area around this viewport: keep the current
    // cache and do not call the API again when the user pans back into it.
    if (loadedPlaceBoundsRef.current.some((bounds) =>
      viewportContains(bounds, normalizedViewport)
    )) {
      const cachedPagination = Array.from(boundsPaginationRef.current.values()).find((entry) =>
        entry?.params?.bounds && viewportContains(entry.params.bounds, normalizedViewport)
      );
      if (cachedPagination) setListPagination(cachedPagination);
      return () => controller.abort();
    }

    const requestViewport = expandViewport(normalizedViewport);
    const requestKey = 'bounds:' + viewportKey(requestViewport) + filterKey;

    if (lastPlacesRequestKeyRef.current === requestKey) {
      return () => controller.abort();
    }

    const boundsParams = {
      west: requestViewport.west,
      south: requestViewport.south,
      east: requestViewport.east,
      north: requestViewport.north,
      category,
      minRating: minRating || undefined,
      limit: PLACE_PAGE_SIZE,
      offset: 0
    };
    const boundsCategories = isFoodMode ? foodCategorySlugs() : null;

    const timer = window.setTimeout(() => {
      const boundsRequest = isFoodMode
        ? Promise.all(
            boundsCategories.map((slug) =>
              getPlacesInBounds(
                { ...boundsParams, category: slug },
                { signal: controller.signal }
              )
            )
          ).then((responses) => ({
            items: mergeUniquePlaces(
              responses.map((data) => Array.isArray(data?.items) ? data.items : [])
            ),
            total: responses.reduce((sum, data) => sum + (Number(data?.total) || 0), 0),
            hasMore: responses.some((data) => Boolean(data?.hasMore))
          }))
        : getPlacesInBounds(boundsParams, { signal: controller.signal });

      // All means all categories, not only the generic POI page. The latter
      // is ranked by rating and can crowd out housing. Use the existing
      // public, lifecycle-filtered housing endpoint for real price metadata,
      // in the SAME bounded area. Preserve the ordinary pagination cursor.
      const { west, south, east, north } = boundsParams;
      const canSupplementHousing = isCommonMode &&
        east > west && north > south && east - west <= 0.6 && north - south <= 0.6 &&
        west >= -180 && east <= 180 && south >= -90 && north <= 90;
      const mixedRequest = canSupplementHousing
        ? Promise.all([
            boundsRequest,
            getHousingListings({ west, south, east, north, limit: 100, offset: 0 },
              { signal: controller.signal }).catch(error => {
                if (active && error?.name !== 'AbortError') {
                  console.warn('[Hola Maps] common housing supplement unavailable:', error?.message);
                }
                return null;
              })
          ]).then(([data, housingData]) => {
            const properties = Array.isArray(housingData?.items)
              ? housingData.items.filter(place => place?.categorySlug === 'bat-dong-san')
              : [];
            return { ...data, items: mergeUniquePlaces([properties, Array.isArray(data?.items) ? data.items : []]) };
          })
        : boundsRequest;

      mixedRequest
        .then((data) => {
          if (!active) return;

          const items = Array.isArray(data?.items) ? data.items : [];
          lastPlacesRequestKeyRef.current = requestKey;
          loadedPlaceBoundsRef.current = [
            requestViewport,
            ...loadedPlaceBoundsRef.current
          ].slice(0, MAX_LOADED_VIEWPORTS);

          setPlaces((current) => mergeProgressivePlaces(current, items));
          const pagination = {
            kind: isFoodMode ? 'bounds-food' : 'bounds',
            offset: PLACE_PAGE_SIZE,
            total: Number(data?.total) || null,
            hasMore: Boolean(data?.hasMore),
            params: isFoodMode
              ? { bounds: boundsParams, categories: boundsCategories, key: requestKey }
              : { bounds: boundsParams, key: requestKey }
          };
          setListPagination(pagination);
          boundsPaginationRef.current.set(requestKey, pagination);
        })
        .catch((error) => {
          if (!active || error?.name === 'AbortError') return;

          // Never wipe the accumulated map on transient backend/network errors.
          if (error?.status === 429) {
            console.warn('[Hola Maps] places read rate-limited; keeping progressive cache');
            return;
          }

          console.warn('[Hola Maps] places request failed:', error);
        });
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    localSeoSlug,
    regionId,
    viewportReady,
    discoveryBounds,
    discoveryNeedle,
    discoverySort,
    placeScope,
    category,
    minRating,
    verticalMode,
    isCommonMode,
    housingFilterSignature
  ]);

  useEffect(() => {
    // Manual road-status confirmation invalidates all cached map overlays.
    if (layerCacheRefreshKeyRef.current !== statusRefreshKey) {
      layerViewportCacheRef.current = [];
      layerCacheRefreshKeyRef.current = statusRefreshKey;
    }

    if (!viewport || !activeLayers.length) {
      setMapData({ type: 'FeatureCollection', features: [] });
      setDataLoading(false);
      return undefined;
    }

    const normalizedViewport = normalizeViewport(viewport);
    const visibleLayerTypes = activeLayers.filter((type) =>
      Number(normalizedViewport.zoom || 12) >= (LAYER_MIN_ZOOM[type] || 12)
    );

    if (!visibleLayerTypes.length) {
      setMapData({ type: 'FeatureCollection', features: [] });
      setDataLoading(false);
      return undefined;
    }

    const sortedTypes = [...visibleLayerTypes].sort();
    const layersKey = sortedTypes.join(',');
    const now = Date.now();
    const cachedView = layerViewportCacheRef.current.find((entry) =>
      entry.layersKey === layersKey &&
      now - entry.loadedAt < MAP_LAYER_CACHE_TTL_MS &&
      viewportContains(entry.bounds, normalizedViewport)
    );

    if (cachedView) {
      // Avoid a network round trip AND the GeoJSON source rebuild for small
      // mobile pans. The map clips extra features outside the camera itself.
      setMapData((current) => current === cachedView.data ? current : cachedView.data);
      setDataLoading(false);
      return undefined;
    }

    const requestBounds = expandViewport(normalizedViewport, MAP_LAYER_PREFETCH_RATIO);
    const requestKey = layersKey + ':' + viewportKey(requestBounds);
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setDataLoading(true);

      getMapLayers(
        { types: sortedTypes, bounds: requestBounds },
        { signal: controller.signal }
      )
        .then((data) => {
          if (!active || data?.type !== 'FeatureCollection') return;
          const loadedAt = Date.now();
          layerViewportCacheRef.current = [
            { requestKey, layersKey, bounds: requestBounds, data, loadedAt },
            ...layerViewportCacheRef.current.filter((entry) =>
              entry.requestKey !== requestKey &&
              loadedAt - entry.loadedAt < MAP_LAYER_CACHE_TTL_MS
            )
          ].slice(0, MAX_CACHED_LAYER_VIEWPORTS);
          setMapData(data);
        })
        .catch((error) => {
          if (!active || error?.name === 'AbortError') return;

          if (error?.status === 429) {
            console.warn('[Hola Maps] layer read rate-limited; keeping cached view');
            return;
          }

          console.warn('[Hola Maps] layer request failed:', error);
        })
        .finally(() => {
          if (active) setDataLoading(false);
        });
    }, 320);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [viewport, activeLayers, statusRefreshKey]);

  const placesWithSync=useMemo(()=>{
    const now=Date.now();
    const base=places.filter(p=>!isTroListing(p)||((isHousingMode||isCommonMode)&&housingSource!=='native'&&housingListingType!=='SALE'&&troFresh(p,now)));
    if(mirrorKey&&mirrorView?.key===mirrorKey){
      return mergeUniquePlaces([base.filter(p=>!isTroListing(p)),mirrorView.items.filter(p=>troFresh(p,now))]);
    }
    return base;
  },[places,mirrorKey,mirrorView,mirrorClock,isHousingMode,isCommonMode,housingSource,housingListingType]);
  const filteredPlaces = useMemo(() => {
    const needle = isHousingMode
      ? stripHousingIntent(query).toLowerCase()
      : query.trim().toLowerCase();

    return placesWithSync
      .filter((place) => {
        if (needle && !isHousingMode) {
          const haystack = [
            place.name,
            place.category,
            place.address,
            place.description
          ].filter(Boolean).join(' ').toLowerCase();
          if (!haystack.includes(needle)) return false;
        }

        if (minRating && Number(place.rating || 0) < Number(minRating)) {
          return false;
        }

        if (openNow && isPlaceOpenNow(place.openingHours) !== true) {
          return false;
        }

        return true;
      })
      .map((place) => {
        if (
          !userLocation ||
          !Number.isFinite(Number(userLocation.lat)) ||
          !Number.isFinite(Number(userLocation.lng))
        ) {
          return place;
        }

        return {
          ...place,
          distanceFromUser: distanceMeters(
            userLocation.lat,
            userLocation.lng,
            place.lat,
            place.lng
          )
        };
      });
  }, [placesWithSync, query, openNow, userLocation, minRating, isHousingMode]);

  const viewportPlaceCount = useMemo(() => {
    if (!viewport || query.trim() || placeScope !== 'viewport') {
      return filteredPlaces.length;
    }
    return filteredPlaces.filter((place) => placeInsideViewport(place, viewport)).length;
  }, [filteredPlaces, viewport, query, placeScope]);

  const sidebarPlaces = useMemo(() => {
    const items = [...filteredPlaces];

    if (sortMode === 'nearest') {
      return items.sort((a, b) =>
        Number(a.distanceFromUser ?? a.distance ?? Number.POSITIVE_INFINITY) -
        Number(b.distanceFromUser ?? b.distance ?? Number.POSITIVE_INFINITY)
      );
    }

    if (sortMode === 'rating') {
      return items.sort((a, b) =>
        Number(b.rating || 0) - Number(a.rating || 0) ||
        Number(b.reviews || 0) - Number(a.reviews || 0)
      );
    }

    if (sortMode === 'recent') {
      return items.sort((a, b) =>
        new Date(b.housing?.lastVerifiedAt || b.updatedAt || b.createdAt || 0).getTime() -
        new Date(a.housing?.lastVerifiedAt || a.updatedAt || a.createdAt || 0).getTime()
      );
    }

    if (sortMode === 'rent-asc') {
      return items.sort((a, b) =>
        Number(a.housing?.monthlyRent ?? Number.POSITIVE_INFINITY) -
        Number(b.housing?.monthlyRent ?? Number.POSITIVE_INFINITY)
      );
    }

    if (sortMode === 'rent-desc') {
      return items.sort((a, b) =>
        Number(b.housing?.monthlyRent ?? Number.NEGATIVE_INFINITY) -
        Number(a.housing?.monthlyRent ?? Number.NEGATIVE_INFINITY)
      );
    }

    if (sortMode === 'price-asc') {
      return items.sort((a, b) =>
        Number(a.housing?.totalPriceVnd ?? Number.POSITIVE_INFINITY) -
        Number(b.housing?.totalPriceVnd ?? Number.POSITIVE_INFINITY)
      );
    }

    if (sortMode === 'price-desc') {
      return items.sort((a, b) =>
        Number(b.housing?.totalPriceVnd ?? Number.NEGATIVE_INFINITY) -
        Number(a.housing?.totalPriceVnd ?? Number.NEGATIVE_INFINITY)
      );
    }

    if (sortMode === 'fpt-distance') {
      return items.sort((a, b) =>
        Number(a.distanceToFptM ?? Number.POSITIVE_INFINITY) -
        Number(b.distanceToFptM ?? Number.POSITIVE_INFINITY)
      );
    }

    if (!viewport || query.trim() || placeScope !== 'viewport') {
      return items;
    }

    const centerLng = (Number(viewport.west) + Number(viewport.east)) / 2;
    const centerLat = (Number(viewport.south) + Number(viewport.north)) / 2;

    return items.sort((a, b) => {
      const aVisible = placeInsideViewport(a, viewport);
      const bVisible = placeInsideViewport(b, viewport);
      if (aVisible !== bVisible) return aVisible ? -1 : 1;

      const aLng = Number(a.lng);
      const aLat = Number(a.lat);
      const bLng = Number(b.lng);
      const bLat = Number(b.lat);
      const aDistance = ((aLng - centerLng) ** 2) + ((aLat - centerLat) ** 2);
      const bDistance = ((bLng - centerLng) ** 2) + ((bLat - centerLat) ** 2);
      return aDistance - bDistance;
    });
  }, [filteredPlaces, viewport, query, placeScope, sortMode]);

  const visibleSidebarPlaces = useMemo(
    () => sidebarPlaces.slice(0, Math.min(visiblePlaceCount, sidebarPlaces.length)),
    [sidebarPlaces, visiblePlaceCount]
  );

  const mixedHousingRows = isCommonMode && filteredPlaces.some(place => place.housing);
  const virtualRowHeight = mobileV10
    ? (isHousingMode ? 174 : mixedHousingRows ? 156 : 132)
    : (isHousingMode || mixedHousingRows ? 144 : 116);
  const virtualStartIndex = Math.max(
    0,
    Math.floor(listScrollTop / virtualRowHeight) - VIRTUAL_LIST_OVERSCAN
  );
  const virtualEndIndex = Math.min(
    visibleSidebarPlaces.length,
    Math.ceil((listScrollTop + listViewportHeight) / virtualRowHeight) + VIRTUAL_LIST_OVERSCAN
  );
  const virtualSidebarRows = visibleSidebarPlaces
    .slice(virtualStartIndex, virtualEndIndex)
    .map((place, index) => ({
      place,
      index: virtualStartIndex + index
    }));

  const selectedPlace = useMemo(
    () => placesWithSync.find((place) => String(place.id) === String(selectedId)) || null,
    [placesWithSync, selectedId]
  );

  // A generic result (search/nearby/deep link) may not have housing details.
  // Fetch only the selected public listing, never its private contact.
  const selectedHousingId = publicDiscovery && !isHousingMode &&
    selectedPlace?.categorySlug === 'bat-dong-san' && !selectedPlace.housing
    ? selectedPlace.id : null;
  useEffect(() => {
    if (!selectedHousingId) return undefined;
    const controller = new AbortController();
    let active = true;
    getHousingListing(selectedHousingId, { signal: controller.signal })
      .then(data => {
        const place = data?.item;
        if (!active || String(place?.id) !== String(selectedHousingId) || !place.housing) return;
        setPlaces(current => current.map(item => String(item.id) === String(selectedHousingId)
          ? { ...item, ...place, phone: null } : item));
      })
      .catch(() => {}); // The generic public card remains usable if unavailable.
    return () => { active = false; controller.abort(); };
  }, [selectedHousingId]);

  // Keep just one foreground surface on mobile.
  useEffect(() => {
    if (leftOpen && isMobileMapViewport()) window.dispatchEvent(new Event('hola-map-pin-clear'));
  }, [leftOpen]);
  useEffect(() => {
    if (selectedPlace) window.dispatchEvent(new Event('hola-map-pin-clear'));
  }, [selectedPlace?.id]);
  useEffect(() => {
    function foregroundPin(event) {
      const detail = event.detail;
      const mobile=isMobileMapViewport();
      if ((!mobile&&detail?.featureKind!=='basemap-poi') || !Number.isFinite(detail?.lat) ||
          !Number.isFinite(detail?.lng) || routeDestination || tripPlannerOpen) return;
      if(mobile)setLeftOpen(false);
      if(detail.featureKind==='basemap-poi')setSelectedStatusFeature(null);
      if (selectedId != null) {
        setSelectedId(null);
        syncDiscoveryParams({ place: null });
      }
    }
    window.addEventListener('hola-map-pin', foregroundPin);
    return () => window.removeEventListener('hola-map-pin', foregroundPin);
  }, [selectedId, routeDestination, tripPlannerOpen, searchParams]);

  // The list can now hold thousands of paged records. Keep MapLibre's GeoJSON
  // source lean by sending only places in the current viewport plus selection.
  const mapPlaces = useMemo(() => {
    if (localSeoSlug) return filteredPlaces;

    const visible = viewport
      ? filteredPlaces.filter((place) => placeInsideViewport(place, viewport))
      : filteredPlaces.slice(0, 250);

    if (
      selectedPlace &&
      !visible.some((place) => String(place.id) === String(selectedPlace.id))
    ) {
      visible.push(selectedPlace);
    }

    return groupTroMapPlaces(visible,selectedId);
  }, [filteredPlaces, viewport, selectedPlace, localSeoSlug,selectedId]);

  const selectedImages = useMemo(() => {
    const preferred = selectedPlace?.cardImages?.length
      ? selectedPlace.cardImages
      : selectedPlace?.images || [];

    return Array.from(new Set(
      preferred.filter(
        (image) => typeof image === 'string' && image.trim()
      )
    ));
  }, [selectedPlace]);

  useEffect(() => {
    setGalleryIndex(0);
    setInspectorExpanded(false);
  }, [selectedId]);

  useEffect(() => {
    if (!user || !selectedId || isTroId(selectedId)) {
      setFavorite(false);
      return undefined;
    }

    let active = true;
    getPlaceMe(selectedId)
      .then((data) => {
        if (active) setFavorite(Boolean(data?.favorite));
      })
      .catch(() => {
        if (active) setFavorite(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, user?.id]);

  useEffect(() => {
    if (selectedId === null || selectedId === undefined || !leftOpen || sidebarTab !== 'places') return undefined;

    const selectedIndex = sidebarPlaces.findIndex(
      (place) => String(place.id) === String(selectedId)
    );
    if (selectedIndex < 0) return undefined;

    if (selectedIndex >= visiblePlaceCount) {
      setVisiblePlaceCount(selectedIndex + 1);
    }

    const node = placeListRef.current;
    if (!node) return undefined;

    const top = selectedIndex * virtualRowHeight;
    const bottom = top + virtualRowHeight;
    const currentTop = node.scrollTop;
    const currentBottom = currentTop + node.clientHeight;

    if (top < currentTop) {
      node.scrollTo({ top, behavior: 'smooth' });
    } else if (bottom > currentBottom) {
      node.scrollTo({
        top: Math.max(0, bottom - node.clientHeight),
        behavior: 'smooth'
      });
    }

    return undefined;
  }, [selectedId, leftOpen, sidebarTab, sidebarPlaces, visiblePlaceCount, virtualRowHeight]);

  useEffect(() => {
    if (!selectedImages.length) {
      setGalleryIndex(0);
      return;
    }
    setGalleryIndex((current) => Math.min(current, selectedImages.length - 1));
  }, [selectedImages.length]);

  function showPreviousImage() {
    if (selectedImages.length < 2) return;
    setGalleryIndex((current) =>
      current <= 0 ? selectedImages.length - 1 : current - 1
    );
  }

  function showNextImage() {
    if (selectedImages.length < 2) return;
    setGalleryIndex((current) =>
      current >= selectedImages.length - 1 ? 0 : current + 1
    );
  }

  function startGallerySwipe(event) {
    galleryTouchStartRef.current = event.touches?.[0]?.clientX ?? null;
  }

  function endGallerySwipe(event) {
    const startX = galleryTouchStartRef.current;
    const endX = event.changedTouches?.[0]?.clientX;
    galleryTouchStartRef.current = null;

    if (!Number.isFinite(startX) || !Number.isFinite(endX)) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 42) return;

    if (delta < 0) showNextImage();
    else showPreviousImage();
  }

  async function toggleSelectedFavorite() {
    if (!selectedPlace || isTroListing(selectedPlace)) return;
    if (!user) {
      showToast('Đăng nhập để lưu địa điểm.', 'info');
      return;
    }
    if (favoriteBusy) return;

    setFavoriteBusy(true);
    try {
      const data = favorite
        ? await removeFavorite(selectedPlace.id)
        : await addFavorite(selectedPlace.id);
      const nextFavorite = Boolean(data?.favorite);
      setFavorite(nextFavorite);
      if (nextFavorite && !favorite && publicPlaceKey(selectedPlace.id)) {
        void trackXHubEvent('favorite_added', {
          entityType: 'place', entityKey: String(selectedPlace.id)
        });
      }
      showToast(nextFavorite ? 'Đã lưu địa điểm.' : 'Đã bỏ lưu địa điểm.', 'success');
    } catch (error) {
      showToast(error.message || 'Không cập nhật được địa điểm đã lưu.', 'error');
    } finally {
      setFavoriteBusy(false);
    }
  }

  function resetPlaceListWindow() {
    setVisiblePlaceCount(PLACE_PAGE_SIZE);
    setListScrollTop(0);
    if (placeListRef.current) placeListRef.current.scrollTop = 0;
  }

  async function loadMorePlaces() {
    const cursor = listPagination;
    if (!cursor?.hasMore || cursor.kind === 'none' || loadingMorePlacesRef.current) return;

    loadingMorePlacesRef.current = true;
    setLoadingMorePlaces(true);

    try {
      let items = [];
      let hasMore = false;
      let total = cursor.total;
      const offset = Number(cursor.offset) || 0;
      let nextOffset = offset + PLACE_PAGE_SIZE;
      const params = cursor.params || {};

      if (cursor.kind === 'search' || cursor.kind === 'all') {
        const data = await getPlaces({
          ...params,
          limit: PLACE_PAGE_SIZE,
          offset
        });
        items = Array.isArray(data?.items) ? data.items : [];
        hasMore = Boolean(data?.meta?.hasMore);
        total = Number(data?.meta?.total) || total;
      } else if (cursor.kind === 'search-food' || cursor.kind === 'all-food') {
        const responses = await Promise.all(
          params.categories.map((slug) => getPlaces({
            q: params.q || undefined,
            category: slug,
            minRating: params.minRating || undefined,
            limit: PLACE_PAGE_SIZE,
            offset
          }))
        );
        items = mergeUniquePlaces(
          responses.map((data) => Array.isArray(data?.items) ? data.items : [])
        );
        hasMore = responses.some((data) => Boolean(data?.meta?.hasMore));
        total = responses.reduce((sum, data) => sum + (Number(data?.meta?.total) || 0), 0);
      } else if (cursor.kind === 'bounds') {
        const data = await getPlacesInBounds({
          ...params.bounds,
          limit: PLACE_PAGE_SIZE,
          offset
        });
        items = Array.isArray(data?.items) ? data.items : [];
        hasMore = Boolean(data?.hasMore);
        total = Number(data?.total) || total;
      } else if (cursor.kind === 'bounds-food') {
        const responses = await Promise.all(
          params.categories.map((slug) => getPlacesInBounds({
            ...params.bounds,
            category: slug,
            limit: PLACE_PAGE_SIZE,
            offset
          }))
        );
        items = mergeUniquePlaces(
          responses.map((data) => Array.isArray(data?.items) ? data.items : [])
        );
        hasMore = responses.some((data) => Boolean(data?.hasMore));
        total = responses.reduce((sum, data) => sum + (Number(data?.total) || 0), 0);
      } else if (cursor.kind === 'housing') {
        const data = await getHousingListings({
          ...params,
          limit: PLACE_PAGE_SIZE,
          offset
        });
        items = Array.isArray(data?.items) ? data.items : [];
        hasMore = Boolean(data?.meta?.hasMore);
        total = Number(data?.meta?.total) || total;
      } else if (cursor.kind === 'housing-nearby') {
        let scanOffset = offset;
        let scannedPages = 0;
        let data = null;

        do {
          data = await getHousingListings({
            ...params.housingParams,
            limit: PLACE_PAGE_SIZE,
            offset: scanOffset
          });
          const pageItems = Array.isArray(data?.items) ? data.items : [];
          items = pageItems
            .map((place) => {
              const distance = distanceMeters(
                params.anchor.lat,
                params.anchor.lng,
                place.lat,
                place.lng
              );
              return { ...place, distanceFromUser: distance, distance };
            })
            .filter((place) => place.distanceFromUser <= params.radius);
          scanOffset += PLACE_PAGE_SIZE;
          scannedPages += 1;
          hasMore = Boolean(data?.meta?.hasMore);
        } while (!items.length && hasMore && scannedPages < 3);

        nextOffset = scanOffset;
        total = null;
      } else if (cursor.kind === 'nearby') {
        const data = await getNearbyPlaces(
          params.lat,
          params.lng,
          params.radius,
          {
            category: params.category,
            minRating: params.minRating,
            limit: PLACE_PAGE_SIZE,
            offset
          }
        );
        items = Array.isArray(data?.items) ? data.items : [];
        hasMore = Boolean(data?.hasMore);
        total = Number(data?.total) || total;
      } else if (cursor.kind === 'nearby-food') {
        const responses = await Promise.all(
          params.categories.map((slug) => getNearbyPlaces(
            params.lat,
            params.lng,
            params.radius,
            {
              category: slug,
              minRating: params.minRating,
              limit: PLACE_PAGE_SIZE,
              offset
            }
          ))
        );
        items = mergeUniquePlaces(
          responses.map((data) => Array.isArray(data?.items) ? data.items : [])
        );
        hasMore = responses.some((data) => Boolean(data?.hasMore));
        total = responses.reduce((sum, data) => sum + (Number(data?.total) || 0), 0);
      }

      setPlaces((current) => appendPagedPlaces(current, items));
      setVisiblePlaceCount((current) => current + Math.max(items.length, PLACE_PAGE_SIZE));
      const nextPagination = {
        ...cursor,
        offset: nextOffset,
        total: Number(total) || cursor.total,
        hasMore: Boolean(hasMore)
      };
      setListPagination(nextPagination);
      if (
        (cursor.kind === 'bounds' || cursor.kind === 'bounds-food') &&
        params.key
      ) {
        boundsPaginationRef.current.set(params.key, nextPagination);
      }
    } catch (error) {
      showToast(error.message || 'Không tải thêm được địa điểm.', 'error');
    } finally {
      loadingMorePlacesRef.current = false;
      setLoadingMorePlaces(false);
    }
  }

  function handlePlaceListScroll(event) {
    const node = event.currentTarget;
    const nextScrollTop = node.scrollTop;
    setListScrollTop(nextScrollTop);

    const remaining = node.scrollHeight - (nextScrollTop + node.clientHeight);
    if (remaining > virtualRowHeight * 3) return;

    if (visiblePlaceCount < sidebarPlaces.length) {
      setVisiblePlaceCount((current) =>
        Math.min(sidebarPlaces.length, current + PLACE_PAGE_SIZE)
      );
      return;
    }

    if (listPagination.hasMore) loadMorePlaces();
  }

  function resetToViewportPlaces() {
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    boundsPaginationRef.current.clear();
    setPlaces([]);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    setSelectedId(null);
    setListPagination({
      kind: 'none',
      offset: 0,
      total: null,
      hasMore: false,
      params: null
    });
    resetPlaceListWindow();
    syncDiscoveryParams({ place: null });
  }

  function viewportCenter() {
    if (!viewport) return null;
    return {
      lat: (Number(viewport.south) + Number(viewport.north)) / 2,
      lng: (Number(viewport.west) + Number(viewport.east)) / 2
    };
  }

  async function loadHousingForAnchor(anchor, radii) {
    const housingParams = {
      ...housingRequestParams({ includeQuery: false }),
      limit: 100,
      offset: 0
    };
    const data = await getHousingListings(housingParams);
    const allItems = Array.isArray(data?.items) ? data.items : [];

    for (const radius of radii) {
      const items = allItems
        .map((place) => ({
          ...place,
          distanceFromUser: distanceMeters(anchor.lat, anchor.lng, place.lat, place.lng)
        }))
        .filter((place) => place.distanceFromUser <= radius);

      if (items.length >= 6 || (items.length > 0 && radius >= radii[Math.min(1, radii.length - 1)])) {
        return {
          items,
          radius,
          hasMore: Boolean(data?.meta?.hasMore),
          housingParams
        };
      }
    }

    return {
      items: [],
      radius: radii[radii.length - 1] || 0,
      hasMore: Boolean(data?.meta?.hasMore),
      housingParams
    };
  }

  async function loadFoodNearby(anchor, radius, offset = 0) {
    const categoriesForRequest = foodCategorySlugs();
    const responses = await Promise.all(
      categoriesForRequest.map((slug) =>
        getNearbyPlaces(anchor.lat, anchor.lng, radius, {
          category: slug,
          minRating: minRating || undefined,
          limit: PLACE_PAGE_SIZE,
          offset
        })
      )
    );

    return {
      items: mergeUniquePlaces(
        responses.map((data) => Array.isArray(data?.items) ? data.items : [])
      ),
      total: responses.reduce((sum, data) => sum + (Number(data?.total) || 0), 0),
      hasMore: responses.some((data) => Boolean(data?.hasMore)),
      categories: categoriesForRequest
    };
  }

  async function showNearMePlaces() {
    if (placeScopeLoading) return;

    setPlaceScopeLoading(true);
    setSelectedId(null);

    try {
      const age = userLocation?.timestamp
        ? Date.now() - Number(userLocation.timestamp)
        : Number.POSITIVE_INFINITY;
      const accuracy = Number(userLocation?.accuracy) || Number.POSITIVE_INFINITY;

      const location =
        userLocation && age < 120000 && accuracy <= 250
          ? userLocation
          : await getBestBrowserLocation({
              timeout: 10000,
              targetAccuracy: 60
            });

      setUserLocation(location);

      let items = [];
      let resolvedRadius = 0;
      let pageMeta = null;
      let housingPagination = null;

      if (isHousingMode) {
        const result = await loadHousingForAnchor(location, [5000, 10000, 20000, 40000]);
        items = result.items;
        resolvedRadius = result.radius;
        housingPagination = {
          kind: 'housing-nearby',
          offset: 100,
          total: null,
          hasMore: result.hasMore,
          params: {
            housingParams: result.housingParams,
            anchor: location,
            radius: result.radius
          }
        };
      } else {
        for (const radius of [5000, 10000, 20000, 40000]) {
          if (isFoodMode) {
            const result = await loadFoodNearby(location, radius, 0);
            items = result.items;
            pageMeta = result;
          } else {
            const data = await getNearbyPlaces(location.lat, location.lng, radius, {
              category,
              minRating: minRating || undefined,
              limit: PLACE_PAGE_SIZE,
              offset: 0
            });
            items = Array.isArray(data?.items) ? data.items : [];
            pageMeta = data;
          }
          resolvedRadius = radius;
          if (items.length >= 8 || (items.length > 0 && radius >= 10000)) break;
        }
      }

      setPlaces(items);
      setPlaceScope('near-me');
      setNearbyRadius(resolvedRadius);
      setSortMode('nearest');
      resetPlaceListWindow();
      setListPagination(housingPagination || (pageMeta ? {
        kind: isFoodMode ? 'nearby-food' : 'nearby',
        offset: PLACE_PAGE_SIZE,
        total: Number(pageMeta.total) || null,
        hasMore: Boolean(pageMeta.hasMore),
        params: isFoodMode
          ? {
              lat: location.lat,
              lng: location.lng,
              radius: resolvedRadius,
              categories: pageMeta.categories,
              minRating: minRating || undefined
            }
          : {
              lat: location.lat,
              lng: location.lng,
              radius: resolvedRadius,
              category,
              minRating: minRating || undefined
            }
      } : {
        kind: 'none',
        offset: 0,
        total: null,
        hasMore: false,
        params: null
      }));
      syncDiscoveryParams({ sort: 'nearest' });

      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(max-width: 760px)').matches
      ) {
        setLeftOpen(true);
        setMobileSheetLevel('half');
      }
    } catch (error) {
      console.warn('[Hola Maps] near-me request failed:', error);
    } finally {
      setPlaceScopeLoading(false);
    }
  }

  async function showNearbyPlaces() {
    const center = viewportCenter();
    if (!center || placeScopeLoading) return;

    setPlaceScopeLoading(true);
    setSelectedId(null);

    try {
      let items = [];
      let resolvedRadius = 0;
      let pageMeta = null;
      let housingPagination = null;

      // Expand progressively so "nearby" is useful even in sparse zones
      // without immediately dumping every place in the whole service area.
      if (isHousingMode) {
        const result = await loadHousingForAnchor(center, [5000, 10000, 20000]);
        items = result.items.map((place) => ({
          ...place,
          distance: place.distanceFromUser
        }));
        resolvedRadius = result.radius;
        housingPagination = {
          kind: 'housing-nearby',
          offset: 100,
          total: null,
          hasMore: result.hasMore,
          params: {
            housingParams: result.housingParams,
            anchor: center,
            radius: result.radius
          }
        };
      } else {
        for (const radius of [5000, 10000, 20000]) {
          if (isFoodMode) {
            const result = await loadFoodNearby(center, radius, 0);
            items = result.items;
            pageMeta = result;
          } else {
            const data = await getNearbyPlaces(center.lat, center.lng, radius, {
              category,
              minRating: minRating || undefined,
              limit: PLACE_PAGE_SIZE,
              offset: 0
            });
            items = Array.isArray(data?.items) ? data.items : [];
            pageMeta = data;
          }
          resolvedRadius = radius;
          if (items.length >= 6 || (items.length > 0 && radius >= 10000)) break;
        }
      }

      setPlaces(items);
      setPlaceScope('nearby');
      setNearbyRadius(resolvedRadius);
      resetPlaceListWindow();
      setListPagination(housingPagination || (pageMeta ? {
        kind: isFoodMode ? 'nearby-food' : 'nearby',
        offset: PLACE_PAGE_SIZE,
        total: Number(pageMeta.total) || null,
        hasMore: Boolean(pageMeta.hasMore),
        params: isFoodMode
          ? {
              lat: center.lat,
              lng: center.lng,
              radius: resolvedRadius,
              categories: pageMeta.categories,
              minRating: minRating || undefined
            }
          : {
              lat: center.lat,
              lng: center.lng,
              radius: resolvedRadius,
              category,
              minRating: minRating || undefined
            }
      } : {
        kind: 'none',
        offset: 0,
        total: null,
        hasMore: false,
        params: null
      }));
    } catch (error) {
      console.warn('[Hola Maps] nearby places request failed:', error);
    } finally {
      setPlaceScopeLoading(false);
    }
  }

  async function showAllPlaces() {
    if (placeScopeLoading) return;

    setPlaceScopeLoading(true);
    setSelectedId(null);

    try {
      let items = [];
      let pagination = {
        kind: 'none',
        offset: 0,
        total: null,
        hasMore: false,
        params: null
      };

      if (isHousingMode) {
        const params = {
          ...housingRequestParams({ includeQuery: false }),
          limit: PLACE_PAGE_SIZE,
          offset: 0
        };
        const data = await getHousingListings(params);
        items = Array.isArray(data?.items) ? data.items : [];
        pagination = {
          kind: 'housing',
          offset: PLACE_PAGE_SIZE,
          total: Number(data?.meta?.total) || null,
          hasMore: Boolean(data?.meta?.hasMore),
          params
        };
      } else if (isFoodMode) {
        const categoriesForRequest = foodCategorySlugs();
        const responses = await Promise.all(
          categoriesForRequest.map((slug) =>
            getPlaces({
              category: slug,
              minRating: minRating || undefined,
              limit: PLACE_PAGE_SIZE,
              offset: 0
            })
          )
        );
        items = mergeUniquePlaces(
          responses.map((data) => Array.isArray(data?.items) ? data.items : [])
        );
        pagination = {
          kind: 'all-food',
          offset: PLACE_PAGE_SIZE,
          total: responses.reduce((sum, data) => sum + (Number(data?.meta?.total) || 0), 0),
          hasMore: responses.some((data) => Boolean(data?.meta?.hasMore)),
          params: {
            categories: categoriesForRequest,
            minRating: minRating || undefined
          }
        };
      } else {
        const params = {
          category,
          minRating: minRating || undefined,
          limit: PLACE_PAGE_SIZE,
          offset: 0
        };
        const data = await getPlaces(params);
        items = Array.isArray(data?.items) ? data.items : [];
        pagination = {
          kind: 'all',
          offset: PLACE_PAGE_SIZE,
          total: Number(data?.meta?.total) || null,
          hasMore: Boolean(data?.meta?.hasMore),
          params
        };
      }

      setPlaces(items);
      setPlaceScope('all');
      setNearbyRadius(0);
      resetPlaceListWindow();
      setListPagination(pagination);
    } catch (error) {
      console.warn('[Hola Maps] all places request failed:', error);
    } finally {
      setPlaceScopeLoading(false);
    }
  }

  function isMobileMapViewport() {
    return typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 760px)').matches;
  }

  function openMobileLayers() {
    setFilterMenuOpen(false);
    setMobileLayersOpen(true);
  }

  function chooseSidebarTab(tab) {
    if (mobileV10 && tab === 'layers') {
      openMobileLayers();
      return;
    }
    setSidebarTab(tab);
    if (tab !== 'places' && isMobileMapViewport()) setMobileSheetLevel('full');
  }

  function toggleDiscoveryPanel() {
    const next = !leftOpen;
    if (next && isMobileMapViewport()) {
      setMobileSheetLevel(sidebarTab === 'places' ? 'half' : 'full');
      window.dispatchEvent(new Event('hola-map-pin-clear'));
      if (!routeDestination && !tripPlannerOpen && selectedId != null) {
        setSelectedId(null);
        syncDiscoveryParams({ place: null });
      }
    }
    setLeftOpen(next);
  }

  function startSheetDrag(event) {
    if (!isMobileMapViewport()) return;
    sheetDragMovedRef.current = false;
    sheetDragRef.current = {
      startY: event.clientY,
      level: mobileSheetLevel
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function finishSheetDrag(event) {
    const drag = sheetDragRef.current;
    sheetDragRef.current = null;
    if (!drag || !isMobileMapViewport()) return;

    const delta = Number(event.clientY) - Number(drag.startY);
    if (!Number.isFinite(delta) || Math.abs(delta) < 28) return;

    sheetDragMovedRef.current = true;
    const startIndex = MOBILE_SHEET_LEVELS.indexOf(drag.level);
    const step = Math.abs(delta) > 150 ? 2 : 1;
    const direction = delta < 0 ? 1 : -1;
    const nextIndex = Math.min(
      MOBILE_SHEET_LEVELS.length - 1,
      Math.max(0, startIndex + direction * step)
    );

    setMobileSheetLevel(MOBILE_SHEET_LEVELS[nextIndex]);
    setLeftOpen(true);
  }

  function cycleSheetLevel() {
    if (sheetDragMovedRef.current) {
      sheetDragMovedRef.current = false;
      return;
    }
    const index = MOBILE_SHEET_LEVELS.indexOf(mobileSheetLevel);
    setMobileSheetLevel(MOBILE_SHEET_LEVELS[(index + 1) % MOBILE_SHEET_LEVELS.length]);
  }

  function clearDiscoveryFilters() {
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setQuery('');
    setCategory(isHousingMode ? 'bat-dong-san' : 'all');
    setOpenNow(false);
    setMinRating('');
    setSortMode('relevant');
    setSelectedId(null);
    setHoveredPlaceId(null);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    setPlaces([]);
    syncDiscoveryParams({
      q: null,
      category: isHousingMode ? 'bat-dong-san' : null,
      open: null,
      rating: null,
      sort: null,
      place: null,
      listingType: null,
      source:null,roomType:null,offerKind:null,minAvailableRooms:null,
      propertyType: null,
      subtype: null,
      furnishing: null,
      minArea: null,
      maxArea: null,
      minRent: null,
      maxRent: null,
      minPrice: null,
      maxPrice: null,
      maxDistanceFpt: null,
      availability: null,
      availableOnly: null,
      partnerOnly: null,
      privateBathroom: null,
      parking: null
    });
  }

  function syncDiscoveryParams(next = {}) {
    const params = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(next)) {
      if (value === undefined || value === null || value === '' || value === 'all') {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    }

    setSearchParams(params, { replace: true });
  }

  function handleQueryChange(value) {
    const wasSearching = Boolean(query.trim());
    const willSearch = Boolean(value.trim());

    if (
      willSearch &&
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 760px)').matches
    ) {
      setLeftOpen(true);
      setMobileSheetLevel('full');
    }

    if (placeScope !== 'viewport') {
      lastPlacesRequestKeyRef.current = '';
      loadedPlaceBoundsRef.current = [];
      setPlaces([]);
      setPlaceScope('viewport');
      setNearbyRadius(0);
    }

    // Entering/leaving search changes between replacement results and
    // progressive viewport results, so start with a clean cache boundary.
    if (wasSearching !== willSearch) {
      lastPlacesRequestKeyRef.current = '';
      loadedPlaceBoundsRef.current = [];
      setPlaces([]);
      setSelectedId(null);
    }

    if (willSearch) {
      setSelectedId(null);
    }

    setQuery(value);
    syncDiscoveryParams({
      q: value.trim() || null,
      // Typing a new search always leaves any previously selected place.
      place: null
    });
  }

  // A mode change is explicit: clear the previous vertical's query, scope,
  // category, prices and other URL filters in one navigation. Do not carry
  // food/housing-only state into the mixed map. Preserve camera/region.
  // Link hrefs must preserve the approved embed document and key, even for
  // modified clicks, back/forward navigation and a full reload.
  function mapModeHref(vertical = '', categorySlug = '') {
    const params = new URLSearchParams();
    const embedKey = officialEmbed ? searchParams.get('key') : null;
    if (embedKey) params.set('key', embedKey);
    if (vertical) params.set('vertical', vertical);
    if (categorySlug) params.set('category', categorySlug);
    const search = params.toString();
    return (officialEmbed ? '/embed' : '/map') + (search ? '?' + search : '');
  }

  function switchMobileMapMode(mode, keepOpen = false) {
    const nextVertical = mode === 'all' ? '' : mode;
    keepFilterOnModeSwitch.current = keepOpen && nextVertical !== verticalMode;
    const params = new URLSearchParams();
    for (const key of ['region','mapView', ...(officialEmbed ? ['key'] : [])]) {
      const value = searchParams.get(key);
      if (value) params.set(key,value);
    }
    if (nextVertical) params.set('vertical',nextVertical);
    if (mode === 'housing') params.set('category','bat-dong-san');
    const alreadyClean = params.toString() === searchParams.toString()
      && placeScope === 'viewport' && !query && !openNow && !minRating && sortMode === 'relevant';
    if (!alreadyClean) {
      lastPlacesRequestKeyRef.current = '';
      loadedPlaceBoundsRef.current = [];
      boundsPaginationRef.current.clear();
      setPlaces([]);
      setListPagination({kind:'none',offset:0,total:null,hasMore:false,params:null});
    }
    setQuery('');
    setCategory(mode === 'housing' ? 'bat-dong-san' : 'all');
    setOpenNow(false);
    setMinRating('');
    setSortMode('relevant');
    setSelectedId(null);
    setHoveredPlaceId(null);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    setSidebarTab('places');
    setFilterMenuOpen(keepOpen);
    setSearchParams(params,{replace:true});
  }

  function handleHousingPriceRange(min, max) {
    const sale = housingListingType === 'SALE';
    if (min === (sale ? housingMinPrice : housingMinRent) && max === (sale ? housingMaxPrice : housingMaxRent)) return;
    if (min && max && Number(min)>Number(max)) return;
    void trackXHubEvent('filter_used');
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setSelectedId(null);
    setPlaceScope('viewport');
    setPlaces([]);
    syncDiscoveryParams(housingListingType === 'SALE'
      ? {minPrice:min,maxPrice:max,place:null}
      : {minRent:min,maxRent:max,place:null});
  }

  function handleCategoryChange(value) {
    void trackXHubEvent('filter_used');
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setSelectedId(null);
    setPlaceScope('viewport');
    setCategory(value);

    const nextVertical = value === 'bat-dong-san'
      ? 'housing'
      : ['an-uong', 'cafe'].includes(value)
        ? 'food'
        : isFoodMode && value === 'all'
          ? 'food'
          : null;

    syncDiscoveryParams({
      category: value,
      vertical: nextVertical,
      place: null
    });
  }

  function handleHousingFilterChange(key, value) {
    void trackXHubEvent('filter_used');
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setSelectedId(null);
    setPlaceScope('viewport');
    setPlaces([]);
    if (key === 'listingType') setSortMode('relevant');
    syncDiscoveryParams({
      ...(key === 'listingType' ? {
        sort: null,
        minRent: null, maxRent: null, minPrice: null, maxPrice: null,
        availability: null, availableOnly: null,
        offerKind:null,roomType:null,minAvailableRooms:null,
        privateBathroom: null, parking: null
      } : {}),
      ...(key==='propertyType'?{subtype:value==='ROOM'?'ROOM':null}:{}),
      [key]: key==='propertyType'&&value==='ROOM'?'HOUSE':value,
      place: null
    });
  }

  function applySavedHousingFilters(filters = {}) {
    const keys = [
      'listingType','source','roomType','offerKind','minAvailableRooms', 'propertyType', 'subtype', 'furnishing', 'minRent', 'maxRent',
      'minPrice', 'maxPrice', 'minArea', 'maxArea',
      'availability', 'availableOnly', 'partnerOnly', 'privateBathroom',
      'parking', 'maxDistanceFpt'
    ];
    const next = Object.fromEntries(keys.map((key) => [
      key, Object.prototype.hasOwnProperty.call(filters, key)
        ? String(filters[key]) : null
    ]));
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setPlaces([]);
    setQuery(String(filters.q || ''));
    setCategory('bat-dong-san');
    setSortMode('relevant');
    setMinRating('');
    setOpenNow(false);
    setSelectedId(null);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    syncDiscoveryParams({
      ...next,
      q: filters.q || null,
      category: 'bat-dong-san',
      vertical: 'housing',
      sort: null,
      rating: null,
      open: null,
      place: null
    });
    setLeftOpen(true);
    if (typeof window !== 'undefined' &&
        window.matchMedia('(max-width: 760px)').matches) setMobileSheetLevel('half');
  }

  function handleRatingChange(value) {
    void trackXHubEvent('filter_used');
    lastPlacesRequestKeyRef.current = '';
    setSelectedId(null);
    setPlaceScope('viewport');
    setMinRating(value);
    syncDiscoveryParams({ rating: value, place: null });
  }

  function handleOpenNowToggle() {
    void trackXHubEvent('filter_used');
    const next = !openNow;
    setOpenNow(next);
    if (selectedPlace && next && isPlaceOpenNow(selectedPlace.openingHours) !== true) {
      setSelectedId(null);
    }
    syncDiscoveryParams({ open: next ? '1' : null });
  }

  function handleSortChange(value) {
    void trackXHubEvent('filter_used');
    setSortMode(value);
    syncDiscoveryParams({ sort: value === 'relevant' ? null : value });
  }

  function clearAdvancedFilters() {
    lastPlacesRequestKeyRef.current = '';
    loadedPlaceBoundsRef.current = [];
    setSelectedId(null);
    setPlaceScope('viewport');
    setCategory(isHousingMode ? 'bat-dong-san' : 'all');
    setMinRating('');
    setSortMode('relevant');
    syncDiscoveryParams({
      category: isHousingMode ? 'bat-dong-san' : null,
      rating: null,
      sort: null,
      listingType: null,
      source:null,roomType:null,offerKind:null,minAvailableRooms:null,
      propertyType: null,
      subtype: null,
      furnishing: null,
      minArea: null,
      maxArea: null,
      minRent: null,
      maxRent: null,
      minPrice: null,
      maxPrice: null,
      maxDistanceFpt: null,
      availability: null,
      availableOnly: null,
      partnerOnly: null,
      privateBathroom: null,
      parking: null,
      place: null
    });
  }

  function openTravelTimeResult(place) {
    if (!place || !Number.isFinite(Number(place.lat)) ||
        !Number.isFinite(Number(place.lng))) return;

    if (routeDestination) resetDirections();
    // A result may be outside the previous viewport and its map layer may
    // not have been loaded. Pin it into the existing progressive POI source.
    setPlaces((current) => mergeProgressivePlaces(current, [place]));
    setSelectedId(place.id);
    setQuery('');
    setCategory(place.categorySlug || 'all');
    setMinRating('');
    setOpenNow(false);
    setPlaceScope('viewport');
    setNearbyRadius(0);
    setTripPlannerOpen(false);
    syncDiscoveryParams({
      place: place.id, q: null, category: place.categorySlug || null,
      vertical: null, rating: null, open: null
    });
    focusHolaMapPoint({ lat: Number(place.lat), lng: Number(place.lng), zoom: 15 });
    if (typeof window !== 'undefined' &&
        window.matchMedia('(max-width: 760px)').matches) setLeftOpen(false);
  }

  function togglePlaceSelection(place) {
    if (!place) return;

    // Keep an active route while tapping map markers. Selecting explicitly
    // from the open list may switch to a new place, without stacking cards.
    if (routeDestination && !leftOpen) return;
    if (routeDestination) resetDirections();

    // With the planner open, selecting a marker or list row adds it directly
    // to the itinerary instead of opening a detail inspector behind the panel.
    if (tripPlannerOpen) {
      addTripStop(place);
      return;
    }

    const nextSelected = selectedId === place.id ? null : place.id;
    setSelectedId(nextSelected);
    syncDiscoveryParams({ place: nextSelected || null });

    if (
      nextSelected &&
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 760px)').matches
    ) {
      setLeftOpen(false);
    }
  }

  function toggleLayer(type) {
    setActiveLayers((current) =>
      current.includes(type)
        ? current.filter((item) => item !== type)
        : [...current, type]
    );
  }

  function openRoadStatusReport() {
    if (mobileV10) {
      setFilterMenuOpen(false);
      setMobileLayersOpen(false);
    }
    const center = viewportCenter();
    if (center) setReportLocation(center);
    setReportOpen(true);
  }

  async function useMyLocationForReport() {
    try {
      const location = await getBestBrowserLocation({
        timeout: 10000,
        targetAccuracy: 60
      });
      setUserLocation(location);
      setReportLocation({ lat: location.lat, lng: location.lng });
      showToast('Đã lấy vị trí hiện tại cho báo cáo.', 'success');
    } catch (error) {
      showToast(error.message || 'Không lấy được vị trí hiện tại.', 'error');
    }
  }

  async function submitRoadStatusReport(event) {
    event.preventDefault();
    if (!user) {
      showToast('Bạn cần đăng nhập để gửi báo cáo tình trạng.', 'error');
      return;
    }

    const location = reportLocation || viewportCenter();
    if (!location) {
      showToast('Chưa xác định được vị trí báo cáo.', 'error');
      return;
    }
    if (!reportReason.trim()) {
      showToast('Hãy mô tả ngắn tình trạng thực tế.', 'error');
      return;
    }

    setReportSubmitting(true);
    try {
      await createContribution({
        type: reportType,
        location,
        reason: reportReason.trim(),
        severity: reportSeverity,
        photos: reportPhotos
      });

      setReportOpen(false);
      setReportReason('');
      setReportPhotos([]);
      setStatusRefreshKey((value) => value + 1);
      showToast(
        'Đã đăng báo cáo cộng đồng. Người ở gần có thể xác nhận tình trạng này.',
        'success'
      );
    } catch (error) {
      showToast(error.message || 'Không gửi được báo cáo.', 'error');
    } finally {
      setReportSubmitting(false);
    }
  }

  async function confirmSelectedStatus(verdict) {
    if (!selectedStatusFeature?.reportId || statusConfirming) return;
    if (!user) {
      showToast('Bạn cần đăng nhập để xác nhận tình trạng.', 'error');
      return;
    }

    setStatusConfirming(true);
    try {
      const result = await confirmRoadStatus(
        selectedStatusFeature.reportId,
        verdict
      );

      if (result.communityState === 'RESOLVED') {
        setSelectedStatusFeature(null);
        showToast('Cộng đồng đã xác nhận tình trạng này đã hết.', 'success');
      } else {
        setSelectedStatusFeature((current) => current ? {
          ...current,
          activeConfirmations: result.activeConfirmations,
          resolvedConfirmations: result.resolvedConfirmations
        } : current);
        showToast(
          verdict === 'STILL_ACTIVE' ? 'Đã xác nhận: vẫn còn.' : 'Đã xác nhận: đã hết.',
          'success'
        );
      }

      setStatusRefreshKey((value) => value + 1);
    } catch (error) {
      showToast(error.message || 'Không thể xác nhận báo cáo.', 'error');
    } finally {
      setStatusConfirming(false);
    }
  }

  function addTripStop(place) {
    if (!place?.id) return;
    if (tripLoading) {
      showToast('Đang tính lịch trình. Hãy đợi hoàn tất rồi thêm điểm mới.', 'error');
      return;
    }
    const placeId = Number(place.id);
    if (
      !Number.isInteger(placeId) ||
      placeId <= 0 ||
      (place.resultType && place.resultType !== 'place') ||
      !Number.isFinite(Number(place.lat)) ||
      !Number.isFinite(Number(place.lng))
    ) {
      showToast('HOLA Trip hiện chỉ nhận địa điểm đã có hồ sơ và tọa độ hợp lệ.', 'error');
      return;
    }
    if (tripStops.some((stop) => String(stop.id) === String(place.id))) {
      setTripPlannerOpen(true);
      showToast('Địa điểm này đã có trong lịch trình.', 'success');
      return;
    }
    if (tripStops.length >= 12) {
      showToast('Mỗi lịch trình tối đa 12 điểm đến.', 'error');
      return;
    }

    setTripStops((current) => [...current, place]);
    setSelectedId(null);
    setTripRouteData(null);
    setTripError('');
    resetDirections();
    setTripPlannerOpen(true);
    showToast('Đã thêm ' + (place.name || 'địa điểm') + ' vào HOLA Trip.', 'success');
  }

  function removeTripStop(placeId) {
    setTripStops((current) =>
      current.filter((stop) => String(stop.id) !== String(placeId))
    );
    setTripRouteData(null);
    setTripError('');
  }

  function moveTripStop(index, direction) {
    setTripStops((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setTripRouteData(null);
    setTripError('');
  }

  async function calculateTrip(optimize = false) {
    if (tripStops.length < 2 || tripLoading) {
      if (tripStops.length < 2) {
        showToast('Hãy thêm ít nhất 2 địa điểm để lập lịch trình.', 'error');
      }
      return;
    }

    setTripLoading(true);
    setTripError('');
    setTripPlannerOpen(true);
    resetDirections();

    try {
      const route = await getTripDirections({
        stops: tripStops.map((stop) => ({
          id: String(stop.id),
          name: stop.name,
          lat: Number(stop.lat),
          lng: Number(stop.lng)
        })),
        optimize,
        profile: 'driving'
      });

      setTripRouteData(route);
      if (optimize && Array.isArray(route.stops)) {
        const existing = new Map(tripStops.map((stop) => [String(stop.id), stop]));
        setTripStops(route.stops.map((stop) => ({
          ...(existing.get(String(stop.id)) || {}),
          ...stop
        })));
      }
      showToast(
        optimize ? 'Đã tối ưu thứ tự ghé thăm.' : 'Đã tính xong lịch trình.',
        'success'
      );
    } catch (error) {
      setTripRouteData(null);
      setTripError(error.message || 'Không thể tính lịch trình này.');
    } finally {
      setTripLoading(false);
    }
  }

  async function shareTrip() {
    if (tripStops.length < 2) {
      showToast('Cần ít nhất 2 địa điểm để chia sẻ lịch trình.', 'error');
      return;
    }

    const url = new URL(window.location.href);
    // Share public itineraries, not the partner-specific embed identifier.
    if (officialEmbed) { url.pathname = '/map'; url.searchParams.delete('key'); }
    url.searchParams.set('trip', tripStops.map((stop) => String(stop.id)).join('.'));
    url.searchParams.delete('place');

    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('Đã sao chép link chia sẻ HOLA Trip.', 'success');
    } catch {
      showToast('Trình duyệt không cho phép sao chép link. Hãy kiểm tra quyền clipboard.', 'error');
    }
  }

  function clearTrip() {
    setTripStops([]);
    setTripRouteData(null);
    setTripError('');
    setTripPlannerOpen(false);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('trip');
      return next;
    }, { replace: true });
  }

  async function startDirections(place) {
    if (!place) return;
    if (publicPlaceKey(place.id) && (!place.resultType || place.resultType === 'place')) {
      void trackXHubEvent('map_directions_click', {
        entityType: 'place', entityKey: String(place.id)
      });
    }

    const requestId = ++routeRequestRef.current;
    setTripRouteData(null);
    setTripPlannerOpen(false);
    setSelectedId(place.id);
    syncDiscoveryParams({ place: place.id });
    setSelectedStatusFeature(null);
    setFilterMenuOpen(false);
    setMobileLayersOpen(false);
    setCollectionPickerOpen(false);
    if (isMobileMapViewport()) setLeftOpen(false);
    window.dispatchEvent(new Event('hola-map-pin-clear'));
    setRouteData(null);
    setRouteDestination(place);
    setRouteLoading(true);
    setRouteError('');

    try {
      const locationAge = userLocation?.timestamp
        ? Date.now() - Number(userLocation.timestamp)
        : Number.POSITIVE_INFINITY;
      const cachedAccuracy = Number(userLocation?.accuracy) || Number.POSITIVE_INFINITY;
      const canReuseLocation =
        userLocation &&
        locationAge < 60000 &&
        cachedAccuracy <= 100;

      const origin = canReuseLocation
        ? userLocation
        : await getBestBrowserLocation({
            timeout: 10000,
            targetAccuracy: 50
          });

      if (requestId !== routeRequestRef.current) return;
      setUserLocation(origin);

      const route = await getDirections({
        originLat: origin.lat,
        originLng: origin.lng,
        destinationLat: Number(place.lat),
        destinationLng: Number(place.lng),
        profile: 'driving'
      });

      if (requestId === routeRequestRef.current) setRouteData(route);
    } catch (error) {
      if (requestId !== routeRequestRef.current) return;
      setRouteData(null);
      setRouteError(error.message || 'Không tính được tuyến đường.');
    } finally {
      if (requestId === routeRequestRef.current) setRouteLoading(false);
    }
  }

  function resetDirections() {
    routeRequestRef.current++;
    setRouteData(null);
    setRouteDestination(null);
    setRouteError('');
    setRouteLoading(false);
  }

  function clearRoute() {
    resetDirections();
    setSelectedId(null);
    setSelectedStatusFeature(null);
    syncDiscoveryParams({ place: null });
    window.dispatchEvent(new Event('hola-map-pin-clear'));
  }

  const googleDirectionsUrl = routeDestination && userLocation
    ? 'https://www.google.com/maps/dir/?api=1&origin=' +
      userLocation.lat + ',' + userLocation.lng +
      '&destination=' + routeDestination.lat + ',' + routeDestination.lng +
      '&travelmode=driving'
    : '';

  return (
    <main
      className={
        (leftOpen && !isMobileMapViewport()
          ? 'hm-workspace hm-workspace-split'
          : 'hm-workspace') + (localSeoSlug ? ' hm-local-seo-map-mode' : '')
      }
      aria-label="Bản đồ và danh sách địa điểm Hòa Lạc"
    >
      <MapView
        marketGrid={isHousingMode?marketGrid:null}
        areaDrawing={areaDrawing}
        areaVertices={areaVertices}
        onAreaPoint={(point)=>{if(!areaBusy)setAreaVertices(previous=>previous.length>=24?previous:[...previous,point]);}}
        places={mapPlaces}
        showHousingPrices={isHousingMode || isCommonMode || (publicDiscovery && category === 'bat-dong-san')}
        selectedPlaceId={selectedId}
        hoveredPlaceId={hoveredPlaceId}
        onSelectPlace={togglePlaceSelection}
        onHoverPlace={setHoveredPlaceId}
        onSelectStatusFeature={feature => { if (!routeDestination) setSelectedStatusFeature(feature); }}
        onUserLocation={setUserLocation}
        userLocation={userLocation}
        route={tripRouteData || routeData}
        tripStops={tripStops}
        mapData={mapData}
        activeLayers={activeLayers}
        basemapMode={basemapMode}
        onViewportChange={setViewport}
        focusRegion={focusRegion}
        fitPlacesKey={localSeoView?.page?.slug
          ? localSeoView.page.slug + ':' + (localSeoView.page.updatedAt || '')
          : ''}
      />

      {mobileV10 && <>
        <div id="hm-mobile-location-slot" className="hm-mobile-location-slot" />
        <button type="button" className="hm-mobile-layers-fab"
          aria-label="Mở lớp bản đồ" aria-haspopup="dialog"
          aria-expanded={mobileLayersOpen} aria-controls={mobileLayersOpen ? 'hm-mobile-layers-panel' : undefined}
          onClick={openMobileLayers}>
          <Layers size={23} aria-hidden="true" />
        </button>
        {mobileLayersOpen && <MobileMapLayers
          options={BASEMAP_OPTIONS} layers={LAYERS} mode={basemapMode}
          activeLayers={activeLayers} onModeChange={setBasemapMode}
          onToggleLayer={toggleLayer} onClose={() => setMobileLayersOpen(false)} />}
      </>}
      {areaDrawing && isHousingMode && <div className="hm-area-drawing-toolbar" role="region" aria-label="Khoanh vùng bất động sản">
        <b>Khoanh vùng tìm bất động sản</b><p>Chạm bản đồ để thêm 3–24 đỉnh, nối theo thứ tự. {areaVertices.length}/24 đỉnh.</p>
        {areaError&&<p role="alert">{areaError}</p>}
        <div><button type="button" disabled={areaBusy||!areaVertices.length} onClick={()=>setAreaVertices(v=>v.slice(0,-1))}>Hoàn tác</button>
          <button type="button" disabled={areaBusy||areaVertices.length<3} onClick={finishHousingArea}>{areaBusy?'Đang tìm…':'Tìm trong vùng'}</button>
          <button type="button" onClick={()=>{clearHousingArea();setLeftOpen(true);}}>Hủy</button></div>
      </div>}
      {localSeoSlug && (
        <div className="hm-local-seo-map-banner">
          <div>
            <small>HOLA LOCAL MAP · {localSeoView?.places?.length || 0} ĐỊA ĐIỂM</small>
            <strong>{localSeoView?.page?.title || (localSeoView?.error ? 'Không thể mở bản đồ' : 'Đang tải bản đồ địa phương...')}</strong>
            {localSeoView?.error && <span>{localSeoView.error}</span>}
          </div>
          <a href={'/khu-vuc/' + encodeURIComponent(localSeoSlug)} target="_top" rel="noopener">Trang SEO khu vực ↗</a>
        </div>
      )}

      <header className="hm-map-topbar">
        <button
          className="hm-map-menu"
          type="button"
          onClick={toggleDiscoveryPanel}
          aria-label={leftOpen ? 'Ẩn danh sách địa điểm' : 'Mở danh sách địa điểm'}
          aria-expanded={leftOpen}
          aria-controls="hm-place-list-panel"
          title={leftOpen ? 'Ẩn danh sách địa điểm' : 'Mở danh sách địa điểm'}
        >
          <PanelLeftOpen size={19} />
        </button>

        <div className="hm-map-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && query.trim().length >= 2) {
                void trackXHubEvent('search_used');
              }
            }}
            placeholder="Tìm địa điểm, tuyến đường, khu vực..."
          />
          {query && (
            <button type="button" onClick={() => handleQueryChange('')} aria-label="Xóa tìm kiếm">
              <X size={16} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={tripPlannerOpen ? 'hm-trip-trigger active' : 'hm-trip-trigger'}
          onClick={() => {
            const next = !tripPlannerOpen;
            setTripPlannerOpen(next);
            if (next) {
              setSelectedId(null);
              resetDirections();
              syncDiscoveryParams({ place: null });
            }
          }}
          aria-expanded={tripPlannerOpen}
          aria-label="Mở HOLA Trip Planner"
          title="Lập lịch trình nhiều điểm"
        >
          <Route size={16} />
          <span>HOLA Trip</span>
          {tripStops.length > 0 && <b>{tripStops.length}</b>}
        </button>

        {mobileV10 && <Link className={'hm-mobile-mode-chip hm-mobile-mode-all' + (isCommonMode ? ' active' : '')} to={mapModeHref()} aria-label="Bản đồ chung — tất cả địa điểm" aria-current={isCommonMode ? 'page' : undefined}
          onClick={event=>{if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();switchMobileMapMode('all');}}}><MapIcon size={16} /> Tất cả</Link>}
        <div className="hm-discovery-filters">
          <button
            type="button"
            className={placeScope === 'near-me' ? 'hm-quick-filter active' : 'hm-quick-filter'}
            onClick={() => placeScope === 'near-me' ? resetToViewportPlaces() : showNearMePlaces()}
            disabled={placeScopeLoading}
            aria-label={placeScope === 'near-me' ? 'Bỏ chế độ gần tôi' : 'Tìm địa điểm gần tôi'}
            title={placeScope === 'near-me' ? 'Bỏ chế độ gần tôi' : 'Gần tôi'}
          >
            <Navigation size={14} />
            <span>{placeScope === 'near-me' ? 'Đang gần tôi' : 'Gần tôi'}</span>
          </button>

          {isHousingMode && housingListingType === 'SALE' ? (
            <button
              type="button"
              className="hm-quick-filter active"
              onClick={() => handleHousingFilterChange('listingType', null)}
              aria-label="Bỏ lọc tin cần bán"
              title="Đang xem tin cần bán"
            >
              <House size={15} />
              <span>Cần bán</span>
            </button>
          ) : isHousingMode ? (
            <button
              type="button"
              className={housingAvailableOnly ? 'hm-quick-filter active hm-housing-available-filter' : 'hm-quick-filter hm-housing-available-filter'}
              onClick={() => handleHousingFilterChange('availableOnly', housingAvailableOnly ? null : 'true')}
              aria-label={housingAvailableOnly ? 'Hiện mọi phòng trọ' : 'Chỉ hiện phòng đang còn'}
              title={housingAvailableOnly ? 'Đang lọc phòng còn' : 'Chỉ còn phòng'}
            >
              <House size={15} />
              <span>Còn phòng</span>
            </button>
          ) : (
            <button
              type="button"
              className={openNow ? 'hm-quick-filter active' : 'hm-quick-filter'}
              onClick={handleOpenNowToggle}
              aria-label={openNow ? 'Tắt bộ lọc đang mở' : 'Chỉ hiện địa điểm đang mở'}
              title="Đang mở"
            >
              <Clock3 size={14} />
              <span>Đang mở</span>
            </button>
          )}

          <div className="hm-filter-menu">
            <button
              type="button"
              className={advancedFilterCount ? 'hm-filter-trigger active' : 'hm-filter-trigger'}
              onClick={() => setFilterMenuOpen((value) => !value)}
              aria-expanded={filterMenuOpen}
              aria-controls={filterMenuOpen ? 'hm-discovery-filter-panel' : undefined}
              aria-label="Mở bộ lọc địa điểm"
              title="Bộ lọc"
            >
              <SlidersHorizontal size={15} />
              <span>{isHousingMode ? 'Giá & bộ lọc' : 'Bộ lọc'}</span>
              {advancedFilterCount > 0 && (
                <b className="hm-filter-count">{advancedFilterCount}</b>
              )}
              <ChevronDown size={14} />
            </button>

            {filterMenuOpen && (
              <MobileFilterSurface mobile={mobileV10} onClose={() => setFilterMenuOpen(false)}>
              <div id="hm-discovery-filter-panel" aria-label="Bộ lọc địa điểm"
                role={mobileV10 ? 'dialog' : 'region'} aria-modal={mobileV10 || undefined}
                className={isHousingMode ? 'hm-filter-popover housing-mode' : isFoodMode ? 'hm-filter-popover food-mode' : 'hm-filter-popover'}>
                <div className="hm-filter-popover-head">
                  <div>
                    <strong>Bộ lọc địa điểm</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilterMenuOpen(false)}
                    aria-label="Đóng bộ lọc"
                  >
                    <X size={mobileV10 ? 23 : 16} />
                  </button>
                </div>

                {(mobileV10 || officialEmbed) && <section className="hm-mobile-filter-section hm-mobile-map-modes">
                  <h3>Phạm vi bản đồ</h3>
                  <div className="hm-mobile-filter-tiles" role="group" aria-label="Phạm vi bản đồ">
                    {[
                      ['all','Bản đồ chung',MapIcon,'blue',!verticalMode],
                      ['food','Ăn uống',UtensilsCrossed,'gold',isFoodMode],
                      ['housing','Bất động sản',House,'violet',isHousingMode]
                    ].map(([mode,label,Icon,tone,active])=><button key={mode} type="button"
                      className={'hm-mobile-filter-tile tone-'+tone} aria-pressed={active}
                      onClick={()=>{if(!active)switchMobileMapMode(mode,true);}}>
                      <span className="hm-mobile-filter-swatch"><Icon size={24} aria-hidden="true"/>
                        {active&&<span className="hm-mobile-layer-check" aria-hidden="true"><Check size={12}/></span>}
                      </span><span>{label}</span>
                    </button>)}
                  </div>
                  <small>Tất cả địa điểm, ăn uống và nhà đất trong Bản đồ chung.</small>
                </section>}

                {mobileV10 && <div className="hm-mobile-filter-context">
                  <span className="hm-mobile-filter-context-icon"><SlidersHorizontal size={19} aria-hidden="true"/></span>
                  <div>
                    <strong role="status">{advancedFilterCount ? advancedFilterCount + ' bộ lọc đang bật' : 'Tìm theo nhu cầu'}</strong>
                    <small>{advancedFilterCount ? 'Chạm dấu × để bỏ tiêu chí không cần.' : 'Chọn tiêu chí phù hợp để khám phá khu vực.'}</small>
                    {mobileActiveFilters.length > 0 && <div className="hm-mobile-filter-active" role="group" aria-label="Tiêu chí đang áp dụng">
                      {mobileActiveFilters.map(([key,label,remove])=><button type="button" key={key}
                        aria-label={'Bỏ lọc: '+label}
                        title={key==='listingType' ? 'Bỏ giao dịch và các tiêu chí giá/tình trạng phụ thuộc' : key==='propertyType' ? 'Bỏ loại hình và loại hình chi tiết' : 'Bỏ lọc: '+label}
                        onClick={remove}><span>{label}</span><X size={14} aria-hidden="true"/></button>)}
                    </div>}
                  </div>
                </div>}

                {isHousingMode ? (
                  !mobileV10 && <div className="hm-filter-mode-card housing">
                    <House size={18} />
                    <span><b>Bất động sản</b><small>Tin bán và cho thuê đã được kiểm duyệt</small></span>
                  </div>
                ) : (
                  <MapFilterSelect
                    label={isFoodMode ? 'Loại ăn uống' : 'Danh mục'}
                    mobileTiles={mobileV10}
                    value={category}
                    searchable={!isFoodMode}
                    searchPlaceholder="Tìm danh mục..."
                    options={isFoodMode
                      ? [
                          { value: 'all', label: 'Tất cả ăn uống' },
                          { value: 'an-uong', label: 'Quán ăn' },
                          { value: 'cafe', label: 'Cafe' }
                        ]
                      : [
                          { value: 'all', label: 'Tất cả danh mục' },
                          ...categories.map((item) => ({
                            value: item.slug,
                            label: item.name
                          }))
                        ]}
                    onChange={handleCategoryChange}
                  />
                )}

                {isHousingMode && (
                  <div className="hm-map-housing-filters">
                    {mobileV10 && <>
                      <section className="hm-mobile-filter-section hm-mobile-housing-transactions">
                        <h3>Giao dịch</h3>
                        <div role="group" aria-label="Giao dịch" className="hm-mobile-transaction-grid">
                          {[['','Tất cả tin',Layers],['SALE','Cần bán',House],['RENT','Cho thuê',Building2]].map(([value,label,Icon])=><button key={label} type="button"
                            aria-pressed={housingListingType===value} onClick={()=>{if(housingListingType!==value)handleHousingFilterChange('listingType',value);}}>
                            <Icon size={18} aria-hidden="true"/>{label}
                          </button>)}
                        </div>
                      </section>
                      <MobileHousingPrice sale={housingListingType==='SALE'}
                        min={housingListingType==='SALE'?housingMinPrice:housingMinRent}
                        max={housingListingType==='SALE'?housingMaxPrice:housingMaxRent}
                        onChange={handleHousingPriceRange}/>
                      <h3 className="hm-mobile-housing-details-title">Đặc điểm bất động sản</h3>
                    </>}
                    <div className="hm-filter-popover-grid housing-grid">
                      {!mobileV10 && (
                      <MapFilterSelect
                        label="Giao dịch"
                        value={housingListingType}
                        options={[{ value: '', label: 'Tất cả tin' }, { value: 'SALE', label: 'Cần bán' }, { value: 'RENT', label: 'Cho thuê' }]}
                        onChange={(value) => handleHousingFilterChange('listingType', value)}
                      />
                      )}
                      <MapFilterSelect label="Nguồn dữ liệu" value={housingSource}
                        options={[{value:'',label:'Tất cả nguồn'},{value:'trohoalac',label:'TRỌ HÒA LẠC'},{value:'native',label:'Nguồn HOLA khác'}]}
                        onChange={value=>handleHousingFilterChange('source',value)}/>
                      {housingListingType!=='SALE'&&housingSource!=='native'&&<>
                        <MapFilterSelect label="Hình thức thuê" value={housingOfferKind}
                          options={[{value:'',label:'Mọi hình thức'},{value:'rent',label:'Thuê phòng'},{value:'transfer',label:'Nhượng phòng'},{value:'roommate',label:'Ở ghép'},{value:'bed',label:'Giường/chỗ ở'}]}
                          onChange={value=>handleHousingFilterChange('offerKind',value)}/>
                        <label className="hm-hm9-room-type">Loại phòng TRỌ HÒA LẠC
                          <input key={housingRoomType} defaultValue={housingRoomType} maxLength={100} placeholder="Ví dụ: Khép kín"
                            onBlur={e=>{const v=e.target.value.trim();if(v!==housingRoomType)handleHousingFilterChange('roomType',v||null);}}
                            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
                        </label>
                      </>}
                      {housingListingType!=='SALE'&&<MapFilterSelect label="Số phòng còn tối thiểu" value={housingMinAvailableRooms}
                        options={[{value:'',label:'Không giới hạn'},...['1','2','3','5','10'].map(value=>({value,label:'≥ '+value+' phòng'}))]}
                        onChange={value=>handleHousingFilterChange('minAvailableRooms',value)}/>}
                      <MapFilterSelect
                        label="Loại bất động sản"
                        value={housingSubtype==='ROOM'&&(!housingPropertyType||housingPropertyType==='HOUSE')?'ROOM':housingPropertyType}
                        options={[
                          { value: '', label: 'Mọi loại hình' },
                          { value: 'LAND', label: 'Đất' },
                          { value: 'HOUSE', label: 'Nhà (tất cả)' },
                          { value: 'ROOM', label: ROOM_LABEL },
                          { value: 'APARTMENT', label: 'Chung cư' },
                          { value: 'VILLA', label: 'Biệt thự' },
                          { value: 'COMMERCIAL', label: 'Mặt bằng thương mại' },
                          { value: 'OTHER', label: 'Loại khác' }
                        ]}
                        onChange={(value) => handleHousingFilterChange('propertyType', value)}
                      />
                      {housingSubtype!=='ROOM'&&<MapFilterSelect label="Loại hình chi tiết" value={housingSubtype}
                        options={[{value:'',label:'Mọi loại chi tiết'},...SUBTYPES.filter(x=>(!housingPropertyType||x[2]===housingPropertyType)&&x[0]!=='ROOM').map(([value,label])=>({value,label}))]}
                        onChange={value=>handleHousingFilterChange('subtype',value)}/>}
                      <MapFilterSelect label="Nội thất" value={housingFurnishing}
                        options={[{value:'',label:'Mọi mức nội thất'},...FURNISHINGS.map(([value,label])=>({value,label}))]}
                        onChange={value=>handleHousingFilterChange('furnishing',value)}/>
                      <MapFilterSelect
                        label="Diện tích từ"
                        value={housingMinArea}
                        options={[
                          { value: '', label: 'Không giới hạn' },
                          { value: '20', label: '20 m²' },
                          { value: '40', label: '40 m²' },
                          { value: '60', label: '60 m²' },
                          { value: '100', label: '100 m²' },
                          { value: '200', label: '200 m²' }
                        ]}
                        onChange={(value) => handleHousingFilterChange('minArea', value)}
                      />
                      <MapFilterSelect
                        label="Diện tích tối đa"
                        value={housingMaxArea}
                        options={[
                          { value: '', label: 'Không giới hạn' },
                          { value: '50', label: '50 m²' },
                          { value: '100', label: '100 m²' },
                          { value: '200', label: '200 m²' },
                          { value: '500', label: '500 m²' },
                          { value: '1000', label: '1.000 m²' }
                        ]}
                        onChange={(value) => handleHousingFilterChange('maxArea', value)}
                      />
                      {!mobileV10 && (housingListingType === 'SALE' ? (
                        <>
                          <MapFilterSelect
                            label="Giá bán từ"
                            value={housingMinPrice}
                            options={[
                              { value: '', label: 'Không giới hạn' },
                              { value: '1000000000', label: '1 tỷ' },
                              { value: '2000000000', label: '2 tỷ' },
                              { value: '3000000000', label: '3 tỷ' },
                              { value: '5000000000', label: '5 tỷ' }
                            ]}
                            onChange={(value) => handleHousingFilterChange('minPrice', value)}
                          />
                          <MapFilterSelect
                            label="Giá bán tối đa"
                            value={housingMaxPrice}
                            options={[
                              { value: '', label: 'Không giới hạn' },
                              { value: '2000000000', label: '2 tỷ' },
                              { value: '3000000000', label: '3 tỷ' },
                              { value: '5000000000', label: '5 tỷ' },
                              { value: '10000000000', label: '10 tỷ' }
                            ]}
                            onChange={(value) => handleHousingFilterChange('maxPrice', value)}
                          />
                        </>
                      ) : (
                        <>
                          <MapFilterSelect
                            label="Giá từ"
                            value={housingMinRent}
                            options={[
                              { value: '', label: 'Không giới hạn' },
                              { value: '1000000', label: '1 triệu' },
                              { value: '1500000', label: '1,5 triệu' },
                              { value: '2000000', label: '2 triệu' },
                              { value: '2500000', label: '2,5 triệu' },
                              { value: '3000000', label: '3 triệu' }
                            ]}
                            onChange={(value) => handleHousingFilterChange('minRent', value)}
                          />
                          <MapFilterSelect
                            label="Giá tối đa"
                            value={housingMaxRent}
                            options={[
                              { value: '', label: 'Không giới hạn' },
                              { value: '1500000', label: '1,5 triệu' },
                              { value: '2000000', label: '2 triệu' },
                              { value: '2500000', label: '2,5 triệu' },
                              { value: '3000000', label: '3 triệu' },
                              { value: '4000000', label: '4 triệu' },
                              { value: '5000000', label: '5 triệu' }
                            ]}
                            onChange={(value) => handleHousingFilterChange('maxRent', value)}
                          />
                        </>
                      ))}
                      <MapFilterSelect
                        label="Tới ĐH FPT"
                        value={housingMaxDistanceFpt}
                        options={[
                          { value: '', label: 'Mọi khoảng cách' },
                          { value: '1000', label: '≤ 1 km' },
                          { value: '2000', label: '≤ 2 km' },
                          { value: '3000', label: '≤ 3 km' },
                          { value: '5000', label: '≤ 5 km' },
                          { value: '10000', label: '≤ 10 km' }
                        ]}
                        onChange={(value) => handleHousingFilterChange('maxDistanceFpt', value)}
                      />
                      {housingListingType !== 'SALE' && <MapFilterSelect
                        label="Tình trạng"
                        value={housingAvailability}
                        options={[
                          { value: '', label: 'Tất cả' },
                          { value: 'AVAILABLE', label: 'Còn phòng' },
                          { value: 'LIMITED', label: 'Sắp hết' },
                          { value: 'FULL', label: 'Hết phòng' },
                          { value: 'UNKNOWN', label: 'Chưa xác nhận' }
                        ]}
                        onChange={(value) => handleHousingFilterChange('availability', value)}
                      />}
                    </div>

                    {housingListingType !== 'SALE' && <div className="hm-map-housing-toggles">
                      {[
                        ['partnerOnly', 'HOLA Partner', housingPartnerOnly],
                        ['privateBathroom', 'Khép kín', housingPrivateBathroom],
                        ['parking', 'Chỗ để xe', housingParking]
                      ].map(([key, label, checked]) => (
                        <label key={key}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => handleHousingFilterChange(key, event.target.checked ? 'true' : null)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>}
                  </div>
                )}

                <div className="hm-filter-popover-grid">
                  <MapFilterSelect
                    label="Đánh giá"
                    mobileTiles={mobileV10 && !isHousingMode}
                    value={minRating}
                    options={[
                      { value: '', label: 'Mọi đánh giá' },
                      { value: '4', label: '★ 4.0+' },
                      { value: '4.5', label: '★ 4.5+' }
                    ]}
                    onChange={handleRatingChange}
                  />

                  <MapFilterSelect
                    label="Sắp xếp"
                    mobileTiles={mobileV10 && !isHousingMode}
                    value={sortMode}
                    options={[
                      { value: 'relevant', label: 'Phù hợp' },
                      ...(isHousingMode
                        ? [
                            { value: 'rent-asc', label: 'Giá thuê thấp trước' },
                            { value: 'rent-desc', label: 'Giá thuê cao trước' },
                            { value: 'price-asc', label: 'Giá bán thấp trước' },
                            { value: 'price-desc', label: 'Giá bán cao trước' },
                            { value: 'fpt-distance', label: 'Gần ĐH FPT trước' }
                          ]
                        : []),
                      { value: 'nearest', label: 'Gần vị trí tôi', disabled: !userLocation },
                      { value: 'rating', label: 'Đánh giá cao' },
                      { value: 'recent', label: 'Mới cập nhật' }
                    ]}
                    onChange={handleSortChange}
                  />
                </div>

                <div className="hm-filter-popover-footer">
                  <span>
                    {advancedFilterCount
                      ? advancedFilterCount + ' bộ lọc nâng cao đang bật'
                      : 'Chưa có bộ lọc nâng cao'}
                  </span>
                  {(mobileV10 || advancedFilterCount > 0) && (
                    <button
                      type="button"
                      className={mobileV10 ? 'hm-mobile-filter-reset' : undefined}
                      disabled={!advancedFilterCount}
                      onClick={() => {
                        clearAdvancedFilters();
                        if (!mobileV10) setFilterMenuOpen(false);
                      }}
                    >
                      Đặt lại
                    </button>
                  )}
                  <button type="button" className="hm-filter-results-button"
                    onClick={() => {
                      setFilterMenuOpen(false);
                      setSidebarTab('places');
                      setLeftOpen(true);
                      setMobileSheetLevel('half');
                    }}>
                    Xem kết quả
                  </button>
                </div>
              </div>
              </MobileFilterSurface>
            )}
          </div>

          <button
            className="hm-report-status"
            type="button"
            onClick={openRoadStatusReport}
            title="Báo ngập, đường cấm hoặc sự cố"
            aria-label="Báo ngập, đường cấm hoặc sự cố"
            aria-haspopup={mobileV10 ? 'dialog' : undefined}
            aria-expanded={mobileV10 ? reportOpen : undefined}
            aria-controls={reportOpen ? 'hm-road-report-panel' : undefined}
          >
            <TriangleAlert size={16} />
            <span>Báo tình trạng</span>
          </button>

          <button
            type="button"
            className={leftOpen ? 'hm-quick-filter active hm-mobile-list-toggle' : 'hm-quick-filter hm-mobile-list-toggle'}
            onClick={toggleDiscoveryPanel}
            aria-expanded={leftOpen}
            aria-controls="hm-place-list-panel"
            aria-label={leftOpen ? 'Ẩn danh sách địa điểm' : 'Mở danh sách địa điểm'}
            title={leftOpen ? 'Ẩn danh sách địa điểm' : 'Mở danh sách địa điểm'}
          >
            <PanelLeftOpen size={14} />
            <span>{leftOpen ? 'Ẩn danh sách' : 'Danh sách'}</span>
          </button>
          {mobileV10 && (
            <>
              <Link className={'hm-mobile-mode-chip' + (isHousingMode ? ' active' : '')} to={mapModeHref('housing','bat-dong-san')} aria-label="Bản đồ bất động sản"><House size={16} /> Nhà đất</Link>
              <Link className={'hm-mobile-mode-chip' + (isFoodMode && category !== 'cafe' ? ' active' : '')} to={mapModeHref('food','an-uong')}><UtensilsCrossed size={16} /> Quán ăn</Link>
              <Link className={'hm-mobile-mode-chip' + (isFoodMode && category === 'cafe' ? ' active' : '')} to={mapModeHref('food','cafe')}><Coffee size={16} /> Cafe</Link>
            </>
          )}
        </div>

        <Link
          className="hm-add-place"
          to={isHousingMode || category === 'bat-dong-san' ? housingSubmissionLink : '/contribute'}
          target={officialEmbed ? '_blank' : undefined} rel={officialEmbed ? 'noopener noreferrer' : undefined}
          title={isHousingMode || category === 'bat-dong-san' ? 'Gửi tin bất động sản chờ duyệt' : 'Thêm địa điểm'}
        >
          <Plus size={17} />
          <span>{isHousingMode || category === 'bat-dong-san' ? 'Đăng tin BĐS' : 'Thêm địa điểm'}</span>
        </Link>
      </header>

      {selectedStatusFeature && !routeDestination && (
        <aside className="hm-live-status-card">
          <button
            className="hm-live-status-close"
            type="button"
            onClick={() => setSelectedStatusFeature(null)}
            aria-label="Đóng thông tin tình trạng"
          >
            <X size={16} />
          </button>
          <span className="hm-live-status-kicker">
            {selectedStatusFeature.sourceLabel || 'Cộng đồng báo cáo'}
          </span>
          <strong>{selectedStatusFeature.name || 'Tình trạng khu vực'}</strong>
          {selectedStatusFeature.description && <p>{selectedStatusFeature.description}</p>}
          <div className="hm-live-status-meta">
            <span>
              {selectedStatusFeature.verificationStatus === 'VERIFIED'
                ? '✓ Đã xác minh'
                : 'Đang chờ xác minh'}
            </span>
            <span>
              {Number(selectedStatusFeature.activeConfirmations || 0)} vẫn còn ·{' '}
              {Number(selectedStatusFeature.resolvedConfirmations || 0)} đã hết
            </span>
          </div>
          <div className="hm-live-status-actions">
            <button
              type="button"
              disabled={statusConfirming}
              onClick={() => confirmSelectedStatus('STILL_ACTIVE')}
            >
              Vẫn còn
            </button>
            <button
              type="button"
              disabled={statusConfirming}
              onClick={() => confirmSelectedStatus('RESOLVED')}
            >
              Đã hết
            </button>
          </div>
        </aside>
      )}

      {reportOpen && (
        <RoadReportSurface mobile={mobileV10} onClose={() => setReportOpen(false)}>
          <form
            id="hm-road-report-panel"
            className="hm-status-modal"
            role={mobileV10 ? 'dialog' : undefined}
            aria-modal={mobileV10 || undefined}
            aria-labelledby="hm-road-report-title"
            onSubmit={submitRoadStatusReport}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="hm-status-modal-head">
              <div>
                <span>HOLA MAPS LIVE</span>
                <h2 id="hm-road-report-title">Báo tình trạng khu vực</h2>
              </div>
              <button type="button" onClick={() => setReportOpen(false)} aria-label="Đóng">
                <X size={mobileV10 ? 23 : 18} />
              </button>
            </div>

            <div className="hm-status-form-body" style={mobileV10 ? undefined : { display: 'contents' }}>
            {!user ? (
              <div className="hm-status-login">
                <TriangleAlert size={22} />
                <b>Cần đăng nhập để gửi báo cáo</b>
                <p>Đăng nhập giúp hạn chế spam và xây dựng điểm tin cậy cho cộng đồng.</p>
                <Link to="/login" target={officialEmbed ? '_blank' : undefined} rel={officialEmbed ? 'noopener noreferrer' : undefined} onClick={() => setReportOpen(false)}>Đăng nhập</Link>
              </div>
            ) : (
              <>
                <label>
                  Loại tình trạng
                  <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
                    <option value="REPORT_FLOOD">🌊 Đường / khu vực ngập</option>
                    <option value="REPORT_ROAD_CLOSURE">🚧 Đường cấm / không đi được</option>
                    <option value="REPORT_ALERT">⚠️ Sự cố / cảnh báo khác</option>
                  </select>
                </label>

                <label>
                  Mức độ
                  <select value={reportSeverity} onChange={(event) => setReportSeverity(event.target.value)}>
                    <option value="LOW">Thấp</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="HIGH">Cao</option>
                    <option value="CRITICAL">Nghiêm trọng</option>
                  </select>
                </label>

                <label>
                  Mô tả thực tế
                  <textarea
                    rows="3"
                    maxLength="500"
                    value={reportReason}
                    onChange={(event) => setReportReason(event.target.value)}
                    placeholder="Ví dụ: nước ngập khoảng 25 cm, xe máy vẫn đi chậm được..."
                  />
                </label>

                <div className="hm-status-location">
                  <div>
                    <span>Vị trí báo cáo</span>
                    <b>
                      {reportLocation
                        ? Number(reportLocation.lat).toFixed(5) + ', ' + Number(reportLocation.lng).toFixed(5)
                        : 'Tâm khu vực đang xem'}
                    </b>
                  </div>
                  <button type="button" onClick={useMyLocationForReport}>
                    <Navigation size={14} /> Dùng vị trí của tôi
                  </button>
                </div>

                <label className="hm-status-photo">
                  Ảnh minh chứng <small>(không bắt buộc)</small>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => setReportPhotos(Array.from(event.target.files || []))}
                  />
                  {!!reportPhotos.length && <span>{reportPhotos.length} ảnh đã chọn</span>}
                </label>

                <p className="hm-status-expiry-note">
                  Báo cáo sẽ tự hết hạn theo loại và mức độ nếu cộng đồng không còn xác nhận.
                </p>

              </>
            )}
            </div>
            {user && (
              <div className="hm-status-form-footer" style={mobileV10 ? undefined : { display: 'contents' }}>
                <button className="hm-status-submit" type="submit" disabled={reportSubmitting}>
                  <TriangleAlert size={18} />
                  {reportSubmitting ? 'Đang gửi...' : 'Gửi báo cáo cộng đồng'}
                </button>
              </div>
            )}
          </form>
        </RoadReportSurface>
      )}

      {leftOpen && (
        <button
          className={'hm-mobile-panel-backdrop sheet-' + mobileSheetLevel}
          type="button"
          aria-label="Đóng danh sách địa điểm"
          onClick={() => setLeftOpen(false)}
        />
      )}

      <aside
        id="hm-place-list-panel"
        aria-label="Danh sách địa điểm"
        className={
          (leftOpen ? 'hm-left-panel open ' : 'hm-left-panel ') +
          'sheet-' + mobileSheetLevel + ' hm-sidebar-v6'
        }
      >
        <button
          type="button"
          className="hm-sheet-drag-handle"
          onPointerDown={startSheetDrag}
          onPointerUp={finishSheetDrag}
          onPointerCancel={() => {
            sheetDragRef.current = null;
            sheetDragMovedRef.current = false;
          }}
          onClick={cycleSheetLevel}
          aria-label={'Thay đổi độ cao danh sách: ' + mobileSheetLevel}
          title="Kéo lên hoặc xuống để đổi độ cao"
        >
          <span />
        </button>
        <div className="hm-panel-heading">
          <div>
            <span>{isHousingMode ? 'HOLA HOUSING' : isFoodMode ? 'HOLA FOOD' : 'KHÁM PHÁ HÒA LẠC'}</span>
            <h1>{isHousingMode ? 'Bất động sản trên bản đồ' : isFoodMode ? 'Ăn uống trên bản đồ' : 'Bản đồ Hòa Lạc'}</h1>
          </div>
          <button
            type="button"
            onClick={() => setLeftOpen(false)}
            aria-label="Chuyển về bản đồ"
            title="Chuyển về bản đồ"
          >
            <X size={17} />
          </button>
        </div>

        <nav className="hm-sidebar-tabs" aria-label="Nội dung bản đồ">
          {[
            { id: 'places', label: 'Địa điểm', Icon: MapPin },
            { id: 'tools', label: 'Công cụ', Icon: SlidersHorizontal },
            { id: 'layers', label: 'Lớp bản đồ', Icon: Layers }
          ].map(({ id, label, Icon }) => (
            <button key={id} type="button" className={sidebarTab === id ? 'active' : ''}
              aria-pressed={mobileV10 && id === 'layers' ? undefined : sidebarTab === id}
              aria-haspopup={mobileV10 && id === 'layers' ? 'dialog' : undefined}
              aria-controls={mobileV10 && id === 'layers' ? (mobileLayersOpen ? 'hm-mobile-layers-panel' : undefined) : 'hm-sidebar-' + id}
              onClick={() => chooseSidebarTab(id)}>
              <Icon size={16} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </nav>
        <section id="hm-sidebar-tools" className="hm-sidebar-tools hm-sidebar-pane"
          aria-label="Công cụ bản đồ" hidden={sidebarTab !== 'tools'}>
          <div className="hm-sidebar-intro">
            {mobileV10 && <span className="hm-mobile-tool-intro-icon"><Sparkles size={22} aria-hidden="true"/></span>}
            <div><strong>Khám phá thông minh</strong><p>Chọn công cụ phù hợp với nhu cầu của bạn.</p></div>
          </div>
          {marketGrid&&<button type="button" className="hm-sidebar-draw-button" onClick={()=>setMarketGrid(null)}>Tắt lớp lưới giá</button>}
          {isHousingMode && (
          <HousingIntelligencePanel
            user={user}
            places={sidebarPlaces}
            currentFilters={housingRequestParams({ includeQuery: true })}
            viewport={viewport}
            onMarketGridChange={setMarketGrid}
            onApplySavedSearch={applySavedHousingFilters}
          />
        )}

        {isHousingMode&&(!inEmbed||officialEmbed)&&<div className="hm-spatial-panel hm-sidebar-area-tool">
          <button className="hm-sidebar-draw-button" type="button" onClick={()=>{clearHousingArea();setAreaDrawing(true);setLeftOpen(false);}}><MapIcon size={18}/> Vẽ vùng tìm bất động sản <ChevronRight size={16}/></button>
          <HousingAreaResults result={areaResult} onClear={clearHousingArea}/>
        </div>}
        {(!inEmbed||officialEmbed)&&<AreaProfile viewport={viewport} mobile={mobileV10}/>}
        {(!inEmbed||officialEmbed)&&<LocalActivityFeed mapData={mapData} viewport={viewport} mobile={mobileV10}/>}
        {(!inEmbed||officialEmbed) && <MapSavedViews activeLayers={activeLayers} validLayers={LAYERS.map(x=>x.type)} onRestoreLayers={setActiveLayers} mobile={mobileV10}/>}
        <TravelTimeDiscovery
          defaultCategory={isHousingMode ? 'bat-dong-san' : isFoodMode ? 'an-uong' : 'all'}
          onChoose={openTravelTimeResult}
          onQuickSearch={(term) => {
            handleQueryChange(term);
            void trackXHubEvent('search_used');
          }}
        />
        </section>

        <section id="hm-sidebar-places" className="hm-panel-section hm-place-results hm-sidebar-pane"
          aria-label="Kết quả địa điểm" hidden={sidebarTab !== 'places'}>
        {isHousingMode && (
          <Link className="hm-housing-publish-link" to={housingSubmissionLink} target={officialEmbed ? '_blank' : undefined} rel={officialEmbed ? 'noopener noreferrer' : undefined}>
            <Plus size={16} />
            <span>Đăng bán hoặc cho thuê bất động sản</span>
            <ChevronRight size={16} />
          </Link>
        )}
          {(!inEmbed||officialEmbed) && <div className="hm-sidebar-quick-actions" aria-label="Bộ lọc nhanh">
            {isHousingMode?<><button type="button" aria-pressed={housingListingType==='RENT'} onClick={()=>handleHousingFilterChange('listingType',housingListingType==='RENT'?null:'RENT')}>Cho thuê</button>
              <button type="button" aria-pressed={housingListingType==='SALE'} onClick={()=>handleHousingFilterChange('listingType',housingListingType==='SALE'?null:'SALE')}>Cần bán</button>
              {housingListingType!=='SALE'&&<button type="button" aria-pressed={housingAvailableOnly} onClick={()=>handleHousingFilterChange('availableOnly',housingAvailableOnly?null:'true')}>Còn phòng</button>}
              <button type="button" onClick={()=>{chooseSidebarTab('tools');setLeftOpen(true);}}>Tìm trong vùng</button></>:isFoodMode?<><button type="button" aria-pressed={category==='an-uong'} onClick={()=>handleCategoryChange(category==='an-uong'?'all':'an-uong')}>Quán ăn</button><button type="button" aria-pressed={category==='cafe'} onClick={()=>handleCategoryChange(category==='cafe'?'all':'cafe')}>Cà phê</button><button type="button" aria-pressed={openNow} onClick={handleOpenNowToggle}>Đang mở</button></>:<button type="button" onClick={()=>{chooseSidebarTab('tools');setLeftOpen(true);}}>Khám phá khu vực</button>}
          </div>}
          <div className="hm-section-title">
            <span>
              {query.trim()
                ? 'KẾT QUẢ TÌM KIẾM'
                : isHousingMode
                  ? 'BẤT ĐỘNG SẢN'
                  : isFoodMode
                    ? 'ĂN UỐNG'
                    : placeScope === 'near-me'
                  ? 'GẦN VỊ TRÍ CỦA BẠN'
                  : placeScope === 'nearby'
                    ? 'ĐỊA ĐIỂM LÂN CẬN'
                    : placeScope === 'all'
                    ? 'TẤT CẢ ĐỊA ĐIỂM'
                    : 'ĐỊA ĐIỂM ĐÃ TẢI'}
            </span>
            <b>
              {visibleSidebarPlaces.length}
              {' / '}
              {listPagination.total !== null && listPagination.total !== undefined
                ? Math.max(Number(listPagination.total) || 0, sidebarPlaces.length)
                : listPagination.hasMore
                  ? Math.max(sidebarPlaces.length, visibleSidebarPlaces.length) + '+'
                  : sidebarPlaces.length}
            </b>
          </div>

          {!query.trim() && placeScope === 'viewport' && filteredPlaces.length > 0 && viewportPlaceCount === 0 && (
            <div className="hm-place-scope-bar">
              <span>Vùng đang xem chưa có địa điểm · vẫn giữ {filteredPlaces.length} địa điểm đã tải</span>
              <button type="button" onClick={showNearbyPlaces}>
                Tìm lân cận
              </button>
            </div>
          )}

          {!query.trim() && placeScope !== 'viewport' && (
            <div className="hm-place-scope-bar">
              <span>
                {placeScope === 'near-me'
                  ? 'Quanh vị trí của bạn' + (nearbyRadius ? ' · ' + Math.round(nearbyRadius / 1000) + ' km' : '')
                  : placeScope === 'nearby'
                    ? 'Quanh khu vực đang xem' + (nearbyRadius ? ' · ' + Math.round(nearbyRadius / 1000) + ' km' : '')
                    : 'Toàn bộ dữ liệu Hola Maps'}
              </span>
              <button type="button" onClick={resetToViewportPlaces}>
                Khu vực đang xem
              </button>
            </div>
          )}

          <div
            className="hm-place-list"
            ref={placeListRef}
            onScroll={handlePlaceListScroll}
          >
            <div
              className="hm-place-list-virtual"
              style={{ height: visibleSidebarPlaces.length * virtualRowHeight }}
            >
              {virtualSidebarRows.map(({ place, index }) => (
              <button
                key={place.id}
                type="button"
                style={{ top: index * virtualRowHeight, height: virtualRowHeight }}
                aria-posinset={index + 1}
                aria-setsize={Math.max(listPagination.total || 0, sidebarPlaces.length)}
                ref={(node) => {
                  const key = String(place.id);
                  if (node) placeRowRefs.current.set(key, node);
                  else placeRowRefs.current.delete(key);
                }}
                aria-pressed={String(selectedId) === String(place.id)}
                className={
                  'hm-place-row hm-place-row-virtual ' +
                  (String(selectedId) === String(place.id)
                    ? 'active'
                    : String(hoveredPlaceId) === String(place.id)
                      ? 'hovered'
                      : '')
                }
                onMouseEnter={() => setHoveredPlaceId(String(place.id))}
                onMouseLeave={() => setHoveredPlaceId(null)}
                onFocus={() => setHoveredPlaceId(String(place.id))}
                onBlur={() => setHoveredPlaceId(null)}
                onClick={() => togglePlaceSelection(place)}
              >
                <span
                  className={
                    'hm-place-thumb ' +
                    (getPlaceListImage(place) ? 'has-image ' : 'icon-fallback ') +
                    getPlaceCategoryVisual(place).tone
                  }
                >
                  {getPlaceListImage(place) ? (
                    <>
                      <img
                        src={getPlaceListImage(place)}
                        alt={place.name ? 'Ảnh ' + place.name : ''}
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                          event.currentTarget.parentElement?.classList.add('image-error');
                        }}
                      />
                      <span className="hm-place-fallback-icon">
                        <PlaceCategoryIcon place={place} size={25} />
                      </span>
                    </>
                  ) : (
                    <PlaceCategoryIcon place={place} size={25} />
                  )}
                </span>
                <span className="hm-place-copy">
                  <span className="hm-place-topline">
                    <small>{isTroListing(place)?'TRỌ HÒA LẠC':place.category || 'Địa điểm'}</small>
                    {place.lastVerifiedAt && (
                      <i className="hm-place-verified-mini"><BadgeCheck size={11} /> Đã xác minh</i>
                    )}
                    {place.isPartner && (
                      <i className="hm-place-partner-mini"><Sparkles size={10} /> Đối tác</i>
                    )}
                  </span>
                  <b>{place.name}</b>
                  <span className="hm-place-inline-meta">
                    <i className={Number(place.rating || 0) > 0 ? 'rating' : 'new-place'}>
                      <Star size={11} fill={Number(place.rating || 0) > 0 ? 'currentColor' : 'none'} />
                      {Number(place.rating || 0) > 0 ? Number(place.rating).toFixed(1) : 'Mới'}
                    </i>
                    {place.openingHours && (() => {
                      const status = formatOpenStatus(place.openingHours);
                      return (
                        <i className={status.known ? (status.open ? 'open' : 'closed') : 'unknown'}>
                          {status.label}
                        </i>
                      );
                    })()}
                    {placeDistanceLabel(place, placeScope) && (
                      <i className="distance">{placeDistanceLabel(place, placeScope)}</i>
                    )}
                  </span>
                  <em>{place.address || 'Hòa Lạc, Hà Nội'}</em>
                  {(isHousingMode || isCommonMode) && place.housing && (
                    <span className="hm-housing-row">
                      <strong>{formatHousingPrice(place.housing)}</strong>
                      {place.housing.areaM2 && <i>{place.housing.areaM2} m²</i>}
                      <i className={'availability ' + String(place.housing.availabilityStatus || 'UNKNOWN').toLowerCase()}>
                        {place.housing.listingType === 'SALE'
                          ? 'Cần bán · ' + realEstatePropertyLabel(place.housing.propertyType)
                          : (isTroListing(place)?troAvailability(place):housingAvailabilityLabel(place.housing.availabilityStatus))}
                      </i>
                      {Number(place.distanceToFptM) > 0 && <i>{formatDistance(place.distanceToFptM)} tới FPT</i>}
                    </span>
                  )}
                </span>
              </button>
              ))}
            </div>

            {!placeScopeLoading && filteredPlaces.length === 0 && !query.trim() && placeScope === 'viewport' && (
              <div className="hm-place-empty">
                <span className="hm-place-empty-icon"><MapPin size={20} /></span>
                <b>Chưa có địa điểm trong vùng này</b>
                <p>Mở rộng phạm vi để tiếp tục khám phá thay vì để danh sách trống.</p>
                <div className="hm-place-empty-actions">
                  <button type="button" onClick={showNearbyPlaces}>
                    <Navigation size={14} />
                    Xem khu vực lân cận
                  </button>
                  <button type="button" onClick={showAllPlaces}>
                    <MapIcon size={14} />
                    Tất cả địa điểm
                  </button>
                </div>
              </div>
            )}

            {!placeScopeLoading && filteredPlaces.length === 0 && !!query.trim() && (
              <div className="hm-place-empty compact">
                <span className="hm-place-empty-icon"><Search size={18} /></span>
                <b>Không tìm thấy “{query.trim()}”</b>
                <p>Thử tên địa điểm, khu vực hoặc từ khóa khác.</p>
                <button className="hm-place-empty-reset" type="button" onClick={() => handleQueryChange('')}>
                  Xóa tìm kiếm
                </button>
              </div>
            )}

            {!placeScopeLoading && filteredPlaces.length === 0 && !query.trim() && placeScope === 'near-me' && (
              <div className="hm-place-empty compact">
                <span className="hm-place-empty-icon"><Navigation size={18} /></span>
                <b>Chưa tìm thấy địa điểm gần bạn</b>
                <p>Thử bỏ bộ lọc “Đang mở” hoặc mở rộng sang tất cả địa điểm.</p>
                <button className="hm-place-empty-reset" type="button" onClick={showAllPlaces}>
                  Xem tất cả địa điểm
                </button>
              </div>
            )}

            {!placeScopeLoading && filteredPlaces.length === 0 && !query.trim() && placeScope === 'nearby' && (
              <div className="hm-place-empty compact">
                <span className="hm-place-empty-icon"><Navigation size={18} /></span>
                <b>Chưa có địa điểm lân cận</b>
                <p>Bạn có thể xem toàn bộ địa điểm đang có trên Hola Maps.</p>
                <button className="hm-place-empty-reset" type="button" onClick={showAllPlaces}>
                  Xem tất cả địa điểm
                </button>
              </div>
            )}

            {!placeScopeLoading && filteredPlaces.length === 0 && !query.trim() && placeScope === 'all' && (
              <div className="hm-place-empty compact">
                <span className="hm-place-empty-icon"><MapPin size={18} /></span>
                <b>Chưa có địa điểm nào</b>
                <p>Hãy là người đầu tiên đóng góp địa điểm cho Hola Maps.</p>
              </div>
            )}

            {placeScopeLoading && (
              <div className="hm-place-scope-loading">
                <span />
                Đang mở rộng phạm vi địa điểm…
              </div>
            )}

            {(sidebarPlaces.length > 0 || listPagination.hasMore) && (
              <div className="hm-place-list-footer">
                <span>
                  Đang hiển thị {visibleSidebarPlaces.length} / {
                    listPagination.total !== null && listPagination.total !== undefined
                      ? Math.max(Number(listPagination.total) || 0, sidebarPlaces.length)
                      : listPagination.hasMore
                        ? Math.max(sidebarPlaces.length, visibleSidebarPlaces.length) + '+'
                        : sidebarPlaces.length
                  } địa điểm
                </span>
                {loadingMorePlaces ? (
                  <small>Đang tải thêm địa điểm…</small>
                ) : listPagination.hasMore ? (
                  <button type="button" onClick={loadMorePlaces}>
                    Tải thêm {PLACE_PAGE_SIZE} địa điểm
                  </button>
                ) : visibleSidebarPlaces.length < sidebarPlaces.length ? (
                  <small>Cuộn xuống để xem các địa điểm đã tải</small>
                ) : (
                  <small>Đã hiển thị hết kết quả hiện có</small>
                )}
              </div>
            )}
          </div>
        </section>

        <section id="hm-sidebar-layers" className="hm-panel-section hm-layer-section expanded hm-sidebar-pane"
          aria-label="Lớp bản đồ" hidden={sidebarTab !== 'layers'}>
          <div className="hm-sidebar-intro hm-sidebar-layer-intro">
            <div><strong>Lớp dữ liệu</strong><p>Bật hoặc tắt lớp hiển thị trên bản đồ.</p></div>
            <span>{activeLayers.length}/{LAYERS.length}</span>
          </div>
            <div className="hm-layer-grid">
              {LAYERS.map(({ type, label, icon: Icon, tone }) => {
                const active = activeLayers.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    className={active ? 'hm-layer-card active ' + tone : 'hm-layer-card ' + tone}
                    aria-pressed={active}
                    onClick={() => toggleLayer(type)}
                  >
                    <span className="hm-layer-icon"><Icon size={17} /></span>
                    <span>
                      <b>{label}</b>
                      <small>{active ? 'Đang hiển thị' : 'Đang ẩn'}</small>
                    </span>
                    <i />
                  </button>
                );
              })}
            </div>
        </section>
      </aside>

      {selectedPlace && !routeDestination && (() => {
        const freshness = getPlaceFreshness(selectedPlace);
        const openStatus = selectedPlace.openingHours
          ? formatOpenStatus(selectedPlace.openingHours)
          : null;
        const selectedDistance = placeDistanceLabel(selectedPlace, placeScope);
        const rating = Number(selectedPlace.rating || 0);
        const hasRating = Number.isFinite(rating) && rating > 0;
        const compactInspector = publicDiscovery;
        const housingInfo = (isHousingMode || compactInspector) ? selectedPlace.housing : null;
        const reviewCount = Math.max(0, Number(selectedPlace.reviews) || 0);

        return (
          <section
            className={['hm-place-inspector discovery-v3', selectedImages.length ? 'has-gallery' : 'no-gallery', compactInspector ? 'hm-inspector-v9' : '', isTroListing(selectedPlace) ? 'hm-inspector-hm9' : '', mobileV10 && inspectorExpanded ? 'hm-inspector-expanded' : ''].filter(Boolean).join(' ')}
            aria-label="Xem nhanh địa điểm"
          >
            {mobileV10 && (
              <button type="button" className="hm-mobile-inspector-handle"
                aria-label={inspectorExpanded ? 'Thu gọn xem nhanh' : 'Mở rộng xem nhanh'}
                aria-expanded={inspectorExpanded}
                onPointerDown={(event) => {
                  inspectorDraggedRef.current = false;
                  inspectorDragRef.current = event.clientY;
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                }}
                onPointerUp={(event) => {
                  const start = inspectorDragRef.current;
                  inspectorDragRef.current = null;
                  if (start == null || Math.abs(event.clientY - start) < 28) return;
                  inspectorDraggedRef.current = true;
                  setInspectorExpanded(event.clientY < start);
                }}
                onPointerCancel={() => {
                  inspectorDragRef.current = null;
                  inspectorDraggedRef.current = false;
                }}
                onClick={() => {
                  if (inspectorDraggedRef.current) { inspectorDraggedRef.current = false; return; }
                  setInspectorExpanded(value => !value);
                }}>
                <span />
              </button>
            )}
            <button
              className="hm-inspector-close"
              type="button"
              onClick={() => {
                setSelectedId(null);
                syncDiscoveryParams({ place: null });
              }}
              aria-label="Đóng địa điểm"
            >
              <X size={17} />
            </button>

            <div className="hm-inspector-hero">
              {selectedImages.length > 0 ? (
                <div className="hm-inspector-gallery">
                  <div
                    className="hm-inspector-gallery-main"
                    onTouchStart={startGallerySwipe}
                    onTouchEnd={endGallerySwipe}
                  >
                    <img
                      src={selectedImages[galleryIndex]}
                      alt={selectedPlace.name + ' · ảnh ' + (galleryIndex + 1)}
                    />
                    {selectedImages.length > 1 && (
                      <>
                        <button className="hm-gallery-arrow prev" type="button" onClick={showPreviousImage} aria-label="Ảnh trước">
                          <ChevronLeft size={18} />
                        </button>
                        <button className="hm-gallery-arrow next" type="button" onClick={showNextImage} aria-label="Ảnh tiếp theo">
                          <ChevronRight size={18} />
                        </button>
                        <span className="hm-gallery-count"><Camera size={13} /> {galleryIndex + 1}/{selectedImages.length}</span>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className={'hm-inspector-fallback ' + getPlaceCategoryVisual(selectedPlace).tone}>
                  <span><PlaceCategoryIcon place={selectedPlace} size={42} /></span>
                  <small>Chưa có ảnh · {selectedPlace.category || 'Địa điểm'}</small>
                </div>
              )}

              <div className="hm-inspector-hero-badges">
                <span className="category"><PlaceCategoryIcon place={selectedPlace} size={13} /> {selectedPlace.category || 'Địa điểm'}</span>
                {freshness.verified && <span className="verified"><BadgeCheck size={13} /> Đã xác minh</span>}
                {selectedPlace.isPartner && <span className="partner"><Sparkles size={12} /> Đối tác</span>}
              </div>
            </div>

            <div className="hm-inspector-body">
              <div className="hm-inspector-heading">
                <h2>{selectedPlace.name}</h2>
                <p><MapPin size={14} /> {selectedPlace.address || 'Hòa Lạc, Hà Nội'}</p>
              </div>

              {isTroListing(selectedPlace)?<div className="hm-inspector-trust"><div>
                <b>TRỌ HÒA LẠC · {troOfferLabel(selectedPlace.offerKind)}</b>
                <small>{selectedPlace.roomType||'Loại phòng chưa cập nhật'} · Dữ liệu từ Trọ Hòa Lạc</small>
              </div></div>:<div className={'hm-inspector-trust ' + freshness.tone}
                title={freshness.verified ? 'Thông tin đã được Hola Maps kiểm tra' : 'Dữ liệu có thể được cộng đồng tiếp tục cập nhật'}>
                {freshness.verified ? <BadgeCheck size={15} /> : <Clock3 size={15} />}
                <div>
                  <b>{freshness.label}</b>
                  <small>{freshness.verified ? 'Thông tin đã được Hola Maps kiểm tra' : 'Dữ liệu có thể được cộng đồng tiếp tục cập nhật'}</small>
                </div>
              </div>}

              {compactInspector ? (
                <div className="hm-inspector-facts" aria-label="Thông tin nhanh">
                  {housingInfo && (
                    <span className="hm-inspector-price">
                      <strong>{formatHousingPrice(housingInfo)}</strong>
                      {Number(housingInfo.areaM2) > 0 && <span> · {housingInfo.areaM2} m²</span>}
                    </span>
                  )}
                  <span className="hm-inspector-rating">
                    {hasRating ? <><Star size={13} fill="currentColor" /><strong>{rating.toFixed(1)}</strong><span>({reviewCount} đánh giá)</span></> : 'Chưa có đánh giá'}
                  </span>
                  {selectedDistance && <span><Navigation size={12} /> {selectedDistance}</span>}
                  {!housingInfo && selectedPlace.priceLevel && selectedPlace.priceLevel !== '—' && (
                    <span>Mức giá: {selectedPlace.priceLevel}</span>
                  )}
                </div>
              ) : (
              <div className="hm-inspector-stats discovery-stats">
                <span>
                  <b className={hasRating ? 'rating-value' : ''}>{hasRating ? '★ ' + rating.toFixed(1) : 'Mới'}</b>
                  <small>{Number(selectedPlace.reviews || 0)} đánh giá</small>
                </span>
                <span>
                  <b>{isHousingMode && selectedPlace.housing
                    ? formatHousingPrice(selectedPlace.housing)
                    : selectedDistance || selectedPlace.priceLevel || '—'}</b>
                  <small>{isHousingMode && selectedPlace.housing
                    ? (selectedPlace.housing.listingType === 'SALE' ? 'Giá bán' : 'Giá thuê')
                    : selectedDistance ? 'Khoảng cách' : 'Mức giá'}</small>
                </span>
                <span>
                  <b>{isHousingMode && selectedPlace.housing?.areaM2
                    ? selectedPlace.housing.areaM2 + ' m²'
                    : selectedImages.length || 0}</b>
                  <small>{isHousingMode && selectedPlace.housing?.areaM2 ? 'Diện tích' : 'Ảnh địa điểm'}</small>
                </span>
              </div>
              )}

              {housingInfo && (
                <div className="hm-inspector-housing">
                  <div className="hm-inspector-housing-head">
                    <span className={'status ' + String(selectedPlace.housing.availabilityStatus || 'UNKNOWN').toLowerCase()}>
                      <House size={14} />
                      {selectedPlace.housing.listingType === 'SALE'
                        ? 'Cần bán · ' + realEstatePropertyLabel(selectedPlace.housing.propertyType)
                        : (isTroListing(selectedPlace)?troAvailability(selectedPlace):housingAvailabilityLabel(selectedPlace.housing.availabilityStatus))}
                      {!isTroListing(selectedPlace)&&selectedPlace.housing.listingType !== 'SALE' && Number(selectedPlace.housing.availableRooms) > 0
                        ? ' · ' + selectedPlace.housing.availableRooms + ' phòng'
                        : ''}
                    </span>
                    {Number(selectedPlace.distanceToFptM) > 0 && (
                      <b>{formatDistance(selectedPlace.distanceToFptM)} tới ĐH FPT</b>
                    )}
                  </div>
                  {!!housingAmenityLabels(selectedPlace.housing).length && (
                    <div className="hm-inspector-housing-amenities">
                      {housingAmenityLabels(selectedPlace.housing).slice(0, 6).map((label) => (
                        <span key={label}>{label}</span>
                      ))}
                    </div>
                  )}
                  <div className="hm-inspector-housing-foot">
                    <span>
                      {isTroListing(selectedPlace)?'Tình trạng do TRỌ HÒA LẠC cung cấp':selectedPlace.housing.lastVerifiedAt
                        ? 'Xác minh ' + formatPlaceAge(selectedPlace.housing.lastVerifiedAt)
                        : 'Chưa xác minh gần đây'}
                    </span>

                  </div>
                </div>
              )}

              {housingInfo && !isTroListing(selectedPlace) && (
                <HousingContactReveal
                  key={selectedPlace.id}
                  placeId={selectedPlace.id}
                  contactName={selectedPlace.housing.contactName}
                  advertiserRole={selectedPlace.housing.advertiserRole}
                  isDemo={String(selectedPlace.slug || '').startsWith('demo-thach-that-2026-')}
                />
              )}

              {openStatus && (
                <div className={openStatus.known ? (openStatus.open ? 'hm-inspector-open open' : 'hm-inspector-open closed') : 'hm-inspector-open'}>
                  <Clock3 size={14} />
                  <b>{openStatus.label}</b>
                  <span>{selectedPlace.openingHours}</span>
                </div>
              )}

              {selectedPlace.description && (
                <p className="hm-inspector-description">{selectedPlace.description}</p>
              )}

              <div className="hm-inspector-actions discovery-actions">
                <button className="primary" type="button" onClick={() => startDirections(selectedPlace)}>
                  <Navigation size={16} /> Chỉ đường
                </button>
                {!isTroListing(selectedPlace)&&<button
                  className={favorite ? 'save active' : 'save'}
                  type="button"
                  onClick={toggleSelectedFavorite}
                  disabled={favoriteBusy}
                >
                  <Heart size={16} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Đã lưu' : 'Lưu'}
                </button>}
                {isTroListing(selectedPlace)?<a className="details" target="_blank" rel="noopener noreferrer" href={troDetailUrl(selectedPlace)}>Xem tại TRỌ HÒA LẠC <ChevronRight size={15}/></a>:inEmbed ? (
                  <a className="details" target="_blank" rel="noopener noreferrer" href={selectedPlace.slug ? '/dia-diem/' + encodeURIComponent(selectedPlace.slug) : '/place/' + selectedPlace.id}>
                    Chi tiết <ChevronRight size={15} />
                  </a>
                ) : (
                <Link className="details" to={selectedPlace.slug ? '/dia-diem/' + encodeURIComponent(selectedPlace.slug) : '/place/' + selectedPlace.id}>
                  Chi tiết <ChevronRight size={15} />
                </Link>
                )}
              </div>
              {isTroListing(selectedPlace)?(()=>{
                const matches=filteredPlaces.filter(p=>troGroupKey(p)===troGroupKey(selectedPlace)&&troDetailUrl(p));
                return matches.length>1?<section className="hm-hm9-facility" aria-label="Các tin cùng cơ sở">
                  <b>{matches.length} tin cùng cơ sở và vị trí</b>
                  <small>Giá và số phòng/chỗ trống theo từng tin, không cộng gộp.</small>
                  {matches.map(p=>{
                    const url=troDetailUrl(p);
                    return <a className="hm-hm9-offer" key={p.id} href={url} target="_blank" rel="noopener noreferrer" aria-label={p.name}>
                      <span className="hm-hm9-offer-name">{p.name}</span>
                      <span className="hm-hm9-offer-meta">{formatHousingPrice(p.housing)} · {troAvailability(p)}</span>
                    </a>;
                  })}
                </section>:null;
              })():<div className="hm-inspector-secondary-actions">
              <button
                type="button"
                className={tripStops.some((stop) => String(stop.id) === String(selectedPlace.id))
                  ? 'hm-trip-add-place added'
                  : 'hm-trip-add-place'}
                onClick={() => {
                  if (tripStops.some((stop) => String(stop.id) === String(selectedPlace.id))) {
                    removeTripStop(selectedPlace.id);
                  } else {
                    addTripStop(selectedPlace);
                  }
                }}
              >
                <Route size={15} />
                {tripStops.some((stop) => String(stop.id) === String(selectedPlace.id))
                  ? 'Đã thêm vào lịch trình · Bỏ khỏi lịch trình'
                  : 'Thêm vào HOLA Trip'}
              </button>
              <button
                type="button"
                className="hm-collection-add-place"
                onClick={() => setCollectionPickerOpen(true)}
              >
                <BookmarkPlus size={15} /> Thêm vào bộ sưu tập
              </button>
              </div>}
            </div>
          </section>
        );
      })()}

      <CollectionPicker
        open={collectionPickerOpen}
        place={selectedPlace}
        onClose={() => setCollectionPickerOpen(false)}
      />

      <TripPlanner
        open={tripPlannerOpen}
        stops={tripStops}
        route={tripRouteData}
        loading={tripLoading}
        error={tripError}
        onClose={() => setTripPlannerOpen(false)}
        onMove={moveTripStop}
        onRemove={removeTripStop}
        onCalculate={calculateTrip}
        onOptimize={() => calculateTrip(true)}
        onShare={shareTrip}
        onClear={clearTrip}
      />

      {routeDestination && !(mobileV10 && (leftOpen || mobileLayersOpen || filterMenuOpen || reportOpen || collectionPickerOpen)) && (
        <aside className="hm-route-panel hm-route-panel-v16" aria-label="Tuyến đường đến địa điểm">
          <div className="hm-route-head">
            <span className="hm-route-icon"><Route size={20} /></span>
            <div>
              <small>HOLA ROUTING</small>
              <h2>{routeDestination.name}</h2>
            </div>
            <button type="button" onClick={clearRoute} aria-label="Đóng chỉ đường"><X size={17} /></button>
          </div>

          {routeLoading && <div className="hm-route-state">Đang tính tuyến đường nội bộ…</div>}
          {routeError && <div className="hm-route-error">{routeError}</div>}

          {routeData && !routeLoading && (
            <>
              <div className="hm-route-metrics">
                <span><Navigation size={16} /><b>{formatDistance(routeData.distanceMeters)}</b><small>Khoảng cách</small></span>
                <span><Clock3 size={16} /><b>{formatDuration(routeData.durationSeconds)}</b><small>Dự kiến</small></span>
              </div>

              {!!routeData.hazards?.length && (
                <div className="hm-route-hazards">
                  <div className="hm-route-hazards-head">
                    <TriangleAlert size={15} />
                    <b>{routeData.hazards.length} cảnh báo trên tuyến</b>
                  </div>
                  {routeData.hazards.slice(0, 4).map((hazard) => (
                    <div className={'hm-route-hazard severity-' + String(hazard.severity || 'INFO').toLowerCase()} key={hazard.id}>
                      <span>{hazard.type === 'FLOOD' ? 'Ngập' : hazard.type === 'ROAD_CLOSURE' ? 'Đường cấm' : 'Cảnh báo'}</span>
                      <b>{hazard.name || hazard.description || 'Cần lưu ý'}</b>
                    </div>
                  ))}
                </div>
              )}

              <RouteNearbyPlaces route={routeData}/>
              <div className="hm-route-actions">
                <a href={googleDirectionsUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={16} /> Mở tiếp bằng Google Maps
                </a>
              </div>
              <details className="hm-route-provider-details">
                <summary>Nguồn chỉ đường</summary>
                <div className="hm-route-source">
                  <span>ENGINE</span><b>{routeData.provider || 'OSRM'}</b>
                  <small>Routing riêng của Hola Maps</small>
                </div>
              </details>
            </>
          )}
        </aside>
      )}

      {!mobileV10 && <div className={
        leftOpen && mobileSheetLevel === 'full'
          ? 'hm-basemap-switcher panel-open'
          : 'hm-basemap-switcher'
      } role="group" aria-label="Nền bản đồ">
        {BASEMAP_OPTIONS.map((option) => {
          const Icon = option.id === 'satellite'
            ? Satellite
            : option.id === 'terrain'
              ? Mountain
              : option.id === 'hybrid'
                ? Layers
                : MapIcon;

          return (
            <button
              key={option.id}
              type="button"
              className={(basemapMode === option.id ? 'active ' : '') + 'basemap-' + option.id}
              onClick={() => setBasemapMode(option.id)}
              title={option.description}
              aria-pressed={basemapMode === option.id}
            >
              <span><Icon size={17} /></span>
              <b>{option.label}</b>
            </button>
          );
        })}
      </div>}

      <div className="hm-map-legend" aria-label="Chú giải bản đồ">
        <span><i className="flood" /> Ngập</span>
        <span><i className="closure" /> Đường cấm</span>
        <span><i className="alert" /> Cảnh báo</span>
        <span><i className="planning" /> Quy hoạch</span>
      </div>
    </main>
  );
}
