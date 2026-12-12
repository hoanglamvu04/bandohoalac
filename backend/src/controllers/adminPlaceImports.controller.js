import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { getPoiCoverageAudit } from '../services/poiCoverage.service.js';
import {getPoiSourceRegistry,changePoiSourceRegistry} from '../services/poiSourceRegistry.service.js';
import { getPoiCandidateReview } from '../services/poiCandidateReview.service.js';
import { getPoiDiscoveryPlan, searchPoiTask } from '../services/poiDiscovery.service.js';
import {
  approveHighConfidenceImportedPlaces,
  approveImportedPlace,
  getImportedPlacesStats,
  listImportedPlaces,
  rejectImportedPlace,
  updateImportedPlace
} from '../services/placeImport.service.js';
import {
  auditContextFromRequest,
  writeAuditLog
} from '../services/audit.service.js';
import {
  listPlaceImportRuns,
  startOverturePlaceScan, startOsmPlaceScan, startLicensedPoiFeedScan
} from '../services/placeImportRun.service.js';

export const listPlaceImportsAdmin = asyncHandler(async (req, res) => {
  const [items, stats] = await Promise.all([
    listImportedPlaces({
      q: req.query.q,
      source: req.query.source || 'OVERTURE',
      status: req.query.status || 'ALL',
      minConfidence: req.query.minConfidence,
      quality: req.query.quality || 'ALL',
      zoneId: req.query.zoneId || 'ALL',
      limit: req.query.limit,
      offset: req.query.offset
    }),
    getImportedPlacesStats({source:req.query.source||'OVERTURE'})
  ]);

  res.json({ items, stats });
});

export const getPlaceImportStatsAdmin = asyncHandler(async (req, res) => {
  res.json(await getImportedPlacesStats({source:req.query.source||'OVERTURE'}));
});

export const updatePlaceImportAdmin = asyncHandler(async (req, res) => {
  const item = await updateImportedPlace(req.params.id, {
    name: req.body.name,
    address: req.body.address,
    phone: req.body.phone,
    website: req.body.website,
    mappedCategorySlug: req.body.mappedCategorySlug
  });

  await writeAuditLog({
    actorUserId: req.user.id,
    action: 'PLACE_IMPORT_UPDATE',
    entityType: 'IMPORTED_PLACE',
    entityId: req.params.id,
    metadata: {
      mappedCategorySlug: req.body.mappedCategorySlug || null
    },
    ...auditContextFromRequest(req)
  });

  res.json({ ok: true, item });
});

export const approvePlaceImportAdmin = asyncHandler(async (req, res) => {
  const result = await approveImportedPlace(req.params.id, req.user.id);

  await writeAuditLog({
    actorUserId: req.user.id,
    action: 'PLACE_IMPORT_APPROVE',
    entityType: 'IMPORTED_PLACE',
    entityId: req.params.id,
    metadata: { placeId: result.placeId },
    ...auditContextFromRequest(req)
  });

  res.status(result.alreadyApproved ? 200 : 201).json(result);
});

export const rejectPlaceImportAdmin = asyncHandler(async (req, res) => {
  const result = await rejectImportedPlace(req.params.id, req.user.id);

  await writeAuditLog({
    actorUserId: req.user.id,
    action: 'PLACE_IMPORT_REJECT',
    entityType: 'IMPORTED_PLACE',
    entityId: req.params.id,
    ...auditContextFromRequest(req)
  });

  res.json(result);
});

export const approveHighConfidencePlaceImportsAdmin = asyncHandler(async (req, res) => {
  const result = await approveHighConfidenceImportedPlaces({
    reviewerId: req.user.id,
    minConfidence: req.body.minConfidence ?? 0.8,
    limit: req.body.limit ?? 200
  });

  await writeAuditLog({
    actorUserId: req.user.id,
    action: 'PLACE_IMPORT_BULK_APPROVE',
    entityType: 'IMPORTED_PLACE_BATCH',
    metadata: {
      threshold: result.threshold,
      approvedCount: result.approvedCount,
      failedCount: result.failedCount,
      skippedCount: result.skippedCount,
      duplicateCount: result.duplicateCount
    },
    ...auditContextFromRequest(req)
  });

  res.json(result);
});

export const listPlaceImportRunsAdmin = asyncHandler(async (req, res) => {
  const items = await listPlaceImportRuns({ limit: req.query.limit });
  res.json({ items });
});

export const startOverturePlaceScanAdmin = asyncHandler(async (req, res) => {
  const requestedMode = String(req.body?.mode || 'STAGING').trim().toUpperCase();
  const source=String(req.body?.source||'OVERTURE').toUpperCase();
  if(!['OSM','OVERTURE','LICENSED_FEED'].includes(source)||(source!=='OVERTURE'&&requestedMode!=='STAGING'))throw new AppError('Unsupported import source or mode.',400);
  const run=source==='LICENSED_FEED'?await startLicensedPoiFeedScan({startedBy:req.user.id,sourceId:req.body?.sourceId??null}):source==='OSM'?await startOsmPlaceScan({startedBy:req.user.id,provider:req.body?.provider??'FOSSGIS'}):await startOverturePlaceScan({
    startedBy:req.user.id,
    minConfidence:req.body?.minConfidence??(requestedMode==='FOUNDATION'?0.72:0.55),mode:requestedMode
  });

  await writeAuditLog({
    actorUserId: req.user.id,
    action: requestedMode === 'FOUNDATION'
      ? 'FOUNDATION_POI_SCAN_START'
      : 'PLACE_IMPORT_SCAN_START',
    entityType: 'PLACE_IMPORT_RUN',
    entityId: run.id,
    metadata: {
      source: run.source,
      ...(run.provider?{provider:run.provider}:{}),
      ...(run.feedScope?{feedScope:run.feedScope}:{}),
      bbox: run.bbox,
      minConfidence: run.minConfidence,
      mode: run.scanMode
    },
    ...auditContextFromRequest(req)
  });

  res.status(202).json({ run });
});

export const getPoiCoverageAdmin=asyncHandler(async(_req,res)=>{res.set('Cache-Control','no-store');res.json(await getPoiCoverageAudit());});

export const getPoiDiscoveryAdmin=asyncHandler(async(_req,res)=>{res.set('Cache-Control','no-store');res.json(await getPoiDiscoveryPlan());});
export const searchPoiDiscoveryAdmin=asyncHandler(async(req,res)=>{
  res.set('Cache-Control','no-store');
  res.json(await searchPoiTask(req.body?.taskId));
});

export const getPoiCandidateReviewAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await getPoiCandidateReview(req.params.id));});

export const getPoiSourcesAdmin=asyncHandler(async(_req,res)=>{res.set('Cache-Control','no-store');res.json(await getPoiSourceRegistry());});
export const createPoiSourceAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.status(201).json(await changePoiSourceRegistry('CREATE',req.body,{actorUserId:req.user.id}));});
export const setPoiSourceStatusAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await changePoiSourceRegistry('STATUS',{id:req.params.id,enabled:req.body?.enabled},{actorUserId:req.user.id}));});
export const removePoiSourceAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await changePoiSourceRegistry('REMOVE',{id:req.params.id},{actorUserId:req.user.id}));});
