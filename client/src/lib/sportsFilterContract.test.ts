import assert from "node:assert/strict";
import test from "node:test";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import Sidebar from "../components/CatalogFilterSidebarV2";
import {
  applyFilters,computeFacets,EMPTY_FILTERS,type CatalogProduct,
} from "./catalogFilters";
import {
  filtersFromSearch,toggleFilterSearch,catalogRequestParams,
} from "./catalogState";
import {SPORT_FILTER_OPTIONS} from "@shared/product-knowledge/sports-taxonomy";

const product=(id:string,activities:string[]):CatalogProduct=>({
  id,mainName:"Calçado esportivo",activities,
  mainImageUrl:null,primaryColor:null,brand:{name:"Nike"},
  category:null,averageRating:null,totalReviews:0,bestOffer:null,
});
test("customer sports sidebar renders ONLY the 21 requested options, including zero counts",()=>{
  const facets=computeFacets([]);
  const html=renderToStaticMarkup(createElement(Sidebar,{
    facets,filters:filtersFromSearch(""),onToggle(){},onPriceChange(){},onClearAll(){},
  }));
  const rendered=[...html.matchAll(/data-testid="filter-modalidade-([^"]+)"/g)]
    .map(m=>m[1]);
  assert.deepEqual(rendered,[...SPORT_FILTER_OPTIONS]);
  assert.ok(html.includes('data-testid="section-esportes"'));
  assert.ok(!html.includes('data-testid="section-tipo de uso"'));
  for(const label of ["Golfe","Casual","Padel","Futebol","Treino"]){
    assert.ok(!rendered.includes(label),label);
  }
});
test("sport URL selections canonicalize legacy safe labels and never serialize unsupported sports",()=>{
  const source="marca=Nike&modalidade=Corrida,Golfe";
  const filters=filtersFromSearch(source);
  assert.deepEqual(filters.modalidade,["Corrida e Caminhada"]);
  const changed=toggleFilterSearch("", "modalidade", "Futebol de Salão (Futsal)");
  assert.deepEqual(filtersFromSearch(changed).modalidade,["Futebol de Salão (Futsal)"]);
  assert.equal(toggleFilterSearch(changed,"modalidade","Golfe"),changed);
  const query=catalogRequestParams(filtersFromSearch(changed),"","relevantes",1,21);
  assert.equal(query.get("modalidade"),"Futebol de Salão (Futsal)");
});
test("local filters distinguish field, society and futsal and never manufacture tennis from shoe word",()=>{
  const inputs=[
    product("field",["FOOTBALL"]),product("indoor",["FUTSAL"]),
    product("society",["FUTEBOL_SOCIETY"]),product("walking",["RUNNING","WALKING"]),
    product("casual",["LIFESTYLE"]),
  ];
  const facets=computeFacets(inputs);
  assert.equal(facets.modalidades.length,21);
  assert.equal(facets.modalidades.find(x=>x.label==="Futebol de Campo")?.count,1);
  assert.equal(facets.modalidades.find(x=>x.label==="Futebol Society")?.count,1);
  assert.equal(facets.modalidades.find(x=>x.label==="Futebol de Salão (Futsal)")?.count,1);
  assert.equal(facets.modalidades.find(x=>x.label==="Corrida e Caminhada")?.count,1);
  assert.ok(!facets.modalidades.some(x=>x.label==="Casual"));
  const select=(modalidade:string[])=>applyFilters(inputs,{...EMPTY_FILTERS,modalidade})
    .map(item=>item.id);
  assert.deepEqual(select(["Futebol de Campo"]),["field"]);
  assert.deepEqual(select(["Futebol Society"]),["society"]);
  assert.deepEqual(select(["Futebol de Salão (Futsal)"]),["indoor"]);
  assert.deepEqual(select(["Corrida e Caminhada"]),["walking"]);
  assert.deepEqual(select(["Golfe"]),[]);
});
