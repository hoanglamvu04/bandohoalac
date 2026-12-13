import express,{Router} from 'express';
import rateLimit from 'express-rate-limit';
import {MAX_BYTES,authenticateTroKey,applyTroSnapshot} from '../services/trohoalacSync.service.js';
import {asyncHandler} from '../utils/asyncHandler.js';

export function createTroSyncRouter({authenticate=authenticateTroKey,apply=applyTroSnapshot}={}){
 const router=Router();
 router.use((req,res,next)=>{
  res.set('Cache-Control','no-store');
  // Server-to-server only: no preflight, browser Origin, or cookie auth.
  if(req.headers.origin!==undefined||req.method==='OPTIONS')return res.status(403).json({error:'Server-to-server integration only.'});
  next();
 });
 router.put('/snapshot',rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false}),
  asyncHandler(async(req,res,next)=>{
   if(!req.is('application/json')||Object.keys(req.query).length)return res.status(400).json({error:'JSON snapshot required.'});
   await authenticate(req.get('X-Hola-Sync-Key'));next();
  }),
  express.json({limit:MAX_BYTES,inflate:false}),
  asyncHandler(async(req,res)=>res.json(await apply(req.get('X-Hola-Sync-Key'),req.body))));
 // Do not log parse errors (the parser can attach the raw JSON body).
 router.use((err,req,res,next)=>{
  if(err.type==='entity.too.large')return res.status(413).json({error:'Snapshot exceeds 1 MiB.'});
  if(err.type==='entity.parse.failed'||err.type==='encoding.unsupported'||err.type==='request.size.invalid'||err.type==='request.aborted')return res.status(400).json({error:'Invalid snapshot JSON.'});
  if(err.isOperational)return res.status(err.statusCode).json({error:err.message});
  return res.status(500).json({error:'HM9 snapshot unavailable.'});
 });
 return router;
}
export default createTroSyncRouter();
