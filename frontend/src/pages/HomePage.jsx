import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Building2, Camera, ChevronLeft, ChevronRight, Coffee,
  Heart, Home, Map, MapPin, Plus, Search, Sparkles, Star, Trophy,
  UtensilsCrossed, UsersRound
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import '../home-v14.css';
import { CORE_SERVICE_AREAS, REGION_PRESETS } from '../mapConfig.js';
import { homeCover, selectHomeSections } from '../utils/homeDiscovery.js';
import {
  addFavorite,
  getHomePlaceSections,
  getLeaderboard,
  getMyFavorites,
  removeFavorite
} from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import AdvertisementCarousel from '../components/AdvertisementCarousel.jsx';

const QUICK_LINKS = [
  [Home, 'Bất động sản', 'blue', '/map?vertical=housing&category=bat-dong-san'],
  [UtensilsCrossed, 'Ăn uống', 'orange', '/map?vertical=food'],
  [Coffee, 'Cafe', 'brown', '/map?category=cafe'],
  [Sparkles, 'Trải nghiệm', 'green', '/map?category=trai-nghiem'],
  [Home, 'Homestay', 'purple', '/map?category=homestay'],
  [Building2, 'Villa', 'green', '/map?category=villa'],
  [Camera, 'Check-in', 'blue', '/map?category=check-in'],
  [Map, 'Bản đồ', 'blue', '/map']
];

const CATEGORY_ORDER = [
  'cafe',
  'trai-nghiem',
  'an-uong',
  'homestay',
  'villa',
  'check-in'
];

const CATEGORY_META = {
  cafe: {
    icon: Coffee,
    tone: 'blue',
    description: 'Quán cà phê, góc làm việc và những nơi đáng ngồi lâu.'
  },
  'trai-nghiem': {
    icon: Sparkles,
    tone: 'green',
    description: 'Hoạt động, trải nghiệm địa phương và những điều nên thử.'
  },
  'an-uong': {
    icon: UtensilsCrossed,
    tone: 'orange',
    description: 'Quán ăn, nhà hàng và những món ngon quanh Hòa Lạc.'
  },
  homestay: {
    icon: Home,
    tone: 'purple',
    description: 'Chỗ nghỉ cuối tuần, homestay và không gian thư giãn.'
  },
  villa: {
    icon: Building2,
    tone: 'green',
    description: 'Villa, nhà vườn và lựa chọn nghỉ dưỡng cho nhóm đông.'
  },
  'check-in': {
    icon: Camera,
    tone: 'blue',
    description: 'Điểm ngắm cảnh, chụp ảnh và những góc check-in đẹp.'
  }
};

function categoryMeta(category) {
  return CATEGORY_META[category?.slug] || {
    icon: MapPin,
    tone: 'blue',
    description: 'Những địa điểm đáng khám phá tại Hòa Lạc.'
  };
}

function initials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'HM';
}

