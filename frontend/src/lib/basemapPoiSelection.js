import {isInsideServiceCoverage} from '../mapConfig.js';

// Read only the named, rendered POI symbols from our local Protomaps
// archive. Do not treat roads, buildings, arbitrary labels or HOLA data
// as imported/verified places. No external request or database mutation.
const NAME_KEYS=['name:vi','name_vi','name','name:latin','name_en'];

export function isLocalBasemapPoi(feature) {
  const layer=feature?.layer||{};
  return (feature?.source||layer.source)==='protomaps' &&
    (feature?.sourceLayer||layer['source-layer'])==='pois' && layer.type==='symbol';
}
export function describeBasemapPoi(feature) {
  if(!isLocalBasemapPoi(feature)||feature.geometry?.type!=='Point')return null;
  const coordinates=feature.geometry.coordinates;
  if(!Array.isArray(coordinates)||coordinates.length<2||
     !Number.isFinite(coordinates[0])||!Number.isFinite(coordinates[1])||
     Math.abs(coordinates[0])>180||Math.abs(coordinates[1])>90)return null;
  let title='';
  for(const key of NAME_KEYS){
    const value=feature.properties?.[key];
    if(typeof value!=='string')continue;
    const cleaned=value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
    if(cleaned&&cleaned.length<=200&&!/^\d+(?:\.\d+)?$/.test(cleaned)){title=cleaned;break;}
  }
  if(!title)return null;
  return {title,subtitle:'Địa điểm từ bản đồ nền · Chưa xác minh',
    featureKind:'basemap-poi',attribution:'© OpenStreetMap contributors · Protomaps',
    lng:coordinates[0],lat:coordinates[1]};
}
export function resolveBasemapPoi(map,point) {
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return null;
  try {
    const layers=(map.getStyle()?.layers||[]).filter(layer=>
      layer.source==='protomaps'&&layer['source-layer']==='pois'&&
      layer.type==='symbol'&&layer.layout?.visibility!=='none').map(layer=>layer.id);
    if(!layers.length)return null;
    const query=geometry=>(map.queryRenderedFeatures(geometry,{layers})||[]).map(describeBasemapPoi).filter(Boolean);
    // Exact rendered symbol hit (text or icon) takes priority. A small
    // touch tolerance only; never use the old 88 x 58 locality search for POIs.
    const exact=query(point);
    if(exact.length)return exact[0];
    const radius=6;
    const nearby=query([[point.x-radius,point.y-radius],[point.x+radius,point.y+radius]]);
    // Multiple nearby labels are ambiguous. Do not guess which one was tapped.
    const unique=new Map(nearby.map(item=>[JSON.stringify([item.title,item.lng,item.lat]),item]));
    return unique.size===1?[...unique.values()][0]:null;
  } catch {
    // Style reload, missing tiles or raster fallback: normal pin behavior.
    return null;
  }
}


export function foldPoiName(value){
 return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
}
// Do not use viewport symbols to answer proximity queries or filtered
// results. They have neither completeness nor verified hours/category.
export function isBasemapTextQuery(query){
 const folded=foldPoiName(query);
 return folded.length>=2&&folded.length<=120&&!/\b(gan|quanh|cach|ban kinh|near|phong tro|nha tro|cho thue|bat dong san)\b/.test(folded);
}
function oneEdit(a,b){
 if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 if(a===b)return true;
 if(a.length===b.length){
  const diff=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff.push(i);
  return diff.length===1||diff.length===2&&diff[1]===diff[0]+1&&a[diff[0]]===b[diff[1]]&&a[diff[1]]===b[diff[0]];
 }
 if(a.length>b.length)[a,b]=[b,a];
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;}else{if(++edits>1)return false;j++;}}
 return true;
}
function nameRank(name,query){
 if(name===query)return 100;
 if(name.startsWith(query+' '))return 90;
 if((' '+name+' ').includes(' '+query+' '))return 80;
 const words=name.split(' '),tokens=query.split(' ');
 if(tokens.every(token=>words.some(word=>word===token||token.length>=3&&word.startsWith(token))))return 65;
 if(tokens.every(token=>words.some(word=>word===token||oneEdit(token,word))))return 40;
 return 0;
}
function meters(a,b){
 const coords=[a.lat,a.lng,b.lat,b.lng];
 if(coords.some(v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))))return Infinity;
 const [lat,lng,otherLat,otherLng]=coords.map(Number),rad=Math.PI/180;
 const v=Math.sin((otherLat-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(otherLat*rad)*Math.sin((otherLng-lng)*rad/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,v)));
}
function sameNearbyName(a,b){
 return foldPoiName(a.title||a.name)===foldPoiName(b.title||b.name)&&meters(a,b)<=100;
}
// In-memory viewport only; never index, upload or present these source
// symbols as published HOLA records. Identical names in distant locations
// remain separate.
export function rankVisibleBasemapPois(features,query,holaItems=[]){
 if(!isBasemapTextQuery(query)||!Array.isArray(features))return [];
 const needle=foldPoiName(query),out=[];
 for(const feature of features.slice(0,2000)){
  const poi=describeBasemapPoi(feature);
  if(!poi||!isInsideServiceCoverage(poi.lng,poi.lat))continue;
  const rank=nameRank(foldPoiName(poi.title),needle);
  if(!rank||holaItems.some(item=>sameNearbyName(poi,item))||out.some(item=>sameNearbyName(poi,item)))continue;
  out.push({...poi,name:poi.title,rank,id:'basemap:'+JSON.stringify([poi.title,poi.lng,poi.lat]),resultType:'basemap-poi'});
 }
 return out.sort((a,b)=>b.rank-a.rank||a.name.localeCompare(b.name,'vi')||a.lng-b.lng||a.lat-b.lat).slice(0,5);
}
export function searchVisibleBasemapPois(map,query,holaItems=[]){
 if(!isBasemapTextQuery(query))return [];
 try{
  if(!map?.getContainer()?.isConnected)return [];
  const layers=(map.getStyle()?.layers||[]).filter(layer=>
   layer.source==='protomaps'&&layer['source-layer']==='pois'&&layer.type==='symbol'&&layer.layout?.visibility!=='none').map(layer=>layer.id);
  const canvas=map.getCanvas();
  if(!layers.length||!canvas?.clientWidth||!canvas?.clientHeight)return [];
  return rankVisibleBasemapPois(map.queryRenderedFeatures([[0,0],[canvas.clientWidth,canvas.clientHeight]],{layers}),query,holaItems);
 }catch{return [];}
}
