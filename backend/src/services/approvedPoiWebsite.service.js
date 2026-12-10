import https from 'node:https';
import {Resolver} from 'node:dns/promises';
import {isIP} from 'node:net';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {AppError} from '../utils/AppError.js';

export const MAX_WEBSITE_PAGES=10;
const MAX_HTML_BYTES=1024*1024;
const MAX_ENTITIES=200;
const USER_AGENT='HOLAMaps-POI/1.0 (+https://maps.dothihoalac.vn/)';
const bad=()=>new AppError('Trang nguồn không hợp lệ, không truy cập được hoặc vượt giới hạn.',502);
const text=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const digest=v=>createHash('sha256').update(v).digest('hex');

export function approvedWebsitePage(value){
 if(typeof value!=='string'||value.length>1500)return null;
 try{
  const url=new URL(value);
  // Exact, pre-authorized public HTTPS pages; no credentials, ports,
  // query tokens, fragments, IP literals, or internal hostnames.
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.hostname.endsWith('.')||
     isIP(url.hostname)||!url.hostname.includes('.')||
     /(?:^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion|arpa)$/.test(url.hostname))return null;
  return url.href;
 }catch{return null;}
}
export function isPublicWebsiteIPv4(address){
 if(isIP(address)!==4)return false;
 const [a,b,c]=address.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||
   a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||
   a===192&&(b===168||b===0||b===88&&c===99)||
   a===198&&(b===18||b===19||b===51&&c===100)||
   a===203&&b===0&&c===113);
}
async function resolvePublicIPv4(host){
 const resolver=new Resolver({timeout:4000,tries:1});
 return resolver.resolve4(host);
}
export async function pinnedWebsiteAddress(host,resolve=resolvePublicIPv4){
 let addresses;
 try{addresses=await resolve(host);}catch{throw bad();}
 if(!Array.isArray(addresses)||!addresses.length||addresses.some(a=>!isPublicWebsiteIPv4(a)))throw bad();
 return addresses[0];
}
// Connect to the checked address, preserving the registered hostname for
// TLS verification/SNI. No redirect, proxy, cookies, auth, subresources,
// JavaScript execution or arbitrary URL from extracted content.
export async function fetchApprovedWebsiteHtml(value){
 const approved=approvedWebsitePage(value);if(!approved)throw bad();
 const url=new URL(approved),address=await pinnedWebsiteAddress(url.hostname);
 return new Promise((resolve,reject)=>{
  const request=https.request(url,{method:'GET',agent:false,family:4,servername:url.hostname,
    rejectUnauthorized:true,signal:AbortSignal.timeout(12000),
    lookup:(_host,options,callback)=>options?.all?callback(null,[{address,family:4}]):callback(null,address,4),
    headers:{'User-Agent':USER_AGENT,'Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'}},response=>{
    const type=String(response.headers['content-type']||'').toLowerCase();
    const encoding=String(response.headers['content-encoding']||'identity').toLowerCase();
    if(response.statusCode!==200||!(/^(text\/html|application\/xhtml\+xml)(;|$)/.test(type))||
       encoding!=='identity'||Number(response.headers['content-length']||0)>MAX_HTML_BYTES){
      response.destroy();reject(bad());return;
    }
    let length=0;const chunks=[];
    response.on('data',chunk=>{length+=chunk.length;if(length>MAX_HTML_BYTES){response.destroy();request.destroy();reject(bad());return;}chunks.push(chunk);});
    response.on('error',()=>reject(bad()));response.on('aborted',()=>reject(bad()));
    response.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
  });
  request.on('error',()=>reject(bad()));request.end();
 });
}

