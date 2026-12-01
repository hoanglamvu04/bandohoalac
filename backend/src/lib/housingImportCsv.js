import { AppError } from '../utils/AppError.js';

export const MAX_IMPORT_BYTES=256*1024;
export const MAX_IMPORT_ROWS=50;
export const IMPORT_HEADERS=Object.freeze({
  LISTINGS:['name','address','lat','lng','transaction_type','property_type','area_m2','price_vnd','contact_name','phone','advertiser_role','description'],
  CONTACTS:['name','role','phone','place_id'],
  ROOMS:['place_id','label','area_m2','monthly_rent_vnd','deposit_vnd','total_rooms','available_rooms']
});
const invalid=()=>new AppError('CSV không hợp lệ. Hãy dùng mẫu, dấu phẩy và UTF-8.',400);

// RFC4180-style records: quoted fields, escaped quotes, CRLF and BOM. No
// formulas are evaluated; no file is written or unpacked on the server.
export function readHousingCsv(mode,raw){
  if(!Object.hasOwn(IMPORT_HEADERS,mode)||typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>MAX_IMPORT_BYTES||raw.includes('\0')||raw.includes('\uFFFD'))
    throw new AppError('File không đúng định dạng UTF-8 hoặc vượt 256 KB.',400);
  const s=raw.replace(/^\uFEFF/,'');
  const records=[];let row=[],field='',quoted=false,closed=false,started=false;
  function pushField(){row.push(field);field='';closed=false;started=false;if(row.length>20)throw invalid();}
  function pushRecord(){
    pushField();if(row.some(x=>x.trim()!==''))records.push(row);
    row=[];if(records.length>MAX_IMPORT_ROWS+1)throw new AppError('Mỗi lần nhập tối đa 50 dòng dữ liệu.',400);
  }
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quoted){
      if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}
      else field+=c;
    }else if(c===','||c==='\n'||c==='\r'){
      if(c===',')pushField();
      else{if(c==='\r'&&s[i+1]==='\n')i++;pushRecord();}
    }else{
      if(closed)throw invalid();
      if(c==='"'){if(started)throw invalid();quoted=true;started=true;}
      else{started=true;field+=c;}
    }
    if(field.length>4000)throw new AppError('Một ô CSV vượt 4.000 ký tự.',400);
  }
  if(quoted)throw invalid();
  if(row.length||started||closed||field)pushRecord();
  const header=(records.shift()||[]).map(x=>x.trim().toLowerCase());
  const expected=IMPORT_HEADERS[mode];
  if(header.length!==expected.length||new Set(header).size!==header.length||expected.some(k=>!header.includes(k)))
    throw new AppError('Tên cột CSV không khớp mẫu của loại dữ liệu.',400,{expected});
  if(!records.length)throw new AppError('File chưa có dòng dữ liệu.',400);
  return records.map((cells,i)=>{
    if(cells.length!==header.length)throw new AppError('Dòng dữ liệu '+(i+2)+' sai số lượng cột.',400);
    return {row:i+2,values:Object.fromEntries(header.map((h,j)=>[h,cells[j].trim()]))};
  });
}

export function csvNumber(value,{integer=false,optional=false}={}){
  if(value===''&&optional)return undefined;
  if(typeof value!=='string'||!(/^-?\d+(?:\.\d+)?$/.test(value)))throw new AppError('Ô số phải là số thuần, dùng dấu chấm thập phân.',400);
  const n=Number(value);
  if(!Number.isFinite(n)||(integer&&!Number.isSafeInteger(n)))throw new AppError('Ô số không hợp lệ.',400);
  return n;
}
