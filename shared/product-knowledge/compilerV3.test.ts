import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateV3,discoverV3,type V3Input} from "./compilerV3";
const base:V3Input={name:"Tênis Asics Jolt 5 Corrida",brand:"Asics",merchant:"Loja",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"]};
test("selected sporting shoe yields hypothesis, not merge",()=>{const r=discoverV3(base);assert.equal(r.decision,"ELIGIBLE");assert.equal(r.proposal,"Asics Jolt 5");assert.equal(r.masterMergeAllowed,false);});
test("commercial selection separate from brand conflict",()=>assert.equal(evaluateV3({...base,brand:"Moleca"}).reason,"BRAND_NOT_SELECTED"));
test("casual, kit, shirt, vague sport do not learn",()=>{
 for(const name of ["Tênis Asics Casual","Kit tênis Asics corrida","Camiseta Asics corrida"])assert.notEqual(evaluateV3({...base,name}).decision,"ELIGIBLE");
 assert.equal(evaluateV3({...base,name:"Tênis Asics esportivo",activities:["OTHER_SPORT"]}).decision,"REVIEW");
});
test("football surface explicit and generic football not field",()=>{
 const x={...base,brand:"Adidas",activities:["FOOTBALL"],name:"Chuteira Adidas F50 FG Campo"};
 assert.deepEqual(evaluateV3(x).sports,["Futebol de Campo"]);
 assert.deepEqual(evaluateV3({...x,name:"Chuteira Adidas F50 Society"}).sports,["Futebol Society"]);
 assert.deepEqual(evaluateV3({...x,name:"Chuteira Adidas F50 Futsal"}).sports,["Futebol de Salão (Futsal)"]);
 assert.equal(evaluateV3({...x,name:"Chuteira Adidas F50"}).decision,"REVIEW");
});
test("decimal model, numeric model and verified terminal size",()=>{
 assert.equal(discoverV3({...base,brand:"New Balance",name:"Tênis New Balance 530 Corrida"}).proposal,"New Balance 530");
 assert.equal(discoverV3({...base,brand:"Adidas",name:"Tênis Adidas Lite Racer 4.0 Corrida 39",sizes:["39"]}).proposal,"Adidas Lite Racer 4.0");
});

test("real homologation regressions: repeated brand, model version, colors",()=>{
 assert.equal(discoverV3({...base,name:"Tênis Asics Metarise 2 Masculino - Verde - Asics"}).proposal,"Asics Metarise 2");
 assert.equal(discoverV3({...base,brand:"New Balance",name:"Tênis New Balance FreshFoam X 1080V13 Preto e Branco"}).proposal,"New Balance Fresh Foam X 1080 V13");
 assert.equal(discoverV3({...base,brand:"Olympikus",merchant:"Olympikus BR",name:"Tênis Olympikus Corre 5 34 Cinza"}).proposal,"Olympikus Corre 5");
 assert.equal(discoverV3({...base,name:"Tênis Asics Gel-Excite 11 Feminino Azul"}).proposal,"Asics Gel Excite 11");
});
test("football surfaces remain separate",()=>{
 const x={...base,brand:"Umbro",activities:["FOOTBALL"],name:"Chuteira Umbro Class Footballer Futsal"};
 assert.notEqual(discoverV3(x).proposal,discoverV3({...x,name:"Chuteira Umbro Class Footballer Society"}).proposal);
});

test("manufacturer evidence corrects merchant sport and recovers known model without category",()=>{
 const r=discoverV3({...base,brand:"Adidas",name:"Tênis Adidas Adizero Takumi Sen 10 Prata",activities:["TRAINING"]});
 assert.equal(r.proposalKind,"REVIEWED_SEED");assert.deepEqual(r.sports,["Corrida e Caminhada"]);
 const nb=discoverV3({...base,brand:"New Balance",name:"Tênis New Balance 1080v15 Masculino Preto",style:"UNKNOWN",activities:[]});
 assert.equal(nb.proposal,"New Balance 1080 V15");assert.equal(nb.masterMergeAllowed,false);assert.ok(nb.reviewedModel?.source);
 assert.notEqual(discoverV3({...base,brand:"New Balance",name:"Tênis New Balance 1080v16 Masculino Preto",style:"UNKNOWN",activities:[]}).proposalKind,"REVIEWED_SEED");
 assert.equal(discoverV3({...base,brand:"New Balance",name:"Kit Tênis New Balance 1080 V15"}).decision,"EXCLUDED");
 assert.notEqual(discoverV3({...base,brand:"New Balance",name:"Tênis New Balance 1080 V15 Casual"}).decision,"ELIGIBLE");
});
test("preserve running model generation even when it matches size",()=>{
 const r=discoverV3({...base,name:"Tênis Asics Gel-Cumulus 28",sizes:["28"]});
 assert.equal(r.proposal,"Asics Gel Cumulus 28");
});

test("explicit non-footwear excluded even when brand is missing",()=>{
 for(const name of ["Camisa Corinthians Bando De Loucos Preta","Camiseta Adidas Run It","Infantil - Kit 2 Pares Tênis E Sandália","Porta Chuteira PSG Y01 Preto","Meião Penalty Matís VIII"]){
  assert.equal(evaluateV3({...base,name,brand:null}).decision,"EXCLUDED",name);
 }
 assert.equal(evaluateV3({...base,brand:null}).reason,"TITLE_ONLY_REQUIRES_REVIEW");
});
test("Brazilian size suffix and hyphenated colors are metadata, not model generation",()=>{
 const r=discoverV3({...base,brand:"Adidas",name:"Tênis Masculino Corrida Duramo Sl 2 adidas Branco Liso 38 Br"});
 assert.equal(r.proposal,"Adidas Duramo SL 2");
 assert.equal(r.proposalKind,"REVIEWED_SEED");
 const x=discoverV3({...base,brand:"Penalty",name:"Chuteira Penalty RX Locker Y-3.0 Branco-vermelho-preto Liso 44 Br Futsal",activities:["FUTSAL"]});
 // Explicit size only at end; do not strip uncorroborated numbers elsewhere.
 assert.ok(x.proposal?.includes("Y-3.0"));
 assert.equal(discoverV3({...base,brand:"Reebok",name:"Tênis Reebok Nano X5 Preto"}).proposal,"Reebok Nano X5");
});

test("exact known model with title-only brand can be learned but never published",()=>{
 const r=discoverV3({...base,name:"Tênis Asics Novablast 5 Masculino Roxo",brand:null,style:"UNKNOWN",activities:[],universe:"UNRESOLVED"});
 assert.equal(r.proposal,"Asics Novablast 5");assert.equal(r.brandEvidence,"TITLE_ONLY_REQUIRES_REVIEW");assert.equal(r.publishAllowed,false);
 assert.equal(discoverV3({...base,name:"Tênis Asics Novablast 6",brand:null}).decision,"REVIEW");
 assert.notEqual(discoverV3({...base,name:"Tênis Asics Novablast 5",brand:"Nike"}).decision,"ELIGIBLE");
 assert.notEqual(discoverV3({...base,name:"Camisa Asics Novablast 5",brand:null}).decision,"ELIGIBLE");
 assert.notEqual(discoverV3({...base,name:"Tênis Asics Novablast 5 Casual",brand:null}).decision,"ELIGIBLE");
});
test("manufacturer negative evidence and ambiguous retro family",()=>{
 assert.equal(evaluateV3({...base,brand:"Adidas",name:"Tênis Adidas VL Court 3.0 Sola Vulcanizada"}).reason,"MANUFACTURER_CASUAL_EVIDENCE");
 assert.equal(evaluateV3({...base,brand:"Reebok",name:"Tênis Reebok Classic Leather"}).reason,"MANUFACTURER_CASUAL_EVIDENCE");
 assert.equal(evaluateV3({...base,brand:"Reebok",name:"Tênis Reebok Classic"}).decision,"REVIEW");
 assert.equal(discoverV3({...base,brand:null,name:"Tênis Nike Defy All Day Masculino Branco e Preto"}).proposal,"Nike Defy All Day");
});
test("singular apparel forms in real export",()=>{
 for(const name of ["Calção Umbro Striker Premium Branco","Moletom Adidas Jamaica DNA Preto","Polo Fila Player F-BOX II Branca","Body São Paulo Shield Manga Longa","Macacão Palmeiras Curto Branco","Top Everlast Ever Cross Feminino Rosa e Preto"])assert.equal(evaluateV3({...base,name,brand:null}).decision,"EXCLUDED",name);
});

import {evaluateV3IndependentLabels} from "./compilerV3Validation";
test("independent labels: no self-certification, exact denominators, rejects mismatched IDs",()=>{
 const predictions=[{id:"a",decision:"ELIGIBLE",name:"Asics Novablast 5",sports:["Corrida e Caminhada"],kind:"TITLE_HYPOTHESIS"},{id:"b",decision:"ELIGIBLE",name:"Adidas VL Court",sports:["Skate"],kind:"TITLE_HYPOTHESIS"},{id:"c",decision:"REVIEW",name:null,sports:[],kind:"NONE"}];
 const source="https://example.com/independent-reference";
 const empty=evaluateV3IndependentLabels(predictions,{cases:[]});assert.equal(empty.admissionPrecision,null);assert.equal(empty.unlabeled,3);
 const r=evaluateV3IndependentLabels(predictions,{cases:[{id:"a",expectedDecision:"ELIGIBLE",expectedModel:"Asics Novablast 5",expectedSports:["Corrida e Caminhada"],evidenceUrl:source},{id:"b",expectedDecision:"EXCLUDED",evidenceUrl:source},{id:"c",expectedDecision:"ELIGIBLE",evidenceUrl:source}]});
 assert.equal(r.admissionPrecision,0.5);assert.equal(r.admissionRecall,0.5);assert.equal(r.modelPrecision,1);assert.equal(r.modelChecked,1);assert.equal(r.abstained,1);assert.equal(r.populationEstimate,false);
 assert.throws(()=>evaluateV3IndependentLabels(predictions,{cases:[{id:"other"}]}));assert.throws(()=>evaluateV3IndependentLabels(predictions,{cases:[{id:"a",expectedDecision:"ELIGIBLE"}]}));
});

test("manufacturer evidence corrects real commercial audit classification without approving merges",()=>{
 for(const [brand,name,expected,sport] of [
 ["Nike","Tênis Nike Precision 8 Low Masculino","Nike Precision 8 Low","Basquete"],
 ["Nike","Tênis Nike Downshifter 14","Nike Downshifter 14","Corrida e Caminhada"],
 ["Asics","Tênis Asics Gel Dedicate 9 Clay","Asics Gel Dedicate 9 Clay","Tennis"],
 ["Asics","Tênis Asics Solution Speed FF 4 Clay Court Feminino - Laranja - Asics","Asics Solution Speed FF 4 Clay","Tennis"],
 ["Puma","Tênis Puma Foreverrun Nitro Wns Feminino Laranja","Puma ForeverRun Nitro","Corrida e Caminhada"],
 ["Fila","Tênis Fila Racer Carbon 3 Masculino Incolor","Fila Racer Carbon 3","Corrida e Caminhada"],
 ["Asics","Tênis Asics Gel Venture 11","Asics Gel Venture 11","Trilha"]
 ]){
  const r=discoverV3({...base,brand,name,style:"UNKNOWN",activities:[]});
  assert.equal(r.proposal,expected,name);assert.deepEqual(r.sports,[sport]);assert.equal(r.masterMergeAllowed,false);
 }
 for(const [brand,name] of [["Fila","Tênis Fila Court 80 Feminino Incolor"],["Fila","Tênis Fila Euro Jogger Vintage"],["New Balance","Tênis New Balance 550"],["Nike","Tênis Nike Air Max 90"]]){
  assert.equal(evaluateV3({...base,brand,name}).reason,"MANUFACTURER_CASUAL_EVIDENCE",name);
 }
 assert.equal(evaluateV3({...base,brand:"Converse",name:"Tênis Chuck Taylor Converse All Star - CT1992 VERDE 34"}).decision,"REVIEW");
 assert.notEqual(discoverV3({...base,brand:"Olympikus",name:"Tênis Olympikus Corre Supra 2"}).proposal,discoverV3({...base,brand:"Olympikus",name:"Tênis Olympikus Corre Supra"}).proposal);
});

test("V3.5 real audit regression: structured colour is not a global model stopword",()=>{
 const fila={...base,brand:"Fila",name:"Tênis Fila Racer Carbon 3 Masculino Incolor",colors:["Carbon"]};
 assert.equal(discoverV3(fila).proposal,"Fila Racer Carbon 3");
 assert.equal(discoverV3({...fila,name:"Tênis Fila Racer Carbon 3 Tri Masculino",colors:["Carbon"]}).proposal,"Fila Racer Carbon 3 Tri");
 assert.equal(discoverV3({...fila,name:"Tênis Fila Racer Carbon 3 Masculino Carbon 40",sizes:["40"]}).proposal,"Fila Racer Carbon 3");
 assert.equal(discoverV3({...base,brand:"Nike",name:"Tênis Nike Revolution 8 Cinza Chumbo",colors:["Cinza Chumbo"]}).proposal,"Nike Revolution 8");
 assert.equal(discoverV3({...base,brand:"Nike",name:"Tênis Nike Revolution 8 Chumbo 40",colors:["Chumbo"],sizes:["40"]}).proposal,"Nike Revolution 8");
});

test("directed V3.5 review findings become regressions, not independent validation of V3.6",()=>{
 for(const [brand,name,sports] of [
 ["Asics","Tênis Asics Court Slide 4 Cinza",["Tennis"]],
 ["Adidas","Tênis Adidas Game Court 2 Masculino Branco",["Tennis"]],
 ["Adidas","Tênis Adidas Questar 3 Feminino Azul",["Corrida e Caminhada"]],
 ["Mizuno","Tênis Mizuno Neo Vista 2 Unissex Branco Mizuno",["Corrida e Caminhada"]]
 ] as const){const r=discoverV3({...base,brand,name,style:"UNKNOWN",activities:[]});assert.equal(r.proposalKind,"REVIEWED_SEED");assert.deepEqual(r.sports,sports);}
 for(const [brand,name] of [["Nike","Tênis Nike Air Max AP Masculino Preto e Verde"],["Adidas","Tênis Adidas Grand Court Base 2.0"],["Puma","Tênis Puma Carina Feminino Rose"]])assert.equal(evaluateV3({...base,brand,name}).reason,"MANUFACTURER_CASUAL_EVIDENCE");
 for(const [brand,name] of [["New Balance","Tênis New Balance 574 V2 Feminino Marrom"],["New Balance","Tênis New Balance 327 V1 Masculino Preto"],["On","Tênis On The Roger Advantage 2 Masculino Branco"]])assert.equal(evaluateV3({...base,brand,name}).decision,"REVIEW");
});

test("manufacturer-reviewed expansion retains model generations and technical variants",()=>{
 const samples=[
  ["Nike","Pegasus 41","Pegasus 41 GTX"],
  ["Asics","Gel Kayano 31","Gel Kayano 31 Wide"],
  ["Mizuno","Wave Prophecy 13","Wave Prophecy 13.2"],
  ["Adidas","Duramo Speed 2","Duramo Speed 2 Wide"],
  ["Salomon","Speedcross 6","Speedcross 6 GTX"]
 ];
 for(const [brand,name,variant] of samples){
  const a=discoverV3({...base,brand,name:"Tênis "+brand+" "+name+" Masculino Preto"});
  assert.equal(a.proposalKind,"REVIEWED_SEED",a.proposal??name);
  assert.equal(a.proposal,brand+" "+name);
  const b=discoverV3({...base,brand,name:"Tênis "+brand+" "+variant+" Masculino Preto"});
  assert.notEqual(b.proposal,a.proposal);assert.equal(b.masterMergeAllowed,false);
 }
});

test("V3 model identity separates catalog title suffixes from the true model number",()=>{
 for(const [brand,model] of [["Olympikus","Corre Vento 3"],["Nike","Revolution 8"],["Asics","Novablast 5 TR"],["Adidas","Duramo Speed 2"],["Mizuno","Wave Rider 28"]]){
  const title="Tênis "+brand+" "+model+" 41 Azul";
  const r=discoverV3({...base,brand,name:title,sizes:["36"],titleSizes:["36","41"],titleColors:["Azul"]});
  assert.equal(r.proposal,brand+" "+model,title);
 }
 const orange=discoverV3({...base,brand:"Olympikus",name:"Tênis Olympikus Corre Vento 3 41 Laranja",sizes:["34"],titleSizes:["34","39"],titleColors:["Laranja"]});
 assert.equal(orange.proposal,"Olympikus Corre Vento 3"); // title size not offered
 const lone=discoverV3({...base,brand:"Nike",name:"Tênis Nike Pegasus 40",sizes:["40"]});
 assert.equal(lone.proposal,"Nike Pegasus 40");
 const unknown=discoverV3({...base,brand:"Nike",name:"Tênis Nike Pegasus 40 41",sizes:["37"]});
 assert.notEqual(unknown.proposal,"Nike Pegasus 40");
});
