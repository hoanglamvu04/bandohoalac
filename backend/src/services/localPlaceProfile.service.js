import {z} from 'zod';
import {pool,withTransaction} from '../database/pool.js';
import {AppError} from '../utils/AppError.js';
import {isInsideServiceCoverage} from '../config/mapCoverage.js';
import {writeAuditLog} from './audit.service.js';

// Keep existing category slugs intact: profiles add optional, curated subtypes.
const taxonomy=Object.freeze({
 'an-uong':{rice:'Cơm',pho:'Phở',bun:'Bún',hotpot:'Lẩu',grill:'Nướng',snack:'Ăn vặt',banhmi:'Bánh mì',restaurant:'Nhà hàng',other:'Ăn uống khác'},
 cafe:{coffee:'Cà phê',milk_tea:'Trà sữa',garden:'Cafe sân vườn',work:'Cafe học tập/làm việc',dessert:'Đồ uống & tráng miệng',other:'Cafe khác'},
 'sieu-thi':{market:'Chợ',supermarket:'Siêu thị',grocery:'Tạp hóa',convenience:'Cửa hàng tiện lợi',clothing:'Thời trang',other:'Mua sắm khác'},
 'y-te':{pharmacy:'Nhà thuốc',clinic:'Phòng khám',dental:'Nha khoa',hospital:'Bệnh viện',health_station:'Trạm y tế',other:'Y tế khác'},
 'dich-vu':{laundry:'Giặt là',motorbike:'Sửa xe máy',hair:'Cắt tóc / salon',copy:'Photocopy',building_supply:'Vật liệu xây dựng',other:'Dịch vụ khác'},
 'the-thao':{gym:'Gym',football:'Sân bóng',badminton:'Cầu lông',pickleball:'Pickleball',swimming:'Bể bơi',other:'Thể thao khác'},
 'truong-hoc':{preschool:'Mầm non',school:'Phổ thông',university:'Đại học / cao đẳng',training:'Trung tâm đào tạo',other:'Giáo dục khác'},
 'trai-nghiem':{billiards:'Bi-a',karaoke:'Karaoke',gaming:'Gaming',museum:'Bảo tàng',camping:'Cắm trại',other:'Trải nghiệm khác'}
});
const attributes=Object.freeze({wifi:'Wi-Fi',delivery:'Giao hàng',takeaway:'Mang đi',parking:'Chỗ để xe',airConditioned:'Điều hòa',privateRoom:'Phòng riêng',workFriendly:'Phù hợp học/làm việc',vegetarian:'Có món chay'});
const sources=Object.freeze({FIELD_SURVEY:'Khảo sát thực tế',BUSINESS_PROVIDED:'Cơ sở cung cấp',AUTHORIZED_PUBLIC_SOURCE:'Nguồn công khai được phép sử dụng'});
const food=slug=>slug==='an-uong'||slug==='cafe';
const money=z.number().int().min(0).max(100000000).nullable();
const attributeSchema=z.object(Object.fromEntries(Object.keys(attributes).map(key=>[key,z.boolean().nullable().optional()]))).strict();
const schema=z.object({
 subtype:z.string().max(40).nullable(),
 priceFromVnd:money,priceToVnd:money,
 attributes:attributeSchema,
 menu:z.array(z.object({name:z.string().trim().min(1).max(120),group:z.string().trim().max(60),priceVnd:money}).strict()).max(40),
 source:z.enum(Object.keys(sources)),
 observedOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
}).strict();
const invalid=message=>new AppError(message,400);
const has=(obj,key)=>Object.hasOwn(obj,key);
export function localProfileOptions(category){
 if(!has(taxonomy,category))return null;
 return {subtypes:Object.entries(taxonomy[category]).map(([value,label])=>({value,label})),
  food:food(category),attributes:food(category)?attributes:{},sources};
}
export function validateLocalProfile(category,input,now=new Date()){
 const options=localProfileOptions(category), parsed=schema.safeParse(input);
 if(!options||!parsed.success)throw invalid('Hồ sơ địa điểm không hợp lệ.');
 const d=parsed.data;
 if(d.subtype!==null&&!has(taxonomy[category],d.subtype))throw invalid('Loại hình không thuộc danh mục hiện tại.');
 if(!options.food&&(d.menu.length||d.priceFromVnd!==null||d.priceToVnd!==null||Object.keys(d.attributes).length))throw invalid('Thực đơn và tiện ích ăn uống chỉ áp dụng cho quán ăn/cafe.');
 if(d.priceFromVnd!==null&&d.priceToVnd!==null&&d.priceFromVnd>d.priceToVnd)throw invalid('Khoảng giá không hợp lệ.');
 const date=new Date(d.observedOn+'T00:00:00Z');
 const localToday=new Date(now.getTime()+7*3600000).toISOString().slice(0,10);
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==d.observedOn||d.observedOn<'1900-01-01'||d.observedOn>localToday)throw invalid('Ngày ghi nhận không hợp lệ.');
 return d;
}
function idOf(value){const id=String(value);if(!/^[1-9]\d{0,14}$/.test(id))throw invalid('Mã địa điểm không hợp lệ.');return id;}
async function readRow(id,client,lock=false){
 const {rows:[row]}=await client.query(`SELECT p.id,p.status,p.slug,c.slug AS category_slug,
 ST_X(p.location) AS lng,ST_Y(p.location) AS lat,f.data,f.updated_at
 FROM places p JOIN categories c ON c.id=p.category_id
 LEFT JOIN local_place_profiles f ON f.place_id=p.id AND f.category_slug=c.slug
 WHERE p.id=$1${lock?' FOR UPDATE OF p':''}`,[idOf(id)]);
 if(!row||!isInsideServiceCoverage(Number(row.lng),Number(row.lat))||String(row.slug).startsWith('demo-thach-that-'))throw new AppError('Không tìm thấy địa điểm.',404);
 return row;
}
function readable(row){
 if(!row.data||!localProfileOptions(row.category_slug))return null;
 try{
  const d=validateLocalProfile(row.category_slug,row.data);
  return {...d,subtypeLabel:d.subtype?taxonomy[row.category_slug][d.subtype]:null,
    sourceLabel:sources[d.source],updatedAt:row.updated_at};
 }catch{return null;}
}
export async function getLocalPlaceProfile(id,{admin=false,client=pool}={}){
 const row=await readRow(id,client);
 if(!admin&&row.status!=='PUBLISHED')throw new AppError('Không tìm thấy địa điểm.',404);
 const profile=readable(row);
 if(admin)return {categorySlug:row.category_slug,options:localProfileOptions(row.category_slug),profile};
 return {profile,attributeLabels:food(row.category_slug)?attributes:{}};
}
// Caller holds a transaction; public routes never call this function.
export async function saveLocalProfileInTransaction(id,actor,input,client){
 const row=await readRow(id,client,true),d=validateLocalProfile(row.category_slug,input);
 if(row.status==='ARCHIVED'||row.status==='REJECTED')throw new AppError('Không thể sửa hồ sơ địa điểm đã ẩn hoặc bị từ chối.',409);
 await client.query(`INSERT INTO local_place_profiles(place_id,category_slug,data) VALUES($1,$2,$3::jsonb)
 ON CONFLICT(place_id) DO UPDATE SET category_slug=EXCLUDED.category_slug,data=EXCLUDED.data,updated_at=now()`,
 [idOf(id),row.category_slug,JSON.stringify(d)]);
 await writeAuditLog({client,actorUserId:actor,action:'LOCAL_PROFILE_UPDATE',entityType:'PLACE',entityId:idOf(id),
 metadata:{categorySlug:row.category_slug,subtype:d.subtype,source:d.source,observedOn:d.observedOn,menuCount:d.menu.length}});
 return getLocalPlaceProfile(id,{admin:true,client});
}
export function saveLocalPlaceProfile(id,actor,input){return withTransaction(client=>saveLocalProfileInTransaction(id,actor,input,client));}
