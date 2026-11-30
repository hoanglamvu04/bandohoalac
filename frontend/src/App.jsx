import { useEffect, useLayoutEffect } from 'react';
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
  const isPartnerScannerRoute = location.pathname === '/partner/scanner';

  // WA-002: one page_view per actual SPA pathname, never query/search values.
  // The tracker itself rejects non-public paths, non-consent and unavailable X-HUB.
  useEffect(() => {
    void trackXHubRoutePageView(location.pathname);
  }, [location.pathname]);

  // Map layout classes drive the fixed-toolbar geometry. Apply them before
  // paint so the shared desktop header can never briefly sit above / intercept
  // map controls during the first frame of a route load.
  useLayoutEffect(() => {
    document.body.classList.toggle('map-route-active', isMapRoute);
    document.body.classList.toggle('public-map-v10', location.pathname === '/map');
    document.body.classList.toggle('map-embed-active', isEmbedRoute);
    document.body.classList.toggle('map-picker-active', isPickerRoute);
    document.body.classList.toggle('halo-map-active', isHaloRoute);
    return () => {
      document.body.classList.remove('map-route-active');
      document.body.classList.remove('public-map-v10');
      document.body.classList.remove('map-embed-active');
      document.body.classList.remove('map-picker-active');
      document.body.classList.remove('halo-map-active');
    };
  }, [isMapRoute, isEmbedRoute, isPickerRoute, isHaloRoute, location.pathname]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const root = document.documentElement;
    let frame = 0;
    let observer = null;

    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden';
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
  }, [location.pathname]);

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
      isMapRoute ? 'map-app-shell' : '',
      isEmbedRoute ? 'map-embed-shell' : '',
      isPickerRoute ? 'map-picker-shell' : '',
      isHaloRoute ? 'halo-map-shell' : '',
      isProfileRoute ? 'profile-app-shell' : '',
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
      </main>

      {!isMapRoute && !isPartnerScannerRoute && !isEmbedRoute && <Footer />}
      {!isPartnerScannerRoute && !isEmbedRoute && <BottomNav />}
      {!isPartnerScannerRoute && !isEmbedRoute && <XHubAnalyticsConsent compactByDefault={isMapRoute} />}
    </div>
  );
}
