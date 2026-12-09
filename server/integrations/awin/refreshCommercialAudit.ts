/** Candidate-level price preflight. No INSERT/UPDATE, publication or deactivation.
 * Previous raw evidence must agree with exactly one persisted chain. The new
 * price is not written here; projection and transactional replay remain gates.
 */
import type pg from "pg";
import type {CommercialPriceEvaluation} from "./operationalCatalog";
import type {RawPriceReplay} from "./refreshPriceSource";
type Queryable=Pick<pg.Pool,"query">;
export type CommercialRefreshCandidate={awId:string;merchantSku:string;previous:CommercialPriceEvaluation;next:CommercialPriceEvaluation;available:boolean;rawPriceReplay?:RawPriceReplay|null};
const cents=(v:number|null):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=99_999_999.99&&Math.abs(v*100-Math.round(v*100))<0.000001;
function qualified(p:CommercialPriceEvaluation){
 return cents(p.currentPrice)&&(
  p.status==="REGULAR_PRICE"&&(p.previousPrice===null||p.previousPrice===p.currentPrice)&&p.discountPercent===0||
  p.status==="PROMOTION_CONFIRMED"&&cents(p.previousPrice)&&p.previousPrice>p.currentPrice&&Number.isFinite(p.discountPercent)&&p.discountPercent>0&&p.discountPercent<100
 );
}
const compatibleOld=(p:CommercialPriceEvaluation)=>p.previousPrice??p.currentPrice;
export async function auditCommercialRefreshCandidates(db:Queryable,feedId:string,candidates:CommercialRefreshCandidate[],requireRawReplay=false){
 if(!feedId.trim()||candidates.length>10_000)throw Error("COMMERCIAL_PREFLIGHT_SCOPE_INVALID");
 const counts={sourceReview:0,notPriceChange:0,chainReview:0,baselinePriceMismatch:0,readyPriceChange:0};
 const rows:{aw_id:string;sku:string;previous_current:number|null;previous_old:number|null;previous_discount:number;previous_status:string}[]=[];
 const seen=new Set<string>();
 for(const c of candidates){
  if(!c.awId.trim()||!c.merchantSku.trim()||c.awId.length>512||c.merchantSku.length>512||!c.available||!qualified(c.previous)||!qualified(c.next)){
   counts.sourceReview++;continue;
  }
  const key=JSON.stringify([c.awId,c.merchantSku]);
  if(seen.has(key))throw Error("COMMERCIAL_PREFLIGHT_DUPLICATE_CANDIDATE");
  seen.add(key);
  if(c.previous.currentPrice===c.next.currentPrice&&compatibleOld(c.previous)===compatibleOld(c.next)&&c.previous.discountPercent===c.next.discountPercent&&c.previous.status===c.next.status){
   counts.notPriceChange++;continue;
  }
  if(requireRawReplay&&!c.rawPriceReplay){counts.sourceReview++;continue;}
  rows.push({aw_id:c.awId,sku:c.merchantSku,previous_current:c.previous.currentPrice,previous_old:compatibleOld(c.previous),previous_discount:c.previous.discountPercent,previous_status:c.previous.status});
 }
 if(rows.length){
  const result=await db.query(`WITH candidates AS (
   SELECT * FROM jsonb_to_recordset($2::jsonb) AS c(aw_id text,sku text,previous_current numeric,previous_old numeric,previous_discount numeric,previous_status text)
  ), checked AS (
   SELECT CASE
    WHEN f.id IS NULL OR r.n<>1 OR r.feed_id IS DISTINCT FROM f.id OR v.n<>1 OR o.n<>1 OR e.n<>1 OR e.feed_id IS DISTINCT FROM f.id THEN 'chain_review'
    WHEN NOT coalesce(o.currency='BRL' AND o.current_price=c.previous_current AND e.current_price=c.previous_current
      AND e.old_price=c.previous_old AND e.discount_percent=c.previous_discount AND e.status=c.previous_status,false) THEN 'baseline_mismatch'
    ELSE 'ready' END disposition
   FROM candidates c
   LEFT JOIN commerce_feeds f ON f.id=$1
   LEFT JOIN LATERAL (
    SELECT count(*)::int n,min(r.feed_id) feed_id FROM commerce_raw_feed_items r
    WHERE r.provider_id=f.provider_id AND r.merchant_id=f.merchant_id AND r.external_product_id=c.aw_id AND r.merchant_product_id=c.sku
   ) r ON true
   LEFT JOIN LATERAL (
    SELECT count(*)::int n,min(v.id) id,min(v.product_id) product_id FROM product_variants v
    WHERE v.provider_id=f.provider_id AND v.merchant_id=f.merchant_id AND v.aw_product_id=c.aw_id AND v.merchant_product_id=c.sku
   ) v ON true
   LEFT JOIN LATERAL (
    SELECT count(*)::int n,min(o.id) id,min(o.current_price) current_price,min(o.currency) currency FROM offers o
    WHERE v.n=1 AND o.variant_id=v.id AND o.product_id=v.product_id AND o.provider_id=f.provider_id AND o.merchant_id=f.merchant_id AND o.external_id=c.aw_id
   ) o ON true
   LEFT JOIN LATERAL (
    SELECT count(*)::int n,min(e.feed_id) feed_id,min(e.current_price) current_price,min(e.old_price) old_price,min(e.discount_percent) discount_percent,min(e.promotion_status) status
    FROM offer_promotion_evidence e WHERE o.n=1 AND e.offer_id=o.id
   ) e ON true
  )
  SELECT count(*) FILTER(WHERE disposition='chain_review')::int chain_review,
   count(*) FILTER(WHERE disposition='baseline_mismatch')::int baseline_mismatch,
   count(*) FILTER(WHERE disposition='ready')::int ready FROM checked`,[feedId,JSON.stringify(rows)]);
  const v=result.rows[0];
  if(result.rows.length!==1||!v||["chain_review","baseline_mismatch","ready"].some(k=>!Number.isSafeInteger(v[k])||v[k]<0)||v.chain_review+v.baseline_mismatch+v.ready!==rows.length)throw Error("COMMERCIAL_PREFLIGHT_PARTITION_INVALID");
  counts.chainReview=v.chain_review;counts.baselinePriceMismatch=v.baseline_mismatch;counts.readyPriceChange=v.ready;
 }
 return {mode:"COMMERCIAL_PRICE_PREFLIGHT_READ_ONLY",candidateCount:candidates.length,counts,automaticWritesAllowed:false,catalogWrites:0,published:0};
}
