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
 const database={query:async(sql:string,params?:any[])=>{queries.push(sql);if(sql.includes("prior.price_cents"))return {rows:[]};if(sql.includes("count(DISTINCT model_id)::int total")||sql.includes("SELECT model_count total"))return {rows:[{total:1}]};assert.equal(params?.at(-1),21);return {rows:[{model_id:"a".repeat(64),offer_count:2,payload,promotion:payload,stores:[payload]}]}}};
 const fallback={listProducts:async()=>[],countProducts:async()=>0,getFacets:async()=>({}),getProduct:async()=>[],getOffer:async()=>null};
 const repo=new PgModelIndexRepository(database,"a".repeat(64),fallback,false);
 const items=await repo.listProducts({page:2,pageSize:21,sort:"discount-desc"});assert.equal(items.length,1);assert.equal(items[0].model_offer_count,2);
 assert.match(queries[0],/GROUP BY model_id/);assert.match(queries[0],/page_offers AS MATERIALIZED/);assert.match(queries[0],/FROM page p CROSS JOIN LATERAL/);assert.match(queries[0],/AND model_id=p.model_id OFFSET 0/);assert.doesNotMatch(queries[0],/matched AS MATERIALIZED \(SELECT \*/);assert.match(queries[0],/max\(discount\) best_discount/);assert.match(queries[0],/min\(price_cents\) lowest/);assert.match(queries[0],/LIMIT \$\d+ OFFSET \$\d+/);
 assert.equal(await repo.countProducts({}),1);
});

test("Novablast 5 TR is one reviewed model across colors/sizes, not road Novablast 5",()=>{
 const a={...d,name:"Tênis Asics Novablast 5 TR Feminino - Bege - Asics",brand:"Asics",color:"bege",colors:["Bege"],colorFamilyIds:["bege"],size:39,sizes:["39"],priceCents:79990,previousCents:null,advertisedDiscount:null};
 const b={...a,name:"Tênis Asics Novablast 5 TR Feminino - Rosa - Asics",productKey:"tr2",productId:"tr2",offerId:"tr2",offerKey:"tr2",variantKey:"tr2",color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],size:36,sizes:["36"]};
 const road={...b,name:"Tênis Asics Novablast 5 Feminino - Rosa - Asics",productId:"road",productKey:"road",offerId:"road",offerKey:"road",variantKey:"road"};
 const rows=buildModelIndex([a,b,road],new Map());
 assert.equal(rows[0].modelId,rows[1].modelId);assert.notEqual(rows[0].modelId,rows[2].modelId);
 assert.equal(rows[0].name,"Asics Novablast 5 TR Feminino");
});
test("conservative source model and cross-store GTIN evidence; versions and unknown demographics stay separate",()=>{
 const make=(o:ModelOffer,id:string,name:string,gtin?:string):ModelOffer=>({...o,brand:"Nike",name,productKey:id,productId:id,variantKey:id,offerKey:id,offerId:id,gtin});
 const base="Tênis Nike Pegasus 40 Feminino";
 const a=make(d,"a",base+" - Preto"),b=make(d,"b",base+" - Rosa");
 a.color="Preto";a.colors=["Preto"];a.colorFamilyIds=["preto"];
 b.color="Rosa";b.colors=["Rosa"];b.colorFamilyIds=["rosa"];
 const other=make(n,"other","Nike Pegasus 40 Feminino Preto");other.colorFamilyIds=["preto"];
 let rows=buildModelIndex([a,b,other],new Map());
 assert.equal(rows[0].modelId,rows[1].modelId);assert.equal(rows[0].payload.model_evidence,"EXACT_COMPILER_MODEL");
 assert.equal(rows[0].modelId,rows[2].modelId);
 const prefix="0789123456789";let sum=0;for(let i=0;i<13;i++)sum+=Number(prefix[i])*(i%2===0?3:1);const gtin=prefix+((10-sum%10)%10);
 a.gtin=gtin;other.gtin=gtin;
 rows=buildModelIndex([a,b,other],new Map());assert.equal(new Set(rows.map(r=>r.modelId)).size,1);assert.equal(rows[0].payload.model_evidence,"CORROBORATED_MODEL");
 const version=make(n,"gtx","Tênis Nike Pegasus 40 GTX Feminino - Preto",gtin);version.colorFamilyIds=["preto"];
 rows=buildModelIndex([a,b,other,version],new Map());assert.notEqual(rows[0].modelId,rows[2].modelId);assert.notEqual(rows[0].modelId,rows[3].modelId);
 const unknown={...b,ageGroup:null};rows=buildModelIndex([a,unknown],new Map());assert.equal(new Set(rows.map(r=>r.modelId)).size,2);
 const wrongSize={...other,size:38,sizes:["38"]};rows=buildModelIndex([a,b,wrongSize],new Map());assert.notEqual(rows[0].modelId,rows[2].modelId);
});

