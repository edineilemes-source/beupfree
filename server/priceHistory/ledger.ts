import {createHash} from "node:crypto";
import {offerIdentity,type ModelOffer} from "../catalogComparison/modelCards";
import {evaluateCommercialPrice} from "../integrations/awin/operationalCatalog";

export type PriceObservation=Pick<ModelOffer,"provider"|"merchantKey"|"variantKey"|"offerKey"|"priceCents"|"previousCents"|"advertisedDiscount"|"currency"|"available"> & {
 observedAt:string;sourceUpdatedAt:string|null;size:number|null;color:string|null
};
export type ValidObservation=PriceObservation & {advertisedDiscount:number|null;status:"PROMOTION_CONFIRMED"|"REGULAR_PRICE"};
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const cents=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=9999999999;
const sha=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
export function normalizeObservation(o:PriceObservation):ValidObservation{
 if(![o.provider,o.merchantKey,o.variantKey,o.offerKey].every(v=>typeof v==="string"&&v.length>0&&v.length<=256&&v===v.trim())||
 !date(o.observedAt)||o.sourceUpdatedAt!==null&&(!date(o.sourceUpdatedAt)||o.sourceUpdatedAt>o.observedAt)||
 o.currency!=="BRL"||!cents(o.priceCents)||o.previousCents!==null&&!cents(o.previousCents)||
 typeof o.available!=="boolean"||o.size!==null&&(!Number.isFinite(o.size)||o.size<=0)||
 o.color!==null&&(typeof o.color!=="string"||!o.color.trim()||o.color.length>256))throw Error("PRICE_OBSERVATION_INVALID");
 const result=evaluateCommercialPrice({currentPrice:o.priceCents/100,previousPrice:o.previousCents===null?null:o.previousCents/100,discountPercent:o.advertisedDiscount,currency:o.currency});
 if(result.status==="REVIEW_REQUIRED")throw Error("PRICE_OBSERVATION_REVIEW");
 // Reconstruct fixed field order for hash reproducibility. Unknown previous
 // price must remain null; a merchant discount is never a historical point.
 return {provider:o.provider,merchantKey:o.merchantKey,variantKey:o.variantKey,offerKey:o.offerKey,
  priceCents:o.priceCents,previousCents:result.status==="PROMOTION_CONFIRMED"?o.previousCents:null,
  advertisedDiscount:result.status==="PROMOTION_CONFIRMED"?result.discountPercent:null,
  currency:o.currency,available:o.available,observedAt:o.observedAt,sourceUpdatedAt:o.sourceUpdatedAt,
  size:o.size,color:o.color,status:result.status};
}
/** One verified collection/publication unit. The caller must provide actual
 * observation time and manifest checksum, never backdate from a sale label. */
export function buildPriceBatch(input:{manifestSha:string;observedAt:string;rows:readonly PriceObservation[]}){
 if(!/^[a-f0-9]{64}$/.test(input.manifestSha)||!date(input.observedAt)||!input.rows.length)throw Error("PRICE_BATCH_INVALID");
 const byKey=new Map<string,ValidObservation>();
 for(const raw of input.rows){
  const row=normalizeObservation(raw);
  if(row.observedAt!==input.observedAt)throw Error("PRICE_BATCH_TIME");
  const key=offerIdentity(row),old=byKey.get(key);
  if(old&&JSON.stringify(old)!==JSON.stringify(row))throw Error("PRICE_BATCH_CONFLICT");
  byKey.set(key,row);
 }
 const rows=[...byKey].sort(([a],[b])=>compare(a,b)).map(([,r])=>r);
 return {batchId:sha([input.manifestSha,input.observedAt]),manifestSha:input.manifestSha,observedAt:input.observedAt,contentSha:sha(rows),rows};
}
export type PriceBatch=ReturnType<typeof buildPriceBatch>;
/** Separate from the merchant's original price. A past point with a changed
 * store, variant, offer, size or color cannot be used as price history. */
