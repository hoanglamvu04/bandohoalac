import axios from 'axios';
import { hasHousingMetricsConsent } from '../lib/housingMetricsConsent.js';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5003/api').replace(/\/$/, '');
let accessToken = null;
let refreshPromise = null;

export const client = axios.create({ baseURL: API_URL, withCredentials: true });

try {
  localStorage.removeItem('hola_maps_token');
} catch {
  // Legacy token cleanup is best-effort only.
}

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

async function performRefreshRequest() {
  const response = await client.post('/auth/refresh', null, { skipRefreshRetry: true });
  const token = response.data?.token || null;
  setToken(token);
  return response;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (
      typeof navigator !== 'undefined' &&
      navigator.locks?.request
        ? navigator.locks.request('hola-auth-refresh', { mode: 'exclusive' }, performRefreshRequest)
        : performRefreshRequest()
    ).finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const status = error?.response?.status;
    const path = String(config?.url || '');

    if (
      status === 401 &&
      config &&
      !config.retryAfterRefresh &&
      !config.skipRefreshRetry &&
      !path.includes('/auth/login') &&
      !path.includes('/auth/register') &&
      !path.includes('/auth/refresh')
    ) {
      config.retryAfterRefresh = true;
      try {
        await refreshAccessToken();
        config.headers = config.headers || {};
        if (getToken()) config.headers.Authorization = 'Bearer ' + getToken();
        return client(config);
      } catch {
        setToken(null);
      }
    }

    return Promise.reject(error);
  }
);

export function getToken() {
  return accessToken;
}

export function setToken(token) {
  accessToken = token || null;
}

function unwrap(promise) {
  return promise.then((res) => res.data).catch((error) => {
    if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
      const cancelled = new Error('Request cancelled.');
      cancelled.name = 'AbortError';
      throw cancelled;
    }

    const message = error.response?.data?.error || error.message || 'Đã có lỗi xảy ra.';
    const wrapped = new Error(message);
    wrapped.status = error.response?.status;
    wrapped.retryAfter = error.response?.headers?.['retry-after'];
    wrapped.details = error.response?.data?.details || null;
    wrapped.code = wrapped.details?.code || error.response?.data?.code || null;
    throw wrapped;
  });
}

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
}

export function register(payload) {
  return unwrap(client.post('/auth/register', payload));
}

export function login(payload) {
  return unwrap(client.post('/auth/login', payload));
}

export function refreshSession() {
  return unwrap(refreshAccessToken());
}

export function logoutSession() {
  return unwrap(client.post('/auth/logout'));
}

export function getSecurityOverview() {
  return unwrap(client.get('/auth/security'));
}

export function changePassword(payload) {
  return unwrap(client.post('/auth/security/password', payload));
}

export function startTwoFactorSetup(password) {
  return unwrap(client.post('/auth/security/2fa/setup', { password }));
}

export function confirmTwoFactorSetup(code) {
  return unwrap(client.post('/auth/security/2fa/confirm', { code }));
}

export function regenerateTwoFactorRecoveryCodes(payload) {
  return unwrap(client.post('/auth/security/2fa/recovery-codes', payload));
}

export function disableTwoFactor(payload) {
  return unwrap(client.delete('/auth/security/2fa', { data: payload }));
}

export function revokeSecuritySession(sessionId) {
  return unwrap(client.delete('/auth/security/sessions/' + encodeURIComponent(sessionId)));
}

export function revokeAllSecuritySessions() {
  return unwrap(client.post('/auth/security/sessions/revoke-all'));
}

export function getMe() {
  return unwrap(client.get('/auth/me'));
}

export function getCategories() {
  return unwrap(client.get('/categories'));
}

export function getPlaces(params = {}, options = {}) {
  return unwrap(client.get('/places', {
    params: cleanParams(params),
    signal: options.signal
  }));
}

export function getTravelTimePlaces(params = {}, options = {}) {
  return unwrap(client.get('/places/travel-time', {
    params: cleanParams(params),
    signal: options.signal
  }));
}

export function getHousingListings(params = {}, options = {}) {
  return unwrap(client.get('/housing', {
    params: cleanParams(params),
    signal: options.signal
  }));
}

export function getHousingMarketInsights(params = {}, options = {}) {
  return unwrap(client.get('/housing/market-insights', {
    params: cleanParams(params), signal: options.signal
  }));
}

export function getHousingPublicAmenities(placeId, radius = 1000, options = {}) {
  return unwrap(client.get('/housing/' + encodeURIComponent(placeId) + '/amenities', {
    params: { radius }, signal: options.signal
  }));
}

