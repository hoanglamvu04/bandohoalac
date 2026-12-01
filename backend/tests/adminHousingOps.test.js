import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {contactCreateSchema,contactUpdateSchema,assetSearchSchema,contactLinkSchema,adminRoomUpdateSchema} from '../src/validators/adminHousingOps.validators.js';
import {searchHousingContacts,getHousingContact,createHousingContact,updateHousingContact,searchHousingAssets,getHousingAsset,linkHousingContact,updateAdminRoomInventory} from '../src/services/adminHousingOps.service.js';
import {publicRooms} from '../src/services/communityTools.service.js';

const actor={id:'7',role:'ADMIN'};
const contact={name:'Nhân viên QA',role:'LANDLORD',phone:'0900 000 000',permissionConfirmed:true};
const type=(label,rent,available=1)=>({label,monthlyRentVnd:rent,areaM2:20,depositVnd:null,totalRooms:3,availableRooms:available});
const update={baseVersion:0,expectedVersion:'1|2',checkedInventory:true,types:[type('A',2000000)]};
test('Internal contacts, manual linking and inventory edits reject role, verification and overbooking bypass',()=>{
 assert.equal(contactCreateSchema.safeParse(contact).success,true);
 assert.equal(contactCreateSchema.parse(contact).phone,'0900000000');
 assert.equal(contactCreateSchema.safeParse({...contact,permissionConfirmed:false}).success,false);
 assert.equal(contactCreateSchema.safeParse({...contact,ownerId:'1'}).success,false);
 assert.equal(contactCreateSchema.safeParse({...contact,phone:'hello'}).success,false);
 assert.equal(contactUpdateSchema.safeParse({...contact,status:'ARCHIVED',expectedVersion:0}).success,false);
 assert.equal(contactUpdateSchema.safeParse({...contact,phone:null,status:'ARCHIVED',expectedVersion:0}).success,true);
 assert.equal(contactLinkSchema.safeParse({contactId:'1',action:'LINK',confirmed:false}).success,false);
 assert.equal(assetSearchSchema.safeParse({kind:'ALL',availability:'VACANT'}).success,false);
 assert.equal(adminRoomUpdateSchema.safeParse({...update,types:[type('Room A',2000000,4)]}).success,false);
 assert.equal(adminRoomUpdateSchema.safeParse({...update,types:[type('Room A',2000000)],checkedInventory:false}).success,false);
 assert.equal(adminRoomUpdateSchema.safeParse({...update,types:[type('Room A',2000000)],status:'PUBLISHED'}).success,false);
});
test('Operations enforce ADMIN at service boundary; private phone omitted in search results; values bound',async()=>{
 const other={id:8,role:'MODERATOR'};
 const noQuery={query:()=>assert.fail('must not query')};
 await assert.rejects(searchHousingContacts(other,{},noQuery),e=>e.statusCode===403);
 await assert.rejects(searchHousingAssets(other,{},noQuery),e=>e.statusCode===403);
 await assert.rejects(getHousingContact(other,'1',noQuery),e=>e.statusCode===403);
 await assert.rejects(linkHousingContact(other,'1',{contactId:'1',action:'LINK',confirmed:true},()=>assert.fail('must not write')),e=>e.statusCode===403);
 await assert.rejects(updateAdminRoomInventory(other,'1',update,()=>assert.fail('must not write')),e=>e.statusCode===403);
 const list=await searchHousingContacts(actor,{q:"x' OR 1=1",limit:1},{query:async(sql,args)=>{
   assert.ok(!sql.includes("x' OR 1=1"));assert.deepEqual(args,["x' OR 1=1",2,0]);
   return {rows:[{id:'1',display_name:'QA',contact_role:'LANDLORD',status:'ACTIVE',version:0,phone:'private',has_phone:true},{id:'2'}]};
 }});
 assert.equal(list.hasMore,true);assert.equal('phone' in list.items[0],false);
 await searchHousingAssets(actor,{contactId:'2',availability:'VACANT'},{query:async(sql,args)=>{
   assert.match(sql,/h.listing_type='RENT'/);assert.match(sql,/l.contact_id=\$1/);assert.deepEqual(args,['2','VACANT',26,0]);return {rows:[]};
 }});
});
test('Admin inventory rejects expired or non-rental asset, stale version and pending owner proposal',async()=>{
 const input={...update,types:[type('Room A',2000000)]};
 const row={id:'1',can_edit_rooms:true,room_catalog_version:0,version:'1|2'};
 for(const change of [{can_edit_rooms:false},{version:'1|3'},{room_catalog_version:1}]){
   await assert.rejects(updateAdminRoomInventory(actor,'1',input,fn=>fn({query:async()=>({rows:[{...row,...change}]})})),e=>e.statusCode===409);
 }
 let n=0;
 await assert.rejects(updateAdminRoomInventory(actor,'1',input,fn=>fn({query:async()=>({rows:[n++===0?row:{id:'5'}]})})),e=>e.statusCode===409);
});
test('PG internal link is explicit and inventory projects to existing housing row atomically',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL){t.skip('requires isolated migrated test database');return;}
 const dbUrl=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','postgres'].includes(dbUrl.hostname)){t.skip('requires local isolated test database');return;}
 const db=await pool.connect();
 try{
   await db.query('BEGIN');
   const tag=randomUUID(),tx=fn=>fn(db);
   const {rows:[u]}=await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('Ops QA',$1,'test-only','ADMIN') RETURNING id",[tag+'@example.invalid']);
   const admin={id:String(u.id),role:'ADMIN'};
   const {rows:[p]}=await db.query("INSERT INTO places(name,slug,category_id,location,status,source,created_by,address) VALUES($1,$2,(SELECT id FROM categories WHERE slug='bat-dong-san'),ST_SetSRID(ST_MakePoint(105.52522,21.01354),4326),'PUBLISHED','ADMIN',$3,'QA') RETURNING id",['Operations '+tag,tag,u.id]);
   const key=String(p.id);
   await db.query("INSERT INTO housing_listings(place_id,listing_type,property_type,monthly_rent,area_m2,listing_status,expires_at) VALUES($1,'RENT','HOUSE',1500000,20,'ACTIVE',NOW()+INTERVAL '30 days')",[key]);
   const c=await createHousingContact(admin,{...contact,name:'QA '+tag},tx);
   const before=await getHousingAsset(admin,key,db);
   assert.equal(before.contacts.length,0);assert.equal(before.inventoryStatus,'UNKNOWN');
   assert.equal((await linkHousingContact(admin,key,{contactId:c.id,action:'LINK',confirmed:true},tx)).changed,true);
   assert.equal((await linkHousingContact(admin,key,{contactId:c.id,action:'LINK',confirmed:true},tx)).changed,false);
   const linked=await getHousingAsset(admin,key,db);
   assert.equal(linked.contacts.length,1);assert.equal(linked.contacts[0].id,c.id);assert.equal('phone' in linked.contacts[0],false);
   const assets=await searchHousingAssets(admin,{kind:'ALL',contactId:c.id},db);assert.equal(assets.items[0].id,key);
   const types=[type('Room A',1000000,0),type('Room B',2000000,2)];
   const result=await updateAdminRoomInventory(admin,key,{baseVersion:linked.roomVersion,expectedVersion:linked.version,checkedInventory:true,types},tx);
   assert.equal(result.totalRooms,6);assert.equal(result.availableRooms,2);
   const after=await getHousingAsset(admin,key,db);
   assert.equal(after.priceVnd,2000000);assert.equal(after.availableRooms,2);assert.equal(after.inventoryStatus,'VACANT');assert.equal(after.roomVersion,1);
   assert.deepEqual((await publicRooms(key,db)).types,types);
   await assert.rejects(updateAdminRoomInventory(admin,key,{baseVersion:0,expectedVersion:linked.version,checkedInventory:true,types},tx),e=>e.statusCode===409);
   const archived=await updateHousingContact(admin,c.id,{name:c.name,role:c.role,phone:null,permissionConfirmed:true,status:'ARCHIVED',expectedVersion:0},tx);
   assert.equal(archived.phone,null);assert.equal(archived.version,1);
   await assert.rejects(updateHousingContact(admin,c.id,{name:c.name,role:c.role,phone:null,permissionConfirmed:true,status:'ARCHIVED',expectedVersion:0},tx),e=>e.statusCode===409);
   assert.equal((await linkHousingContact(admin,key,{contactId:c.id,action:'UNLINK',confirmed:true},tx)).changed,true);
   assert.equal((await getHousingAsset(admin,key,db)).contacts.length,0);
   const {rows:audits}=await db.query("SELECT metadata FROM audit_logs WHERE action LIKE 'ADMIN_HOUSING_%' AND (entity_id=$1 OR entity_id=$2)",[key,c.id]);
   assert.ok(audits.length>=5);assert.ok(audits.every(x=>!JSON.stringify(x.metadata).includes('0900000000')));
 }finally{await db.query('ROLLBACK');db.release();}
});
