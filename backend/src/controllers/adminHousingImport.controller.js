import {asyncHandler} from '../utils/asyncHandler.js';
import {AppError} from '../utils/AppError.js';
import {previewHousingImport,commitHousingImport} from '../services/adminHousingImport.service.js';
const endpoint=fn=>asyncHandler(async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 try{res.json(await fn(req.user,req.body));}
 catch(e){if(e instanceof AppError)throw e;throw new AppError('Không xử lý được file. Không có lô dữ liệu được xác nhận thành công; hãy kiểm tra lại.',500);}
});
export const previewHousingImportAdmin=endpoint(previewHousingImport);
export const commitHousingImportAdmin=endpoint(commitHousingImport);
