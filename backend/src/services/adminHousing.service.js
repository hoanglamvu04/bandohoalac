import { pool, withTransaction } from '../database/pool.js';
import { AppError } from '../utils/AppError.js';
import { adminHousingListSchema, adminHousingIdSchema, adminHousingUpdateSchema } from '../validators/adminHousing.validators.js';
import { invalidatePlaceBoundsCache } from './place.service.js';
import { writeAuditLog } from './audit.service.js';
import { isBlockingExactPropertyDuplicate, normalizePropertyPhone, normalizePropertyTitle } from './realEstateDuplicates.service.js';

const VERSION="concat(extract(epoch FROM p.updated_at)::text,'|',extract(epoch FROM hl.updated_at)::text)";
const STATE=[
  "CASE WHEN hl.property_type IS NULL THEN 'INCOMPLETE'",
  "WHEN hl.listing_status IN ('PAUSED','SOLD','RENTED','EXPIRED') THEN hl.listing_status",
  "WHEN p.status IN ('PENDING','REJECTED') THEN p.status",
  "WHEN p.status<>'PUBLISHED' THEN 'HIDDEN'",
  "WHEN hl.expires_at IS NOT NULL AND hl.expires_at<=NOW() THEN 'EXPIRED'",
  "ELSE 'ACTIVE' END"
].join(' ');

function assertAdmin(actor){
  if(actor?.role!=='ADMIN'||!actor.id)throw new AppError('Chỉ quản trị viên được quản lý bất động sản.',403);
}

function money(v){return v==null?null:Number(v);}
function mapRow(row){
  return {
    id:String(row.id),name:row.name,address:row.address,description:row.description,
    placeStatus:row.place_status,listingStatus:row.listing_status,status:row.effective_status,
    listingType:row.listing_type,propertyType:row.property_type,subtype:row.property_subtype??null,areaM2:money(row.area_m2),
    priceVnd:money(row.listing_type==='SALE'?row.total_price_vnd:row.monthly_rent),
    availableRooms:money(row.available_rooms),roomTypeCount:Number(row.room_type_count||0),
    hasContact:row.has_contact===true,expiresAt:row.expires_at,updatedAt:row.place_updated_at,
    version:row.version
  };
}

// Admin-only, bounded catalog; deliberately omit phone, email and contact name.
export async function listAdminHousing(actor, query={}, db=pool){
  assertAdmin(actor);
  const parsed=adminHousingListSchema.safeParse(query);
  if(!parsed.success)throw new AppError('Bộ lọc bất động sản không hợp lệ.',400);
  const {q,transactionType,propertyType,subtype,status,limit,offset}=parsed.data;
  const args=[],where=["c.slug='bat-dong-san'"];
  const bind=v=>{args.push(v);return '$'+args.length;};
  if(q){
    const ref=bind(q);
    where.push("(strpos(lower(p.name),lower("+ref+"))>0 OR strpos(lower(COALESCE(p.address,'')),lower("+ref+"))>0 OR p.id::text="+ref+")");
  }
  if(transactionType)where.push('hl.listing_type='+bind(transactionType));
  if(propertyType)where.push('hl.property_type='+bind(propertyType));
  if(subtype)where.push("hl.property_details->>'subtype'="+bind(subtype));
  if(status)where.push('('+STATE+')='+bind(status));
  const limitRef=bind(limit+1),offsetRef=bind(offset);
  const {rows}=await db.query([
    'SELECT p.id,p.name,p.address,p.description,p.status AS place_status,p.updated_at AS place_updated_at,',
    'hl.listing_status,hl.listing_type,hl.property_type,hl.area_m2,hl.total_price_vnd,hl.monthly_rent,',
    'hl.available_rooms,hl.expires_at,jsonb_array_length(hl.room_types) AS room_type_count,',
    "hl.property_details->>'subtype' AS property_subtype,",
    "NULLIF(btrim(p.phone),'') IS NOT NULL AS has_contact,",
    VERSION+' AS version, '+STATE+' AS effective_status',
    'FROM places p JOIN categories c ON c.id=p.category_id',
    'LEFT JOIN housing_listings hl ON hl.place_id=p.id',
    'WHERE '+where.join(' AND '),
    'ORDER BY p.updated_at DESC,p.id DESC LIMIT '+limitRef+' OFFSET '+offsetRef
  ].join('\n'),args);
  return {items:rows.slice(0,limit).map(mapRow),hasMore:rows.length>limit&&offset+limit<=10000,limit,offset};
}