test("expanded reviewed models combine stores but preserve exact suffix, variant price and demographic",()=>{
 const a={...n,name:"Tênis Nike Pegasus 41 Feminino Preto"};
 const b={...d,name:"Tênis de Corrida Nike Pegasus 41 Feminino - Rosa - Nike",color:"Rosa",colors:["Rosa"],size:38,sizes:["38"],priceCents:39990};
 const gtx={...d,productId:"gtx",productKey:"gtx",offerId:"gtx",variantKey:"gtx",offerKey:"gtx",name:"Tênis Nike Pegasus 41 GTX Feminino"};
 const male={...d,productId:"m",productKey:"m",offerId:"m",variantKey:"m",offerKey:"m",name:"Tênis Nike Pegasus 41 Masculino",gender:"MASCULINO" as const};
 const rows=buildModelIndex([a,b,gtx,male],new Map());
 assert.equal(rows[0].modelId,rows[1].modelId);
 assert.equal(rows[0].payload.model_evidence,"REVIEWED_MODEL");
 assert.equal(rows[0].priceCents,24990);assert.equal(rows[1].priceCents,39990);
 assert.equal(rows[1].size,38);assert.notEqual(rows[0].modelId,rows[2].modelId);assert.notEqual(rows[0].modelId,rows[3].modelId);
});

import {rankModelCandidates,type CandidateOffer} from "./modelCandidates";
test("candidate audit ranks unreviewed common models without treating demographic, technical or source-only differences as evidence",()=>{
 const a:CandidateOffer={modelId:"a",name:"Tênis Nike Pegasus 40 Feminino Preto",brand:"Nike",merchant:"Netshoes",gender:"FEMININO",ageGroup:"ADULTO",style:"PERFORMANCE",activities:["RUNNING"],universe:"SNEAKER_CONFIRMED",colors:["Preto"],size:"37",offers:3};
 const b={...a,modelId:"b",merchant:"Dafiti BR",name:"Nike Pegasus 40 Feminino Rosa",colors:["Rosa"],offers:2};
 const c={...b,modelId:"c",merchant:"Outra Loja",gender:"MASCULINO",name:"Nike Pegasus 40 Masculino Rosa"};
 const d={...b,modelId:"d",name:"Nike Pegasus 40 GTX Feminino"};
 const reviewed={...a,name:"Nike Pegasus 41 Feminino"};
 const ranked=rankModelCandidates([a,b,c,d,reviewed]);
 assert.deepEqual(ranked,[{name:"Nike Pegasus 40",brand:"Nike",gender:"FEMININO",ageGroup:"ADULTO",stores:["Dafiti BR","Netshoes"],cards:2,offers:5}]);
 assert.deepEqual(rankModelCandidates([a,{...b,modelId:"a"}]),[]);
});

