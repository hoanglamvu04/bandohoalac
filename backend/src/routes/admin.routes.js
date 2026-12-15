import {reviewAiPlaceAdmin,enrichAiPlaceAdmin,rollbackAiPlaceAdmin,reopenAiPlaceAdmin,previewAiBatchAdmin,createAiBatchAdmin,aiPlaceHistoryAdmin,saveAiReviewAdmin} from '../controllers/aiPlaceReview.controller.js';
import {previewAiPlaceImport,stageAiPlaceImport,listAiPlaceImport,draftAiPlaceImport,rejectAiPlaceImport,uploadAiPlacePhotos} from '../controllers/aiPlaceImport.controller.js';
import {troSyncAdminStatus,troSyncAdminIssue,troSyncAdminRevoke} from '../controllers/trohoalacSync.controller.js';
import {readLocalProfileAdmin,writeLocalProfileAdmin} from '../controllers/localPlaceProfile.controller.js';
import { Router } from 'express';
import { getAdminHousing, patchAdminHousing } from '../controllers/adminHousing.controller.js';
import { searchContactsAdmin,getContactAdmin,createContactAdmin,patchContactAdmin,searchAssetsAdmin,getAssetAdmin,linkContactAdmin,updateInventoryAdmin } from '../controllers/adminHousingOps.controller.js';
import rateLimit from 'express-rate-limit';
import {
  getEmbedApplicationsAdmin,
  createEmbedGrantAdmin,
  approveEmbedRequestAdmin,
  rejectEmbedRequestAdmin,
  revokeEmbedGrantAdmin,
  rotateEmbedGrantAdmin
} from '../controllers/adminEmbed.controller.js';
import {
  adminCreateEmbedSchema,
  adminApproveEmbedSchema,
  adminRejectEmbedSchema,
  adminRotateEmbedSchema
} from '../validators/embed.validators.js';
import { getContributions, getContribution, getRealEstateDuplicates, getPendingPropertyRiskQueue, approve, reject } from '../controllers/admin.controller.js';
import { authenticate, authorize, requireAdminSecurity, requireCtvLevel } from '../middleware/auth.js';
import { adminOperationsOverview } from '../controllers/operations.controller.js';
import {
  adminListFeedback, adminReviewFeedback, adminVitalOverview
} from '../controllers/softLaunchV1.controller.js';
import { feedbackListSchema, feedbackReviewSchema } from '../validators/softLaunch.validators.js';
import { validateQuery } from '../validators/validate.js';
import { validateBody } from '../validators/validate.js';
import { rejectContributionSchema, propertyRiskQueueSchema } from '../validators/admin.validators.js';
import {
  archivePlaceAdmin,
  createPlaceAdmin,
  deletePlaceImageAdmin,
  getPlaceAdmin,
  listPlacesAdmin,
  makeCoverAdmin,
  updatePlaceAdmin,
  uploadPlaceImagesAdmin
} from '../controllers/adminPlaces.controller.js';
import {
  adminCreatePlaceSchema,
  adminUpdatePlaceSchema
} from '../validators/adminPlace.validators.js';
import { uploadPhotos, uploadSingleImage } from '../middleware/upload.js';
import {
  archiveAdvertisementAdmin,
  createAdvertisementAdmin,
  listAdvertisementsAdmin,
  updateAdvertisementAdmin,
  uploadAdvertisementImageAdmin
} from '../controllers/adminAdvertisements.controller.js';
import {
  adminCreateAdvertisementSchema,
  adminUpdateAdvertisementSchema
} from '../validators/advertisement.validators.js';
import {
  adjustUserWalletAdmin,
  assignPartnerAccessAdmin,
  getUserAdmin,
  listUsersAdmin,
  updatePartnerAccessAdmin,
  updateUserAdmin,
  updateUserReputationControlAdmin
} from '../controllers/adminUsers.controller.js';
import {
  adminAdjustWalletSchema,
  adminAssignPartnerAccessSchema,
  adminReputationControlSchema,
  adminUpdatePartnerAccessSchema,
  adminUpdateUserSchema
} from '../validators/adminUser.validators.js';
import {
  createPartnerAdminController,
  createVoucherCampaignAdminController,
  listPartnersAdminController,
  listVoucherCampaignsAdminController,
  listVoucherRedemptionsAdminController,
  markVoucherRedeemedAdminController,
  updatePartnerAdminController,
  updateVoucherCampaignAdminController
} from '../controllers/adminRewards.controller.js';
import {
  adminCreatePartnerSchema,
  adminCreateSettlementSchema,
  adminCreateVoucherSchema,
  adminUpdatePartnerSchema,
  adminUpdateVoucherSchema
} from '../validators/reward.validators.js';
import {
  createPartnerSettlementAdmin,
  listPartnerSettlementsAdmin,
  markPartnerSettlementPaidAdmin
} from '../controllers/adminSettlements.controller.js';
import {
  createMissionAdminController,
  listMissionsAdminController,
  updateMissionAdminController
} from '../controllers/missions.controller.js';
import {
  createMissionSchema,
  updateMissionSchema
} from '../validators/mission.validators.js';
import { listClaimsAdmin, reviewClaimAdmin } from '../controllers/placeClaims.controller.js';
import { reviewPlaceClaimSchema } from '../validators/placeClaim.validators.js';
import { listAuditLogsAdmin } from '../controllers/audit.controller.js';
import {
  deleteBrandAssetAdmin,
  getBrandAdmin,
  updateBrandAdmin,
  uploadBrandAssetAdmin
} from '../controllers/adminBrand.controller.js';
import { adminUpdateBrandSettingsSchema } from '../validators/brand.validators.js';
import {
  createDeveloperApiClientAdmin,
  createDeveloperApiKeyAdmin,
  getDeveloperApiOverviewAdmin,
  listDeveloperApiClientsAdmin,
  listDeveloperApiEndpointsAdmin,
  listDeveloperApiKeysAdmin,
  listDeveloperApiLogsAdmin,
  revokeDeveloperApiKeyAdmin,
  updateDeveloperApiClientAdmin,
  updateDeveloperApiEndpointAdmin,
  updateDeveloperApiSettingsAdmin
} from '../controllers/adminDeveloperApi.controller.js';
import {
  createDeveloperApiClientSchema,
  createDeveloperApiKeySchema,
  updateDeveloperApiClientSchema,
  updateDeveloperApiEndpointSchema,
  updateDeveloperApiSettingsSchema
} from '../validators/developerApi.validators.js';
import {
  approveHighConfidencePlaceImportsAdmin,
  approvePlaceImportAdmin,
  getPlaceImportStatsAdmin,
  getPoiCoverageAdmin,
  getPoiDiscoveryAdmin,
  getPoiCandidateReviewAdmin,
  getPoiSourcesAdmin,
  createPoiSourceAdmin,
  setPoiSourceStatusAdmin,
  removePoiSourceAdmin,
  searchPoiDiscoveryAdmin,
  listPlaceImportRunsAdmin,
  listPlaceImportsAdmin,
  rejectPlaceImportAdmin,
  startOverturePlaceScanAdmin,
  updatePlaceImportAdmin
} from '../controllers/adminPlaceImports.controller.js';
import {
  approvePhotoCandidateAdmin,
  getPhotoScannerStatsAdmin,
  listPhotoCandidatesAdmin,
  listPhotoScanRunsAdmin,
  rejectPhotoCandidateAdmin,
  startPhotoScanAdmin
} from '../controllers/adminPhotoScanner.controller.js';
import {
  deleteIntegrationAdmin,
  listIntegrationsAdmin,
  saveIntegrationAdmin,
  setBraveSearchEnabledAdmin,
  testIntegrationAdmin
} from '../controllers/adminIntegrations.controller.js';
import {
  auditCtvModerationAdmin,
  getDataQualityAdmin,
  listPlaceRevisionsAdmin,
  rollbackPlaceRevisionAdmin,
  verifyPlaceQualityAdmin
} from '../controllers/adminDataTrust.controller.js';
import {
  getIngestionOverviewAdmin,
  listIngestionJobsAdmin,
  listIngestionSourcesAdmin,
  runAllIngestionAdmin,
  runFreshnessSweepAdmin,
  runIngestionSourceAdmin,
  updateIngestionSourceAdmin
} from '../controllers/adminIngestion.controller.js';
import { updateIngestionSourceSchema } from '../validators/ingestion.validators.js';
import { getAdminLocalSeoPages, updateAdminLocalSeoPageStatus } from '../controllers/adminLocalSeo.controller.js';
import { updateLocalSeoPageStatusSchema } from '../validators/localSeo.validators.js';

