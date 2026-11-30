/**
 * Read-only audit of AWIN feed names already stored in the verified homologation clone.
 * No arbitrary SQL, no CSV download, no catalog changes, and no raw titles in output.
 */
import pg from "pg";
import {pathToFileURL} from "node:url";
import {ProductKnowledgeShadow} from "../shared/product-knowledge/shadow";

const SQL = Object.freeze({
  merchants: [
    "SELECT m.id, m.external_merchant_id \"externalId\", m.name",
    "FROM commerce_merchants m JOIN commerce_providers p ON p.id=m.provider_id",
    "WHERE p.code='awin' AND EXISTS (",
    "SELECT 1 FROM commerce_raw_feed_items r",
    "WHERE r.merchant_id=m.id AND r.provider_id=m.provider_id)",
    "ORDER BY m.external_merchant_id LIMIT 12"
  ].join(" "),
  rows: [
    "SELECT COALESCE(NULLIF(btrim(r.raw_payload->>'product_name'),''),",
    "NULLIF(btrim(r.raw_payload->>'product_title'),''),'') \"productName\",",
    "NULLIF(btrim(r.raw_payload->>'brand_name'),'') \"sourceBrand\"",
    "FROM commerce_raw_feed_items r WHERE r.merchant_id=$1",
    "ORDER BY r.id LIMIT $2"
  ].join(" "),
});
export type ReadOnlyClient={
  query(sql:string,values?:unknown[]):Promise<{rows:any[]}>;
  release?():void;
};
export type AuditSummary={
  mode:"READ_ONLY_RAW_FEED_SHADOW";
  status:"AUDIT_COMPLETE";
  source:"commerce_raw_feed_items";
  sampledMerchants:number;
  inspected:number;
  maxRowsPerMerchant:number;
  merchants:Array<{
    merchant:string;
    externalId:string;
    scanned:number;
    statuses:ReturnType<ProductKnowledgeShadow["report"]>["statuses"];
    topUnreviewedTerms:Array<{value:string;count:number}>;
    topWarnings:Array<{value:string;count:number}>;
  }>;
  totalStatuses:ReturnType<ProductKnowledgeShadow["report"]>["statuses"];
  sampleOnly:true;
  masterWrites:0;
  offerWrites:0;
  published:0;
  caveats:string[];
};
const SAFE_MAX=1200;
const REASONS=[
  "Contagens representam amostras de registros brutos armazenados, nao todo o inventario.",
  "Termos sugeridos nao sao aliases aprovados nem equivalencia de produtos.",
  "Nao ha classificacao de qualidade ou vinculacao ao Produto Mestre nesta auditoria.",
];
const validDb=(value:string)=>{
  try{
    const url=new URL(value);
    return url.protocol==="postgresql:" && url.hostname==="127.0.0.1" &&
      url.port==="5436" && url.pathname==="/uppulse_catalog" &&
      !url.searchParams.has("host");
  }catch{return false;}
};
export async function auditRawFeedNames(client:ReadOnlyClient,limit=SAFE_MAX):Promise<AuditSummary>{
  if(!Number.isSafeInteger(limit)||limit<1||limit>SAFE_MAX)throw Error("AUDIT_ROW_LIMIT_INVALID");
  let begun=false;
  try{
    await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    begun=true;
    const check=await client.query("SHOW transaction_read_only");
    if(check.rows[0]?.transaction_read_only!=="on")throw Error("AUDIT_READ_ONLY_UNVERIFIED");
    await client.query("SET LOCAL statement_timeout = '15s'");
    const merchants=(await client.query(SQL.merchants)).rows;
    if(!Array.isArray(merchants)||merchants.length===0)throw Error("AUDIT_NO_AWIN_SOURCE");
    const totals=new ProductKnowledgeShadow();
    const reports:AuditSummary["merchants"]=[];
    let inspected=0;
    for(const item of merchants){
      const merchantId=String(item.id);
      const merchant=String(item.name||"");
      const externalId=String(item.externalId||"");
      if(!/^[a-z0-9-]{1,40}$/i.test(merchantId)||
         !/^\d{2,12}$/.test(externalId))throw Error("AUDIT_MERCHANT_ROW_INVALID");
      const result=await client.query(SQL.rows,[merchantId,limit]);
      if(!Array.isArray(result.rows)||result.rows.length>limit)
        throw Error("AUDIT_SOURCE_LIMIT_INVALID");
      const partial=new ProductKnowledgeShadow();
      for(const row of result.rows){
        const name=typeof row.productName==="string"?row.productName:"";
        const brand=typeof row.sourceBrand==="string"?row.sourceBrand:null;
        const source="awin:"+externalId;
        const record={productName:name,sourceBrand:brand,source};
        partial.add(record);
        totals.add(record);
        inspected++;
      }
      const metrics=partial.report();
      reports.push({
        merchant:merchant.slice(0,60),externalId,scanned:metrics.scanned,
        statuses:metrics.statuses,
        topUnreviewedTerms:metrics.unreviewedTokenHypotheses.slice(0,8),
        topWarnings:metrics.warnings.slice(0,8),
      });
    }
    await client.query("ROLLBACK");
    begun=false;
    return {
      mode:"READ_ONLY_RAW_FEED_SHADOW",status:"AUDIT_COMPLETE",
      source:"commerce_raw_feed_items",
      sampledMerchants:reports.length,inspected,maxRowsPerMerchant:limit,
      merchants:reports,totalStatuses:totals.report().statuses,
      sampleOnly:true,masterWrites:0,offerWrites:0,published:0,
      caveats:REASONS,
    };
  }finally{
    if(begun){
      try{await client.query("ROLLBACK");}catch{ /* Preserve original exception. */ }
    }
    client.release?.();
  }
}
export async function main(env:NodeJS.ProcessEnv=process.env){
  if(env.UPPULSE_KNOWLEDGE_SHADOW_READ_ONLY!=="1" ||
     !env.AWIN_CATALOG_ADMIN_DATABASE_URL ||
     !validDb(env.AWIN_CATALOG_ADMIN_DATABASE_URL))
    throw Error("AUDIT_VERIFIED_CLONE_REQUIRED");
  const client=new pg.Client({
    connectionString:env.AWIN_CATALOG_ADMIN_DATABASE_URL,
    connectionTimeoutMillis:10_000,query_timeout:20_000,
    application_name:"uppulse-name-shadow-read-only",
  });
  await client.connect();
  try{
    const report=await auditRawFeedNames(client,SAFE_MAX);
    process.stdout.write(JSON.stringify(report)+"\n");
  }finally{await client.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(error=>{
    const code=error instanceof Error && /^[A-Z][A-Z0-9_]{3,80}$/.test(error.message)
      ? error.message:"AUDIT_READ_ONLY_FAILED";
    process.stderr.write("UPPULSE_NAME_SHADOW_BLOCKED: "+code+"\n");
    process.exitCode=1;
  });
}
