import assert from "node:assert/strict";
import test from "node:test";
import {compileProductNameV2,V2_FAMILY_VOCABULARY,COMPILER_V2_VERSION} from "./compilerV2";
import {compileProductName} from "./compiler";

test("V2 identifies exact family and keeps original titles without linking SKUs",()=>{
 const examples=[
  ["Tênis Olympikus Corre Vento 3 tamanho 40","Olympikus","Olympikus Corre Vento 3","Corre Vento","3","40"],
  ["Tênis Corre Grafeno 3 Olympikus tamanho 40","Olympikus","Olympikus Corre Grafeno 3","Corre Grafeno","3","40"],
  ["Olympikus Corre Trilha 3","Olympikus","Olympikus Corre Trilha 3","Corre Trilha","3",null],
  ["Olympikus Corre 3 40 BR","Olympikus","Olympikus Corre 3","Corre","3","40"],
  ["Tênis Mizuno Wave Titan 3 Num 40","Mizuno","Mizuno Wave Titan 3","Wave Titan","3","40"],
  ["Wave Rider 28 - Mizuno tamanho 41","Mizuno","Mizuno Wave Rider 28","Wave Rider","28","41"],
  ["Fila Racer Curve 2 Tam 40","Fila","Fila Racer Curve 2","Racer Curve","2","40"],
  ["Adidas Duramo Speed 2 Tam 40","Adidas","Adidas Duramo Speed 2","Duramo Speed","2","40"],
  ["Asics Gel Nimbus 26 Tam 40","Asics","Asics Gel Nimbus 26","Gel Nimbus","26","40"],
  ["Nike Precision 8 Low Preto Tamanho 40","Nike","Nike Precision 8 Low","Precision","8","40"],
 ] as const;
 for(const [raw,brand,expected,family,generation,shoeSize] of examples){
  const v2=compileProductNameV2(raw,brand);
  assert.equal(v2.originalName,raw);
  assert.equal(v2.canonicalName,expected,raw);
  assert.equal(v2.family,family,raw);
  assert.equal(v2.generation,generation,raw);
  assert.equal(v2.size,shoeSize,raw);
  assert.equal(v2.decision,"PROPOSE_LABEL_ONLY",raw);
  assert.equal(v2.masterMergeAllowed,false);
  assert.equal(v2.publishAllowed,false);
  assert.equal(v2.candidateSignature,null);
  assert.equal(v2.compilerVersion,COMPILER_V2_VERSION);
 }
});
test("V2 prioritizes longest exact model phrase over prefix and never collapses different shoes",()=>{
 const a=compileProductNameV2("Olympikus Corre 3","Olympikus");
 const b=compileProductNameV2("Olympikus Corre Vento 3","Olympikus");
 const c=compileProductNameV2("Olympikus Corre Grafeno 3","Olympikus");
 assert.notEqual(a.canonicalName,b.canonicalName);
 assert.notEqual(b.canonicalName,c.canonicalName);
 assert.equal(compileProductNameV2("Olympikus Corre 3 Vento","Olympikus").decision,"REVIEW_REQUIRED");
 assert.equal(compileProductNameV2("Olympikus Corre 3 Vento","Olympikus").safeLabel,"Olympikus Corre 3 Vento");
});
test("false positives and unapproved models retain source titles",()=>{
 for(const raw of ["Tênis Adidas ModeloTotalmenteNovo 7","Tênis Adidas GEL 7","Tênis Fila Racer 2"]){
  const out=compileProductNameV2(raw);
  assert.equal(out.decision,"KEEP_SOURCE",raw);
  assert.equal(out.canonicalName,compileProductName(raw).canonicalName,raw);
  assert.equal(out.safeLabel,raw);
 }
 assert.equal(compileProductNameV2("Nike Precision 8","Adidas").decision,"REVIEW_REQUIRED");
 assert.equal(compileProductNameV2("Camisa Olympikus Corre 3","Olympikus").decision,"REVIEW_REQUIRED");
 assert.equal(compileProductNameV2("Chuteira Adidas Duramo Speed 3","Adidas").publishAllowed,false);
 assert.equal(compileProductNameV2("Tênis marca desconhecida","Marca XPTO").decision,"REVIEW_REQUIRED");
});
test("known brand, model without explicit version remains partial and non-mergeable",()=>{
 const r=compileProductNameV2("Fila KR7 Pro Speed Tech","Fila");
 assert.equal(r.family,"KR7");
 assert.equal(r.status,"PARTIAL");
 assert.equal(r.canonicalName,"Fila KR7");
 assert.equal(r.candidateSignature,null);
 assert.equal(r.safeLabel,"Fila KR7");
 assert.equal(r.publishAllowed,false);
});
test("v1 stays unchanged and no statistical token can be a bare V2 family",()=>{
 assert.equal(compileProductName("Olympikus Corre Vento 3","Olympikus").canonicalName,"Olympikus Corre");
 for(const family of V2_FAMILY_VOCABULARY){
  assert.ok(family.aliases.every(a=>a.length>=3));
  assert.ok(!["gel","racer","wave","cor","tamanho","chuteira"].includes(family.family.toLowerCase()));
 }
 assert.ok(V2_FAMILY_VOCABULARY.length>=12);
});
