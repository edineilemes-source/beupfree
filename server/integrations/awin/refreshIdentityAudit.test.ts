import assert from "node:assert/strict";
import test from "node:test";
import {auditStoredRefreshIdentities} from "./refreshIdentityAudit";
const row={total:10,missing_variant:1,ambiguous_variant:1,missing_offer:1,ambiguous_offer:1,evidence_not_unique:1,exact_chain_candidates:5};
test("audit scopes provider, merchant, exact identifiers, product and evidence feed without writes",async()=>{
 let calls=0;
 const db:any={query:async(sql:string,params:unknown[])=>{calls++;assert.deepEqual(params,["feed"]);for(const x of ["WHERE feed_id=$1","v.merchant_product_id=r.merchant_product_id","v.aw_product_id=r.external_product_id","o.product_id=v.product_id","o.external_id=m.external_product_id","e.feed_id=m.feed_id"])assert.ok(sql.includes(x),x);assert.doesNotMatch(sql,/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER)\b/i);return{rows:[row]};}};
 const result=await auditStoredRefreshIdentities(db,"feed");assert.equal(result.automaticWritesAllowed,false);assert.equal(calls,1);
});
test("invalid counts or missing scope fail closed",async()=>{
 const db:any={query:async()=>({rows:[{...row,exact_chain_candidates:6}]})};
 await assert.rejects(auditStoredRefreshIdentities(db,"feed"),/AUDIT_INVALID/);
 await assert.rejects(auditStoredRefreshIdentities(db,""),/FEED_ID_REQUIRED/);
});
