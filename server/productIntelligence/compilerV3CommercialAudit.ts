import {createHash} from "node:crypto";
import {normalizeAwinItem,isInvalidAwinItem} from "../integrations/awin/normalize";
import {assessAwinCompilerV3,createV3FeedKnowledge,V3_ADMISSION_VERSION} from "../integrations/awin/compilerV3Admission";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
export function createCommercialAuditV3(){
 const knowledge=createV3FeedKnowledge();
 const summary={inspected:0,invalid:0,normalized:0,eligible:0,excluded:0,review:0,regularEligible:0,documentedEligible:0};
 const byMerchant=new Map<string,{merchant:string;inspected:number;invalid:number;eligible:number;excluded:number;review:number}>();
 const reasons=new Map<string,number>();
 // Stable sample of distinct titles per merchant and prediction class, not a random
 // population estimator. Keep only the lowest deterministic hashes per stratum.
 type Sample={id:string;merchant:string;title:string;sourceBrand:string|null;stratum:string;prediction:{decision:string;name:string|null;sports:string[];kind:string}};
 const sample=new Map<string,Sample[]>();
 const seenStrata=new Map<string,number>();
 const inc=(key:string)=>reasons.set(key,(reasons.get(key)??0)+1);
 return {
  add(payload:unknown,feedId:string,merchant:string){
   summary.inspected++;
   const m=byMerchant.get(merchant)??{merchant,inspected:0,invalid:0,eligible:0,excluded:0,review:0};m.inspected++;byMerchant.set(merchant,m);
   const raw:Record<string,string>=Object.create(null);
   if(payload&&typeof payload==="object"&&!Array.isArray(payload))for(const [key,value] of Object.entries(payload)){
    if(typeof value==="string"||typeof value==="number"||typeof value==="boolean")raw[key]=String(value);
   }
   if(!feedId){summary.invalid++;m.invalid++;inc("MISSING_STORED_FEED_ID");return;}
   const item=normalizeAwinItem({raw,rowNumber:summary.inspected},{feedId});
   if(isInvalidAwinItem(item)){summary.invalid++;m.invalid++;for(const reason of item.reasons)inc("RAW_"+reason);return;}
   summary.normalized++;
   const r=assessAwinCompilerV3(item);knowledge.add(r,item);
   const eligible=r.eligibility.status==="IN_SCOPE_CONFIRMED";
   const key=eligible?"eligible":r.eligibility.status==="OUT_OF_SCOPE_CONFIRMED"?"excluded":"review";
   summary[key]++;m[key]++;
   if(eligible&&r.price.status==="REGULAR_PRICE")summary.regularEligible++;
   if(eligible&&r.modelIdentity)summary.documentedEligible++;
   for(const reason of r.eligibility.reasons)inc(reason);
   const stratum=JSON.stringify([merchant,r.v3.decision,r.v3.proposalKind]);
   seenStrata.set(stratum,(seenStrata.get(stratum)??0)+1);
   const id=hash(JSON.stringify([merchant,item.product.brand,item.product.name,stratum]));
   const list=sample.get(stratum)??[];
   if(!list.some(x=>x.id===id)&&(list.length<8||id<list[list.length-1].id)){
    list.push({id,merchant,title:item.product.name,sourceBrand:item.product.brand,stratum,prediction:{decision:r.v3.decision,name:r.v3.proposal,sports:r.v3.sports,kind:r.v3.proposalKind}});
    list.sort((a,b)=>a.id.localeCompare(b.id));if(list.length>8)list.pop();sample.set(stratum,list);
   }
  },
  report(){
   if(summary.inspected!==summary.invalid+summary.eligible+summary.excluded+summary.review)throw Error("V3_COMMERCIAL_COUNT_MISMATCH");
   const samples=[...sample.values()].flat().sort((a,b)=>a.id.localeCompare(b.id));
   const blindReview=samples.map(({id,merchant,title,sourceBrand})=>({id,merchant,title,sourceBrand,expectedDecision:null,expectedModel:null,expectedSports:[],evidenceUrl:null}));
   return {version:V3_ADMISSION_VERSION,summary,byMerchant:[...byMerchant.values()].sort((a,b)=>b.inspected-a.inspected),
    reasons:[...reasons].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count),knowledge:knowledge.report(),
    validation:{method:"DETERMINISTIC_DISTINCT_TITLE_STRATIFIED_8_PER_MERCHANT_PREDICTION_CLASS",population:"NORMALIZED_STORED_AWIN_ROWS",strata:[...seenStrata].map(([stratum,records])=>({stratum,records,sampled:sample.get(stratum)?.length??0})),sampleSize:samples.length,blindReview,predictions:samples.map(({id,prediction})=>({id,...prediction})),precisionMeasured:false,independentLabels:0},
    writes:0,commercialPublication:false};
  }
 };
}
