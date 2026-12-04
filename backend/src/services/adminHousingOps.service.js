import { pool,withTransaction } from '../database/pool.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from './audit.service.js';
import { invalidatePlaceBoundsCache } from './place.service.js';
import { applyReviewedRoomCatalog } from './communityTools.service.js';
import { adminHousingIdSchema } from '../validators/adminHousing.validators.js';
import { contactSearchSchema,contactCreateSchema,contactUpdateSchema,assetSearchSchema,contactLinkSchema,adminRoomUpdateSchema } from '../validators/adminHousingOps.validators.js';

function admin(actor){if(actor?.role!=='ADMIN'||!actor.id)throw new AppError('Chỉ Admin được quản lý hồ sơ nội bộ.',403);}
function parse(schema,v){const r=schema.safeParse(v);if(!r.success)throw new AppError('Thông tin không hợp lệ. Kiểm tra lại biểu mẫu.',400);return r.data;}
const id=v=>parse(adminHousingIdSchema,v);
const num=v=>v==null?null:Number(v);
const ASSET_SCOPE="c.slug='bat-dong-san' AND h.property_type IS NOT NULL AND p.external_source IS NULL AND p.source IN ('USER','CTV','ADMIN') AND p.slug NOT LIKE 'demo-thach-that-%'";
const BUILDING="h.listing_type='RENT' AND h.property_type IN ('HOUSE','APARTMENT')";
const ACTIVE="p.status='PUBLISHED' AND h.listing_status='ACTIVE' AND (h.expires_at IS NULL OR h.expires_at>NOW())";
const VERSION="concat(extract(epoch FROM p.updated_at)::text,'|',extract(epoch FROM h.updated_at)::text)";
const AVAILABILITY="CASE WHEN NOT ("+BUILDING+") THEN 'NOT_APPLICABLE' WHEN NOT ("+ACTIVE+") THEN 'INACTIVE' WHEN h.available_rooms IS NULL THEN 'UNKNOWN' WHEN h.available_rooms=0 THEN 'FULL' ELSE 'VACANT' END";
const ASSET_FROM='FROM places p JOIN categories c ON c.id=p.category_id JOIN housing_listings h ON h.place_id=p.id';
const ASSET_COLUMNS=[
  'p.id,p.name,p.address,p.status AS place_status,p.source,p.created_by,p.updated_at,',
  'h.listing_type,h.property_type,h.advertiser_role,h.listing_status,h.monthly_rent,h.total_price_vnd,h.deposit_amount,h.area_m2,',
  'h.total_rooms,h.available_rooms,h.last_confirmed_at,h.expires_at,h.room_catalog_version,',
  'jsonb_array_length(h.room_types) AS room_type_count,',
  "h.property_details->>'subtype' AS property_subtype,",
  VERSION+' AS version, '+AVAILABILITY+' AS inventory_status, ('+BUILDING+' AND '+ACTIVE+') AS can_edit_rooms,',
  '(SELECT COUNT(*)::int FROM housing_admin_contact_links l WHERE l.place_id=p.id) AS contact_count'
].join('\n');
const CONTACT_COUNT='(SELECT COUNT(*)::int FROM housing_admin_contact_links l WHERE l.contact_id=d.id) AS asset_count';
function contactRow(r,detail=false){
  return {id:String(r.id),name:r.display_name,role:r.contact_role,status:r.status,
    version:Number(r.version),assetCount:Number(r.asset_count||0),updatedAt:r.updated_at,
    ...(detail?{phone:r.phone||null}:{}),...(!detail?{hasPhone:r.has_phone===true}:{} )};
}
function assetRow(r){
  return {id:String(r.id),name:r.name,address:r.address,source:r.source,
    posterId:r.created_by==null?null:String(r.created_by),declaredRole:r.advertiser_role,
    listingType:r.listing_type,propertyType:r.property_type,subtype:r.property_subtype??null,listingStatus:r.listing_status,placeStatus:r.place_status,
    priceVnd:num(r.listing_type==='SALE'?r.total_price_vnd:r.monthly_rent),
    areaM2:num(r.area_m2),depositVnd:num(r.deposit_amount),totalRooms:num(r.total_rooms),availableRooms:num(r.available_rooms),
    roomTypeCount:Number(r.room_type_count||0),roomVersion:Number(r.room_catalog_version||0),version:r.version,
    inventoryStatus:r.inventory_status,canEditRooms:r.can_edit_rooms===true,contactCount:Number(r.contact_count||0),
    lastConfirmedAt:r.last_confirmed_at,expiresAt:r.expires_at,updatedAt:r.updated_at};
}
function page(rows,x,mapper){return {items:rows.slice(0,x.limit).map(r=>mapper(r)),hasMore:rows.length>x.limit&&x.offset+x.limit<=10000,limit:x.limit,offset:x.offset};}
function binder(){const args=[];return {args,bind:v=>{args.push(v);return '$'+args.length;}};}
async function audit(client,actor,action,entityType,entityId,metadata={}){
  // Only internal IDs, action and aggregate counts; never names, phone or raw input.
  await writeAuditLog({client,actorUserId:actor.id,action,entityType,entityId,metadata});
}

