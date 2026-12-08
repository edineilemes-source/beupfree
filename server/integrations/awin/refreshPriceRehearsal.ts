/** First transactional price rehearsal, deliberately limited to CI temporary
 * tables and one offer per product/merchant. Never invokes a real catalog
 * or COMMIT. Multi-offer representative selection is a subsequent gate.
 */
import type pg from "pg";
import {auditCommercialRefreshCandidates,type CommercialRefreshCandidate} from "./refreshCommercialAudit";
import {evaluateCommercialPrice} from "./operationalCatalog";
export async function rehearseCommercialPrice(db:pg.PoolClient,feedId:string,candidate:CommercialRefreshCandidate,forceFailure=false){
 if(process.env.GITHUB_ACTIONS!=="true")throw Error("PRICE_REHEARSAL_CI_ONLY");
 const scope=(await db.query("SELECT current_database() db,current_user usr,current_setting('server_version_num')::int version")).rows[0];
 if(scope.db!=="uppulse_refresh_fixture"||scope.usr!=="fixture"||scope.version<170000||scope.version>=180000)throw Error("PRICE_REHEARSAL_DB_SCOPE");
 const temp=await db.query("SELECT count(*)::int n FROM pg_class WHERE relnamespace=pg_my_temp_schema() AND relname=ANY($1::text[]) AND relkind='r'",[["commerce_feeds","commerce_raw_feed_items","product_variants","offers","offer_promotion_evidence","catalog_search_products"]]);
 if(temp.rows[0].n!==6)throw Error("PRICE_REHEARSAL_TEMP_SCOPE");
 const next=evaluateCommercialPrice({currentPrice:candidate.next.currentPrice,previousPrice:candidate.next.previousPrice,discountPercent:candidate.next.discountPercent,currency:"BRL"});
 if(next.status!==candidate.next.status||next.discountPercent!==candidate.next.discountPercent||next.status==="REVIEW_REQUIRED")throw Error("PRICE_REHEARSAL_PRICE_INVALID");
 await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
 try{
  await db.query("SET LOCAL search_path=pg_temp,pg_catalog");
  const check=await auditCommercialRefreshCandidates(db,feedId,[candidate]);
  if(check.counts.readyPriceChange!==1)throw Error("PRICE_REHEARSAL_PREFLIGHT_BLOCKED");
  const match=await db.query(`SELECT o.id offer_id,o.product_id,o.merchant_id,o.provider_id,e.id evidence_id,c.id projection_id
   FROM pg_temp.commerce_feeds f
   JOIN pg_temp.commerce_raw_feed_items r ON r.feed_id=f.id AND r.provider_id=f.provider_id AND r.merchant_id=f.merchant_id
   JOIN pg_temp.product_variants v ON v.provider_id=r.provider_id AND v.merchant_id=r.merchant_id AND v.aw_product_id=r.external_product_id AND v.merchant_product_id=r.merchant_product_id
   JOIN pg_temp.offers o ON o.variant_id=v.id AND o.product_id=v.product_id AND o.provider_id=v.provider_id AND o.merchant_id=v.merchant_id AND o.external_id=r.external_product_id
   JOIN pg_temp.offer_promotion_evidence e ON e.offer_id=o.id AND e.feed_id=f.id
   JOIN pg_temp.catalog_search_products c ON c.product_id=o.product_id AND c.merchant_id=o.merchant_id AND c.provider_id=o.provider_id AND c.representative_offer_id=o.id
   WHERE f.id=$1 AND r.external_product_id=$2 AND r.merchant_product_id=$3
   AND c.current_price=e.current_price AND c.previous_price=e.old_price AND c.discount_percent=e.discount_percent AND c.promotion_status=e.promotion_status AND c.available IS TRUE
   AND o.in_stock IS TRUE AND o.is_for_sale IS DISTINCT FROM false
   AND (SELECT count(*) FROM pg_temp.offers other WHERE other.product_id=o.product_id AND other.merchant_id=o.merchant_id)=1
   FOR UPDATE OF o,e,c`,[feedId,candidate.awId,candidate.merchantSku]);
  if(match.rows.length!==1)throw Error("PRICE_REHEARSAL_PROJECTION_SCOPE");
  const m=match.rows[0],old=next.previousPrice??next.currentPrice;
  const type=next.status==="REGULAR_PRICE"?"AWIN_FEED_CURRENT_ONLY":"AWIN_FEED_DISCOUNT";
  const updated=await db.query("UPDATE pg_temp.offers SET current_price=$2,original_price=$3,discount_percent=round($4::numeric),savings_percent=$4,saving=coalesce($3::numeric,$2::numeric)-$2::numeric WHERE id=$1 AND product_id=$5 AND merchant_id=$6 AND provider_id=$7",[m.offer_id,next.currentPrice,next.previousPrice,next.discountPercent,m.product_id,m.merchant_id,m.provider_id]);
  if(updated.rowCount!==1)throw Error("PRICE_REHEARSAL_OFFER_COUNT");
  // Original price remains null when feed has no previous price. Compatibility
  // evidence/projection uses current price for a regular-price offer.
  const evidence=await db.query("UPDATE pg_temp.offer_promotion_evidence SET current_price=$2,old_price=$3,discount_percent=$4,promotion_status=$5,promotion_evidence_type=$6 WHERE id=$1 AND offer_id=$7 AND feed_id=$8",[m.evidence_id,next.currentPrice,old,next.discountPercent,next.status,type,m.offer_id,feedId]);
  if(evidence.rowCount!==1)throw Error("PRICE_REHEARSAL_EVIDENCE_COUNT");
  if(forceFailure)throw Error("PRICE_REHEARSAL_INJECTED_FAILURE");
  const projection=await db.query("UPDATE pg_temp.catalog_search_products SET current_price=$2,previous_price=$3,discount_percent=$4,promotion_status=$5 WHERE id=$1 AND representative_offer_id=$6 AND merchant_id=$7 AND provider_id=$8",[m.projection_id,next.currentPrice,old,next.discountPercent,next.status,m.offer_id,m.merchant_id,m.provider_id]);
  if(projection.rowCount!==1)throw Error("PRICE_REHEARSAL_PROJECTION_COUNT");
  const final=await db.query("SELECT count(*)::int n FROM pg_temp.offers o JOIN pg_temp.offer_promotion_evidence e ON e.offer_id=o.id JOIN pg_temp.catalog_search_products c ON c.representative_offer_id=o.id WHERE o.id=$1 AND o.current_price=e.current_price AND c.current_price=e.current_price AND c.previous_price=e.old_price AND c.discount_percent=e.discount_percent AND c.promotion_status=e.promotion_status AND e.current_price=$2 AND e.old_price=$3 AND e.discount_percent=$4",[m.offer_id,next.currentPrice,old,next.discountPercent]);
  if(final.rows[0].n!==1)throw Error("PRICE_REHEARSAL_INTEGRITY");
  return {mode:"SYNTHETIC_PRICE_ROLLBACK_REHEARSAL",offers:1,evidence:1,projection:1,committed:false};
 }finally{await db.query("ROLLBACK");}
}
