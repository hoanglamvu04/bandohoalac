import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pool } from '../src/database/pool.js';
import { adminHousingListSchema, adminHousingIdSchema, adminHousingUpdateSchema } from '../src/validators/adminHousing.validators.js';
import { listAdminHousing, updateAdminHousing } from '../src/services/adminHousing.service.js';
import { listContributions } from '../src/services/contribution.service.js';

const actor={id:'7',role:'ADMIN'};
const input={expectedVersion:'1.000000|2.000000',confirmed:true,priceVnd:3000000};
test('Admin housing rejects unknown filters, arbitrary publication/owner/contact changes, unsafe identifiers and unconfirmed edits',()=>{
  assert.equal(adminHousingListSchema.safeParse({limit:'51'}).success,false);
  assert.equal(adminHousingListSchema.safeParse({offset:'10001'}).success,false);
  assert.equal(adminHousingListSchema.safeParse({limit:['1','2']}).success,false);
  assert.equal(adminHousingIdSchema.safeParse('9223372036854775808').success,false);
  assert.equal(adminHousingIdSchema.safeParse('x').success,false);
  assert.equal(adminHousingUpdateSchema.safeParse(input).success,true);
  for(const bad of [{...input,confirmed:false},{...input,phone:'test'},{...input,status:'PUBLISHED'},{...input,ownerId:'8'},{...input,priceVnd:-1},{...input,areaM2:1.234}])
    assert.equal(adminHousingUpdateSchema.safeParse(bad).success,false);
});
test('Catalog is admin-only, bounded and parameterized; response excludes private phone fields',async()=>{
  await assert.rejects(listAdminHousing({id:1,role:'CTV'},{},{query:()=>assert.fail('must not query')}),e=>e.statusCode===403);
  await assert.rejects(updateAdminHousing({id:1,role:'MODERATOR'},'1',input,()=>assert.fail('must not write')),e=>e.statusCode===403);
  const result=await listAdminHousing(actor,{q:"x' OR 1=1",limit:'1',offset:'0',status:'ACTIVE'},{
    query:async(sql,params)=>{
      assert.match(sql,/c.slug='bat-dong-san'/);
      assert.ok(!sql.includes("x' OR 1=1"));
      assert.deepEqual(params,["x' OR 1=1",'ACTIVE',2,0]);
      return {rows:[{id:'10',name:'QA',listing_type:'RENT',monthly_rent:2000000,has_contact:true,phone:'private'},{id:'11'}]};
    }
  });
  assert.equal(result.hasMore,true);assert.equal(result.items.length,1);
  assert.equal(result.items[0].priceVnd,2000000);
  assert.equal('phone' in result.items[0],false);
});
test('Housing moderation filter is applied before database pagination',async()=>{
  const items=await listContributions({status:'PENDING',propertyOnly:true,limit:50,offset:100},{query:async(sql,args)=>{
    assert.match(sql,/WHERE ct.status = \$1 AND \(pc.slug='bat-dong-san'/);
    assert.match(sql,/ORDER BY ct.risk_score DESC, ct.created_at ASC, ct.id ASC LIMIT \$2 OFFSET \$3/);
    assert.deepEqual(args,['PENDING',50,100]);return {rows:[]};
  }});
  assert.deepEqual(items,[]);
});
test('Active status, expiry, version and multi-room catalog prevent unsafe edits',async()=>{
  const row={id:'1',name:'QA',address:'QA',description:'',phone:null,listing_type:'RENT',property_type:'HOUSE',
    listing_status:'ACTIVE',place_status:'PUBLISHED',not_expired:true,room_type_count:0,version:input.expectedVersion,monthly_rent:2000000,area_m2:30};
  for(const change of [{version:'2|2'},{listing_status:'PAUSED'},{not_expired:false},{room_type_count:2},{property_type:null}]){
    const transact=fn=>fn({query:async(sql)=>{assert.match(sql,/FOR UPDATE OF p,hl/);return {rows:[{...row,...change}]};}});
    await assert.rejects(updateAdminHousing(actor,'1',input,transact),e=>e.statusCode===409);
  }
  await assert.rejects(updateAdminHousing(actor,'1',{...input,priceVnd:100000001},fn=>fn({query:async()=>({rows:[row]})})),e=>e.statusCode===400);
});
test('PG catalog edit updates structured price and display price atomically and writes safe audit',async t=>{
  if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL){t.skip('requires isolated migrated test database');return;}
  const dbUrl=new URL(process.env.DATABASE_URL);
  if(!['localhost','127.0.0.1','postgres'].includes(dbUrl.hostname)){t.skip('requires local isolated test database');return;}
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    const tag=randomUUID();
    const {rows:[u]}=await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('Admin QA',$1,'test-only','ADMIN') RETURNING id",[tag+'@example.invalid']);
    const {rows:[p]}=await db.query("INSERT INTO places(name,slug,category_id,location,status,source,created_by,phone,address) VALUES($1,$2,(SELECT id FROM categories WHERE slug='bat-dong-san'),ST_SetSRID(ST_MakePoint(105.52522,21.01354),4326),'PUBLISHED','ADMIN',$3,'0900000000','QA') RETURNING id",['Admin Housing QA '+tag,tag,u.id]);
    await db.query("INSERT INTO housing_listings(place_id,listing_type,property_type,monthly_rent,area_m2,listing_status,expires_at) VALUES($1,'RENT','HOUSE',2000000,30,'ACTIVE',NOW()+INTERVAL '30 days')",[p.id]);
    const admin={id:u.id,role:'ADMIN'};
    const {items}=await listAdminHousing(admin,{q:tag},db);
    assert.equal(items.length,1);
    const result=await updateAdminHousing(admin,String(p.id),{expectedVersion:items[0].version,confirmed:true,priceVnd:3000000,areaM2:32},fn=>fn(db));
    assert.deepEqual(result.changedFields,['priceVnd','areaM2']);
    const {rows:[after]}=await db.query('SELECT p.price_level,h.monthly_rent,h.area_m2 FROM places p JOIN housing_listings h ON h.place_id=p.id WHERE p.id=$1',[p.id]);
    assert.equal(after.monthly_rent,3000000);assert.equal(Number(after.area_m2),32);assert.match(after.price_level,/3[.,]000[.,]000/);
    const {rows:[audit]}=await db.query("SELECT metadata FROM audit_logs WHERE action='ADMIN_HOUSING_UPDATED' AND entity_id=$1",[String(p.id)]);
    assert.deepEqual(audit.metadata,{changedFields:['priceVnd','areaM2']});
    // Same phone/title/coordinates and target price/area: reject before update.
    const {rows:[duplicate]}=await db.query("INSERT INTO places(name,slug,category_id,location,status,source,created_by,phone,address) VALUES($1,$2,(SELECT id FROM categories WHERE slug='bat-dong-san'),ST_SetSRID(ST_MakePoint(105.52522,21.01354),4326),'PUBLISHED','ADMIN',$3,'0900000000','QA') RETURNING id",['Admin Housing QA '+tag,tag+'-dup',u.id]);
    await db.query("INSERT INTO housing_listings(place_id,listing_type,property_type,monthly_rent,area_m2,listing_status,expires_at) VALUES($1,'RENT','HOUSE',4000000,40,'ACTIVE',NOW()+INTERVAL '30 days')",[duplicate.id]);
    await assert.rejects(updateAdminHousing(admin,String(p.id),{expectedVersion:items[0].version,confirmed:true,priceVnd:4000000,areaM2:40},fn=>fn(db)),e=>e.statusCode===409&&e.message.includes('trùng tin'));
    const {rows:[unchanged]}=await db.query('SELECT monthly_rent,area_m2 FROM housing_listings WHERE place_id=$1',[p.id]);
    assert.equal(unchanged.monthly_rent,3000000);assert.equal(Number(unchanged.area_m2),32);
  }finally{await db.query('ROLLBACK');db.release();}
});


test('Admin room filter reuses allowlisted subtype and filters before pagination',async()=>{
 assert.equal(adminHousingListSchema.safeParse({propertyType:'ROOM'}).success,false);
 assert.equal(adminHousingListSchema.safeParse({subtype:'UNKNOWN'}).success,false);
 const result=await listAdminHousing(actor,{transactionType:'RENT',propertyType:'HOUSE',subtype:'ROOM'},{
  query:async(sql,args)=>{
   assert.match(sql,/hl\.listing_type=\$1/);
   assert.match(sql,/hl\.property_type=\$2/);
   assert.match(sql,/hl\.property_details->>'subtype'=\$3/);
   assert.deepEqual(args,['RENT','HOUSE','ROOM',26,0]);
   return {rows:[{id:'42',listing_type:'RENT',property_type:'HOUSE',property_subtype:'ROOM'}]};
  }
 });
 assert.equal(result.items[0].subtype,'ROOM');
});
