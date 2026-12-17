import {DEMOGRAPHIC_TAXONOMY_VERSION} from "@shared/demographicTaxonomy";
import {COLOR_TAXONOMY_VERSION} from "@shared/colorTaxonomy";
import assert from "node:assert/strict";import test from "node:test";import{PgCatalogSearchProjectionRepository}from"./repository";
test("repository parametriza filtros multi-select, busca, paginação e ordenação",async()=>{const calls:{text:string;params:unknown[]}[]=[];const db:any={async query(text:string,params:unknown[]){calls.push({text,params});return{rows:[{affiliate_url:"https://literal.test/x"}]}}};const repo=new PgCatalogSearchProjectionRepository(db);const rows=await repo.listProducts({externalMerchantId:"17697",merchant:"Dafiti",brands:[" NÍKE ","Adidas"],audiences:["UNISSEX"],sizes:[40,41],priceMin:100,priceMax:500,styles:["PERFORMANCE"],activities:["RUNNING"],colors:["preto"],discountBuckets:["30% - 39%"],search:"Tênis azul",available:true,page:3,pageSize:24,sort:"price-asc"});assert.equal(rows[0].affiliate_url,"https://literal.test/x");const q=calls[0];for(const x of["catalog_search_products","representative_offer_id","external_merchant_id","brand_normalized = ANY","audience_normalized = ANY","normalized_sizes &&","discount_percent>=30","current_price>=","current_price<=","style = ANY","activities &&","color_family_ids &&","lower(c.product_name","available=","ORDER BY c.current_price ASC","LIMIT","OFFSET"])assert.ok(q.text.includes(x),x);assert.deepEqual(q.params.slice(0,12),["17697","Dafiti",["níke","adidas"],["preto"],COLOR_TAXONOMY_VERSION,["UNISSEX"],[40,41],["RUNNING"],["PERFORMANCE"],100,500,true]);assert.equal(q.params.at(-2),24);assert.equal(q.params.at(-1),48);assert.equal(q.text.includes("https://literal.test"),false);});
test("count e facets leem somente elegíveis da projeção",async()=>{const calls:string[]=[];const db:any={async query(text:string){calls.push(text);return{rows:[text.includes("count(*)::int total")?{total:11424}:{facets:{brands:[]}}]}}};const repo=new PgCatalogSearchProjectionRepository(db);assert.equal(await repo.countProducts({externalMerchantId:"17697"}),11424);await repo.getFacets({externalMerchantId:"17697",available:true});assert.ok(calls.every(q=>q.includes("catalog_search_products")));assert.ok(calls.every(q=>!q.includes("commerce_raw_feed_items")&&!q.includes("raw_payload")));assert.ok(calls.every(q=>q.includes("catalog_state='CATALOG_ELIGIBLE'")));});
test("detalhe e clique resolvem somente ofertas elegíveis e disponíveis",async()=>{const calls:{text:string;params:unknown[]}[]=[];const db:any={async query(text:string,params:unknown[]){calls.push({text,params});return{rows:[{product_id:"p1",representative_offer_id:"o1",affiliate_url:"https://affiliate.test/x"}]}}};const repo=new PgCatalogSearchProjectionRepository(db);assert.equal((await repo.getProduct("p1")).length,1);assert.equal((await repo.getOffer("o1"))?.affiliate_url,"https://affiliate.test/x");for(const call of calls){assert.ok(call.text.includes("catalog_state='CATALOG_ELIGIBLE'"));assert.ok(call.text.includes("c.available=true"));assert.deepEqual(call.params,call===calls[0]?["p1",DEMOGRAPHIC_TAXONOMY_VERSION]:["o1"]);}});


