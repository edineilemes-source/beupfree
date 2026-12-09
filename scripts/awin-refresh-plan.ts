import pg from "pg";
import {createReadStream} from "node:fs";
import {applyClonePriceInTransaction} from "../server/integrations/awin/refreshPriceRehearsal";
import {assertPreproductionScope,buildPreproductionPriceBatch,persistPreproductionPriceBatch} from "../server/integrations/awin/incrementalStaging";
import {readFile,stat} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join,isAbsolute} from "node:path";
import {createGunzip} from "node:zlib";
import {PassThrough,Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {parseAwinCsv} from "../server/integrations/awin/csv";
import {planAwinRefresh} from "../server/integrations/awin/refreshPlan";
import {auditStoredRefreshIdentities} from "../server/integrations/awin/refreshIdentityAudit";
import {auditCommercialRefreshCandidates,type CommercialRefreshCandidate} from "../server/integrations/awin/refreshCommercialAudit";
import {V3_ADMISSION_VERSION} from "../server/integrations/awin/compilerV3Admission";
import {COMPILER_V3_VERSION} from "../shared/product-knowledge/compilerV3";
const args=process.argv.slice(2),arg=(name:string)=>args.find(x=>x.startsWith(name+"="))?.slice(name.length+1);
const merchant=arg("--merchant")??"",singleFeed=arg("--feed")??"",directory=process.env.UPPULSE_AWIN_MONITOR_DIRECTORY??"";
const apply=args.includes("--apply-to-audited-clone"),rehearsal=args.includes("--rehearse-audited-clone"),writing=apply||rehearsal,staging=args.includes("--stage-preproduction");
const databaseUrl=staging?process.env.UPPULSE_PREPRODUCTION_DATABASE_URL:process.env.AWIN_CURATOR_DATABASE_URL;
async function prepareFeed(db:pg.PoolClient,feed:string){
 const manifest=JSON.parse(await readFile(join(directory,"manifest.json"),"utf8"));
 const s=manifest.feeds?.[merchant+"-"+feed];
 if(manifest.version!==1||s?.merchant!==merchant||s.feed!==feed||s.status!=="AUDITED_PENDING_RECONCILIATION"||s.compiler!==COMPILER_V3_VERSION||s.admission!==V3_ADMISSION_VERSION||s.invalid!==0||!Number.isSafeInteger(s.count)||s.count<1||s.count>2_000_000||! /^[a-f0-9]{64}$/.test(s.sha256)||s.filename!==merchant+"-"+feed+"-"+s.sha256+".csv.gz")throw Error("REFRESH_SNAPSHOT_NOT_VALIDATED");
 let observedAt="";
 if(writing){
  const u=new URL(process.env.AWIN_CURATOR_DATABASE_URL!);
  if(u.hostname!=="127.0.0.1"||u.port!=="5436"||u.pathname!=="/uppulse_catalog"||u.username!=="postgres"||process.env.UPPULSE_PRICE_CLONE_APPROVAL!=="verified-clone-price-batch-v1")throw Error("PRICE_CLONE_CONFIG_REQUIRED");
 }
 if(writing||staging){
  const cycle=JSON.parse(await readFile(join(directory,"last-run.json"),"utf8"));
  const matches=Array.isArray(cycle.results)?cycle.results.filter((r:any)=>r.merchant===merchant&&r.feed===feed):[];
  if(cycle.mode!=="ACQUISITION_AND_AUDIT_ONLY"||cycle.catalogWrites!==0||cycle.published!==0||matches.length!==1||!["AUDITED_PENDING_RECONCILIATION","UNCHANGED_PENDING_RECONCILIATION"].includes(matches[0].state)||matches[0].records!==s.count||typeof cycle.checkedAt!=="string")throw Error("PRICE_CLONE_CYCLE_REQUIRED");
  const checked=Date.parse(cycle.checkedAt),stamp=typeof s.stamp==="string"?Date.parse(s.stamp.replace(" ","T")+"Z"):NaN;
  if(!Number.isFinite(checked)||!Number.isFinite(stamp)||Date.now()-checked>86400000||Date.now()-stamp>3*86400000||checked>Date.now()+300000||stamp>checked+300000)throw Error("PRICE_CLONE_SNAPSHOT_EXPIRED");
  observedAt=cycle.checkedAt;
 }
 const filename=join(directory,s.filename);
 if((await stat(filename)).size>1024**3)throw Error("REFRESH_FILE_LIMIT");
 const hash=createHash("sha256");
 const bound=new Transform({transform(chunk,_e,cb){hash.update(chunk);cb(null,chunk)}});
 let bytes=0;
 const limit=new Transform({transform(chunk,_e,cb){bytes+=chunk.length;cb(bytes>4*1024**3?Error("REFRESH_BYTE_LIMIT"):null,chunk)}});
   const source=await db.query("SELECT f.id FROM commerce_feeds f JOIN commerce_merchants m ON m.id=f.merchant_id JOIN commerce_providers p ON p.id=f.provider_id WHERE m.external_merchant_id=$1 AND f.external_feed_id=$2 AND p.code='awin'",[merchant,feed]);
   if(source.rows.length>1)throw Error("REFRESH_SOURCE_AMBIGUOUS");
   const id=source.rows[0]?.id;
   const historicalIdentityAudit=id?await auditStoredRefreshIdentities(db,id):null;
   async function* baseline(){
    if(!id)return;
    let last="";
    while(true){
     const rows=(await db.query("SELECT id,raw_payload,identity_hash,content_hash FROM commerce_raw_feed_items WHERE feed_id=$1 AND id>$2 ORDER BY id LIMIT 500",[id,last])).rows;
     for(const r of rows){
      last=r.id;
      if(!r.raw_payload||typeof r.raw_payload!=="object"||Array.isArray(r.raw_payload))throw Error("REFRESH_RAW_INVALID");
      const raw:Record<string,string>=Object.create(null);
      for(const [k,v] of Object.entries(r.raw_payload)){if(typeof v==="string"||typeof v==="number"||typeof v==="boolean")raw[k]=String(v);}
      yield {raw,identityHash:r.identity_hash,contentHash:r.content_hash};
     }
     if(rows.length<500)break;
    }
   }
   // Load baseline first, then begin streaming the feed. An async generator
   // prevents buffering the download while paging through the database.
   let verified=false;
   async function* incoming(){
    const out=new PassThrough();
    const done=pipeline(createReadStream(filename),bound,createGunzip(),limit,out);void done.catch(()=>{});
    try{
     yield* parseAwinCsv(out);await done;
     if(hash.digest("hex")!==s.sha256)throw Error("REFRESH_HASH_MISMATCH");
     verified=true;
    }finally{if(!out.readableEnded)out.destroy();await done.catch(()=>{});}
   }
   const candidates:CommercialRefreshCandidate[]=[];
   const result=await planAwinRefresh({merchant,feed,count:s.count},baseline(),incoming(),candidate=>{
    if(candidates.length>=10_000)throw Error("REFRESH_COMMERCIAL_CANDIDATE_LIMIT");
    candidates.push(candidate);
   });
   if(!verified)throw Error("REFRESH_HASH_NOT_VERIFIED");
   const commercialPreflight=id?await auditCommercialRefreshCandidates(db,id,candidates,true):null;
 return {id,feed,observedAt,candidates,result,sha256:s.sha256,historicalIdentityAudit,commercialPreflight};
}
async function main(){
 const rawBatch=arg("--feeds");
 if(Number(args.includes("--read-only"))+Number(apply)+Number(rehearsal)+Number(staging)!==1||!/^\d{2,12}$/.test(merchant)||!isAbsolute(directory)||!databaseUrl)throw Error("REFRESH_PLAN_CONFIG_REQUIRED");
 if((await stat(directory)).mode&0o077)throw Error("REFRESH_PRIVATE_DIRECTORY_REQUIRED");
 if(rawBatch!==undefined&&(!(writing||staging)||singleFeed||arg("--expected-prices")!==undefined))throw Error("PRICE_BATCH_SCOPE_INVALID");
 let expectedByFeed:Record<string,number>;
 if(staging&&rawBatch!==undefined){
  const list:unknown=JSON.parse(rawBatch);
  if(!Array.isArray(list)||list.some(f=>typeof f!=="string"||!/^\d{2,12}$/.test(f))||new Set(list).size!==list.length)throw Error("STAGE_FEED_SCOPE");
  expectedByFeed=Object.fromEntries(list.map(f=>[f,0]));
 }else expectedByFeed=rawBatch!==undefined?JSON.parse(rawBatch):{[singleFeed]:writing?Number(arg("--expected-prices")):0};
 if(!expectedByFeed||typeof expectedByFeed!=="object"||Array.isArray(expectedByFeed))throw Error("PRICE_BATCH_SCOPE_INVALID");
 const feeds=Object.keys(expectedByFeed).sort();
 if(!feeds.length||feeds.length>3||feeds.some(f=>!/^\d{2,12}$/.test(f)||writing&&(!Number.isSafeInteger(expectedByFeed[f])||expectedByFeed[f]<1||expectedByFeed[f]>10000)))throw Error("PRICE_BATCH_SCOPE_INVALID");
 if(staging){const u=new URL(databaseUrl);if(u.pathname!=="/uppulse_preproduction"||u.username!=="uppulse_stage_writer"||databaseUrl===process.env.AWIN_CURATOR_DATABASE_URL)throw Error("STAGE_PREPRODUCTION_SCOPE_REQUIRED");}
 const pool=new pg.Pool({connectionString:databaseUrl,max:1,connectionTimeoutMillis:10_000});
 try{
  const db=await pool.connect();
  try{
   if(staging)await assertPreproductionScope(db);
   // Heavy CSV parsing and source validation: no write locks, no public mutations.
   await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
   await db.query("SET LOCAL search_path=public,pg_catalog");
   await db.query("SET LOCAL statement_timeout='30s'");
   if((await db.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only!=="on")throw Error("REFRESH_READ_ONLY_REQUIRED");
   const plans:Awaited<ReturnType<typeof prepareFeed>>[]=[];
   for(const feed of feeds){
    const plan=await prepareFeed(db,feed);
    if(staging&&(!plan.id||!plan.commercialPreflight))throw Error("STAGE_BASELINE_REQUIRED");
    if(writing&&(!plan.id||!plan.commercialPreflight||plan.commercialPreflight.counts.readyPriceChange!==expectedByFeed[feed]||plan.candidates.length!==expectedByFeed[feed]))throw Error("PRICE_CLONE_EXPECTED_COUNT_MISMATCH");
    plans.push(plan);
   }
   await db.query("ROLLBACK");
   if(staging){
    const batch=buildPreproductionPriceBatch(merchant,plans.map(p=>({feed:p.feed,sha256:p.sha256,observedAt:p.observedAt,counts:p.result.counts,candidates:p.candidates,ready:p.commercialPreflight?.counts.readyPriceChange??0})));
    await db.query("BEGIN");
    const stored=await persistPreproductionPriceBatch(db,batch);
    await db.query("COMMIT");
    console.log(JSON.stringify({mode:"PREPRODUCTION_PRICE_STAGE",...stored},null,2));
    return;
   }
   if(!writing){
    const p=plans[0];
    console.log(JSON.stringify({...p.result,sha256:p.sha256,storedFeedExists:Boolean(p.id),historicalIdentityAudit:p.historicalIdentityAudit,commercialPreflight:p.commercialPreflight},null,2));
    return;
   }
   const seen=new Set<string>();
   for(const p of plans)for(const c of p.candidates){
    const key=JSON.stringify([c.awId,c.merchantSku]);
    if(seen.has(key))throw Error("PRICE_BATCH_CROSS_FEED_DUPLICATE");
    seen.add(key);
   }
   // Only prepared changes enter one short transaction across every feed.
   // Each replay rechecks raw hashes, prior prices, group and projection;
   // concurrent changes or any failed candidate roll back the entire cycle.
   await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
   await db.query("SET LOCAL search_path=public,pg_catalog");
   await db.query("SET LOCAL lock_timeout='5s'");
   await db.query("SET LOCAL statement_timeout='30s'");
   const lock=(await db.query("SELECT pg_try_advisory_xact_lock(86420317) acquired")).rows[0];
   if(!lock.acquired)throw Error("PRICE_CLONE_LOCKED");
   const results=[];
   for(const p of plans){
    let changed=0,representativeChanges=0;
    for(const candidate of p.candidates){
     const outcome=await applyClonePriceInTransaction(db,p.id,candidate,p.observedAt);
     changed+=outcome.offers;if(outcome.representativeChanged)representativeChanges++;
    }
    if(changed!==expectedByFeed[p.feed])throw Error("PRICE_CLONE_BATCH_MISMATCH");
    results.push({feed:p.feed,expected:expectedByFeed[p.feed],changed,representativeChanges});
   }
   await db.query(apply?"COMMIT":"ROLLBACK");
   const changed=results.reduce((sum,r)=>sum+r.changed,0);
   console.log(JSON.stringify({mode:apply?"AUDITED_CLONE_PRICE_BATCH_APPLIED":"AUDITED_CLONE_PRICE_BATCH_ROLLED_BACK",merchant,...(rawBatch===undefined?results[0]:{results}),changed,committed:apply,catalogWrites:apply?changed:0,published:0}));
  }catch(e){await db.query("ROLLBACK").catch(()=>{});throw e;}finally{db.release();}
 }finally{await pool.end();}
}
void main().catch(error=>{const reason=error instanceof Error&&/^(?:PRICE_|REFRESH_|STAGE_)[A-Z0-9_]+$/.test(error.message)?error.message:"AWIN_REFRESH_PLAN_BLOCKED";console.error(reason);process.exitCode=1;});
