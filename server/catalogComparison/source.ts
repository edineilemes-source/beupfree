import {DEMOGRAPHIC_TAXONOMY_VERSION,type Gender,type AgeGroup} from "../../shared/demographicTaxonomy";
import {normalizeCatalogSize,evaluateCommercialPrice} from "../integrations/awin/operationalCatalog";
import {inferNetshoesSkuSize} from "../integrations/rakuten/skuSize";
import {resolveVariantColor} from "./variantColor";
import type {ModelOffer} from "./modelCards";
import {normalizeObservation,type ValidObservation} from "../priceHistory/ledger";
type Queryable={query:(sql:string,params?:any[])=>Promise<{rows:any[]}>};
// Never use the projection's representative price/union of sizes for a
// selected variant. Join the precise offer and variant in the same scope.
export const VARIANT_PRICE_SOURCE_SQL=`SELECT c.product_id,c.product_name,c.brand_raw,c.audience_normalized,
 c.gender_normalized,c.age_group_normalized,c.universe,c.style,c.activities,c.primary_image_url,
  (SELECT i.url FROM product_images i WHERE i.product_id=c.product_id AND i.provider_id=c.provider_id AND i.variant_id=v.id ORDER BY i.is_primary DESC NULLS LAST,i.sort_order,i.id LIMIT 1) variant_image,
 cp.code provider,m.external_merchant_id merchant_key,m.name merchant,
 v.external_variant_key variant_key,v.merchant_product_id sku,v.gtin,v.size,v.colour,
 o.id offer_id,o.external_offer_key offer_key,o.currency,o.current_price,o.original_price,o.savings_percent,
 o.in_stock,o.is_for_sale,o.last_seen_at,o.affiliate_url
 FROM catalog_search_products c
 JOIN commerce_providers cp ON cp.id=c.provider_id
 JOIN commerce_merchants m ON m.id=c.merchant_id AND m.provider_id=c.provider_id
 JOIN offers o ON o.product_id=c.product_id AND o.provider_id=c.provider_id AND o.merchant_id=c.merchant_id
 JOIN product_variants v ON v.id=o.variant_id AND v.product_id=o.product_id AND v.provider_id=o.provider_id AND v.merchant_id=o.merchant_id
 WHERE c.catalog_state='CATALOG_ELIGIBLE' AND c.universe='SNEAKER_CONFIRMED' AND c.available=true
 AND c.demographic_taxonomy_version=$1 AND c.style NOT IN ('LIFESTYLE','SPORTSWEAR')
 AND ($2::text IS NULL OR c.product_name ILIKE $2)
 ORDER BY cp.code,m.external_merchant_id,v.external_variant_key,o.external_offer_key`;
const money=(v:unknown)=>typeof v==="number"||typeof v==="string"&&/^\d+(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):NaN;
function parseRow(r:any,observedAt:string){
 if(r.currency!=="BRL"||![r.provider,r.merchant_key,r.variant_key,r.offer_key].every(v=>typeof v==="string"&&v.length>0))return null;
 if(r.in_stock!==true&&r.in_stock!==false)return null;
 const current=money(r.current_price),previous=r.original_price==null?null:money(r.original_price);
 const stated=r.savings_percent==null?null:Number(r.savings_percent);
 let price=evaluateCommercialPrice({currentPrice:current/100,previousPrice:previous===null?null:previous/100,discountPercent:stated,currency:r.currency});
 const rejectedReference=price.status==="REVIEW_REQUIRED";
 if(rejectedReference)price=evaluateCommercialPrice({currentPrice:current/100,currency:r.currency});
 if(price.status==="REVIEW_REQUIRED")return null;
 const rawSize=normalizeCatalogSize(r.size,r.audience_normalized==="INFANTIL"?"INFANTIL":"UNKNOWN");
 let size=rawSize.status==="NORMALIZED_SAFE"?rawSize.normalized:null;
 if(size===null&&!String(r.size??"").trim()&&r.provider==="rakuten"&&r.merchant_key==="43984"&&r.merchant==="Netshoes"&&/^[0-9]{14}$/.test(String(r.gtin??"")))size=inferNetshoesSkuSize(r.sku)?.size??null;
 const {color,origin:colorOrigin}=resolveVariantColor({provider:r.provider,merchantKey:r.merchant_key,merchant:r.merchant,name:r.product_name,sku:r.sku,link:r.affiliate_url,declared:r.colour});
 const sourceUpdatedAt=r.last_seen_at instanceof Date&&Number.isFinite(r.last_seen_at.getTime())&&r.last_seen_at.toISOString()<=observedAt?r.last_seen_at.toISOString():null;
 const base={provider:r.provider as string,merchantKey:r.merchant_key as string,variantKey:r.variant_key as string,offerKey:r.offer_key as string,
  currency:r.currency as string,priceCents:current,previousCents:price.status==="PROMOTION_CONFIRMED"?previous:null,
  advertisedDiscount:price.status==="PROMOTION_CONFIRMED"?price.discountPercent:null,available:r.in_stock===true&&r.is_for_sale!==false,
  size,color:color.raw};
 const observation=normalizeObservation({...base,observedAt,sourceUpdatedAt});
 const offer:ModelOffer={...base,sourceImage:r.variant_image??r.primary_image_url??null,affiliateUrl:r.affiliate_url??null,sourceUpdatedAt,sizeOrigin:size!==null&&rawSize.normalized===null?"NETSHOES_SKU_INFERRED":null,audience:r.audience_normalized??null,colorOrigin,colorFamilyIds:color.taxonomy.projectionEligible?color.taxonomy.colorFamilyIds:[],sku:r.sku??null,gtin:r.gtin??null,productKey:r.product_id,productId:r.product_id,offerId:r.offer_id,name:r.product_name,brand:r.brand_raw,merchant:r.merchant,
  gender:r.gender_normalized as Gender|null,ageGroup:r.age_group_normalized as AgeGroup|null,
  universe:r.universe,style:r.style,activities:r.activities??[],sizes:size===null?[]:[String(size)],colors:color.normalized??[]};
 return {offer,observation,rejectedReference};
}
/** Read-only capability. All merchants in the input catalog are included when
 * pattern is null. Historical capture is a separate explicitly authorized write. */
export async function readVariantPrices(db:Queryable,observedAt:string,pattern:string|null=null){
 const result=await db.query(VARIANT_PRICE_SOURCE_SQL,[DEMOGRAPHIC_TAXONOMY_VERSION,pattern]);
 const offers:ModelOffer[]=[],observations:ValidObservation[]=[];
 let rejected=0,rejectedReferences=0;
 for(const row of result.rows){
  try{const parsed=parseRow(row,observedAt);if(!parsed){rejected++;continue}offers.push(parsed.offer);observations.push(parsed.observation);if(parsed.rejectedReference)rejectedReferences++}
  catch{rejected++}
 }
 return {offers,observations,sourceRows:result.rows.length,rejected,rejectedReferences};
}
