import {createHash} from "node:crypto";
import type pg from "pg";
import type {CommercialRefreshCandidate} from "./refreshCommercialAudit";
type FeedPricePlan={feed:string;sha256:string;observedAt:string;counts:Record<string,number>;candidates:CommercialRefreshCandidate[];ready:number};
const id=/^\d{2,12}$/;
const sha=/^[a-f0-9]{64}$/;
function canonical(value:unknown):string{
 if(value===null||typeof value!=="object")return JSON.stringify(value);
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 const obj=value as Record<string,unknown>;
 return "{"+Object.keys(obj).sort().map(k=>JSON.stringify(k)+":"+canonical(obj[k])).join(",")+"}";
}
export function buildPreproductionPriceBatch(merchant:string,plans:FeedPricePlan[],now=Date.now()){
 if(!id.test(merchant)||plans.length<1||plans.length>3)throw Error("STAGE_BATCH_SCOPE");
 const feedIds=new Set<string>(),identities=new Set<string>();
 let ready=0,total=0,review=false;
 const feeds=[...plans].sort((a,b)=>a.feed.localeCompare(b.feed)).map(p=>{
  if(!id.test(p.feed)||feedIds.has(p.feed)||!sha.test(p.sha256)||!Number.isFinite(Date.parse(p.observedAt))||now-Date.parse(p.observedAt)>86400000||Date.parse(p.observedAt)>now+300000||Object.values(p.counts).some(n=>!Number.isSafeInteger(n)||n<0)||p.counts.commercialChangeCandidate!==p.candidates.length||!Number.isSafeInteger(p.ready)||p.ready<0||p.ready>p.candidates.length||p.candidates.length>10000)throw Error("STAGE_BATCH_SOURCE");
  feedIds.add(p.feed);total+=p.candidates.length;ready+=p.ready;
  if(p.ready!==p.candidates.length)review=true;
  const candidates=[...p.candidates].sort((a,b)=>a.awId.localeCompare(b.awId)||a.merchantSku.localeCompare(b.merchantSku));
  for(const c of candidates){
   const key=JSON.stringify([c.awId,c.merchantSku]);
   if(!c.awId||!c.merchantSku||identities.has(key)||!c.rawPriceReplay||!c.available)review=true;
   identities.add(key);
  }
  return {feed:p.feed,sha256:p.sha256,observedAt:p.observedAt,counts:p.counts,ready:p.ready,candidates};
 });
 const status=review?"PRICE_REVIEW_REQUIRED":total?"PRICE_READY":"PRICE_NO_CHANGES";
 // A blocked batch cannot be consumed as a partially approved write list.
 // Other change classes remain in the counts; price-ready never means full feed ready.
 const payload={version:1,kind:"PRICE_ONLY",merchant,status,feeds:feeds.map(p=>({...p,candidates:review?[]:p.candidates})),candidateCount:total,readyCount:review?0:ready};
 return {batchId:createHash("sha256").update(canonical(payload)).digest("hex"),payload};
}
export async function assertPreproductionScope(db:Pick<pg.PoolClient,"query">){
 const row=(await db.query("SELECT current_database() AS db,current_user AS usr,rolsuper FROM pg_roles WHERE rolname=current_user")).rows[0];
 if(row?.db!=="uppulse_preproduction"||row.usr!=="uppulse_stage_writer"||row.rolsuper!==false)throw Error("STAGE_PREPRODUCTION_SCOPE_REQUIRED");
}
export async function persistPreproductionPriceBatch(db:pg.PoolClient,batch:ReturnType<typeof buildPreproductionPriceBatch>){
 await assertPreproductionScope(db);
 const result=await db.query("INSERT INTO uppulse_stage.price_batches(batch_id,merchant,status,payload) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(batch_id) DO NOTHING",[batch.batchId,batch.payload.merchant,batch.payload.status,JSON.stringify(batch.payload)]);
 const stored=(await db.query("SELECT merchant,status,payload FROM uppulse_stage.price_batches WHERE batch_id=$1",[batch.batchId])).rows[0];
 if(!stored||stored.merchant!==batch.payload.merchant||stored.status!==batch.payload.status||canonical(stored.payload)!==canonical(batch.payload))throw Error("STAGE_BATCH_PERSISTENCE_MISMATCH");
 return {batchId:batch.batchId,status:batch.payload.status,merchant:batch.payload.merchant,feeds:batch.payload.feeds.map(p=>({feed:p.feed,counts:p.counts})),candidateCount:batch.payload.candidateCount,readyCount:batch.payload.readyCount,inserted:result.rowCount===1,productionWrites:0};
}
