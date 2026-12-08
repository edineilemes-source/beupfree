/** A merchant-wide presence plan, never an instruction to deactivate.
 * AWIN ID alone or merchant SKU alone is not proof of unchanged identity.
 * All expected feeds must be complete; exact pairs may migrate across feeds.
 */
export type PresenceSource={merchant:string;feed:string;count:number};
export type PresenceRow={merchant:string;feed:string;awId:string;merchantSku:string};
const id=(v:string)=>/^\d{2,12}$/.test(v);
const clean=(v:string)=>v.trim();
const pair=(a:string,b:string)=>JSON.stringify([a,b]);
export async function planMerchantPresence(
 merchant:string, sources:PresenceSource[],
 baseline:AsyncIterable<PresenceRow>|Iterable<PresenceRow>,
 incoming:AsyncIterable<PresenceRow>|Iterable<PresenceRow>
){
 if(!id(merchant)||!sources.length||sources.length>20||sources.some(s=>s.merchant!==merchant||!id(s.feed)||!Number.isSafeInteger(s.count)||s.count<1||s.count>2_000_000)||new Set(sources.map(s=>s.feed)).size!==sources.length)throw Error("PRESENCE_SCOPE_INVALID");
 const expected=new Map(sources.map(s=>[s.feed,s.count]));
 const observed=new Map(sources.map(s=>[s.feed,0]));
 const old:PresenceRow[]=[];
 const oldKeys=new Set<string>(),knownAw=new Set<string>(),knownSku=new Set<string>(),knownPairs=new Set<string>();
 const exactFeeds=new Map<string,Set<string>>(),awSeen=new Set<string>(),skuSeen=new Set<string>();
 const check=(r:PresenceRow)=>{
  if(r.merchant!==merchant||!expected.has(r.feed)||typeof r.awId!=="string"||typeof r.merchantSku!=="string"||r.awId.length>512||r.merchantSku.length>512)throw Error("PRESENCE_ROW_SCOPE_INVALID");
  return {...r,awId:clean(r.awId),merchantSku:clean(r.merchantSku)};
 };
 for await(const raw of baseline){
  const r=check(raw),k=JSON.stringify([r.feed,r.awId,r.merchantSku]);
  // Duplicate source pairs do not permit an absence decision.
  if(oldKeys.has(k)||old.length>=2_000_000)throw Error("PRESENCE_BASELINE_AMBIGUOUS");
  oldKeys.add(k);old.push(r);
  if(r.awId)knownAw.add(r.awId);
  if(r.merchantSku)knownSku.add(r.merchantSku);
  if(r.awId&&r.merchantSku)knownPairs.add(pair(r.awId,r.merchantSku));
 }
 for await(const raw of incoming){
  const r=check(raw),n=observed.get(r.feed)!+1;observed.set(r.feed,n);
  if(n>expected.get(r.feed)!)throw Error("PRESENCE_COUNT_MISMATCH");
  if(knownAw.has(r.awId))awSeen.add(r.awId);
  if(knownSku.has(r.merchantSku))skuSeen.add(r.merchantSku);
  if(r.awId&&r.merchantSku){
   const k=pair(r.awId,r.merchantSku);
   if(knownPairs.has(k)){
    const set=exactFeeds.get(k)??new Set<string>();
    set.add(r.feed);exactFeeds.set(k,set);
   }
  }
 }
 for(const [f,n] of expected)if(observed.get(f)!==n)throw Error("PRESENCE_COUNT_MISMATCH");
 const counts={presentSameFeed:0,presentOtherFeed:0,presentMultipleFeeds:0,identifierConflict:0,insufficientIdentity:0,absentFromAllVerifiedFeeds:0};
 for(const r of old){
  if(!r.awId||!r.merchantSku){counts.insufficientIdentity++;continue;}
  const f=exactFeeds.get(pair(r.awId,r.merchantSku));
  if(f&&f.size>1)counts.presentMultipleFeeds++;
  else if(f?.has(r.feed))counts.presentSameFeed++;
  else if(f?.size)counts.presentOtherFeed++;
  else if(awSeen.has(r.awId)||skuSeen.has(r.merchantSku))counts.identifierConflict++;
  else counts.absentFromAllVerifiedFeeds++;
 }
 if(Object.values(counts).reduce((a,b)=>a+b,0)!==old.length)throw Error("PRESENCE_PARTITION_INVALID");
 return {mode:"MERCHANT_PRESENCE_READ_ONLY",merchant,feeds:sources.map(s=>({feed:s.feed,records:observed.get(s.feed)!})),baselineCount:old.length,counts,complete:true,automaticDeactivationAllowed:false,catalogWrites:0,published:0};
}
