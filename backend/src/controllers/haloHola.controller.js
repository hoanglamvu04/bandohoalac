import { timingSafeEqual } from 'node:crypto';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { NATIVE_PREFIX, listNativeFeatures, readNativeSpot, readNativeImage } from '../services/nativeViewpoints.service.js';
import {
  deleteHaloPost,
  getHaloMediaForPlace,
  getHaloSpot,
  listHaloSpotFeatures,
  upsertHaloPost
} from '../services/haloHola.service.js';

function equalSecret(left, right) {
  const a = Buffer.from(String(left || ''), 'utf8');
  const b = Buffer.from(String(right || ''), 'utf8');
  if (!a.length || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function assertHaloIntegration(req) {
  const configured = env.holaMapsHaloSecret;
  if (!configured) {
    throw new AppError('HALO HOLA integration secret chưa được cấu hình.', 503);
  }

  const supplied = String(req.get('x-halo-hola-key') || '').trim();
  if (!equalSecret(supplied, configured)) {
    throw new AppError('HALO HOLA integration key không hợp lệ.', 401);
  }
}

export const syncHaloPost = asyncHandler(async (req, res) => {
  assertHaloIntegration(req);
  const result = await upsertHaloPost(req.body || {});
  res.status(200).json(result);
});

export const removeHaloPost = asyncHandler(async (req, res) => {
  assertHaloIntegration(req);
  res.status(200).json(await deleteHaloPost(req.params.postId));
});

export const listHaloSpots = asyncHandler(async (req, res) => {
  const features = await listHaloSpotFeatures({
    west: req.query.west,
    south: req.query.south,
    east: req.query.east,
    north: req.query.north
  });
  // The legacy map remains readable before the optional native schema is installed.
  let native = [];
  try { native = await listNativeFeatures(req.query); }
  catch (error) { if (error?.code !== '42P01') throw error; }
  res.set('Cache-Control','no-store').json({ type: 'FeatureCollection', features: [...native, ...features] });
});

export const readHaloSpot = asyncHandler(async (req, res) => {
  if (req.params.id.startsWith(NATIVE_PREFIX)) {
    res.set('Cache-Control','no-store');
    try { return res.json(await readNativeSpot(req.params.id.slice(NATIVE_PREFIX.length))); }
    catch (error) { if (error?.code === '42P01') throw new AppError('Không tìm thấy góc nhìn.',404); throw error; }
  }
  res.json(await getHaloSpot(req.params.id, { limit: req.query.limit }));
});

export const readHaloPlaceMedia = asyncHandler(async (req, res) => {
  const item = await getHaloMediaForPlace(req.params.placeId, { limit: req.query.limit });
  res.json({ item });
});


export const readNativeMedia = asyncHandler(async (req,res) => {
  res.set('Cache-Control','no-store');
  try {
    const bytes=await readNativeImage(req.params.imageId);
    // A hidden story must stop serving even a previously known photo URL.
    res.set('Cache-Control','no-store').type('image/webp').send(bytes);
  } catch(error) {
    if(error?.code==='42P01') throw new AppError('Không tìm thấy ảnh.',404);
    throw error;
  }
});
