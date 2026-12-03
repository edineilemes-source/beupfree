import {Router} from "express";
import {setImmediate as yieldToServer} from "node:timers/promises";
import {createV3AuditJobs,type V3Progress} from "./compilerV3AuditJob";
import {createCommercialAuditV3} from "./compilerV3CommercialAudit";
import pg from "pg";
import {compilerV2PreviewAllowed,type CompilerV2ReadClient} from "./compilerV2Homolog";
import {discoverV3,reviewExpressionV3,COMPILER_V3_VERSION,type V3Input} from "../../shared/product-knowledge/compilerV3";

import {classifyProductTaxonomy} from "../integrations/awin/productTaxonomy";
import {REVIEWED_MODELS_V3,REVIEWED_CASUAL_MODELS_V3} from "../../shared/product-knowledge/reviewedModelsV3";
export const V3_OUTSIDE_SQL="SELECT p.main_name AS name,b.name AS brand,cat.name AS category,p.usage_type,concat_ws(' ',p.short_description,p.detailed_description) AS description FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories cat ON cat.id=p.main_category_id WHERE NOT EXISTS (SELECT 1 FROM catalog_search_products c WHERE c.product_id=p.id) ORDER BY p.id";
// All stored AWIN source rows, including records not linked to Master. No raw payload exported.
export const V3_RAW_SQL="SELECT r.raw_payload AS payload,f.external_feed_id AS feed_id,COALESCE(m.name,'SEM LOJA') AS merchant FROM commerce_raw_feed_items r JOIN commerce_feeds f ON f.id=r.feed_id JOIN commerce_providers p ON p.id=r.provider_id LEFT JOIN commerce_merchants m ON m.id=r.merchant_id WHERE p.code='awin' ORDER BY r.id";
export const V3_PROJECTION_SQL="SELECT c.product_name AS name,c.brand_raw AS brand,COALESCE(m.name,'SEM LOJA') AS merchant,c.universe,c.style,c.activities,c.normalized_sizes AS sizes,c.normalized_colors AS colors FROM catalog_search_products c LEFT JOIN commerce_merchants m ON m.id=c.merchant_id ORDER BY c.id";
export async function auditCompilerV3(client:CompilerV2ReadClient,onProgress:(p:V3Progress)=>void=()=>{}){
 let begun=false;
 try{
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");begun=true;
  if((await client.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only!=="on")throw Error("V3_READ_ONLY_REQUIRED");
  const count=Number((await client.query("SELECT count(*)::text AS total FROM catalog_search_products")).rows[0]?.total);
  if(!Number.isSafeInteger(count)||count<0)throw Error("V3_INVALID_COUNT");
  onProgress({phase:"projection",processed:0,total:count});
  await client.query("DECLARE v3_catalog NO SCROLL CURSOR FOR "+V3_PROJECTION_SQL);
  const summary={inspected:0,eligible:0,excluded:0,review:0,v1:0,v2:0,v3:0,reviewed:0};
  const reasons=new Map<string,number>(),brands=new Map<string,number>(),sports=new Map<string,number>(),merchants=new Map<string,number>();
  const candidates=new Map<string,{name:string;brand:string;records:number;merchants:Set<string>;sports:Set<string>;reviewedRecords:number}>();
  const cases:ReturnType<typeof discoverV3>[]=[];
  const inc=(map:Map<string,number>,key:string)=>map.set(key,(map.get(key)??0)+1);
  for(;;){
   const {rows}=await client.query("FETCH FORWARD 500 FROM v3_catalog");
   if(!rows.length)break;
   for(const row of rows){
    const r=discoverV3({name:String(row.name??""),brand:row.brand??null,merchant:String(row.merchant??""),universe:String(row.universe??""),style:String(row.style??""),activities:Array.isArray(row.activities)?row.activities:[],sizes:Array.isArray(row.sizes)?row.sizes:[],colors:Array.isArray(row.colors)?row.colors:[]});
    summary.inspected++;inc(reasons,r.reason);inc(merchants,r.merchant);
    if(r.decision==="EXCLUDED")summary.excluded++;
    else if(r.decision==="REVIEW")summary.review++;
    else{
     summary.eligible++;inc(brands,r.brand??"");r.sports.forEach(s=>inc(sports,s));
     if(r.v1Label)summary.v1++;if(r.v2Label)summary.v2++;
     if(r.proposal){
      summary.v3++;if(r.reviewedModel)summary.reviewed++;
      const key=r.proposal.toLowerCase();
      const c=candidates.get(key)??{name:r.proposal,brand:r.brand??"",records:0,merchants:new Set<string>(),sports:new Set<string>(),reviewedRecords:0};
      c.records++;if(r.reviewedModel)c.reviewedRecords++;c.merchants.add(r.merchant);r.sports.forEach(s=>c.sports.add(s));candidates.set(key,c);
     }
    }
    if(cases.length<200)cases.push(r);
   }
   onProgress({phase:"projection",processed:summary.inspected,total:count});
   await yieldToServer();
  }
  if(summary.inspected!==count)throw Error("V3_COUNT_MISMATCH");
  const outside=Number((await client.query("SELECT count(*)::text AS total FROM products p WHERE NOT EXISTS (SELECT 1 FROM catalog_search_products c WHERE c.product_id=p.id)")).rows[0]?.total);
  if(!Number.isSafeInteger(outside)||outside<0)throw Error("V3_INVALID_OUTSIDE_COUNT");
  onProgress({phase:"outside",processed:0,total:outside});
  await client.query("DECLARE v3_outside NO SCROLL CURSOR FOR "+V3_OUTSIDE_SQL);
  const outsideSummary={inspected:0,eligible:0,excluded:0,review:0,proposals:0,reviewed:0};
  const outsideReasons=new Map<string,number>();
  const outsideCases:ReturnType<typeof discoverV3>[]=[];
  const outsideCandidates=new Map<string,number>();
  for(;;){
   const {rows}=await client.query("FETCH FORWARD 500 FROM v3_outside");
   if(!rows.length)break;
   for(const row of rows){
    const taxonomy=classifyProductTaxonomy({name:row.name,brand:row.brand,merchantCategory:row.category,productType:row.usage_type,description:row.description});
    const r=discoverV3({name:String(row.name??""),brand:row.brand??null,merchant:"FORA_DA_PROJECAO",universe:taxonomy.universe,style:taxonomy.style,activities:taxonomy.activities});
    outsideSummary.inspected++;inc(outsideReasons,r.reason);
    if(r.decision==="ELIGIBLE")outsideSummary.eligible++;
    else if(r.decision==="EXCLUDED")outsideSummary.excluded++;
    else outsideSummary.review++;
    if(r.proposal){outsideSummary.proposals++;inc(outsideCandidates,r.proposal);}
    if(r.reviewedModel)outsideSummary.reviewed++;
    if(outsideCases.length<200)outsideCases.push(r);
   }
   onProgress({phase:"outside",processed:outsideSummary.inspected,total:outside});
   await yieldToServer();
  }
  if(outsideSummary.inspected!==outside)throw Error("V3_OUTSIDE_COUNT_MISMATCH");
  const rawTotal=Number((await client.query("SELECT count(*)::text AS total FROM commerce_raw_feed_items r JOIN commerce_providers p ON p.id=r.provider_id WHERE p.code='awin'")).rows[0]?.total);
  if(!Number.isSafeInteger(rawTotal)||rawTotal<0)throw Error("V3_INVALID_RAW_COUNT");
  onProgress({phase:"raw",processed:0,total:rawTotal});
  await client.query("DECLARE v3_raw NO SCROLL CURSOR FOR "+V3_RAW_SQL);
  const commercial=createCommercialAuditV3();
  const rawSummary={inspected:0,eligible:0,excluded:0,review:0,proposals:0,reviewed:0};
  const rawReasons=new Map<string,number>(),rawMerchants=new Map<string,number>(),rawBrands=new Map<string,number>(),rawSports=new Map<string,number>();
  const rawByMerchant=new Map<string,{merchant:string;inspected:number;eligible:number;excluded:number;review:number;reviewed:number}>();
  const research=new Map<string,{name:string;brand:string;records:number;merchants:Set<string>;reasons:Set<string>}>();
  const rawModels=new Map<string,{name:string;records:number;merchants:Set<string>;reviewedRecords:number}>();
  for(;;){
   const {rows}=await client.query("FETCH FORWARD 500 FROM v3_raw");
   if(!rows.length)break;
   for(const row of rows){
    commercial.add(row.payload,String(row.feed_id??""),String(row.merchant??"SEM LOJA"));
    const p=row.payload??{};
    const name=String(p.product_name||p.product_title||"");
    const brand=typeof p.brand_name==="string"?p.brand_name:null;
    const taxonomy=classifyProductTaxonomy({name,brand,merchantCategory:p.merchant_category,categoryPath:p.merchant_category_path,secondCategory:p.merchant_product_second_category,thirdCategory:p.merchant_product_third_category,productType:p.product_type,fashionCategory:p.fashion_category,description:p.description||p.product_short_description});
    const input:V3Input={name,brand,merchant:String(row.merchant??""),universe:taxonomy.universe,style:taxonomy.style,activities:taxonomy.activities,sizes:p.size?[String(p.size)]:[],colors:p.colour?[String(p.colour)]:[]};
    const r=discoverV3(input);
    const m=rawByMerchant.get(r.merchant)??{merchant:r.merchant,inspected:0,eligible:0,excluded:0,review:0,reviewed:0};
    m.inspected++;m[r.decision==="ELIGIBLE"?"eligible":r.decision==="EXCLUDED"?"excluded":"review"]++;
    if(r.reviewedModel)m.reviewed++;rawByMerchant.set(r.merchant,m);
    const lead=reviewExpressionV3(input,r);
    if(lead&&r.brand){
     const key=lead.toLowerCase(), item=research.get(key)??{name:lead,brand:r.brand,records:0,merchants:new Set<string>(),reasons:new Set<string>()};
     item.records++;item.merchants.add(r.merchant);item.reasons.add(r.reason);research.set(key,item);
    }
    if(r.proposal){
     const key=r.proposal.toLowerCase(), item=rawModels.get(key)??{name:r.proposal,records:0,merchants:new Set<string>(),reviewedRecords:0};
     item.records++;item.merchants.add(r.merchant);if(r.reviewedModel)item.reviewedRecords++;rawModels.set(key,item);
    }
    rawSummary.inspected++;inc(rawReasons,r.reason);inc(rawMerchants,r.merchant);
    if(r.decision==="ELIGIBLE"){rawSummary.eligible++;inc(rawBrands,r.brand??"");r.sports.forEach(s=>inc(rawSports,s));}
    else if(r.decision==="EXCLUDED")rawSummary.excluded++;
    else rawSummary.review++;
    if(r.proposal)rawSummary.proposals++;
    if(r.reviewedModel)rawSummary.reviewed++;
   }
   onProgress({phase:"raw",processed:rawSummary.inspected,total:rawTotal});
   await yieldToServer();
  }
  if(rawSummary.inspected!==rawTotal)throw Error("V3_RAW_COUNT_MISMATCH");
  onProgress({phase:"finalizing",processed:rawSummary.inspected,total:rawTotal});
  await client.query("ROLLBACK");begun=false;
  const groups=(m:Map<string,number>)=>[...m].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  return {mode:"READ_ONLY_V3_PROJECTION" as const,version:COMPILER_V3_VERSION,commercialAudit:commercial.report(),rawTotal,rawComplete:true,rawSummary,rawReasons:groups(rawReasons),rawMerchants:groups(rawMerchants),rawBrands:groups(rawBrands),rawSports:groups(rawSports),rawEvidence:"STORED_AWIN_ROWS_NOT_UNIQUE_PRODUCTS_NOT_ADDITIVE",rawByMerchant:[...rawByMerchant.values()].sort((a,b)=>b.inspected-a.inspected),rawModelCandidates:[...rawModels.values()].map(c=>({...c,merchants:[...c.merchants].sort()})).sort((a,b)=>b.records-a.records||a.name.localeCompare(b.name)),rawReviewCandidates:[...research.values()].map(c=>({...c,merchants:[...c.merchants].sort(),reasons:[...c.reasons].sort()})).sort((a,b)=>b.records-a.records||a.name.localeCompare(b.name)),reviewedCasualModels:REVIEWED_CASUAL_MODELS_V3,summary,projectionTotal:count,projectionComplete:true,outsideProjectionProducts:outside,outsideProjectionInspected:true,outsideSummary,outsideReasons:groups(outsideReasons),outsideCandidates:groups(outsideCandidates),outsideCases,outsideCaseSampleTruncated:outside>outsideCases.length,outsideEvidence:"PRODUCT_MASTER_FIELDS_ONLY_NOT_RAW_FEED",reviewedModels:REVIEWED_MODELS_V3,reviewedModelCount:REVIEWED_MODELS_V3.length,caseSampleTruncated:summary.inspected>cases.length,cases,reasons:groups(reasons),brands:groups(brands),sports:groups(sports),merchants:groups(merchants),candidates:[...candidates.values()].map(c=>({...c,merchants:[...c.merchants].sort(),sports:[...c.sports].sort(),approval:c.reviewedRecords===c.records?"MODEL_EVIDENCE_VERIFIED":c.reviewedRecords?"MIXED_EVIDENCE":"UNREVIEWED"})).sort((a,b)=>b.records-a.records||a.name.localeCompare(b.name)),approvedFamilies:0,precisionMeasured:false,masterWrites:0,offerWrites:0,merged:0,published:0};
 }finally{if(begun){try{await client.query("ROLLBACK")}catch{}}client.release?.();}
}
export function createCompilerV3HomologRouter(env:NodeJS.ProcessEnv=process.env){
 const router=Router();let pool:pg.Pool|undefined;
 const jobs=createV3AuditJobs(async progress=>{
  pool??=new pg.Pool({connectionString:env.AWIN_CURATOR_DATABASE_URL,max:1,connectionTimeoutMillis:5000,statement_timeout:30000,options:"-c default_transaction_read_only=on"});
  return auditCompilerV3(await pool.connect(),progress);
 });
 router.use((_req,res,next)=>{
  res.setHeader("Cache-Control","no-store");
  if(!compilerV2PreviewAllowed(env))return res.status(404).json({code:"V3_HOMOLOG_ONLY"});
  if(!env.AWIN_CURATOR_DATABASE_URL)return res.status(503).json({code:"V3_DATABASE_NOT_CONFIGURED"});
  next();
 });
 // All requests are short. One in-memory job per preview; never write commercial data.
 router.get("/",(_req,res)=>res.json({job:jobs.status()}));
 router.post("/",(_req,res)=>res.status(202).json({job:jobs.start()}));
 router.get("/result/:id",(req,res)=>{
  const r=jobs.result(req.params.id);
  if(r.status==="missing")return res.status(404).json({code:"V3_AUDIT_EXPIRED"});
  if(r.status==="failed")return res.status(503).json({code:r.error??"V3_AUDIT_UNAVAILABLE"});
  if("result" in r)return res.json(r.result);
  return res.status(202).json({code:"V3_AUDIT_RUNNING"});
 });
 return router;
}
