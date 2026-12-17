import assert from "node:assert/strict";
import test from "node:test";
import { createOperationalPublicCatalogHandlers,operationalFilters,publicFacets } from "./operational";

const row={product_id:"p1",product_name:"Tênis",primary_image_url:"https://img.test/x",normalized_colors:["preto"],brand_raw:"Marca",brand_normalized:"marca",universe:"CALCADOS",representative_offer_id:"o1",current_price:"80",previous_price:"100",discount_percent:20,affiliate_url:"https://affiliate.test/x",merchant_name:"Loja",source_updated_at:new Date("2026-09-02T00:00:00Z")};
const repo:any={async listProducts(filters:any){repo.filters=filters;return[row]},async countProducts(){return 1},async getProduct(id:string){return id==="p1"?[row]:[]},async getOffer(id:string){return id==="o1"?row:null},async getFacets(){return{}}};
function response(){const state:any={headers:{}};return Object.assign(state,{setHeader(k:string,v:string){state.headers[k]=v},status(code:number){state.statusCode=code;return state},json(body:any){state.body=body;return state},redirect(url:string){state.redirectUrl=url;return state}})}
function request(query:any={},params:any={}){return{query,params} as any}
function enable(){process.env.UPPULSE_PUBLIC_CATALOG_SOURCE="operational";process.env.UPPULSE_PUBLIC_CATALOG_APPROVED="true";process.env.AWIN_CURATOR_DATABASE_URL="configured"}
function disable(){delete process.env.UPPULSE_PUBLIC_CATALOG_SOURCE;delete process.env.UPPULSE_PUBLIC_CATALOG_APPROVED;delete process.env.AWIN_CURATOR_DATABASE_URL}

test("lista operacional pagina e encaminha filtros server-side",async()=>{enable();try{const res=response();await createOperationalPublicCatalogHandlers(()=>repo).list(request({limit:"5000",offset:"100",sort:"price-asc",marca:"Marca,Outra",desconto:"20% - 29%",q:"tênis azul"}),res,()=>assert.fail("não deveria cair no demo"));assert.equal(res.headers["X-UpPulse-Catalog-Source"],"operational");assert.equal(res.body.total,1);assert.equal(res.body.limit,100);assert.equal(res.body.offset,100);assert.equal(res.body.serverDriven,true);assert.equal(res.body.catalogSource,"operational");assert.equal(res.body.demonstrative,false);assert.equal(res.body.products[0].demonstrative,false);assert.equal(res.body.products[0].bestOffer.demonstrative,false);assert.equal(res.body.products[0].bestOffer.storeLabel,"Loja");assert.equal(repo.filters.sort,"price-asc");assert.deepEqual(repo.filters.brands,["Marca","Outra"]);assert.deepEqual(repo.filters.discountBuckets,["20% - 29%"]);assert.equal(repo.filters.search,"tênis azul")}finally{disable()}});
test("detalhe agrega ofertas operacionais e clique redireciona sem abrir destino",async()=>{enable();try{const handlers=createOperationalPublicCatalogHandlers(()=>repo),detail=response(),click=response();await handlers.detail(request({}, {id:"p1"}),detail,()=>assert.fail());await handlers.click(request({}, {offerId:"o1"}),click,()=>assert.fail());assert.equal(detail.body.id,"p1");assert.equal(detail.body.demonstrative,false);assert.equal(detail.body.offers[0].id,"o1");assert.equal(detail.body.offers[0].demonstrative,false);assert.equal(click.redirectUrl,"https://affiliate.test/x")}finally{disable()}});
test("gate retirado devolve controle ao catálogo demo",async()=>{disable();let next=false;await createOperationalPublicCatalogHandlers(()=>repo).list(request(),response(),()=>{next=true});assert.equal(next,true)});

test("merchant e style multi-select chegam ao repository com outros filtros e busca",async()=>{
 enable();try{
  const res=response();
  await createOperationalPublicCatalogHandlers(()=>repo).list(request({merchant:"Loja A,Loja B",style:"PERFORMANCE,LIFESTYLE",marca:"Nike,Adidas",q:"air max",priceMin:"300",priceMax:"500"}),res,()=>assert.fail());
  assert.deepEqual(repo.filters.merchants,["Loja A","Loja B"]);
  assert.deepEqual(repo.filters.styles,["PERFORMANCE","LIFESTYLE"]);
  assert.deepEqual(repo.filters.brands,["Nike","Adidas"]);
  assert.equal(repo.filters.search,"air max");assert.equal(repo.filters.priceMin,300);assert.equal(repo.filters.priceMax,500);
 }finally{disable()}
});

