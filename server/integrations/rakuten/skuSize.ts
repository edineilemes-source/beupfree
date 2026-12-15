/** Netshoes-specific pattern corroborated by operator for SG4-01QW-006.
 * Supplier-format inference, not independent verification of every SKU. */
export const NETSHOES_SIZE_SKU_VERSION="netshoes-sku-br-v1";
export const NETSHOES_SIZE_PATTERN="^[A-Z0-9]{3}-[A-Z0-9]{4}-[0-9]{3}-(1[6-9]|[2-3][0-9]|4[0-8])$";
const pattern=new RegExp(NETSHOES_SIZE_PATTERN);
export function inferNetshoesSkuSize(sku:unknown){
 if(typeof sku!=="string"||!pattern.test(sku))return null;
 return {group:sku.slice(0,-3),size:Number(sku.slice(-2)),system:"BR" as const,source:"NETSHOES_SKU_INFERRED" as const,version:NETSHOES_SIZE_SKU_VERSION};
}
export const NETSHOES_SIZE_SQL="CASE WHEN v.merchant_product_id ~ '"+NETSHOES_SIZE_PATTERN+"' AND v.gtin ~ '^[0-9]{14}$' AND cardinality(c.normalized_sizes)=0 THEN ARRAY[right(v.merchant_product_id,2)::numeric] ELSE c.normalized_sizes END";
