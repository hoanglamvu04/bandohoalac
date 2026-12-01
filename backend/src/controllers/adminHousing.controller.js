import { asyncHandler } from '../utils/asyncHandler.js';
import { listAdminHousing, updateAdminHousing } from '../services/adminHousing.service.js';

export const getAdminHousing=asyncHandler(async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  // Service validates raw query again; avoid double transforming query values.
  res.json(await listAdminHousing(req.user,req.query));
});
export const patchAdminHousing=asyncHandler(async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  res.json(await updateAdminHousing(req.user,req.params.id,req.body));
});
