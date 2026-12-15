import {asyncHandler} from '../utils/asyncHandler.js';
import {reviewAiPlace,enrichAiPlace,rollbackAiEnrichment,reopenAiPlace,previewAiBatch,createAiBatch,aiPlaceHistory,saveAiReview} from '../services/aiPlaceReview.service.js';
export const reviewAiPlaceAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await reviewAiPlace(req.params.id,req.body));});
export const enrichAiPlaceAdmin=asyncHandler(async(req,res)=>res.json(await enrichAiPlace(req.params.id,req.body,req.user.id)));
export const rollbackAiPlaceAdmin=asyncHandler(async(req,res)=>res.json(await rollbackAiEnrichment(req.params.id,req.body,req.user.id)));
export const reopenAiPlaceAdmin=asyncHandler(async(req,res)=>res.json(await reopenAiPlace(req.params.id,req.body,req.user.id)));
export const previewAiBatchAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await previewAiBatch(req.body));});
export const createAiBatchAdmin=asyncHandler(async(req,res)=>res.json(await createAiBatch(req.body,req.user.id)));
export const aiPlaceHistoryAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await aiPlaceHistory(req.query));});

export const saveAiReviewAdmin=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await saveAiReview(req.params.id,req.body,req.user.id));});
