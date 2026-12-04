import { z } from 'zod';
import { PROPERTY_SUBTYPE_PARENT } from './propertyDetails.validators.js';

const propertyTypes=['LAND','HOUSE','APARTMENT','VILLA','COMMERCIAL','OTHER'];
const states=['ACTIVE','PAUSED','SOLD','RENTED','EXPIRED','HIDDEN','PENDING','REJECTED','INCOMPLETE'];
const boundedInt=(min,max,fallback)=>z.string().regex(/^\d{1,5}$/)
  .refine(v=>Number(v)>=min&&Number(v)<=max).optional()
  .transform(v=>v===undefined?fallback:Number(v));

export const adminHousingListSchema=z.object({
  q:z.string().trim().max(100).optional(),
  transactionType:z.enum(['SALE','RENT']).optional(),
  propertyType:z.enum(propertyTypes).optional(),
  subtype:z.enum(Object.keys(PROPERTY_SUBTYPE_PARENT)).optional(),
  status:z.enum(states).optional(),
  limit:boundedInt(1,50,25),
  offset:boundedInt(0,10000,0)
}).strict();

export const adminHousingIdSchema=z.string().regex(/^[1-9]\d{0,18}$/)
  .refine(v=>/^[1-9]\d{0,18}$/.test(v)&&BigInt(v)<=9223372036854775807n);

export const adminHousingUpdateSchema=z.object({
  expectedVersion:z.string().min(3).max(80).regex(/^\d+(?:\.\d+)?\|\d+(?:\.\d+)?$/),
  confirmed:z.literal(true),
  name:z.string().trim().min(2).max(160).optional(),
  address:z.string().trim().min(1).max(300).optional(),
  description:z.string().trim().max(2000).optional(),
  priceVnd:z.number().int().positive().max(1000000000000000).optional(),
  areaM2:z.number().positive().max(99999.99)
    .refine(v=>Math.abs(v*100-Math.round(v*100))<0.000001).optional()
}).strict().refine(v=>['name','address','description','priceVnd','areaM2'].some(k=>v[k]!==undefined),
  {message:'Vui lòng nhập ít nhất một trường cần cập nhật.'});