const router = Router();
const ctvStaff = authorize('CTV', 'MODERATOR', 'ADMIN');
const dataStaff = authorize('MODERATOR', 'ADMIN');
const adminOnly = authorize('ADMIN');

router.use(authenticate);
router.use(requireAdminSecurity);

// Restricted to ADMIN + enforced 2FA by the shared admin router.
router.get('/operations/overview', adminOnly, adminOperationsOverview);
const troKeyLimiter=rateLimit({windowMs:60000,limit:5,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'hm9-admin-'+req.user.id});
router.get('/trohoalac-sync',adminOnly,troSyncAdminStatus);
router.post('/trohoalac-sync/key',adminOnly,troKeyLimiter,troSyncAdminIssue);
router.delete('/trohoalac-sync/key',adminOnly,troKeyLimiter,troSyncAdminRevoke);
router.get('/soft-launch/feedback', adminOnly, validateQuery(feedbackListSchema), adminListFeedback);
router.patch('/soft-launch/feedback/:id', adminOnly, validateBody(feedbackReviewSchema), adminReviewFeedback);
router.get('/soft-launch/vitals', adminOnly, adminVitalOverview);

router.get('/contributions', ctvStaff, getContributions);
// A scan can run at most 20 bounded PostGIS lookups. Restrict burst even
// for authenticated staff to protect production moderation latency.
const propertyRiskScanLimiter = rateLimit({
  windowMs: 60_000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Đã đạt giới hạn quét tin trong phút này.' }
});
router.get('/contributions/property-risk-queue', dataStaff,
  propertyRiskScanLimiter, validateQuery(propertyRiskQueueSchema),
  getPendingPropertyRiskQueue);
