import path from 'node:path';
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {AppError} from '../utils/AppError.js';
import {isInsideServiceCoverage} from '../config/mapCoverage.js';
import {approvedWebsitePage,collectApprovedWebsiteRows,MAX_WEBSITE_PAGES,normalizeReportedHours} from './approvedPoiWebsite.service.js';

const MAX_BYTES=4*1024*1024;
export const MAX_FEED_ROWS=5000;
const categories=new Set(['sieu-thi','an-uong','cafe','truong-hoc','y-te','co-quan','ngan-hang-atm','nhien-lieu-sac','giao-thong','dich-vu','the-thao','check-in','trai-nghiem','khu-du-lich']);
const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const invalid=()=>new AppError('Cấu hình danh mục nguồn được cấp quyền chưa hợp lệ.',503);

// Deployment-operator registry. The separate Admin registry is restricted to
// exact operator-allowed hosts and cannot change local file paths or this registry.
export function approvedPoiFeedConfig(env=process.env){
 const raw=env.HOLA_POI_FEEDS_JSON?.trim();
 if(!raw)return {directory:null,feeds:[]};
 if(raw.length>16000)throw invalid();
 let entries;try{entries=JSON.parse(raw);}catch{throw invalid();}
 const directory=env.HOLA_POI_FEED_DIR;
 if(!Array.isArray(entries)||entries.length>5)throw invalid();
 if(entries.length===0)return {directory:null,feeds:[]};
 const ids=new Set(),files=new Set(),pagesSeen=new Set(),feeds=[];
 for(const entry of entries){
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||typeof entry.id!=='string'||!/^[a-z0-9][a-z0-9-]{1,39}$/.test(entry.id)||ids.has(entry.id)||
     entry.stagingPermissionConfirmed!==true)throw invalid();
  const name=clean(entry.name,120),permissionRef=clean(entry.permissionRef,200);
  if(!name||!permissionRef)throw invalid();
  ids.add(entry.id);
  if(entry.pages!==undefined){
   if(entry.file!==undefined||entry.crawlPermissionConfirmed!==true||entry.robotsReviewed!==true||!Array.isArray(entry.pages)||entry.pages.length<1||entry.pages.length>MAX_WEBSITE_PAGES)throw invalid();
   const pages=entry.pages.map(approvedWebsitePage);
   for(const page of pages){if(!page||pagesSeen.has(page))throw invalid();pagesSeen.add(page);}
   if(pagesSeen.size>MAX_WEBSITE_PAGES||new Set(pages.map(p=>new URL(p).hostname)).size!==1)throw invalid();
   feeds.push({id:entry.id,pages,name,permissionRef});
  }else{
   if(!directory||!path.isAbsolute(directory)||typeof entry.file!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.json$/.test(entry.file)||files.has(entry.file))throw invalid();
   files.add(entry.file);feeds.push({id:entry.id,file:entry.file,name,permissionRef});
  }
 }
 return {directory,feeds};
}
export function licensedPoiFeedStatus(env=process.env){
 try{const {feeds}=approvedPoiFeedConfig(env);return {configured:feeds.length>0,sources:feeds.map(({id,name,pages})=>({id,name,kind:pages?'WEBSITE':'JSON_FILE',pageCount:pages?.length||0}))};}
 catch{return {configured:false,sources:[],configurationError:true};}
}
function publicLink(value){
 if(typeof value!=='string'||value.length>2000)return null;
 try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port)return null;url.search='';url.hash='';return url.href;}catch{return null;}
}
export function normalizeLicensedPoi(record,feed){
 if(!record||typeof record!=='object'||Array.isArray(record)||typeof record.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(record.id)||!categories.has(record.categorySlug))return null;
 const name=clean(record.name,200),lng=record.lng,lat=record.lat;
 if(!name||!Number.isFinite(lng)||!Number.isFinite(lat)||!isInsideServiceCoverage(lng,lat))return null;
 const address=clean(record.address,300)||null,sourceUrl=publicLink(record.sourceUrl);
 return {source:'LICENSED_FEED',externalId:feed.id+':'+record.id,name,address,lng,lat,
   mappedCategorySlug:record.categorySlug,basicCategory:record.categorySlug,phone:null,website:null,confidence:null,
   rawPayload:{sourceId:feed.id,sourceName:feed.name,permissionRef:feed.permissionRef,sourceUrl,policy:'STAGING_ONLY',coordinateEvidence:feed.pages?'SCHEMA_ORG_REPORTED':'FEED_REPORTED',sourceOpeningHours:feed.pages?normalizeReportedHours(record.openingHours):[],name,address,lng,lat,categorySlug:record.categorySlug}};
}

