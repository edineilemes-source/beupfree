import assert from "node:assert/strict";
import {test} from "node:test";
import {normalizeAwinItem,isInvalidAwinItem} from "./normalize";
import {assessAwinCompilerV3,createV3FeedKnowledge} from "./compilerV3Admission";
function item(changes:Record<string,string>={}){
 const raw={merchant_id:"12345",merchant_name:"Loja teste",product_name:"Tênis Asics Novablast 5 Corrida Preto 40",
  brand_name:"Asics",product_type:"Calçados - Corrida",aw_product_id:"123",merchant_product_id:"abc",
  aw_deep_link:"https://awin.example/affiliate",merchant_image_url:"https://image.example/tenis.jpg",
  search_price:"299.90",currency:"BRL",in_stock:"1","Fashion:size":"40",colour:"Preto",...changes};
 const v=normalizeAwinItem({raw,rowNumber:1},{feedId:"56789"});if(isInvalidAwinItem(v))throw Error("fixture");return v;
}
test("known model: structured family, generation and sport, regular price remains valid",()=>{
 const r=assessAwinCompilerV3(item());
 assert.equal(r.eligibility.status,"IN_SCOPE_CONFIRMED");
 assert.equal(r.price.status,"REGULAR_PRICE");
 assert.equal(r.modelIdentity?.family,"Novablast");
 assert.equal(r.modelIdentity?.generation,"5");
 assert.deepEqual(r.modelIdentity?.sports,["Corrida e Caminhada"]);
 assert.equal(r.variantEvidence.sizeFromFeed,"40");assert.equal(r.masterMergeAllowed,false);assert.equal(r.publishAllowed,false);
});
test("same model different color and size: same model group but never a variant or master merge",()=>{
 const a=assessAwinCompilerV3(item()),b=assessAwinCompilerV3(item({product_name:"Tênis Asics Novablast 5 Corrida Azul 42","Fashion:size":"42",colour:"Azul",merchant_product_id:"def"}));
 assert.equal(a.modelIdentity?.modelKey,b.modelIdentity?.modelKey);
 assert.notDeepEqual(a.variantEvidence,b.variantEvidence);
 assert.equal(b.masterMergeAllowed,false);
});
test("legacy failures cannot be overridden by V3",()=>{
 for(const changes of [{in_stock:"0"},{merchant_image_url:""},{savings_percent:"30"},{brand_name:""},{brand_name:"Nike"}]){
  assert.notEqual(assessAwinCompilerV3(item(changes)).eligibility.status,"IN_SCOPE_CONFIRMED",JSON.stringify(changes));
 }
});
test("outside selected brands, casual and clothing excluded; unknown model not approved by frequency",()=>{
 for(const changes of [{brand_name:"Moleca",product_name:"Tênis Moleca Corrida"},{brand_name:"Adidas",product_name:"Tênis Adidas VL Court 3.0"},{product_name:"Camiseta Asics Corrida"}]){
  assert.equal(assessAwinCompilerV3(item(changes)).eligibility.status,"OUT_OF_SCOPE_CONFIRMED",JSON.stringify(changes));
 }
 const unknown=assessAwinCompilerV3(item({product_name:"Tênis Asics Jolt 5 Corrida"}));
 assert.equal(unknown.modelIdentity,null);assert.ok(unknown.researchExpression);
 const k=createV3FeedKnowledge();k.add(unknown);k.add(unknown);k.add(assessAwinCompilerV3(item()));
 const report=k.report();assert.equal(report.inspected,3);assert.equal(report.researchQueue.length,1);assert.equal(report.researchQueue[0].records,2);assert.equal(report.documentedModels.length,1);assert.equal(report.precisionMeasured,false);
});
test("stock quantity is not a size and numeric model generation is not arbitrarily removed",()=>{
 const r=assessAwinCompilerV3(item({product_name:"Tênis Asics Gel Cumulus 28 Corrida","Fashion:size":"","size_stock_amount":"28"}));
 assert.equal(r.variantEvidence.sizeFromFeed,null);assert.equal(r.modelIdentity?.generation,"28");
});

test("structured AWIN color cannot remove the Carbon model token",()=>{
 const r=assessAwinCompilerV3(item({brand_name:"Fila",product_name:"Tênis Fila Racer Carbon 3 Masculino",colour:"Carbon",product_type:"Calçados - Corrida"}));
 assert.equal(r.modelIdentity?.canonicalName,"Fila Racer Carbon 3");
 assert.equal(r.variantEvidence.colourFromFeed,"Carbon");
 assert.equal(r.masterMergeAllowed,false);
});