const categoryByType=new Map(Object.entries({
 Store:'sieu-thi',GroceryStore:'sieu-thi',ConvenienceStore:'sieu-thi',ShoppingCenter:'sieu-thi',DepartmentStore:'sieu-thi',ClothingStore:'sieu-thi',HardwareStore:'sieu-thi',BookStore:'sieu-thi',ElectronicsStore:'sieu-thi',Florist:'sieu-thi',FurnitureStore:'sieu-thi',HomeGoodsStore:'sieu-thi',MobilePhoneStore:'sieu-thi',
 Restaurant:'an-uong',FastFoodRestaurant:'an-uong',Bakery:'an-uong',FoodEstablishment:'an-uong',CafeOrCoffeeShop:'cafe',
 School:'truong-hoc',Preschool:'truong-hoc',ElementarySchool:'truong-hoc',MiddleSchool:'truong-hoc',HighSchool:'truong-hoc',CollegeOrUniversity:'truong-hoc',
 Hospital:'y-te',MedicalClinic:'y-te',Pharmacy:'y-te',Dentist:'y-te',VeterinaryCare:'y-te',
 GovernmentOffice:'co-quan',GovernmentBuilding:'co-quan',CityHall:'co-quan',PostOffice:'co-quan',PoliceStation:'co-quan',FireStation:'co-quan',Library:'co-quan',
 BankOrCreditUnion:'ngan-hang-atm',AutomatedTeller:'ngan-hang-atm',GasStation:'nhien-lieu-sac',ElectricVehicleChargingStation:'nhien-lieu-sac',
 BusStation:'giao-thong',BusStop:'giao-thong',TrainStation:'giao-thong',ParkingFacility:'giao-thong',
 AutoRepair:'dich-vu',AutoWash:'dich-vu',HairSalon:'dich-vu',BeautySalon:'dich-vu',DryCleaningOrLaundry:'dich-vu',Locksmith:'dich-vu',
 SportsActivityLocation:'the-thao',ExerciseGym:'the-thao',StadiumOrArena:'the-thao',GolfCourse:'the-thao',SwimmingPool:'the-thao',
 Park:'check-in',LandmarksOrHistoricalBuildings:'check-in',PlaceOfWorship:'check-in',
 Museum:'trai-nghiem',ArtGallery:'trai-nghiem',Zoo:'trai-nghiem',TouristAttraction:'khu-du-lich',AmusementPark:'khu-du-lich'
}));
const excludedTypes=new Set(['Person','RealEstateAgent','RealEstateListing','Residence','Apartment','ApartmentComplex','House','SingleFamilyResidence','Accommodation','LodgingBusiness','Hotel','Motel','Hostel','BedAndBreakfast','VacationRental','Offer','Product','Service']);
function schemaType(value){
 if(typeof value!=='string')return '';
 return value.replace(/^https?:\/\/schema\.org\//,'');
}
function number(value){
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value==='string'&&/^-?\d{1,3}(?:\.\d{1,12})?$/.test(value.trim()))return Number(value);
 return null;
}
function addressOf(value){
 if(typeof value==='string')return text(value,300)||null;
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 return [value.streetAddress,value.addressLocality,value.addressRegion,value.postalCode].map(v=>text(v,150)).filter(Boolean).join(', ').slice(0,300)||null;
}
const DAY_CODES={Monday:'Mo',Tuesday:'Tu',Wednesday:'We',Thursday:'Th',Friday:'Fr',Saturday:'Sa',Sunday:'Su'};
const HOUR=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function normalizeReportedHours(value){
 if(!Array.isArray(value))return [];
 const result=[],seen=new Set();
 for(const entry of value.slice(0,28)){
  if(!entry||!['Mo','Tu','We','Th','Fr','Sa','Su'].includes(entry.day)||typeof entry.opens!=='string'||typeof entry.closes!=='string'||
    !HOUR.test(entry.opens)||!HOUR.test(entry.closes)||entry.opens===entry.closes)continue;
  const key=entry.day+' '+entry.opens+'-'+entry.closes;
  if(!seen.has(key)){seen.add(key);result.push({day:entry.day,opens:entry.opens,closes:entry.closes});}
 }
 return result.slice(0,14);
}
function extractReportedHours(value){
 const rows=Array.isArray(value)?value:value?[value]:[],out=[];
 for(const row of rows.slice(0,14)){
  // Ignore seasonal/special periods and do not infer holidays or 24/7.
  if(!row||typeof row!=='object'||row.validFrom||row.validThrough||row.description)continue;
  const days=Array.isArray(row.dayOfWeek)?row.dayOfWeek:[row.dayOfWeek];
  for(const value of days.slice(0,7)){
   const day=Object.hasOwn(DAY_CODES,schemaType(value))?DAY_CODES[schemaType(value)]:null;
   if(day)out.push({day,opens:row.opens,closes:row.closes});
  }
 }
 return normalizeReportedHours(out);
}
function extractJsonLdEntities(html){
 if(typeof html!=='string'||Buffer.byteLength(html)>MAX_HTML_BYTES)throw bad();
 // Linear bounded traversal of script blocks. Ignore executable JS, arbitrary
 // HTML content, remote @context values and external references.
 const lower=html.toLowerCase(),entities=[];
 let from=0,blocks=0;
 while(from<lower.length){
  const start=lower.indexOf('<script',from);if(start===-1)break;
  const boundary=lower[start+7];if(boundary&&!/[\s/>]/.test(boundary)){from=start+7;continue;}
  const end=lower.indexOf('>',start+7);if(end===-1)break;
  const close=lower.indexOf('</script',end+1);if(close===-1)break;
  from=close+8;if(++blocks>100)throw bad();
  const opening=html.slice(start+7,end);
  if(!/(?:^|\s)type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?=\s|$))/i.test(opening))continue;
  let data;try{data=JSON.parse(html.slice(end+1,close));}catch{continue;}
  const queue=[data];let visited=0;
  for(let i=0;i<queue.length;i++){
   if(++visited>1000)throw bad();
   const node=queue[i];if(Array.isArray(node)){for(const child of node)queue.push(child);continue;}
   if(!node||typeof node!=='object')continue;
   const types=(Array.isArray(node['@type'])?node['@type']:[node['@type']]).map(schemaType);
   if(!types.some(t=>excludedTypes.has(t))){
    // Generic LocalBusiness/Organization alone is deliberately ambiguous.
    // Prefer the more specific type rather than the first generic category.
    const specific=types.find(t=>t!=='Store'&&t!=='FoodEstablishment'&&t!=='SportsActivityLocation'&&categoryByType.has(t));
    const mapped=categoryByType.get(specific||types.find(t=>categoryByType.has(t)));
    const name=text(node.name,200);
    if(mapped&&name){
     entities.push({entityId:text(node['@id'],1000),name,categorySlug:mapped,address:addressOf(node.address),
      lat:number(node.geo?.latitude),lng:number(node.geo?.longitude),openingHours:extractReportedHours(node.openingHoursSpecification)});
     if(entities.length>MAX_ENTITIES)throw bad();
    }
   }
   if(node['@graph'])queue.push(node['@graph']);
   if(node.mainEntity)queue.push(node.mainEntity);
   // Traverse only explicit listing wrappers, never arbitrary nested objects.
   if(types.includes('ItemList')&&node.itemListElement)queue.push(node.itemListElement);
   if(types.includes('ListItem')&&node.item)queue.push(node.item);
  }
 }
 return entities;
}
export function extractApprovedWebsiteRecords(html,page){
 const sourceUrl=approvedWebsitePage(page);if(!sourceUrl)throw bad();
 const entities=extractJsonLdEntities(html),seen=new Set(),rows=[];
 for(const entity of entities){
  // Stable page identifier for a single business; multi-location pages must
  // provide explicit stable entity IDs. No synthetic IDs from coordinates.
  const key=entity.entityId||(entities.length===1?'SINGLE_PAGE_ENTITY':'');
  if(!key||seen.has(key))continue;seen.add(key);
  rows.push({id:digest(sourceUrl+'\n'+key),name:entity.name,categorySlug:entity.categorySlug,address:entity.address,
   lat:entity.lat,lng:entity.lng,sourceUrl,coordinateEvidence:'SCHEMA_ORG_REPORTED',openingHours:entity.openingHours});
 }
 return rows;
}
export async function collectApprovedWebsiteRows(feed,{fetchHtml=fetchApprovedWebsiteHtml,pause=sleep}={}){
 if(!Array.isArray(feed.pages)||feed.pages.length<1||feed.pages.length>MAX_WEBSITE_PAGES||
   feed.pages.some(page=>!approvedWebsitePage(page)))throw bad();
 const rows=[];
 for(let i=0;i<feed.pages.length;i++){
  if(i)await pause(1500);
  const page=feed.pages[i];
  const html=await fetchHtml(page);
  rows.push(...extractApprovedWebsiteRecords(html,page));
  if(rows.length>MAX_ENTITIES*MAX_WEBSITE_PAGES)throw bad();
 }
 return rows;
}