router.get('/contributions/:id', ctvStaff, getContribution);
router.get('/contributions/:id/duplicates', dataStaff, getRealEstateDuplicates);
router.post('/contributions/:id/approve', ctvStaff, approve);
router.post('/contributions/:id/reject', ctvStaff, validateBody(rejectContributionSchema), reject);
router.post('/contributions/:id/ctv-audit', adminOnly, auditCtvModerationAdmin);

router.get('/data-quality', ctvStaff, getDataQualityAdmin);

router.get('/ingestion', adminOnly, getIngestionOverviewAdmin);
router.get('/ingestion/sources', adminOnly, listIngestionSourcesAdmin);
router.get('/ingestion/jobs', adminOnly, listIngestionJobsAdmin);
router.patch('/ingestion/sources/:key', adminOnly, validateBody(updateIngestionSourceSchema), updateIngestionSourceAdmin);
router.post('/ingestion/sources/:key/run', adminOnly, runIngestionSourceAdmin);
router.post('/ingestion/run-all', adminOnly, runAllIngestionAdmin);
router.post('/ingestion/freshness/run', adminOnly, runFreshnessSweepAdmin);

router.get('/places/:id/revisions', ctvStaff, listPlaceRevisionsAdmin);
router.post('/places/:id/verify-quality', ctvStaff, requireCtvLevel(2), verifyPlaceQualityAdmin);
router.post('/places/:id/revisions/:revisionId/rollback', dataStaff, rollbackPlaceRevisionAdmin);

