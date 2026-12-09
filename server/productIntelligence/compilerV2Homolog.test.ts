import test from "node:test";
import assert from "node:assert/strict";
import {COMPILER_V2_ELIGIBLE_SQL,compilerV2PreviewAllowed,auditEligibleCompilerV2,type CompilerV2ReadClient} from "./compilerV2Homolog";

function mock(opts:{readOnly?:boolean;fail?:boolean}={}){
 const calls:Array<{sql:string;values?:unknown[]}>=[];let released=false;
 const db:CompilerV2ReadClient={
  async query(sql,values){
   calls.push({sql,values});
   if(sql==="SHOW transaction_read_only")return{rows:[{transaction_read_only:opts.readOnly===false?"off":"on"}]};
   if(sql===COMPILER_V2_ELIGIBLE_SQL){
    if(opts.fail)throw Error("DB_FAIL");
    return{rows:[
     {name:"Tênis Olympikus Corre 3 numero 40",brand:"Olympikus",merchant:"L1"},
     {name:"Tênis Olympikus Corre Vento 3 tamanho 40",brand:"Olympikus",merchant:"L1"},
     {name:"Tênis Mizuno Wave Titan 3 Tam 40",brand:"Mizuno",merchant:"L2"},
     {name:"Tênis Adidas Modelo Desconhecido",brand:"Adidas",merchant:"L3"},
    ]};
   }
   return{rows:[]};
  },
  release(){released=true;}
 };
 return{db,calls,wasReleased:()=>released};
}
const validEnv:NodeJS.ProcessEnv={
 NODE_ENV:"development",PORT:"5015",UPPULSE_DISABLE_EXTERNAL_JOBS:"true",
 UPPULSE_PUBLIC_CATALOG_SOURCE:"operational",UPPULSE_PREVIEW_BRAND_POLICY_ONLY:"true",
 UPPULSE_PREVIEW_SOURCE_SHA:"a".repeat(40),
};
test("route is denied in production, on port 5013, or without fixed safe preview context",()=>{
 assert.equal(compilerV2PreviewAllowed(validEnv),true);
 for(const env of [
  {...validEnv,NODE_ENV:"production"},
  {...validEnv,PORT:"5013"},
  {...validEnv,UPPULSE_DISABLE_EXTERNAL_JOBS:"false"},
  {...validEnv,UPPULSE_PUBLIC_CATALOG_SOURCE:"demo"},
  {...validEnv,UPPULSE_PREVIEW_BRAND_POLICY_ONLY:"false"},
  {...validEnv,UPPULSE_PREVIEW_SOURCE_SHA:"unpinned"},
 ])assert.equal(compilerV2PreviewAllowed(env),false);
});
test("audit is restricted to eligible catalog, read only, and never merges",async()=>{
 const x=mock();const r=await auditEligibleCompilerV2(x.db,30);
 assert.equal(r.mode,"READ_ONLY_ELIGIBLE_CATALOG_V2");
 assert.equal(r.sampleOnly,true);
 assert.equal(r.summary.inspected,4);
 assert.equal(r.summary.changed,2); // Corre Vento and Wave Titan
 assert.equal(r.summary.proposed,3);
 assert.equal(r.summary.keptOriginal,1);
 assert.equal(r.cases[1].v2Label,"Olympikus Corre Vento 3");
 assert.equal(r.cases[2].v2Label,"Mizuno Wave Titan 3");
 assert.equal(r.masterWrites,0);assert.equal(r.offerWrites,0);assert.equal(r.published,0);assert.equal(r.merged,0);
 assert.equal(r.proofOfSameProduct,false);
 assert.equal(r.cases[3].suggestedDisplay,r.cases[3].original);
 assert.ok(x.wasReleased());
 assert.equal(x.calls[0].sql,"BEGIN READ ONLY");
 assert.equal(x.calls.at(-1)?.sql,"ROLLBACK");
 assert.match(COMPILER_V2_ELIGIBLE_SQL,/universe='SNEAKER_CONFIRMED'/);
 assert.match(COMPILER_V2_ELIGIBLE_SQL,/catalog_state='CATALOG_ELIGIBLE'/);
 assert.match(COMPILER_V2_ELIGIBLE_SQL,/available=true/);
 assert.deepEqual(x.calls.find(c=>c.sql===COMPILER_V2_ELIGIBLE_SQL)?.values,[31]);
 assert.ok(x.calls.every(c=>!/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE)/i.test(c.sql)));
});
test("fail closed if transaction read-only cannot be proved and roll back on failure",async()=>{
 for(const options of [{readOnly:false},{fail:true}]){
  const x=mock(options);
  await assert.rejects(()=>auditEligibleCompilerV2(x.db,20));
  assert.equal(x.calls[0].sql,"BEGIN READ ONLY");
  assert.equal(x.calls.at(-1)?.sql,"ROLLBACK");
  assert.ok(x.wasReleased());
 }
});
test("bounded query rejects uncontrolled user counts before opening transaction",async()=>{
 const x=mock();
 for(const value of [0,-1,101,1000,NaN,1.2]){
  await assert.rejects(()=>auditEligibleCompilerV2(x.db,value));
 }
 assert.equal(x.calls.length,0);
});
