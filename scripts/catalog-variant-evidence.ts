import type pg from "pg";
import {NETSHOES_SIZE_PATTERN} from "../server/integrations/rakuten/skuSize";

/** Aggregate read-only comparison of variant price evidence. No raw links,
 * product titles, GTINs or supplier identifiers leave these queries.
 * Raw AWIN size/color are evidence, not validated BR or equivalence. */
export const DAFITI_VARIANT_SQL=`WITH scoped AS MATERIALIZED (
 SELECT c.product_id, v.id variant_id, nullif(lower(btrim(v.size)),'') size,
 nullif(lower(btrim(v.colour)),'') color, o.current_price price
 FROM catalog_search_products c
 JOIN commerce_merchants m ON m.id=c.merchant_id
 JOIN commerce_providers p ON p.id=c.provider_id
 JOIN offers o ON o.product_id=c.product_id AND o.provider_id=c.provider_id AND o.merchant_id=c.merchant_id
 JOIN product_variants v ON v.id=o.variant_id AND v.product_id=o.product_id AND v.provider_id=o.provider_id AND v.merchant_id=o.merchant_id
 WHERE p.code='awin' AND m.external_merchant_id='17697'
 AND c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true
 AND o.in_stock IS TRUE AND o.is_for_sale IS DISTINCT FROM false AND o.currency='BRL' AND o.current_price>0
), groups AS (
 SELECT product_id,count(DISTINCT variant_id) variants,count(DISTINCT price) prices
 FROM scoped GROUP BY product_id
), by_color AS (
 SELECT product_id,color FROM scoped WHERE color IS NOT NULL AND size IS NOT NULL
 GROUP BY product_id,color HAVING count(DISTINCT size)>1 AND count(DISTINCT price)>1
), by_size AS (
 SELECT product_id,size FROM scoped WHERE color IS NOT NULL AND size IS NOT NULL
 GROUP BY product_id,size HAVING count(DISTINCT color)>1 AND count(DISTINCT price)>1
)
SELECT (SELECT count(*)::int FROM scoped) "offerRows",
 (SELECT count(*)::int FROM groups) "products",
 (SELECT count(*)::int FROM groups WHERE variants>1) "multiVariant",
 (SELECT count(*)::int FROM groups WHERE variants>1 AND prices>1) "differentPrices",
 (SELECT count(DISTINCT product_id)::int FROM by_color) "sizePriceCandidates",
 (SELECT count(DISTINCT product_id)::int FROM by_size) "colorPriceCandidates",
 (SELECT count(*)::int FROM scoped WHERE size IS NOT NULL) "withRawSize",
 (SELECT count(*)::int FROM scoped WHERE color IS NOT NULL) "withRawColor"`;

export const NETSHOES_VARIANT_SQL=`WITH scoped AS MATERIALIZED (
 SELECT c.product_id,c.brand_normalized,c.product_name,v.gtin,v.merchant_product_id sku,o.current_price price,
 CASE WHEN v.merchant_product_id ~ $1 AND v.gtin ~ '^[0-9]{14}$'
 THEN left(v.merchant_product_id,-3) END sku_group,
 CASE WHEN v.merchant_product_id ~ $1 AND v.gtin ~ '^[0-9]{14}$'
 THEN right(v.merchant_product_id,2)::int END size
 FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id
 JOIN offers o ON o.id=c.representative_offer_id AND o.product_id=c.product_id AND o.merchant_id=c.merchant_id AND o.provider_id=c.provider_id
 LEFT JOIN product_variants v ON v.id=o.variant_id AND v.product_id=c.product_id AND v.merchant_id=c.merchant_id AND v.provider_id=c.provider_id
 WHERE m.external_merchant_id='43984' AND m.name='Netshoes'
 AND c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true
), groups AS (
 SELECT sku_group,count(*) n,count(DISTINCT size) sizes,count(DISTINCT gtin) gtins,
 count(DISTINCT price) prices,count(DISTINCT brand_normalized) brands,count(DISTINCT product_name) names
 FROM scoped WHERE sku_group IS NOT NULL GROUP BY sku_group
)
SELECT (SELECT count(*)::int FROM scoped) "offerRows",
 (SELECT count(*)::int FROM scoped WHERE size IS NOT NULL) "skuCandidates",
 (SELECT count(*)::int FROM groups) "skuGroups",
 (SELECT count(*)::int FROM groups WHERE sizes>1) "multiSizeGroups",
 (SELECT count(*)::int FROM groups WHERE sizes>1 AND prices>1) "differentPrices",
 (SELECT count(*)::int FROM groups WHERE n<>sizes OR n<>gtins OR brands<>1 OR names<>1) "reviewGroups",
 (SELECT count(*)::int FROM scoped WHERE sku_group='SG4-01QW-006' AND size BETWEEN 39 AND 44) "sampleRows"`;

type Queryable=Pick<pg.Pool,"query">;
function checked(row:Record<string,unknown>|undefined,keys:string[]){
 if(!row||keys.some(k=>typeof row[k]!=="number"||!Number.isSafeInteger(row[k])||Number(row[k])<0))throw Error("VARIANT_AUDIT_INVALID");
 return Object.fromEntries(keys.map(k=>[k,row[k]]));
}
export async function readVariantEvidence(awin:Queryable,netshoes:Queryable){
 const [a,b]=await Promise.all([awin.query(DAFITI_VARIANT_SQL),netshoes.query(NETSHOES_VARIANT_SQL,[NETSHOES_SIZE_PATTERN])]);
 return {dafiti:checked(a.rows[0],["offerRows","products","multiVariant","differentPrices","sizePriceCandidates","colorPriceCandidates","withRawSize","withRawColor"]),
 netshoes:checked(b.rows[0],["offerRows","skuCandidates","skuGroups","multiSizeGroups","differentPrices","reviewGroups","sampleRows"]),dbWrites:0,published:0};
}
