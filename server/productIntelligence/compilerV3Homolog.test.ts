import {test} from "node:test";
import assert from "node:assert/strict";
import {auditCompilerV3} from "./compilerV3Homolog";
test("complete projection reconciled and rolled back",async()=>{
 const sql:string[]=[];let fetched=false,outsideFetched=false,rawFetched=false;
 const r=await auditCompilerV3({async query(s){sql.push(s);if(s.startsWith("SHOW"))return {rows:[{transaction_read_only:"on"}]};if(s.startsWith("SELECT count"))return {rows:[{total:s.includes("products p")?"1":"1"}]};if(s.startsWith("FETCH")&&s.includes("FROM v3_raw")&&!rawFetched){rawFetched=true;return {rows:[{merchant:"Loja",payload:{product_name:"Camisa Adidas",brand_name:"Adidas"}}]};}if(s.includes("FROM v3_outside")&&s.startsWith("FETCH")&&!outsideFetched){outsideFetched=true;return {rows:[{name:"Tênis Asics Jolt 5 Corrida",brand:"Asics"}]};}if(s.includes("FROM v3_catalog")&&s.startsWith("FETCH")&&!fetched){fetched=true;return {rows:[{name:"Tênis Asics Jolt 5 Corrida",brand:"Asics",merchant:"Loja",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"]}]};}return {rows:[]};}});
 assert.equal(r.summary.inspected,1);assert.equal(r.summary.eligible,1);assert.equal(r.outsideProjectionProducts,1);assert.equal(r.outsideSummary.inspected,1);assert.equal(r.outsideProjectionInspected,true);assert.equal(r.outsideSummary.eligible,1);assert.equal(r.rawComplete,true);assert.equal(r.rawSummary.inspected,1);assert.equal(r.rawSummary.excluded,1);assert.equal(r.masterWrites,0);assert.equal(sql.at(-1),"ROLLBACK");
});
test("fails closed without read only",async()=>{const sql:string[]=[];await assert.rejects(auditCompilerV3({async query(s){sql.push(s);return {rows:[]};}}));assert.equal(sql.at(-1),"ROLLBACK");});