const aiImportLimiter=rateLimit({windowMs:60000,limit:15,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'ai-poi-'+req.user.id});
router.get('/ai-place-imports',adminOnly,listAiPlaceImport);
router.post('/ai-place-imports/preview',adminOnly,aiImportLimiter,previewAiPlaceImport);
router.post('/ai-place-imports',adminOnly,aiImportLimiter,stageAiPlaceImport);
router.post('/ai-place-imports/:id/draft',adminOnly,aiImportLimiter,draftAiPlaceImport);
router.post('/ai-place-imports/:id/reject',adminOnly,aiImportLimiter,rejectAiPlaceImport);
router.get('/ai-place-imports/history',adminOnly,aiPlaceHistoryAdmin);
router.post('/ai-place-imports/batch-preview',adminOnly,aiImportLimiter,previewAiBatchAdmin);
router.post('/ai-place-imports/batch-draft',adminOnly,aiImportLimiter,createAiBatchAdmin);
router.post('/ai-place-imports/:id/review',adminOnly,aiImportLimiter,reviewAiPlaceAdmin);
router.post('/ai-place-imports/:id/save-review',adminOnly,aiImportLimiter,saveAiReviewAdmin);
router.post('/ai-place-imports/:id/enrich',adminOnly,aiImportLimiter,enrichAiPlaceAdmin);
router.post('/ai-place-imports/:id/rollback',adminOnly,aiImportLimiter,rollbackAiPlaceAdmin);
router.post('/ai-place-imports/:id/reopen',adminOnly,aiImportLimiter,reopenAiPlaceAdmin);
router.post('/ai-place-imports/:id/photos',adminOnly,aiImportLimiter,uploadPhotos,uploadAiPlacePhotos);
router.get('/place-imports', ctvStaff, requireCtvLevel(2), listPlaceImportsAdmin);
router.get('/place-imports/runs', ctvStaff, requireCtvLevel(2), listPlaceImportRunsAdmin);
router.get('/place-imports/stats', ctvStaff, requireCtvLevel(2), getPlaceImportStatsAdmin);
router.get('/place-imports/coverage', adminOnly, getPoiCoverageAdmin);
// Fixed global limiter bounds provider spend within this process; use a
// provider-side quota as the cross-process hard spending limit.
const poiDiscoveryLimiter=rateLimit({windowMs:60000,limit:4,standardHeaders:true,legacyHeaders:false,keyGenerator:()=> 'poi-discovery-global'});
const poiSourceWriteLimiter=rateLimit({windowMs:60000,limit:10,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'poi-source-'+req.user.id});
router.get('/place-imports/sources',adminOnly,getPoiSourcesAdmin);
router.post('/place-imports/sources',adminOnly,poiSourceWriteLimiter,createPoiSourceAdmin);
router.patch('/place-imports/sources/:id/status',adminOnly,poiSourceWriteLimiter,setPoiSourceStatusAdmin);
router.delete('/place-imports/sources/:id',adminOnly,poiSourceWriteLimiter,removePoiSourceAdmin);
router.get('/place-imports/discovery',adminOnly,getPoiDiscoveryAdmin);
router.post('/place-imports/discovery/search',adminOnly,poiDiscoveryLimiter,searchPoiDiscoveryAdmin);
const poiCandidateReviewLimiter=rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'poi-review-'+req.user.id});
router.get('/place-imports/:id/review',adminOnly,poiCandidateReviewLimiter,getPoiCandidateReviewAdmin);
router.patch('/place-imports/:id', ctvStaff, requireCtvLevel(2), updatePlaceImportAdmin);
router.post('/place-imports/:id/approve', ctvStaff, requireCtvLevel(2), approvePlaceImportAdmin);
router.post('/place-imports/:id/reject', ctvStaff, requireCtvLevel(2), rejectPlaceImportAdmin);
router.post('/place-imports/scan', adminOnly, startOverturePlaceScanAdmin);
router.post('/place-imports/approve-high-confidence', adminOnly, approveHighConfidencePlaceImportsAdmin);

router.get('/photo-scanner', ctvStaff, requireCtvLevel(2), listPhotoCandidatesAdmin);
router.get('/photo-scanner/runs', ctvStaff, requireCtvLevel(2), listPhotoScanRunsAdmin);
router.get('/photo-scanner/stats', ctvStaff, requireCtvLevel(2), getPhotoScannerStatsAdmin);
router.post('/photo-scanner/scan', adminOnly, startPhotoScanAdmin);
router.post('/photo-scanner/:id/approve', ctvStaff, requireCtvLevel(2), approvePhotoCandidateAdmin);
router.post('/photo-scanner/:id/reject', ctvStaff, requireCtvLevel(2), rejectPhotoCandidateAdmin);

