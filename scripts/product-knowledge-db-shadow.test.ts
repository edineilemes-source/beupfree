import test from "node:test";
import assert from "node:assert/strict";
import {auditRawFeedNames,type ReadOnlyClient} from "./product-knowledge-db-shadow";

function fake(readOnly="on", failRows=false){
  const queries:Array<{sql:string;values?:unknown[]}>=[], released={yes:false};
  const db:ReadOnlyClient={
    async query(sql,values){
      queries.push({sql,values});
      if(sql==="SHOW transaction_read_only")return {rows:[{transaction_read_only:readOnly}]};
      if(sql.includes("FROM commerce_merchants m"))return {rows:[
        {id:"merchant-01",externalId:"17893",name:"Loja A"},
        {id:"merchant-02",externalId:"17698",name:"Loja B"},
      ]};
      if(sql.includes("FROM commerce_raw_feed_items r WHERE r.merchant_id=$1")){
        if(failRows)throw Error("simulated database failure");
        return {rows:values?.[0]==="merchant-01"
          ?[{productName:"Tênis Nike Precision 8 Low Preto Tam 40",sourceBrand:"Nike"},
            {productName:"Nike Adidas Precision 8 Low",sourceBrand:"Adidas"}]
          :[{productName:"Tênis Fila KR7 Pro Speed Tech",sourceBrand:"Fila"}]};
      }
      return {rows:[]};
    },
    release(){released.yes=true;}
  };
  return {db,queries,released};
}
test("read-only audit covers multiple AWIN merchant feeds without Master mutation",async()=>{
  const m=fake();
  const out=await auditRawFeedNames(m.db,10);
  assert.equal(out.mode,"READ_ONLY_RAW_FEED_SHADOW");
  assert.equal(out.status,"AUDIT_COMPLETE");
  assert.equal(out.inspected,3);
  assert.equal(out.sampledMerchants,2);
  assert.equal(out.merchants[0].scanned,2);
  assert.ok(out.merchants[1].topUnreviewedTerms.some(x=>x.value==="kr7"));
  assert.equal(out.masterWrites,0);
  assert.equal(out.offerWrites,0);
  assert.equal(out.published,0);
  assert.equal(out.sampleOnly,true);
  assert.equal(m.queries[0].sql,"BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
  assert.equal(m.queries.at(-1)?.sql,"ROLLBACK");
  assert.ok(m.queries.every(x=>!/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i.test(x.sql)));
  assert.deepEqual(m.queries.filter(x=>x.sql.includes("FROM commerce_raw_feed_items r WHERE r.merchant_id=$1"))
    .map(x=>x.values),[["merchant-01",10],["merchant-02",10]]);
  assert.equal(m.released.yes,true);
  assert.ok(!JSON.stringify(out).includes("Tênis Nike Precision"));
  assert.ok(!JSON.stringify(out).includes("simulated"));
});
test("transaction must prove read-only before touching any source",async()=>{
  const m=fake("off");
  await assert.rejects(auditRawFeedNames(m.db,5),/AUDIT_READ_ONLY_UNVERIFIED/);
  assert.deepEqual(m.queries.map(x=>x.sql),[
    "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
    "SHOW transaction_read_only",
    "ROLLBACK",
  ]);
  assert.equal(m.released.yes,true);
});
test("source errors rollback and never return a success report",async()=>{
  const m=fake("on",true);
  await assert.rejects(auditRawFeedNames(m.db,5),/simulated database failure/);
  assert.equal(m.queries.at(-1)?.sql,"ROLLBACK");
  assert.equal(m.released.yes,true);
});
test("invalid sampling budget blocked without a DB transaction",async()=>{
  const m=fake();
  for(const n of [0,-1,1201,1.5,Number.NaN]){
    await assert.rejects(auditRawFeedNames(m.db,n),/AUDIT_ROW_LIMIT_INVALID/);
  }
  assert.equal(m.queries.length,0);
});
