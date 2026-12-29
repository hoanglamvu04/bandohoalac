import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize, requireAdminSecurity } from '../middleware/auth.js';
import { uploadPrivateViewpointImage } from '../middleware/upload.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { sanitizeUploadedImage } from '../services/imageSanitizer.service.js';
import { listNativeAdmin,getNativeAdmin,createNative,updateNative,setNativeStatus,addNativeImage,changeNativeImage,readNativeImage } from '../services/nativeViewpoints.service.js';

const router=Router();
router.use(authenticate,authorize('ADMIN'),requireAdminSecurity);
router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const writeLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'native-viewpoints-'+req.user.id});
const imageLimit=rateLimit({windowMs:60000,limit:6,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>'native-viewpoints-image-'+req.user.id});
const run=fn=>asyncHandler(async(req,res)=>{
  try { await fn(req,res); }
  catch(error){if(error?.code==='42P01') throw new AppError('Chức năng Góc nhìn chưa được chuẩn bị schema trên máy chủ.',503);throw error;}
});
router.get('/',run(async(req,res)=>res.json(await listNativeAdmin(req.query.offset===undefined?0:Number(req.query.offset)))));
router.get('/:id',run(async(req,res)=>res.json(await getNativeAdmin(req.params.id))));
router.post('/',writeLimit,run(async(req,res)=>res.status(201).json(await createNative(req.body,req.user.id))));
router.put('/:id',writeLimit,run(async(req,res)=>res.json(await updateNative(req.params.id,req.body,req.user.id))));
router.post('/:id/status',writeLimit,run(async(req,res)=>res.json(await setNativeStatus(req.params.id,req.body,req.user.id))));
router.post('/:id/images',imageLimit,uploadPrivateViewpointImage,run(async(req,res)=>{
  if(!req.file)throw new AppError('Vui lòng chọn một ảnh.',400);
  const v=typeof req.body.version==='string' && /^\d+$/.test(req.body.version)?Number(req.body.version):null;
  const current=await getNativeAdmin(req.params.id);
  if(current.version!==v || current.status==='PUBLISHED' || current.images.length>=10) throw new AppError('Hồ sơ đã thay đổi, đang công khai hoặc đã đủ ảnh. Tải lại để kiểm tra.',409);
  const bytes=await sanitizeUploadedImage(req.file);
  res.status(201).json(await addNativeImage(req.params.id,v,bytes,req.user.id));
}));
router.get('/:id/images/:imageId',run(async(req,res)=>{
  const bytes=await readNativeImage(req.params.imageId,{admin:true,viewpointId:req.params.id});
  res.type('image/webp').send(bytes);
}));
router.post('/:id/images/:imageId',writeLimit,run(async(req,res)=>res.json(await changeNativeImage(req.params.id,req.params.imageId,req.body,req.user.id))));
export default router;
