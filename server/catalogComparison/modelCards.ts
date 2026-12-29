import {discoverV3,type V3Input} from "../../shared/product-knowledge/compilerV3";
import type {Gender,AgeGroup} from "../../shared/demographicTaxonomy";
import {evaluateCommercialPrice} from "../integrations/awin/operationalCatalog";

/** An offer, never a product-level union of sizes/colors. Keys originate from
 * the merchant namespace, not a display title or a database-local UUID. */
export type ModelOffer = V3Input & {
 provider:string; merchantKey:string; productKey:string; variantKey:string; offerKey:string; offerId?:string; productId?:string;
 gender:Gender|null; ageGroup:AgeGroup|null;
 sourceImage?:string|null; affiliateUrl?:string|null; sourceUpdatedAt?:string|null; sizeOrigin?:string|null; colorOrigin?:string|null; audience?:string|null; colorFamilyIds?:string[]; supplierGroup?:string|null; gtin?:string|null; sku?:string|null;
 size:number|null; color:string|null;
 priceCents:number; previousCents:number|null; advertisedDiscount:number|null;
 currency:string; available:boolean;
 /** Only supplied by the current-membership reader after validating all members. */
 verifiedMaster?:{id:string;canonicalName:string};
};
export type ModelFilter={merchants?:string[];sizes?:number[];colors?:string[];genders?:Gender[];ages?:AgeGroup[];minCents?:number;maxCents?:number};
export const offerIdentity=(o:Pick<ModelOffer,"provider"|"merchantKey"|"variantKey"|"offerKey">)=>JSON.stringify([o.provider,o.merchantKey,o.variantKey,o.offerKey]);
const money=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=9999999999;
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
export type ModelIdentity={key:string;name:string;evidence:"SOURCE_ONLY"|"REVIEWED_MODEL"|"CURRENT_MASTER"|"SOURCE_MODEL"|"CORROBORATED_MODEL"|"EXACT_COMPILER_MODEL"|"CATALOG_REVIEWED_TITLE"};
export function modelIdentity(o:ModelOffer):ModelIdentity{
 // Reviewed exact seed permits a presentation-level model comparison, NOT
 // a Master assignment or proof that two colours/SKUs are equivalent.
 const fallback={key:JSON.stringify(["source",o.provider,o.merchantKey,o.supplierGroup??o.productKey,o.gender,o.ageGroup]),name:o.name,evidence:"SOURCE_ONLY" as const};
 if(!o.gender)return fallback;
 const reviewed=discoverV3(o);
 if(reviewed.proposalKind==="REVIEWED_SEED"&&reviewed.reviewedModel&&reviewed.brand){
  const name=reviewed.reviewedModel.canonicalName;
  if(o.verifiedMaster&&o.verifiedMaster.canonicalName!==name)return fallback;
  return {key:JSON.stringify(["reviewed-model",reviewed.brand,name,o.gender,o.ageGroup]),name,evidence:"REVIEWED_MODEL" as const};
 }
 if(o.verifiedMaster?.id&&o.verifiedMaster.canonicalName&&reviewed.decision==="ELIGIBLE"){
  return {key:JSON.stringify(["master",o.verifiedMaster.id,o.gender,o.ageGroup]),name:o.verifiedMaster.canonicalName,evidence:"CURRENT_MASTER" as const};
 }
 return fallback;
}
function valid(o:ModelOffer){
 if(!o.available||!money(o.priceCents)||o.previousCents!==null&&!money(o.previousCents)||o.currency!=="BRL"||![o.provider,o.merchantKey,o.productKey,o.variantKey,o.offerKey,o.merchant].every(x=>typeof x==="string"&&x.trim()))return null;
 const price=evaluateCommercialPrice({currentPrice:o.priceCents/100,previousPrice:o.previousCents===null?null:o.previousCents/100,discountPercent:o.advertisedDiscount,currency:o.currency});
 if(price.status==="REVIEW_REQUIRED")return null;
 return {...o,confirmedDiscount:price.status==="PROMOTION_CONFIRMED"?price.discountPercent:null};
}
function matches(o:ModelOffer,f:ModelFilter){
 return (!f.merchants?.length||f.merchants.includes(o.merchant))&&
 (!f.sizes?.length||o.size!==null&&f.sizes.includes(o.size))&&
 (!f.colors?.length||o.color!==null&&f.colors.includes(o.color))&&
 (!f.genders?.length||o.gender!==null&&f.genders.includes(o.gender))&&
 (!f.ages?.length||o.ageGroup!==null&&f.ages.includes(o.ageGroup))&&
 (f.minCents===undefined||o.priceCents>=f.minCents)&&(f.maxCents===undefined||o.priceCents<=f.maxCents);
}
type ValidOffer=NonNullable<ReturnType<typeof valid>>;
export type ModelCard={key:string;name:string;evidence:ModelIdentity["evidence"];gender:Gender|null;ageGroup:AgeGroup|null;
 lowest:ValidOffer;bestAdvertisedDiscount:ValidOffer|null;stores:{merchant:string;lowest:ValidOffer;options:ValidOffer[]}[];offerCount:number};
const byPrice=(a:ValidOffer,b:ValidOffer)=>a.priceCents-b.priceCents||order(offerIdentity(a),offerIdentity(b));
/** Build a complete filtered result before pagination. Call only on an
 * indexed/materialized result or an explicitly bounded offline audit,
 * never on a single source page. */
export function groupModelCards(offers:readonly ModelOffer[],filters:ModelFilter={},sort:"price-asc"|"discount-desc"="price-asc"):ModelCard[]{
 const groups=new Map<string,{identity:ReturnType<typeof modelIdentity>;offers:ValidOffer[]}>();
 const seen=new Map<string,string>();
 for(const raw of offers){
  const o=valid(raw);if(!o||!matches(o,filters))continue;
  const id=offerIdentity(o),payload=JSON.stringify(o);
  if(seen.has(id)){if(seen.get(id)!==payload)throw Error("MODEL_OFFER_CONFLICT");continue}
  seen.set(id,payload);
  const identity=modelIdentity(o),group=groups.get(identity.key)??{identity,offers:[]};
  group.offers.push(o);groups.set(identity.key,group);
 }
 const cards:ModelCard[]=[];
 for(const {identity,offers:rows} of groups.values()){
  rows.sort(byPrice);
  const stores=new Map<string,ValidOffer[]>();
  for(const o of rows){const group=stores.get(o.merchant)??[];group.push(o);stores.set(o.merchant,group)}
  const promotions=rows.filter(o=>o.confirmedDiscount!==null).sort((a,b)=>b.confirmedDiscount!-a.confirmedDiscount!||byPrice(a,b));
  cards.push({...identity,gender:rows[0].gender,ageGroup:rows[0].ageGroup,lowest:rows[0],bestAdvertisedDiscount:promotions[0]??null,offerCount:rows.length,
   stores:[...stores].map(([merchant,options])=>({merchant,lowest:options[0],options})).sort((a,b)=>byPrice(a.lowest,b.lowest))});
 }
 return cards.sort((a,b)=>sort==="discount-desc"?((b.bestAdvertisedDiscount?.confirmedDiscount??-1)-(a.bestAdvertisedDiscount?.confirmedDiscount??-1)||byPrice(a.lowest,b.lowest)||order(a.key,b.key)):(byPrice(a.lowest,b.lowest)||order(a.key,b.key)));
}