export function compareHousing(params = {}, options = {}) {
  return unwrap(client.get('/housing/compare', {
    params: { ids: (params.ids || []).join(',') },
    signal: options.signal
  }));
}

export function listHousingSavedSearches() {
  return unwrap(client.get('/housing/saved-searches'));
}

export function createHousingSavedSearch(name, filters) {
  return unwrap(client.post('/housing/saved-searches', { name, filters }));
}

export function toggleHousingSavedSearch(id, enabled) {
  return unwrap(client.patch('/housing/saved-searches/' + encodeURIComponent(id), { enabled }));
}

export function deleteHousingSavedSearch(id) {
  return unwrap(client.delete('/housing/saved-searches/' + encodeURIComponent(id)));
}

export function getMyHousingListings() {
  return unwrap(client.get('/housing/mine'));
}

export function manageMyHousingListing(placeId, action, options = {}) {
  return unwrap(client.patch('/housing/' + encodeURIComponent(placeId) + '/manage', { action, ...options }));
}
export function createHousingViewing(placeId,startsAt,options={}) {
  return unwrap(client.post('/housing/'+encodeURIComponent(placeId)+'/viewings',{startsAt},{signal:options.signal}));
}
export function listMyHousingViewings(options={}) {
  return unwrap(client.get('/housing/viewings',{signal:options.signal}));
}
export function manageHousingViewing(id,action,options={}) {
  return unwrap(client.patch('/housing/viewings/'+encodeURIComponent(id),{action},{signal:options.signal}));
}

export function getHousingListing(placeId, options = {}) {
  return unwrap(client.get('/housing/' + encodeURIComponent(placeId), {
    signal: options.signal
  }));
}

// Sensitive contact is fetched only on an explicit, authenticated user click.
export function getHousingContact(placeId, options = {}) {
  return unwrap(client.get('/housing/' + encodeURIComponent(placeId) + '/contact', {
    headers: { 'Cache-Control': 'no-store', ...(hasHousingMetricsConsent() ? {'X-Hola-Housing-Stats':'1'} : {}) },
    signal: options.signal
  }));
}

export function getHomePlaceSections(limit = 8) {
  return unwrap(client.get('/places/home-sections', {
    params: { limit }
  }));
}

export function getFeaturedPlaces(limit = 4) {
  return unwrap(client.get('/places/featured', {
    params: { limit }
  }));
}

export function getPlace(id) {
  return unwrap(client.get('/places/' + encodeURIComponent(id)));
}

export function getPlaceTrust(id) {
  return unwrap(client.get('/places/' + encodeURIComponent(id) + '/trust'));
}

export function confirmPlaceActive(id) {
  return unwrap(client.post('/places/' + encodeURIComponent(id) + '/confirm-active'));
}

export function getPlaceBySlug(slug) {
  return unwrap(client.get('/places/slug/' + encodeURIComponent(slug)));
}

export function getNearbyPlaces(lat, lng, radius = 5000, filters = {}) {
  return unwrap(client.get('/places/nearby', {
    params: cleanParams({
      lat,
      lng,
      radius,
      category: filters.category,
      minRating: filters.minRating,
      limit: filters.limit,
      offset: filters.offset
    })
  }));
}

export function getPlacesInBounds(bounds, options = {}) {
  return unwrap(client.get('/places/bounds', {
    params: bounds,
    signal: options.signal
  }));
}

export function getDirections({
  originLat,
  originLng,
  destinationLat,
  destinationLng,
  profile = 'driving'
}) {
  return unwrap(client.get('/directions', {
    params: {
      originLat,
      originLng,
      destinationLat,
      destinationLng,
      profile
    }
  }));
}

export function getTripDirections({ stops = [], optimize = false, profile = 'driving' } = {}) {
  return unwrap(client.post('/directions/trip', {
    stops,
    optimize,
    profile
  }));
}

export function getMapLayers({ types = [], bounds } = {}, options = {}) {
  return unwrap(client.get('/map-layers', {
    params: cleanParams({
      types: Array.isArray(types) ? types.join(',') : types,
      west: bounds?.west,
      south: bounds?.south,
      east: bounds?.east,
      north: bounds?.north
    }),
    signal: options.signal
  }));
}

export function createMapLayerFeature(payload) {
  return unwrap(client.post('/map-layers', payload));
}

export function updateMapLayerFeature(id, payload) {
  return unwrap(client.patch('/map-layers/' + encodeURIComponent(id), payload));
}

export function archiveMapLayerFeature(id) {
  return unwrap(client.delete('/map-layers/' + encodeURIComponent(id)));
}

