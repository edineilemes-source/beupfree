import type pg from "pg";
type Queryable=Pick<pg.Pool,"query">;
/** Read-only historical coverage. This checks the exact raw/variant/offer
 * chain, not an inferred name match or equivalence of generated keys.
 * A complete chain is a candidate, never permission to write. */
export async function auditStoredRefreshIdentities(db:Queryable,feedId:string){
 if(!feedId.trim())throw Error("REFRESH_FEED_ID_REQUIRED");
 const rows=(await db.query(
  `WITH raw AS (
    SELECT id,provider_id,merchant_id,feed_id,external_product_id,merchant_product_id
    FROM commerce_raw_feed_items WHERE feed_id=$1
  ), variants AS (
    SELECT v.provider_id,v.merchant_id,v.merchant_product_id,v.aw_product_id,
           count(*)::int n,min(v.id) id
    FROM product_variants v
    JOIN (SELECT DISTINCT provider_id,merchant_id FROM raw) m
      USING(provider_id,merchant_id)
    GROUP BY v.provider_id,v.merchant_id,v.merchant_product_id,v.aw_product_id
  ), matched AS (
    SELECT r.*,coalesce(v.n,0) variant_count,
      CASE WHEN v.n=1 THEN v.id END variant_id
    FROM raw r LEFT JOIN variants v
      ON v.provider_id=r.provider_id AND v.merchant_id=r.merchant_id
      AND v.merchant_product_id=r.merchant_product_id
      AND v.aw_product_id=r.external_product_id
  ), offer_counts AS (
    SELECT m.id,count(o.id)::int n,min(o.id) offer_id
    FROM matched m LEFT JOIN product_variants v ON v.id=m.variant_id
    LEFT JOIN offers o ON o.variant_id=v.id AND o.product_id=v.product_id
      AND o.provider_id=m.provider_id AND o.merchant_id=m.merchant_id
      AND o.external_id=m.external_product_id
    GROUP BY m.id
  ), evidence_counts AS (
    SELECT m.id,count(e.id)::int n
    FROM matched m JOIN offer_counts o ON o.id=m.id
    LEFT JOIN offer_promotion_evidence e ON o.n=1
      AND e.offer_id=o.offer_id AND e.feed_id=m.feed_id
    GROUP BY m.id
  )
  SELECT count(*)::int total,
    count(*) FILTER(WHERE m.variant_count=0)::int missing_variant,
    count(*) FILTER(WHERE m.variant_count>1)::int ambiguous_variant,
    count(*) FILTER(WHERE m.variant_count=1 AND o.n=0)::int missing_offer,
    count(*) FILTER(WHERE m.variant_count=1 AND o.n>1)::int ambiguous_offer,
    count(*) FILTER(WHERE m.variant_count=1 AND o.n=1 AND e.n<>1)::int evidence_not_unique,
    count(*) FILTER(WHERE m.variant_count=1 AND o.n=1 AND e.n=1)::int exact_chain_candidates
    FROM matched m JOIN offer_counts o ON o.id=m.id JOIN evidence_counts e ON e.id=m.id`,[feedId])).rows;
 const r=rows[0];
 const keys=["total","missing_variant","ambiguous_variant","missing_offer","ambiguous_offer","evidence_not_unique","exact_chain_candidates"] as const;
 if(rows.length!==1||!r||keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||keys.slice(1).reduce((sum,k)=>sum+r[k],0)!==r.total)throw Error("REFRESH_IDENTITY_AUDIT_INVALID");
 return {status:"READ_ONLY_HISTORICAL_COVERAGE",...Object.fromEntries(keys.map(k=>[k,r[k]])),automaticWritesAllowed:false};
}
