export const isTroListing=p=>p?.externalSource==='trohoalac';
export const isTroId=id=>/^-[1-9]\d*$/.test(String(id));
export function troDetailUrl(p){
 if(!isTroListing(p)||typeof p.externalId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.externalId))return '';
 const expected='https://tro.dothihoalac.vn/#/room/'+p.externalId;
 return typeof p.detailUrl==='string'&&p.detailUrl.toLowerCase()===expected.toLowerCase()&&p.detailUrl.startsWith('https://tro.dothihoalac.vn/#/room/')?p.detailUrl:'';
}
export const troFresh=(p,now=Date.now())=>isTroListing(p)&&Number.isFinite(Date.parse(p.snapshotExpiresAt))&&Date.parse(p.snapshotExpiresAt)>now&&Boolean(troDetailUrl(p));
export const troGroupKey=p=>isTroListing(p)&&p.facilityId?JSON.stringify([p.facilityId,Number(p.lng),Number(p.lat)]):null;
export function troAvailability(p){
 if(p?.sourceStatus!=='available')return p?.sourceStatus==='upcoming'?'Sắp có phòng · chưa xác nhận trống':'Chưa xác nhận';
 const rooms=Number(p.housing?.availableRooms)||0,spots=Number(p.availableSpots)||0;
 return rooms>0?rooms+' phòng còn trống':spots>0?spots+' chỗ còn trống':'Chưa xác nhận còn trống';
}
export const troOfferLabel=kind=>({rent:'Thuê phòng',transfer:'Nhượng phòng',roommate:'Ở ghép',bed:'Giường/chỗ ở'})[kind]||'Cho thuê';
export function groupTroMapPlaces(places,selectedId){
 const groups=new Map(),out=[];
 for(const p of places){
  const key=troGroupKey(p);
  if(!key){out.push(p);continue;}
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 for(const rows of groups.values()){
  const sorted=[...rows].sort((a,b)=>(a.housing?.monthlyRent??Infinity)-(b.housing?.monthlyRent??Infinity)||String(a.id).localeCompare(String(b.id)));
  const representative=rows.find(p=>String(p.id)===String(selectedId))||sorted[0];
  const min=sorted.find(p=>p.housing?.monthlyRent!=null)?.housing.monthlyRent??null;
  out.push({...representative,housing:{...representative.housing,monthlyRent:min,roomTypeCount:rows.length>1?rows.length:0}});
 }
 return out;
}
