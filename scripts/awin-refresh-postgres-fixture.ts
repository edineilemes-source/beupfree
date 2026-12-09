/** Isolated synthetic PostgreSQL contract. Never run on a real catalog. */
import assert from "node:assert/strict";
import pg from "pg";
import {auditStoredRefreshIdentities} from "../server/integrations/awin/refreshIdentityAudit";
import {auditCommercialRefreshCandidates} from "../server/integrations/awin/refreshCommercialAudit";
import {evaluateCommercialPrice} from "../server/integrations/awin/operationalCatalog";
import {rehearseCommercialPrice,applyClonePriceInTransaction} from "../server/integrations/awin/refreshPriceRehearsal";
import {normalizeAwinItem,isInvalidAwinItem} from "../server/integrations/awin/normalize";
import {nonPriceFingerprint,prepareRawPriceReplay} from "../server/integrations/awin/refreshPriceSource";
import {buildPreproductionPriceBatch,assertPreproductionScope} from "../server/integrations/awin/incrementalStaging";
async function main(){
 const url=process.env.UPPULSE_REFRESH_FIXTURE_DATABASE_URL;
 if(process.env.GITHUB_ACTIONS!=="true"||!url)throw Error("FIXTURE_CI_ONLY");
 const address=new URL(url);
 if(address.hostname!=="127.0.0.1"||address.port!=="5549"||address.pathname!=="/uppulse_refresh_fixture"||address.username!=="fixture")throw Error("FIXTURE_SCOPE_REQUIRED");
 const pool=new pg.Pool({connectionString:url,max:1});
 try{
 const db=await pool.connect();
 try{
 const verified=await db.query("SELECT current_database() db,current_user usr,current_setting('server_version_num')::int version");
 assert.equal(verified.rows[0].db,"uppulse_refresh_fixture");
 assert.equal(verified.rows[0].usr,"fixture");
 assert.ok(verified.rows[0].version>=170000&&verified.rows[0].version<180000);
 assert.equal((await db.query("SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public'")).rows[0].n,0);
 // Only the temporary tables and synthetic rows in this disposable CI session.
 await db.query("CREATE TEMP TABLE commerce_raw_feed_items(id varchar PRIMARY KEY, provider_id varchar,merchant_id varchar,feed_id varchar,external_product_id text,merchant_product_id text); CREATE TEMP TABLE product_variants(id varchar PRIMARY KEY,provider_id varchar,merchant_id varchar,merchant_product_id text,aw_product_id text,product_id varchar); CREATE TEMP TABLE offers(id varchar PRIMARY KEY,variant_id varchar,product_id varchar,provider_id varchar,merchant_id varchar,external_id varchar); CREATE TEMP TABLE offer_promotion_evidence(id varchar PRIMARY KEY,offer_id varchar,feed_id varchar);");
 for(let i=1;i<=7;i++)await db.query("INSERT INTO commerce_raw_feed_items VALUES($1,'awin','merchant','feed',$2,$3)",["raw"+i,"aw"+i,"merchant"+i]);
 // Row 1: exact; 2: missing variant; 3: ambiguous variant; 4: missing offer;
 // 5: ambiguous offer; 6: evidence from wrong feed; 7: duplicated evidence.
 for(const i of [1,3,4,5,6,7])await db.query("INSERT INTO product_variants VALUES($1,'awin','merchant',$2,$3,$4)",["variant"+i,"merchant"+i,"aw"+i,"product"+i]);
 await db.query("INSERT INTO product_variants VALUES('variant3extra','awin','merchant','merchant3','aw3','otherproduct'),('wrongmerchant','awin','other','merchant2','aw2','otherproduct')");
 for(const i of [1,5,6,7])await db.query("INSERT INTO offers VALUES($1,$2,$3,'awin','merchant',$4)",["offer"+i,"variant"+i,"product"+i,"aw"+i]);
 await db.query("INSERT INTO offers VALUES('offer5extra','variant5','product5','awin','merchant','aw5'),('wrongproduct','variant4','unrelated','awin','merchant','aw4'),('wrongprovider','variant4','product4','other','merchant','aw4')");
 await db.query("INSERT INTO offer_promotion_evidence VALUES('e1','offer1','feed'),('e6','offer6','another-feed'),('e7a','offer7','feed'),('e7b','offer7','feed')");
 await db.query("INSERT INTO commerce_raw_feed_items VALUES('outside','awin','merchant','other-feed','aw1','merchant1')");
 await db.query("CREATE TEMP TABLE commerce_feeds(id varchar PRIMARY KEY,provider_id varchar,merchant_id varchar); INSERT INTO commerce_feeds VALUES ('feed','awin','merchant'); ALTER TABLE offers ADD COLUMN current_price numeric, ADD COLUMN currency text; ALTER TABLE offer_promotion_evidence ADD COLUMN current_price numeric, ADD COLUMN old_price numeric, ADD COLUMN discount_percent numeric, ADD COLUMN promotion_status text; UPDATE offers SET current_price=100,currency='BRL' WHERE id='offer1'; UPDATE offer_promotion_evidence SET current_price=100,old_price=100,discount_percent=0,promotion_status='REGULAR_PRICE' WHERE id='e1';");
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
 try{
 assert.equal((await db.query("SHOW transaction_read_only")).rows[0].transaction_read_only,"on");
 const result=await auditStoredRefreshIdentities(db,"feed");
 assert.deepEqual(result,{status:"READ_ONLY_HISTORICAL_COVERAGE",total:7,missing_variant:1,ambiguous_variant:1,missing_offer:1,ambiguous_offer:1,evidence_not_unique:2,exact_chain_candidates:1,automaticWritesAllowed:false});
 console.log("REFRESH_POSTGRES17_FIXTURE_OK",JSON.stringify(result));
 const price=(currentPrice:number)=>evaluateCommercialPrice({currentPrice,currency:"BRL"});
 const candidate={awId:"aw1",merchantSku:"merchant1",previous:price(100),next:price(90),available:true};
 // Same pair exists in another feed: must not be treated as safe.
 const cross=await auditCommercialRefreshCandidates(db,"feed",[candidate]);
 assert.equal(cross.counts.chainReview,1);
 await db.query("ROLLBACK");
 await db.query("DELETE FROM commerce_raw_feed_items WHERE id='outside'");
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
 const ok=await auditCommercialRefreshCandidates(db,"feed",[candidate]);
 assert.equal(ok.counts.readyPriceChange,1);assert.equal(ok.catalogWrites,0);
 const stale=await auditCommercialRefreshCandidates(db,"feed",[{...candidate,previous:price(101)}]);
 assert.equal(stale.counts.baselinePriceMismatch,1);
 const blocked=await auditCommercialRefreshCandidates(db,"feed",[{...candidate,available:false}]);
 assert.equal(blocked.counts.sourceReview,1);
 const same=await auditCommercialRefreshCandidates(db,"feed",[{...candidate,next:price(100)}]);
 assert.equal(same.counts.notPriceChange,1);
 assert.equal((await db.query("SELECT current_price::int p FROM offers WHERE id='offer1'")).rows[0].p,100);
 await db.query("ROLLBACK");
 await db.query("UPDATE offer_promotion_evidence SET feed_id=NULL WHERE id='e1'");
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
 const missingFeed=await auditCommercialRefreshCandidates(db,"feed",[candidate]);
 assert.equal(missingFeed.counts.chainReview,1);
 console.log("COMMERCIAL_PREFLIGHT_POSTGRES17_OK",JSON.stringify(ok));
 await db.query("ROLLBACK");
 await db.query("UPDATE offer_promotion_evidence SET feed_id='feed' WHERE id='e1'; ALTER TABLE offers ADD COLUMN original_price numeric, ADD COLUMN discount_percent integer, ADD COLUMN savings_percent numeric, ADD COLUMN saving numeric, ADD COLUMN in_stock boolean, ADD COLUMN is_for_sale boolean; UPDATE offers SET in_stock=true,is_for_sale=true WHERE id='offer1'; ALTER TABLE offer_promotion_evidence ADD COLUMN promotion_evidence_type text; CREATE TEMP TABLE catalog_search_products(id varchar PRIMARY KEY,product_id varchar,merchant_id varchar,provider_id varchar,representative_offer_id varchar,current_price numeric,previous_price numeric,discount_percent numeric,promotion_status text,available boolean,CHECK(current_price>0 AND previous_price>=current_price),CHECK((promotion_status='REGULAR_PRICE' AND previous_price=current_price AND discount_percent=0) OR (promotion_status='PROMOTION_CONFIRMED' AND previous_price>current_price AND discount_percent>0))); INSERT INTO catalog_search_products VALUES('projection1','product1','merchant','awin','offer1',100,100,0,'REGULAR_PRICE',true),('otherprojection','otherproduct','othermerchant','awin','wrongproduct',200,200,0,'REGULAR_PRICE',true);");
 await db.query("ALTER TABLE commerce_raw_feed_items ADD COLUMN raw_payload jsonb, ADD COLUMN identity_hash text, ADD COLUMN content_hash text");
 const snapshot=async()=>JSON.stringify((await db.query("SELECT (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM commerce_raw_feed_items r) raw,(SELECT jsonb_agg(to_jsonb(o) ORDER BY id) FROM offers o) offers,(SELECT jsonb_agg(to_jsonb(e) ORDER BY id) FROM offer_promotion_evidence e) evidence,(SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM catalog_search_products c) projection")).rows[0]);
 const before=await snapshot();
 const rehearsal=await rehearseCommercialPrice(db,"feed",candidate);
 assert.deepEqual(rehearsal,{mode:"SYNTHETIC_PRICE_ROLLBACK_REHEARSAL",offers:1,evidence:1,projection:1,representativeChanged:false,committed:false});
 assert.equal(await snapshot(),before);
 await assert.rejects(rehearseCommercialPrice(db,"feed",candidate,true),/INJECTED_FAILURE/);
 assert.equal(await snapshot(),before);
 const promo={...candidate,next:evaluateCommercialPrice({currentPrice:75,previousPrice:100,currency:"BRL"})};
 await rehearseCommercialPrice(db,"feed",promo);
 assert.equal(await snapshot(),before);
 await db.query("INSERT INTO offers(id,variant_id,product_id,provider_id,merchant_id,external_id,current_price,currency) VALUES('additional','variant1','product1','awin','merchant','other-aw',80,'BRL')");
 const multi=await snapshot();
 await assert.rejects(rehearseCommercialPrice(db,"feed",candidate),/GROUP_SCOPE/);
 assert.equal(await snapshot(),multi);
 await db.query("INSERT INTO product_variants VALUES('variantAdditional','awin','merchant','sku-extra','other-aw','product1'); UPDATE offers SET variant_id='variantAdditional',current_price=120,in_stock=true,is_for_sale=true WHERE id='additional'; INSERT INTO offer_promotion_evidence(id,offer_id,feed_id,current_price,old_price,discount_percent,promotion_status) VALUES('eExtra','additional','feed',120,120,0,'REGULAR_PRICE');");
 const multiReady=await snapshot();
 assert.equal((await rehearseCommercialPrice(db,"feed",{...candidate,next:price(130)})).representativeChanged,true);
 assert.equal(await snapshot(),multiReady);
 assert.equal((await rehearseCommercialPrice(db,"feed",promo)).representativeChanged,false);
 assert.equal(await snapshot(),multiReady);
 await db.query("INSERT INTO commerce_raw_feed_items VALUES('rawExtra','awin','merchant','feed','other-aw','sku-extra')");
 const multiWithRaw=await snapshot();
 const nonRepresentative={awId:"other-aw",merchantSku:"sku-extra",previous:price(120),next:evaluateCommercialPrice({currentPrice:90,previousPrice:120,currency:"BRL"}),available:true};
 assert.equal((await rehearseCommercialPrice(db,"feed",nonRepresentative)).representativeChanged,true);
 assert.equal(await snapshot(),multiWithRaw);
 await assert.rejects(rehearseCommercialPrice(db,"feed",nonRepresentative,true),/INJECTED_FAILURE/);
 assert.equal(await snapshot(),multiWithRaw);
 const raw={merchant_id:"12345",data_feed_id:"56789",aw_product_id:"aw1",merchant_product_id:"merchant1",product_name:"Tênis Asics Corrida",aw_deep_link:"https://example.test/aff",search_price:"100",currency:"BRL",in_stock:"1"};
 const prior=normalizeAwinItem({raw,rowNumber:1},{feedId:"56789"});
 const incoming=normalizeAwinItem({raw:{...raw,search_price:"90"},rowNumber:1},{feedId:"56789"});
 assert.ok(!isInvalidAwinItem(prior)&&!isInvalidAwinItem(incoming));
 const replay=prepareRawPriceReplay({identityHash:prior.raw.identityHash,contentHash:prior.raw.contentHash,nonPriceFingerprint:nonPriceFingerprint(raw),verifiedStoredHash:true},incoming);
 assert.ok(replay);
 await db.query("UPDATE commerce_raw_feed_items SET raw_payload=$1::jsonb,identity_hash=$2,content_hash=$3 WHERE id='raw1'",[JSON.stringify(raw),prior.raw.identityHash,prior.raw.contentHash]);
 const allBefore=await snapshot(),bound={...candidate,rawPriceReplay:replay};
 assert.equal((await auditCommercialRefreshCandidates(db,"feed",[bound],true)).counts.readyPriceChange,1);
 assert.equal((await auditCommercialRefreshCandidates(db,"feed",[candidate],true)).counts.sourceReview,1);
 await rehearseCommercialPrice(db,"feed",bound);
 assert.equal(await snapshot(),allBefore);
 await assert.rejects(rehearseCommercialPrice(db,"feed",bound,true),/INJECTED_FAILURE/);
 assert.equal(await snapshot(),allBefore);
 await assert.rejects(rehearseCommercialPrice(db,"feed",{...bound,next:price(91)}),/RAW_PRICE_MISMATCH/);
 assert.equal(await snapshot(),allBefore);
 await db.query("UPDATE commerce_raw_feed_items SET content_hash='stale' WHERE id='raw1'");
 const staleRaw=await snapshot();
 await assert.rejects(rehearseCommercialPrice(db,"feed",bound),/STALE_BASELINE/);
 assert.equal(await snapshot(),staleRaw);
 await assert.rejects(applyClonePriceInTransaction(db,"feed",bound,new Date().toISOString()),/PRICE_CLONE_SCOPE_REQUIRED/);
 console.log("COMMERCIAL_RAW_REPLAY_ROLLBACK_OK");
 console.log("COMMERCIAL_PRICE_REHEARSAL_ROLLBACK_OK");
 const fp={feed:"56789",sha256:"a".repeat(64),observedAt:new Date().toISOString(),counts:{commercialChangeCandidate:1,newEligible:10},candidates:[bound],ready:1};
 const stage=buildPreproductionPriceBatch("12345",[fp]);
 assert.equal(stage.payload.status,"PRICE_READY");assert.equal(stage.payload.readyCount,1);
 assert.equal(buildPreproductionPriceBatch("12345",[fp]).batchId,stage.batchId);
 const rejected=buildPreproductionPriceBatch("12345",[fp,{...fp,feed:"56790"}]);
 assert.equal(rejected.payload.status,"PRICE_REVIEW_REQUIRED");assert.equal(rejected.payload.readyCount,0);assert.ok(rejected.payload.feeds.every(x=>!x.candidates.length));
 await assert.rejects(assertPreproductionScope(db),/STAGE_PREPRODUCTION_SCOPE_REQUIRED/);
 // Synthetic concurrency test using permanent fixture-only rows in isolated CI DB.
 // Reader continues to see prior committed catalog while the writer prepares a batch.
 await db.query("CREATE TABLE public.fixture_live_catalog(id int PRIMARY KEY,price int NOT NULL CHECK(price>0)); INSERT INTO public.fixture_live_catalog VALUES(1,100),(2,200)");
 const reader=new pg.Client({connectionString:url});await reader.connect();
 try{
  await reader.query("SET statement_timeout='1500ms'");
  const prices=async()=> (await reader.query("SELECT price FROM public.fixture_live_catalog ORDER BY id")).rows.map(x=>x.price);
  await db.query("BEGIN");
  await db.query("UPDATE public.fixture_live_catalog SET price=90 WHERE id=1");
  assert.deepEqual(await prices(),[100,200]);
  await db.query("UPDATE public.fixture_live_catalog SET price=180 WHERE id=2");
  assert.deepEqual(await prices(),[100,200]);
  await db.query("COMMIT");
  assert.deepEqual(await prices(),[90,180]);
  await db.query("BEGIN");
  await db.query("UPDATE public.fixture_live_catalog SET price=80 WHERE id=1");
  assert.deepEqual(await prices(),[90,180]);
  await db.query("ROLLBACK");
  assert.deepEqual(await prices(),[90,180]);
  console.log("ONLINE_READER_ATOMIC_VISIBILITY_FIXTURE_OK");
 }finally{await db.query("ROLLBACK");await reader.end();}
 }finally{await db.query("ROLLBACK");}
 }finally{db.release();}
 }finally{await pool.end();}
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
