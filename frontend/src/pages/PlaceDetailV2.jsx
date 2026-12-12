import {PublicLocalPlaceProfile} from '../components/LocalPlaceProfile.jsx';
import { ROOM_LABEL } from '../lib/propertyDetails.js';
import { PlaceQA } from '../components/CommunityTools.jsx';
import { EventProposalForm } from '../components/ReviewWorkflows.jsx';
import {PublicBusinessCatalog} from '../components/BusinessCatalog.jsx';
import HousingDiscoveryDetails from '../components/HousingDiscoveryDetails.jsx';
import { useEffect, useMemo, useState } from 'react';
import '../place-trust.css';
import '../place-v2-media-reliability.css';
import '../place-detail-v15.css';
import '../place-image-viewer.css';
import PlaceImageViewer from '../components/PlaceImageViewer.jsx';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Globe2,
  Heart,
  Images,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Users
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  addFavorite,
  client,
  confirmPlaceActive,
  createContribution,
  getHousingListing,
  getNearbyPlaces,
  getPlace,
  getPlaceBySlug,
  getPlaceTrust,
  getPlaceMe,
  removeFavorite
} from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import SeoHead from '../components/SeoHead.jsx';
import PlaceContributionPanel from '../components/PlaceContributionPanel.jsx';
import PlaceReviews from '../components/PlaceReviews.jsx';
import HousingNearbyPlaces from '../components/HousingNearbyPlaces.jsx';
import HousingContactReveal from '../components/HousingContactReveal.jsx';
import HousingCostCalculator from '../components/HousingCostCalculator.jsx';
import HousingViewingRequest from '../components/HousingViewingRequest.jsx';
import HousingMetricsChoice from '../components/HousingMetricsChoice.jsx';
import { publicPlaceKey, trackXHubEvent } from '../lib/xhubAnalytics.js';

function uniqueImages(values = []) {
  return Array.from(new Set(values.filter((value) => typeof value === 'string' && value.trim())));
}

function distanceLabel(meters) {
  const value = Number(meters) || 0;
  if (!value) return '';
  return value >= 1000 ? (value / 1000).toFixed(1) + ' km' : Math.round(value) + ' m';
}

function normalizeWebsite(value) {
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : 'https://' + value;
}

function compactDescription(value, fallback) {
  const text = String(value || fallback || '').replace(/\s+/g, ' ').trim();
  return text.length > 165 ? text.slice(0, 162).trimEnd() + '...' : text;
}

function formatHousingMoney(value) {
  if (value === null || value === undefined || value === '') return 'Chưa cập nhật';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'Chưa cập nhật';
  return new Intl.NumberFormat('vi-VN').format(number) + 'đ';
}

