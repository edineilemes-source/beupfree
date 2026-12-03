/**
 * Isolated compiler V2 homologation over existing eligible commercial catalog.
 * GET only, 5015 only, PostgreSQL transaction READ ONLY, no persistent changes.
 * No ingestion, no Master merging, no identity-promotion side effects.
 */
import {Router} from "express";
import pg from "pg";
import {compileProductNameV2,COMPILER_V2_VERSION} from "../../shared/product-knowledge/compilerV2";
import {compileProductName} from "../../shared/product-knowledge/compiler";

export const COMPILER_V2_ELIGIBLE_SQL= [
  "WITH per_merchant AS (",
  "SELECT c.product_name AS name,c.brand_raw AS brand,m.name AS merchant,",
  "row_number() OVER (PARTITION BY c.merchant_id ORDER BY c.product_id) AS rn",
  "FROM catalog_search_products c",
  "JOIN commerce_merchants m ON m.id=c.merchant_id",
  "WHERE c.universe='SNEAKER_CONFIRMED'",
  "AND c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true",
  "AND c.product_name IS NOT NULL AND length(trim(c.product_name))>0",
  ") SELECT name,brand,merchant FROM per_merchant",
  "WHERE rn<=24 ORDER BY merchant,name LIMIT $1",
].join(" ");

export interface CompilerV2ReadClient{
  query(sql:string,params?:unknown[]):Promise<{rows:any[]}>;
  release?():void;
}
export function compilerV2PreviewAllowed(env:NodeJS.ProcessEnv=process.env){
  return env.NODE_ENV==="development"&&env.PORT==="5015"&&
    env.UPPULSE_DISABLE_EXTERNAL_JOBS==="true"&&
    env.UPPULSE_PUBLIC_CATALOG_SOURCE==="operational"&&
    env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY==="true"&&
    /^[0-9a-f]{40}$/.test(env.UPPULSE_PREVIEW_SOURCE_SHA??"");
}
export async function auditEligibleCompilerV2(client:CompilerV2ReadClient,limit=80){
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("COMPILER_V2_LIMIT_INVALID");
  let begun=false;
  try{
    await client.query("BEGIN READ ONLY");begun=true;
    const safety=await client.query("SHOW transaction_read_only");
    if(safety.rows[0]?.transaction_read_only!=="on")
      throw Error("COMPILER_V2_READ_ONLY_REQUIRED");
    const {rows}=await client.query(COMPILER_V2_ELIGIBLE_SQL,[limit+1]);
    if(!Array.isArray(rows))throw Error("COMPILER_V2_INVALID_ROWS");
    const truncated=rows.length>limit;
    const selection=rows.slice(0,limit);
    const cases=selection.map((row:any)=>{
      const original=String(row.name??"").slice(0,350);
      const brand=String(row.brand??"").slice(0,100)||null;
      const merchant=String(row.merchant??"").slice(0,100);
      const v1=compileProductName(original,brand);
      const v2=compileProductNameV2(original,brand);
      return {
        original,brand,merchant,
        v1Label:v1.canonicalName,
        v2Label:v2.canonicalName,
        suggestedDisplay:v2.safeLabel,
        v1Status:v1.status,v2Status:v2.status,
        decision:v2.decision,reason:v2.reason,
        family:v2.family,generation:v2.generation,
        differs:v2.canonicalName!==v1.canonicalName,
      };
    });
    const summary={
      inspected:cases.length,
      merchants:[...new Set(cases.map(c=>c.merchant))].sort(),
      proposed:cases.filter(c=>c.decision==="PROPOSE_LABEL_ONLY").length,
      changed:cases.filter(c=>c.decision==="PROPOSE_LABEL_ONLY"&&c.differs).length,
      toReview:cases.filter(c=>c.decision==="REVIEW_REQUIRED").length,
      keptOriginal:cases.filter(c=>c.decision==="KEEP_SOURCE").length,
    };
    await client.query("ROLLBACK");begun=false;
    return {
      mode:"READ_ONLY_ELIGIBLE_CATALOG_V2" as const,
      compilerVersion:COMPILER_V2_VERSION,
      sampleOnly:true as const,truncated,requestedLimit:limit,
      filters:["SNEAKER_CONFIRMED","CATALOG_ELIGIBLE","available=true"],
      summary,cases,
      masterWrites:0 as const,offerWrites:0 as const,merged:0 as const,published:0 as const,
      proofOfSameProduct:false as const,
      notice:"Nomes candidatos em uma amostra de tênis elegíveis; sem alterações no catálogo ou Produto Mestre.",
    };
  }finally{
    if(begun){try{await client.query("ROLLBACK")}catch{}}
    client.release?.();
  }
}
export function createCompilerV2HomologRouter(env:NodeJS.ProcessEnv=process.env){
  const router=Router();let pool:pg.Pool|undefined;
  router.get("/",async(req,res)=>{
    if(!compilerV2PreviewAllowed(env))return res.status(404).json({code:"V2_HOMOLOG_ONLY"});
    const limitRaw=req.query.limit;
    const limit=limitRaw===undefined?80:(typeof limitRaw==="string"&&/^\d{1,3}$/.test(limitRaw)?Number(limitRaw):NaN);
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)return res.status(400).json({code:"COMPILER_V2_LIMIT_INVALID"});
    if(!env.AWIN_CURATOR_DATABASE_URL)return res.status(503).json({code:"V2_CATALOG_DATABASE_NOT_CONFIGURED"});
    res.setHeader("Cache-Control","no-store");
    try{
      pool??=new pg.Pool({
        connectionString:env.AWIN_CURATOR_DATABASE_URL,
        max:2,connectionTimeoutMillis:5000,statement_timeout:8000,
        options:"-c default_transaction_read_only=on"
      });
      const client=await pool.connect();
      return res.json(await auditEligibleCompilerV2(client,limit));
    }catch(e){
      // Fail closed; never send SQL, source records or connection secrets to browsers.
      console.error("Compiler V2 preview blocked",
        e instanceof Error&&/^COMPILER_V2_[A-Z_]+$/.test(e.message)?e.message:"V2_QUERY_FAILED");
      return res.status(503).json({code:"COMPILER_V2_PREVIEW_UNAVAILABLE"});
    }
  });
  return router;
}
