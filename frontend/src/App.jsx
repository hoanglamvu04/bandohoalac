import { useEffect, useLayoutEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import BottomNav from './components/BottomNav.jsx';
import Footer from './components/Footer.jsx';
import RouteSeoRuntime from './components/RouteSeoRuntime.jsx';
import XHubAnalyticsConsent from './components/XHubAnalyticsConsent.jsx';
import { trackXHubRoutePageView } from './lib/xhubAnalytics.js';

export default function App() {
  const location = useLocation();
  const isPickerRoute = location.pathname === '/picker' || location.pathname === '/embed/picker';
  const isEmbedHaloRoute = location.pathname === '/embed/halo';
  const isEmbedRoute = location.pathname === '/embed' || isPickerRoute || isEmbedHaloRoute;
  const isHaloRoute = location.pathname === '/halo' || isEmbedHaloRoute;
  const isMapRoute = location.pathname === '/map' || isHaloRoute || isEmbedRoute;
  const isProfileRoute = location.pathname === '/profile';
  const isAccountToolRoute = ['/security','/tin-bat-dong-san-cua-toi'].includes(location.pathname);
  const isPartnerScannerRoute = location.pathname === '/partner/scanner';
  const hasPublicFooter = !isMapRoute && !isPartnerScannerRoute && !isEmbedRoute && !isProfileRoute && !isAccountToolRoute;
  // Reading/browsing routes only. Maps, forms and admin retain their chrome.
  const isSmartNavRoute = location.pathname === '/' || location.pathname === '/kham-pha'
    || location.pathname.startsWith('/kham-pha/');
  const [navHidden, setNavHidden] = useState(false);

  useLayoutEffect(() => {
    setNavHidden(false);
    if (!isSmartNavRoute) return undefined;
    const mobile = window.matchMedia('(max-width:760px)');
    let frame = 0;
    let last = 0;
    let travel = 0;
    const currentY = () => Math.max(0, Math.min(window.scrollY,
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight)));
    const reset = () => {
      last = currentY();
      travel = 0;
      setNavHidden(false);
    };
    const interacting = () => Boolean(document.activeElement?.closest('.navbar, .bottom-nav, input, textarea, select, [contenteditable="true"]')
      || document.querySelector('.navbar .mobile-account-menu, .navbar .nav-notification-menu'));
    function update() {
      frame = 0;
      const y = currentY(), delta = y - last;
      last = y;
      if (!mobile.matches || y < 96 || document.documentElement.scrollHeight - window.innerHeight - y < 72 || interacting()) {
        travel = 0;
        setNavHidden(false);
        return;
      }
      if (Math.abs(delta) < 1) return;
      // Separate direction thresholds avoid flicker and Safari bounce.
      if (Math.sign(delta) !== Math.sign(travel)) travel = 0;
      travel += delta;
      if (travel >= 56) { setNavHidden(true); travel = 0; }
      else if (travel <= -24) { setNavHidden(false); travel = 0; }
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    function onFocus(event) {
      if (event.target?.closest?.('.navbar, .bottom-nav, input, textarea, select, [contenteditable="true"]')) reset();
    }
    last = currentY();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', reset, { passive: true });
    document.addEventListener('focusin', onFocus);
    mobile.addEventListener?.('change', reset);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', reset);
      document.removeEventListener('focusin', onFocus);
      mobile.removeEventListener?.('change', reset);
    };
  }, [isSmartNavRoute, location.pathname]);

  function revealNavigation(event) {
    setNavHidden(false);
    if (event.detail === 0) {
      window.requestAnimationFrame(() => {
        document.querySelector('.bottom-nav .bottom-link.active, .bottom-nav .bottom-link')?.focus({ preventScroll: true });
      });
    } else event.currentTarget.blur();
  }

  // WA-002: one page_view per actual SPA pathname, never query/search values.
  // The tracker itself rejects non-public paths, non-consent and unavailable X-HUB.
  useEffect(() => {
    void trackXHubRoutePageView(location.pathname);
  }, [location.pathname]);

  // Map layout classes drive the fixed-toolbar geometry. Apply them before
  // paint so the shared desktop header can never briefly sit above / intercept
  // map controls during the first frame of a route load.
  useLayoutEffect(() => {
    document.body.classList.toggle('public-footer-active', hasPublicFooter);
    document.body.classList.toggle('map-route-active', isMapRoute);
    document.body.classList.toggle('public-map-v10', location.pathname === '/map' || location.pathname === '/embed');
    document.body.classList.toggle('map-embed-active', isEmbedRoute);
    document.body.classList.toggle('map-picker-active', isPickerRoute);
    document.body.classList.toggle('halo-map-active', isHaloRoute);
    return () => {
      document.body.classList.remove('public-footer-active');
      document.body.classList.remove('map-route-active');
      document.body.classList.remove('public-map-v10');
      document.body.classList.remove('map-embed-active');
      document.body.classList.remove('map-picker-active');
      document.body.classList.remove('halo-map-active');
    };
  }, [isMapRoute, isEmbedRoute, isPickerRoute, isHaloRoute, hasPublicFooter, location.pathname]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const root = document.documentElement;
    let frame = 0;
    let observer = null;

    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      // The reading-route chrome retains its safe geometry when faded out.
      return style.display !== 'none' && (isSmartNavRoute || style.visibility !== 'hidden');
    };

    const syncSafeViewport = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const header = document.querySelector('.navbar');
        const bottomNav = document.querySelector('.bottom-nav');
        const visualViewport = window.visualViewport;

        const visualTop = Math.max(0, Number(visualViewport?.offsetTop) || 0);
        const visualHeight = Number(visualViewport?.height) || window.innerHeight;
        const visualBottom = Math.max(
          0,
          window.innerHeight - (visualTop + visualHeight)
        );

        const headerBottom = isVisible(header)
          ? Math.max(0, header.getBoundingClientRect().bottom)
          : 0;

        const bottomNavTop = isVisible(bottomNav)
          ? bottomNav.getBoundingClientRect().top
          : window.innerHeight;
        const bottomNavInset = isVisible(bottomNav)
          ? Math.max(0, window.innerHeight - bottomNavTop)
          : 0;

        root.style.setProperty(
          '--app-safe-top',
          Math.max(visualTop, headerBottom) + 'px'
        );
        root.style.setProperty(
          '--app-safe-bottom',
          Math.max(visualBottom, bottomNavInset) + 'px'
        );
        root.style.setProperty('--app-visual-height', visualHeight + 'px');
        root.style.setProperty('--app-layout-height', window.innerHeight + 'px');
        root.style.setProperty('--app-visual-bottom', visualBottom + 'px');
      });
    };

    syncSafeViewport();

    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(syncSafeViewport);
      const header = document.querySelector('.navbar');
      const bottomNav = document.querySelector('.bottom-nav');
      if (header) observer.observe(header);
      if (bottomNav) observer.observe(bottomNav);
    }

    window.addEventListener('resize', syncSafeViewport, { passive: true });
    window.visualViewport?.addEventListener('resize', syncSafeViewport, { passive: true });
    window.visualViewport?.addEventListener('scroll', syncSafeViewport, { passive: true });

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', syncSafeViewport);
      window.visualViewport?.removeEventListener('resize', syncSafeViewport);
      window.visualViewport?.removeEventListener('scroll', syncSafeViewport);
    };
  }, [location.pathname, isSmartNavRoute]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    const previousInlineBehavior = root.style.scrollBehavior;

    root.style.scrollBehavior = 'auto';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    root.scrollTop = 0;
    document.body.scrollTop = 0;

    const frame = window.requestAnimationFrame(() => {
      root.style.scrollBehavior = previousInlineBehavior;
    });

    return () => {
      window.cancelAnimationFrame(frame);
      root.style.scrollBehavior = previousInlineBehavior;
    };
  }, [location.pathname]);

  return (
    <div className={[
      'app-shell',
      isSmartNavRoute ? 'smart-mobile-nav' : '',
      isSmartNavRoute && navHidden ? 'smart-nav-hidden' : '',
      isMapRoute ? 'map-app-shell' : '',
      isEmbedRoute ? 'map-embed-shell' : '',
      isPickerRoute ? 'map-picker-shell' : '',
      isHaloRoute ? 'halo-map-shell' : '',
      isProfileRoute ? 'profile-account-shell' : '',
      isAccountToolRoute ? 'account-tools-shell' : '',
      isPartnerScannerRoute ? 'partner-scanner-app-shell' : ''
    ].filter(Boolean).join(' ')}>
      <RouteSeoRuntime />
      {!isPartnerScannerRoute && !isEmbedRoute && <Navbar />}

      <main className={[
        'app-main',
        isMapRoute ? 'map-app-main' : '',
        isEmbedRoute ? 'map-embed-main' : '',
        isPickerRoute ? 'map-picker-main' : '',
        isHaloRoute ? 'halo-map-main' : '',
        isPartnerScannerRoute ? 'partner-scanner-app-main' : ''
      ].filter(Boolean).join(' ')}>
        <Outlet />
        {!isPartnerScannerRoute && !isEmbedRoute && <XHubAnalyticsConsent showSettings={location.pathname === '/quyen-rieng-tu'} />}
      </main>

      {hasPublicFooter && <Footer />}
      {!isPartnerScannerRoute && !isEmbedRoute && <BottomNav />}
      {isSmartNavRoute && <button type="button" className="smart-nav-reveal" onClick={revealNavigation} aria-label="Hiện menu điều hướng"><ChevronUp size={18} aria-hidden="true"/>Điều hướng</button>}
    </div>
  );
}
