function foldAddress(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
}

export function homeCover(place, failed = new Set()) {
  return [...(Array.isArray(place.cardImages)?place.cardImages:[]),...(Array.isArray(place.thumbnails)?place.thumbnails:[]),
    ...(Array.isArray(place.images)?place.images:[]),place.image].find(url=>typeof url==='string'&&url.trim()&&!failed.has(url))||null;
}

function homeTime(value) {
  const stamp=Date.parse(value||'');
  return Number.isFinite(stamp)?stamp:0;
}

function homeRating(place) {
  const count=Math.max(0,Number(place.reviews ?? place.ratingCount)||0);
  const rating=Math.max(0,Math.min(5,Number(place.rating)||0));
  return count>0?(rating*count+3.5*5)/(count+5):0;
}

function homeTie(id, seed) {
  let hash=seed>>>0;
  for(const char of String(id))hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
  return hash/4294967296;
}

function homeQuality(place, failed, now) {
  const address=foldAddress(place.address);
  const complete=address.length>=8&&!['unnamed','chua cap nhat','unknown'].includes(address);
  const updated=homeTime(place.updatedAt);
  return (homeCover(place,failed)?100:0)+(homeTime(place.lastVerifiedAt)>0?25:0)+(complete?8:0)+
    (String(place.description||'').trim().length>=35?4:0)+homeRating(place)*3+
    Math.min(8,Math.log1p(Math.max(0,Number(place.favoriteCount)||0))*2)+
    (updated>0&&updated<=now&&now-updated<=30*86400000?3:0);
}

export function homeDistance(place,origin){
  if(!origin||place.lat===null||place.lat===undefined||place.lat===''||place.lng===null||place.lng===undefined||place.lng==='')return Infinity;
  const lat=Number(place.lat),lng=Number(place.lng);
  if(![lat,lng,origin.lat,origin.lng].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lng)>180||Math.abs(origin.lat)>90||Math.abs(origin.lng)>180)return Infinity;
  const rad=Math.PI/180;
  const a=Math.sin((lat-origin.lat)*rad/2)**2+Math.cos(origin.lat*rad)*Math.cos(lat*rad)*Math.sin((lng-origin.lng)*rad/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
}

export function selectHomeSections(sections,{area='',sort='recommended',mode='all',favorites=new Set(),failed=new Set(),seed=0,now=Date.now(),origin=null}={}) {
  const needle=foldAddress(area);
  const match=place=>{
    if(needle&&!(' '+foldAddress(place.address)+' ').includes(' '+needle+' '))return false;
    if(mode==='photos'&&!homeCover(place,failed))return false;
    if(mode==='favorites'&&!favorites.has(String(place.id)))return false;
    if(mode==='verified'&&!homeTime(place.lastVerifiedAt))return false;
    return true;
  };
  function score(place){
    if(sort==='near'&&origin)return -homeDistance(place,origin);
    if(sort==='rating')return homeRating(place);
    if(sort==='recent')return homeTime(place.updatedAt)||homeTime(place.createdAt);
    if(sort==='popular')return Math.max(0,Number(place.favoriteCount)||0);
    return homeQuality(place,failed,now);
  }
  return sections.map(section=>({...section,items:(Array.isArray(section.items)?section.items:[]).filter(match).sort((a,b)=>
    score(b)-score(a)||homeQuality(b,failed,now)-homeQuality(a,failed,now)||homeTie(b.id,seed)-homeTie(a.id,seed)||String(a.id).localeCompare(String(b.id))
  )})).filter(section=>section.items.length>0);
}
