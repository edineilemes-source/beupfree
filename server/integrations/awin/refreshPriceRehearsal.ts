/** CI temporary-table rehearsal, including multi-offer representative selection. Always rolls back. */
import type pg from "pg";
import {auditCommercialRefreshCandidates,type CommercialRefreshCandidate} from "./refreshCommercialAudit";
import {evaluateCommercialPrice,type CommercialPriceEvaluation} from "./operationalCatalog";
import {normalizeAwinItem,isInvalidAwinItem} from "./normalize";
import {verifyRawPriceReplay} from "./refreshPriceSource";
import {chooseRepresentativeOffer,type RepresentativeOfferInput} from "../../catalogSearchProjection/builder";
function checkRawPrice(raw:Record<string,string>,candidate:CommercialRefreshCandidate,expected:CommercialPriceEvaluation){
 const item=normalizeAwinItem({raw,rowNumber:1},{feedId:raw.data_feed_id??""});
 if(isInvalidAwinItem(item)||item.raw.awProductId!==candidate.awId||item.raw.merchantProductId!==candidate.merchantSku||item.offer.availability.inStock!==true||item.offer.availability.isForSale===false)throw Error("PRICE_REHEARSAL_RAW_IDENTITY");
 const price=evaluateCommercialPrice({currentPrice:item.offer.currentPrice,previousPrice:item.offer.prices.old,discountPercent:item.offer.prices.savingsPercent,currency:item.offer.currency});
 if(price.status!==expected.status||price.currentPrice!==expected.currentPrice||price.previousPrice!==expected.previousPrice||price.discountPercent!==expected.discountPercent)throw Error("PRICE_REHEARSAL_RAW_PRICE_MISMATCH");
 return item.raw.identityHash;
}
type GroupOffer=RepresentativeOfferInput & {evidenceCount:number;validChain:boolean};
async function readGroup(db:pg.PoolClient,product:string,merchant:string,provider:string):Promise<GroupOffer[]>{
 const result=await db.query(`SELECT o.id "offerId", (o.in_stock IS TRUE AND o.is_for_sale IS DISTINCT FROM false) "inStock",o.currency,o.current_price::float8 "currentPrice",e.old_price::float8 "previousPrice",e.discount_percent::float8 "discountPercent",e.promotion_status "promotionStatus",
 e.n "evidenceCount",coalesce(o.provider_id=$3 AND v.id IS NOT NULL AND e.current_price=o.current_price AND f.id IS NOT NULL,false) "validChain"
 FROM pg_temp.offers o
 LEFT JOIN pg_temp.product_variants v ON v.id=o.variant_id AND v.product_id=o.product_id AND v.provider_id=o.provider_id AND v.merchant_id=o.merchant_id
 LEFT JOIN LATERAL (SELECT count(*)::int n,min(e.feed_id) feed_id,min(e.current_price) current_price,min(e.old_price) old_price,min(e.discount_percent) discount_percent,min(e.promotion_status) promotion_status FROM pg_temp.offer_promotion_evidence e WHERE e.offer_id=o.id) e ON true
 LEFT JOIN pg_temp.commerce_feeds f ON f.id=e.feed_id AND f.provider_id=o.provider_id AND f.merchant_id=o.merchant_id
 WHERE o.product_id=$1 AND o.merchant_id=$2 ORDER BY o.id FOR UPDATE OF o`,[product,merchant,provider]);
 const rows:GroupOffer[]=result.rows;
 if(!rows.length||rows.some(r=>r.evidenceCount!==1||!r.validChain||!Number.isFinite(r.currentPrice)||!Number.isFinite(r.previousPrice)||!Number.isFinite(r.discountPercent)))throw Error("PRICE_REHEARSAL_GROUP_SCOPE");
 return rows;
}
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
  const match=await db.query(`SELECT r.id raw_id,o.id offer_id,o.product_id,o.merchant_id,o.provider_id,e.id evidence_id,c.id projection_id,c.representative_offer_id prior_offer,c.current_price::float8 prior_current,c.previous_price::float8 prior_old,c.discount_percent::float8 prior_discount,c.promotion_status prior_status
   FROM pg_temp.commerce_feeds f
   JOIN pg_temp.commerce_raw_feed_items r ON r.feed_id=f.id AND r.provider_id=f.provider_id AND r.merchant_id=f.merchant_id
   JOIN pg_temp.product_variants v ON v.provider_id=r.provider_id AND v.merchant_id=r.merchant_id AND v.aw_product_id=r.external_product_id AND v.merchant_product_id=r.merchant_product_id
   JOIN pg_temp.offers o ON o.variant_id=v.id AND o.product_id=v.product_id AND o.provider_id=v.provider_id AND o.merchant_id=v.merchant_id AND o.external_id=r.external_product_id
   JOIN pg_temp.offer_promotion_evidence e ON e.offer_id=o.id AND e.feed_id=f.id
   JOIN pg_temp.catalog_search_products c ON c.product_id=o.product_id AND c.merchant_id=o.merchant_id AND c.provider_id=o.provider_id
   WHERE f.id=$1 AND r.external_product_id=$2 AND r.merchant_product_id=$3
   AND c.available IS TRUE
   AND o.in_stock IS TRUE AND o.is_for_sale IS DISTINCT FROM false
   FOR UPDATE OF r,o,e,c`,[feedId,candidate.awId,candidate.merchantSku]);
  if(match.rows.length!==1)throw Error("PRICE_REHEARSAL_PROJECTION_SCOPE");
  const m=match.rows[0],old=next.previousPrice??next.currentPrice;
  const before=chooseRepresentativeOffer(await readGroup(db,m.product_id,m.merchant_id,m.provider_id));
  if(!before||before.offerId!==m.prior_offer||before.currentPrice!==m.prior_current||before.previousPrice!==m.prior_old||before.discountPercent!==m.prior_discount||before.promotionStatus!==m.prior_status)throw Error("PRICE_REHEARSAL_PROJECTION_BASELINE");
  const replay=candidate.rawPriceReplay;
  if(replay){
   const stored=(await db.query("SELECT raw_payload,identity_hash,content_hash FROM pg_temp.commerce_raw_feed_items WHERE id=$1 AND feed_id=$2 FOR UPDATE",[m.raw_id,feedId])).rows[0];
   if(!stored||!stored.raw_payload||typeof stored.raw_payload!=="object"||Array.isArray(stored.raw_payload)||Object.values(stored.raw_payload).some(v=>typeof v!=="string"))throw Error("PRICE_REHEARSAL_RAW_INVALID");
   const raw=stored.raw_payload as Record<string,string>;
   const payload=verifyRawPriceReplay(raw,stored.identity_hash,stored.content_hash,replay);
   if(checkRawPrice(raw,candidate,candidate.previous)!==replay.identityHash||checkRawPrice(payload,candidate,next)!==replay.identityHash)throw Error("PRICE_REHEARSAL_RAW_IDENTITY");
   const rawUpdated=await db.query("UPDATE pg_temp.commerce_raw_feed_items SET raw_payload=$2::jsonb,content_hash=$3 WHERE id=$1 AND feed_id=$4 AND identity_hash=$5 AND content_hash=$6",[m.raw_id,JSON.stringify(payload),replay.nextContentHash,feedId,replay.identityHash,replay.expectedContentHash]);
   if(rawUpdated.rowCount!==1)throw Error("PRICE_REHEARSAL_RAW_COUNT");
  }
  const type=next.status==="REGULAR_PRICE"?"AWIN_FEED_CURRENT_ONLY":"AWIN_FEED_DISCOUNT";
  const updated=await db.query("UPDATE pg_temp.offers SET current_price=$2,original_price=$3,discount_percent=round($4::numeric),savings_percent=$4,saving=coalesce($3::numeric,$2::numeric)-$2::numeric WHERE id=$1 AND product_id=$5 AND merchant_id=$6 AND provider_id=$7",[m.offer_id,next.currentPrice,next.previousPrice,next.discountPercent,m.product_id,m.merchant_id,m.provider_id]);
  if(updated.rowCount!==1)throw Error("PRICE_REHEARSAL_OFFER_COUNT");
  // Original price remains null when feed has no previous price. Compatibility
  // evidence/projection uses current price for a regular-price offer.
  const evidence=await db.query("UPDATE pg_temp.offer_promotion_evidence SET current_price=$2,old_price=$3,discount_percent=$4,promotion_status=$5,promotion_evidence_type=$6 WHERE id=$1 AND offer_id=$7 AND feed_id=$8",[m.evidence_id,next.currentPrice,old,next.discountPercent,next.status,type,m.offer_id,feedId]);
  if(evidence.rowCount!==1)throw Error("PRICE_REHEARSAL_EVIDENCE_COUNT");
  if(forceFailure)throw Error("PRICE_REHEARSAL_INJECTED_FAILURE");
  const winner=chooseRepresentativeOffer(await readGroup(db,m.product_id,m.merchant_id,m.provider_id));
  if(!winner)throw Error("PRICE_REHEARSAL_NO_REPRESENTATIVE");
  const projection=await db.query("UPDATE pg_temp.catalog_search_products SET current_price=$2,previous_price=$3,discount_percent=$4,promotion_status=$5,representative_offer_id=$6 WHERE id=$1 AND representative_offer_id=$7 AND merchant_id=$8 AND provider_id=$9 AND product_id=$10",[m.projection_id,winner.currentPrice,winner.previousPrice,winner.discountPercent,winner.promotionStatus,winner.offerId,m.prior_offer,m.merchant_id,m.provider_id,m.product_id]);
  if(projection.rowCount!==1)throw Error("PRICE_REHEARSAL_PROJECTION_COUNT");
  const changed=await db.query("SELECT count(*)::int n FROM pg_temp.offers o JOIN pg_temp.offer_promotion_evidence e ON e.offer_id=o.id WHERE o.id=$1 AND e.feed_id=$2 AND o.current_price=e.current_price AND e.current_price=$3 AND e.old_price=$4 AND e.discount_percent=$5 AND e.promotion_status=$6",[m.offer_id,feedId,next.currentPrice,old,next.discountPercent,next.status]);
  if(changed.rows[0].n!==1)throw Error("PRICE_REHEARSAL_CHANGED_OFFER_INTEGRITY");
  const final=await db.query("SELECT count(*)::int n FROM pg_temp.offers o JOIN pg_temp.offer_promotion_evidence e ON e.offer_id=o.id JOIN pg_temp.catalog_search_products c ON c.representative_offer_id=o.id WHERE c.id=$1 AND o.id=$2 AND o.current_price=e.current_price AND c.current_price=e.current_price AND c.previous_price=e.old_price AND c.discount_percent=e.discount_percent AND c.promotion_status=e.promotion_status",[m.projection_id,winner.offerId]);
  if(final.rows[0].n!==1)throw Error("PRICE_REHEARSAL_INTEGRITY");
  if(replay){const rawCheck=await db.query("SELECT count(*)::int n FROM pg_temp.commerce_raw_feed_items WHERE id=$1 AND feed_id=$2 AND identity_hash=$3 AND content_hash=$4",[m.raw_id,feedId,replay.identityHash,replay.nextContentHash]);if(rawCheck.rows[0].n!==1)throw Error("PRICE_REHEARSAL_RAW_INTEGRITY");}
  return {mode:"SYNTHETIC_PRICE_ROLLBACK_REHEARSAL",offers:1,evidence:1,projection:1,representativeChanged:winner.offerId!==before.offerId,committed:false};
 }finally{await db.query("ROLLBACK");}
}