export function createContribution({
  type,
  placeId,
  location,
  place,
  reason,
  fieldKey,
  suggestedValue,
  severity,
  expiresHours,
  photos = []
}, options = {}) {
  const formData = new FormData();
  formData.append('type', type);
  if (placeId) formData.append('placeId', String(placeId));
  if (location) formData.append('location', JSON.stringify(location));
  if (place) formData.append('place', JSON.stringify(place));
  if (reason) formData.append('reason', reason);
  if (fieldKey) formData.append('fieldKey', fieldKey);
  if (suggestedValue) formData.append('suggestedValue', suggestedValue);
  if (severity) formData.append('severity', severity);
  if (expiresHours) formData.append('expiresHours', String(expiresHours));
  photos.forEach((file) => formData.append('photos', file));

  return unwrap(client.post('/contributions', formData, {
    onUploadProgress: options.onUploadProgress
  }));
}

export function confirmRoadStatus(id, verdict) {
  return unwrap(client.post(
    '/contributions/' + encodeURIComponent(id) + '/status-confirmation',
    { verdict }
  ));
}

export function getMyContributions() {
  return unwrap(client.get('/contributions/me'));
}

export function submitSoftLaunchFeedback(payload) {
  return unwrap(client.post('/soft-launch/feedback', payload, { skipRefreshRetry: true }));
}

export function getAdminSoftLaunchFeedback(params = {}, options = {}) {
  return unwrap(client.get('/admin/soft-launch/feedback', {
    params: cleanParams(params),
    signal: options.signal
  }));
}

export function reviewAdminSoftLaunchFeedback(id, payload) {
  return unwrap(client.patch('/admin/soft-launch/feedback/' + encodeURIComponent(id), payload));
}

export function getAdminSoftLaunchVitals(options = {}) {
  return unwrap(client.get('/admin/soft-launch/vitals', { signal: options.signal }));
}

export function getAdminOperationsOverview() {
  return unwrap(client.get('/admin/operations/overview'));
}

export function getAdminContributions(params = {}) {
  return unwrap(client.get('/admin/contributions', { params: cleanParams(params) }));
}

export function getAdminContribution(id) {
  return unwrap(client.get('/admin/contributions/' + encodeURIComponent(id)));
}

export function approveContribution(id) {
  return unwrap(client.post('/admin/contributions/' + encodeURIComponent(id) + '/approve'));
}

export function rejectContribution(id, reason) {
  return unwrap(client.post('/admin/contributions/' + encodeURIComponent(id) + '/reject', { reason }));
}

export function getUserProfile(id) {
  return unwrap(client.get('/users/' + encodeURIComponent(id) + '/profile'));
}

export function getLeaderboard(limit = 20, period = 'month') {
  return unwrap(client.get('/leaderboard', { params: { limit, period } }));
}

export function getPlaceReviews(id, params = {}) {
  return unwrap(client.get('/places/' + encodeURIComponent(id) + '/reviews', {
    params: cleanParams(params)
  }));
}

export function getPlaceMe(id) {
  return unwrap(client.get('/places/' + encodeURIComponent(id) + '/me'));
}

export function savePlaceReview(id, payload) {
  return unwrap(client.put('/places/' + encodeURIComponent(id) + '/review', payload));
}

export function deletePlaceReview(id) {
  return unwrap(client.delete('/places/' + encodeURIComponent(id) + '/review'));
}

export function addFavorite(id) {
  return unwrap(client.post('/places/' + encodeURIComponent(id) + '/favorite'));
}

export function removeFavorite(id) {
  return unwrap(client.delete('/places/' + encodeURIComponent(id) + '/favorite'));
}

export function getMyFavorites() {
  return unwrap(client.get('/places/favorites/me'));
}

export function getLocalSeoPage(slug) {
  return unwrap(client.get('/local-seo/' + encodeURIComponent(slug)));
}

export function getAdminLocalSeoPages() {
  return unwrap(client.get('/admin/local-seo'));
}

export function updateAdminLocalSeoPageStatus(id, status) {
  return unwrap(client.patch('/admin/local-seo/' + encodeURIComponent(id) + '/status', { status }));
}

export function getMyCollections() {
  return unwrap(client.get('/collections/mine'));
}

export function getCollection(id) {
  return unwrap(client.get('/collections/' + encodeURIComponent(id)));
}

export function getPublicCollection(slug) {
  return unwrap(client.get('/collections/public/' + encodeURIComponent(slug)));
}

export function createCollection(payload) {
  return unwrap(client.post('/collections', payload));
}

export function updateCollection(id, payload) {
  return unwrap(client.patch('/collections/' + encodeURIComponent(id), payload));
}

export function deleteCollection(id) {
  return unwrap(client.delete('/collections/' + encodeURIComponent(id)));
}

export function addCollectionPlace(id, placeId) {
  return unwrap(client.post('/collections/' + encodeURIComponent(id) + '/places', { placeId }));
}