async function ensureNotDuplicate(client,row,values){
  const phone=normalizePropertyPhone(row.phone);
  if(!phone)return;
  const title=normalizePropertyTitle(values.name);
  // Same lock namespace and blocking policy as reviewed CREATE_PLACE.
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[phone+':'+title]);
  const {rows}=await client.query([
    'SELECT p.id,p.name,p.phone,h.listing_type,h.property_type,h.area_m2,h.total_price_vnd,h.monthly_rent,',
    'ROUND(ST_Distance(p.location::geography,target.location::geography))::int AS distance_m',
    'FROM places p JOIN housing_listings h ON h.place_id=p.id',
    'JOIN categories c ON c.id=p.category_id JOIN places target ON target.id=$1',
    "WHERE p.id<>$1 AND c.slug='bat-dong-san' AND p.status='PUBLISHED' AND h.listing_status='ACTIVE'",
    'AND (h.expires_at IS NULL OR h.expires_at>NOW())',
    "AND CASE WHEN regexp_replace(COALESCE(p.phone,''),'[^0-9]','','g') ~ '^84[0-9]{9,10}$'",
    "THEN '0'||substring(regexp_replace(COALESCE(p.phone,''),'[^0-9]','','g') FROM 3)",
    "ELSE regexp_replace(COALESCE(p.phone,''),'[^0-9]','','g') END=$2",
    'AND ST_DWithin(p.location::geography,target.location::geography,25)'
  ].join('\n'),[String(row.id),phone]);
  const submitted={name:values.name,phone:row.phone,realEstate:{
    transactionType:row.listing_type,propertyType:row.property_type,areaM2:values.areaM2,
    totalPriceVnd:row.listing_type==='SALE'?values.priceVnd:null,
    monthlyRentVnd:row.listing_type==='RENT'?values.priceVnd:null
  }};
  const duplicate=rows.find(r=>isBlockingExactPropertyDuplicate({
    name:r.name,phone:r.phone,listingType:r.listing_type,propertyType:r.property_type,
    areaM2:r.area_m2,totalPriceVnd:r.total_price_vnd,monthlyRent:r.monthly_rent,distanceM:Number(r.distance_m)
  },submitted));
  if(duplicate)throw new AppError('Thông tin cập nhật trùng tin #'+duplicate.id+'. Hãy kiểm tra lại tài sản.',409);
}

// Only edit an already-published, active listing. Creation and publication use
// existing moderation; this endpoint cannot change ownership, contact, pin,
// listing type, category, room inventory or publication status.
export async function updateAdminHousing(actor,id,body,transaction=withTransaction){
  assertAdmin(actor);
  const key=adminHousingIdSchema.safeParse(id),parsed=adminHousingUpdateSchema.safeParse(body);
  if(!key.success||!parsed.success)throw new AppError('Thông tin cập nhật không hợp lệ.',400);
  const input=parsed.data;
  const result=await transaction(async client=>{
    const {rows:[row]}=await client.query([
      'SELECT p.id,p.name,p.address,p.description,p.phone,p.status AS place_status,',
      'hl.listing_type,hl.property_type,hl.listing_status,hl.area_m2,hl.total_price_vnd,hl.monthly_rent,',
      'jsonb_array_length(hl.room_types) AS room_type_count,',
      '(hl.expires_at IS NULL OR hl.expires_at>NOW()) AS not_expired, '+VERSION+' AS version',
      "FROM places p JOIN categories c ON c.id=p.category_id AND c.slug='bat-dong-san'",
      'JOIN housing_listings hl ON hl.place_id=p.id WHERE p.id=$1 FOR UPDATE OF p,hl'
    ].join('\n'),[key.data]);
    if(!row)throw new AppError('Không tìm thấy hồ sơ bất động sản.',404);
    if(!row.property_type||!['SALE','RENT'].includes(row.listing_type)||row.place_status!=='PUBLISHED'||
      row.listing_status!=='ACTIVE'||row.not_expired!==true)
      throw new AppError('Chỉ sửa trực tiếp tin đang hoạt động và còn hạn. Tin khác phải qua rà soát.',409);
    if(row.version!==input.expectedVersion)throw new AppError('Tin đã thay đổi. Hãy tải lại trước khi sửa.',409);
    const previous={name:row.name,address:row.address||'',description:row.description||'',
      priceVnd:money(row.listing_type==='SALE'?row.total_price_vnd:row.monthly_rent),areaM2:money(row.area_m2)};
    const changes=Object.fromEntries(Object.keys(previous).filter(k=>input[k]!==undefined&&input[k]!==previous[k]).map(k=>[k,input[k]]));
    const keys=Object.keys(changes);
    if(!keys.length)return {ok:true,id:key.data,changedFields:[]};
    if(Number(row.room_type_count)>0&&('priceVnd' in changes||'areaM2' in changes))
      throw new AppError('Tin có nhiều loại phòng; cần cập nhật qua luồng duyệt danh sách loại phòng.',409);
    if(row.listing_type==='RENT'&&changes.priceVnd>100000000)
      throw new AppError('Giá thuê không được vượt quá 100 triệu đồng/tháng.',400);
    const values={...previous,...changes};
    if(keys.some(k=>['name','areaM2','priceVnd'].includes(k)))await ensureNotDuplicate(client,row,values);
    if('priceVnd' in changes||'areaM2' in changes){
      const priceColumn=row.listing_type==='SALE'?'total_price_vnd':'monthly_rent';
      await client.query('UPDATE housing_listings SET '+priceColumn+'=COALESCE($2,'+priceColumn+'),area_m2=COALESCE($3,area_m2),updated_at=NOW() WHERE place_id=$1',
        [key.data,changes.priceVnd??null,changes.areaM2??null]);
    }
    const label='priceVnd' in changes?new Intl.NumberFormat('vi-VN').format(changes.priceVnd)+' đ'+(row.listing_type==='RENT'?'/tháng':''):null;
    await client.query('UPDATE places SET name=COALESCE($2,name),address=COALESCE($3,address),description=COALESCE($4,description),price_level=COALESCE($5,price_level),updated_at=NOW() WHERE id=$1',
      [key.data,changes.name??null,changes.address??null,changes.description??null,label]);
    await writeAuditLog({actorUserId:actor.id,action:'ADMIN_HOUSING_UPDATED',entityType:'PLACE',entityId:key.data,
      metadata:{changedFields:keys},client});
    return {ok:true,id:key.data,changedFields:keys};
  });
  invalidatePlaceBoundsCache();
  return result;
}
