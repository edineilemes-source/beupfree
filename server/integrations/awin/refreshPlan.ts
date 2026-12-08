/** Complete-feed comparison. Pure classification of candidates, not publication.
 * Existing raw source identities are not proof of persisted variant/master keys.
 * Never infer absence from a filtered or incomplete feed, or change another feed.
 */
import {normalizeAwinItem,isInvalidAwinItem} from "./normalize";
import {assessAwinCompilerV3,V3_ADMISSION_VERSION} from "./compilerV3Admission";
import type {AwinFeedItem,NormalizedAwinItem} from "./types";
import {createHash} from "node:crypto";
import {evaluateCommercialPrice,type CommercialPriceEvaluation} from "./operationalCatalog";
import type {CommercialRefreshCandidate} from "./refreshCommercialAudit";
import {nonPriceFingerprint,prepareRawPriceReplay} from "./refreshPriceSource";

export type RefreshSource={merchant:string;feed:string;count:number};
export type BaselineRow={raw:Record<string,string>;identityHash?:string;contentHash?:string};
type Identity={product:string;variant:string;offer:string;content:string;nonCommercial:string;price:CommercialPriceEvaluation;identityHash:string;contentHash:string;nonPriceFingerprint:string;verifiedStoredHash:boolean};
const commercialFields=new Set(["search_price","store_price","product_price_old","rrp_price","base_price","saving","savings_percent","in_stock","is_for_sale","stock_quantity","stock_status","last_updated","valid_from","valid_to","web_offer"]);
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
function identity(item:NormalizedAwinItem,baseline?:BaselineRow):Identity{
 const entries=Object.entries(item.raw.payload).filter(([k])=>!/(?:api.?key|access.?token|password|secret|feed.?url)/i.test(k)).sort(([a],[b])=>a.localeCompare(b));
 return {identityHash:item.raw.identityHash,contentHash:item.raw.contentHash,nonPriceFingerprint:nonPriceFingerprint(item.raw.payload),verifiedStoredHash:baseline?.identityHash===item.raw.identityHash&&baseline?.contentHash===item.raw.contentHash,product:item.productKey,variant:item.variantKey,offer:item.offerKey,content:digest(entries),nonCommercial:digest(entries.filter(([k])=>!commercialFields.has(k))),price:evaluateCommercialPrice({currentPrice:item.offer.currentPrice,previousPrice:item.offer.prices.old,discountPercent:item.offer.prices.savingsPercent,currency:item.offer.currency})};
}
function normalize(row:AwinFeedItem,source:RefreshSource){
 if(row.raw.merchant_id?.trim()!==source.merchant||row.raw.data_feed_id?.trim()!==source.feed)throw Error("REFRESH_SOURCE_MISMATCH");
 const item=normalizeAwinItem(row,{feedId:source.feed});
 if(isInvalidAwinItem(item)||!(item.raw.awProductId||item.raw.merchantProductId))throw Error("REFRESH_INVALID_ROW");
 return item;
}
export async function planAwinRefresh(source:RefreshSource,baseline:AsyncIterable<BaselineRow>|Iterable<BaselineRow>,incoming:AsyncIterable<AwinFeedItem>|Iterable<AwinFeedItem>,onCommercialCandidate?:(candidate:CommercialRefreshCandidate)=>void){
 if(!/^\d{2,12}$/.test(source.merchant)||!/^\d{2,12}$/.test(source.feed)||!Number.isSafeInteger(source.count)||source.count<1||source.count>2_000_000)throw Error("REFRESH_EXPECTED_SOURCE_REQUIRED");
 const previous=new Map<string,Identity>();
 const previousOffers=new Set<string>();
 for await(const row of baseline){
  const item=normalize({raw:row.raw,rowNumber:previous.size+1},source);
  if(previous.has(item.raw.identityHash)||previousOffers.has(item.offerKey))throw Error("REFRESH_BASELINE_AMBIGUOUS");
  previous.set(item.raw.identityHash,identity(item,row));previousOffers.add(item.offerKey);
  if(previous.size>2_000_000)throw Error("REFRESH_BASELINE_LIMIT");
 }
 const baselineCount=previous.size;
 const seen=new Set<string>(),offers=new Set<string>();
 const counts={inspected:0,newEligible:0,newExcludedOrReview:0,unchangedEligible:0,unchangedExcludedOrReview:0,commercialChangeCandidate:0,metadataChangeCandidate:0,identityChangeReview:0,existingNoLongerEligible:0,missingFromCompleteFeed:0,unresolvedEligible:0};
 for await(const row of incoming){
  if(++counts.inspected>source.count)throw Error("REFRESH_COUNT_MISMATCH");
  const item=normalize(row,source);
  if(seen.has(item.raw.identityHash)||offers.has(item.offerKey))throw Error("REFRESH_INCOMING_AMBIGUOUS");
  seen.add(item.raw.identityHash);offers.add(item.offerKey);
  const old=previous.get(item.raw.identityHash);previous.delete(item.raw.identityHash);
  const next=identity(item),a=assessAwinCompilerV3(item),eligible=a.eligibility.status==="IN_SCOPE_CONFIRMED";
  if(eligible&&a.identityResolution==="SOURCE_NAME_ONLY")counts.unresolvedEligible++;
  if(!old){
   // A row may move between feeds or switch AWIN IDs. Never assert new DB identity.
   if(previousOffers.has(next.offer))counts.identityChangeReview++;
   else if(eligible)counts.newEligible++;else counts.newExcludedOrReview++;
  }else if(!eligible){
   if(old.content===next.content)counts.unchangedExcludedOrReview++;else counts.existingNoLongerEligible++;
  }else if(old.product!==next.product||old.variant!==next.variant||old.offer!==next.offer)counts.identityChangeReview++;
  else if(old.content===next.content)counts.unchangedEligible++;
  else if(old.nonCommercial===next.nonCommercial){
   counts.commercialChangeCandidate++;
   onCommercialCandidate?.({awId:item.raw.awProductId??"",merchantSku:item.raw.merchantProductId??"",previous:old.price,next:a.price,available:item.offer.availability.inStock===true&&item.offer.availability.isForSale!==false,rawPriceReplay:prepareRawPriceReplay(old,item)});
  }
  else counts.metadataChangeCandidate++;
 }
 if(counts.inspected!==source.count)throw Error("REFRESH_COUNT_MISMATCH");
 counts.missingFromCompleteFeed=previous.size;
 const {inspected,missingFromCompleteFeed,unresolvedEligible,...partition}=counts;
 if(Object.values(partition).reduce((sum,n)=>sum+n,0)!==inspected)throw Error("REFRESH_PARTITION_MISMATCH");
 return {mode:"READ_ONLY_REFRESH_PLAN",version:V3_ADMISSION_VERSION,source,baselineCount,counts,complete:true,identityKeysVerifiedInDatabase:false,automaticDeactivationAllowed:false,catalogWrites:0,published:0};
}
