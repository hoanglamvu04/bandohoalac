import { readFile } from 'node:fs/promises';

// The production frontend is built next to the backend in the same checkout.
// Read the actual Vite output on each request, not a hardcoded hash or a
// user-supplied path. No build -> retain the complete crawlable SEO document.
const INDEX = new URL('../../../frontend/dist/index.html', import.meta.url);
const ASSET = /^\/assets\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(js|css)$/;
function attr(tag,name){
  const match=tag.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','i'));
  return match?.[1]??match?.[2]??'';
}
export function isBuiltAppAsset(value,extension){
  return typeof value==='string'&&ASSET.test(value)&&value.endsWith('.'+extension);
}
export function parseBuiltPlaceAppEntry(html){
  if(typeof html!=='string'||html.length>256*1024)return null;
  const entries=(html.match(/<script\b[^>]*>/gi)||[])
    .filter(tag=>attr(tag,'type')==='module')
    .map(tag=>attr(tag,'src')).filter(src=>isBuiltAppAsset(src,'js'));
  const styles=[...new Set((html.match(/<link\b[^>]*>/gi)||[])
    .filter(tag=>attr(tag,'rel')==='stylesheet').map(tag=>attr(tag,'href'))
    .filter(href=>isBuiltAppAsset(href,'css')))];
  if(entries.length!==1||styles.length===0||styles.length>20)return null;
  return {script:entries[0],styles};
}
export async function loadBuiltPlaceAppEntry(){
  try{return parseBuiltPlaceAppEntry(await readFile(INDEX,'utf8'));}
  catch{return null;}
}