export async function searchHousingContacts(actor,input={},db=pool){
  admin(actor);const x=parse(contactSearchSchema,input),{args,bind}=binder(),where=[];
  if(x.q){const ref=bind(x.q);where.push('(strpos(lower(d.display_name),lower('+ref+'))>0 OR d.id::text='+ref+')');}
  if(x.role)where.push('d.contact_role='+bind(x.role));
  if(x.status)where.push('d.status='+bind(x.status));
  const l=bind(x.limit+1),o=bind(x.offset);
  const {rows}=await db.query("SELECT d.id,d.display_name,d.contact_role,d.status,d.version,d.updated_at,(d.phone IS NOT NULL) AS has_phone,"+CONTACT_COUNT+
    " FROM housing_admin_contacts d"+(where.length?' WHERE '+where.join(' AND '):'')+
    " ORDER BY d.updated_at DESC,d.id DESC LIMIT "+l+" OFFSET "+o,args);
  return page(rows,x,contactRow);
}
export async function getHousingContact(actor,contactId,db=pool){
  admin(actor);const key=id(contactId);
  const {rows:[r]}=await db.query('SELECT d.id,d.display_name,d.contact_role,d.phone,d.status,d.version,d.updated_at,'+CONTACT_COUNT+
    ' FROM housing_admin_contacts d WHERE d.id=$1',[key]);
  if(!r)throw new AppError('Không tìm thấy liên hệ.',404);
  return contactRow(r,true);
}
export async function createHousingContact(actor,input,transaction=withTransaction){
  admin(actor);const x=parse(contactCreateSchema,input);
  return transaction(async client=>{
    const {rows:[r]}=await client.query('INSERT INTO housing_admin_contacts(display_name,contact_role,phone,created_by) VALUES($1,$2,$3,$4) RETURNING id,display_name,contact_role,status,version,updated_at,phone',
      [x.name,x.role,x.phone,actor.id]);
    await audit(client,actor,'ADMIN_HOUSING_CONTACT_CREATED','HOUSING_CONTACT',r.id);
    return contactRow(r,true);
  });
}
export async function updateHousingContact(actor,contactId,input,transaction=withTransaction){
  admin(actor);const key=id(contactId),x=parse(contactUpdateSchema,input);
  return transaction(async client=>{
    const {rows:[old]}=await client.query('SELECT version FROM housing_admin_contacts WHERE id=$1 FOR UPDATE',[key]);
    if(!old)throw new AppError('Không tìm thấy liên hệ.',404);
    if(Number(old.version)!==x.expectedVersion)throw new AppError('Liên hệ đã thay đổi. Hãy tải lại.',409);
    const {rows:[r]}=await client.query('UPDATE housing_admin_contacts SET display_name=$2,contact_role=$3,phone=$4,status=$5,version=version+1,permission_confirmed_at=NOW(),updated_at=NOW() WHERE id=$1 RETURNING id,display_name,contact_role,status,version,updated_at,phone',
      [key,x.name,x.role,x.phone,x.status]);
    await audit(client,actor,'ADMIN_HOUSING_CONTACT_UPDATED','HOUSING_CONTACT',key,{status:x.status});
    return contactRow(r,true);
  });
}

