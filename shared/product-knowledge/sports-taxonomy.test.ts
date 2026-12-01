import assert from "node:assert/strict";
import test from "node:test";
import {
  SPORT_FILTER_OPTIONS,SPORT_SOURCE_CODES,sportLabelFromSelection,
  sportActivityCodes,sportFromActivity,sportLabelsFromActivities,sportFromLegacyTitle,
} from "./sports-taxonomy";

const expected=[
  "Academia e Fitness","Aventura","Basquete","Beisebol","Boxe",
  "Ciclismo","Trilha","Corrida e Caminhada","Esportes com Raquete",
  "Futebol Americano","Futebol de Campo","Futebol Society",
  "Futebol de Salão (Futsal)","Handebol","Lutas e Artes Marciais",
  "Musculação","Pesca","Rugby","Skate","Tennis","Vôlei",
];
test("sports filter has EXACTLY the 21 owner-specified labels in the requested order",()=>{
  assert.deepEqual([...SPORT_FILTER_OPTIONS],expected);
  assert.equal(new Set(expected).size,21);
  assert.equal(Object.keys(SPORT_SOURCE_CODES).length,21);
  for(const label of expected){
    assert.equal(sportLabelFromSelection(label),label);
    assert.ok(SPORT_SOURCE_CODES[label as keyof typeof SPORT_SOURCE_CODES].length);
  }
  for(const unwanted of ["Casual","Golfe","Padel","Treino","Futebol","Corrida","Caminhada","Tênis de Mesa"]){
    assert.ok(!SPORT_FILTER_OPTIONS.includes(unwanted as typeof SPORT_FILTER_OPTIONS[number]));
  }
});
test("Corrida e Caminhada unifies source codes, but three football modalities never merge",()=>{
  assert.equal(sportFromActivity("RUNNING"),"Corrida e Caminhada");
  assert.equal(sportFromActivity("WALKING"),"Corrida e Caminhada");
  assert.deepEqual(sportLabelsFromActivities(["RUNNING","WALKING"]),["Corrida e Caminhada"]);
  assert.equal(sportFromActivity("FOOTBALL"),"Futebol de Campo");
  assert.equal(sportFromActivity("FUTSAL"),"Futebol de Salão (Futsal)");
  assert.equal(sportFromActivity("FUTEBOL_SOCIETY"),"Futebol Society");
  const selection=sportActivityCodes(["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]);
  assert.equal(selection.unsupported.length,0);
  assert.deepEqual(selection.codes,["FOOTBALL","SOCCER","FUTEBOL_SOCIETY","SOCCER_SOCIETY","FUTSAL"]);
});
test("legacy URL filters only transform semantically safe values; unsupported never morph into Campo",()=>{
  assert.equal(sportLabelFromSelection("Corrida"),"Corrida e Caminhada");
  assert.equal(sportLabelFromSelection("Caminhada"),"Corrida e Caminhada");
  assert.equal(sportLabelFromSelection("Treino"),"Academia e Fitness");
  assert.equal(sportLabelFromSelection("Futsal"),"Futebol de Salão (Futsal)");
  assert.equal(sportLabelFromSelection("Futebol"),null);
  assert.equal(sportLabelFromSelection("Golf"),null);
  assert.equal(sportLabelFromSelection("Casual"),null);
  const invalid=sportActivityCodes(["Golfe","Esportes Inventados"]);
  assert.deepEqual(invalid.codes,[]);
  assert.deepEqual(invalid.unsupported,["Golfe","Esportes Inventados"]);
});
test("structured codes never infer extra sports: LIFESTYLE/unknown remains unclassified",()=>{
  assert.deepEqual(sportLabelsFromActivities(["LIFESTYLE","GOLF","PADEL","TENNIS","RUNNING"]),[
    "Corrida e Caminhada","Esportes com Raquete","Tennis"
  ]);
  assert.equal(sportFromActivity("LIFESTYLE"),null);
  assert.equal(sportFromActivity("GOLF"),null);
  assert.equal(sportFromActivity("MOUNTAINEERING"),null);
});
test("legacy title inference avoids false tennis and differentiates field, indoor and society",()=>{
  const cases=[
    ["Tênis Nike Revolution Casual",null],
    ["Calçado Nike para corrida e caminhada","Corrida e Caminhada"],
    ["Chuteira Umbro Futsal","Futebol de Salão (Futsal)"],
    ["Chuteira Penalty Society","Futebol Society"],
    ["Chuteira Adidas para Futebol de Campo","Futebol de Campo"],
    ["Chuteira sem superfície indicada",null],
    ["Tênis Babolat para Tennis","Tennis"],
    ["Tênis Wilson Padel","Esportes com Raquete"],
    ["Sapato Macboot para trilha","Trilha"],
    ["Tênis Qix Skate","Skate"],
    ["Calçado Salomon Outdoor","Aventura"],
    ["Tênis para Golfe","",null],
  ] as const;
  for(const item of cases){
    const [title,value]=item;
    assert.equal(sportFromLegacyTitle(title),value=== ""?null:value,title);
  }
});