// Dedicated ADMIN-only property catalog; router-wide 2FA applies.
router.get('/housing', adminOnly, getAdminHousing);
const housingOpsWriteLimiter=rateLimit({windowMs:60000,limit:30,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'housing-admin-ops-'+req.user.id});
router.post('/housing/contacts/search',adminOnly,searchContactsAdmin);
router.post('/housing/contacts',adminOnly,housingOpsWriteLimiter,createContactAdmin);
router.get('/housing/contacts/:id',adminOnly,getContactAdmin);
router.patch('/housing/contacts/:id',adminOnly,housingOpsWriteLimiter,patchContactAdmin);
router.post('/housing/assets/search',adminOnly,searchAssetsAdmin);
router.get('/housing/assets/:id',adminOnly,getAssetAdmin);
router.post('/housing/assets/:id/contacts',adminOnly,housingOpsWriteLimiter,linkContactAdmin);
router.patch('/housing/assets/:id/rooms',adminOnly,housingOpsWriteLimiter,updateInventoryAdmin);
router.patch('/housing/:id', adminOnly, patchAdminHousing);

router.get('/places', ctvStaff, listPlacesAdmin);
router.get('/places/:id/local-profile',adminOnly,readLocalProfileAdmin);
router.put('/places/:id/local-profile',adminOnly,rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'local-profile-'+req.user.id}),writeLocalProfileAdmin);
router.get('/places/:id', ctvStaff, getPlaceAdmin);
router.post('/places', ctvStaff, requireCtvLevel(2), validateBody(adminCreatePlaceSchema), createPlaceAdmin);
router.patch('/places/:id', ctvStaff, requireCtvLevel(2), validateBody(adminUpdatePlaceSchema), updatePlaceAdmin);
router.post('/places/:id/images', ctvStaff, requireCtvLevel(2), uploadPhotos, uploadPlaceImagesAdmin);
router.post('/places/:id/images/:imageId/cover', ctvStaff, requireCtvLevel(2), makeCoverAdmin);
router.delete('/places/:id', dataStaff, archivePlaceAdmin);
router.delete('/places/:id/images/:imageId', dataStaff, deletePlaceImageAdmin);

router.get('/ads', adminOnly, listAdvertisementsAdmin);
router.post('/ads', adminOnly, validateBody(adminCreateAdvertisementSchema), createAdvertisementAdmin);
router.patch('/ads/:id', adminOnly, validateBody(adminUpdateAdvertisementSchema), updateAdvertisementAdmin);
router.delete('/ads/:id', adminOnly, archiveAdvertisementAdmin);
router.post('/ads/:id/image', adminOnly, uploadSingleImage, uploadAdvertisementImageAdmin);

router.get('/users', adminOnly, listUsersAdmin);
router.get('/users/:id', adminOnly, getUserAdmin);
router.patch('/users/:id', adminOnly, validateBody(adminUpdateUserSchema), updateUserAdmin);
router.post('/users/:id/wallet-adjustments', adminOnly, validateBody(adminAdjustWalletSchema), adjustUserWalletAdmin);
router.put('/users/:id/reputation-control', adminOnly, validateBody(adminReputationControlSchema), updateUserReputationControlAdmin);
router.post('/users/:id/partner-access', adminOnly, validateBody(adminAssignPartnerAccessSchema), assignPartnerAccessAdmin);
router.patch('/users/:id/partner-access/:membershipId', adminOnly, validateBody(adminUpdatePartnerAccessSchema), updatePartnerAccessAdmin);

router.get('/partners', adminOnly, listPartnersAdminController);
router.post('/partners', adminOnly, validateBody(adminCreatePartnerSchema), createPartnerAdminController);
router.patch('/partners/:id', adminOnly, validateBody(adminUpdatePartnerSchema), updatePartnerAdminController);

router.get('/vouchers', adminOnly, listVoucherCampaignsAdminController);
router.post('/vouchers', adminOnly, validateBody(adminCreateVoucherSchema), createVoucherCampaignAdminController);
router.patch('/vouchers/:id', adminOnly, validateBody(adminUpdateVoucherSchema), updateVoucherCampaignAdminController);
router.get('/voucher-redemptions', adminOnly, listVoucherRedemptionsAdminController);
router.post('/voucher-redemptions/:id/redeem', adminOnly, markVoucherRedeemedAdminController);

router.get('/settlements', adminOnly, listPartnerSettlementsAdmin);
router.post('/settlements', adminOnly, validateBody(adminCreateSettlementSchema), createPartnerSettlementAdmin);
router.post('/settlements/:id/paid', adminOnly, markPartnerSettlementPaidAdmin);

