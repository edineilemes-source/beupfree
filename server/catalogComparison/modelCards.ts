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
/** Only title interpretation sees the union of observed variant metadata
 * within the exact supplier product. The real offer's size/color/price/link
 * never changes, and no data from a different merchant can become evidence. */
export function withProductTitleEvidence(offers:readonly ModelOffer[]):ModelOffer[]{
 const key=(o:ModelOffer)=>JSON.stringify([o.provider,o.merchantKey,o.productKey,o.name,o.brand,o.gender,o.ageGroup]);
 const groups=new Map<string,{sizes:Set<string>;colors:Set<string>}>();
 for(const o of offers){
  const k=key(o),g=groups.get(k)??{sizes:new Set<string>(),colors:new Set<string>()};
  if(o.size!==null&&Number.isFinite(o.size)&&o.size>0)g.sizes.add(String(o.size));
  if(o.colorFamilyIds?.length)for(const color of [o.color,...(o.colors??[])])if(color)g.colors.add(color);
  groups.set(k,g);
 }
 return offers.map(o=>{const g=groups.get(key(o))!;return {...o,titleSizes:[...g.sizes].sort(),titleColors:[...new Set([...g.colors,...(o.colors??[])])].sort()}});
}
export function titleDemographicsAgree(o:ModelOffer){
 const title=o.name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 for(const [pattern,gender] of [[/\b(?:masculin[oa]|menin[oa]s? masculino)\b/,"MASCULINO"],[/\b(?:feminin[oa]|menin[oa]s? feminino)\b/,"FEMININO"],[/\b(?:unissex|unisex)\b/,"UNISSEX"]] as const)
  if(pattern.test(title)&&o.gender!==gender)return false;
 for(const [pattern,age] of [[/\b(?:infantil|juvenil|kids)\b/,"INFANTIL"],[/\b(?:bebe)\b/,"BEBE"],[/\b(?:adult[oa])\b/,"ADULTO"]] as const)
  if(pattern.test(title)&&o.ageGroup!==age)return false;
 return true;
}
export function modelIdentity(o:ModelOffer):ModelIdentity{
 // Reviewed exact seed permits a presentation-level model comparison, NOT
 // a Master assignment or proof that two colours/SKUs are equivalent.
 const fallback={key:JSON.stringify(["source",o.provider,o.merchantKey,o.supplierGroup??o.productKey,o.gender,o.ageGroup]),name:o.name,evidence:"SOURCE_ONLY" as const};
 if(!titleDemographicsAgree(o))return fallback;
 const reviewed=discoverV3(o);
 if(reviewed.proposalKind==="REVIEWED_SEED"&&reviewed.reviewedModel&&reviewed.brand){
  const name=reviewed.reviewedModel.canonicalName;
  if(o.verifiedMaster&&o.verifiedMaster.canonicalName!==name)return fallback;
  // Missing gender is not Unissex. Only the same supplier may consolidate\n  // its unclassified variants; they cannot join known genders or stores.\n  if(!o.gender)return {key:JSON.stringify(["reviewed-source-unknown-gender",o.provider,o.merchantKey,reviewed.brand,name,o.ageGroup]),name,evidence:"SOURCE_MODEL" as const};\n  return {key:JSON.stringify(["reviewed-model",reviewed.brand,name,o.gender,o.ageGroup]),name,evidence:"REVIEWED_MODEL" as const};
 }
 if(o.gender&&o.verifiedMaster?.id&&o.verifiedMaster.canonicalName&&reviewed.decision==="ELIGIBLE"){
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
 for(const raw of withProductTitleEvidence(offers)){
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
