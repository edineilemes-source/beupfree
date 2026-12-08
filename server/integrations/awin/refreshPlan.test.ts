import test from "node:test";
import assert from "node:assert/strict";
import {planAwinRefresh} from "./refreshPlan";
import type {CommercialRefreshCandidate} from "./refreshCommercialAudit";
function raw(id:string,changes:Record<string,string>={}){
 return {merchant_id:"12345",data_feed_id:"56789",merchant_name:"Loja",product_name:"Tênis Asics Corrida Masculino Preto 40",brand_name:"Asics",product_type:"Calçados - Corrida",aw_product_id:id,merchant_product_id:id,merchant_deep_link:"https://shop.example/"+id,aw_deep_link:"https://awin.example/"+id,merchant_image_url:"https://image.example/p",search_price:"299.90",currency:"BRL",in_stock:"1","Fashion:size":"40",colour:"Preto",...changes};
}
const input=(...values:Record<string,string>[])=>values.map((raw,i)=>({raw,rowNumber:i+1}));
const source={merchant:"12345",feed:"56789",count:5};
test("incremental plan distinguishes stable prices, stock, changed identity, new and missing",async()=>{
 const previous=[raw("1"),raw("2"),raw("3"),raw("4"),raw("5")].map(raw=>({raw}));
 const next=input(raw("1"),raw("2",{search_price:"269.90"}),raw("3",{in_stock:"0"}),raw("4",{merchant_deep_link:"https://shop.example/changed"}),raw("6"));
 const r=await planAwinRefresh(source,previous,next);
 assert.equal(r.counts.unchangedEligible,1);
 assert.equal(r.counts.commercialChangeCandidate,1);
 assert.equal(r.counts.existingNoLongerEligible,1);
 assert.equal(r.counts.identityChangeReview,1);
 assert.equal(r.counts.newEligible,1);
 assert.equal(r.counts.missingFromCompleteFeed,1);
 assert.equal(r.counts.unresolvedEligible,4);
 assert.equal(r.catalogWrites,0);assert.equal(r.automaticDeactivationAllowed,false);
});
test("incomplete, duplicated, foreign or invalid snapshots never yield a plan",async()=>{
 const base=[{raw:raw("1")}];
 for(const rows of [input(raw("1")),input(raw("1"),raw("1")),input(raw("1"),raw("2",{data_feed_id:"99999"})),input(raw("1"),raw("2",{aw_deep_link:""}))]){
  await assert.rejects(planAwinRefresh({...source,count:2},base,rows));
 }
});

test("commercial candidates carry prior and new price evidence but not raw payload",async()=>{
 const candidates:CommercialRefreshCandidate[]=[];
 const r=await planAwinRefresh({...source,count:1},[{raw:raw("1")}],input(raw("1",{search_price:"249.90"})),c=>candidates.push(c));
 assert.equal(r.counts.commercialChangeCandidate,1);
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].previous.currentPrice,299.90);
 assert.equal(candidates[0].next.currentPrice,249.90);
 assert.equal(candidates[0].next.status,"REGULAR_PRICE");
 assert.equal(candidates[0].available,true);
 assert.equal("raw" in candidates[0],false);
});
