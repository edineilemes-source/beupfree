import test from "node:test";
import assert from "node:assert/strict";
import {compileProductName} from "./compiler";
import {BRAND_VOCABULARY,FAMILY_VOCABULARY} from "./vocabulary";
import {SELECTED_FOOTWEAR_BRANDS} from "./brand-policy";

test("brand compiler recognizes all 37 selected structured brands, without inventing models",()=>{
  assert.equal(BRAND_VOCABULARY.length,37);
  assert.equal(FAMILY_VOCABULARY.length,2);
  for(const brand of SELECTED_FOOTWEAR_BRANDS){
    const r=compileProductName("Calçado esportivo modelo para revisão",brand.canonical);
    assert.equal(r.brand,brand.canonical,"brand "+brand.canonical);
    assert.equal(r.family,null);
    assert.equal(r.canonicalName,null);
    assert.equal(r.candidateSignature,null);
    assert.equal(r.status,"UNRECOGNIZED");
  }
});
test("new brand aliases use exact structural evidence; no cross-brand SKU linking",()=>{
  for(const [alias,canonical] of [
    ["Oakley","Oakley"],["Bull Terrier","Bull Terrier"],
    ["Columbia","Columbia"],["Macboot","Macboot"],["QIX","Qix"],
    ["Salomon","Salomon"],["North Face","The North Face"],
    ["Timberland","Timberland"],["Lacoste","Lacoste"],
  ] as const){
    const value=compileProductName("Calçado esportivo de marca conhecida",alias);
    assert.equal(value.brand,canonical);
    assert.equal(value.candidateSignature,null);
    assert.equal(value.canonicalName,null);
  }
});
test("short brand names need source evidence and never collide with ordinary words",()=>{
  const originals=[
    ["Tênis Nike Slip On Preto","Nike"],
    ["Tênis Six Pack Fit","Adidas"],
    ["Tênis Nike Modelo 361 Edição","Nike"]
  ] as const;
  for(const [name,source] of originals){
    const r=compileProductName(name,source);
    assert.equal(r.brand,source);
    assert.equal(r.warnings.includes("BRAND_CONFLICT_WITH_SOURCE"),false);
  }
  const on=compileProductName("Tênis On Cloudmonster","On Running");
  assert.equal(on.brand,"On");
  const degrees=compileProductName("Tênis 361 Joker 1","361º");
  assert.equal(degrees.brand,"361°");
  const six=compileProductName("Tênis Six Dunk Adrenaline","SIX");
  assert.equal(six.brand,"Six");
  assert.equal(compileProductName("Chuteira D'Six 2026","D'Six").brand,null);
  assert.ok(compileProductName("Chuteira D'Six 2026","D'Six").warnings
    .includes("SOURCE_BRAND_NOT_SELECTED"));
});
test("untrusted source brand cannot pass the compiler through a famous name in the title",()=>{
  const r=compileProductName("Tênis Nike Precision 8","Marca Desconhecida");
  assert.equal(r.brand,null);
  assert.equal(r.canonicalName,null);
  assert.equal(r.candidateSignature,null);
  assert.equal(r.status,"REVIEW");
  assert.ok(r.warnings.includes("SOURCE_BRAND_NOT_SELECTED"));
});
test("football, golf, indoor and court footwear can carry selected brand without SKU merges",()=>{
  for(const [name,brand] of [
    ["Chuteira Diadora Campo Masculina","Diadora"],
    ["Chuteira Penalty Futsal","Penalty"],
    ["Tênis Wilson para Quadra","Wilson"],
    ["Calçado Nike Golf","Nike"],
    ["Tênis SIX Basquete","Six"],
    ["Tênis Babolat Quadra","Babolat"],
  ] as const){
    const r=compileProductName(name,brand);
    assert.equal(r.brand,brand);
    assert.equal(r.candidateSignature,null);
    assert.equal(r.family,null);
  }
});