test("new independently supplied exact compiler models join the same card, prices and links remain variant-specific",()=>{
 const a={...n,name:"Tênis Nike Pegasus 40 Feminino - Preto",affiliateUrl:"https://example.com/a"};
 const b={...d,name:"Tênis Nike Pegasus 40 Feminino - Rosa",color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],size:38,sizes:["38"],affiliateUrl:"https://example.com/b"};
 const extra={...b,productId:"extra",productKey:"extra",offerId:"extra",offerKey:"extra",variantKey:"extra",size:39,sizes:["39"],priceCents:42990};
 const rows=buildModelIndex([a,b,extra],new Map());
 assert.equal(new Set(rows.map(r=>r.modelId)).size,1);
 assert.equal(rows[0].payload.model_evidence,"EXACT_COMPILER_MODEL");
 assert.equal(rows[0].payload.affiliate_url,"https://example.com/a");
 assert.equal(rows[1].payload.affiliate_url,"https://example.com/b");
 assert.equal(rows[2].priceCents,42990);
 assert.equal(buildModelIndex([a,b],new Map())[0].modelId,rows[0].modelId);
 const version={...b,name:"Tênis Nike Pegasus 40 GTX Feminino - Rosa"};
 assert.notEqual(buildModelIndex([a,version],new Map())[0].modelId,buildModelIndex([a,version],new Map())[1].modelId);
});

test("catalog reviewed titles consolidate real candidate models without requiring an equal variant GTIN",()=>{
 const child={...n,name:"Tênis Nike Cosmic Runner Infantil Preto",gender:"UNISSEX" as const,ageGroup:"INFANTIL" as const,gtin:null,affiliateUrl:"https://example.com/net"};
 const other={...d,name:"Nike Cosmic Runner Infantil Rosa",gender:"UNISSEX" as const,ageGroup:"INFANTIL" as const,color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],size:32,sizes:["32"],gtin:null,affiliateUrl:"https://example.com/daf"};
 const third={...other,merchant:"Fut Fanatics BR",merchantKey:"other",productId:"third",productKey:"third",offerId:"third",offerKey:"third",variantKey:"third",priceCents:45990,affiliateUrl:"https://example.com/fut"};
 let receipt:any;const rows=buildModelIndex([child,other,third],new Map(),r=>{receipt=r});
 assert.equal(new Set(rows.map(r=>r.modelId)).size,1);
 assert.equal(rows[0].payload.model_evidence,"CATALOG_REVIEWED_TITLE");
 assert.equal(receipt.corroborated,1);assert.equal(receipt.mergedCards,2);
 assert.equal(rows[1].size,32);assert.equal(rows[1].payload.affiliate_url,"https://example.com/daf");assert.equal(rows[2].priceCents,45990);
 assert.equal(buildModelIndex([child,other],new Map())[0].modelId,rows[0].modelId);
 for(const bad of [{...other,name:"Nike Cosmic Runner SE 2 Infantil Rosa"},{...other,name:"Nike Cosmic Runner Trail Infantil Rosa"},{...other,ageGroup:"ADULTO" as const},{...other,gender:"FEMININO" as const},{...other,name:"Nike Cosmic Runner Infantil Feminino Rosa"}]){
  const tested=buildModelIndex([child,bad],new Map());assert.notEqual(tested[0].modelId,tested[1].modelId);
 }
});
test("candidate football surfaces never merge, even when the family is identical",()=>{
 const a={...n,brand:"Penalty",name:"Chuteira Penalty Matis XXI Futsal Infantil Preto",gender:"UNISSEX" as const,ageGroup:"INFANTIL" as const,activities:["FUTSAL"],gtin:null};
 const b={...d,brand:"Penalty",name:"Penalty Matis XXI Futsal Infantil Rosa",gender:"UNISSEX" as const,ageGroup:"INFANTIL" as const,activities:["FUTSAL"],color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],gtin:null};
 const society={...b,name:"Chuteira Penalty Matis XXI Society Infantil Rosa",activities:["FUTEBOL_SOCIETY"],productId:"soc",productKey:"soc",offerId:"soc",offerKey:"soc",variantKey:"soc"};
 const rows=buildModelIndex([a,b,society],new Map());
 assert.equal(rows[0].modelId,rows[1].modelId);assert.notEqual(rows[0].modelId,rows[2].modelId);
 assert.equal(rows[0].payload.model_evidence,"CATALOG_REVIEWED_TITLE");
});

