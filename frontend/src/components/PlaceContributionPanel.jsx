import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Camera,
  Clock3,
  Flag,
  MapPin,
  PencilLine,
  Send,
  WalletCards,
  X
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { createContribution } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import LocationPicker from './LocationPicker.jsx';
import '../place-contribution-review.css';

const ACTIONS = [
  { type: 'UPDATE_PLACE', label: 'Sửa thông tin', icon: PencilLine },
  { type: 'ADD_PHOTO', label: 'Thêm ảnh', icon: Camera },
  { type: 'FIX_LOCATION', label: 'Sửa vị trí', icon: MapPin },
  { type: 'UPDATE_HOURS', label: 'Giờ mở cửa', icon: Clock3 },
  { type: 'UPDATE_PRICE', label: 'Mức giá', icon: WalletCards },
  { type: 'REPORT_WRONG_INFO', label: 'Báo sai', icon: Flag },
  { type: 'REPORT_CLOSED', label: 'Báo đóng cửa', icon: X }
];

const INFO_FIELDS = [
  ['address', 'Địa chỉ'], ['phone', 'Điện thoại'], ['website', 'Website'], ['description', 'Mô tả']
];
const initialForm = (place) => ({
  address: place.address || '',
  description: place.description || '',
  phone: place.phone || '',
  website: place.website || '',
  openingHours: place.openingHours || '',
  price: place.priceLevel || '',
  reason: ''
});
const initialLocation = (place) => ({ lat: Number(place.lat), lng: Number(place.lng) });
const textValue = (value) => String(value ?? '').trim();
const coordinates = ({ lat, lng }) => [lat, lng].map(n => Number.isFinite(n) ? n.toFixed(6) : 'Chưa rõ').join(', ');

// Preview actual local image files without uploading them. Object URLs are
// revoked on close, success, or route change.
function PhotoReview({ photos }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const previews = photos.map(file => ({ name: file.name, url: URL.createObjectURL(file) }));
    setItems(previews);
    return () => previews.forEach(item => URL.revokeObjectURL(item.url));
  }, [photos]);
  return (
    <div className="pc-review-photos">
      {items.map((item, index) => (
        <figure key={index}><img src={item.url} alt={'Ảnh ' + (index + 1)} /><figcaption>{item.name}</figcaption></figure>
      ))}
    </div>
  );
}

