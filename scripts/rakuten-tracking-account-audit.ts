import pg from "pg";
import {checkNetshoesAccount,NETSHOES_DASHBOARD_PRODUCT_LINK_ID} from "../server/integrations/rakuten/trackingAccount";
async function main(){
 const url=new URL(process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL??"");
 if(url.protocol!=="postgresql:"||url.hostname!=="127.0.0.1"||url.port!=="5437"||url.pathname!=="/uppulse_rakuten_catalog_preview"||url.username!=="uppulse_rakuten_preview_writer")throw Error("TRACKING_AUDIT_SCOPE");
 const pool=new pg.Pool({connectionString:url.href,max:1,options:"-c default_transaction_read_only=on -c statement_timeout=30000"});
 const db=await pool.connect();
 try{
  await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  let rows=0,matched=0,invalid=0,mismatched=0,dashboardProductLinkRows=0,last="";
  for(;;){
   const q=await db.query(`SELECT c.product_id,o.affiliate_url FROM catalog_search_products c
    JOIN commerce_merchants m ON m.id=c.merchant_id
    JOIN commerce_providers p ON p.id=c.provider_id
    JOIN offers o ON o.id=c.representative_offer_id AND o.product_id=c.product_id AND o.merchant_id=c.merchant_id AND o.provider_id=c.provider_id
    WHERE m.external_merchant_id='43984' AND p.code='rakuten' AND c.product_id>$1
    ORDER BY c.product_id LIMIT 1000`,[last]);
   if(!q.rows.length)break;
   for(const row of q.rows){
    if(typeof row.product_id!=="string"||row.product_id===last||++rows>74284)throw Error("TRACKING_AUDIT_COUNT");
    last=row.product_id;
    const evidence=checkNetshoesAccount(row.affiliate_url);
    if(!evidence.structureValid){invalid++;continue}
    if(!evidence.accountMatches){mismatched++;continue}
    matched++;
    if(new URL(row.affiliate_url).searchParams.get("offerid")?.split(".")[1]===NETSHOES_DASHBOARD_PRODUCT_LINK_ID)dashboardProductLinkRows++;
   }
  }
  if(rows!==74284||matched+invalid+mismatched!==rows)throw Error("TRACKING_AUDIT_COUNT");
  await db.query("ROLLBACK");
  console.log(JSON.stringify({status:"NETSHOES_TRACKING_ACCOUNT_AUDITED",rows,matched,invalid,mismatched,dashboardProductLinkRows,affiliateAccountVerified:matched===rows,redirectVerified:false,commissionVerified:false,dbWrites:0,published:0}));
 }finally{db.release();await pool.end()}
}
main().catch(()=>{console.error("NETSHOES_TRACKING_ACCOUNT_AUDIT_BLOCKED");process.exitCode=1});