function formatHousingRent(value) {
  if (value === null || value === undefined || value === '') return 'Chưa cập nhật';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'Chưa cập nhật';
  if (number >= 1000000) {
    return (number / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu/tháng';
  }
  return formatHousingMoney(number) + '/tháng';
}

function realEstatePropertyLabel(type) {
  return ({ LAND: 'Đất', HOUSE: 'Nhà ở', APARTMENT: 'Căn hộ', VILLA: 'Biệt thự', COMMERCIAL: 'Mặt bằng', OTHER: 'Bất động sản' })[type] || 'Bất động sản';
}

function salePriceLabel(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'Chưa cập nhật';
  if (n >= 1000000000) return (n / 1000000000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ đồng';
  if (n >= 1000000) return (n / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu đồng';
  return formatHousingMoney(n);
}

function housingFreshness(value) {
  if (!value) return 'Chưa có mốc xác minh';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa có mốc xác minh';
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
  if (days === 0) return 'Xác minh hôm nay';
  if (days === 1) return 'Xác minh hôm qua';
  if (days < 30) return 'Xác minh ' + days + ' ngày trước';
  return 'Xác minh ' + date.toLocaleDateString('vi-VN');
}

export default function PlaceDetailV2() {
  const { id, slug } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [place, setPlace] = useState(null);
  const [status, setStatus] = useState('loading');
  const [nearby, setNearby] = useState([]);
  const [haloSpot, setHaloSpot] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [failedImages, setFailedImages] = useState([]);
  const [favorite, setFavorite] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [housingDetail, setHousingDetail] = useState(null);
  const [trustSummary, setTrustSummary] = useState(null);
  const [trustBusy, setTrustBusy] = useState(false);
  const [reportField, setReportField] = useState('');
  const [reportSuggestedValue, setReportSuggestedValue] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setPlace(null);
    setNearby([]);
    setHaloSpot(null);
    setHousingDetail(null);
    setTrustSummary(null);
    setReportField('');
    setReportSuggestedValue('');
    setReportReason('');
    setActiveImage(0);
    setViewerOpen(false);
    setFailedImages([]);
    setFavorite(false);

    (slug ? getPlaceBySlug(slug) : getPlace(id))
      .then((data) => {
        if (!active) return;
        setPlace(data);
        setStatus('ready');
        getPlaceTrust(data.id)
          .then((trust) => { if (active) setTrustSummary(trust); })
          .catch(() => { if (active) setTrustSummary({ loadError: true }); });

        if (Number.isFinite(Number(data?.lat)) && Number.isFinite(Number(data?.lng))) {
          getNearbyPlaces(data.lat, data.lng, 8000)
            .then((response) => {
              if (!active) return;
              const items = Array.isArray(response?.items) ? response.items : [];
              setNearby(items.filter((item) => String(item.id) !== String(data.id)).slice(0, 6));
            })
            .catch(() => {});
        }

        client.get('/halo/v1/places/' + encodeURIComponent(data.id), { params: { limit: 24 } })
          .then((response) => {
            if (active) setHaloSpot(response?.data?.item || null);
          })
          .catch(() => {});

        if (data?.categorySlug === 'bat-dong-san') {
          getHousingListing(data.id)
            .then((response) => {
              if (active) setHousingDetail(response?.item || null);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [id, slug]);

  useEffect(() => {
    let active = true;

    if (!user || !place?.id) {
      setFavorite(false);
      return () => {
        active = false;
      };
    }

    getPlaceMe(place.id)
      .then((data) => {
        if (active) setFavorite(Boolean(data?.favorite));
      })
      .catch(() => {
        if (active) setFavorite(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, place?.id]);

  useEffect(() => {
    if (status === 'ready' && publicPlaceKey(place?.id)) {
      void trackXHubEvent('map_place_view', {
        entityType: 'place', entityKey: String(place.id)
      });
    }
  }, [status, place?.id]);

  const media = useMemo(() => {
    const originals=Array.isArray(place?.images)?place.images:[];
    const cards=Array.isArray(place?.cardImages)?place.cardImages:[];
    const thumbs=Array.isArray(place?.thumbnails)?place.thumbnails:[];
    const slots=Array.from({length:Math.max(originals.length,cards.length,thumbs.length)},(_,i)=>
      uniqueImages([originals[i],cards[i],thumbs[i]]));
    for(const item of (Array.isArray(haloSpot?.media)?haloSpot.media:[]))
      slots.push(uniqueImages([item?.url,item?.thumbnailUrl]));
    return slots.filter(slot=>slot.length);
  }, [place, haloSpot]);
  const images = useMemo(() => uniqueImages(media.map(slot=>slot[0])),[media]);

  // Fall back to the corresponding card/thumbnail if the original fails,
  // then skip only that photo if every variant is unavailable.
  const availableImages = useMemo(
    () => uniqueImages(media.map(slot=>slot.find(url=>!failedImages.includes(url)))),
    [media, failedImages]
  );
  const activeMediaIndex = Math.min(activeImage, Math.max(0, availableImages.length - 1));
  const activeMediaUrl = availableImages[activeMediaIndex] || '';

  function markImageUnavailable(url) {
    if (!url) return;
    setFailedImages((current) => current.includes(url) ? current : [...current, url]);
  }


  if (status === 'loading') {
    return <main className="place-v2-state">Đang tải địa điểm...</main>;
  }

  if (status === 'error' || !place) {
    return (
      <main className="place-v2-state">
        <MapPin size={30} />
        <h1>Không tìm thấy địa điểm</h1>
        <Link to="/map">Quay lại bản đồ</Link>
      </main>
    );
  }

  const rating = Number(place.rating) || 0;
  const reviewCount = Math.max(0, Number(place.reviews ?? place.ratingCount) || 0);
  const hasRating = reviewCount > 0 && rating > 0 && rating <= 5;
  const isHousing = place.categorySlug === 'bat-dong-san';
  const isDemo = String(place.slug || '').startsWith('demo-thach-that-2026-');
  const website = normalizeWebsite(place.website);
  const canonical = 'https://maps.dothihoalac.vn/dia-diem/' + encodeURIComponent(place.slug || place.id);
  const metaDescription = compactDescription(
    place.description,
    `${place.name} tại ${place.address || 'Hòa Lạc'}. Xem vị trí, hình ảnh, đánh giá và chỉ đường trên Hola Maps.`
  );
  const mapsUrl = Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng))
    ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(place.lat + ',' + place.lng)
    : '';

  const placeSchema = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: place.name,
    description: metaDescription,
    url: canonical,
    ...(place.address ? { address: place.address } : {}),
    ...(place.categorySlug !== 'bat-dong-san' && place.phone ? { telephone: place.phone } : {}),
    ...(images.length ? { image: images.slice(0, 4) } : {}),
    ...(Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)) ? {
      geo: {
        '@type': 'GeoCoordinates',
        latitude: Number(place.lat),
        longitude: Number(place.lng)
      }
    } : {}),
    ...(rating > 0 && reviewCount > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: rating,
        reviewCount
      }
    } : {})
  };

  async function toggleFavorite() {
    if (!user) {
      showToast('Đăng nhập để lưu địa điểm này.', 'info');
      return;
    }
    if (favoriteBusy) return;

    setFavoriteBusy(true);
    try {
      const data = favorite
        ? await removeFavorite(place.id)
        : await addFavorite(place.id);
      setFavorite(Boolean(data?.favorite));
      if (!favorite && data?.favorite === true && publicPlaceKey(place.id)) {
        void trackXHubEvent('favorite_added', {
          entityType: 'place', entityKey: String(place.id)
        });
      }
      showToast(data?.favorite ? 'Đã lưu địa điểm.' : 'Đã bỏ lưu địa điểm.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function confirmPlaceStillActive() {
    if (!user) {
      showToast('Đăng nhập để xác nhận địa điểm vẫn đang hoạt động.', 'info');
      return;
    }
    if (trustBusy) return;

    setTrustBusy(true);
    try {
      const trust = await confirmPlaceActive(place.id);
      setTrustSummary(trust);
      showToast('Cảm ơn bạn đã xác nhận tình trạng địa điểm.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setTrustBusy(false);
    }
  }

  function openPlaceReport(field) {
    if (!user) {
      showToast('Đăng nhập để gửi báo cáo về thông tin địa điểm hoặc bất động sản.', 'info');
      return;
    }
    setReportField(field);
    setReportSuggestedValue('');
    setReportReason('');
  }

  async function submitPlaceReport(event) {
    event?.preventDefault?.();
    if (!reportField || !reportReason.trim() || reportBusy) return;

    const isInactiveListingReport = reportField === 'LISTING_INACTIVE';
    const placeField = reportField === 'ADDRESS'
      ? 'address'
      : reportField === 'OPENING_HOURS'
        ? 'openingHours'
        : 'phone';
    const suggestedValue = reportSuggestedValue.trim();
    const placeCorrection = suggestedValue ? { [placeField]: suggestedValue } : undefined;

    setReportBusy(true);
    try {
      await createContribution(isInactiveListingReport
        ? {
            type: 'REPORT_CLOSED',
            placeId: place.id,
            reason: reportReason.trim()
          }
        : {
            type: 'REPORT_WRONG_INFO',
            placeId: place.id,
            fieldKey: reportField,
            suggestedValue: suggestedValue || undefined,
            place: placeCorrection,
            reason: reportReason.trim()
          });
      showToast('Đã gửi báo cáo. Thông tin sẽ được HOLA kiểm tra trước khi cập nhật.', 'success');
      setReportField('');
      setReportSuggestedValue('');
      setReportReason('');
      getPlaceTrust(place.id).then(setTrustSummary).catch(() => {});
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setReportBusy(false);
    }
  }

  async function sharePlace() {
    const shareData = {
      title: place.name + ' | Hola Maps',
      text: `${place.name}${place.address ? ' · ' + place.address : ''}`,
      url: canonical
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(canonical);
        showToast('Đã sao chép link địa điểm.', 'success');
        return;
      }
      showToast('Bạn có thể sao chép đường dẫn trên thanh địa chỉ để chia sẻ.', 'info');
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Chưa thể chia sẻ địa điểm lúc này.', 'error');
    }
  }

  const placeInfo = (
      <div className="place-v2-grid">
        <section className="place-v2-card place-v2-about">
          <div className="place-v2-section-title"><Sparkles size={19} /><h2>Về địa điểm này</h2></div>
          <p>{place.description || 'Địa điểm này chưa có mô tả chi tiết. Bạn có thể đóng góp thêm thông tin để Hola Maps hữu ích hơn cho cộng đồng Hòa Lạc.'}</p>
          <div className="place-v2-contact-list">
            {place.categorySlug !== 'bat-dong-san' && place.phone && <a href={'tel:' + place.phone}><Phone size={17} /> {place.phone}</a>}
            {website && <a href={website} target="_blank" rel="noreferrer"><Globe2 size={17} /><span>{place.website}</span><ExternalLink size={14} /></a>}
          </div>
        </section>

        <section className="place-v2-card place-v2-local">
          <div className="place-v2-section-title"><MapPin size={19} /><h2>Thông tin địa phương</h2></div>
          <p><strong>Danh mục:</strong> {place.category || 'Địa điểm'}</p>
          <p><strong>Địa chỉ:</strong> {place.address || 'Chưa cập nhật'}</p>
          <p><strong>Tọa độ:</strong> {Number(place.lat).toFixed(5)}, {Number(place.lng).toFixed(5)}</p>
          {mapsUrl && <a className="place-v2-inline-action" href={mapsUrl} target="_blank" rel="noreferrer"
            onClick={() => publicPlaceKey(place.id) && void trackXHubEvent(
              'map_directions_click', { entityType: 'place', entityKey: String(place.id) }
            )}><Navigation size={16} /> Mở chỉ đường</a>}
        </section>
      </div>
  );

  return (
    <main className="place-v2-page place-v2-refresh">
      <SeoHead
        title={place.name}
        description={metaDescription}
        canonical={canonical}
        image={availableImages[0] || images[0] || undefined}
        type="article"
        noindex={isDemo}
        jsonLd={isDemo ? null : placeSchema}
      />

      <div className="place-v2-topbar">
        <Link to="/map" className="place-v2-back"><ArrowLeft size={18} /> Bản đồ</Link>
        <span className="place-v2-source"><BadgeCheck size={15} /> {place.source === 'ADMIN' ? 'Nguồn: HOLA MAP' : 'Nguồn: cộng đồng'}</span>
      </div>

      <section className="place-v2-hero">
        <div className="place-v2-heading">
          <span className="place-v2-kicker">{place.category || 'Địa điểm Hòa Lạc'}</span>
          <h1>{place.name}</h1>
          <div className="place-v2-rating-row">
            {hasRating ? <><span className="place-v2-rating"><Star size={16} aria-hidden="true" fill="currentColor" /> {rating.toFixed(1)}</span><span>{reviewCount} đánh giá</span></> : <span>Chưa có đánh giá</span>}
          </div>
          {place.address && <div className="place-v2-address-line"><MapPin size={16} aria-hidden="true"/><span>{place.address}</span></div>}
        </div>


      </section>

      <section className={'place-v2-gallery' + (availableImages.length > 1 ? ' has-thumbs' : '')} aria-label="Thư viện ảnh địa điểm">
        <div className={'place-v2-gallery-main' + (activeMediaUrl ? '' : ' is-empty')}>
          {activeMediaUrl ? (
            <button className="place-v2-gallery-open" type="button" aria-label="Xem ảnh toàn màn hình" onClick={() => setViewerOpen(true)}>
              <img key={activeMediaUrl} src={activeMediaUrl} alt={place.name}
                loading="eager" decoding="async" onError={() => markImageUnavailable(activeMediaUrl)}
                data-testid="place-primary-image" />
              <span className="place-v2-gallery-expand" aria-hidden="true"><Maximize2 size={17}/></span>
            </button>
          ) : (
            <div className="place-v2-gallery-empty" role="status"
              data-testid="place-gallery-fallback">
              <Images size={36} />
              {images.length ? 'Ảnh đang không khả dụng. Vẫn có thể xem thông tin và liên hệ bên dưới.'
                : 'Chưa có ảnh địa điểm'}
            </div>
          )}
          {availableImages.length > 1 && (
            <div className="place-v2-gallery-nav" aria-label="Chuyển ảnh">
              <button type="button" aria-label="Ảnh trước"
                onClick={() => setActiveImage((current) =>
                  (Math.min(current, availableImages.length - 1) - 1 + availableImages.length) %
                  availableImages.length)}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" aria-label="Ảnh tiếp theo"
                onClick={() => setActiveImage((current) =>
                  (Math.min(current, availableImages.length - 1) + 1) % availableImages.length)}>
                <ChevronRight size={20} />
              </button>
            </div>
          )}
          {availableImages.length > 0 && (
            <span className="place-v2-photo-count">
              <Camera size={15} /> {activeMediaIndex + 1}/{availableImages.length} ảnh
            </span>
          )}
        </div>
        {availableImages.length > 1 && (
          <div className="place-v2-thumbs" aria-label="Chọn ảnh">
            {availableImages.slice(0, 8).map((image, index) => (
              <button key={image + index} className={index === activeMediaIndex ? 'active' : ''}
                aria-label={'Xem ảnh ' + (index + 1)}
                aria-pressed={index === activeMediaIndex}
                onClick={() => setActiveImage(index)} type="button">
                <img src={image} alt="" loading="lazy" decoding="async"
                  onError={() => markImageUnavailable(image)} />
              </button>
            ))}
          </div>
        )}
      </section>
      {viewerOpen && <PlaceImageViewer name={place.name} images={availableImages} index={activeMediaIndex}
        onIndexChange={setActiveImage} onClose={() => setViewerOpen(false)} onImageError={markImageUnavailable} />}

        <nav className="place-v2-actions place-v2-actions-expanded" aria-label="Thao tác địa điểm">
          {mapsUrl && <a className="place-v2-direction" href={mapsUrl} target="_blank" rel="noreferrer"
            onClick={() => publicPlaceKey(place.id) && void trackXHubEvent(
              'map_directions_click', { entityType: 'place', entityKey: String(place.id) }
            )}><Navigation size={17} /> Chỉ đường</a>}
          <button type="button" onClick={toggleFavorite} className={favorite ? 'active' : ''} aria-pressed={favorite} disabled={favoriteBusy}>
            <Heart size={17} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Đã lưu' : 'Lưu'}
          </button>
          <button type="button" onClick={sharePlace}><Share2 size={17} /> Chia sẻ</button>
          {place.categorySlug !== 'bat-dong-san' && place.phone && <a href={'tel:' + place.phone}
            onClick={() => void trackXHubEvent('contact_click')}>
            <Phone size={17} /> Gọi</a>}
          {website && <a href={website} target="_blank" rel="noreferrer"><Globe2 size={17} /> Website</a>}
        </nav>

      <section className="place-v2-facts" aria-label="Thông tin nhanh">
        <div><Clock3 size={19} /><span>Giờ mở cửa</span><strong>{place.openingHours || 'Chưa cập nhật'}</strong></div>
        {Number(haloSpot?.mediaCount)>0 && <div><Users size={19} /><span>Ảnh HALO</span><strong>{haloSpot.mediaCount}</strong></div>}
      </section>

      {!isHousing && placeInfo}

      <section className="place-v2-card place-trust-card">
        <div className="place-v2-section-title">
          <ShieldCheck size={19} />
          <h2>Độ tin cậy thông tin</h2>
          <span className={trustSummary?.freshness?.status === 'FRESH' && !trustSummary?.loadError ? 'place-trust-status fresh' : 'place-trust-status stale'}>
            {trustSummary?.loadError
              ? 'Không tải được'
              : trustSummary?.freshness?.status === 'FRESH'
                ? 'Dữ liệu còn mới'
                : trustSummary?.freshness?.status === 'STALE'
                  ? 'Cần xác minh lại'
                  : trustSummary
                    ? 'Chưa xác minh'
                    : 'Đang kiểm tra'}
          </span>
        </div>

        {trustSummary?.loadError && (
          <div className="place-trust-warning"><AlertTriangle size={17} /><span>Chưa thể tải lịch sử xác minh. Bạn vẫn có thể báo sai thông tin hoặc thử tải lại trang.</span></div>
        )}
        {trustSummary?.freshness?.isStale && (
          <div className="place-trust-warning">
            <AlertTriangle size={17} />
            <span>
              {trustSummary.verificationSource === 'LEGACY'
                ? 'Mốc xác minh cũ đã quá ' + trustSummary.freshness.ageDays + ' ngày; hệ thống chưa lưu nguồn xác minh.'
                : trustSummary.lastVerifiedAt
                  ? 'Thông tin chưa được HOLA xác minh trong ' + trustSummary.freshness.ageDays + ' ngày.'
                  : 'Địa điểm chưa có lịch sử xác minh chính thức từ HOLA.'}
              {' '}Bạn có thể giúp cập nhật tình trạng mới nhất.
            </span>
          </div>
        )}

        <div className="place-trust-sources">
          <article className="place-trust-source-hola">
            <span className="place-trust-source-label hola">{trustSummary?.verificationSource === 'LEGACY' ? 'Mốc xác minh cũ' : 'HOLA MAP xác minh'}</span>
            <strong>{trustSummary?.loadError ? 'Không tải được' : trustSummary?.lastVerifiedAt ? new Date(trustSummary.lastVerifiedAt).toLocaleDateString('vi-VN') : 'Chưa có mốc xác minh'}</strong>
            <small>
              {trustSummary?.verificationSource === 'HOLA'
                ? (trustSummary.verifiedBy ? 'Kiểm tra bởi ' + trustSummary.verifiedBy : 'Đội ngũ HOLA kiểm tra')
                : trustSummary?.verificationSource === 'LEGACY'
                  ? 'Mốc xác minh cũ; chưa lưu nguồn/người xác minh'
                  : 'Chưa có xác minh chính thức'}
            </small>
          </article>
          <article className="place-trust-source-owner">
            <span className="place-trust-source-label owner">Chủ địa điểm xác nhận</span>
            <strong>{trustSummary?.loadError ? 'Không tải được' : trustSummary?.owner?.lastConfirmedAt ? new Date(trustSummary.owner.lastConfirmedAt).toLocaleDateString('vi-VN') : 'Chưa xác nhận'}</strong>
            <small>{trustSummary?.loadError ? 'Không tải được lịch sử' : trustSummary?.owner?.confirmedBy ? 'Xác nhận bởi ' + trustSummary.owner.confirmedBy : 'Chỉ chủ địa điểm đã được HOLA duyệt mới xác nhận được'}</small>
          </article>
          <article className="place-trust-source-community">
            <span className="place-trust-source-label community">Cộng đồng đóng góp</span>
            <strong>{trustSummary?.loadError ? 'Không tải được' : Number(trustSummary?.community?.confirmations90d || 0) + ' xác nhận / 90 ngày'}</strong>
            <small>
              {trustSummary?.community?.lastConfirmedAt
                ? 'Xác nhận gần nhất ' + new Date(trustSummary.community.lastConfirmedAt).toLocaleDateString('vi-VN') + ' · '
                : ''}
              {Number(trustSummary?.community?.approvedUpdates90d || 0)} cập nhật đã duyệt · {Number(trustSummary?.community?.verifiedChecks90d || 0)} lượt kiểm tra cộng đồng / 90 ngày
            </small>
          </article>
        </div>

        {!!trustSummary?.community?.pendingReports && (
          <p className="place-trust-pending">
            <AlertTriangle size={14} />
            Có {trustSummary.community.pendingReports} báo cáo thông tin đang chờ HOLA kiểm tra.
          </p>
        )}

        <div className="place-trust-actions">
          {place.categorySlug !== 'bat-dong-san' && (
            <button type="button" className="place-trust-confirm" onClick={confirmPlaceStillActive} disabled={trustBusy}>
              <CheckCircle2 size={16} />
              {trustBusy ? 'Đang ghi nhận...' : 'Xác nhận địa điểm vẫn hoạt động'}
            </button>
          )}
          <div className="place-trust-report-buttons">
            <button type="button" onClick={() => openPlaceReport('ADDRESS')}>Báo sai địa chỉ</button>
            <button type="button" onClick={() => openPlaceReport('OPENING_HOURS')}>Báo sai giờ mở cửa</button>
            <button type="button" onClick={() => openPlaceReport('PHONE')}>Báo sai số điện thoại</button>
            {place.categorySlug === 'bat-dong-san' && (
              <>
                <button type="button" onClick={() => openPlaceReport('LISTING_INACTIVE')}>
                  Báo tin không còn hiệu lực
                </button>
                <Link to={'/gop-y?reportHousing=' + encodeURIComponent(place.id)}>
                  Báo tin BĐS đáng ngờ
                </Link>
              </>
            )}
          </div>
        </div>

        {reportField && (
          <form className="place-trust-report-form" onSubmit={submitPlaceReport}>
            <div className="place-trust-report-head">
              <div>
                <b>{reportField === 'LISTING_INACTIVE'
                  ? 'Báo tin đã giao dịch hoặc không còn hiệu lực'
                  : reportField === 'ADDRESS'
                    ? 'Báo sai địa chỉ'
                    : reportField === 'OPENING_HOURS'
                      ? 'Báo sai giờ mở cửa'
                      : 'Báo sai số điện thoại'}</b>
                <small>Thông tin gửi đi sẽ vào hàng chờ kiểm duyệt, chưa thay đổi dữ liệu công khai.</small>
              </div>
              <button type="button" onClick={() => setReportField('')} aria-label="Đóng biểu mẫu">×</button>
            </div>
            {reportField !== 'LISTING_INACTIVE' && (
              <label>
                Thông tin chính xác đề xuất (không bắt buộc)
                <input
                  value={reportSuggestedValue}
                  onChange={(event) => setReportSuggestedValue(event.target.value)}
                  maxLength={reportField === 'ADDRESS' ? 300 : reportField === 'OPENING_HOURS' ? 120 : 30}
                  placeholder={reportField === 'ADDRESS' ? 'Địa chỉ đúng...' : reportField === 'OPENING_HOURS' ? 'Ví dụ: 08:00–22:00' : 'Số điện thoại đúng...'}
                />
              </label>
            )}
            <label>
              Mô tả vấn đề <span>*</span>
              <textarea
                value={reportReason}
                onChange={(event) => setReportReason(event.target.value)}
                maxLength={500}
                rows={3}
                required
                placeholder={reportField === 'LISTING_INACTIVE'
                  ? 'Ví dụ: Chủ nhà xác nhận đã bán ngày 15/11; nguồn thông tin và thời điểm kiểm tra…'
                  : 'Mô tả ngắn vì sao thông tin hiện tại không chính xác...'}
              />
            </label>
            <div className="place-trust-report-form-actions">
              <button type="button" onClick={() => setReportField('')} disabled={reportBusy}>Hủy</button>
              <button type="submit" disabled={reportBusy || !reportReason.trim()}>
                {reportBusy ? 'Đang gửi...' : 'Gửi báo cáo'}
              </button>
            </div>
          </form>
        )}
      </section>

      {place.categorySlug === 'bat-dong-san' && (
        <section className="place-v2-card place-v2-housing-card">
          <div className="place-v2-section-title">
            <Building2 size={19} />
            <h2>{housingDetail?.housing?.listingType === 'SALE'
              ? 'Thông tin bất động sản cần bán'
              : housingDetail?.housing?.propertyType
                ? 'Thông tin bất động sản cho thuê' : 'Thông tin phòng trọ'}</h2>
            <span className={
              'place-v2-housing-status ' +
              (housingDetail?.housing?.availabilityStatus === 'FULL'
                ? 'full'
                : housingDetail?.housing?.availabilityStatus === 'UNKNOWN' || !housingDetail?.housing
                  ? 'unknown'
                  : '')
            }>
              <BadgeCheck size={13} />
              {housingDetail?.housing?.listingType === 'SALE'
                ? 'Tin cần bán'
                : housingDetail?.housing?.propertyType
                  ? 'Tin cho thuê'
                : housingDetail?.housing?.availabilityStatus === 'AVAILABLE'
                  ? 'Còn phòng'
                : housingDetail?.housing?.availabilityStatus === 'LIMITED'
                  ? 'Sắp hết'
                  : housingDetail?.housing?.availabilityStatus === 'FULL'
                    ? 'Hết phòng'
                    : 'Chưa xác nhận'}
            </span>
          </div>

          {housingDetail?.housing ? (
            <>
              <div className="place-v2-housing-summary">
                <div>
                  <small>{housingDetail.housing.listingType === 'SALE' ? 'Tổng giá bán' : 'Giá thuê'}</small>
                  <strong>{housingDetail.housing.listingType === 'SALE'
                    ? salePriceLabel(housingDetail.housing.totalPriceVnd)
                    : formatHousingRent(housingDetail.housing.monthlyRent)}</strong>
                </div>
                <div>
                  <small>Diện tích</small>
                  <strong>{housingDetail.housing.areaM2 ? housingDetail.housing.areaM2 + ' m²' : 'Chưa cập nhật'}</strong>
                </div>
                <div>
                  <small>Khoảng cách FPT</small>
                  <strong>{distanceLabel(housingDetail.distanceToFptM) || 'Chưa tính'}</strong>
                </div>
                <div>
                  <small>{housingDetail.housing.propertyType ? 'Loại tài sản' : 'Phòng trống'}</small>
                  <strong>{housingDetail.housing.propertyType
                    ? (housingDetail.housing.details?.subtype==='ROOM' ? ROOM_LABEL : realEstatePropertyLabel(housingDetail.housing.propertyType))
                    : housingDetail.housing.availableRooms !== null
                      ? housingDetail.housing.availableRooms + (housingDetail.housing.totalRooms !== null ? '/' + housingDetail.housing.totalRooms : '')
                      : 'Chưa cập nhật'}</strong>
                </div>
              </div>

              {housingDetail.housing.listingType !== 'SALE' && (
              <div className="place-v2-housing-amenities">
                {[
                  [housingDetail.housing.hasAirConditioner, 'Điều hòa'],
                  [housingDetail.housing.hasWaterHeater, 'Nóng lạnh'],
                  [housingDetail.housing.hasPrivateBathroom, 'Khép kín'],
                  [housingDetail.housing.hasLoft, 'Có gác'],
                  [housingDetail.housing.hasBalcony, 'Ban công'],
                  [housingDetail.housing.hasParking, 'Chỗ để xe'],
                  [housingDetail.housing.allowsPets, 'Cho nuôi thú cưng']
                ].filter(([enabled]) => enabled === true).map(([, label]) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              )}

              {housingDetail.housing.listingType === 'SALE' ? (
                <div className="place-v2-housing-detail-grid">
                  <p><strong>Loại tài sản:</strong> {(housingDetail.housing.details?.subtype==='ROOM' ? ROOM_LABEL : realEstatePropertyLabel(housingDetail.housing.propertyType))}</p>
                  {housingDetail.housing.contactName && <p><strong>Người liên hệ:</strong> {housingDetail.housing.contactName}</p>}
                  <p><strong>Lưu ý:</strong> Giá do người đăng cung cấp. Vui lòng tự kiểm tra pháp lý và quyền sở hữu trước giao dịch.</p>
                </div>
              ) : (
              <div className="place-v2-housing-detail-grid">
                <p><strong>Tiền cọc:</strong> {formatHousingMoney(housingDetail.housing.depositAmount)}</p>
                <p><strong>Điện:</strong> {housingDetail.housing.electricityPricePerKwh ? formatHousingMoney(housingDetail.housing.electricityPricePerKwh) + '/kWh' : 'Chưa cập nhật'}</p>
                <p><strong>Nước:</strong> {housingDetail.housing.waterPricePerPersonMonth ? formatHousingMoney(housingDetail.housing.waterPricePerPersonMonth) + '/người/tháng' : 'Chưa cập nhật'}</p>
                <p><strong>Gửi xe:</strong> {housingDetail.housing.parkingFeeMonthly !== null ? formatHousingMoney(housingDetail.housing.parkingFeeMonthly) + '/tháng' : 'Chưa cập nhật'}</p>
                <p><strong>Có phòng từ:</strong> {housingDetail.housing.availableFrom ? new Date(housingDetail.housing.availableFrom).toLocaleDateString('vi-VN') : 'Chưa cập nhật'}</p>

                {housingDetail.housing.curfewNote && <p><strong>Giờ giấc:</strong> {housingDetail.housing.curfewNote}</p>}
                {housingDetail.housing.availabilityNote && <p><strong>Tình trạng:</strong> {housingDetail.housing.availabilityNote}</p>}
              </div>
              )}

              <div className="place-v2-housing-verified">
                <ShieldCheck size={14} /> {housingFreshness(housingDetail.housing.lastVerifiedAt)}
                {housingDetail.housing.verificationSource === 'PARTNER' ? ' · HOLA Partner xác minh' : ''}
                {housingDetail.housing.lastConfirmedAt && <span> · Người đăng xác nhận còn hiệu lực: {new Date(housingDetail.housing.lastConfirmedAt).toLocaleDateString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' })}</span>}
              </div>
            </>
          ) : (
            <p>
              Bất động sản này chưa có hồ sơ giá và diện tích chi tiết.
            </p>
          )}
        </section>
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing && (
        <HousingContactReveal
          key={place.id}
          placeId={place.id}
          contactName={housingDetail.housing.contactName}
          advertiserRole={housingDetail.housing.advertiserRole}
          isDemo={String(place.slug || '').startsWith('demo-thach-that-2026-')}
        />
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing && !String(place.slug||'').startsWith('demo-thach-that-2026-') && (
        <HousingMetricsChoice key={place.id} placeId={place.id}/>
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing?.viewingAvailable === true && (
        <HousingViewingRequest key={place.id} placeId={place.id}/>
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing?.listingType === 'RENT' && (
        <HousingCostCalculator key={place.id} housing={housingDetail.housing} />
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing && (
        <HousingDiscoveryDetails key={place.id} placeId={place.id} housing={housingDetail.housing}/>
      )}

      {place.categorySlug === 'bat-dong-san' && housingDetail?.housing && (
        <HousingNearbyPlaces key={place.id} placeId={place.id} />
      )}

      {isHousing && placeInfo}

      <section className="place-v2-owner-card">
        <div className="place-v2-owner-icon"><Building2 size={21} /></div>
        <div>
          <span className="place-v2-kicker">THÔNG TIN DOANH NGHIỆP</span>
          <h2>Bạn đang quản lý địa điểm này?</h2>
          <p>Xác nhận quyền quản lý để gửi thông tin chính thức và giúp dữ liệu địa điểm luôn đúng hơn.</p>
        </div>
        <Link to={'/claim-place/' + encodeURIComponent(place.id)}>Xác minh quyền quản lý</Link>
      </section>

      {haloSpot?.media?.length > 0 && (
        <section className="place-v2-section place-v2-halo-section">
          <div className="place-v2-section-head">
            <div>
              <span className="place-v2-kicker">HALO HOLA</span>
              <h2>Ảnh cộng đồng tại đây</h2>
              <p>Ảnh người dùng HALO HOLA đã gắn với đúng địa điểm trên Hola Maps.</p>
            </div>
            <Link to="/halo">Mở bản đồ cộng đồng</Link>
          </div>
          <div className="place-v2-halo-grid">
            {haloSpot.media.slice(0, 8).map((media) => (
              <article key={media.id}>
                <img src={media.thumbnailUrl || media.url} alt={media.caption || place.name} />
                <div>
                  <strong>{media.user?.name || 'Cộng đồng HALO'}</strong>
                  {media.caption && <p>{media.caption}</p>}
                  {media.sourceUrl && <a href={media.sourceUrl} target="_blank" rel="noreferrer">Xem bài gốc <ExternalLink size={13} /></a>}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {nearby.length > 0 && (
        <section className="place-v2-section place-v2-nearby-section">
          <div className="place-v2-section-head">
            <div>
              <span className="place-v2-kicker">KHÁM PHÁ GẦN ĐÂY</span>
              <h2>Địa điểm quanh {place.name}</h2>
            </div>
            <Link to={'/map?place=' + encodeURIComponent(place.id)}>Xem trên bản đồ</Link>
          </div>
          <div className="place-v2-nearby-grid">
            {nearby.map((item) => (
              <Link to={item.slug ? '/dia-diem/' + encodeURIComponent(item.slug) : '/place/' + encodeURIComponent(item.id)} key={item.id} className="place-v2-nearby-card">
                <div className="place-v2-nearby-image">
                  {item.cardImages?.[0] || item.images?.[0] ? <img src={item.cardImages?.[0] || item.images?.[0]} alt={item.name} /> : <MapPin size={28} />}
                </div>
                <div>
                  <span>{item.category || 'Địa điểm'}</span>
                  <strong>{item.name}</strong>
                  <small>{distanceLabel(item.distance)}</small>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <PublicLocalPlaceProfile key={place.id} placeId={place.id} categorySlug={place.categorySlug}/>
      <section className="place-v2-section place-v2-community-tools">
        <PlaceReviews placeId={place.id} />
        <PlaceContributionPanel key={place.id} place={place} onChanged={() => {}} />
      </section>
      {place.categorySlug!=='bat-dong-san'&&<PlaceQA placeId={place.id} user={user}/>}
      {place.categorySlug!=='bat-dong-san'&&<EventProposalForm placeId={place.id} user={user}/>}
      {place.categorySlug!=='bat-dong-san'&&place.isPartner&&<PublicBusinessCatalog placeId={place.id} user={user}/>}
    </main>
  );
}