export function removeCollectionPlace(id, placeId) {
  return unwrap(client.delete(
    '/collections/' + encodeURIComponent(id) + '/places/' + encodeURIComponent(placeId)
  ));
}

export function replaceCollectionPlaces(id, placeIds) {
  return unwrap(client.put('/collections/' + encodeURIComponent(id) + '/places', { placeIds }));
}

export function getNotifications(params = {}) {
  return unwrap(client.get('/notifications', { params: cleanParams(params) }));
}

export function markNotificationRead(id) {
  return unwrap(client.post('/notifications/' + encodeURIComponent(id) + '/read'));
}

export function markAllNotificationsRead() {
  return unwrap(client.post('/notifications/read-all'));
}

export function getAdminPlaceImports(params = {}) {
  return unwrap(client.get('/admin/place-imports', { params: cleanParams(params) }));
}

export function getAdminPoiDiscovery() {
  return unwrap(client.get('/admin/place-imports/discovery'));
}
export function searchAdminPoiDiscovery(taskId) {
  return unwrap(client.post('/admin/place-imports/discovery/search', {taskId}));
}

export function getAdminPoiCandidateReview(id) {
  return unwrap(client.get('/admin/place-imports/'+encodeURIComponent(id)+'/review'));
}

export function getAdminPoiCoverage() {
  return unwrap(client.get('/admin/place-imports/coverage'));
}

export function getAdminPlaceImportStats() {
  return unwrap(client.get('/admin/place-imports/stats'));
}

export function getAdminPlaceImportRuns(params = {}) {
  return unwrap(client.get('/admin/place-imports/runs', { params: cleanParams(params) }));
}

export function startAdminOverturePlaceScan(payload = {}) {
  return unwrap(client.post('/admin/place-imports/scan', payload));
}

export function updateAdminPlaceImport(id, payload) {
  return unwrap(client.patch('/admin/place-imports/' + encodeURIComponent(id), payload));
}

export function approveAdminPlaceImport(id) {
  return unwrap(client.post('/admin/place-imports/' + encodeURIComponent(id) + '/approve'));
}

export function rejectAdminPlaceImport(id) {
  return unwrap(client.post('/admin/place-imports/' + encodeURIComponent(id) + '/reject'));
}

export function approveAdminHighConfidencePlaceImports(payload = {}) {
  return unwrap(client.post('/admin/place-imports/approve-high-confidence', payload));
}

export function getAdminPlaces(params = {}) {
  return unwrap(client.get('/admin/places', { params: cleanParams(params) }));
}

export function getAdminPlace(id) {
  return unwrap(client.get('/admin/places/' + encodeURIComponent(id)));
}

export function createAdminPlace(payload) {
  return unwrap(client.post('/admin/places', payload));
}

export function updateAdminPlace(id, payload) {
  return unwrap(client.patch('/admin/places/' + encodeURIComponent(id), payload));
}

export function archiveAdminPlace(id) {
  return unwrap(client.delete('/admin/places/' + encodeURIComponent(id)));
}

export function uploadAdminPlaceImages(id, photos = []) {
  const formData = new FormData();
  photos.forEach((file) => formData.append('photos', file));
  return unwrap(client.post('/admin/places/' + encodeURIComponent(id) + '/images', formData));
}

export function setAdminPlaceCover(id, imageId) {
  return unwrap(client.post(
    '/admin/places/' + encodeURIComponent(id) + '/images/' + encodeURIComponent(imageId) + '/cover'
  ));
}

export function deleteAdminPlaceImage(id, imageId) {
  return unwrap(client.delete(
    '/admin/places/' + encodeURIComponent(id) + '/images/' + encodeURIComponent(imageId)
  ));
}



export function getAdvertisements() {
  return unwrap(client.get('/ads'));
}

export function hideAdvertisementsToday() {
  return unwrap(client.post('/ads/hide-today'));
}

export function getAdminAdvertisements() {
  return unwrap(client.get('/admin/ads'));
}

export function createAdminAdvertisement(payload) {
  return unwrap(client.post('/admin/ads', payload));
}

export function updateAdminAdvertisement(id, payload) {
  return unwrap(client.patch('/admin/ads/' + encodeURIComponent(id), payload));
}

export function archiveAdminAdvertisement(id) {
  return unwrap(client.delete('/admin/ads/' + encodeURIComponent(id)));
}

export function uploadAdminAdvertisementImage(id, image) {
  const formData = new FormData();
  formData.append('image', image);
  return unwrap(client.post('/admin/ads/' + encodeURIComponent(id) + '/image', formData));
}