router.get('/place-claims', adminOnly, listClaimsAdmin);
router.post('/place-claims/:id/review', adminOnly, validateBody(reviewPlaceClaimSchema), reviewClaimAdmin);

router.get('/missions', adminOnly, listMissionsAdminController);
router.post('/missions', adminOnly, validateBody(createMissionSchema), createMissionAdminController);
router.patch('/missions/:id', adminOnly, validateBody(updateMissionSchema), updateMissionAdminController);

router.get('/audit', adminOnly, listAuditLogsAdmin);
router.get('/brand', adminOnly, getBrandAdmin);
router.patch('/brand', adminOnly, validateBody(adminUpdateBrandSettingsSchema), updateBrandAdmin);
router.post('/brand/assets', adminOnly, uploadSingleImage, uploadBrandAssetAdmin);
router.delete('/brand/assets/:id', adminOnly, deleteBrandAssetAdmin);

router.get('/integrations', adminOnly, listIntegrationsAdmin);
// Share the same limiter for Brave paid test and save actions; other existing
// integration providers keep their previous behavior. Provider-side quota
// is still required as the hard cross-process spending limit.
const braveSecretLimiter=rateLimit({windowMs:60000,limit:4,standardHeaders:true,legacyHeaders:false,keyGenerator:()=> 'brave-integration-global',skip:req=>String(req.params.provider||'').trim().toUpperCase()!=='BRAVE_SEARCH'});
router.post('/integrations/:provider/test', adminOnly, braveSecretLimiter, testIntegrationAdmin);
router.put('/integrations/:provider', adminOnly, braveSecretLimiter, saveIntegrationAdmin);
router.patch('/integrations/brave-search/status', adminOnly, setBraveSearchEnabledAdmin);
router.delete('/integrations/:provider', adminOnly, deleteIntegrationAdmin);

// Embedding grants are separate from private server-to-server Developer API keys.
router.get('/embed-applications', adminOnly, getEmbedApplicationsAdmin);
router.post('/embed-applications/direct', adminOnly, validateBody(adminCreateEmbedSchema), createEmbedGrantAdmin);
router.post('/embed-applications/:id/approve', adminOnly, validateBody(adminApproveEmbedSchema), approveEmbedRequestAdmin);
router.post('/embed-applications/:id/reject', adminOnly, validateBody(adminRejectEmbedSchema), rejectEmbedRequestAdmin);
router.post('/embed-applications/:id/revoke', adminOnly, revokeEmbedGrantAdmin);
router.post('/embed-applications/:id/rotate', adminOnly, validateBody(adminRotateEmbedSchema), rotateEmbedGrantAdmin);

router.get('/developer-api/overview', adminOnly, getDeveloperApiOverviewAdmin);
router.patch('/developer-api/settings', adminOnly, validateBody(updateDeveloperApiSettingsSchema), updateDeveloperApiSettingsAdmin);
router.get('/developer-api/clients', adminOnly, listDeveloperApiClientsAdmin);
router.post('/developer-api/clients', adminOnly, validateBody(createDeveloperApiClientSchema), createDeveloperApiClientAdmin);
router.patch('/developer-api/clients/:id', adminOnly, validateBody(updateDeveloperApiClientSchema), updateDeveloperApiClientAdmin);
router.get('/developer-api/keys', adminOnly, listDeveloperApiKeysAdmin);
router.post('/developer-api/keys', adminOnly, validateBody(createDeveloperApiKeySchema), createDeveloperApiKeyAdmin);
router.post('/developer-api/keys/:id/revoke', adminOnly, revokeDeveloperApiKeyAdmin);
router.get('/developer-api/endpoints', adminOnly, listDeveloperApiEndpointsAdmin);
router.patch('/developer-api/endpoints/:key', adminOnly, validateBody(updateDeveloperApiEndpointSchema), updateDeveloperApiEndpointAdmin);
router.get('/developer-api/logs', adminOnly, listDeveloperApiLogsAdmin);

router.get('/local-seo', adminOnly, getAdminLocalSeoPages);
router.patch('/local-seo/:id/status', adminOnly, validateBody(updateLocalSeoPageStatusSchema), updateAdminLocalSeoPageStatus);

export default router;
