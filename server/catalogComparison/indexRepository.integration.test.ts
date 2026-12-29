import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import pg from "pg";
import {buildModelIndex,persistModelIndex} from "./indexBuilder";
import {PgModelIndexRepository} from "./indexRepository";
import {buildPriceBatch,appendPriceBatch} from "../priceHistory/ledger";
import type {ModelOffer} from "./modelCards";
import {readVerifiedModelMemberships} from "../productIdentity/reader";
test("PostgreSQL 17 disposable model index: real aggregation, facet counts, history and replay",async()=>{
 const url=new URL(process.env.MODEL_INDEX_FIXTURE_URL??"");
 assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/uppulse_model_fixture");assert.equal(url.username,"postgres");
 const db=new pg.Pool({connectionString:url.href,max:3});
 const old="2026-12-16T12:00:00.000Z",now="2026-12-17T12:00:00.000Z";
 const base:ModelOffer={provider:"rakuten",merchantKey:"43984",merchant:"Netshoes",productKey:"n1",productId:"n1",offerId:"no1",variantKey:"v1",offerKey:"o1",name:"Tênis Nike Revolution 8 Feminino Preto",brand:"Nike",gender:"FEMININO",ageGroup:"ADULTO",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING","WALKING"],colors:["Preto"],colorFamilyIds:["preto"],sizes:["37"],size:37,color:"Preto",priceCents:24990,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true,sourceUpdatedAt:now};
 const dafiti:ModelOffer={...base,provider:"awin",merchantKey:"17697",merchant:"Dafiti",productKey:"d1",productId:"d1",offerId:"d1",variantKey:"dv1",offerKey:"do1",priceCents:29990,previousCents:59980,advertisedDiscount:50};
 const size38:ModelOffer={...base,productKey:"n2",productId:"n2",offerId:"no2",variantKey:"v2",offerKey:"o2",size:38,sizes:["38"],priceCents:19990};
 const other:ModelOffer={...dafiti,productKey:"d2",productId:"d2",offerId:"d2",variantKey:"dv2",offerKey:"do2",name:"Tênis Nike Revolution 7 Feminino",priceCents:15990,previousCents:null,advertisedDiscount:null};
 const observation=(o:ModelOffer,observedAt:string,priceCents=o.priceCents)=>({provider:o.provider,merchantKey:o.merchantKey,variantKey:o.variantKey,offerKey:o.offerKey,priceCents,previousCents:observedAt===old?null:o.previousCents,advertisedDiscount:observedAt===old?null:o.advertisedDiscount,currency:"BRL",available:true,observedAt,sourceUpdatedAt:observedAt,size:o.size,color:o.color});
 try{
  const info=(await db.query("SELECT current_database() db,current_setting('server_version_num')::int/10000 v")).rows[0];assert.deepEqual(info,{db:"uppulse_model_fixture",v:17});
  await db.query(readFileSync("scripts/sql/uppulse-price-history.sql","utf8"));
  await db.query(readFileSync("scripts/sql/uppulse-model-index.sql","utf8"));
  // Exercise actual least-privilege grants, not just postgres-superuser writes.
  await db.query("CREATE ROLE model_fixture_writer NOLOGIN NOSUPERUSER; CREATE ROLE model_fixture_reader NOLOGIN NOSUPERUSER; GRANT USAGE ON SCHEMA uppulse_price_history,uppulse_model_index TO model_fixture_writer,model_fixture_reader; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO model_fixture_writer; GRANT UPDATE ON uppulse_model_index.active TO model_fixture_writer; GRANT SELECT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO model_fixture_reader;");
  const client=await db.connect();let snap;
  try{
   await client.query("SET ROLE model_fixture_writer");
   await client.query("BEGIN");
   const prior=buildPriceBatch({manifestSha:"a".repeat(64),observedAt:old,rows:[observation(base,old,34990)]});
   const current=buildPriceBatch({manifestSha:"b".repeat(64),observedAt:now,rows:[base,dafiti,size38,other].map(o=>observation(o,now))});
   assert.deepEqual(await appendPriceBatch(client,prior),{inserted:1,replay:false});
   assert.deepEqual(await appendPriceBatch(client,current),{inserted:4,replay:false});
   assert.deepEqual(await appendPriceBatch(client,current),{inserted:0,replay:true});
   snap=await persistModelIndex(client,"c".repeat(40),now,buildModelIndex([base,dafiti,size38,other],new Map()));
   assert.equal(snap.models,2);assert.equal(snap.offers,4);
   await client.query("COMMIT");
   await assert.rejects(client.query("UPDATE uppulse_price_history.observations SET price_cents=1"),/permission denied/);
   await client.query("SET ROLE model_fixture_reader");
   assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers")).rows[0].n,4);
   await assert.rejects(client.query("DELETE FROM uppulse_model_index.active"),/permission denied/);
  }catch(e){await client.query("ROLLBACK");throw e}finally{await client.query("RESET ROLE");client.release()}
  // The bridge report reads the same immutable snapshot and proves both
  // unfiltered store minima and a shared size, not only similar titles.
  const multi=(await db.query(readFileSync("scripts/sql/uppulse-model-multistore.sql","utf8"),[snap.snapshotId,0,8])).rows[0];
  assert.equal(multi.total,1);
  assert.deepEqual(multi.rows,[{name:"Nike Revolution 8 Feminino",offers:3,stores:[["Netshoes",19990],["Dafiti",29990]],size:37,sizeStores:[["Netshoes",24990],["Dafiti",29990]]}]);
  const fallback={listProducts:async()=>[],countProducts:async()=>0,getFacets:async()=>({}),getProduct:async()=>[],getOffer:async()=>null};
  const repo=new PgModelIndexRepository(db,snap.snapshotId,fallback,false);
  const cards=await repo.listProducts({page:1,pageSize:21,sort:"discount-desc",genders:["FEMININO"],sizes:[37],search:"Nike Revolution"});
  assert.equal(cards.length,2);assert.equal(cards[0].product_name,"Nike Revolution 8 Feminino");
  assert.equal(cards[0].current_price,"249.90"); assert.equal(cards[0].model_promotion.current_price,"299.90");
  assert.equal(cards[0].model_stores.length,2);assert.equal(cards[0].model_offer_count,2);
  assert.equal(cards[0].model_stores[0].price_history.dropPercent,28.57);
  assert.equal(cards[0].model_stores[1].price_history,undefined);
  assert.equal(await repo.countProducts({genders:["FEMININO"],sizes:[37]}),2);
  const facets=await repo.getFacets({sizes:[37]});
  assert.equal(facets.sizes.find((r:any)=>r.value==="37").count,2);
  assert.equal(facets.sizes.find((r:any)=>r.value==="38").count,1);
  assert.ok(facets.activities.every((r:any)=>r.count<=2));
  const options=await repo.getModelOptions(cards[0].model_id,{},1,50);assert.equal(options.total,3);assert.equal(options.rows[0].current_price,"199.90");
  const sorted=await repo.listProducts({page:1,pageSize:1,sort:"price-asc"});assert.equal(sorted[0].current_price,"159.90");
  await assert.rejects(db.query("UPDATE uppulse_price_history.observations SET price_cents=1"),/PRICE_HISTORY_IMMUTABLE/);
  // Same exact model name in distinct Netshoes source products, without
  // confirmed size or color, is the screenshot regression. Verify the
  // real query and pagination from the materialized index, not a UI hack.
  const utility="Tênis Nike Revolution 8 Utility Masculino - Masculino";
  const variants=[47499,47499,45999].map((priceCents,i):ModelOffer=>({...base,name:utility,gender:"MASCULINO",ageGroup:null,color:null,colors:[],colorFamilyIds:[],size:null,sizes:[],gtin:null,sku:null,productKey:"u"+i,productId:"u"+i,offerId:"u"+i,offerKey:"u"+i,variantKey:"u"+i,priceCents,affiliateUrl:"https://example.com/u"+i}));
  const tx=await db.connect();
  try{
   await tx.query("BEGIN");
   const fixed=await persistModelIndex(tx,"d".repeat(40),now,buildModelIndex(variants,new Map()));
   assert.equal(fixed.models,1);assert.equal(fixed.offers,3);
   const fixedRepo=new PgModelIndexRepository(tx,fixed.snapshotId,fallback,false);
   const matching=await fixedRepo.listProducts({page:1,pageSize:21,sort:"price-asc",search:"Revolution 8 Utility"});
   assert.equal(matching.length,1);assert.equal(matching[0].model_offer_count,3);
   assert.equal(matching[0].model_stores.length,1);assert.equal(matching[0].current_price,"459.99");
   const all=await fixedRepo.getModelOptions(matching[0].model_id,{},1,50);
   assert.equal(all.total,3);assert.deepEqual(all.rows.map(r=>r.current_price),["459.99","474.99","474.99"]);
   // Before independent tracking validation, Netshoes links remain gated.
   assert.ok(all.rows.every(r=>r.affiliate_url===null));
   const stored=await tx.query("SELECT payload->>'affiliate_url' link FROM uppulse_model_index.offers WHERE snapshot_id=$1",[fixed.snapshotId]);
   assert.deepEqual(new Set(stored.rows.map(r=>r.link)),new Set(variants.map(o=>o.affiliateUrl)));
  }finally{await tx.query("ROLLBACK");tx.release()}

 }finally{await db.end()}
});

test("private capture reads only the authoritative provider memberships; suggestions are not assignments",async()=>{
 const url=new URL(process.env.MODEL_INDEX_FIXTURE_URL??"");
 assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/uppulse_model_fixture");assert.equal(url.username,"postgres");
 const db=new pg.Pool({connectionString:url.href,max:1});const client=await db.connect();
 try{
  // A disposable, same-session schema reproduces the real reader contract;
  // no source catalog or granted Netshoes Master access is required.
  await client.query(`
   CREATE TEMP TABLE product_master_memberships(master_product_id text,external_product_identity_id text,valid_to timestamptz,evidence jsonb);
   CREATE TEMP TABLE external_product_identities(id text,product_id text,provider_id text,merchant_id text,last_seen_at timestamptz);
   CREATE TEMP TABLE products(id text,main_name text,updated_at timestamptz);
   CREATE TEMP TABLE product_variants(id text,product_id text,provider_id text,merchant_id text,size text,colour text,gtin text,ean text,upc text,mpn text,external_variant_key text);
   CREATE TEMP TABLE master_products(id text,canonical_name text);
   CREATE TEMP TABLE commerce_providers(id text,code text);
   CREATE TEMP TABLE commerce_merchants(id text,provider_id text,external_merchant_id text);
   INSERT INTO commerce_providers VALUES ('a','awin'),('r','rakuten');
   INSERT INTO commerce_merchants VALUES ('ma','a','17697'),('mr','r','43984');
   INSERT INTO products VALUES ('pa','Awin model',NULL),('pr','Rakuten model',NULL);
   INSERT INTO external_product_identities VALUES ('ea','pa','a','ma',NULL),('er','pr','r','mr',NULL);
   INSERT INTO master_products VALUES ('m-a','Awin model'),('m-r','Rakuten model');
   INSERT INTO product_master_memberships VALUES
    ('m-a','ea',NULL,'{"snapshot":{"input":{"name":"Awin model"},"observedVariants":[]},"sourceRevision":{"productUpdatedAt":null,"identityLastSeenAt":null}}'),
    ('m-r','er',NULL,'{"snapshot":{"input":{"name":"Rakuten model"},"observedVariants":[]},"sourceRevision":{"productUpdatedAt":null,"identityLastSeenAt":null}}');
  `);
  const members=await readVerifiedModelMemberships(client,"awin");
  assert.equal(members.size,1);
  assert.deepEqual(members.get(JSON.stringify(["awin","17697","pa"])),{id:"m-a",canonicalName:"Awin model"});
  assert.equal(members.has(JSON.stringify(["rakuten","43984","pr"])),false);
  assert.equal((await readVerifiedModelMemberships(client)).size,2);
 }finally{client.release();await db.end()}
});

test("same price across 30 colours has one store-price group; different prices and exact variant links remain selectable",async()=>{
 const url=new URL(process.env.MODEL_INDEX_FIXTURE_URL??"");
 assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/uppulse_model_fixture");assert.equal(url.username,"postgres");
 const db=new pg.Pool({connectionString:url.href,max:1});const client=await db.connect();
 const base:ModelOffer={provider:"awin",merchantKey:"17697",merchant:"Dafiti",productKey:"v0",productId:"v0",offerId:"offer0",variantKey:"v0",offerKey:"offer0",name:"Tênis Asics Novablast 5 TR Feminino",brand:"Asics",gender:"FEMININO",ageGroup:"ADULTO",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],size:37,sizes:["37"],color:"Bege",colors:["Bege"],colorFamilyIds:["bege"],priceCents:79990,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true};
 const offers=Array.from({length:30},(_,i)=>({...base,productId:"p"+i,productKey:"p"+i,offerId:"offer"+i,offerKey:"offer"+i,variantKey:"v"+i,color:"Cor "+i,size:i===0?36:37,sizes:[i===0?"36":"37"],affiliateUrl:"https://example.com/variant/"+i}));
 offers.push({...base,productKey:"another",productId:"another",variantKey:"another",offerKey:"another",offerId:"another",color:"Preto",priceCents:89990,affiliateUrl:"https://example.com/variant/another"});
 offers.push({...base,merchant:"Fut Fanatics",merchantKey:"another",productKey:"fan",productId:"fan",variantKey:"fan",offerKey:"fan",offerId:"fan",color:"Azul",affiliateUrl:"https://example.com/variant/fan"});
 try{
  await client.query("BEGIN");await client.query("SET LOCAL ROLE model_fixture_writer");
  const snap=await persistModelIndex(client,"d".repeat(40),"2026-12-21T12:00:00.000Z",buildModelIndex(offers,new Map()));
  assert.equal(snap.models,1);assert.equal(snap.offers,32);
  const fallback={listProducts:async()=>[],countProducts:async()=>0,getFacets:async()=>({}),getProduct:async()=>[],getOffer:async()=>null};
  const repo=new PgModelIndexRepository(client,snap.snapshotId,fallback,false);
  const cards=await repo.listProducts({page:1,pageSize:21,sort:"price-asc"});assert.equal(cards.length,1);
  assert.equal(cards[0].model_stores.length,2);
  // A size constraint must be applied again in the page-only payload lookup,
  // never reintroducing other sizes or prices from this or an older snapshot.
  const narrow=await repo.listProducts({page:1,pageSize:21,sort:"price-asc",sizes:[36]});
  assert.equal(narrow.length,1);assert.equal(narrow[0].model_offer_count,1);
  assert.equal(narrow[0].model_stores.length,1);assert.equal(narrow[0].model_stores[0].price_group_variants.length,1);
  assert.deepEqual(narrow[0].model_stores[0].price_group_variants[0].sizes,[36]);
  const dafiti=cards[0].model_stores.find((r:any)=>r.merchant_name==="Dafiti");
  assert.equal(dafiti.price_group_count,2);assert.equal(dafiti.price_group_variants.length,30);
  const id=cards[0].model_id;const page=await repo.getModelPriceGroups(id,{},1,1);
  assert.equal(page.total,3);assert.equal(page.rows[0].merchant,"Dafiti");assert.equal(page.rows[0].offers,30);
  assert.equal(page.rows[0].variants.length,30);assert.deepEqual(page.rows[0].variants.find((r:any)=>r.color==="Cor 0").sizes,[36]);
  const second=await repo.getModelPriceGroups(id,{},2,1);assert.equal(second.rows[0].merchant,"Fut Fanatics");
  const filtered=await repo.getModelPriceGroups(id,{sizes:[36]},1,20);assert.equal(filtered.total,1);assert.equal(filtered.rows[0].offers,1);
  const exact=await repo.getModelOptions(id,{sizes:[36]},1,50,{merchant:"Dafiti",priceCents:79990});
  assert.equal(exact.total,1);assert.equal(exact.rows[0].affiliate_url,"https://example.com/variant/0");
  const wrong=await repo.getModelOptions(id,{sizes:[36]},1,50,{merchant:"Dafiti",priceCents:89990});assert.equal(wrong.total,0);
 }finally{await client.query("ROLLBACK");client.release();await db.end()}
});