export function getAdminUsers(params = {}) {
  return unwrap(client.get('/admin/users', { params: cleanParams(params) }));
}

export function getAdminUser(id) {
  return unwrap(client.get('/admin/users/' + encodeURIComponent(id)));
}

export function updateAdminUser(id, payload) {
  return unwrap(client.patch('/admin/users/' + encodeURIComponent(id), payload));
}

export function adjustAdminUserWallet(id, payload) {
  return unwrap(client.post(
    '/admin/users/' + encodeURIComponent(id) + '/wallet-adjustments',
    payload
  ));
}

export function assignAdminUserPartnerAccess(id, payload) {
  return unwrap(client.post(
    '/admin/users/' + encodeURIComponent(id) + '/partner-access',
    payload
  ));
}

export function updateAdminUserPartnerAccess(id, membershipId, payload) {
  return unwrap(client.patch(
    '/admin/users/' + encodeURIComponent(id) +
      '/partner-access/' + encodeURIComponent(membershipId),
    payload
  ));
}

export function getAdminPartners(params = {}) {
  return unwrap(client.get('/admin/partners', { params: cleanParams(params) }));
}

export function createAdminPartner(payload) {
  return unwrap(client.post('/admin/partners', payload));
}

export function updateAdminPartner(id, payload) {
  return unwrap(client.patch('/admin/partners/' + encodeURIComponent(id), payload));
}

export function getAdminVouchers(params = {}) {
  return unwrap(client.get('/admin/vouchers', { params: cleanParams(params) }));
}

export function createAdminVoucher(payload) {
  return unwrap(client.post('/admin/vouchers', payload));
}

export function updateAdminVoucher(id, payload) {
  return unwrap(client.patch('/admin/vouchers/' + encodeURIComponent(id), payload));
}

export function getAdminVoucherRedemptions(params = {}) {
  return unwrap(client.get('/admin/voucher-redemptions', { params: cleanParams(params) }));
}

export function markAdminVoucherRedeemed(id) {
  return unwrap(client.post('/admin/voucher-redemptions/' + encodeURIComponent(id) + '/redeem'));
}

export function getRewards() {
  return unwrap(client.get('/rewards'));
}

export function getMyRewards() {
  return unwrap(client.get('/rewards/me'));
}

export function redeemReward(id) {
  return unwrap(client.post('/rewards/' + encodeURIComponent(id) + '/redeem'));
}



export function getMissions() {
  return unwrap(client.get('/missions'));
}

export function getAdminMissions(params = {}) {
  return unwrap(client.get('/admin/missions', { params: cleanParams(params) }));
}

export function createAdminMission(payload) {
  return unwrap(client.post('/admin/missions', payload));
}

export function updateAdminMission(id, payload) {
  return unwrap(client.patch('/admin/missions/' + encodeURIComponent(id), payload));
}

export function createPlaceClaim(payload) {
  return unwrap(client.post('/place-claims', payload));
}

export function getMyPlaceClaims() {
  return unwrap(client.get('/place-claims/me'));
}

export function getAdminPlaceClaims(params = {}) {
  return unwrap(client.get('/admin/place-claims', { params: cleanParams(params) }));
}

export function reviewAdminPlaceClaim(id, payload) {
  return unwrap(client.post('/admin/place-claims/' + encodeURIComponent(id) + '/review', payload));
}

export function getPartnerDashboard() {
  return unwrap(client.get('/partner/dashboard'));
}

export function getPartnerScannerState() {
  return unwrap(client.get('/partner/scanner'));
}

export function startPartnerShift(payload) {
  return unwrap(client.post('/partner/shifts', payload));
}

export function endPartnerShift(id) {
  return unwrap(client.post('/partner/shifts/' + encodeURIComponent(id) + '/end'));
}

export function getPartnerReconciliation(params = {}) {
  return unwrap(client.get('/partner/reconciliation', { params: cleanParams(params) }));
}

export function inspectPartnerVoucher(payload) {
  return unwrap(client.post('/partner/vouchers/inspect', payload));
}

export function usePartnerVoucher(id, payload = {}) {
  return unwrap(client.post(
    '/partner/vouchers/' + encodeURIComponent(id) + '/use',
    payload
  ));
}

export function redeemPartnerVoucher(code) {
  return unwrap(client.post('/partner/redeem', { code }));
}

export function addPartnerStaff(payload) {
  return unwrap(client.post('/partner/staff', payload));
}

export function updatePartnerStaffStatus(id, payload) {
  return unwrap(client.patch('/partner/staff/' + encodeURIComponent(id), payload));
}

export function updatePartnerManagedPlace(id, payload) {
  return unwrap(client.patch('/partner/places/' + encodeURIComponent(id), payload));
}