test("substituição da projeção recusa escopo vazio antes de consultar o banco",async()=>{
 const {removeStaleMerchantProjection}=await import("./repository");
 let calls=0;const db:any={query:async()=>{calls++;return{rowCount:0};}};
 await assert.rejects(removeStaleMerchantProjection(db,"17893",[]),/SCOPE_REQUIRED/);
 await assert.rejects(removeStaleMerchantProjection(db,"",["p1"]),/SCOPE_REQUIRED/);
 await assert.rejects(removeStaleMerchantProjection(db,"17893",[""]),/SCOPE_REQUIRED/);
 assert.equal(calls,0);
});
test("substituição remove somente projeções obsoletas do merchant solicitado",async()=>{
 const {removeStaleMerchantProjection}=await import("./repository");
 const calls:any[]=[];const db:any={query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return{rowCount:13};}};
 assert.equal(await removeStaleMerchantProjection(db,"17893",["p1","p2"]),13);
 assert.deepEqual(calls[0].params,["17893",["p1","p2"]]);
 assert.match(calls[0].sql,/DELETE FROM catalog_search_products WHERE merchant_id=/);
 assert.match(calls[0].sql,/external_merchant_id=\$1/);
 assert.match(calls[0].sql,/NOT \(product_id=ANY\(\$2::text\[\]\)\)/);
});

test("V3 facets unnest deduplicated family IDs, never parse raw, gate version",async()=>{
 const calls:string[]=[];const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string)=>{calls.push(sql);return {rows:[{facets:{}}]};}} as any);
 await repo.getFacets({colors:["azul"],brands:["Nike"],sizes:[40]});
 assert.match(calls[0],/SELECT DISTINCT unnest\(color_family_ids\)/);
 assert.match(calls[0],/color_taxonomy_version/);assert.doesNotMatch(calls[0],/colour_raw|raw_payload|regexp_split/);
 await assert.rejects(repo.listProducts({colors:["pretolino"],page:1,pageSize:21,sort:"recommended"}),/INVALID_COLOR_FAMILY/);
 assert.equal(calls.length,1);
});

test("preview brand gate scopes products, total and every dimension facet before pagination",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const db:any={async query(sql:string,params:unknown[]=[]){
  calls.push({sql,params});
  if(sql.includes("count(*)::int total"))return {rows:[{total:3}]};
  if(sql.includes("jsonb_build_object"))return {rows:[{facets:{}}]};
  return {rows:[]};
 }};
 const repo=new PgCatalogSearchProjectionRepository(db);
 await repo.listProducts({selectedBrandsOnly:true,page:1,pageSize:21,sort:"recommended"});
 await repo.countProducts({selectedBrandsOnly:true,brands:["Olimpikus"]});
 await repo.getFacets({selectedBrandsOnly:true,brands:["Nike"],activities:["FUTSAL"]});
 assert.equal(calls.length,3);
 for(const item of calls){
  assert.match(item.sql,/lower\(btrim\(c\.brand_raw\)\) = ANY/);
  assert.ok(item.params.some(p=>Array.isArray(p)&&p.includes("nike")&&p.includes("olympikus")));
  assert.doesNotMatch(item.sql,/INSERT INTO|UPDATE |DELETE FROM/i);
 }
 assert.ok(calls[1].params.some(p=>Array.isArray(p)&&p.includes("olympikus")&&p.includes("olimpikus")));
 const facetQuery=calls[2].sql;
 assert.ok((facetQuery.match(/lower\(btrim\(c\.brand_raw\)\) = ANY/g)??[]).length>=10,
   "every facet dimension must honor the 37-brand preview scope");
 await repo.listProducts({selectedBrandsOnly:true,brands:["D'Six"],page:1,pageSize:21,sort:"recommended"});
 assert.match(calls[3].sql,/AND false/);
 const legacyCalls=calls.length;
 await repo.listProducts({brands:["Nike"],page:1,pageSize:21,sort:"recommended"});
 assert.ok(!calls[legacyCalls].sql.includes("lower(btrim(c.brand_raw))"));
 assert.match(calls[legacyCalls].sql,/brand_normalized = ANY/);
});

test("production list, count, facets, detail and click share fresh sports and verified offer gates",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const db:any={query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return {rows:[{total:1}]}}};
 const repo=new PgCatalogSearchProjectionRepository(db,true);
 await repo.listProducts({page:1,pageSize:10,sort:"recommended"});
 await repo.countProducts({});await repo.getFacets({});
 await repo.getProduct("p");await repo.getOffer("o");
 assert.equal(calls.length,5);
 for(const {sql,params} of calls){
  for(const fragment of ["SNEAKER_CONFIRMED","LIFESTYLE","verified.in_stock IS TRUE","verified.current_price=c.current_price","verified.last_seen_at","interval '3 days'","lower(btrim(c.brand_raw))","c.activities &&","REGULAR_PRICE"])assert.ok(sql.includes(fragment),fragment);
  assert.ok(params.some(v=>Array.isArray(v)&&v.includes("RUNNING")));
 }
 assert.equal(calls[3].params.at(-1),"p");assert.equal(calls[4].params.at(-1),"o");
});

