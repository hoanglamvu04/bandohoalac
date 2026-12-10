// Read only the named, rendered POI symbols from our local Protomaps
// archive. Do not treat roads, buildings, arbitrary labels or HOLA data
// as imported/verified places. No external request or database mutation.
const NAME_KEYS=['name:vi','name_vi','name','name:latin','name_en'];

export function isLocalBasemapPoi(feature) {
  const layer=feature?.layer||{};
  return (feature?.source||layer.source)==='protomaps' &&
    (feature?.sourceLayer||layer['source-layer'])==='pois' && layer.type==='symbol';
}
function describe(feature) {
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
    const query=geometry=>(map.queryRenderedFeatures(geometry,{layers})||[]).map(describe).filter(Boolean);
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
