import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../src/database/pool.js';
import {localProfileOptions,validateLocalProfile,getLocalPlaceProfile,saveLocalProfileInTransaction} from '../src/services/localPlaceProfile.service.js';
const observedOn='2026-01-01';
const base={subtype:'rice',priceFromVnd:25000,priceToVnd:45000,attributes:{delivery:true,wifi:null},menu:[{name:'Cơm gà',group:'Món chính',priceVnd:35000},{name:'Món theo ngày',group:'',priceVnd:null}],source:'FIELD_SURVEY',observedOn};
test('typed local profiles preserve null and distinguish category, price, date and bounded menus',()=>{
 assert.equal(localProfileOptions('bat-dong-san'),null);
 assert.ok(localProfileOptions('an-uong').subtypes.some(x=>x.value==='rice'));
 assert.ok(localProfileOptions('the-thao').subtypes.some(x=>x.value==='pickleball'));
 assert.equal(validateLocalProfile('an-uong',base).menu[1].priceVnd,null);
 for(const input of [{...base,subtype:'pharmacy'},{...base,priceFromVnd:50000},{...base,observedOn:'2026-02-30'},{...base,observedOn:'2999-01-01'},{...base,phone:'test'},{...base,menu:Array.from({length:41},()=>base.menu[0])},{...base,attributes:{delivery:'yes'}},{...base,priceFromVnd:1.5}])assert.throws(()=>validateLocalProfile('an-uong',input));
 assert.throws(()=>validateLocalProfile('y-te',{...base,subtype:'pharmacy'}));
});
test('PG local profile is a separate record; no public leak for pending/changed category or unapproved housing',async t=>{
 if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL||!['localhost','127.0.0.1','postgres'].includes(new URL(process.env.DATABASE_URL).hostname)){t.skip('requires isolated migrated test database');return;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const name='QA '+randomUUID();
  const {rows:[p]}=await db.query("INSERT INTO places(name,slug,category_id,location,status,source) SELECT $1,$2,id,ST_SetSRID(ST_MakePoint(105.515,21.015),4326),'PENDING','ADMIN' FROM categories WHERE slug='an-uong' RETURNING id",[name,name.toLowerCase().replace(' ','-')]);
  assert.equal((await getLocalPlaceProfile(p.id,{admin:true,client:db})).profile,null);
  const saved=await saveLocalProfileInTransaction(p.id,null,base,db);
  assert.equal(saved.profile.menu[0].priceVnd,35000);
  await assert.rejects(getLocalPlaceProfile(p.id,{client:db}),e=>e.statusCode===404||e.status===404||/Không tìm thấy/.test(e.message));
  await db.query("UPDATE places SET status='PUBLISHED' WHERE id=$1",[p.id]);
  const shown=await getLocalPlaceProfile(p.id,{client:db});
  assert.equal(shown.profile.subtypeLabel,'Cơm');
  assert.equal(shown.profile.attributes.wifi,null);
  await db.query("UPDATE places SET category_id=(SELECT id FROM categories WHERE slug='y-te') WHERE id=$1",[p.id]);
  assert.equal((await getLocalPlaceProfile(p.id,{client:db})).profile,null);
  await db.query("UPDATE places SET status='ARCHIVED' WHERE id=$1",[p.id]);
  await assert.rejects(getLocalPlaceProfile(p.id,{client:db}));
 }finally{await db.query('ROLLBACK');db.release();}
});
test.after(async()=>pool.end());
