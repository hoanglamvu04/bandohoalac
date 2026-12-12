import '../mapInteractionBridge.js';
import { useLocation } from 'react-router-dom';
import { useState } from 'react';
import '../map-experience-v2.css';
import '../discovery-v1.css';
import '../map-power-v3.css';
import '../map-mobile-place-fallback.css';
import '../map-ui-v8.css';
import '../map-mobile-v10.css';
import '../map-routing-v16.css';
import MapPage from './MapPage.jsx';
import MapSearchV2 from '../components/MapSearchV2.jsx';
import MapPinOverlay from '../components/MapPinOverlay.jsx';
import MapHaloFilterPortal from '../components/MapHaloFilterPortal.jsx';
import MapMobileLocationButton from '../components/MapMobileLocationButton.jsx';
import MapPowerOverlay from '../components/MapPowerOverlay.jsx';
import MapMobilePlaceFallback from '../components/MapMobilePlaceFallback.jsx';

export default function MapDiscoveryPage() {
  const { pathname } = useLocation();
  // Routing owns the foreground surface. Unmount independent preview/pin
  // overlays so their listeners, requests and markers cannot outlive it.
  const [routeDestination, setRouteDestination] = useState(null);
  const routing = Boolean(routeDestination);
  // Approved embeds share the discovery UI; local SEO maps keep their layout.
  const publicDiscovery = pathname === '/map' || pathname === '/embed';
  return (
    <div className={'map-discovery-v1 map-experience-v2' + (publicDiscovery ? ' map-ui-v8' : '') + (routing ? ' hm-routing-active' : '')}>
      <MapPage routeDestination={routeDestination} setRouteDestination={setRouteDestination} />
      <MapSearchV2 allowBasemap={!routing} />
      {!routing && <MapPinOverlay />}
      <MapHaloFilterPortal />
      <MapMobileLocationButton />
      {!routing && <MapPowerOverlay />}
      {!routing && <MapMobilePlaceFallback />}
    </div>
  );
}
