import { useEffect, useState } from 'react';
import {
  getXHubConsent, isXHubPrivacyBlocked, setXHubConsent,
  trackXHubRoutePageView, xhubBridgeAvailable, disableXHubTracking,
  XHUB_CONSENT_KEY
} from '../lib/xhubAnalytics.js';
import '../xhub-analytics-consent.css';

// WA-002 remains opt-in. Keep the cross-tab withdrawal listener on every
// supported route, but render choices only on the public privacy page.
export default function XHubAnalyticsConsent({ showSettings = false }) {
  const [choice, setChoice] = useState(() => getXHubConsent());
  const [disabledByBrowser, setDisabledByBrowser] = useState(() => isXHubPrivacyBlocked());

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key && event.key !== XHUB_CONSENT_KEY) return;
      disableXHubTracking();
      setChoice(getXHubConsent());
      setDisabledByBrowser(isXHubPrivacyBlocked());
    };
    window.addEventListener('storage', onStorage);
    setDisabledByBrowser(isXHubPrivacyBlocked());
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  async function decide(next) {
    if (!setXHubConsent(next)) return;
    setChoice(next);
    if (next === 'granted') {
      const ready = await xhubBridgeAvailable();
      if (ready) void trackXHubRoutePageView(window.location.pathname);
    }
  }

  if (!showSettings) return null;

  return (
    <section id="xhub-analytics-settings" className="xhub-consent-root inline-settings"
      aria-labelledby="xhub-analytics-heading" data-testid="xhub-consent">
      <div className="xhub-consent-panel">
        <h2 id="xhub-analytics-heading">Tùy chọn thống kê ẩn danh</h2>
        <p>
          HOLA Maps chỉ gửi loại tương tác và mã địa điểm công khai tới X-HUB khi bạn
          đồng ý và dịch vụ có thể hoạt động. Không gửi GPS, từ khóa tìm kiếm, số điện thoại,
          tài khoản hay nội dung biểu mẫu. Bạn có thể thay đổi lựa chọn bất cứ lúc nào.
        </p>
        <p className="xhub-consent-choice" role="status">
          {choice === 'granted' ? 'Lựa chọn của bạn: Đã đồng ý' : choice === 'denied' ? 'Lựa chọn của bạn: Không đồng ý' : 'Bạn chưa đồng ý thống kê.'}
        </p>
        {disabledByBrowser && (
          <p role="status">Trình duyệt đang bật GPC/Do Not Track, nên thống kê này bị tắt.</p>
        )}
        <div className="xhub-consent-actions">
          <button type="button" onClick={() => decide('denied')}
            aria-pressed={choice === 'denied'} data-testid="xhub-consent-deny">Không đồng ý</button>
          <button type="button" onClick={() => decide('granted')}
            aria-pressed={choice === 'granted'} disabled={disabledByBrowser} data-testid="xhub-consent-allow">
            Đồng ý thống kê
          </button>
        </div>
      </div>
    </section>
  );
}