test("V3 cor parsed into stable families, versions, display preserved and family facet labels",async()=>{
 const {COLOR_TAXONOMY_VERSION,COLOR_FILTER_CONTRACT_VERSION}=await import("@shared/colorTaxonomy");
 enable();try{
  const v3row={...row,normalized_colors:["azul-marinho"],color_family_ids:["azul"],color_taxonomy_version:COLOR_TAXONOMY_VERSION};
  const mocked:any={...repo,listProducts:async(f:any)=>{mocked.filters=f;return[v3row];},getFacets:async()=>({colors:[{value:"azul",count:1},{value:"metalico",count:0}]})};
  const res=response();await createOperationalPublicCatalogHandlers(()=>mocked).list(request({cor:"navy,preto",marca:"Marca",tamanho:"40"}),res,()=>assert.fail());
  assert.deepEqual(mocked.filters.colors,["azul","preto"]);assert.deepEqual(mocked.filters.brands,["Marca"]);assert.deepEqual(mocked.filters.sizes,[40]);
  assert.equal(res.body.colorTaxonomyVersion,COLOR_TAXONOMY_VERSION);assert.equal(res.body.colorFilterContractVersion,COLOR_FILTER_CONTRACT_VERSION);
  assert.deepEqual(res.body.products[0].colorFamilyIds,["azul"]);assert.equal(res.body.products[0].primaryColor,"azul-marinho");assert.deepEqual(res.body.products[0].canonicalColorIds,["azul-marinho"]);
  assert.deepEqual(res.body.facets.colors[0],{value:"azul",label:"Azul",count:1});
 }finally{disable();}
});
test("V3 invalid or repeated cor rejects before any repository/database access",async()=>{
 enable();try{
  for(const cor of ["pretolino","incolor","preto/branco","azul mystery",["azul","preto"],{bad:"azul"}]){
   let accesses=0;const res=response();await createOperationalPublicCatalogHandlers(()=>{accesses++;throw new Error("must not access");}).list(request({cor}),res,()=>assert.fail());
   assert.equal(res.statusCode,400);assert.match(res.body.code,/INVALID_COLOR_(FAMILY|PARAMETERS)/);assert.equal(accesses,0);
  }
 }finally{disable();}
});


test("operational API returns canonical classification used by filtering and organizer",async()=>{
 enable();try{
  const classified={...row,normalized_sizes:[35,41],activities:["RUNNING","BASKETBALL"]};
  const mocked:any={...repo,listProducts:async()=>[classified]};
  const res=response();
  await createOperationalPublicCatalogHandlers(()=>mocked).list(request({modalidade:"Corrida,Basquete",tamanho:"35,41"}),res,()=>assert.fail());
  assert.deepEqual(res.body.products[0].activities,["RUNNING","BASKETBALL"]);
  assert.deepEqual(res.body.products[0].normalizedSizes,[35,41]);
 }finally{disable()}
});


test("preço regular não exibe preço anterior falso nem desconto",async()=>{
 enable();try{
  const regular={...row,previous_price:"299",current_price:"299",discount_percent:0,promotion_status:"REGULAR_PRICE"};
  const mocked:any={...repo,listProducts:async()=>[regular]};
  const res=response();await createOperationalPublicCatalogHandlers(()=>mocked).list(request(),res,()=>assert.fail());
  assert.equal(res.body.products[0].bestOffer.originalPrice,null);
  assert.equal(res.body.products[0].bestOffer.discountPercent,0);
  assert.equal(res.body.products[0].bestOffer.priceState,"REGULAR_PRICE");
  assert.equal(res.body.products[0].bestOffer.formattedOriginalPrice,null);
 }finally{disable()}
});

test("Olympikus entra automaticamente no filtro Loja quando a projeção contém ofertas elegíveis",async()=>{
 enable();
 try{
  const olympikus={...row,merchant_name:"Olympikus",brand_raw:"Olympikus",brand_normalized:"olympikus"};
  const projected:any={
   async listProducts(filters:any){projected.applied=filters;return [olympikus]},
   async countProducts(){return 1},
   async getFacets(){return {merchants:[{value:"Olympikus",label:"Olympikus",count:1}]}}
  };
  const res=response();
  await createOperationalPublicCatalogHandlers(()=>projected).list(request({merchant:"Olympikus"}),res,()=>assert.fail());
  assert.deepEqual(projected.applied.merchants,["Olympikus"]);
  assert.deepEqual(res.body.facets.merchants,[{label:"Olympikus",count:1}]);
  assert.equal(res.body.products[0].bestOffer.marketplaceName,"Olympikus");
  assert.equal(res.body.products[0].brand.name,"Olympikus");
 }finally{disable()}
});

