import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {readHousingCsv,IMPORT_HEADERS,csvNumber} from '../src/lib/housingImportCsv.js';
import {previewHousingImport,commitHousingImport} from '../src/services/adminHousingImport.service.js';

const actor={id:'7',role:'ADMIN'};
const header=mode=>IMPORT_HEADERS[mode].join(',');
const contacts=header('CONTACTS')+'\n"QA, contact",LANDLORD,0900000000,\n';
test('CSV BOM, CRLF, quoting, Unicode, bounds and numeric format',()=>{
 const rows=readHousingCsv('CONTACTS','\uFEFF'+header('CONTACTS')+'\r\n"Chủ ""A"", QA",OWNER,0900000000,\r\n');
 assert.equal(rows[0].values.name,'Chủ "A", QA');
 assert.equal(rows[0].values.phone,'0900000000');
 assert.throws(()=>readHousingCsv('CONTACTS','bad\nx'),e=>e.statusCode===400);
 assert.throws(()=>readHousingCsv('CONTACTS',header('CONTACTS')+'\n"unclosed'),e=>e.statusCode===400);
 assert.throws(()=>readHousingCsv('CONTACTS',header('CONTACTS')+'\n'+Array(51).fill('QA,OWNER,,').join('\n')),e=>e.statusCode===400);
 assert.throws(()=>csvNumber('1e9'));assert.throws(()=>csvNumber(''));assert.equal(csvNumber('0'),0);
});
test('Preview is read-only and masks phone, blocks duplicates and non-admin',async()=>{
 let queries=0;
 const db={query:async(sql,args)=>{queries++;assert.match(sql,/^SELECT/);assert.equal(args[2],'0900000000');return {rows:[]};}};
 await assert.rejects(previewHousingImport({id:2,role:'MEMBER'},{mode:'CONTACTS',csv:contacts},db),e=>e.statusCode===403);
 assert.equal(queries,0);
 const x=await previewHousingImport(actor,{mode:'CONTACTS',csv:contacts},db);
 assert.equal(x.summary.valid,1);assert.ok(x.ticket);assert.ok(!JSON.stringify(x).includes('0900000000'));
 const invalid=await previewHousingImport(actor,{mode:'CONTACTS',csv:contacts+'QA2,LANDLORD,0900000000,\n'},db);
 assert.equal(invalid.summary.errors,1);assert.equal(invalid.ticket,null);
 const existing=await previewHousingImport(actor,{mode:'CONTACTS',csv:contacts},{query:async()=>({rows:[{id:'3'}]})});
 assert.equal(existing.summary.errors,1);
});
test('Commit denies unconfirmed or modified preview tickets without inserts',async()=>{
 const db={query:async(sql)=>{assert.ok(!/INSERT|UPDATE|DELETE/.test(sql));return {rows:[]};}};
 const p=await previewHousingImport(actor,{mode:'CONTACTS',csv:contacts},db);
 const tx=fn=>fn(db);
 await assert.rejects(commitHousingImport(actor,{mode:'CONTACTS',csv:contacts,ticket:p.ticket,confirmed:false},tx),e=>e.statusCode===400);
 await assert.rejects(commitHousingImport(actor,{mode:'CONTACTS',csv:contacts.replace('QA, contact','New contact'),ticket:p.ticket,confirmed:true},tx),e=>e.statusCode===409);
});
test('PG CSV import is transactional, repeat-safe and listing remains pending',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL){t.skip('requires isolated migrated test database');return;}
 const url=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','postgres'].includes(url.hostname)){t.skip('requires local test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const tag=randomUUID(),tx=fn=>fn(db);
  const {rows:[u]}=await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('Import QA',$1,'test-only','ADMIN') RETURNING id",[tag+'@example.invalid']);
  const a={id:String(u.id),role:'ADMIN'};
  const csv=header('CONTACTS')+'\n'+tag+',LANDLORD,,';
  const before=await previewHousingImport(a,{mode:'CONTACTS',csv},db);
  assert.equal(before.summary.errors,0);
  const body={mode:'CONTACTS',csv,ticket:before.ticket,confirmed:true};
  const first=await commitHousingImport(a,body,tx);assert.equal(first.operations,1);
  assert.equal((await commitHousingImport(a,body,tx)).replayed,true);
  const {rows:[count]}=await db.query('SELECT COUNT(*)::int AS n FROM housing_admin_contacts WHERE display_name=$1',[tag]);assert.equal(count.n,1);
  assert.equal((await previewHousingImport(a,{mode:'CONTACTS',csv},db)).ticket,null);
  const listing=header('LISTINGS')+'\n'+tag+',QA,21.01354,105.52522,RENT,HOUSE,30,2000000,QA contact,0900000000,OWNER,QA';
  const p=await previewHousingImport(a,{mode:'LISTINGS',csv:listing},db);
  assert.equal(p.summary.errors,0);
  const result=await commitHousingImport(a,{mode:'LISTINGS',csv:listing,ticket:p.ticket,confirmed:true},tx);
  const {rows:[row]}=await db.query('SELECT status,place_id,payload FROM contributions WHERE id=$1',[result.ids[0]]);
  assert.equal(row.status,'PENDING');assert.equal(row.place_id,null);assert.equal(row.payload.place.realEstate.monthlyRentVnd,2000000);
 }finally{await db.query('ROLLBACK');db.release();}
});
