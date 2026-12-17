import test from "node:test";
import assert from "node:assert/strict";
import {DAFITI_VARIANT_SQL,NETSHOES_VARIANT_SQL,readVariantEvidence} from "./catalog-variant-evidence";
test("variant audits are aggregate, merchant scoped and read-only",async()=>{
 assert.match(DAFITI_VARIANT_SQL,/p.code='awin' AND m.external_merchant_id='17697'/);
 assert.match(DAFITI_VARIANT_SQL,/o.in_stock IS TRUE/);
 assert.match(NETSHOES_VARIANT_SQL,/m.external_merchant_id='43984'/);
 assert.match(NETSHOES_VARIANT_SQL,/v.merchant_product_id ~ \$1/);
 for(const q of [DAFITI_VARIANT_SQL,NETSHOES_VARIANT_SQL])assert.doesNotMatch(q,/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|TRUNCATE)\b/i);
 const keysA=["offerRows","products","multiVariant","differentPrices","sizePriceCandidates","colorPriceCandidates","withRawSize","withRawColor"];
 const keysB=["offerRows","skuCandidates","skuGroups","multiSizeGroups","differentPrices","reviewGroups","sampleRows"];
 const fake=(keys:string[])=>({query:async()=>({rows:[Object.fromEntries(keys.map(k=>[k,1]))]})}) as any;
 const out=await readVariantEvidence(fake(keysA),fake(keysB));
 assert.equal(out.dafiti.differentPrices,1);assert.equal(out.netshoes.sampleRows,1);assert.equal(out.dbWrites,0);assert.equal(out.published,0);
 await assert.rejects(readVariantEvidence(fake([]),fake(keysB)),/VARIANT_AUDIT_INVALID/);
});
