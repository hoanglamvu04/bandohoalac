import { z } from 'zod';
import { adminHousingIdSchema } from './adminHousing.validators.js';
import { roomTypesSchema } from './communityTools.validators.js';

export const CONTACT_ROLES=['OWNER','LANDLORD','BROKER','MANAGER','OTHER'];
const contactRole=z.enum(CONTACT_ROLES);
const id=adminHousingIdSchema;
const paging={
  limit:z.number().int().min(1).max(50).default(25),
  offset:z.number().int().min(0).max(10000).default(0)
};
const q=z.string().trim().max(100).optional();
export const contactSearchSchema=z.object({
  ...paging,q,role:contactRole.optional(),status:z.enum(['ACTIVE','ARCHIVED']).optional()
}).strict();
const phone=z.string().trim().max(30).regex(/^\+?[0-9 ().-]+$/)
  .transform(v=>v.replace(/[ ().-]/g,''))
  .refine(v=>/^\+?\d{7,15}$/.test(v),'Số điện thoại không hợp lệ.').nullable();
const contactFields={
  name:z.string().trim().min(2).max(120).refine(v=>!/[\r\n<>]/.test(v)),
  role:contactRole,
  phone,
  permissionConfirmed:z.literal(true)
};
export const contactCreateSchema=z.object(contactFields).strict();
export const contactUpdateSchema=z.object({
  ...contactFields,status:z.enum(['ACTIVE','ARCHIVED']),
  expectedVersion:z.number().int().min(0).max(2147483646)
}).strict().refine(v=>v.status!=='ARCHIVED'||v.phone===null,'Xóa số điện thoại khi lưu trữ liên hệ.');
export const assetSearchSchema=z.object({
  ...paging,q,kind:z.enum(['ALL','BUILDINGS']).default('BUILDINGS'),
  contactId:id.optional(),
  availability:z.enum(['VACANT','FULL','UNKNOWN','INACTIVE']).optional()
}).strict().refine(v=>v.kind==='BUILDINGS'||!v.availability,'Bộ lọc tồn phòng chỉ áp dụng tòa nhà cho thuê.');
export const contactLinkSchema=z.object({
  contactId:id,action:z.enum(['LINK','UNLINK']),confirmed:z.literal(true)
}).strict();
export const adminRoomUpdateSchema=z.object({
  baseVersion:z.number().int().min(0).max(2147483646),
  expectedVersion:z.string().min(3).max(80).regex(/^\d+(?:\.\d+)?\|\d+(?:\.\d+)?$/),
  checkedInventory:z.literal(true),
  types:roomTypesSchema
}).strict();
