import pg from "pg";
import {canonicalGtin} from "../server/integrations/rakuten/reconcile";
import {parseProductIdentity} from "../shared/product-identity/parser";
import {matchProductIdentities} from "../shared/product-identity/matcher";
import {readMaster} from "../server/productIdentity/reader";
import {findSelectedBrandFromField} from "../shared/product-knowledge/brand-policy";
async function main(){
 const a=new URL(process.env.AWIN_CURATOR_DATABASE_URL??""),b=new URL(process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL??"");
 if(a.hostname!=="127.0.0.1"||a.port!=="5436"||a.pathname!=="/uppulse_catalog"||b.hostname!=="127.0.0.1"||b.port!=="5437"||b.pathname!=="/uppulse_rakuten_catalog_preview"||b.username!=="uppulse_rakuten_preview_writer")throw Error("MASTER_REVIEW_SCOPE");
 const pool=(u:URL)=>new pg.Pool({connectionString:u.toString(),max:1,options:"-c default_transaction_read_only=on -c statement_timeout=30000"});
 const current=pool(a),net=pool(b);
 try{
  const rows=(await net.query(`SELECT v.product_id,v.gtin,c.product_name,c.brand_raw,
  v.attributes->'masterLinkSuggestions' suggestions FROM product_variants v
  JOIN catalog_search_products c ON c.product_id=v.product_id AND c.merchant_id=v.merchant_id AND c.provider_id=v.provider_id
  WHERE jsonb_typeof(v.attributes->'masterLinkSuggestions')='array'
  AND jsonb_array_length(v.attributes->'masterLinkSuggestions')>0
  ORDER BY v.id`)).rows;
  let pairs=0,missing=0,conflict=0,modelReview=0,currentMasterReview=0;
  const masters=new Map<string,boolean>();
  const targets=new Map<string,any>();
  for(const row of rows){
   const source=parseProductIdentity({name:row.product_name,brand:row.brand_raw});
   const brand=findSelectedBrandFromField(row.brand_raw)?.canonical;
   for(const suggestion of row.suggestions){
    pairs++;
    if(!suggestion||![suggestion.variantId,suggestion.productId,suggestion.merchantId].every(x=>typeof x==="string"&&x.length>0&&x.length<150)){conflict++;continue}
    const key=JSON.stringify([suggestion.variantId,suggestion.productId,suggestion.merchantId]);
    if(!targets.has(key)){
     const ref=await current.query(`SELECT v.gtin,v.ean,v.upc,c.product_name,c.brand_raw
      FROM product_variants v JOIN catalog_search_products c ON c.product_id=v.product_id AND c.merchant_id=v.merchant_id AND c.provider_id=v.provider_id
      WHERE v.id=$1 AND v.product_id=$2 AND v.merchant_id=$3 AND v.active AND c.available AND c.catalog_state='CATALOG_ELIGIBLE' AND c.universe='SNEAKER_CONFIRMED'`,
      [suggestion.variantId,suggestion.productId,suggestion.merchantId]);
     targets.set(key,ref.rows.length===1?ref.rows[0]:null);
    }
    const target=targets.get(key);if(!target){missing++;continue}
    const gtin=canonicalGtin(row.gtin),targetGtins=[target.gtin,target.ean,target.upc].map(canonicalGtin).filter(Boolean);
    if(!brand||brand!==findSelectedBrandFromField(target.brand_raw)?.canonical||!gtin||!targetGtins.includes(gtin)||
      matchProductIdentities(source,parseProductIdentity({name:target.product_name,brand:target.brand_raw})).masterDecision!=="AUTO_MATCH"){conflict++;continue}
    if(!masters.has(suggestion.productId))masters.set(suggestion.productId,Boolean(await readMaster(current,suggestion.productId)));
    if(masters.get(suggestion.productId))currentMasterReview++;else modelReview++;
   }
  }
  console.log(JSON.stringify({status:"MASTER_REVIEW_READY",netshoesWithSuggestions:rows.length,pairs,missing,conflict,modelReview,currentMasterReview,masterWrites:0,published:0,variantEquivalenceVerified:0}));
 }finally{await Promise.all([current.end(),net.end()])}
}
main().catch(()=>{console.error("MASTER_REVIEW_BLOCKED");process.exitCode=1});
