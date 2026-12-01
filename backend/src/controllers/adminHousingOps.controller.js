import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { searchHousingContacts,getHousingContact,createHousingContact,updateHousingContact,searchHousingAssets,getHousingAsset,linkHousingContact,updateAdminRoomInventory } from '../services/adminHousingOps.service.js';

// Never put private search terms/phone in query strings or raw DB errors in logs.
const endpoint=(fn,status=200)=>asyncHandler(async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  try{res.status(status).json(await fn(req));}
  catch(e){
    if(e instanceof AppError)throw e;
    throw new AppError('Không xử lý được hồ sơ nội bộ. Hãy thử lại hoặc liên hệ quản trị kỹ thuật.',500);
  }
});
export const searchContactsAdmin=endpoint(req=>searchHousingContacts(req.user,req.body));
export const getContactAdmin=endpoint(req=>getHousingContact(req.user,req.params.id));
export const createContactAdmin=endpoint(req=>createHousingContact(req.user,req.body),201);
export const patchContactAdmin=endpoint(req=>updateHousingContact(req.user,req.params.id,req.body));
export const searchAssetsAdmin=endpoint(req=>searchHousingAssets(req.user,req.body));
export const getAssetAdmin=endpoint(req=>getHousingAsset(req.user,req.params.id));
export const linkContactAdmin=endpoint(req=>linkHousingContact(req.user,req.params.id,req.body));
export const updateInventoryAdmin=endpoint(req=>updateAdminRoomInventory(req.user,req.params.id,req.body));