test("V2 sports filter forwards only approved activity codes, preserving football variants",()=>{
 const result=operationalFilters({modalidade:"Futebol de Campo,Futebol Society,Futebol de Salão (Futsal),Corrida e Caminhada"});
 assert.deepEqual(result.activities,[
  "FOOTBALL","SOCCER","FUTEBOL_SOCIETY","SOCCER_SOCIETY","FUTSAL","RUNNING","WALKING"
 ]);
 assert.equal(result.impossible,false);
 assert.deepEqual(operationalFilters({modalidade:"Futebol de Salão (Futsal)"}).activities,["FUTSAL"]);
 assert.deepEqual(operationalFilters({modalidade:"Futebol de Campo"}).activities,["FOOTBALL","SOCCER"]);
});
test("API cannot silently turn unsupported Golfe/Casual/fake sports into an unrestricted catalog",()=>{
 for(const name of ["Golfe","Casual","Esporte Inventado","Futebol"]){
  const selected=operationalFilters({modalidade:name});
  assert.equal(selected.impossible,true,name);
  assert.deepEqual(selected.activities,[],name);
 }
});
test("API facets expose exactly the owner sport list, even if raw codes include unknown categories",()=>{
 const facets=publicFacets({total:100,activities:[
  {value:"FUTSAL",count:4},{value:"FOOTBALL",count:6},
  {value:"RUNNING",count:3},{value:"WALKING",count:7},
  {value:"LIFESTYLE",count:50},{value:"GOLF",count:2},
  {value:"TENNIS",count:2},{value:"PADEL",count:1}
 ]});
 assert.equal(facets.modalidades.length,21);
 assert.equal(facets.modalidades.find(x=>x.label==="Futebol de Campo")?.count,6);
 assert.equal(facets.modalidades.find(x=>x.label==="Futebol de Salão (Futsal)")?.count,4);
 assert.equal(facets.modalidades.find(x=>x.label==="Futebol Society")?.count,0);
 assert.equal(facets.modalidades.find(x=>x.label==="Corrida e Caminhada")?.count,10);
 assert.equal(facets.modalidades.find(x=>x.label==="Tennis")?.count,2);
 assert.equal(facets.modalidades.find(x=>x.label==="Esportes com Raquete")?.count,1);
 assert.ok(!facets.modalidades.some(x=>["Golfe","Casual","Padel","Futebol"].includes(x.label)));
});

test("37-brand preview limits request scope, canonical facets and excludes old brands",async()=>{
 enable();process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY="true";
 try{
  const chosen={...row,brand_raw:"Olimpikus",brand_normalized:"olimpikus"};
  const mocked:any={
   async listProducts(f:any){mocked.applied=f;return[chosen]},
   async countProducts(){return 1},
   async getFacets(){return{
    brands:[{value:"Olympikus",count:4},{value:"Olimpikus",count:6},
      {value:"Marcas aleatorias",count:999},{value:"Nike",count:2}],
    activities:[{value:"RUNNING",count:1},{value:"GOLF",count:50}],
   }},
   async getProduct(id:string){return id==="approved"?[chosen]:[row]},
   async getOffer(id:string){return id==="approved"?{...chosen,affiliate_url:"https://affiliate.test/x"}:row},
  };
  const handlers=createOperationalPublicCatalogHandlers(()=>mocked);
  const result=response();
  await handlers.list(request({marca:"Olympikus"}),result,()=>assert.fail());
  assert.equal(mocked.applied.selectedBrandsOnly,true);
  assert.equal(result.body.selectedBrandPolicy,true);
  assert.equal(result.body.products[0].brand.name,"Olympikus");
  assert.equal(result.body.facets.brands.length,37);
  assert.equal(result.body.facets.brands.find((x:any)=>x.label==="Olympikus")?.count,10);
  assert.equal(result.body.facets.brands.find((x:any)=>x.label==="Nike")?.count,2);
  assert.equal(result.body.facets.brands.find((x:any)=>x.label==="Salomon")?.count,0);
  assert.ok(!result.body.facets.brands.some((x:any)=>x.label==="Marcas aleatorias"));
  assert.equal(result.body.facets.modalidades.length,21);
  assert.ok(!result.body.facets.modalidades.some((x:any)=>x.label==="Golfe"));
  const forbidden=response();
  await handlers.detail(request({},{id:"forbidden"}),forbidden,()=>assert.fail());
  assert.equal(forbidden.statusCode,404);
  const forbiddenClick=response();
  await handlers.click(request({},{offerId:"forbidden"}),forbiddenClick,()=>assert.fail());
  assert.equal(forbiddenClick.statusCode,404);
  const approved=response();
  await handlers.detail(request({},{id:"approved"}),approved,()=>assert.fail());
  assert.equal(approved.body.brand.name,"Olympikus");
 }finally{
  delete process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY;
  disable();
 }
});
test("37-brand source allowlist is not applied to normal operational catalog",()=>{
 delete process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY;
 assert.notEqual(operationalFilters({}).selectedBrandsOnly,true);
 const facets=publicFacets({brands:[{value:"Fora da lista",count:1}]});
 assert.deepEqual(facets.brands,[{label:"Fora da lista",count:1}]);
});