export function historicalPrice(current:PriceObservation,observations:readonly PriceObservation[]){
 const now=normalizeObservation(current),key=offerIdentity(now);
 if(!now.available)return {previous:null,lowest:null,dropPercent:null};
 const points=observations.map(normalizeObservation).filter(o=>o.available&&offerIdentity(o)===key&&o.size===now.size&&o.color===now.color&&o.observedAt<now.observedAt)
  .sort((a,b)=>compare(b.observedAt,a.observedAt));
 // Conflicting observations at the same instant must be reconciled rather
 // than producing an arbitrary price-drop claim.
 for(let i=1;i<points.length;i++)if(points[i].observedAt===points[i-1].observedAt&&points[i].priceCents!==points[i-1].priceCents)throw Error("PRICE_HISTORY_CONFLICT");
 const previous=points[0]??null,lowest=points.length?points.reduce((min,p)=>Math.min(min,p.priceCents),now.priceCents):null;
 const dropPercent=previous&&previous.priceCents>now.priceCents?Math.floor((previous.priceCents-now.priceCents)*10000/previous.priceCents)/100:null;
 return {previous,lowest,dropPercent};
}
type Tx={query:(sql:string,params?:unknown[])=>Promise<{rows:any[];rowCount?:number|null}>};
/** Must be called inside the authorized ledger transaction. Insert receipt
 * and rows atomically; conflicting replays fail. No catalog table writes. */
export async function appendPriceBatch(tx:Tx,batch:PriceBatch){
 const checked=buildPriceBatch({manifestSha:batch.manifestSha,observedAt:batch.observedAt,rows:batch.rows});
 if(checked.batchId!==batch.batchId||checked.contentSha!==batch.contentSha||checked.rows.length!==batch.rows.length)throw Error("PRICE_BATCH_HASH");
 const receipt=await tx.query(`INSERT INTO uppulse_price_history.batches(batch_id,manifest_sha,observed_at,content_sha,row_count)
 VALUES($1,$2,$3,$4,$5) ON CONFLICT(batch_id) DO NOTHING RETURNING batch_id`,[batch.batchId,batch.manifestSha,batch.observedAt,batch.contentSha,batch.rows.length]);
 if(!receipt.rows.length){
  const old=(await tx.query("SELECT content_sha,row_count FROM uppulse_price_history.batches WHERE batch_id=$1",[batch.batchId])).rows[0];
  const n=(await tx.query("SELECT count(*)::int n FROM uppulse_price_history.observations WHERE batch_id=$1",[batch.batchId])).rows[0]?.n;
  if(old?.content_sha!==batch.contentSha||Number(old.row_count)!==batch.rows.length||Number(n)!==batch.rows.length)throw Error("PRICE_BATCH_REPLAY_CONFLICT");
  return {inserted:0,replay:true};
 }
 for(let i=0;i<batch.rows.length;i+=1000)await tx.query(`INSERT INTO uppulse_price_history.observations(batch_id,provider,merchant_key,variant_key,offer_key,
 price_cents,previous_cents,advertised_discount,currency,available,observed_at,source_updated_at,size,color,price_status)
 SELECT $1,r.provider,r."merchantKey",r."variantKey",r."offerKey",r."priceCents",r."previousCents",r."advertisedDiscount",r.currency,r.available,r."observedAt",r."sourceUpdatedAt",r.size,r.color,r.status
 FROM jsonb_to_recordset($2::jsonb) AS r(provider text,"merchantKey" text,"variantKey" text,"offerKey" text,"priceCents" bigint,"previousCents" bigint,
 "advertisedDiscount" numeric,currency text,available boolean,"observedAt" timestamptz,"sourceUpdatedAt" timestamptz,size numeric,color text,status text)`,[batch.batchId,JSON.stringify(checked.rows.slice(i,i+1000))]);
 return {inserted:batch.rows.length,replay:false};
}