test("federated recommended sort binds a timestamp parameter and preserves LIMIT/OFFSET",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return{rows:[]}}} as any,false,true);
 const timestamp="2026-12-15T00:00:00.000Z";
 await repo.listProducts({externalMerchantId:"43984",available:true,page:2,pageSize:21,sort:"recommended",sortReference:timestamp});
 const q=calls[0];
 assert.match(q.sql,/\$3::timestamptz-c\.source_updated_at/);
 assert.match(q.sql,/LIMIT \$4 OFFSET \$5/);
 assert.deepEqual(q.params,["43984",true,timestamp,21,21]);
 assert.doesNotMatch(q.sql,/(?<!\$)\b3::timestamptz/);
 await repo.listProducts({page:1,pageSize:21,sort:"price-asc",sortReference:timestamp});
 assert.deepEqual(calls[1].params,[21,0]);
 assert.doesNotMatch(calls[1].sql,/::timestamptz/);
});

test("federated facets share identical scopes without collapsing selected dimensions",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return {rows:[{facets:{}}]}}} as any,false,true);
 await repo.getFacets({selectedBrandsOnly:true,available:true});
 assert.equal((calls[0].sql.match(/FROM catalog_search_products c/g)??[]).length,1);
 assert.match(calls[0].sql,/AS MATERIALIZED/);
 await repo.getFacets({selectedBrandsOnly:true,available:true,brands:["Nike"],sizes:[40]});
 assert.equal((calls[1].sql.match(/FROM catalog_search_products c/g)??[]).length,3);
 assert.ok(calls[1].params.some(p=>Array.isArray(p)&&p.includes(40)));
 assert.match(calls[1].sql,/facet_brands AS MATERIALIZED/);
 assert.match(calls[1].sql,/facet_sizes AS MATERIALIZED/);
});

import {inferNetshoesSkuSize,NETSHOES_SIZE_SQL} from "../integrations/rakuten/skuSize";
test("Netshoes SKU pattern covers confirmed sample, not color or unknown format",()=>{
 for(const size of [39,40,41,42,43,44]){
  const result=inferNetshoesSkuSize("SG4-01QW-006-"+size);
  assert.equal(result?.size,size);assert.equal(result?.group,"SG4-01QW-006");assert.equal(result?.system,"BR");
 }
 for(const sku of ["SG4-01QW-006","SG4-01QW-006-55","SG4-01QW-006-15","ANY-40","SG4-01QW-006-40-extra",null])assert.equal(inferNetshoesSkuSize(sku),null);
});
test("only private Netshoes repo uses SKU size consistently across list/count/facets",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const db={query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return {rows:[{facets:{},total:1}]}}} as any;
 assert.throws(()=>new PgCatalogSearchProjectionRepository(db,true,true,true),/NETSHOES_SIZE_SCOPE/);
 const repo=new PgCatalogSearchProjectionRepository(db,false,true,true);
 const f={externalMerchantId:"43984",sizes:[40]};
 await repo.listProducts({...f,page:1,pageSize:21,sort:"price-asc"});await repo.countProducts(f);await repo.getFacets(f);
 for(const call of calls){assert.match(call.sql,/v.merchant_product_id/);assert.match(call.sql,/v.id=o.variant_id/);assert.ok(call.params.some(p=>Array.isArray(p)&&p.includes(40)));assert.equal(Math.max(...[...call.sql.matchAll(/\$(\d+)/g)].map(x=>Number(x[1]))),call.params.length);}
 await new PgCatalogSearchProjectionRepository(db,false,true).countProducts(f);
 assert.doesNotMatch(calls[3].sql,/v.merchant_product_id/);
});

