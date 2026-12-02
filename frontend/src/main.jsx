import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { router } from './routes.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { BrandProvider } from './context/BrandContext.jsx';
import { registerHolaPwa } from './pwa.js';
import { registerSoftLaunchVitals } from './softLaunchVitals.js';
import './style.css';
import './premium.css';
import './modern-ui.css';
import './map-fix.css';
import './directions.css';
import './trip-planner.css';
import './collections.css';
import './map-workspace.css';
import './footer.css';
import './community.css';
import './hola-ui-overhaul.css';
import './hola-home-redesign.css';
import './hola-blue-modern.css';
import './hola-home-modern.css';
import './category-modern.css';
import './hero-search-modern.css';
import './hero-map-polish.css';
import './home-reference.css';
import './advertisements.css';
import './community-rewards.css';
import './mobile-detail.css';
import './mobile-contribute.css';
import './contribute-polish-v3.css';
import './mobile-profile.css';
import './mobile-community.css';
import './mobile-admin-places.css';
import './mobile-final-pass.css';
import './brand-management.css';
import './admin-control-center.css';
import './ingestion-center.css';
import './profile-white-dashboard.css';
import './partner-scanner.css';
import './admin-readability.css';
import './developer-api.css';
import './reputation-v2.css';
import './reputation-v21.css';
import './reputation-v22.css';
import './reputation-v23.css';
import './community-verification.css';
import './community-verification-admin.css';
import './mobile-header-menu.css';
import './home-community-cleanup.css';
import './community-location-polish.css';
import './photo-scanner.css';
import './integration-secrets.css';
import './halo-hola-map.css';
import './halo-hola-scroll-fix.css';
import './discovery-v1.css';
import './mobile-map-clean.css';
import './mobile-map-overlap-fix.css';
import './map-mobile-layout-v4.css';
import './map-mobile-experience-v5.css';
import './desktop-map-clean.css';
import './header-clean-v2.css';
import './header-clean-mobile-bridge.css';
import './header-balanced-v3.css';
import './place-detail-readable.css';
import './place-detail-actions-v2.css';
import './desktop-map-search-overlap-fix.css';
import './desktop-map-header-restore.css';
import './desktop-map-sidebar-compact.css';
import './public-info.css';
import './explore.css';
import './marketplace.css';
import './profile-readability-fix.css';
import './auth-recovery-toggle.css';
import './header-desktop-v4.css';
/* Stability V3 must remain the final map stylesheet so legacy overrides cannot
   reintroduce the 100% browser zoom clipping/overlap bugs. */
import './map-stability-v3.css';
// Non-map mobile typography; does not override the route-specific map layout.
import './mobile-readability-v12.css';

registerSoftLaunchVitals();

const root = document.getElementById('root');
// Direct SEO place requests carry readable fallback markup in this mount point.
// React replaces it; remove only the legacy SEO stylesheet before mounting.
if (root?.hasAttribute('data-hola-place-prerender')) {
  document.head.querySelectorAll('link[data-hola-seo-fallback]').forEach(link => link.remove());
  root.removeAttribute('data-hola-place-prerender');
}

createRoot(root).render(
  <ToastProvider>
    <BrandProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </BrandProvider>
  </ToastProvider>
);

registerHolaPwa();
