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
 assert.equal(discoverV3({...base,brand:"New Balance",name:"Tênis New Balance FreshFoam X 1080V13 Preto e Branco"}).proposal,"New Balance Freshfoam X 1080 V13");
 assert.equal(discoverV3({...base,brand:"Olympikus",merchant:"Olympikus BR",name:"Tênis Olympikus Corre 5 34 Cinza"}).proposal,"Olympikus Corre 5");
 assert.equal(discoverV3({...base,name:"Tênis Asics Gel-Excite 11 Feminino Azul"}).proposal,"Asics Gel Excite 11");
});
test("football surfaces remain separate",()=>{
 const x={...base,brand:"Umbro",activities:["FOOTBALL"],name:"Chuteira Umbro Class Footballer Futsal"};
 assert.notEqual(discoverV3(x).proposal,discoverV3({...x,name:"Chuteira Umbro Class Footballer Society"}).proposal);
});
