import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  HOMOLOGATION_CASES,HOMOLOGATION_GROUPS,
  runHomologationReadOnly,completeHomologationReport
} from "./homologationSuite";
import {SELECTED_FOOTWEAR_BRANDS} from "@shared/product-knowledge/brand-policy";
import {SPORT_FILTER_OPTIONS} from "@shared/product-knowledge/sports-taxonomy";

test("one inventory includes all consolidated and pending business areas, without duplicates",()=>{
  assert.ok(HOMOLOGATION_CASES.length>=45);
  const ids=HOMOLOGATION_CASES.map(x=>x.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ["compiler","compiler-v2","alias","query","shadow-v2","shadow-v21","cross-store-auto",
    "staging","publication","master-review","organizer","comparison","worth","favorites",
    "assistant","price-history","alert","personal","influencers","repo-worktree",
    "backup","devcontainer","hostinger","brand-ingest","coverage-sports"]){
    assert.ok(ids.includes(id),"missing homologation scenario "+id);
  }
  assert.ok(HOMOLOGATION_GROUPS.length>=6);
  assert.ok(HOMOLOGATION_CASES.filter(x=>x.mode==="pending").length>=10);
  assert.ok(HOMOLOGATION_CASES.filter(x=>x.mode==="assisted").length>=10);
});

test("single run uses same-origin forwarded-port auth without write requests or external endpoints",async()=>{
  const seen:string[]=[];
  const product={
    id:"p1",mainName:"Olympikus Corre 4",demonstrative:false,
    bestOffer:{id:"o1",currentPrice:350,discountPercent:0,priceState:"REGULAR_PRICE",
      originalPrice:null,demonstrative:false}
  };
  const payload={
    total:42,limit:3,catalogSource:"operational",
    selectedBrandPolicy:true,demonstrative:false,
    products:[product],
    facets:{
      brands:SELECTED_FOOTWEAR_BRANDS.map(x=>({label:x.canonical,count:1})),
      modalidades:SPORT_FILTER_OPTIONS.map(x=>({label:x,count:0})),
      merchants:[{label:"Olympikus BR",count:42}]
    }
  };
  const fake=async (input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input);seen.push(url);
    assert.equal(init?.method,"GET");
    assert.equal(init?.credentials,"same-origin");
    let status=200,data:any=payload;
    if(url.includes("modalidade=Golfe")||url.includes("marca=Marca%20Nao"))data={...payload,total:0,products:[]};
    if(url.includes("limit=2&offset=2"))data={...payload,limit:2};
    if(url==="/api/products/p1")data={...product};
    if(url==="/api/admin/awin-feeds/status"){status=403;data={error:"restricted"}}
    if(url==="/api/homolog/compiler-v2?limit=40")data={
      mode:"READ_ONLY_ELIGIBLE_CATALOG_V2",sampleOnly:true,
      masterWrites:0,offerWrites:0,merged:0,published:0,
      cases:[{original:"Olympikus Corre Vento 3"}],summary:{inspected:1}
    };
    return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
  };
  const results=await runHomologationReadOnly(fake as typeof fetch);
  assert.ok(seen.every(url=>url.startsWith("/api/")),"all GET URLs must be relative same-origin paths");
  const failures=results.filter(x=>x.status==="failed");
  assert.deepEqual(failures,[],JSON.stringify(failures));
  for(const id of ["env","brands","sports","prices","sports-invalid","brand-invalid",
    "detail","safe-admin","compiler","compiler-v2","alias","query"]){
    assert.equal(results.find(x=>x.id===id)?.status,"passed",id);
  }
  assert.ok(seen.length>=6);
  assert.ok(!seen.some(x=>/\/process|\/upload|\/merge|\/collect|\/click/.test(x)));
});

test("manual and non-implemented functionality never inherits green from automated checks",()=>{
  const report=completeHomologationReport(
    [{id:"brands",status:"passed",explanation:"37 marcas"}],
    {favorites:true,"compiler-publish":true},
    {favorites:"Validado sem erros"}
  );
  const byId=(id:string)=>report.cases.find(x=>x.id===id);
  assert.equal(byId("brands")?.status,"passed");
  assert.equal(byId("favorites")?.status,"manually_confirmed");
  assert.equal(byId("compiler-publish")?.status,"blocked");
  assert.equal(byId("price-history")?.status,"blocked");
  assert.equal(byId("comparison")?.status,"unverified");
  assert.equal(byId("favorites")?.note,"Validado sem erros");
});

test("homologation page auto-executes exactly once and blocks exporting an unexecuted report",()=>{
  const page=readFileSync("client/src/pages/HomologacaoGeral.tsx","utf8");
  assert.match(page,/useEffect\(\(\)=>\{/);
  assert.match(page,/started\.current=true;/);
  assert.match(page,/void executeAll\(\);/);
  assert.match(page,/if\(!canExport\)return;/);
  assert.match(page,/onClick=\{downloadReport\} disabled=\{!canExport\}/);
  assert.match(page,/onClick=\{\(\)=>void copyReport\(\)\} disabled=\{!canExport\}/);
});
test("report carries authoritative execution state instead of disguising unrun checks",()=>{
  const empty=completeHomologationReport([],{},{},"2026-12-02T01:00:00.000Z");
  assert.equal(empty.executionState,"not_executed_or_incomplete");
  assert.equal(empty.automaticChecksCount,0);
  assert.equal(empty.generatedAt,"2026-12-02T01:00:00.000Z");
  const enough=HOMOLOGATION_CASES.filter(x=>x.mode==="automatic").map(x=>({
    id:x.id,status:"unverified" as const,explanation:"No evidence"
  }));
  const complete=completeHomologationReport(enough,{},{});
  assert.equal(complete.executionState,"completed");
  assert.equal(complete.automaticChecksCount,18);
  assert.equal(complete.cases.length,50);
});
