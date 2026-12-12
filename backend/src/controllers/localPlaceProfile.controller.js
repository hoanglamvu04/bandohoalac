import {asyncHandler} from '../utils/asyncHandler.js';
import {getLocalPlaceProfile,saveLocalPlaceProfile} from '../services/localPlaceProfile.service.js';
export const readLocalProfile=asyncHandler(async(req,res)=>{
 res.set('Cache-Control','no-store');
 res.json(await getLocalPlaceProfile(req.params.id));
});
export const readLocalProfileAdmin=asyncHandler(async(req,res)=>{
 res.set('Cache-Control','no-store');
 res.json(await getLocalPlaceProfile(req.params.id,{admin:true}));
});
export const writeLocalProfileAdmin=asyncHandler(async(req,res)=>{
 res.json(await saveLocalPlaceProfile(req.params.id,req.user.id,req.body));
});
