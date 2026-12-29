import { randomUUID } from 'node:crypto';
import { pool } from '../database/pool.js';
import { isInsideServiceCoverage } from '../config/mapCoverage.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from './audit.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const NATIVE_PREFIX = 'native-';
const SOURCE = 'HOLA_MAPS';
const publicUrl = id => '/api/halo/v1/native-media/' + id;
const fields = 'v.id,v.title,v.address,v.caption,v.author,v.taken_on::text,v.rights_evidence,v.status,v.version,v.published_at,v.updated_at,ST_Y(v.location) AS lat,ST_X(v.location) AS lng';
export function validId(id) {
  if (typeof id !== 'string' || !UUID.test(id)) throw new AppError('Mã góc nhìn hoặc ảnh không hợp lệ.', 400);
  return id;
}
function boundedText(value, max, required = false) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) throw new AppError('Thông tin góc nhìn không hợp lệ hoặc quá dài.',400);
  return value.trim();
}
export function normalizeViewpoint(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError('Dữ liệu không hợp lệ.',400);
  const {title,address='',caption='',author='',takenOn=null,rightsEvidence='',lat=null,lng=null} = body;
  if ((lat !== null || lng !== null) && (typeof lat !== 'number' || typeof lng !== 'number' || !isInsideServiceCoverage(lng,lat))) throw new AppError('Chọn tọa độ hợp lệ trong vùng HOLA Maps.',400);
  if (takenOn !== null && (typeof takenOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(takenOn) || !Number.isFinite(Date.parse(takenOn)) || new Date(takenOn).toISOString().slice(0,10) !== takenOn || takenOn.startsWith('0000'))) throw new AppError('Ngày chụp không hợp lệ.',400);
  return [boundedText(title,200,true),boundedText(address,500),boundedText(caption,4000),boundedText(author,200),takenOn,boundedText(rightsEvidence,1000),lng,lat];
}
function version(value) {
  if (!Number.isInteger(value) || value < 1 || value > 2147483646) throw new AppError('Phiên bản không hợp lệ. Hãy tải lại.',400);
  return value;
}
async function tx(work) {
  const db=await pool.connect();
  try { await db.query('BEGIN'); const result=await work(db); await db.query('COMMIT'); return result; }
  catch(error) { await db.query('ROLLBACK'); throw error; }
  finally { db.release(); }
}
function adminItem(row, images=[]) {
  return {id:row.id,title:row.title,address:row.address,caption:row.caption,author:row.author,takenOn:row.taken_on,rightsEvidence:row.rights_evidence,lat:row.lat===null?null:Number(row.lat),lng:row.lng===null?null:Number(row.lng),status:row.status,version:row.version,publishedAt:row.published_at,updatedAt:row.updated_at,images:images.map(i=>({id:i.id}))};
}
async function readAdmin(db,id) {
  const {rows:[row]}=await db.query('SELECT '+fields+' FROM native_viewpoints v WHERE v.id=$1',[validId(id)]);
  if (!row) throw new AppError('Không tìm thấy góc nhìn.',404);
  const {rows}=await db.query('SELECT id FROM native_viewpoint_images WHERE viewpoint_id=$1 ORDER BY sort_order,created_at,id',[id]);
  return adminItem(row,rows);
}
async function lock(db,id,expectedVersion) {
  const {rows:[row]}=await db.query('SELECT '+fields+' FROM native_viewpoints v WHERE v.id=$1 FOR UPDATE',[validId(id)]);
  if (!row) throw new AppError('Không tìm thấy góc nhìn.',404);
  if (row.version!==version(expectedVersion)) throw new AppError('Góc nhìn đã thay đổi. Tải lại trước khi tiếp tục.',409);
  return row;
}
function editable(row) {
  if (row.status==='PUBLISHED') throw new AppError('Hãy ẩn góc nhìn trước khi sửa thông tin hoặc ảnh.',409);
}
async function touch(db,id,actor,action) {
  await db.query('UPDATE native_viewpoints SET version=version+1,updated_by=$2,updated_at=NOW() WHERE id=$1',[id,actor]);
  await writeAuditLog({actorUserId:actor,action,entityType:'NATIVE_VIEWPOINT',entityId:id,client:db});
}
export async function listNativeAdmin(offset=0) {
  if (!Number.isInteger(offset)||offset<0||offset>10000) throw new AppError('Trang không hợp lệ.',400);
  const {rows}=await pool.query('SELECT '+fields+', (SELECT count(*)::int FROM native_viewpoint_images i WHERE i.viewpoint_id=v.id) AS image_count FROM native_viewpoints v ORDER BY updated_at DESC,id LIMIT 31 OFFSET $1',[offset]);
  return {items:rows.slice(0,30).map(r=>({...adminItem(r),imageCount:r.image_count})),hasMore:rows.length>30};
}
export const getNativeAdmin = id => readAdmin(pool,id);
export async function createNative(body,actor) {
  const args=normalizeViewpoint(body);
  return tx(async db=>{
    const id=randomUUID();
    await db.query(`INSERT INTO native_viewpoints(id,title,address,caption,author,taken_on,rights_evidence,location,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $8::double precision IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($8,$9),4326) END,$10,$10)`,[id,...args,actor]);
    await writeAuditLog({actorUserId:actor,action:'VIEWPOINT_CREATE',entityType:'NATIVE_VIEWPOINT',entityId:id,client:db});
    return readAdmin(db,id);
  });
}
export async function updateNative(id,body,actor) {
  const args=normalizeViewpoint(body);
  return tx(async db=>{
    editable(await lock(db,id,body.version));
    await db.query(`UPDATE native_viewpoints SET title=$2,address=$3,caption=$4,author=$5,taken_on=$6,rights_evidence=$7,
      location=CASE WHEN $8::double precision IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($8,$9),4326) END WHERE id=$1`,[id,...args]);
    await touch(db,id,actor,'VIEWPOINT_UPDATE');
    return readAdmin(db,id);
  });
}
export async function setNativeStatus(id,body,actor) {
  if (!['PUBLISHED','HIDDEN'].includes(body?.status) || body.confirmed!==true) throw new AppError('Cần xác nhận thao tác xuất bản hoặc ẩn.',400);
  return tx(async db=>{
    const row=await lock(db,id,body.version);
    if (body.status==='PUBLISHED') {
      if (row.status==='PUBLISHED') return readAdmin(db,id);
      const {rows:[count]}=await db.query('SELECT count(*)::int AS n FROM native_viewpoint_images WHERE viewpoint_id=$1',[id]);
      if (!row.author.trim() || !row.rights_evidence.trim() || row.lat===null || !isInsideServiceCoverage(row.lng,row.lat) || !count.n) throw new AppError('Cần tác giả, căn cứ quyền ảnh, tọa độ và ít nhất 1 ảnh trước khi xuất bản.',400);
    }
    await db.query(`UPDATE native_viewpoints SET status=$2,published_at=CASE WHEN $2='PUBLISHED' THEN NOW() ELSE published_at END WHERE id=$1`,[id,body.status]);
    await touch(db,id,actor,body.status==='PUBLISHED'?'VIEWPOINT_PUBLISH':'VIEWPOINT_HIDE');
    return readAdmin(db,id);
  });
}
export async function addNativeImage(id,expectedVersion,bytes,actor) {
  if (!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>2097152||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP') throw new AppError('Ảnh WebP sau xử lý phải nhỏ hơn hoặc bằng 2 MB.',400);
  return tx(async db=>{
    editable(await lock(db,id,expectedVersion));
    const {rows:[count]}=await db.query('SELECT count(*)::int AS n,COALESCE(max(sort_order),0) AS last FROM native_viewpoint_images WHERE viewpoint_id=$1',[id]);
    if (count.n>=10) throw new AppError('Tối đa 10 ảnh cho một góc nhìn.',400);
    await db.query('INSERT INTO native_viewpoint_images(id,viewpoint_id,image_bytes,sort_order) VALUES($1,$2,$3,$4)',[randomUUID(),id,bytes,count.last+1]);
    await touch(db,id,actor,'VIEWPOINT_IMAGE_ADD');
    return readAdmin(db,id);
  });
}
export async function changeNativeImage(id,imageId,body,actor) {
  validId(imageId);
  if (!['cover','remove'].includes(body?.action)||body.confirmed!==true) throw new AppError('Cần xác nhận thao tác ảnh.',400);
  return tx(async db=>{
    editable(await lock(db,id,body.version));
    const {rowCount}=await db.query('SELECT id FROM native_viewpoint_images WHERE id=$1 AND viewpoint_id=$2',[imageId,id]);
    if (!rowCount) throw new AppError('Không tìm thấy ảnh.',404);
    if (body.action==='remove') await db.query('DELETE FROM native_viewpoint_images WHERE id=$1 AND viewpoint_id=$2',[imageId,id]);
    else {
      await db.query('UPDATE native_viewpoint_images SET sort_order=0 WHERE viewpoint_id=$1 AND sort_order=-1',[id]);
      await db.query('UPDATE native_viewpoint_images SET sort_order=-1 WHERE id=$1 AND viewpoint_id=$2',[imageId,id]);
    }
    await touch(db,id,actor,body.action==='cover'?'VIEWPOINT_IMAGE_COVER':'VIEWPOINT_IMAGE_REMOVE');
    return readAdmin(db,id);
  });
}
export async function readNativeImage(imageId,{admin=false,viewpointId=null}={}) {
  const args=[validId(imageId)];
  let where=" AND v.status='PUBLISHED'";
  if(admin){args.push(validId(viewpointId));where=' AND v.id=$2';}
  const {rows:[row]}=await pool.query('SELECT i.image_bytes FROM native_viewpoint_images i JOIN native_viewpoints v ON v.id=i.viewpoint_id WHERE i.id=$1'+where,args);
  if(!row) throw new AppError('Không tìm thấy ảnh.',404);
  return row.image_bytes;
}
export async function listNativeFeatures(params={}) {
  const values=[params.west,params.south,params.east,params.north].map(Number);
  const bounded=values.every(Number.isFinite);
  const {rows}=await pool.query(`SELECT v.id,v.title,v.address,ST_Y(v.location) AS lat,ST_X(v.location) AS lng,
       (SELECT i.id FROM native_viewpoint_images i WHERE i.viewpoint_id=v.id ORDER BY sort_order,created_at,id LIMIT 1) AS cover,
       (SELECT count(*)::int FROM native_viewpoint_images i WHERE i.viewpoint_id=v.id) AS n
       FROM native_viewpoints v WHERE v.status='PUBLISHED' AND v.location IS NOT NULL
       ${bounded?'AND v.location && ST_MakeEnvelope($1,$2,$3,$4,4326)':''}
       ORDER BY v.published_at DESC,v.id LIMIT 800`,bounded?values:[]);
  return rows.filter(r=>r.cover).map(r=>({type:'Feature',id:'halo-'+NATIVE_PREFIX+r.id,geometry:{type:'Point',coordinates:[Number(r.lng),Number(r.lat)]},properties:{id:'halo-'+NATIVE_PREFIX+r.id,haloSpotId:NATIVE_PREFIX+r.id,layerType:'HALO',source:SOURCE,sourceLabel:'HOLA MAPS',name:r.title,address:r.address,placeId:null,postCount:1,mediaCount:r.n,coverUrl:publicUrl(r.cover)}}));
}
export async function readNativeSpot(id) {
  // Read publication state and image metadata in one statement, no draft evidence or actor IDs in response.
  const {rows}=await pool.query(`SELECT v.id,v.title,v.address,v.caption,v.author,v.taken_on::text,v.published_at,ST_Y(v.location) AS lat,ST_X(v.location) AS lng,i.id AS image_id
    FROM native_viewpoints v JOIN native_viewpoint_images i ON i.viewpoint_id=v.id
    WHERE v.id=$1 AND v.status='PUBLISHED' ORDER BY i.sort_order,i.created_at,i.id`,[validId(id)]);
  if(!rows.length) throw new AppError('Không tìm thấy góc nhìn.',404);
  const r=rows[0];
  return {id:NATIVE_PREFIX+r.id,source:SOURCE,sourceLabel:'HOLA MAPS',placeId:null,label:r.title,address:r.address,lat:Number(r.lat),lng:Number(r.lng),mediaCount:rows.length,media:rows.map(i=>({id:i.image_id,url:publicUrl(i.image_id),thumbnailUrl:publicUrl(i.image_id),source:SOURCE,sourceLabel:'HOLA MAPS',postId:NATIVE_PREFIX+r.id,caption:r.caption,metadata:{title:r.title,takenOn:r.taken_on},user:{name:r.author},postedAt:r.published_at}))};
}