test("retention removes only disposable snapshots, keeps active/rollback/live and leaves every price observation intact",async()=>{
 const url=new URL(process.env.MODEL_INDEX_FIXTURE_URL??"");
 assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/uppulse_model_fixture");assert.equal(url.username,"postgres");
 const db=new pg.Pool({connectionString:url.href,max:1});const client=await db.connect();
 try{
  await client.query("BEGIN");
  const active=(await client.query("SELECT snapshot_id FROM uppulse_model_index.active WHERE slot=1")).rows[0].snapshot_id;
  const before=(await client.query("SELECT * FROM uppulse_price_history.observations ORDER BY batch_id,provider,merchant_key,variant_key,offer_key")).rows;
  const batches=(await client.query("SELECT * FROM uppulse_price_history.batches ORDER BY batch_id")).rows;
  const base:ModelOffer={provider:"awin",merchantKey:"17697",merchant:"Dafiti",productKey:"ret",productId:"ret",offerId:"ret",variantKey:"ret",offerKey:"ret",name:"Tênis Nike Revolution 8 Feminino",brand:"Nike",gender:"FEMININO",ageGroup:"ADULTO",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],size:37,sizes:["37"],color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],priceCents:29990,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true,affiliateUrl:"https://example.com/ret"};
  const make=(day:string)=>persistModelIndex(client,"e".repeat(40),day,buildModelIndex([base],new Map()));
  const obsolete=await make("2026-12-20T12:00:00.000Z");
  const live=await make("2026-12-21T12:00:00.000Z");
  const rollback=await make("2026-12-22T12:00:00.000Z");
  const next=await make("2026-12-23T12:00:00.000Z");
  await client.query("SAVEPOINT denial");
  await client.query("SET LOCAL ROLE model_fixture_writer");
  await assert.rejects(client.query("SELECT uppulse_model_index.compact_snapshots($1)",[[live.snapshotId]]),/permission denied/);
  await client.query("ROLLBACK TO SAVEPOINT denial");
  await client.query("SAVEPOINT invalid");
  await assert.rejects(client.query("SELECT uppulse_model_index.compact_snapshots($1)",[["f".repeat(64)]]),/MODEL_RETENTION_MISSING_PROTECTION/);
  await client.query("ROLLBACK TO SAVEPOINT invalid");
  const protection=[live.snapshotId];
  const result=(await client.query("SELECT uppulse_model_index.compact_snapshots($1) result",[protection])).rows[0].result;
  assert.equal(result.removedSnapshots,2);assert.equal(result.removedOffers,5);
  assert.deepEqual((await client.query("SELECT id FROM uppulse_model_index.snapshots ORDER BY id")).rows.map(r=>r.id),[live.snapshotId,rollback.snapshotId,next.snapshotId].sort());
  assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers WHERE snapshot_id=ANY($1)",[[obsolete.snapshotId,active]])).rows[0].n,0);
  assert.equal((await client.query("SELECT snapshot_id FROM uppulse_model_index.active")).rows[0].snapshot_id,next.snapshotId);
  assert.equal((await client.query("SELECT payload->>'affiliate_url' link,price_cents::int price,colors,size::int size FROM uppulse_model_index.offers WHERE snapshot_id=$1",[live.snapshotId])).rows[0].link,base.affiliateUrl);
  assert.deepEqual((await client.query("SELECT * FROM uppulse_price_history.observations ORDER BY batch_id,provider,merchant_key,variant_key,offer_key")).rows,before);
  assert.deepEqual((await client.query("SELECT * FROM uppulse_price_history.batches ORDER BY batch_id")).rows,batches);
  assert.deepEqual((await client.query("SELECT uppulse_model_index.compact_snapshots($1) result",[protection])).rows[0].result,{removedSnapshots:0,removedOffers:0});
  assert.equal((await client.query("SELECT relkind FROM pg_class WHERE oid='uppulse_model_index.offers'::regclass")).rows[0].relkind,"p");
  await client.query("SET LOCAL ROLE model_fixture_writer");
  const future=await make("2026-12-24T12:00:00.000Z");
  await client.query("RESET ROLE");
  assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers_incoming")).rows[0].n,1);
  assert.deepEqual((await client.query("SELECT uppulse_model_index.compact_snapshots($1) result",[protection])).rows[0].result,{removedSnapshots:1,removedOffers:1});
  assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers_incoming")).rows[0].n,0);
  assert.deepEqual((await client.query("SELECT id FROM uppulse_model_index.snapshots ORDER BY id")).rows.map(r=>r.id),[live.snapshotId,next.snapshotId,future.snapshotId].sort());
  assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers")).rows[0].n,3);
  await client.query("SET LOCAL ROLE model_fixture_reader");
  assert.equal((await client.query("SELECT count(*)::int n FROM uppulse_model_index.offers")).rows[0].n,3);
  await client.query("RESET ROLE");
  assert.deepEqual((await client.query("SELECT * FROM uppulse_price_history.observations ORDER BY batch_id,provider,merchant_key,variant_key,offer_key")).rows,before);
 }finally{await client.query("ROLLBACK");client.release();await db.end()}
});
