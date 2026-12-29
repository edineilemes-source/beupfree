import pg from "pg";
import {createHash} from "node:crypto";
import {readVariantPrices} from "../server/catalogComparison/source";
import {appendPriceBatch,buildPriceBatch} from "../server/priceHistory/ledger";
import {buildModelIndex,persistModelIndex} from "../server/catalogComparison/indexBuilder";
import {readVerifiedModelMemberships} from "../server/productIdentity/reader";
import {findSelectedBrandFromField,SELECTED_BRAND_SOURCE_ALIASES} from "../shared/product-knowledge/brand-policy";
import {DEMOGRAPHIC_TAXONOMY_VERSION} from "../shared/demographicTaxonomy";
// Only fixed stage names and sanitized SQLSTATE/codes ever leave this process.
let phase="VALIDATE_SCOPE";
const knownErrors=new Set(["PRICE_HISTORY_EXPLICIT_SCOPE","PRICE_HISTORY_DATABASE_SCOPE","MODEL_CAPTURE_SHA","PRICE_HISTORY_EMPTY_SOURCE","PRICE_BATCH_INVALID","PRICE_BATCH_TIME","PRICE_BATCH_CONFLICT","PRICE_BATCH_HASH","PRICE_BATCH_REPLAY_CONFLICT","PRICE_OBSERVATION_INVALID","PRICE_OBSERVATION_REVIEW","MODEL_INDEX_DUPLICATE_OFFER","MODEL_INDEX_EMPTY","MODEL_INDEX_INVALID","MODEL_INDEX_COUNT","PRICE_HISTORY_DESTINATION_IDENTITY"]);
function safeFailure(error:unknown){
 const e=error as {code?:unknown;message?:unknown;severity?:unknown};
 const sqlstate=typeof e?.code==="string"&&/^[0-9A-Z]{5}$/.test(e.code)&&typeof e.severity==="string"&&["ERROR","FATAL","PANIC"].includes(e.severity)?e.code:null;
 const code=sqlstate?"SQL_ERROR":typeof e?.message==="string"&&knownErrors.has(e.message)?e.message:typeof e?.code==="string"&&["ECONNREFUSED","ETIMEDOUT","ECONNRESET","ENOMEM","ENOSPC"].includes(e.code)?e.code:"NODE_ERROR";
 return {status:"PRIVATE_HISTORY_CAPTURE_BLOCKED",phase,code,sqlstate};
}
const identity=(o:{provider:string;merchantKey:string;variantKey:string;offerKey:string})=>JSON.stringify([o.provider,o.merchantKey,o.variantKey,o.offerKey]);
/** Explicit private capture only. No write to either catalog source. */
async function main(){
 if(process.argv.length!==3||process.argv[2]!=="--capture-private-preview"||process.env.CODESPACES!=="true")throw Error("PRICE_HISTORY_EXPLICIT_SCOPE");
 const a=new URL(process.env.AWIN_CURATOR_DATABASE_URL??""),b=new URL(process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL??""),h=new URL(process.env.UPPULSE_PRICE_HISTORY_DATABASE_URL??"");
 if(a.protocol!=="postgresql:"||a.hostname!=="127.0.0.1"||a.port!=="5436"||a.pathname!=="/uppulse_catalog"||
 b.protocol!=="postgresql:"||b.hostname!=="127.0.0.1"||b.port!=="5437"||b.pathname!=="/uppulse_rakuten_catalog_preview"||b.username!=="uppulse_rakuten_preview_writer"||
 h.protocol!=="postgresql:"||h.hostname!=="127.0.0.1"||h.port!=="5438"||h.pathname!=="/uppulse_price_history"||h.username!=="uppulse_history_writer")throw Error("PRICE_HISTORY_DATABASE_SCOPE");
 const read=(u:URL)=>new pg.Pool({connectionString:u.href,max:1,options:"-c default_transaction_read_only=on -c statement_timeout=120000"});
 const awin=read(a),net=read(b),history=new pg.Pool({connectionString:h.href,max:1,options:"-c default_transaction_read_only=off -c statement_timeout=120000 -c lock_timeout=5000"});
 try{
  const observedAt=new Date().toISOString(),sourceSha=process.env.UPPULSE_PREVIEW_SOURCE_SHA??"";
  if(!/^[a-f0-9]{40}$/.test(sourceSha))throw Error("MODEL_CAPTURE_SHA");
  phase="READ_AWIN";const sourceA=await readVariantPrices(awin,observedAt);
  phase="READ_RAKUTEN";const sourceB=await readVariantPrices(net,observedAt);
  const sources=[sourceA,sourceB];
  if(sources.some(s=>!s.observations.length))throw Error("PRICE_HISTORY_EMPTY_SOURCE");
  // The verified 5437 preview import stores only commercial data and link
  // suggestions; its role intentionally has no master_products permission.
  // Only the audited AWIN Master is authoritative. Never promote Rakuten
  // suggestions or read/modify private Master tables using elevated rights.
  phase="MEMBERSHIPS_AWIN";const memberships=await readVerifiedModelMemberships(awin,"awin");
  phase="BUILD_INDEX";
  let candidateValidation:{reviewed:number;corroborated:number;unconfirmed:number;mergedCards:number}|null=null;
  const index=buildModelIndex(sources.flatMap(s=>s.offers),memberships,result=>{candidateValidation=result});
  // Real regression from the 5017 screenshot: known reviewed Vento 3
  // titles with embedded sample size/color must not fragment a demographic
  // group within the same supplier. Never assume gender across groups.
  const byOffer=new Map(index.map(r=>[JSON.stringify([r.provider,r.merchantKey,r.offerId]),r]));
  const regression=new Map<string,Set<string>>();
  for(const o of sources.flatMap(s=>s.offers)){
   if(!o.available||!o.offerId||findSelectedBrandFromField(o.brand)?.canonical!=="Olympikus")continue;
   const title=o.name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
   if(!/^(?:tenis )?olympikus corre vento 3 (?:41 laranja|43 preto|40 azul)$/.test(title))continue;
   const row=byOffer.get(JSON.stringify([o.provider,o.merchantKey,o.offerId]));
   if(!row||!/^Olympikus Corre Vento 3(?: |$)/.test(row.name))throw Error("MODEL_INDEX_COUNT");
   const key=JSON.stringify([o.provider,o.merchantKey,o.gender,o.ageGroup]),ids=regression.get(key)??new Set<string>();
   ids.add(row.modelId);regression.set(key,ids);
  }
  if([...regression.values()].some(ids=>ids.size!==1))throw Error("MODEL_INDEX_COUNT");
  const indexed=new Set(index.map(r=>JSON.stringify([r.provider,r.merchantKey,r.sourceProductId])));
  const query="SELECT cp.code provider,m.external_merchant_id merchant_key,c.product_id FROM catalog_search_products c JOIN commerce_providers cp ON cp.id=c.provider_id JOIN commerce_merchants m ON m.id=c.merchant_id AND m.provider_id=c.provider_id WHERE c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true AND c.universe='SNEAKER_CONFIRMED' AND c.style NOT IN ('LIFESTYLE','SPORTSWEAR') AND c.demographic_taxonomy_version=$1 AND lower(btrim(c.brand_raw))=ANY($2::text[])";
  phase="VERIFY_COVERAGE";
  const expected=(await Promise.all([awin.query(query,[DEMOGRAPHIC_TAXONOMY_VERSION,SELECTED_BRAND_SOURCE_ALIASES]),net.query(query,[DEMOGRAPHIC_TAXONOMY_VERSION,SELECTED_BRAND_SOURCE_ALIASES])])).flatMap(r=>r.rows);
  const missing=expected.filter(r=>!indexed.has(JSON.stringify([r.provider,r.merchant_key,r.product_id]))).length;
  phase="BUILD_BATCH";
  const reports=sources.map((s,i)=>{
   const origin=i===0?"awin-preview":"rakuten-preview";
   const eligible=new Set(s.offers.filter(o=>Boolean(findSelectedBrandFromField(o.brand))).map(identity));
   const observations=s.observations.filter(o=>eligible.has(identity(o)));
   const manifestSha=createHash("sha256").update(JSON.stringify([origin,observedAt,observations])).digest("hex");
   return {origin,sourceRows:s.sourceRows,rejected:s.rejected,rejectedReferences:s.rejectedReferences,batch:buildPriceBatch({manifestSha,observedAt,rows:observations})};
  });
  phase="CONNECT_HISTORY";const client=await history.connect();
  try{
   phase="VERIFY_DESTINATION";await client.query("BEGIN");
   const id=(await client.query("SELECT current_user AS role,current_database() AS db,rolsuper FROM pg_roles WHERE rolname=current_user")).rows[0];
   if(id?.role!=="uppulse_history_writer"||id?.db!=="uppulse_price_history"||id?.rolsuper!==false)throw Error("PRICE_HISTORY_DESTINATION_IDENTITY");
   const persisted=[];
   for(const r of reports){
    phase=r.origin==="awin-preview"?"APPEND_AWIN":"APPEND_RAKUTEN";
    const result=await appendPriceBatch({query:(sql,params)=>client.query(sql,params)},r.batch);
    persisted.push({origin:r.origin,sourceRows:r.sourceRows,rejected:r.rejected,rejectedReferences:r.rejectedReferences,observations:r.batch.rows.length,...result});
   }
   // Do not hide a previously eligible product. History may still be
   // captured even if model coverage is incomplete.
   phase="PERSIST_INDEX";
   const modelIndex=missing===0?await persistModelIndex({query:(sql,params)=>client.query(sql,params)},sourceSha,observedAt,index):null;
   phase="COMMIT_HISTORY";await client.query("COMMIT");
   console.log(JSON.stringify({status:"PRIVATE_HISTORY_CAPTURED",observedAt,persisted,modelIndex,expectedProducts:expected.length,missingProducts:missing,verifiedMemberships:memberships.size,candidateValidation,sourceDbWrites:0,published:0}));
  }catch(error){await client.query("ROLLBACK");throw error}finally{client.release()}
 }finally{await Promise.all([awin.end(),net.end(),history.end()])}
}
main().catch(error=>{console.error(JSON.stringify(safeFailure(error)));process.exitCode=1});