test("federated first page ranks narrow rows and hydrates only selected offers",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return{rows:[]}}} as any,false,true,true);
 await repo.listProducts({externalMerchantId:"43984",page:1,pageSize:21,sort:"price-asc"});
 const q=calls[0],parts=q.sql.split(") SELECT c.*,o.affiliate_url");
 assert.equal(parts.length,2);
 assert.match(parts[0],/WITH ranked AS MATERIALIZED/);
 assert.match(parts[0],/LIMIT \$2 OFFSET \$3/);
 assert.doesNotMatch(parts[0],/c\.\*|affiliate_url|product_variants/);
 assert.match(parts[1],/LEFT JOIN product_variants/);
 assert.match(parts[1],/ORDER BY r\.__federated_sort ASC NULLS LAST/);
 await repo.listProducts({externalMerchantId:"43984",sizes:[40],page:2,pageSize:21,sort:"price-asc"});
 const filtered=calls[1].sql.split(") SELECT c.*,o.affiliate_url")[0];
 assert.match(filtered,/LEFT JOIN product_variants/);
 assert.match(filtered,/normalized_sizes END\) &&/);
 assert.deepEqual(calls[1].params,["43984",[40],21,21]);
});
test("production detail and click bind identifiers rather than literal parameter numbers",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return{rows:[]}}} as any,true);
 await repo.getProduct("product-id");await repo.getOffer("offer-id");
 assert.ok(calls[0].sql.includes("c.product_id=$"+calls[0].params.length+" ORDER BY"));
 assert.ok(calls[1].sql.endsWith("c.representative_offer_id=$"+calls[1].params.length));
});

test("private size options preserve each variant price and reject ambiguous groups",async()=>{
 const seed={sku:"SG4-01QW-006-39",gtin:"07908982103609",product_name:"Asics Gel Hypersonic 6",brand_normalized:"asics",merchant_id:"m",provider_id:"p"};
 const first={...seed,product_id:"id39",normalized_sizes:[39],current_price:"427.40",variant_price:"427.40",variant_in_stock:true,currency:"BRL"};
 const second={...first,sku:"SG4-01QW-006-40",gtin:"07908982103616",product_id:"id40",normalized_sizes:[40],current_price:"417.99",variant_price:"417.99"};
 let rows=[second,first],calls=0;
 const db:any={query:async(sql:string,params:unknown[])=>{
  calls++;if(sql.includes("SELECT v.merchant_product_id"))return{rows:[seed]};
  assert.ok(params.includes("SG4-01QW-006-%"));return{rows};
 }};
 const repo=new PgCatalogSearchProjectionRepository(db,false,true,true);
 const options=await repo.getVariantOptions("id39");
 assert.deepEqual(options.map(r=>[r.product_id,r.current_price]),[["id39","427.40"],["id40","417.99"]]);
 for(const bad of [{...second,gtin:first.gtin},{...second,variant_price:"1"},{...second,product_name:"Different"},{...second,variant_in_stock:false}]){
  rows=[first,bad];assert.deepEqual(await repo.getVariantOptions("id39"),[]);
 }
 const before=calls;assert.deepEqual(await new PgCatalogSearchProjectionRepository(db,true).getVariantOptions("id39"),[]);assert.equal(calls,before);
});

test("Nike feminine Netshoes size 37 preserves SQL regex literals in every filtered query",async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const repo=new PgCatalogSearchProjectionRepository({query:async(sql:string,params:unknown[])=>{calls.push({sql,params});return {rows:[{total:1,facets:{}}]}}} as any,false,true,true);
 const f={externalMerchantId:"43984",merchants:["Netshoes"],selectedBrandsOnly:true,brands:["Nike"],genders:["FEMININO"] as const,sizes:[37],available:true};
 const filters={...f,genders:[...f.genders]};
 await repo.listProducts({...filters,page:1,pageSize:21,sort:"discount-desc"});
 await repo.countProducts(filters);
 await repo.getFacets(filters);
 for(const {sql,params} of calls){
  const exact="("+NETSHOES_SIZE_SQL+") && ";
  assert.ok(sql.includes(exact),"size predicate must retain both regex anchors and not expand replacement tokens");
  assert.ok(sql.includes("v.gtin ~ '^[0-9]{14}$'"));
  const rest=sql.slice(sql.indexOf(exact)+exact.length);
  const match=rest.match(/^\$(\d+)::numeric\[\]/);
  assert.ok(match);assert.deepEqual(params[Number(match[1])-1],[37]);
 }
});