test("existing installed preview agent automatically activates 37-brand policy only on pinned 5015",()=>{
 const saved={port:process.env.PORT,sha:process.env.UPPULSE_PREVIEW_SOURCE_SHA,
  origin:process.env.UPPULSE_PUBLIC_CATALOG_SOURCE,
  optIn:process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY};
 try{
  delete process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY;
  process.env.PORT="5015";
  process.env.UPPULSE_PREVIEW_SOURCE_SHA="b".repeat(40);
  process.env.UPPULSE_PUBLIC_CATALOG_SOURCE="operational";
  assert.equal(operationalFilters({}).selectedBrandsOnly,true);
  process.env.PORT="5013";
  assert.equal(operationalFilters({}).selectedBrandsOnly,false);
  process.env.PORT="5015";
  delete process.env.UPPULSE_PREVIEW_SOURCE_SHA;
  assert.equal(operationalFilters({}).selectedBrandsOnly,false);
  process.env.UPPULSE_PREVIEW_SOURCE_SHA="not-a-commit";
  assert.equal(operationalFilters({}).selectedBrandsOnly,false);
 }finally{
  for(const [k,v] of Object.entries({
   PORT:saved.port,UPPULSE_PREVIEW_SOURCE_SHA:saved.sha,
   UPPULSE_PUBLIC_CATALOG_SOURCE:saved.origin,
   UPPULSE_PREVIEW_BRAND_POLICY_ONLY:saved.optIn,
  })){
   if(v===undefined)delete process.env[k]; else process.env[k]=v;
  }
 }
});

test("first product response skips facets; facet-only response skips product list",async()=>{
 enable();try{
  let lists=0,facets=0,counts=0;
  const mocked:any={...repo,listProducts:async()=>{lists++;return[row]},getFacets:async()=>{facets++;return{sizes:[{value:"40",count:1}]}},countProducts:async()=>{counts++;return 1}};
  const handlers=createOperationalPublicCatalogHandlers(()=>mocked),first=response(),second=response(),legacy=response();
  await handlers.list(request({view:"products",tamanho:"40"}),first,()=>assert.fail());
  assert.equal(first.body.products.length,1);assert.equal(first.body.facets,undefined);assert.deepEqual([lists,facets,counts],[1,0,1]);
  await handlers.list(request({view:"facets",tamanho:"40"}),second,()=>assert.fail());
  assert.deepEqual(second.body.products,[]);assert.deepEqual(second.body.facets.sizes,[{label:"40",count:1}]);assert.deepEqual([lists,facets,counts],[1,1,2]);
  await handlers.list(request(),legacy,()=>assert.fail());assert.equal(legacy.body.products.length,1);assert.ok(legacy.body.facets);
 }finally{disable()}
});

test("size choices are opt-in and retain per-variant commercial fields",async()=>{
 enable();try{
  const a={...row,brand_raw:"Asics",private_netshoes_preview:true,normalized_sizes:[39],current_price:"427.40",representative_offer_id:"o39"};
  const b={...a,product_id:"p40",normalized_sizes:[40],current_price:"417.99",representative_offer_id:"o40",affiliate_url:"https://affiliate.test/40"};
  let calls=0;const mock:any={...repo,getProduct:async()=>[a],getVariantOptions:async()=>{calls++;return[a,b]}};
  const handlers=createOperationalPublicCatalogHandlers(()=>mock),plain=response(),detail=response();
  await handlers.detail(request({}, {id:"p1"}),plain,()=>assert.fail());assert.equal(calls,0);
  await handlers.detail(request({variants:"1"},{id:"p1"}),detail,()=>assert.fail());
  assert.equal(calls,1);assert.deepEqual(detail.body.variants.map((v:any)=>[v.size,v.offer.currentPrice,v.offer.id]),[[39,"427.40","o39"],[40,"417.99","o40"]]);
  assert.equal(detail.body.variants[1].offer.affiliateUrl,"https://affiliate.test/40");
 }finally{disable()}
});
