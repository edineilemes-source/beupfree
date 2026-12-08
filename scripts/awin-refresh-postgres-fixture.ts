/** Isolated synthetic PostgreSQL contract. Never run on a real catalog. */
import assert from "node:assert/strict";
import pg from "pg";
import {auditStoredRefreshIdentities} from "../server/integrations/awin/refreshIdentityAudit";
import {auditCommercialRefreshCandidates} from "../server/integrations/awin/refreshCommercialAudit";
import {evaluateCommercialPrice} from "../server/integrations/awin/operationalCatalog";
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
 }finally{await db.query("ROLLBACK");}
 }finally{db.release();}
 }finally{await pool.end();}
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
