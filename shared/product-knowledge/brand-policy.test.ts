import assert from "node:assert/strict";
import test from "node:test";
import {
  SELECTED_FOOTWEAR_BRANDS, SUPPORTED_FOOTWEAR_CATEGORIES,
  findSelectedBrandFromField, evaluateSelectedBrand,
  normalizeBrandPolicyName,
} from "./brand-policy";

test("exactly 10 initial plus 18 owner-requested brands with no ambiguous duplicates",()=>{
  assert.equal(SELECTED_FOOTWEAR_BRANDS.length,28);
  assert.equal(SELECTED_FOOTWEAR_BRANDS.filter(x=>x.cohort==="INITIAL_10").length,10);
  assert.equal(SELECTED_FOOTWEAR_BRANDS.filter(x=>x.cohort==="EXPANSION_18").length,18);
  assert.equal(new Set(SELECTED_FOOTWEAR_BRANDS.map(x=>x.canonical)).size,28);
  const requested=[
    "Brooks","Converse","Diadora","Everlast","Hoka","Kappa","Kelme",
    "Penalty","Rainha","Topper","Umbro","Wilson","On","Reebok",
    "361°","Joma","Babolat","Six",
  ];
  for(const brand of requested) assert.ok(
    SELECTED_FOOTWEAR_BRANDS.some(x=>x.canonical===brand),"missing "+brand
  );
  for(const item of SELECTED_FOOTWEAR_BRANDS){
    assert.equal(findSelectedBrandFromField(item.canonical)?.canonical,item.canonical);
    assert.ok(item.sports.length>0);
  }
});
test("brand aliases are exact fields, not fuzzy substrings",()=>{
  for(const [name,canonical] of [
    ["Olimpikus","Olympikus"],["OLYMPIKUS","Olympikus"],
    ["On Running","On"],["ON","On"],["361","361°"],
    ["361 Degrees","361°"],["361º","361°"],["SIX","Six"],
    ["Hoka One One","Hoka"],["UnderArmour","Under Armour"],
  ] as const) assert.equal(findSelectedBrandFromField(name)?.canonical,canonical);
  for(const name of [
    "NotNike","D'Six","Onitsuka Tiger","Topperland",
    "3615","New Brand","A On Running Loja",
  ]) assert.equal(findSelectedBrandFromField(name),null);
  assert.equal(normalizeBrandPolicyName("361°"),"361");
});
test("source brand controls policy; title alone never publishes or admits",()=>{
  assert.deepEqual(evaluateSelectedBrand({
    sourceBrand:"Nike",productTitle:"Tênis Nike Precision 8 Low"
  }),{status:"SELECTED",brand:"Nike",reason:"APPROVED_SOURCE_BRAND",publishable:false});
  const titleOnly=evaluateSelectedBrand({productTitle:"Tênis Brooks Ghost 16"});
  assert.equal(titleOnly.status,"REVIEW");
  assert.equal(titleOnly.brand,"Brooks");
  assert.equal(titleOnly.publishable,false);
  const outside=evaluateSelectedBrand({
    sourceBrand:"Onitsuka Tiger",productTitle:"Tênis Nike Cortez"
  });
  assert.equal(outside.status,"NOT_SELECTED");
  const conflict=evaluateSelectedBrand({
    sourceBrand:"Adidas",productTitle:"Chuteira Nike Mercurial"
  });
  assert.equal(conflict.status,"REVIEW");
  assert.equal(conflict.reason,"SOURCE_BRAND_TITLE_CONFLICT");
});
test("short, numeric, and generic aliases never infer a brand from a title",()=>{
  for(const title of [
    "Tênis Nike Slip On Canvas",
    "Pack de Six Cores",
    "Tênis Corrida 361",
    "Chuteira D'Six Society",
  ]){
    const r=evaluateSelectedBrand({productTitle:title});
    assert.notEqual(r.brand,"On");
    assert.notEqual(r.brand,"Six");
    assert.notEqual(r.brand,"361°");
  }
  assert.equal(evaluateSelectedBrand({sourceBrand:"Nike",productTitle:"Tênis Nike Slip On"})
    .status,"SELECTED");
  assert.equal(evaluateSelectedBrand({sourceBrand:"Six",productTitle:"Tênis de Basquete Six Dunk Adrenaline"})
    .status,"SELECTED");
  assert.equal(evaluateSelectedBrand({sourceBrand:"D'Six",productTitle:"Chuteira Society D'Six"})
    .status,"NOT_SELECTED");
  assert.equal(evaluateSelectedBrand({sourceBrand:"361°",productTitle:"Tênis 361 Joker 2"})
    .status,"SELECTED");
});
test("football boots, indoor court, golf and tennis court supported; shoes != jerseys or racquets",()=>{
  const all=new Set(SUPPORTED_FOOTWEAR_CATEGORIES);
  for(const sport of ["FUTEBOL_CAMPO","FUTEBOL_SOCIETY","FUTSAL","BASQUETE",
    "TENIS_QUADRA","PADEL","GOLFE","CORRIDA","VOLEI","BOXE"]){
    assert.ok(all.has(sport as typeof SUPPORTED_FOOTWEAR_CATEGORIES[number]));
  }
  // A brand is a commercial curation criterion; it does not validate product type.
  assert.equal(evaluateSelectedBrand({sourceBrand:"Nike",productTitle:"Camisa Nike"}).publishable,false);
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Puma")?.sports.includes("GOLFE"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Penalty")?.sports.includes("FUTSAL"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Babolat")?.sports.includes("TENIS_QUADRA"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Six")?.sports.includes("BASQUETE"));
});