test("new football model generations are automatically grouped only with the same explicit surface and variant-safe titles",()=>{
 const a={...n,brand:"Penalty",name:"Chuteira Penalty Matis XXI Futsal Masculino Preto",gender:"MASCULINO" as const,ageGroup:"ADULTO" as const,activities:["FUTSAL"],gtin:null,affiliateUrl:"https://example.com/first"};
 const b={...d,brand:"Penalty",name:"Penalty Matis XXI Futsal Masculino Rosa",gender:"MASCULINO" as const,ageGroup:"ADULTO" as const,activities:["FUTSAL"],color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"],size:38,sizes:["38"],gtin:null,affiliateUrl:"https://example.com/second",priceCents:21990};
 const rows=buildModelIndex([a,b],new Map());
 assert.equal(rows[0].modelId,rows[1].modelId);
 assert.equal(rows[0].payload.model_evidence,"EXACT_COMPILER_MODEL");
 assert.equal(rows[0].payload.affiliate_url,"https://example.com/first");
 assert.equal(rows[1].payload.affiliate_url,"https://example.com/second");
 assert.equal(rows[1].priceCents,21990);assert.equal(rows[1].size,38);
 for(const bad of [{...b,name:"Penalty Matis XX Futsal Masculino Rosa"},{...b,name:"Penalty Matis XXI Society Masculino Rosa",activities:["FUTEBOL_SOCIETY"]},{...b,name:"Penalty Matis XXI Masculino Rosa"},{...b,name:"Penalty Matis XXI Futsal Masculino TF Rosa"},{...b,name:"Penalty Matis XXI Futsal Masculino Rosa",ageGroup:"INFANTIL" as const}]){
  const separate=buildModelIndex([a,bad],new Map());assert.notEqual(separate[0].modelId,separate[1].modelId);
 }
});


test("Netshoes Revolution 8 Utility repeated supplier title forms one card, with every actual offer intact",()=>{
 const raw="Tênis Nike Revolution 8 Utility Masculino - Masculino";
 const make=(id:string,priceCents:number,attrs:Partial<ModelOffer>={}):ModelOffer=>({...n,name:raw,gender:"MASCULINO",ageGroup:"ADULTO",color:null,colors:[],colorFamilyIds:[],size:null,sizes:[],gtin:null,sku:null,priceCents,productKey:id,productId:id,offerId:id,variantKey:id,offerKey:id,affiliateUrl:"https://example.com/"+id,sourceImage:"https://example.com/"+id+".jpg",...attrs});
 const sample=[make("green",47499),make("brown",47499),make("another",45999,{size:40,sizes:["40"]})];
 const different=[make("road",47499,{name:"Tênis Nike Revolution 8 Masculino - Masculino"}),make("7",47499,{name:"Tênis Nike Revolution 7 Utility Masculino - Masculino"}),make("wide",47499,{name:"Tênis Nike Revolution 8 Utility Wide Masculino - Masculino"}),make("woman",47499,{name:"Tênis Nike Revolution 8 Utility Feminino - Feminino",gender:"FEMININO"}),make("unknown",47499,{ageGroup:null})];
 const rows=buildModelIndex([...sample,...different],new Map());
 assert.equal(new Set(rows.slice(0,3).map(r=>r.modelId)).size,1);
 assert.equal(rows[0].name,"Nike Revolution 8 Utility Masculino");
 assert.equal(new Set(rows.map(r=>r.modelId)).size,6);
 assert.deepEqual(rows.slice(0,3).map(r=>[r.offerId,r.priceCents,r.size,r.payload.affiliate_url,r.payload.primary_image_url]),sample.map(o=>[o.offerId,o.priceCents,o.size,o.affiliateUrl,o.sourceImage]));
 // Both age-unknown rows can share the exact merchant title, but cannot
 // join adult or other source/merchant groups based on missing metadata.
 const unknown=[make("u1",47499,{ageGroup:null}),make("u2",47499,{ageGroup:null})];
 const unknownRows=buildModelIndex([...sample,...unknown,make("u3",47499,{ageGroup:null,provider:"awin",merchantKey:"d",merchant:"Dafiti"})],new Map());
 assert.equal(unknownRows[3].modelId,unknownRows[4].modelId);
 assert.notEqual(unknownRows[3].modelId,unknownRows[0].modelId);
 assert.notEqual(unknownRows[3].modelId,unknownRows[5].modelId);
 assert.equal(unknownRows[3].ageGroup,null);
 const conflict=make("conflict",47499,{name:"Tênis Nike Revolution 8 Utility Masculino - Feminino"});
 assert.notEqual(buildModelIndex([sample[0],conflict],new Map())[0].modelId,buildModelIndex([sample[0],conflict],new Map())[1].modelId);
});

test("Corre Vento screenshot: product title size does not split actual variants, price, color and link stay exact",()=>{
 const make=(id:string,product:string,title:string,size:number,color:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...d,brand:"Olympikus",name:title,productId:product,productKey:product,offerId:id,offerKey:id,variantKey:id,gender:"MASCULINO",ageGroup:"ADULTO",color,colors:[color],colorFamilyIds:[color.toLowerCase()],size,sizes:[String(size)],priceCents:39999,previousCents:null,advertisedDiscount:null,affiliateUrl:"https://example.com/"+id,...attrs});
 const variants=[
  make("o34","orange","Tênis Olympikus Corre Vento 3 41 Laranja",34,"Laranja"),
  make("o39","orange","Tênis Olympikus Corre Vento 3 41 Laranja",39,"Laranja",{priceCents:38999}),
  make("p36","black","Tênis Olympikus Corre Vento 3 43 Preto",36,"Preto"),
  make("p43","black","Tênis Olympikus Corre Vento 3 43 Preto",43,"Preto"),
  make("b40","blue","Tênis Olympikus Corre Vento 3 40 Azul",40,"Azul"),
  make("net42","net","Tênis Olympikus Corre Vento 3 Masculino Azul",42,"Azul",{provider:"rakuten",merchantKey:"43984",merchant:"Netshoes",priceCents:37999})
 ];
 const separate=[
  make("female","female","Tênis Olympikus Corre Vento 3 Feminino Azul",40,"Azul",{gender:"FEMININO"}),
  make("g3","g3","Tênis Olympikus Corre Grafeno 3 Masculino Azul",40,"Azul"),
  make("c3","c3","Tênis Olympikus Corre 3 Masculino Azul",40,"Azul"),
  make("v2","v2","Tênis Olympikus Corre Vento 2 Masculino Azul",40,"Azul"),
  make("wide","wide","Tênis Olympikus Corre Vento 3 Wide Masculino Azul",40,"Azul"),
  make("unknown","unknown","Tênis Olympikus Corre Vento 3 41 Azul",41,"Azul",{gender:null}),
 ];
 const original=JSON.stringify(variants);
 const rows=buildModelIndex([...variants,...separate],new Map());
 assert.equal(new Set(rows.slice(0,variants.length).map(r=>r.modelId)).size,1);
 assert.equal(rows[0].name,"Olympikus Corre Vento 3 Masculino");
 assert.equal(new Set(rows.map(r=>r.modelId)).size,1+separate.length);
 assert.equal(rows.at(-1)?.name,"Olympikus Corre Vento 3");
 assert.deepEqual(rows.slice(0,variants.length).map(r=>[r.offerId,r.size,r.payload.color,r.priceCents,r.payload.affiliate_url]),variants.map(o=>[o.offerId,o.size,o.color,o.priceCents,o.affiliateUrl]));
 assert.equal(JSON.stringify(variants),original);
 const unknowns=buildModelIndex([make("u1","u1","Tênis Olympikus Corre Vento 3 41 Laranja",34,"Laranja",{gender:null}),make("u2","u2","Tênis Olympikus Corre Vento 3 43 Preto",36,"Preto",{gender:null}),make("u3","u3","Tênis Olympikus Corre Vento 3 40 Azul",40,"Azul",{gender:null,provider:"rakuten",merchant:"Netshoes",merchantKey:"43984"})],new Map());
 assert.equal(unknowns[0].modelId,unknowns[1].modelId);assert.notEqual(unknowns[0].modelId,unknowns[2].modelId);
 assert.equal(unknowns[0].gender,null);assert.doesNotMatch(unknowns[0].name,/Unissex/);
});
test("all-store exact compiler title uses sibling sizes but keeps the actual offer scope",()=>{
 const make=(o:ModelOffer,id:string,product:string,title:string,size:number,color:string):ModelOffer=>({...o,brand:"Mizuno",name:title,productId:product,productKey:product,offerId:id,offerKey:id,variantKey:id,size,sizes:[String(size)],color,colors:[color],colorFamilyIds:[color.toLowerCase()],affiliateUrl:"https://example.com/"+id});
 const a=make(d,"a","p","Tênis Mizuno Wave Titan 3 41 Preto",36,"Preto");
 const b=make(d,"b","p",a.name,41,"Preto");
 const c=make(n,"c","q","Tênis Mizuno Wave Titan 3 Feminino Rosa",39,"Rosa");
 const rows=buildModelIndex([a,b,c],new Map());
 assert.equal(new Set(rows.map(r=>r.modelId)).size,1);
 assert.deepEqual(rows.map(r=>r.size),[36,41,39]);
 assert.equal(rows[0].name,"Mizuno Wave Titan 3 Feminino");
 for(const v of [{...c,name:"Tênis Mizuno Wave Titan 4 Feminino Rosa"},{...c,name:"Tênis Mizuno Wave Titan 3 GTX Feminino Rosa"},{...c,name:"Tênis Mizuno Wave Titan 3 Masculino Rosa"}]){
  const other=buildModelIndex([a,b,v],new Map());assert.notEqual(other[0].modelId,other[2].modelId);
 }
});