export default function PlaceContributionPanel({ place }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [type, setType] = useState(null);
  const [form, setForm] = useState(() => initialForm(place));
  const [location, setLocation] = useState(() => initialLocation(place));
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const [reviewError, setReviewError] = useState('');
  const submitting = useRef(false);
  const dialogRef = useRef(null);
  const backRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  const selectedAction = ACTIONS.find(item => item.type === type);
  const SelectedActionIcon = selectedAction?.icon;

  useLayoutEffect(() => {
    if (!review) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    backRef.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, [review, user?.id]);

  function choose(actionType) {
    if (submitting.current || review) return;
    setError('');
    setType(current => current === actionType ? null : actionType);
  }

  function field(name, value) {
    setError('');
    setForm(current => ({ ...current, [name]: value }));
  }

  function requestReview(event) {
    event.preventDefault();
    if (!user || !selectedAction || submitting.current || review) return;
    setError('');
    const rows = [];
    const payload = { type, placeId: place.id, photos: [] };
    const before = initialForm(place);

    // The existing moderation endpoint treats blank values as no update.
    // Preview and send only non-empty fields that actually changed, so an
    // unchanged snapshot cannot overwrite a later accepted correction.
    function change(key, label, original, value) {
      const oldValue = textValue(original), newValue = textValue(value);
      if (oldValue === newValue) return false;
      if (!newValue) throw new Error('Không thể xóa ' + label.toLowerCase() + ' bằng cách để trống. Hãy dùng Báo sai để yêu cầu kiểm tra.');
      rows.push({ label, before: oldValue || 'Chưa có thông tin', after: newValue });
      return true;
    }

    try {
      if (type === 'UPDATE_PLACE') {
        payload.place = {};
        for (const [key, label] of INFO_FIELDS) {
          if (change(key, label, before[key], form[key])) payload.place[key] = textValue(form[key]);
        }
        if (!rows.length) throw new Error('Bạn chưa thay đổi thông tin nào.');
      }
      if (type === 'UPDATE_HOURS' || type === 'UPDATE_PRICE') {
        const key = type === 'UPDATE_HOURS' ? 'openingHours' : 'price';
        if (!change(key, selectedAction.label, before[key], form[key])) throw new Error('Bạn chưa thay đổi thông tin nào.');
        payload.place = { [key]: textValue(form[key]) };
      }
      if (type === 'ADD_PHOTO') {
        if (!photos.length) throw new Error('Vui lòng chọn ít nhất một ảnh.');
        payload.photos = [...photos];
        rows.push({ label: 'Ảnh đã chọn', after: photos.length + ' ảnh' });
      }
      if (type === 'FIX_LOCATION') {
        const lat = Number(location.lat), lng = Number(location.lng);
        const old = initialLocation(place);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
          throw new Error('Vui lòng chọn vị trí hợp lệ.');
        if (lat === old.lat && lng === old.lng) throw new Error('Bạn chưa thay đổi vị trí.');
        payload.location = { lat, lng, manuallyAdjusted: true };
        rows.push({ label: 'Tọa độ', before: coordinates(old), after: coordinates({ lat, lng }) });
      }
      if (['REPORT_WRONG_INFO', 'REPORT_CLOSED'].includes(type)) {
        payload.reason = textValue(form.reason);
        if (!payload.reason) throw new Error('Vui lòng mô tả lý do báo cáo.');
        rows.push({ label: 'Nội dung báo cáo', after: payload.reason });
      }
    } catch (e) {
      setError(e.message);
      return;
    }
    // Immutable snapshot of the reviewed payload. No network request until
    // the explicit confirm button in the native modal is activated.
    setReviewError('');
    setReview({ payload, rows, label: selectedAction.label, name: place.name, actorId: user.id });
  }

  function backToEdit() {
    if (submitting.current) return;
    // Close synchronously, before unmount, to restore focus without a stale
    // native dialog closing over the next action. Restore the reviewed type.
    if (dialogRef.current?.open) dialogRef.current.close();
    if (review?.payload.type) setType(review.payload.type);
    setReview(null);
    setReviewError('');
  }

  async function confirmSend() {
    if (!review || !user || user.id !== review.actorId || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setReviewError('');
    try {
      await createContribution(review.payload);
      if (dialogRef.current?.open) dialogRef.current.close();
      setReview(null);
      setType(null);
      setForm(initialForm(place));
      setLocation(initialLocation(place));
      setPhotos([]);
      setError('');
      showToast('Đã gửi cập nhật để chờ duyệt.', 'success');
    } catch (e) {
      setReviewError(e?.message || 'Chưa gửi được cập nhật. Vui lòng thử lại.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="place-contribution-block">
      <div className="place-contribution-head">
        <div>
          <span className="eyebrow">CẬP NHẬT DỮ LIỆU</span>
          <h2>Thông tin chưa chính xác?</h2>
          <p>Mọi thay đổi đều được kiểm duyệt trước khi xuất hiện công khai.</p>
        </div>
      </div>

      {!user ? (
        <div className="place-review-login">
          <span>Đăng nhập để bổ sung hoặc sửa thông tin địa điểm.</span>
          <Link to="/login">Đăng nhập</Link>
        </div>
      ) : (
        <form onSubmit={requestReview}>
          <div className="place-contribution-actions">
            {ACTIONS.map(({ type: actionType, label, icon: Icon }) => (
              <button
                key={actionType}
                type="button"
                className={type === actionType ? 'active' : ''}
                aria-pressed={type === actionType}
                aria-expanded={type === actionType}
                disabled={saving}
                onClick={() => choose(actionType)}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          {selectedAction && <div className="place-contribution-editor">
            <div className="place-contribution-editor-title">
              {SelectedActionIcon && <SelectedActionIcon size={18} />}
              <b>{selectedAction?.label}</b>
            </div>

            {type === 'UPDATE_PLACE' && (
              <div className="place-contribution-grid">
                <label className="full">
                  Địa chỉ
                  <input value={form.address} onChange={(e) => field('address', e.target.value)} />
                </label>
                <label>
                  Điện thoại
                  <input value={form.phone} onChange={(e) => field('phone', e.target.value)} />
                </label>
                <label>
                  Website
                  <input value={form.website} onChange={(e) => field('website', e.target.value)} />
                </label>
                <label className="full">
                  Mô tả
                  <textarea rows="4" value={form.description} onChange={(e) => field('description', e.target.value)} />
                </label>
              </div>
            )}

            {type === 'ADD_PHOTO' && (
              <label className="photo-drop">
                <Camera size={23} />
                <b>Chọn ảnh thực tế</b>
                <span>{photos.length ? photos.length + ' ảnh đã chọn' : 'Tối đa 8 ảnh'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => { setError(''); setPhotos(Array.from(event.target.files || []).slice(0, 8)); }}
                />
              </label>
            )}

            {type === 'FIX_LOCATION' && (
              <LocationPicker
                lat={location.lat}
                lng={location.lng}
                onChange={({ lat, lng }) => { setError(''); setLocation({ lat, lng }); }}
              />
            )}

            {type === 'UPDATE_HOURS' && (
              <label className="place-contribution-single">
                Giờ mở cửa mới
                <input
                  value={form.openingHours}
                  onChange={(e) => field('openingHours', e.target.value)}
                  placeholder="Ví dụ: 07:00 - 22:00"
                />
              </label>
            )}

            {type === 'UPDATE_PRICE' && (
              <label className="place-contribution-single">
                Mức giá mới
                <input
                  value={form.price}
                  onChange={(e) => field('price', e.target.value)}
                  placeholder="Ví dụ: 30.000 - 70.000đ"
                />
              </label>
            )}

            {['REPORT_WRONG_INFO', 'REPORT_CLOSED'].includes(type) && (
              <label className="place-contribution-single">
                Nội dung báo cáo
                <textarea
                  aria-label="Nội dung báo cáo"
                  rows="3"
                  value={form.reason}
                  onChange={(e) => field('reason', e.target.value)}
                  placeholder={type === 'REPORT_CLOSED'
                    ? 'Bạn biết địa điểm đã đóng từ khi nào?'
                    : 'Thông tin nào đang sai?'}
                />
              </label>
            )}

            {error && <p className="pc-review-error" role="alert">{error}</p>}
            <div className="pc-editor-actions">
              <button className="pc-editor-close" type="button" disabled={saving} onClick={() => choose(type)}>Đóng</button>
              <button className="primary-action" type="submit" disabled={saving}>
                <Send size={16} /> Xem lại trước khi gửi
              </button>
            </div>
          </div>}
        </form>
      )}
      {user && review && (
        <dialog
          ref={dialogRef}
          className="pc-review-dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onCancel={event => { event.preventDefault(); backToEdit(); }}
        >
          <div className="pc-review-heading">
            <span className="pc-review-kicker">KIỂM TRA LẠI NỘI DUNG</span>
            <h2 id={titleId}>Xem lại trước khi gửi</h2>
            <p id={descriptionId}>Chỉ gửi khi bạn xác nhận thông tin bên dưới là chính xác.</p>
          </div>
          <div className="pc-review-body">
            <div className="pc-review-target">
              <span>{review.label}</span>
              <strong>{review.name || 'Địa điểm đang xem'}</strong>
            </div>
            <dl className="pc-review-fields">
              {review.rows.map(row => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  {row.before !== undefined && <dd className="pc-review-before"><small>Hiện tại</small><span>{row.before}</span></dd>}
                  <dd className="pc-review-after"><small>{row.before !== undefined ? 'Đề xuất mới' : 'Nội dung gửi'}</small><span>{row.after}</span></dd>
                </div>
              ))}
            </dl>
            {!!review.payload.photos.length && <PhotoReview photos={review.payload.photos} />}
            <p className="pc-review-note">Cập nhật sẽ được đưa vào hàng chờ kiểm duyệt, chưa thay đổi thông tin công khai.</p>
            {reviewError && <p role="alert" className="pc-review-error">{reviewError}</p>}
          </div>
          <div className="pc-review-footer">
            <button ref={backRef} type="button" className="pc-review-back" disabled={saving} onClick={backToEdit}>Quay lại chỉnh sửa</button>
            <button type="button" className="pc-review-confirm" disabled={saving} onClick={confirmSend}>
              <Send size={16} aria-hidden="true" /> {saving ? 'Đang gửi…' : 'Xác nhận gửi'}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