function FeaturedPlaceCard({ place, cover, onCoverError, onFavoriteChange, initialFavorite = false }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [favorite, setFavorite] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const detailHref = place.slug ? '/dia-diem/' + encodeURIComponent(place.slug) : '/place/' + place.id;
  const canFavorite = true;
  const reviewCount = Math.max(0, Number(place.reviews || place.ratingCount || 0) || 0);
  const hasCover = Boolean(cover);

  useEffect(() => {
    setFavorite(Boolean(user && canFavorite && initialFavorite));
  }, [user?.id, place.id, canFavorite, initialFavorite]);

  async function toggleFavorite(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!canFavorite) return;
    if (!user) {
      showToast('Đăng nhập để lưu địa điểm.', 'info');
      return;
    }
    if (favoriteBusy) return;

    setFavoriteBusy(true);
    try {
      const data = favorite
        ? await removeFavorite(place.id)
        : await addFavorite(place.id);
      setFavorite(Boolean(data?.favorite));
      onFavoriteChange(place.id, Boolean(data?.favorite));
      showToast(data?.favorite ? 'Đã lưu địa điểm.' : 'Đã bỏ lưu địa điểm.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setFavoriteBusy(false);
    }
  }

  return (
    <article className="hm-home-place" data-place-id={place.id}>
      <div className={'hm-home-cover' + (hasCover ? ' has-photo' : ' no-photo')}>
        <Link className="hm-home-cover-link" to={detailHref} aria-label={'Xem chi tiết ' + (place.name || 'địa điểm')}>
          {hasCover ? (
            <img key={cover} src={cover} alt={place.name || 'Ảnh địa điểm'} loading="lazy" decoding="async" onError={()=>onCoverError(cover)}/>
          ) : (
            <div className="hm-home-no-photo" aria-label="Địa điểm chưa có ảnh thực tế">
              <Camera size={17} aria-hidden="true"/>
              <span>Chưa có ảnh</span>
            </div>
          )}
        </Link>
        <button
          className={favorite ? 'hm-home-favorite active' : 'hm-home-favorite'}
          type="button"
          aria-label={favorite ? 'Bỏ lưu địa điểm' : 'Lưu địa điểm'}
          aria-pressed={favorite}
          onClick={toggleFavorite}
          disabled={favoriteBusy}
        >
          <Heart size={18} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'}/>
        </button>
      </div>
      <div className="hm-home-place-body">
        <Link to={detailHref} className="hm-home-place-name" title={place.name}>{place.name}</Link>
        <div className="hm-home-address"><MapPin size={14} aria-hidden="true"/><span>{place.address || 'Chưa cập nhật địa chỉ'}</span></div>
        <div className="hm-home-place-meta">
          <span className={'hm-home-rating' + (reviewCount ? ' rated' : '')}>
            <Star size={13} aria-hidden="true" fill={reviewCount ? 'currentColor' : 'none'}/>
            {reviewCount > 0 ? <><b>{Number(place.rating || 0).toFixed(1)}</b><span>({reviewCount})</span></> : <span>Chưa đánh giá</span>}
          </span>
          <span className="hm-home-saves" aria-label={Number(place.favoriteCount || 0) + ' lượt lưu'}><Heart size={14} aria-hidden="true"/>{Number(place.favoriteCount || 0)}</span>
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [sectionsFailed, setSectionsFailed] = useState(false);
  const [leadersFailed, setLeadersFailed] = useState(false);
  const [sections, setSections] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [favoriteIds, setFavoriteIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [area,setArea] = useState('');
  const [sort,setSort] = useState('recommended');
  const [mode,setMode] = useState('all');
  const [failedCovers,setFailedCovers] = useState(()=>new Set());
  const [seed,setSeed] = useState(()=>Math.floor(Math.random()*4294967296));
  const [favoritesStatus,setFavoritesStatus] = useState('idle');
  const [nearOrigin,setNearOrigin] = useState(null);
  const [nearStatus,setNearStatus] = useState('');
  const locationRequest = useRef(0);
  useEffect(()=>()=>{locationRequest.current+=1;},[]);

  // Coordinates remain in this component's memory. No automatic permission
  // request, URL parameter, API, analytics or persistent storage is used.
  function changeSort(value) {
    const requestId=++locationRequest.current;
    setNearOrigin(null);
    setNearStatus('');
    setSort(value);
    if(value!=='near')return;
    const fail=()=>{
      if(locationRequest.current!==requestId)return;
      setSort('recommended');
      setNearStatus('Không lấy được vị trí. Đã chuyển về Đề xuất.');
    };
    if(!navigator.geolocation){fail();return;}
    setNearStatus('Đang lấy vị trí…');
    navigator.geolocation.getCurrentPosition(position=>{
      if(locationRequest.current!==requestId)return;
      const {latitude:lat,longitude:lng}=position.coords;
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){fail();return;}
      setNearOrigin({lat,lng});
      setNearStatus('Đã sắp xếp theo khoảng cách trong các gợi ý.');
    },fail,{enableHighAccuracy:false,maximumAge:0,timeout:8000});
  }
  const activeFilters = Boolean(area || mode!=='all' || sort!=='recommended');
  const narrowed = Boolean(area || mode!=='all');
  const region = REGION_PRESETS.find(preset=>preset.label===area)?.id;
  function mapHref(category){
    const params=new URLSearchParams();
    if(category)params.set('category',category);
    if(region)params.set('region',region);
    return '/map'+(params.size?'?'+params.toString():'');
  }

  useEffect(() => {
    let active = true;

    Promise.allSettled([getHomePlaceSections(16), getLeaderboard(3, 'month')])
      .then(([sectionsResult, leaderboardResult]) => {
        if (!active) return;

        setSectionsFailed(sectionsResult.status === 'rejected');
        setLeadersFailed(leaderboardResult.status === 'rejected');
        if (sectionsResult.status === 'fulfilled') {
          setSections(
            Array.isArray(sectionsResult.value?.sections)
              ? sectionsResult.value.sections
              : []
          );
        }

        if (leaderboardResult.status === 'fulfilled') {
          setLeaders(Array.isArray(leaderboardResult.value?.items) ? leaderboardResult.value.items : []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!user) {
      setFavoriteIds(new Set());
      setFavoritesStatus('idle');
      setMode(value=>value==='favorites'?'all':value);
      return () => {
        active = false;
      };
    }

    setFavoritesStatus('loading');
    getMyFavorites()
      .then((data) => {
        if (!active) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setFavoriteIds(new Set(items.map((place) => String(place.id))));
        setFavoritesStatus('ready');
      })
      .catch(() => {
        if (active) {setFavoriteIds(new Set());setFavoritesStatus('error');}
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const displaySections = useMemo(
    ()=>selectHomeSections(sections.filter(section=>CATEGORY_ORDER.includes(section?.category?.slug)),{
      area,sort,mode,favorites:favoriteIds,failed:failedCovers,seed,origin:nearOrigin
    }).sort((a,b)=>CATEGORY_ORDER.indexOf(a.category.slug)-CATEGORY_ORDER.indexOf(b.category.slug)),
    [sections,area,sort,mode,favoriteIds,failedCovers,seed,nearOrigin]
  );
  const matchCount = displaySections.reduce((sum,section)=>sum+section.items.length,0);

  function updateFavorite(id,saved) {
    setFavoriteIds(previous=>{
      const next=new Set(previous);
      if(saved)next.add(String(id));else next.delete(String(id));
      return next;
    });
  }

  function failCover(url) {
    setFailedCovers(previous=>previous.has(url)?previous:new Set([...previous,url]));
  }

  function clearFilters() {
    setArea('');changeSort('recommended');setMode('all');
  }

  const displayLeaders = useMemo(
    () => leaders.slice(0, 3),
    [leaders]
  );

  function scrollCategoryRow(categorySlug, direction) {
    const row = document.getElementById('home-category-' + categorySlug);
    if (!row) return;

    row.scrollBy({
      left: direction * row.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }



  function submitSearch(event) {
    event.preventDefault();
    const needle = query.trim();
    navigate('/map' + (needle ? '?q=' + encodeURIComponent(needle) : ''));
  }

  return (
    <main className="reference-home hm-home-v14">
      <section className="hm-home-welcome" aria-labelledby="hm-home-title">
        <div className="hm-home-intro">
          <span className="hm-home-eyebrow"><MapPin size={16} aria-hidden="true"/> HÒA LẠC & VÙNG LÂN CẬN</span>
          <h1 id="hm-home-title">Khám phá Hòa Lạc</h1>
          <p>Tìm nhà đất, quán ăn và những địa điểm thú vị quanh bạn trên một bản đồ.</p>
          <form className="hm-home-search" onSubmit={submitSearch} role="search" aria-label="Tìm trên HOLA Maps">
            <Search size={21} aria-hidden="true"/>
            <input type="search" value={query} onChange={event=>setQuery(event.target.value)}
              aria-label="Tìm địa điểm ở Hòa Lạc" placeholder="Bạn muốn tìm gì?" maxLength={180} autoComplete="off" enterKeyHint="search"/>
            <button type="submit" aria-label="Tìm trên bản đồ"><ArrowRight size={21} aria-hidden="true"/></button>
          </form>
          <div className="hm-home-hero-actions">
            <Link className="hm-home-primary" to="/map?vertical=housing&category=bat-dong-san"><Home size={18} aria-hidden="true"/> Tìm phòng trọ</Link>
            <Link className="hm-home-secondary" to="/map?vertical=food"><UtensilsCrossed size={18} aria-hidden="true"/> Tìm quán ăn</Link>
          </div>
        </div>
        <nav className="hm-home-quick" aria-label="Danh mục khám phá">
          {QUICK_LINKS.map(([Icon,label,tone,to])=>
            <Link key={label} to={to} className={'hm-home-quick-link '+tone}>
              <span><Icon size={23} aria-hidden="true"/></span><b>{label}</b>
            </Link>
          )}
        </nav>
      </section>

      <AdvertisementCarousel />

      <section className="hm-home-discovery" aria-labelledby="hm-home-discovery-title">
        <div className="hm-home-section-head">
          <div><h2 id="hm-home-discovery-title">Khám phá địa điểm</h2><p>Vuốt ngang để xem thêm trong từng danh mục.</p></div>
          <Link to={mapHref()} className="hm-home-text-link"><Map size={17} aria-hidden="true"/> Bản đồ <ArrowRight size={15} aria-hidden="true"/></Link>
        </div>
        <section className="hm-home-filters" aria-label="Bộ lọc nhanh địa điểm">
          <div className="hm-home-filter-selects">
            <label><span>Khu vực theo địa chỉ</span><select value={area} onChange={e=>setArea(e.target.value)} aria-label="Khu vực">
              <option value="">Tất cả khu vực</option>
              {CORE_SERVICE_AREAS.map(name=><option key={name} value={name}>{name}</option>)}
            </select></label>
            <label><span>Sắp xếp</span><select value={sort} onChange={e=>changeSort(e.target.value)} aria-label="Sắp xếp" aria-describedby="hm-home-location-note">
              <option value="recommended">Đề xuất</option>
              <option value="near">Gần tôi</option>
              <option value="rating">Đánh giá cao</option>
              <option value="recent">Mới cập nhật</option>
              <option value="popular">Lưu nhiều nhất</option>
            </select></label>
          </div>
          <div className="hm-home-filter-chips">
            {[['all','Tất cả'],['photos','Có ảnh'],['verified','Đã xác minh'],['favorites','Yêu thích']].map(([value,label])=>
              <button key={value} type="button" aria-pressed={mode===value} onClick={()=>setMode(value)}>{label}</button>)}
            <button type="button" className="hm-home-refresh-suggestions" onClick={()=>setSeed(value=>(value+2654435761)>>>0)} title="Đổi thứ tự các gợi ý tương đương">Đổi gợi ý</button>
          </div>
          <div id="hm-home-location-note" className="hm-home-filter-foot"><span>Gần tôi chỉ dùng vị trí khi bạn chọn, không gửi tọa độ lên máy chủ.</span></div>
          {nearStatus&&<div role="status" className="hm-home-filter-foot"><span>{nearStatus}</span></div>}
          <div className="hm-home-filter-foot">
            <span aria-live="polite">{loading?'Đang tải gợi ý…':mode==='favorites'&&!user?'Đăng nhập để xem địa điểm đã lưu.':mode==='favorites'&&favoritesStatus==='loading'?'Đang tải danh sách đã lưu…':mode==='favorites'&&favoritesStatus==='error'?'Chưa tải được danh sách đã lưu.':narrowed?matchCount+' kết quả trong các gợi ý':'Lọc trong tối đa 16 gợi ý mỗi danh mục.'}</span>
            {activeFilters&&<button type="button" onClick={clearFilters}>Đặt lại</button>}
          </div>
        </section>
        {loading && !displaySections.length ? (
          <div className="hm-home-loading" role="status" aria-label="Đang tải địa điểm">
            {[0,1].map(index=><div className="hm-home-loading-section" key={index}><div className="hm-home-skeleton-heading"/><div className="hm-home-rail">{[0,1,2,3].map(i=><div className="hm-home-skeleton-card" key={i}/>)}</div></div>)}
          </div>
        ) : displaySections.length ? (
          <div className="hm-home-sections">
            {displaySections.map((section) => {
              const meta = categoryMeta(section.category);
              const CategoryIcon = meta.icon;
              const slug = section.category?.slug || 'other';
              const title = section.category?.name || 'Địa điểm';
              const items = Array.isArray(section.items) ? section.items : [];
              return (
                <section className="hm-home-rail-section" key={slug} aria-labelledby={'hm-home-title-'+slug}>
                  <div className="hm-home-rail-head">
                    <div className="hm-home-rail-title">
                      <span className={'hm-home-rail-icon '+meta.tone}><CategoryIcon size={21} aria-hidden="true"/></span>
                      <div><h3 id={'hm-home-title-'+slug}>{title}</h3><p>{narrowed ? items.length+' gợi ý phù hợp' : Number(section.category?.totalCount || items.length || 0)+' địa điểm'}</p></div>
                    </div>
                    <div className="hm-home-rail-actions">
                      <button type="button" className="hm-home-rail-prev" aria-label={'Lùi danh mục '+title} onClick={()=>scrollCategoryRow(slug,-1)}><ChevronLeft size={19} aria-hidden="true"/></button>
                      <button type="button" className="hm-home-rail-next" aria-label={'Xem thêm danh mục '+title} onClick={()=>scrollCategoryRow(slug,1)}><ChevronRight size={19} aria-hidden="true"/></button>
                      <Link className="hm-home-text-link" to={mapHref(slug)}>Xem tất cả <ArrowRight size={15} aria-hidden="true"/></Link>
                    </div>
                  </div>
                  {items.length ? <div className="hm-home-rail" id={'home-category-'+slug} role="region" aria-label={'Danh sách '+title} tabIndex={0}>
                    {items.map(place=><FeaturedPlaceCard place={place} cover={homeCover(place,failedCovers)} onCoverError={failCover} onFavoriteChange={updateFavorite} initialFavorite={favoriteIds.has(String(place.id))} key={place.id}/>)}
                  </div> : <div className="hm-home-empty"><MapPin size={24} aria-hidden="true"/><b>Chưa có địa điểm trong danh mục này</b><Link to="/contribute">Đóng góp địa điểm</Link></div>}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="hm-home-empty">
            <MapPin size={26} aria-hidden="true"/>
            <b>{sectionsFailed ? 'Chưa tải được địa điểm' : narrowed ? 'Không có gợi ý phù hợp' : 'Chưa có địa điểm theo danh mục'}</b>
            <p>{sectionsFailed ? 'Bạn có thể mở bản đồ hoặc thử tải lại trang.' : narrowed ? 'Thử đổi bộ lọc hoặc tìm trong toàn bộ bản đồ.' : 'Các địa điểm đã duyệt sẽ xuất hiện tại đây.'}</p>
            {mode==='favorites'&&!user?<Link to="/login">Đăng nhập <ArrowRight size={15} aria-hidden="true"/></Link>:<Link to={mapHref()}>Mở bản đồ <ArrowRight size={15} aria-hidden="true"/></Link>}
          </div>
        )}
      </section>

      <section className="hm-home-community" aria-labelledby="hm-home-community-title">
        <div className="hm-home-community-intro">
          <span className="hm-home-eyebrow"><UsersRound size={17} aria-hidden="true"/> HOLA EXPLORER</span>
          <h2 id="hm-home-community-title">Cùng xây dựng bản đồ Hòa Lạc</h2>
          <p>Chia sẻ địa điểm, ảnh thực tế và thông tin hữu ích để nhận điểm sau khi đóng góp được duyệt.</p>
          <div className="hm-home-hero-actions">
            <Link className="hm-home-primary" to="/contribute"><Plus size={18} aria-hidden="true"/> Đóng góp ngay</Link>
            <Link className="hm-home-secondary" to="/cong-tac-vien">Tìm hiểu thêm</Link>
          </div>
          <Link className="hm-home-partner" to="/doi-tac"><Building2 size={22} aria-hidden="true"/><span><b>HOLA Partner</b><small>Dành cho chủ địa điểm và doanh nghiệp</small></span><ChevronRight size={18} aria-hidden="true"/></Link>
        </div>
        <div className="hm-home-leaders">
          <div className="hm-home-leaders-head">
            <div><Trophy size={22} aria-hidden="true"/><h3>Top Explorer</h3></div>
            <Link className="hm-home-text-link" to="/leaderboard">Xếp hạng <ArrowRight size={15} aria-hidden="true"/></Link>
          </div>
          <p className="hm-home-period">Tháng {new Date().getMonth()+1}/{new Date().getFullYear()}</p>
          {loading ? <div className="hm-home-empty" role="status">Đang tải xếp hạng…</div> : !displayLeaders.length ? (
            <div className="hm-home-empty"><Trophy size={24} aria-hidden="true"/><b>{leadersFailed?'Chưa tải được bảng xếp hạng':'Chưa có hoạt động được duyệt'}</b><p>{leadersFailed?'Xem lại tại trang cộng đồng.':'Hãy cùng đóng góp trong tháng này.'}</p></div>
          ) : <div className="hm-home-leader-list">
            {displayLeaders.map((person,index)=><div className="hm-home-leader-row" key={person.id}>
              <span className="hm-home-rank">{index+1}</span><span className="hm-home-avatar" aria-hidden="true">{initials(person.name)}</span>
              <div><b>{person.name}</b><small>{Number(person.placesCount)||0} địa điểm · {Number(person.photosCount)||0} ảnh</small></div>
              <strong>{Number(person.points||0).toLocaleString('vi-VN')}<small>điểm</small></strong>
            </div>)}
          </div>}
        </div>
      </section>
    </main>
  );
}
