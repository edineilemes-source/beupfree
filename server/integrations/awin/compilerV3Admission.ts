/** New-partner admission: V3 is a restrictive additional gate, never a bypass
 * of the existing price, availability, source and identity checks.
 * No writes, no cross-store merging, no new commercial identity from a guess. */
import type {NormalizedAwinItem} from "./types";
import {officialSourceLead,researchQueries,type V3SourceLead} from "../../../shared/product-knowledge/v3ResearchSources";
import {assessAwinCatalogCandidate} from "./catalogCandidate";
import {discoverV3,reviewExpressionV3,COMPILER_V3_VERSION,type V3Input} from "../../../shared/product-knowledge/compilerV3";
import {normalizeBrandPolicyName} from "../../../shared/product-knowledge/brand-policy";

export const V3_ADMISSION_VERSION="uppulse-v3-commercial-2";
// Immutable report keys include the compiler revision AND report schema revision.
export const V3_REPORT_SUFFIX="."+V3_ADMISSION_VERSION+"."+COMPILER_V3_VERSION+".research-1.json";

export function assessAwinCompilerV3(item:NormalizedAwinItem){
 const legacy=assessAwinCatalogCandidate(item);
 const raw=item.raw.payload;
 // size_stock_amount is an inventory field, not proof of shoe size.
 const size=raw["Fashion:size"]?.trim()||null;
 const input:V3Input={name:item.product.name,brand:item.product.brand,
  merchant:item.offer.merchantName??item.offer.merchantId,universe:legacy.taxonomy.universe,
  style:legacy.taxonomy.style,activities:legacy.taxonomy.activities,
  sizes:size&&/^(?:1[5-9]|[2-4]\d|5[0-5])$/.test(size)?[size]:[],colors:item.variant.colour?[item.variant.colour]:[]};
 const v3=discoverV3(input);
 const previous=legacy.eligibility;
 const reasons=previous.reasons.filter(r=>r!=="minimum_requirements_met");
 let status:"IN_SCOPE_CONFIRMED"|"OUT_OF_SCOPE_CONFIRMED"|"REVIEW_REQUIRED";
 if(previous.status==="OUT_OF_SCOPE_CONFIRMED"||v3.decision==="EXCLUDED"){
  status="OUT_OF_SCOPE_CONFIRMED";
 }else if(previous.status==="IN_SCOPE_CONFIRMED"&&v3.decision==="ELIGIBLE"&&v3.brandEvidence==="APPROVED_SOURCE_BRAND"){
  status="IN_SCOPE_CONFIRMED";
 }else status="REVIEW_REQUIRED";
 if(v3.decision!=="ELIGIBLE")reasons.push("v3:"+v3.reason);
 else if(v3.brandEvidence!=="APPROVED_SOURCE_BRAND")reasons.push("v3:STRUCTURED_BRAND_REQUIRED");
 if(previous.status==="IN_SCOPE_PROBABLE")reasons.push("legacy:scope_probable");
 const known=v3.reviewedModel;
 const modelIdentity=known?{
  // Model grouping only. This is NOT a variant, SKU, product or master key.
  modelKey:JSON.stringify([normalizeBrandPolicyName(known.brand),normalizeBrandPolicyName(known.family),known.generation.toUpperCase()]),
  brand:known.brand,family:known.family,generation:known.generation||null,canonicalName:known.canonicalName,
  sports:[...known.sports],source:known.source,verifiedOn:known.verifiedOn
 }:null;
 const researchExpression=!known&&status!=="OUT_OF_SCOPE_CONFIRMED"?
  v3.proposal??reviewExpressionV3(input,v3):null;
 return {...legacy,eligibility:{status,reasons:reasons.length?[...new Set(reasons)]:["minimum_requirements_met"]},
  v3,modelIdentity,researchExpression,
  displayName:known?.canonicalName??item.product.name,
  identityResolution:known?"DOCUMENTED_MODEL" as const:"SOURCE_NAME_ONLY" as const,
  variantEvidence:{sizeFromFeed:size,colourFromFeed:item.variant.colour,
   validGtin:item.variant.validGtin,mpn:item.product.identifiers.mpn},
  masterMergeAllowed:false as const,publishAllowed:false as const};
}
type Admission=ReturnType<typeof assessAwinCompilerV3>;
export function createV3FeedKnowledge(){
 const models=new Map<string,{identity:NonNullable<Admission["modelIdentity"]>;records:number;stagingEligible:number}>();
 const research=new Map<string,{expression:string;brand:string;records:number;stagingEligible:number;reasons:Set<string>;sourceLeads:Map<string,V3SourceLead>}>();
 const counts={inspected:0,eligible:0,excluded:0,review:0,documented:0,unknown:0,sourceNameEligible:0};
 return {
  add(r:Admission,item?:NormalizedAwinItem){
   counts.inspected++;
   const eligible=r.eligibility.status==="IN_SCOPE_CONFIRMED";
   if(eligible){counts.eligible++;if(r.identityResolution==="SOURCE_NAME_ONLY")counts.sourceNameEligible++;}else if(r.eligibility.status==="OUT_OF_SCOPE_CONFIRMED")counts.excluded++;else counts.review++;
   if(r.modelIdentity){
    counts.documented++;
    const key=r.modelIdentity.modelKey;
    const m=models.get(key)??{identity:r.modelIdentity,records:0,stagingEligible:0};
    m.records++;if(eligible)m.stagingEligible++;models.set(key,m);
   }
   if(r.researchExpression&&r.v3.brand){
    counts.unknown++;
    const key=JSON.stringify([r.v3.brand,r.researchExpression.toLowerCase()]);
    const m=research.get(key)??{expression:r.researchExpression,brand:r.v3.brand,records:0,stagingEligible:0,reasons:new Set<string>(),sourceLeads:new Map<string,V3SourceLead>()};
    m.records++;if(eligible)m.stagingEligible++;
    m.reasons.add(r.v3.reason);
    const lead=officialSourceLead(r.v3.brand,item?.offer.merchantUrl);
    if(lead){m.sourceLeads.set(lead.url,lead);if(m.sourceLeads.size>3){const last=[...m.sourceLeads.keys()].sort().at(-1)!;m.sourceLeads.delete(last);}}
    research.set(key,m);
   }
  },
  report(){return {version:V3_ADMISSION_VERSION,compilerVersion:COMPILER_V3_VERSION,
   ...counts,documentedModels:[...models.values()].sort((a,b)=>b.records-a.records||a.identity.canonicalName.localeCompare(b.identity.canonicalName)),
   researchPolicy:{mode:"AUTOMATIC_FEED_SOURCE_DISCOVERY",externalRequests:0,verifiedByDiscovery:0,approvalRequired:true},
   researchQueue:[...research.values()].map(({sourceLeads,...m})=>({...m,reasons:[...m.reasons].sort(),sourceLeads:[...sourceLeads.values()].sort((a,b)=>a.url.localeCompare(b.url)),queries:researchQueries(m.brand,m.expression),state:"AWAITING_SOURCE_REVIEW" as const})).sort((a,b)=>b.records-a.records||a.expression.localeCompare(b.expression)),
   masterMergeAllowed:false,publishAllowed:false,precisionMeasured:false};}
 };
}