test("residual reviewed football cards join the established model even when title color is not a variant attribute",()=>{
 const make=(base:ModelOffer,id:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...base,brand:"Penalty",name:"Chuteira Penalty Matis XXI Futsal Infantil Preto",gender:"UNISSEX",ageGroup:"INFANTIL",activities:["FUTSAL"],sku:null,gtin:null,productId:id,productKey:id,offerId:id,offerKey:id,variantKey:id,size:32,sizes:["32"],color:"Preto",colors:["Preto"],colorFamilyIds:["preto"],affiliateUrl:"https://example.com/"+id,...attrs});
 const a=make(n,"net"),b=make(d,"daf",{name:"Chuteira Penalty Matis XXI Futsal Infantil Rosa",color:"Rosa",colors:["Rosa"],colorFamilyIds:["rosa"]});
 const c=make(d,"residual",{name:"Chuteira Penalty Matis XXI Futsal Infantil Preto e Branco",color:null,colors:[],colorFamilyIds:[],size:31,sizes:["31"],priceCents:19990});
 const anchored=buildModelIndex([a,b],new Map());
 const r=buildModelIndex([a,b,c],new Map());
 assert.equal(new Set(r.map(x=>x.modelId)).size,1);
 assert.equal(r[0].modelId,anchored[0].modelId);
 assert.equal(r[2].payload.color,null);assert.equal(r[2].size,31);assert.equal(r[2].priceCents,19990);assert.equal(r[2].payload.affiliate_url,c.affiliateUrl);
 for(const bad of [make(d,"surface",{name:"Chuteira Penalty Matis XXI Society Infantil Preto",activities:["FUTEBOL_SOCIETY"]}),make(d,"gender",{name:"Chuteira Penalty Matis XXI Futsal Infantil Masculino Preto",gender:"MASCULINO"}),make(d,"version",{name:"Chuteira Penalty Matis XXI Futsal Infantil Pro Preto"}),make(d,"age",{name:"Chuteira Penalty Matis XXI Futsal Adulto Preto",ageGroup:"ADULTO"})]){
  const separate=buildModelIndex([a,b,c,bad],new Map());assert.notEqual(separate[0].modelId,separate[3].modelId);
 }
});
test("universal residual pass consolidates another brand within a single store with confirmed model and surface",()=>{
 const make=(id:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...d,brand:"Umbro",name:"Chuteira Umbro Speed 9 Society Adulto Preto",gender:"MASCULINO",ageGroup:"ADULTO",activities:["FUTEBOL_SOCIETY"],gtin:null,productKey:id,productId:id,offerId:id,offerKey:id,variantKey:id,color:"Preto",colors:["Preto"],colorFamilyIds:["preto"],...attrs});
 const a=make("a"),b=make("b",{name:"Chuteira Umbro Speed 9 Society Masculino Azul",color:"Azul",colors:["Azul"],colorFamilyIds:["azul"],size:39,sizes:["39"]});
 const c=make("c",{name:"Chuteira Umbro Speed 9 Futsal Masculino Azul",activities:["FUTSAL"],color:"Azul",colors:["Azul"],colorFamilyIds:["azul"]});
 const r=buildModelIndex([a,b,c],new Map());
 assert.equal(r[0].modelId,r[1].modelId);assert.notEqual(r[0].modelId,r[2].modelId);
});
test("residual grouping does not attach a conflicting GTIN or erase an unresolved technical qualifier",()=>{
 const make=(base:ModelOffer,id:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...base,brand:"Penalty",name:"Chuteira Penalty Matis XXI Futsal Infantil Preto",gender:"UNISSEX",ageGroup:"INFANTIL",activities:["FUTSAL"],gtin:null,productKey:id,productId:id,offerId:id,offerKey:id,variantKey:id,color:"Preto",colors:["Preto"],colorFamilyIds:["preto"],...attrs});
 const a=make(n,"a",{gtin:"07891234567895",size:32,sizes:["32"]}),b=make(d,"b",{gtin:a.gtin,size:33,sizes:["33"],name:"Chuteira Penalty Matis XXI Futsal Infantil Laranja",color:"Laranja",colors:["Laranja"],colorFamilyIds:["laranja"]});
 const r=buildModelIndex([a,b],new Map());assert.notEqual(r[0].modelId,r[1].modelId);
 const c=make(d,"c",{name:"Chuteira Penalty Matis XXI Futsal Infantil Carbon Preto",color:"Carbon",colors:["Carbon"],colorFamilyIds:["preto"]});
 const separate=buildModelIndex([a,c],new Map());assert.notEqual(separate[0].modelId,separate[1].modelId);
});

