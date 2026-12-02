import {Router} from "express";
import pg from "pg";
import {compilerV2PreviewAllowed,type CompilerV2ReadClient} from "./compilerV2Homolog";
import {discoverV3,COMPILER_V3_VERSION} from "../../shared/product-knowledge/compilerV3";

export const V3_PROJECTION_SQL="SELECT c.product_name AS name,c.brand_raw AS brand,COALESCE(m.name,'SEM LOJA') AS merchant,c.universe,c.style,c.activities,c.normalized_sizes AS sizes,c.normalized_colors AS colors FROM catalog_search_products c LEFT JOIN commerce_merchants m ON m.id=c.merchant_id ORDER BY c.id";
export async function auditCompilerV3(client:CompilerV2ReadClient){
 let begun=false;
 try{
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");begun=true;
  if((await client.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only!=="on")throw Error("V3_READ_ONLY_REQUIRED");
  const count=Number((await client.query("SELECT count(*)::text AS total FROM catalog_search_products")).rows[0]?.total);
  if(!Number.isSafeInteger(count)||count<0)throw Error("V3_INVALID_COUNT");
  await client.query("DECLARE v3_catalog NO SCROLL CURSOR FOR "+V3_PROJECTION_SQL);
  const summary={inspected:0,eligible:0,excluded:0,review:0,v1:0,v2:0,v3:0};
  const reasons=new Map<string,number>(),brands=new Map<string,number>(),sports=new Map<string,number>(),merchants=new Map<string,number>();
  const candidates=new Map<string,{name:string;brand:string;records:number;merchants:Set<string>;sports:Set<string>}>();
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
      summary.v3++;
      const key=r.proposal.toLowerCase();
      const c=candidates.get(key)??{name:r.proposal,brand:r.brand??"",records:0,merchants:new Set<string>(),sports:new Set<string>()};
      c.records++;c.merchants.add(r.merchant);r.sports.forEach(s=>c.sports.add(s));candidates.set(key,c);
     }
    }
    if(cases.length<200)cases.push(r);
   }
  }
  if(summary.inspected!==count)throw Error("V3_COUNT_MISMATCH");
  const outside=Number((await client.query("SELECT count(*)::text AS total FROM products p WHERE NOT EXISTS (SELECT 1 FROM catalog_search_products c WHERE c.product_id=p.id)")).rows[0]?.total);
  if(!Number.isSafeInteger(outside)||outside<0)throw Error("V3_INVALID_OUTSIDE_COUNT");
  await client.query("ROLLBACK");begun=false;
  const groups=(m:Map<string,number>)=>[...m].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  return {mode:"READ_ONLY_V3_PROJECTION" as const,version:COMPILER_V3_VERSION,summary,projectionTotal:count,projectionComplete:true,outsideProjectionProducts:outside,outsideProjectionInspected:false,caseSampleTruncated:summary.inspected>cases.length,cases,reasons:groups(reasons),brands:groups(brands),sports:groups(sports),merchants:groups(merchants),candidates:[...candidates.values()].map(c=>({...c,merchants:[...c.merchants].sort(),sports:[...c.sports].sort(),approval:"UNREVIEWED"})).sort((a,b)=>b.records-a.records||a.name.localeCompare(b.name)),approvedFamilies:0,precisionMeasured:false,masterWrites:0,offerWrites:0,merged:0,published:0};
 }finally{if(begun){try{await client.query("ROLLBACK")}catch{}}client.release?.();}
}
export function createCompilerV3HomologRouter(env:NodeJS.ProcessEnv=process.env){
 const router=Router();let pool:pg.Pool|undefined;let busy=false;
 router.get("/",async(_req,res)=>{
  if(!compilerV2PreviewAllowed(env))return res.status(404).json({code:"V3_HOMOLOG_ONLY"});
  if(!env.AWIN_CURATOR_DATABASE_URL)return res.status(503).json({code:"V3_DATABASE_NOT_CONFIGURED"});
  if(busy)return res.status(409).json({code:"V3_AUDIT_BUSY"});
  busy=true;res.setHeader("Cache-Control","no-store");
  try{
   pool??=new pg.Pool({connectionString:env.AWIN_CURATOR_DATABASE_URL,max:1,connectionTimeoutMillis:5000,statement_timeout:30000,options:"-c default_transaction_read_only=on"});
   return res.json(await auditCompilerV3(await pool.connect()));
  }catch{return res.status(503).json({code:"V3_AUDIT_UNAVAILABLE"});}
  finally{busy=false;}
 });
 return router;
}
