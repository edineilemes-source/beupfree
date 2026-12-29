import {createHash} from "node:crypto";
import {modelIdentity,offerIdentity,withProductTitleEvidence,type ModelOffer,type ModelIdentity} from "./modelCards";
import {assignEvidenceModels,assignCandidateEvidence,assignExactCompilerModels,assignReviewedCatalogTitles,assignRepeatedSupplierTitles,assignUniversalCatalogTitles} from "./modelEvidence";
import {findSelectedBrandFromField} from "../../shared/product-knowledge/brand-policy";
import {DEMOGRAPHIC_TAXONOMY_VERSION} from "../../shared/demographicTaxonomy";
import {COLOR_TAXONOMY_VERSION} from "../../shared/colorTaxonomy";
import {inferNetshoesSkuSize} from "../integrations/rakuten/skuSize";
export const foldModelSearch=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
function validUrl(raw:unknown){
 if(typeof raw!=="string")return null;
 try{const url=new URL(raw);return !url.username&&!url.password&&["https:","http:"].includes(url.protocol)?raw:null}catch{return null}
}
/** Supplier fallback only. A group requires same exact model supplied title,
 * brand, demographics, unique confirmed SKU sizes and unique canonical GTINs. */
export function assignNetshoesGroups(offers:ModelOffer[]){
 const groups=new Map<string,ModelOffer[]>();
 for(const o of offers){
  if(o.provider!=="rakuten"||o.merchantKey!=="43984"||o.merchant!=="Netshoes")continue;
  const parsed=inferNetshoesSkuSize(o.sku);if(!parsed)continue;
  const group=groups.get(parsed.group)??[];group.push(o);groups.set(parsed.group,group);
 }
 for(const [group,rows] of groups){
  if(rows.length<2||rows.length>33)continue;
  const first=rows[0],sizes=new Set<number>(),gtins=new Set<string>();
  let ok=true;
  for(const o of rows){
   const inferred=inferNetshoesSkuSize(o.sku);
   if(!inferred||o.size!==inferred.size||!/^[0-9]{14}$/.test(o.gtin??"")||sizes.has(o.size)||gtins.has(o.gtin!)||
    o.name!==first.name||o.brand!==first.brand||o.gender!==first.gender||o.ageGroup!==first.ageGroup||o.color!==first.color){ok=false;break}
   sizes.add(o.size);gtins.add(o.gtin!);
  }
  if(ok)for(const o of rows)o.supplierGroup=group;
 }
}
type Memberships=Map<string,{id:string;canonicalName:string}>;
export function buildModelIndex(offers:ModelOffer[],memberships:Memberships,onCandidateValidation?:(result:ReturnType<typeof assignCandidateEvidence>)=>void){
 offers=withProductTitleEvidence(offers);
 assignNetshoesGroups(offers);
 const identities=new Map<string,ReturnType<typeof modelIdentity>>(),seen=new Set<string>();
 const inputs:{offer:ModelOffer;identity:ModelIdentity;brand:string}[]=[];
 for(const o of offers){
  const brand=findSelectedBrandFromField(o.brand)?.canonical;
  if(!brand||!o.available||!o.offerId||!o.productId)continue;
  const id=offerIdentity(o);if(seen.has(id))throw Error("MODEL_INDEX_DUPLICATE_OFFER");seen.add(id);
  o.verifiedMaster=memberships.get(JSON.stringify([o.provider,o.merchantKey,o.productId]));
  const cacheKey=JSON.stringify([o.name,o.brand,o.gender,o.ageGroup,o.universe,o.style,o.activities,o.sizes,o.colors,o.titleSizes,o.titleColors,o.merchant,o.verifiedMaster,o.provider,o.merchantKey,o.supplierGroup??o.productKey]);
  let identity=identities.get(cacheKey);if(!identity){identity=modelIdentity(o);identities.set(cacheKey,identity)}
  inputs.push({offer:o,identity,brand});
 }
 assignEvidenceModels(inputs);
 const titleResult=assignReviewedCatalogTitles(inputs);
 const confirmed=new Set<string>();
 const candidateValidation=assignCandidateEvidence(inputs,titleResult,confirmed);
 assignExactCompilerModels(inputs);
 assignRepeatedSupplierTitles(inputs);
 const residual=assignUniversalCatalogTitles(inputs);
 for(const k of residual.confirmedKeys)confirmed.add(k);
 onCandidateValidation?.({...candidateValidation,corroborated:confirmed.size,unconfirmed:candidateValidation.reviewed-confirmed.size,mergedCards:candidateValidation.mergedCards+residual.mergedCards});
 const rows=[];
 for(const {offer:o,identity,brand} of inputs){
  const modelId=hash(identity.key),name=identity.evidence==="SOURCE_ONLY"?identity.name:identity.name+(o.gender==="FEMININO"?" Feminino":o.gender==="MASCULINO"?" Masculino":o.gender==="UNISSEX"?" Unissex":"")+(o.ageGroup==="INFANTIL"?" Infantil":o.ageGroup==="BEBE"?" Bebê":"");
  // Keep selected variant's image where available; default image is the source product's image.
  const payload={product_id:o.productId,representative_offer_id:o.offerId,product_name:name,brand_raw:brand,brand_normalized:brand.toLowerCase(),
   merchant_name:o.merchant,gender_normalized:o.gender,age_group_normalized:o.ageGroup,
   demographic_taxonomy_version:DEMOGRAPHIC_TAXONOMY_VERSION,universe:o.universe,style:o.style,activities:o.activities,
   normalized_sizes:o.size===null?[]:[o.size],normalized_colors:o.colors??[],color_family_ids:o.colorFamilyIds??[],color_taxonomy_version:COLOR_TAXONOMY_VERSION,
   size_origin:o.sizeOrigin??null,color_origin:o.colorOrigin??null,primary_image_url:validUrl(o.sourceImage),source_updated_at:o.sourceUpdatedAt??null,
   current_price:(o.priceCents/100).toFixed(2),previous_price:((o.previousCents??o.priceCents)/100).toFixed(2),
   discount_percent:o.advertisedDiscount??0,promotion_status:o.advertisedDiscount!==null?"PROMOTION_CONFIRMED":"REGULAR_PRICE",
   affiliate_url:validUrl(o.affiliateUrl),model_id:modelId,model_evidence:identity.evidence,size:o.size,color:o.color,provider:o.provider,merchant_key:o.merchantKey,variant_key:o.variantKey,offer_key:o.offerKey};
  rows.push({modelId,offerId:o.offerId,sourceProductId:o.productId,merchant:o.merchant,merchantKey:o.merchantKey,provider:o.provider,name,brand,
   gender:o.gender,ageGroup:o.ageGroup,audience:o.audience??null,style:o.style,activities:o.activities,colors:o.colorFamilyIds??[],size:o.size,
   priceCents:o.priceCents,discount:o.advertisedDiscount,lastSeenAt:o.sourceUpdatedAt??null,searchText:foldModelSearch([name,o.name,brand,o.merchant].join(" ")),payload});
 }
 if(!rows.length)throw Error("MODEL_INDEX_EMPTY");
 return rows;
}
export type ModelIndexRow=ReturnType<typeof buildModelIndex>[number];
type Tx={query:(sql:string,params?:any[])=>Promise<{rows:any[]}>};
export async function persistModelIndex(tx:Tx,sourceSha:string,observedAt:string,rows:ModelIndexRow[]){
 if(!/^[a-f0-9]{40}$/.test(sourceSha)||!rows.length)throw Error("MODEL_INDEX_INVALID");
 const modelCount=new Set(rows.map(r=>r.modelId)).size;
 const snapshotId=hash(JSON.stringify([sourceSha,observedAt,rows.map(r=>[r.modelId,r.offerId,r.priceCents,r.discount])]));
 await tx.query("INSERT INTO uppulse_model_index.snapshots(id,source_sha,observed_at,offer_count,model_count) VALUES($1,$2,$3,$4,$5)",[snapshotId,sourceSha,observedAt,rows.length,modelCount]);
 for(let i=0;i<rows.length;i+=500)await tx.query(`INSERT INTO uppulse_model_index.offers(snapshot_id,model_id,offer_id,source_product_id,merchant,merchant_key,provider,name,brand,gender,age_group,audience,style,activities,colors,size,price_cents,discount,last_seen_at,search_text,payload)
 SELECT $1,r."modelId",r."offerId",r."sourceProductId",r.merchant,r."merchantKey",r.provider,r.name,r.brand,r.gender,r."ageGroup",r.audience,r.style,r.activities,r.colors,r.size,r."priceCents",r.discount,r."lastSeenAt",r."searchText",r.payload
 FROM jsonb_to_recordset($2::jsonb) r("modelId" text,"offerId" text,"sourceProductId" text,merchant text,"merchantKey" text,provider text,name text,brand text,gender text,"ageGroup" text,audience text,style text,activities text[],colors text[],size numeric,"priceCents" bigint,discount numeric,"lastSeenAt" timestamptz,"searchText" text,payload jsonb)`,[snapshotId,JSON.stringify(rows.slice(i,i+500))]);
 const count=(await tx.query("SELECT count(*)::int offers,count(DISTINCT model_id)::int models FROM uppulse_model_index.offers WHERE snapshot_id=$1",[snapshotId])).rows[0];
 if(count?.offers!==rows.length||count?.models!==modelCount)throw Error("MODEL_INDEX_COUNT");
 // Atomic switch only after all rows and the history batch have been checked.
 await tx.query("INSERT INTO uppulse_model_index.active(slot,snapshot_id) VALUES(1,$1) ON CONFLICT(slot) DO UPDATE SET snapshot_id=EXCLUDED.snapshot_id",[snapshotId]);
 return {snapshotId,offers:rows.length,models:modelCount};
}
