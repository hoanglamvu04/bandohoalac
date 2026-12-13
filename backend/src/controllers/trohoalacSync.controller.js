import {asyncHandler} from '../utils/asyncHandler.js';
import {troSyncStatus,issueTroKey,revokeTroKey} from '../services/trohoalacSync.service.js';
export const troSyncAdminStatus=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await troSyncStatus());});
export const troSyncAdminIssue=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.status(201).json(await issueTroKey(req.user.id));});
export const troSyncAdminRevoke=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await revokeTroKey(req.user.id));});