export function getAdminPartnerSettlements(params = {}) {
  return unwrap(client.get('/admin/settlements', { params: cleanParams(params) }));
}

export function createAdminPartnerSettlement(payload) {
  return unwrap(client.post('/admin/settlements', payload));
}

export function markAdminPartnerSettlementPaid(id) {
  return unwrap(client.post('/admin/settlements/' + encodeURIComponent(id) + '/paid'));
}

export function getAdminAuditLogs(params = {}) {
  return unwrap(client.get('/admin/audit', { params: cleanParams(params) }));
}



export function getBrandSettings() {
  return unwrap(client.get('/brand'));
}

export function getAdminBrand() {
  return unwrap(client.get('/admin/brand'));
}

export function updateAdminBrand(payload) {
  return unwrap(client.patch('/admin/brand', payload));
}

export function uploadAdminBrandAsset({ name, assetType, image }) {
  const formData = new FormData();
  formData.append('name', name);
  formData.append('assetType', assetType);
  formData.append('image', image);
  return unwrap(client.post('/admin/brand/assets', formData));
}

export function deleteAdminBrandAsset(id) {
  return unwrap(client.delete('/admin/brand/assets/' + encodeURIComponent(id)));
}


export function getPublicOpenApi() {
  return unwrap(client.get('/public/v1/openapi.json'));
}

// Public embed identifiers (embedKey) are intended for iframe URLs and are
// deliberately independent of PRIVATE server-to-server Developer API keys.
export function createEmbedRequest(payload) {
  return unwrap(client.post('/embed/requests', payload));
}

export function getMyEmbedRequests() {
  return unwrap(client.get('/embed/requests/mine'));
}

export function getAdminEmbedApplications() {
  return unwrap(client.get('/admin/embed-applications'));
}

export function createAdminEmbedGrant(payload) {
  return unwrap(client.post('/admin/embed-applications/direct', payload));
}

export function approveAdminEmbedRequest(id, payload = {}) {
  return unwrap(client.post('/admin/embed-applications/' + encodeURIComponent(id) + '/approve', payload));
}

export function rejectAdminEmbedRequest(id, reason) {
  return unwrap(client.post('/admin/embed-applications/' + encodeURIComponent(id) + '/reject', { reason }));
}

export function revokeAdminEmbedGrant(id) {
  return unwrap(client.post('/admin/embed-applications/' + encodeURIComponent(id) + '/revoke'));
}

export function rotateAdminEmbedGrant(id, payload = {}) {
  return unwrap(client.post('/admin/embed-applications/' + encodeURIComponent(id) + '/rotate', payload));
}

export function getAdminDeveloperApiOverview() {
  return unwrap(client.get('/admin/developer-api/overview'));
}

export function updateAdminDeveloperApiSettings(payload) {
  return unwrap(client.patch('/admin/developer-api/settings', payload));
}

export function getAdminDeveloperApiClients() {
  return unwrap(client.get('/admin/developer-api/clients'));
}

export function createAdminDeveloperApiClient(payload) {
  return unwrap(client.post('/admin/developer-api/clients', payload));
}

export function updateAdminDeveloperApiClient(id, payload) {
  return unwrap(client.patch('/admin/developer-api/clients/' + encodeURIComponent(id), payload));
}

export function getAdminDeveloperApiKeys(params = {}) {
  return unwrap(client.get('/admin/developer-api/keys', { params: cleanParams(params) }));
}

export function createAdminDeveloperApiKey(payload) {
  return unwrap(client.post('/admin/developer-api/keys', payload));
}

export function revokeAdminDeveloperApiKey(id) {
  return unwrap(client.post('/admin/developer-api/keys/' + encodeURIComponent(id) + '/revoke'));
}

export function getAdminDeveloperApiEndpoints() {
  return unwrap(client.get('/admin/developer-api/endpoints'));
}

export function updateAdminDeveloperApiEndpoint(key, payload) {
  return unwrap(client.patch('/admin/developer-api/endpoints/' + encodeURIComponent(key), payload));
}

export function getAdminDeveloperApiLogs(params = {}) {
  return unwrap(client.get('/admin/developer-api/logs', { params: cleanParams(params) }));
}


export function getExploreArticles(params = {}, options = {}) {
  return unwrap(client.get('/explore', {
    params: cleanParams(params),
    signal: options.signal
  }));
}

export function getExploreArticle(slug, options = {}) {
  return unwrap(client.get('/explore/' + encodeURIComponent(slug), {
    signal: options.signal
  }));
}


export function getAdminIngestionOverview() {
  return unwrap(client.get('/admin/ingestion'));
}

export function getAdminIngestionSources() {
  return unwrap(client.get('/admin/ingestion/sources'));
}

