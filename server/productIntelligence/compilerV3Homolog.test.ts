import {test} from "node:test";
import assert from "node:assert/strict";
import {auditCompilerV3} from "./compilerV3Homolog";
test("complete projection reconciled and rolled back",async()=>{
 const sql:string[]=[];let fetched=false,outsideFetched=false,rawFetched=false;
 const r=await auditCompilerV3({async query(s){sql.push(s);if(s.startsWith("SHOW"))return {rows:[{transaction_read_only:"on"}]};if(s.startsWith("SELECT count"))return {rows:[{total:s.includes("products p")?"1":"1"}]};if(s.startsWith("FETCH")&&s.includes("FROM v3_raw")&&!rawFetched){rawFetched=true;return {rows:[{merchant:"Loja",payload:{product_name:"Camisa Adidas",brand_name:"Adidas"}}]};}if(s.includes("FROM v3_outside")&&s.startsWith("FETCH")&&!outsideFetched){outsideFetched=true;return {rows:[{name:"Tênis Asics Jolt 5 Corrida",brand:"Asics"}]};}if(s.includes("FROM v3_catalog")&&s.startsWith("FETCH")&&!fetched){fetched=true;return {rows:[{name:"Tênis Asics Jolt 5 Corrida",brand:"Asics",merchant:"Loja",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"]}]};}return {rows:[]};}});
 assert.equal(r.summary.inspected,1);assert.equal(r.summary.eligible,1);assert.equal(r.outsideProjectionProducts,1);assert.equal(r.outsideSummary.inspected,1);assert.equal(r.outsideProjectionInspected,true);assert.equal(r.outsideSummary.eligible,1);assert.equal(r.rawComplete,true);assert.equal(r.rawSummary.inspected,1);assert.equal(r.rawSummary.excluded,1);assert.equal(r.commercialAudit.summary.inspected,1);assert.equal(r.commercialAudit.summary.invalid,1);assert.equal(r.commercialAudit.writes,0);assert.equal(r.rawByMerchant[0].excluded,1);assert.equal(r.rawModelCandidates.length,0);assert.equal(r.rawReviewCandidates.length,0);assert.equal(r.masterWrites,0);assert.equal(sql.at(-1),"ROLLBACK");
});
test("fails closed without read only",async()=>{const sql:string[]=[];await assert.rejects(auditCompilerV3({async query(s){sql.push(s);return {rows:[]};}}));assert.equal(sql.at(-1),"ROLLBACK");});

import {createCommercialAuditV3} from "./compilerV3CommercialAudit";
test("commercial replay uses actual feed admission, no writes and independent label template",()=>{
 const a=createCommercialAuditV3();
 const raw={merchant_id:"12345",merchant_name:"Loja teste",product_name:"Tênis Asics Novablast 5 Corrida Preto 40",brand_name:"Asics",product_type:"Calçados - Corrida",aw_product_id:"123",merchant_product_id:"abc",aw_deep_link:"https://awin.example/affiliate",merchant_image_url:"https://image.example/tenis.jpg",search_price:"299.90",currency:"BRL",in_stock:"1","Fashion:size":"40",colour:"Preto"};
 a.add(raw,"56789","Loja");a.add({...raw,in_stock:"0"},"56789","Loja");a.add({},"","Loja");
 const r=a.report();assert.equal(r.summary.inspected,3);assert.equal(r.summary.eligible,1);assert.equal(r.summary.regularEligible,1);assert.equal(r.summary.documentedEligible,1);assert.equal(r.summary.invalid,1);
 assert.equal(r.validation.precisionMeasured,false);assert.equal(r.validation.independentLabels,0);
 assert.equal(r.validation.blindReview[0].expectedDecision,null);assert.equal("prediction" in r.validation.blindReview[0],false);
 assert.equal(r.validation.predictions.length,r.validation.blindReview.length);assert.equal(r.writes,0);
});

import {createV3AuditJobs} from "./compilerV3AuditJob";
import {setImmediate as nextTick} from "node:timers/promises";
test("long audit acknowledges immediately, deduplicates, reports progress and retains result",async()=>{
 let resolve!: (value:{ok:boolean})=>void;
 let runs=0,clock=0;
 const jobs=createV3AuditJobs(async progress=>{
  runs++;
  progress({phase:"raw",processed:500,total:1000});
  return await new Promise<{ok:boolean}>(r=>{resolve=r;});
 },()=>clock);
 assert.equal(jobs.status(),null);
 const start=jobs.start();
 assert.equal(start.status,"running");assert.equal(runs,0);
 assert.equal(jobs.start().id,start.id);
 await nextTick();
 assert.equal(runs,1);assert.equal(jobs.status()?.progress.processed,500);
 assert.equal(jobs.result(start.id).status,"running");
 resolve({ok:true});await nextTick();
 assert.equal(jobs.status()?.status,"completed");
 assert.deepEqual(jobs.result(start.id),{status:"completed",result:{ok:true}});
 assert.equal(jobs.result("other").status,"missing");
 clock=30*60*1000;assert.equal(jobs.status(),null);
});
test("failed job is visible without leaking SQL or secrets and can be retried",async()=>{
 const jobs=createV3AuditJobs(async()=>{throw Error("postgres://private:secret@host/db");});
 const first=jobs.start();await nextTick();
 assert.equal(jobs.status()?.status,"failed");assert.equal(jobs.status()?.error,"V3_AUDIT_UNAVAILABLE");
 assert.equal(jobs.result(first.id).status,"failed");assert.notEqual(jobs.start().id,first.id);
 await nextTick();
});
