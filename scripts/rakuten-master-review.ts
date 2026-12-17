import {DEMOGRAPHIC_TAXONOMY_VERSION} from "../shared/demographicTaxonomy";
import {PgCatalogSearchProjectionRepository} from "../server/catalogSearchProjection/repository";
import {checkNetshoesAccount} from "../server/integrations/rakuten/trackingAccount";
import {readVariantEvidence} from "./catalog-variant-evidence";
import {readModelPriceEvidence} from "./catalog-model-price-evidence";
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
  let referenceNotFound=0,referenceScopeMismatch=0,referenceAmbiguous=0,referenceWithoutProjection=0,referenceIneligible=0,referenceInactive=0,inactiveCorroborated=0,activeCorroborated=0,identifierConflict=0,brandConflict=0,modelConflict=0;
  const masters=new Map<string,boolean>();
  const targets=new Map<string,any>();
  for(const row of rows){
   const gtin=canonicalGtin(row.gtin);
   const source=parseProductIdentity({name:row.product_name,brand:row.brand_raw,gtin:gtin??undefined});
   const brand=findSelectedBrandFromField(row.brand_raw)?.canonical;
   for(const suggestion of row.suggestions){
    pairs++;
    if(!suggestion||![suggestion.variantId,suggestion.productId,suggestion.merchantId].every(x=>typeof x==="string"&&x.length>0&&x.length<150)){conflict++;continue}
    const key=JSON.stringify([suggestion.variantId,suggestion.productId,suggestion.merchantId]);
    if(!targets.has(key)){
     // Resolve identity first, then evaluate availability separately. Never
     // mistake an inactive variant for an absent record.
     const ref=await current.query(`SELECT v.product_id,v.merchant_id,v.active,v.gtin,v.ean,v.upc,cp.code provider_code,
      p.main_name, b.name registry_brand,c.product_name,c.brand_raw,c.product_id projection_id,
      c.available,c.catalog_state,c.universe
      FROM product_variants v JOIN products p ON p.id=v.product_id
      JOIN commerce_providers cp ON cp.id=v.provider_id LEFT JOIN brands b ON b.id=p.brand_id
      LEFT JOIN catalog_search_products c ON c.product_id=v.product_id AND c.merchant_id=v.merchant_id AND c.provider_id=v.provider_id
      WHERE v.id=$1`,[suggestion.variantId]);
     targets.set(key,ref.rows);
    }
    const refs=targets.get(key) as any[];
    if(!refs.length){missing++;referenceNotFound++;continue}
    const scoped=refs.filter(t=>t.product_id===suggestion.productId&&t.merchant_id===suggestion.merchantId&&t.provider_code==="awin");
    if(!scoped.length){missing++;referenceScopeMismatch++;continue}
    if(scoped.length!==1){conflict++;referenceAmbiguous++;continue}
    const target=scoped[0];
    if(!target.projection_id)referenceWithoutProjection++;
    const eligible=Boolean(target.projection_id&&target.available&&target.catalog_state==="CATALOG_ELIGIBLE"&&target.universe==="SNEAKER_CONFIRMED");
    if(!eligible)referenceIneligible++;
    if(!target.active)referenceInactive++;
    const targetGtins=[...new Set([target.gtin,target.ean,target.upc].map(canonicalGtin).filter(Boolean))];
    if(!gtin||targetGtins.length!==1||targetGtins[0]!==gtin){conflict++;identifierConflict++;continue}
    const registry=findSelectedBrandFromField(target.registry_brand)?.canonical;
    const projected=findSelectedBrandFromField(target.brand_raw)?.canonical;
    if(!brand||brand!==(projected??registry)||(target.registry_brand&&target.brand_raw&&(!registry||!projected||registry!==projected))){conflict++;brandConflict++;continue}
    const match=matchProductIdentities(source,parseProductIdentity({name:target.product_name?.trim()||target.main_name,brand:projected??registry,gtin}));
    if(match.masterDecision!=="AUTO_MATCH"||match.variant.conflicts.length){conflict++;modelConflict++;continue}
    if(!target.active||!eligible){inactiveCorroborated++;continue}
    activeCorroborated++;
    if(!masters.has(suggestion.productId))masters.set(suggestion.productId,Boolean(await readMaster(current,suggestion.productId)));
    if(masters.get(suggestion.productId))currentMasterReview++;else modelReview++;
   }
  }
  const variantEvidence=await readVariantEvidence(current,net);
  // Exercise the actual repository used by the detail endpoint against the
  // operator-confirmed sample, without any external HTTP request or write.
  const sample=(await net.query(`SELECT c.product_id,v.merchant_product_id sku,o.current_price price,o.affiliate_url
   FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id
   JOIN offers o ON o.id=c.representative_offer_id
   JOIN product_variants v ON v.id=o.variant_id AND v.product_id=c.product_id AND v.provider_id=c.provider_id AND v.merchant_id=c.merchant_id
   WHERE m.external_merchant_id='43984' AND m.name='Netshoes'
   AND v.merchant_product_id=ANY($1::text[]) ORDER BY v.merchant_product_id`,[Array.from({length:6},(_,i)=>"SG4-01QW-006-"+(39+i))])).rows;
  const selector=new PgCatalogSearchProjectionRepository(net,false,true,true);
  const started=performance.now();
  const options=sample.length===6?await selector.getVariantOptions(sample[0].product_id):[];
  const expected=sample.map(r=>({size:Number(r.sku.slice(-2)),price:Number(r.price)}));
  const actual=options.map(r=>({size:Number(r.normalized_sizes[0]),price:Number(r.current_price)}));
  const variantSelectorEvidence={
   sampleRows:sample.length,options:options.length,
   sizesAndPricesMatch:sample.length===6&&JSON.stringify(expected)===JSON.stringify(actual),
   linksMatch:options.length===6&&options.every((r,i)=>r.affiliate_url===sample[i].affiliate_url&&checkNetshoesAccount(r.affiliate_url).accountMatches),
   ms:Math.round(performance.now()-started),dbWrites:0,externalClicks:0
  };
  // Actual PostgreSQL reproduction of the four selected UI filters.
  const filter={externalMerchantId:"43984",merchants:["Netshoes"],selectedBrandsOnly:true,brands:["Nike"],genders:["FEMININO" as const],demographicVersion:DEMOGRAPHIC_TAXONOMY_VERSION,available:true,sizes:[37]};
  const filterStart=performance.now();
  const filtered=await selector.listProducts({...filter,page:1,pageSize:21,sort:"discount-desc"});
  const filteredTotal=await selector.countProducts(filter);
  const filteredFacets=await selector.getFacets(filter);
  const sizes=Array.isArray(filteredFacets.sizes)?filteredFacets.sizes as {value:string;count:number}[]:[];
  const size37=sizes.find(x=>Number(x.value)===37)?.count??0;
  const allRowsMatch=filtered.every(r=>r.merchant_name==="Netshoes"&&r.gender_normalized==="FEMININO"&&findSelectedBrandFromField(String(r.brand_raw))?.canonical==="Nike"&&Array.isArray(r.normalized_sizes)&&r.normalized_sizes.some((x:unknown)=>Number(x)===37));
  const sizeFilterEvidence={total:filteredTotal,firstPage:filtered.length,facet37:size37,allRowsMatch,ms:Math.round(performance.now()-filterStart),dbWrites:0};
  if(!allRowsMatch||filtered.length!==Math.min(21,filteredTotal)||size37!==filteredTotal)throw Error("NETSHOES_SIZE_FILTER_MISMATCH");
  const modelPriceEvidence=await readModelPriceEvidence(current,net);
  console.log(JSON.stringify({variantEvidence,variantSelectorEvidence,sizeFilterEvidence,modelPriceEvidence,status:"MASTER_REVIEW_READY",netshoesWithSuggestions:rows.length,pairs,missing,conflict,modelReview,currentMasterReview,referenceNotFound,referenceScopeMismatch,referenceAmbiguous,referenceWithoutProjection,referenceIneligible,referenceInactive,inactiveCorroborated,activeCorroborated,identifierConflict,brandConflict,modelConflict,masterWrites:0,published:0,variantEquivalenceVerified:0}));
 }finally{await Promise.all([current.end(),net.end()])}
}
main().catch(()=>{console.error("MASTER_REVIEW_BLOCKED");process.exitCode=1});