async function readFeed(directory,feed){
 let handle;
 try{
  // Filename is a strict single path component. No symlinks/FIFOs. The
  // deployment operator must own and protect the directory and deliver files
  // by atomic rename (never write into a live feed).
  handle=await open(path.join(directory,feed.file),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const before=await handle.stat();
  if(!before.isFile()||before.size>MAX_BYTES)throw Error('invalid feed file');
  const buffer=Buffer.alloc(MAX_BYTES+1);let offset=0;
  while(offset<buffer.length){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}
  const after=await handle.stat();
  if(offset>MAX_BYTES||before.size!==after.size||before.mtimeMs!==after.mtimeMs||offset!==before.size)throw Error('unstable feed file');
  const document=JSON.parse(buffer.subarray(0,offset).toString('utf8'));
  if(document?.version!==1||document?.sourceId!==feed.id||!Array.isArray(document?.records)||document.records.length>MAX_FEED_ROWS)throw Error('invalid feed format');
  return document.records;
 }catch{throw new AppError('Không đọc được danh mục nguồn '+feed.id+'; kiểm tra file và định dạng.',502);}
 finally{if(handle)await handle.close().catch(()=>{});}
}
export function licensedPoiSkipReason(record){
 if(!record||typeof record!=='object'||Array.isArray(record)||typeof record.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(record.id)||!clean(record.name,200))return 'invalid';
 if(!categories.has(record.categorySlug))return 'unsupportedCategory';
 if(!Number.isFinite(record.lng)||!Number.isFinite(record.lat))return 'missingCoordinates';
 if(!isInsideServiceCoverage(record.lng,record.lat))return 'outsideCoverage';
 return null;
}
export async function collectLicensedPoiFeeds(config=approvedPoiFeedConfig(),{read=readFeed,readWebsite=collectApprovedWebsiteRows}={}){
 if(!config.feeds.length)throw new AppError('Chưa cấu hình danh mục POI được cấp quyền.',503);
 const records=[],seen=new Set();let received=0,skipped=0;
 const diagnostics={invalid:0,unsupportedCategory:0,missingCoordinates:0,outsideCoverage:0,duplicateId:0};
 for(const feed of config.feeds){
  const rows=feed.pages?await readWebsite(feed):await read(config.directory,feed);
  if(!Array.isArray(rows))throw new AppError('Danh mục không hợp lệ.',502);
  received+=rows.length;
  if(received>MAX_FEED_ROWS)throw new AppError('Vượt giới hạn 5000 bản ghi mỗi lần nhập.',400);
  for(const row of rows){
   const reason=licensedPoiSkipReason(row);
   if(reason){diagnostics[reason]++;skipped++;continue;}
   const normalized=normalizeLicensedPoi(row,feed);
   if(!normalized){diagnostics.invalid++;skipped++;continue;}
   if(seen.has(normalized.externalId)){diagnostics.duplicateId++;skipped++;continue;}
   seen.add(normalized.externalId);records.push(normalized);
  }
 }
 if(!records.length)throw new AppError('Danh mục không có địa điểm hợp lệ trong vùng phục vụ.',400,{feedDiagnostics:diagnostics,received,skipped});
 return {records,received,skipped,diagnostics};
}