test("V3.9 residual exact model accepts structured brand, labelled size and plain suffix colors without copying variants",()=>{
 const make=(base:ModelOffer,id:string,title:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...base,brand:"Mizuno",name:title,gender:"MASCULINO",ageGroup:"ADULTO",activities:["FUTEBOL_SOCIETY"],sku:null,gtin:null,productId:id,productKey:id,offerId:id,offerKey:id,variantKey:id,size:40,sizes:["40"],color:null,colors:[],colorFamilyIds:[],priceCents:25990,previousCents:null,advertisedDiscount:null,affiliateUrl:"https://example.com/"+id,...attrs});
 const a=make(d,"a","Chuteira Mizuno Morelia 4 Society Masculino Preto");
 const b=make(n,"b","Chuteira Morelia 4 Society Masculino Nº 42 Azul",{size:39,sizes:["39"],priceCents:26990});
 const c=make(d,"c","Chuteira Mizuno Morelia 4 Society Tam. 41,5 Violeta",{size:38,sizes:["38"]});
 const r=buildModelIndex([a,b,c],new Map());
 assert.equal(new Set(r.map(x=>x.modelId)).size,1);
 assert.deepEqual(r.map(x=>[x.size,x.payload.color,x.priceCents,x.payload.affiliate_url]),[a,b,c].map(x=>[x.size,x.color,x.priceCents,x.affiliateUrl]));
 for(const bad of [
  make(n,"wrong-brand","Chuteira Nike Morelia 4 Society Masculino Azul"),
  make(n,"generation","Chuteira Morelia 5 Society Masculino Azul"),
  make(n,"surface","Chuteira Morelia 4 Futsal Masculino Azul",{activities:["FUTSAL"]}),
  make(n,"version","Chuteira Morelia 4 Pro Society Masculino Azul"),
  make(n,"gender","Chuteira Morelia 4 Society Feminino Azul",{gender:"FEMININO"}),
  make(n,"unlabelled","Chuteira Morelia 4 Society Masculino 42 Azul"),
 ]){const rows=buildModelIndex([a,b,c,bad],new Map());assert.notEqual(rows[0].modelId,rows[3].modelId);}
});
test("V3.9 unknown-demographic residual exact model consolidates only within its supplier",()=>{
 const make=(base:ModelOffer,id:string,title:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...base,brand:"Mizuno",name:title,gender:null,ageGroup:null,activities:["FUTEBOL_SOCIETY"],sku:null,gtin:null,productId:id,productKey:id,offerId:id,offerKey:id,variantKey:id,size:40,sizes:["40"],color:null,colors:[],colorFamilyIds:[],priceCents:25990,previousCents:null,advertisedDiscount:null,...attrs});
 const a=make(d,"a","Chuteira Mizuno Morelia 4 Society Preto"),b=make(d,"b","Chuteira Mizuno Morelia 4 Society Azul");
 const c=make(n,"c","Chuteira Mizuno Morelia 4 Society Azul"),known=make(d,"known","Chuteira Mizuno Morelia 4 Society Masculino Azul",{gender:"MASCULINO",ageGroup:"ADULTO"});
 const r=buildModelIndex([a,b,c,known],new Map());
 assert.equal(r[0].modelId,r[1].modelId);
 assert.notEqual(r[0].modelId,r[2].modelId);assert.notEqual(r[0].modelId,r[3].modelId);
 assert.equal(r[0].gender,null);assert.equal(r[0].ageGroup,null);
});

test("V3.9 confirmed non-running category prefix does not fragment exact numbered models",()=>{
 const make=(base:ModelOffer,id:string,title:string,attrs:Partial<ModelOffer>={}):ModelOffer=>({...base,brand:"Mizuno",name:title,gender:"MASCULINO",ageGroup:"ADULTO",activities:["VOLLEYBALL"],sku:null,gtin:null,productId:id,productKey:id,offerId:id,offerKey:id,variantKey:id,size:40,sizes:["40"],color:null,colors:[],colorFamilyIds:[],...attrs});
 const a=make(d,"a","Tênis de Vôlei Mizuno Thunder 9 Preto"),b=make(n,"b","Tênis Mizuno Thunder 9 Azul");
 const c=make(n,"c","Tênis Mizuno Thunder 9 Trail Azul",{activities:["TRAIL"]});
 const r=buildModelIndex([a,b,c],new Map());
 assert.equal(r[0].modelId,r[1].modelId);assert.notEqual(r[0].modelId,r[2].modelId);
});