export function getAdminIngestionJobs(params = {}) {
  return unwrap(client.get('/admin/ingestion/jobs', { params: cleanParams(params) }));
}

export function updateAdminIngestionSource(key, payload) {
  return unwrap(client.patch(
    '/admin/ingestion/sources/' + encodeURIComponent(key),
    payload
  ));
}

export function runAdminIngestionSource(key) {
  return unwrap(client.post(
    '/admin/ingestion/sources/' + encodeURIComponent(key) + '/run'
  ));
}

export function runAdminIngestionCycle() {
  return unwrap(client.post('/admin/ingestion/run-all'));
}

export function runAdminFreshnessSweep(payload = {}) {
  return unwrap(client.post('/admin/ingestion/freshness/run', payload));
}


export { API_URL };

export function recordHousingDetailView(placeId){
  if(!hasHousingMetricsConsent())return Promise.resolve();
  return unwrap(client.post('/housing/'+encodeURIComponent(placeId)+'/detail-view',{},{
    headers:{'X-Hola-Housing-Stats':'1'},skipRefreshRetry:true
  }));
}

export function getHousingHistory(placeId,options={}){
 return unwrap(client.get('/housing/'+encodeURIComponent(placeId)+'/history',{signal:options.signal}));
}
export function getSimilarHousing(placeId,options={}){
 return unwrap(client.get('/housing/'+encodeURIComponent(placeId)+'/similar',{signal:options.signal}));
}

export function getHousingMarketGrid(params,options={}){
 return unwrap(client.get('/housing/market-grid',{params:cleanParams(params),signal:options.signal}));
}
export function getHousingMarketTrend(params,options={}){
 return unwrap(client.get('/housing/market-trend',{params:cleanParams(params),signal:options.signal}));
}

export function searchHousingArea(payload){return unwrap(client.post('/housing/area-search',payload));}
export function searchRouteCorridor(payload){return unwrap(client.post('/directions/corridor',payload));}
export function getMapAreaSummary(params){return unwrap(client.get('/map-layers/area-summary',{params}));}

export const getBusinessCatalog=(id)=>unwrap(client.get('/business/places/'+encodeURIComponent(id)+'/services'));
export const getManagedBusinessCatalog=(id)=>unwrap(client.get('/business/places/'+encodeURIComponent(id)+'/manage'));
export const createBusinessService=(id,payload)=>unwrap(client.post('/business/places/'+encodeURIComponent(id)+'/services',payload));
export const setBusinessServiceActive=(id,sid,active)=>unwrap(client.patch('/business/places/'+encodeURIComponent(id)+'/services/'+encodeURIComponent(sid),{active}));
export const createBusinessRequest=(id,startsAt)=>unwrap(client.post('/business/services/'+encodeURIComponent(id)+'/requests',{startsAt}));
export const getMyBusinessRequests=(id)=>unwrap(client.get('/business/places/'+encodeURIComponent(id)+'/my-requests'));
export const getBusinessInbox=(id)=>unwrap(client.get('/business/places/'+encodeURIComponent(id)+'/inbox'));
export const actBusinessRequest=(id,action)=>unwrap(client.patch('/business/requests/'+encodeURIComponent(id),{action}));

export const getHousingPriceReference=(id,options={})=>unwrap(client.get('/housing/'+encodeURIComponent(id)+'/price-reference',{signal:options.signal}));

const ct=(path)=>'/community-tools'+path;
export const getPublicRoomTypes=id=>unwrap(client.get(ct('/housing/'+encodeURIComponent(id)+'/rooms')));
export const getOwnRoomTypes=id=>unwrap(client.get(ct('/housing/'+encodeURIComponent(id)+'/manage')));
export const submitRoomTypes=(id,payload)=>unwrap(client.post(ct('/housing/'+encodeURIComponent(id)+'/proposals'),payload));
export const cancelRoomTypes=(id,rid)=>unwrap(client.delete(ct('/housing/'+encodeURIComponent(id)+'/proposals/'+encodeURIComponent(rid))));
export const getRoomQueue=()=>unwrap(client.get(ct('/admin/rooms')));
export const reviewRoomTypes=(id,action)=>unwrap(client.patch(ct('/admin/rooms/'+encodeURIComponent(id)),{action}));
export const getPlaceQA=id=>unwrap(client.get(ct('/places/'+encodeURIComponent(id)+'/qa')));
export const submitPlaceQA=(id,payload)=>unwrap(client.post(ct('/places/'+encodeURIComponent(id)+'/qa'),payload));
export const reportPlaceQA=(id,pid,reason)=>unwrap(client.post(ct('/places/'+encodeURIComponent(id)+'/qa/'+encodeURIComponent(pid)+'/report'),{reason}));
export const getQAQueue=()=>unwrap(client.get(ct('/admin/qa')));
export const reviewPlaceQA=(id,action)=>unwrap(client.patch(ct('/admin/qa/'+encodeURIComponent(id)),{action}));

