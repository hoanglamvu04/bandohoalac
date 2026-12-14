import {asyncHandler} from '../utils/asyncHandler.js';
import {AppError} from '../utils/AppError.js';
import {withTransaction} from '../database/pool.js';
import {storeUploadedFiles,deleteStoredAssets} from '../services/storage.service.js';
import {previewAiPlaces,stageAiPlaces,listAiPlaces,createAiDraft,rejectAiPlace,validateAiPhotoRights,aiPhotoTarget,attachAiPhotoAssets} from '../services/aiPlaceImport.service.js';

export const previewAiPlaceImport=asyncHandler(async(req,res)=>res.json(await previewAiPlaces(req.body)));
export const stageAiPlaceImport=asyncHandler(async(req,res)=>res.status(201).json(await stageAiPlaces(req.body,req.user.id)));
export const listAiPlaceImport=asyncHandler(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await listAiPlaces(req.query));});
export const draftAiPlaceImport=asyncHandler(async(req,res)=>res.status(201).json(await createAiDraft(req.params.id,req.body,req.user.id)));
export const rejectAiPlaceImport=asyncHandler(async(req,res)=>res.json(await rejectAiPlace(req.params.id,req.user.id)));
export const uploadAiPlacePhotos=asyncHandler(async(req,res)=>{
 const rights=validateAiPhotoRights(req.body),files=req.files||[];
 if(!files.length||files.length>5)throw new AppError('Chọn từ 1 đến 5 ảnh.',400);
 const target=await aiPhotoTarget(req.params.id);
 const assets=await storeUploadedFiles(files,{scope:'places',prefix:'place-'+target.place_id+'-ai'});
 let workCompleted=false;
 try{
  const result=await withTransaction(async db=>{
   const value=await attachAiPhotoAssets(req.params.id,assets,rights,req.user.id,db);
   workCompleted=true;return value;
  });
  res.status(201).json(result);
 }catch(e){
  // Do not delete files if COMMIT result was uncertain; operator audits orphans.
  if(!workCompleted)await deleteStoredAssets(assets).catch(()=>{});
  throw e;
 }
});