export async function searchHousingAssets(actor,input={},db=pool){
  admin(actor);const x=parse(assetSearchSchema,input),{args,bind}=binder(),where=[ASSET_SCOPE];
  if(x.kind==='BUILDINGS')where.push(BUILDING);
  if(x.q){const ref=bind(x.q);where.push("(strpos(lower(p.name),lower("+ref+"))>0 OR strpos(lower(COALESCE(p.address,'')),lower("+ref+"))>0 OR p.id::text="+ref+")");}
  if(x.contactId)where.push('EXISTS (SELECT 1 FROM housing_admin_contact_links l WHERE l.place_id=p.id AND l.contact_id='+bind(x.contactId)+')');
  if(x.availability)where.push('('+AVAILABILITY+')='+bind(x.availability));
  const l=bind(x.limit+1),o=bind(x.offset);
  const {rows}=await db.query('SELECT '+ASSET_COLUMNS+' '+ASSET_FROM+' WHERE '+where.join(' AND ')+' ORDER BY p.updated_at DESC,p.id DESC LIMIT '+l+' OFFSET '+o,args);
  return page(rows,x,assetRow);
}
async function lockAsset(client,key){
  const {rows:[r]}=await client.query('SELECT '+ASSET_COLUMNS+' '+ASSET_FROM+' WHERE p.id=$1 AND '+ASSET_SCOPE+' FOR UPDATE OF p,h',[key]);
  if(!r)throw new AppError('Không tìm thấy hồ sơ nhà đất đủ điều kiện.',404);
  return r;
}
export async function getHousingAsset(actor,placeId,db=pool){
  admin(actor);const key=id(placeId);
  const {rows:[r]}=await db.query('SELECT '+ASSET_COLUMNS+',h.room_types '+ASSET_FROM+' WHERE p.id=$1 AND '+ASSET_SCOPE,[key]);
  if(!r)throw new AppError('Không tìm thấy hồ sơ nhà đất đủ điều kiện.',404);
  const [links,pending]=await Promise.all([
    db.query('SELECT d.id,d.display_name,d.contact_role,d.status,d.version,d.updated_at,(d.phone IS NOT NULL) AS has_phone FROM housing_admin_contact_links l JOIN housing_admin_contacts d ON d.id=l.contact_id WHERE l.place_id=$1 ORDER BY d.status,d.id LIMIT 20',[key]),
    db.query("SELECT id,base_version,types,created_at FROM housing_room_catalog_proposals WHERE place_id=$1 AND status='PENDING' LIMIT 1",[key])
  ]);
  const proposal=pending.rows[0];
  return {...assetRow(r),types:Array.isArray(r.room_types)?r.room_types:[],
    contacts:links.rows.map(x=>contactRow(x)),
    pending:proposal?{id:String(proposal.id),baseVersion:Number(proposal.base_version),types:proposal.types,createdAt:proposal.created_at}:null};
}
export async function linkHousingContact(actor,placeId,input,transaction=withTransaction){
  admin(actor);const key=id(placeId),x=parse(contactLinkSchema,input);
  return transaction(async client=>{
    await lockAsset(client,key);
    const {rows:[contact]}=await client.query('SELECT status FROM housing_admin_contacts WHERE id=$1 FOR UPDATE',[x.contactId]);
    if(!contact)throw new AppError('Không tìm thấy liên hệ.',404);
    let changed=false;
    if(x.action==='LINK'){
      if(contact.status!=='ACTIVE')throw new AppError('Không thể gắn liên hệ đã lưu trữ.',409);
      const {rows:[existing]}=await client.query('SELECT contact_id FROM housing_admin_contact_links WHERE place_id=$1 AND contact_id=$2',[key,x.contactId]);
      if(existing)return {ok:true,changed:false};
      const {rows:[count]}=await client.query('SELECT COUNT(*)::int AS n FROM housing_admin_contact_links WHERE place_id=$1',[key]);
      if(Number(count.n)>=20)throw new AppError('Tài sản đã đạt giới hạn 20 liên hệ.',409);
      const r=await client.query('INSERT INTO housing_admin_contact_links(place_id,contact_id,linked_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[key,x.contactId,actor.id]);
      changed=r.rowCount>0;
    }else{
      const r=await client.query('DELETE FROM housing_admin_contact_links WHERE place_id=$1 AND contact_id=$2',[key,x.contactId]);
      changed=r.rowCount>0;
    }
    if(changed)await audit(client,actor,'ADMIN_HOUSING_CONTACT_'+(x.action==='LINK'?'LINKED':'UNLINKED'),'PLACE',key,{contactId:x.contactId});
    return {ok:true,changed};
  });
}
export async function updateAdminRoomInventory(actor,placeId,input,transaction=withTransaction){
  admin(actor);const key=id(placeId),x=parse(adminRoomUpdateSchema,input);
  const result=await transaction(async client=>{
    const r=await lockAsset(client,key);
    if(r.can_edit_rooms!==true)throw new AppError('Chỉ cập nhật phòng của tin cho thuê đang hoạt động, còn hạn.',409);
    if(r.version!==x.expectedVersion||Number(r.room_catalog_version)!==x.baseVersion)
      throw new AppError('Tồn phòng đã thay đổi. Hãy tải lại và đối chiếu.',409);
    const {rows:[pending]}=await client.query("SELECT id FROM housing_room_catalog_proposals WHERE place_id=$1 AND status='PENDING'",[key]);
    if(pending)throw new AppError('Có yêu cầu cập nhật phòng đang chờ duyệt. Xử lý yêu cầu trước.',409);
    const projection=await applyReviewedRoomCatalog(client,key,x.types);
    await audit(client,actor,'ADMIN_HOUSING_ROOMS_CONFIRMED','PLACE',key,{typeCount:projection.types.length,totalRooms:projection.totalRooms,availableRooms:projection.availableRooms});
    return {ok:true,id:key,version:x.baseVersion+1,totalRooms:projection.totalRooms,availableRooms:projection.availableRooms};
  });
  invalidatePlaceBoundsCache();
  return result;
}
