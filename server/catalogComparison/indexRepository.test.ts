import {test} from "node:test";
import assert from "node:assert/strict";
import {buildModelIndex,assignNetshoesGroups} from "./indexBuilder";
import {indexWhere,PgModelIndexRepository} from "./indexRepository";
import type {ModelOffer} from "./modelCards";
const n:ModelOffer={provider:"rakuten",merchantKey:"43984",merchant:"Netshoes",productKey:"n1",productId:"n1",offerId:"no1",variantKey:"v1",offerKey:"o1",name:"Tênis Nike Revolution 8 Feminino Preto",brand:"Nike",gender:"FEMININO",ageGroup:"ADULTO",universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],colors:["Preto"],colorFamilyIds:["preto"],sizes:["37"],size:37,color:"Preto",priceCents:24990,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true};
const d:ModelOffer={...n,provider:"awin",merchantKey:"17697",merchant:"Dafiti",productId:"d1",productKey:"d1",offerId:"do1",variantKey:"dv1",offerKey:"do1",priceCents:29990,previousCents:59980,advertisedDiscount:50};
test("stable model key across providers, price and selected exact variant",()=>{
 const rows=buildModelIndex([n,d,{...n,productKey:"n2",productId:"n2",variantKey:"v2",offerKey:"o2",offerId:"no2",size:38,sizes:["38"],priceCents:19990}],new Map());
 assert.equal(new Set(rows.map(r=>r.modelId)).size,1);
 assert.equal(rows[1].payload.discount_percent,50);
 assert.equal(rows[0].payload.previous_price,"249.90");
 assert.equal(rows[0].payload.promotion_status,"REGULAR_PRICE");
 assert.equal(rows[0].payload.model_evidence,"REVIEWED_MODEL");
 assert.equal(rows[2].payload.normalized_sizes[0],38);
 assert.equal(rows[2].payload.current_price,"199.90");
 assert.equal(buildModelIndex([{...d,priceCents:28990}],new Map())[0].modelId,rows[0].modelId);
});
test("conservative SKU group does not combine mismatched title or duplicate GTIN",()=>{
 const a={...n,name:"Tênis Nike Modelo Desconhecido Feminino",sku:"SG4-01QW-006-37",gtin:"00000000000001"};
 const b={...a,productId:"n2",productKey:"n2",offerId:"o2",variantKey:"v2",offerKey:"o2",size:38,sku:"SG4-01QW-006-38",gtin:"00000000000002"};
 assignNetshoesGroups([a,b]);assert.equal(a.supplierGroup,b.supplierGroup);assert.ok(a.supplierGroup);
 const duplicate={...b,supplierGroup:undefined,gtin:a.gtin},fresh={...a,supplierGroup:undefined};
 assignNetshoesGroups([fresh,duplicate]);assert.equal(fresh.supplierGroup,undefined);
});
test("where is a bound exact variant filter, own facet removed and wildcard literal",()=>{
 const q=indexWhere("a".repeat(64),{sizes:[37],colors:["preto"],genders:["FEMININO"],brands:["Nike"],search:"Revolution 8 100%",discountBuckets:["40% - 49%"]});
 assert.match(q.sql,/size=ANY/);assert.match(q.sql,/colors &&/);assert.match(q.sql,/discount>=40 AND discount<50/);assert.match(q.sql,/strpos/);
 assert.ok(q.params.includes("100%"));assert.equal(q.params[0],"a".repeat(64));
 assert.doesNotMatch(indexWhere("a".repeat(64),{sizes:[37],genders:["FEMININO"]},"sizes").sql,/size=ANY/);
 assert.match(indexWhere("a".repeat(64),{brands:["inexistente"]}).sql,/false/);
});
test("page groups globally by model and ranks max confirmed discount independently of cheapest",async()=>{
 const payload=buildModelIndex([d],new Map())[0].payload;
 const queries:string[]=[];
 const database={query:async(sql:string,params?:any[])=>{queries.push(sql);if(sql.includes("prior.price_cents"))return {rows:[]};if(sql.includes("count(DISTINCT model_id)::int total"))return {rows:[{total:1}]};assert.equal(params?.at(-1),21);return {rows:[{model_id:"a".repeat(64),offer_count:2,payload,promotion:payload,stores:[payload]}]}}};
 const fallback={listProducts:async()=>[],countProducts:async()=>0,getFacets:async()=>({}),getProduct:async()=>[],getOffer:async()=>null};
 const repo=new PgModelIndexRepository(database,"a".repeat(64),fallback,false);
 const items=await repo.listProducts({page:2,pageSize:21,sort:"discount-desc"});assert.equal(items.length,1);assert.equal(items[0].model_offer_count,2);
 assert.match(queries[0],/GROUP BY model_id/);assert.match(queries[0],/max\(discount\) best_discount/);assert.match(queries[0],/min\(price_cents\) lowest/);assert.match(queries[0],/LIMIT \$\d+ OFFSET \$\d+/);
 assert.equal(await repo.countProducts({}),1);
});
