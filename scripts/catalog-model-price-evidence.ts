import {groupModelCards} from "../server/catalogComparison/modelCards";
import {readVariantPrices} from "../server/catalogComparison/source";
import {buildPriceBatch} from "../server/priceHistory/ledger";
import {createHash} from "node:crypto";
type Queryable={query:(sql:string,params?:any[])=>Promise<{rows:any[]}>};
/** Offline bounded model case; no joins by names alone, no persistence or clicks. */
export async function readModelPriceEvidence(awin:Queryable,netshoes:Queryable,observedAt=new Date().toISOString()){
 const [a,b]=await Promise.all([readVariantPrices(awin,observedAt,"%Revolution%8%"),readVariantPrices(netshoes,observedAt,"%Revolution%8%")]);
 const offers=[...a.offers,...b.offers];
 const observations=[...a.observations,...b.observations];
 const hash=createHash("sha256").update("PRIVATE_MODEL_EVIDENCE:"+observedAt).digest("hex");
 const batch=observations.length?buildPriceBatch({manifestSha:hash,observedAt,rows:observations}):null;
 const cardReport=(size?:number)=>groupModelCards(offers,{genders:["FEMININO"],...(size?{sizes:[size]}:{})}).filter(c=>c.evidence==="REVIEWED_MODEL"&&c.name==="Nike Revolution 8")
  .map(c=>({ageGroup:c.ageGroup,offerCount:c.offerCount,lowestCents:c.lowest.priceCents,lowestMerchant:c.lowest.merchant,
   bestAdvertisedDiscount:c.bestAdvertisedDiscount?.confirmedDiscount??null,discountMerchant:c.bestAdvertisedDiscount?.merchant??null,
   stores:c.stores.map(s=>({merchant:s.merchant,lowestCents:s.lowest.priceCents,options:s.options.length}))}));
 const all=cardReport(),size37=cardReport(37);
 return {scope:"REVOLUTION_8_MODEL_READ_ONLY",sourceRows:a.sourceRows+b.sourceRows,rejected:a.rejected+b.rejected,
  validObservations:observations.length,uniqueHistoryEntries:batch?.rows.length??0,verifiedModelCards:all,size37,
  dbWrites:0,historyWrites:0,masterWrites:0,externalClicks:0};
}
