import assert from "node:assert/strict";
import test from "node:test";
import {
  SELECTED_FOOTWEAR_BRANDS, SUPPORTED_FOOTWEAR_CATEGORIES,
  findSelectedBrandFromField, evaluateSelectedBrand,
  normalizeBrandPolicyName,selectedBrandFacets,selectedBrandNames,SELECTED_BRAND_SOURCE_ALIASES,
} from "./brand-policy";

test("exactly 10 initial, 18 previous and nine new owner-requested brands with no ambiguous duplicates",()=>{
  assert.equal(SELECTED_FOOTWEAR_BRANDS.length,37);
  assert.equal(SELECTED_FOOTWEAR_BRANDS.filter(x=>x.cohort==="INITIAL_10").length,10);
  assert.equal(SELECTED_FOOTWEAR_BRANDS.filter(x=>x.cohort==="EXPANSION_18").length,18);
  assert.equal(SELECTED_FOOTWEAR_BRANDS.filter(x=>x.cohort==="EXPANSION_9").length,9);
  assert.equal(new Set(SELECTED_FOOTWEAR_BRANDS.map(x=>x.canonical)).size,37);
  const requested=[
    "Brooks","Converse","Diadora","Everlast","Hoka","Kappa","Kelme",
    "Penalty","Rainha","Topper","Umbro","Wilson","On","Reebok",
    "361°","Joma","Babolat","Six",
    "Oakley","Bull Terrier","Columbia","Macboot","Qix","Salomon",
    "The North Face","Timberland","Lacoste",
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
    ["Bullterrier","Bull Terrier"],["North Face","The North Face"],
    ["Columbia Sportswear","Columbia"],
  ] as const) assert.equal(findSelectedBrandFromField(name)?.canonical,canonical);
  for(const name of [
    "NotNike","D'Six","Onitsuka Tiger","Topperland",
    "3615","New Brand","A On Running Loja","Oakley Fake","Qixx",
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
test("supported sports are exactly the 21 owner-defined labels; no golf, padel or casual facet",()=>{
  const expected=[
    "Academia e Fitness","Aventura","Basquete","Beisebol","Boxe",
    "Ciclismo","Trilha","Corrida e Caminhada","Esportes com Raquete",
    "Futebol Americano","Futebol de Campo","Futebol Society",
    "Futebol de Salão (Futsal)","Handebol","Lutas e Artes Marciais",
    "Musculação","Pesca","Rugby","Skate","Tennis","Vôlei",
  ];
  assert.deepEqual([...SUPPORTED_FOOTWEAR_CATEGORIES],expected);
  for(const item of SELECTED_FOOTWEAR_BRANDS){
    assert.ok(item.sports.length>0);
    assert.ok(item.sports.every(sport=>expected.includes(sport)),item.canonical);
  }
  // A brand is a commercial curation criterion; it does not validate product type.
  assert.equal(evaluateSelectedBrand({sourceBrand:"Nike",productTitle:"Camisa Nike"}).publishable,false);
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Penalty")?.sports.includes("Futebol de Salão (Futsal)"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Babolat")?.sports.includes("Tennis"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Six")?.sports.includes("Basquete"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Macboot")?.sports.includes("Pesca"));
  assert.ok(SELECTED_FOOTWEAR_BRANDS.find(x=>x.canonical==="Qix")?.sports.includes("Skate"));
});

test("canonical storefront brand facets contain exactly 37 selected names and aggregate aliases",()=>{
 const source=[
  {label:"Nike",count:7},
  {label:"Olympikus",count:9},
  {label:"Olimpikus",count:11},
  {label:"The North Face",count:3},
  {label:"North Face",count:4},
  {label:"On Running",count:2},
  {label:"D'Six",count:80},
  {label:"Marca desconhecida",count:600},
  {label:"",count:100},
 ];
 const facets=selectedBrandFacets(source);
 assert.equal(facets.length,37);
 assert.deepEqual(facets.map(x=>x.label),SELECTED_FOOTWEAR_BRANDS.map(x=>x.canonical));
 assert.equal(facets.find(x=>x.label==="Olympikus")?.count,20);
 assert.equal(facets.find(x=>x.label==="The North Face")?.count,7);
 assert.equal(facets.find(x=>x.label==="On")?.count,2);
 assert.equal(facets.find(x=>x.label==="Nike")?.count,7);
 assert.equal(facets.find(x=>x.label==="Salomon")?.count,0);
 assert.ok(!facets.some(x=>["D'Six","Marca desconhecida","Olimpikus"].includes(x.label)));
 assert.deepEqual(selectedBrandNames(["Nike","NIKE","Olimpikus","XYZ","Six","D'Six"]),
  ["Nike","Olympikus","Six"]);
 assert.ok(SELECTED_BRAND_SOURCE_ALIASES.includes("bullterrier"));
 assert.ok(!SELECTED_BRAND_SOURCE_ALIASES.includes("d'six"));
});