export const getAdvertiserStatus=id=>unwrap(client.get(ct('/housing/'+encodeURIComponent(id)+'/advertiser-status')));
export const getMyAdvertiserReview=id=>unwrap(client.get(ct('/housing/'+encodeURIComponent(id)+'/advertiser-review')));
export const requestAdvertiserReview=id=>unwrap(client.post(ct('/housing/'+encodeURIComponent(id)+'/advertiser-review'),{}));
export const getAdvertiserReviewQueue=()=>unwrap(client.get(ct('/admin/advertiser-reviews')));
export const reviewAdvertiserRole=(id,payload)=>unwrap(client.patch(ct('/admin/advertiser-reviews/'+encodeURIComponent(id)),payload));
export const getMyEventProposals=id=>unwrap(client.get(ct('/places/'+encodeURIComponent(id)+'/event-proposals')));
export const submitCommunityEvent=(id,payload)=>unwrap(client.post(ct('/places/'+encodeURIComponent(id)+'/event-proposals'),payload));
export const getCommunityEventQueue=()=>unwrap(client.get(ct('/admin/events')));
export const reviewCommunityEvent=(id,payload)=>unwrap(client.patch(ct('/admin/events/'+encodeURIComponent(id)),payload));

export function getAdminPoiSources(){return unwrap(client.get('/admin/place-imports/sources'));}
export function createAdminPoiSource(payload){return unwrap(client.post('/admin/place-imports/sources',payload));}
export function setAdminPoiSourceStatus(id,enabled){return unwrap(client.patch('/admin/place-imports/sources/'+encodeURIComponent(id)+'/status',{enabled}));}
export function removeAdminPoiSource(id){return unwrap(client.delete('/admin/place-imports/sources/'+encodeURIComponent(id)));}

// Local First: one detail request, never include menu JSON in map marker lists.
export function getLocalPlaceProfile(id,options={}){return unwrap(client.get('/places/'+encodeURIComponent(id)+'/local-profile',options));}
export function getAdminLocalPlaceProfile(id,options={}){return unwrap(client.get('/admin/places/'+encodeURIComponent(id)+'/local-profile',options));}
export function saveAdminLocalPlaceProfile(id,payload){return unwrap(client.put('/admin/places/'+encodeURIComponent(id)+'/local-profile',payload));}

export function getTroMapHousing(params={},options={}){
 return unwrap(client.get('/housing/trohoalac-map',{params:cleanParams(params),signal:options.signal}));
}
export function getTroSyncStatus(){return unwrap(client.get('/admin/trohoalac-sync'));}
export function issueTroSyncKey(){return unwrap(client.post('/admin/trohoalac-sync/key',{}));}
export function revokeTroSyncKey(){return unwrap(client.delete('/admin/trohoalac-sync/key'));}

export const previewAiPlaceImport=payload=>unwrap(client.post('/admin/ai-place-imports/preview',payload));
export const stageAiPlaceImport=payload=>unwrap(client.post('/admin/ai-place-imports',payload));
export const getAiPlaceImports=params=>unwrap(client.get('/admin/ai-place-imports',{params:cleanParams(params)}));
export const createAiPlaceDraft=(id,payload)=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/draft',payload));
export const rejectAiPlaceImport=id=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/reject',{}));
export function uploadAiPlacePhotos(id,photos,rights){
 const body=new FormData();body.append('rights',rights.rights);body.append('permissionRef',rights.permissionRef);
 photos.forEach(file=>body.append('photos',file));
 return unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/photos',body));
}

export const reviewAiPlaceImport=(id,payload)=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/review',payload));
export const saveAiPlaceReview=(id,payload)=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/save-review',payload));
export const enrichAiPlaceImport=(id,payload)=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/enrich',payload));
export const rollbackAiPlaceImport=id=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/rollback',{confirmed:true}));
export const reopenAiPlaceImport=id=>unwrap(client.post('/admin/ai-place-imports/'+encodeURIComponent(id)+'/reopen',{confirmed:true}));
export const previewAiPlaceBatch=ids=>unwrap(client.post('/admin/ai-place-imports/batch-preview',{ids}));
export const createAiPlaceBatch=items=>unwrap(client.post('/admin/ai-place-imports/batch-draft',{items,confirmed:true}));
export const getAiPlaceHistory=params=>unwrap(client.get('/admin/ai-place-imports/history',{params:cleanParams(params)}));
