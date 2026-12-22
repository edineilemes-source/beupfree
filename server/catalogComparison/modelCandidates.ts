import {discoverV3} from "../../shared/product-knowledge/compilerV3";

export type CandidateOffer={modelId:string;name:string;brand:string;merchant:string;gender:string;ageGroup:string;style:string;activities:string[];universe:string;colors:unknown;size:string|null;offers:number};
const safe=(s:string,n:number)=>s.length<=n&&/^[\p{L}\p{N} .,'()+&·-]+$/u.test(s);
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
/** Research queue only: a shared compiler hypothesis is not a confirmed identity.
 * Never return supplier titles, URLs, IDs or modify the active index. */
export function rankModelCandidates(rows:readonly CandidateOffer[]){
 const groups=new Map<string,{name:string;brand:string;gender:string;ageGroup:string;stores:Set<string>;cards:Set<string>;offers:number}>();
 const cache=new Map<string,ReturnType<typeof discoverV3>>();
 for(const o of rows){
  if(!o.gender||!o.ageGroup||!safe(o.merchant,70)||!safe(o.brand,70)||!safe(o.gender,30)||!safe(o.ageGroup,30)||!Number.isSafeInteger(o.offers)||o.offers<1)continue;
  const colors=Array.isArray(o.colors)?o.colors.filter((c):c is string=>typeof c==="string"):[];
  const input={name:o.name,brand:o.brand,merchant:o.merchant,style:o.style,universe:o.universe,activities:o.activities??[],colors,sizes:o.size?[o.size]:[]};
  const ck=JSON.stringify(input);
  let p=cache.get(ck);if(!p){p=discoverV3(input);cache.set(ck,p)}
  if(p.decision!=="ELIGIBLE"||p.proposalKind!=="TITLE_HYPOTHESIS"||!p.proposal||!p.brand||!safe(p.proposal,120)||!safe(p.brand,70))continue;
  const key=JSON.stringify([p.brand,p.proposal,o.gender,o.ageGroup]);
  const g=groups.get(key)??{name:p.proposal,brand:p.brand,gender:o.gender,ageGroup:o.ageGroup,stores:new Set<string>(),cards:new Set<string>(),offers:0};
  g.stores.add(o.merchant);g.cards.add(o.modelId);g.offers+=o.offers;groups.set(key,g);
 }
 return [...groups.values()].filter(g=>g.stores.size>=2&&g.cards.size>=2&&g.stores.size<=50).map(g=>({...g,stores:[...g.stores].sort(compare),cards:g.cards.size})).sort((a,b)=>b.stores.length-a.stores.length||b.cards-a.cards||b.offers-a.offers||compare(a.name,b.name)||compare(a.gender,b.gender)||compare(a.ageGroup,b.ageGroup));
}
