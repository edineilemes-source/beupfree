import {test} from "node:test";
import assert from "node:assert/strict";
import {groupModelCards,type ModelOffer} from "./modelCards";
import {buildPriceBatch,historicalPrice,appendPriceBatch,type PriceObservation} from "../priceHistory/ledger";
import {readVariantPrices,VARIANT_PRICE_SOURCE_SQL} from "./source";
const base:ModelOffer={provider:"rakuten",merchantKey:"43984",productKey:"n1",variantKey:"v1",offerKey:"o1",
 name:"Tênis Nike Revolution 8 Feminino Preto",brand:"Nike",merchant:"Netshoes",gender:"FEMININO",ageGroup:"ADULTO",
 universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],sizes:["37"],colors:["Preto"],size:37,color:"Preto",
 priceCents:24990,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true};
const df:ModelOffer={...base,provider:"awin",merchantKey:"17697",merchant:"Dafiti",productKey:"d1",variantKey:"dv1",offerKey:"do1",
 name:"Tênis de Corrida Nike Revolution 8 Feminino Preto",priceCents:29990,previousCents:59980,advertisedDiscount:50};
const n38:ModelOffer={...base,productKey:"n2",variantKey:"v2",offerKey:"o2",size:38,sizes:["38"],priceCents:19990};
test("one reviewed model card with stores, true cheapest and independent advertised discount",()=>{
 const cards=groupModelCards([base,df,n38]);
 assert.equal(cards.length,1);const c=cards[0];
 assert.equal(c.name,"Nike Revolution 8");assert.equal(c.evidence,"REVIEWED_MODEL");assert.equal(c.offerCount,3);
 assert.equal(c.lowest.priceCents,19990);assert.equal(c.lowest.merchant,"Netshoes");
 assert.equal(c.bestAdvertisedDiscount?.merchant,"Dafiti");assert.equal(c.bestAdvertisedDiscount?.confirmedDiscount,50);
 assert.deepEqual(c.stores.map(s=>[s.merchant,s.lowest.priceCents,s.options.length]),[["Netshoes",19990,2],["Dafiti",29990,1]]);
});
test("size/color/merchant filters operate on real variant offers before grouping",()=>{
 const pink={...base,variantKey:"v3",offerKey:"o3",size:37,color:"Rosa",colors:["Rosa"],name:"Tênis Nike Revolution 8 Feminino Rosa",priceCents:17990};
 const c=groupModelCards([base,df,n38,pink],{sizes:[37],colors:["Preto"]})[0];
 assert.equal(c.lowest.priceCents,24990);assert.equal(c.offerCount,2);
 assert.equal(groupModelCards([base,df],{merchants:["Dafiti"]})[0].lowest.priceCents,29990);
});
test("do not merge different generations, special versions or demographic axes",()=>{
 const variants:ModelOffer[]=[base,{...df,name:"Tênis Nike Revolution 7 Feminino",productKey:"7",variantKey:"7",offerKey:"7"},
 {...df,name:"Tênis Nike Revolution 8 EasyOn Feminino",productKey:"easy",variantKey:"easy",offerKey:"easy"},
 {...df,name:"Tênis Nike Revolution 8 Masculino",gender:"MASCULINO",variantKey:"m",offerKey:"m"},
 {...df,name:"Tênis Nike Revolution 8 Infantil Feminino",ageGroup:"INFANTIL",variantKey:"kid",offerKey:"kid"},
 {...df,ageGroup:null,variantKey:"unknown",offerKey:"unknown"}];
 assert.equal(groupModelCards(variants).length,6);
});
test("unreviewed titles cannot merge across stores without a verified current Master",()=>{
 const a={...base,name:"Tênis Nike Modelo Desconhecido Feminino"},b={...df,name:a.name};
 assert.equal(groupModelCards([a,b]).length,2);
 const master={id:"verified-current",canonicalName:"Nike Modelo Desconhecido"};
 assert.equal(groupModelCards([{...a,verifiedMaster:master},{...b,verifiedMaster:master}]).length,1);
});
test("regular price never fabricates a discount; sorting preserves global cheapest",()=>{
 const regular=groupModelCards([base])[0];assert.equal(regular.bestAdvertisedDiscount,null);
 const other={...df,name:"Tênis Nike Revolution 7 Feminino",productKey:"7",offerKey:"7",variantKey:"7",priceCents:9990,previousCents:null,advertisedDiscount:null};
 assert.equal(groupModelCards([df,base,other],{},"price-asc")[0].lowest.priceCents,9990);
 assert.equal(groupModelCards([df,base,other],{},"discount-desc")[0].lowest.priceCents,24990);
 assert.throws(()=>groupModelCards([base,{...base,priceCents:19990}]),/MODEL_OFFER_CONFLICT/);
});
const at="2026-12-17T12:00:00.000Z",prior="2026-12-16T12:00:00.000Z";
const obs:PriceObservation={provider:base.provider,merchantKey:base.merchantKey,variantKey:base.variantKey,offerKey:base.offerKey,
 priceCents:base.priceCents,previousCents:null,advertisedDiscount:null,currency:"BRL",available:true,
 observedAt:at,sourceUpdatedAt:null,size:37,color:"Preto"};
test("history only compares same store, offer, variant and dimensions; no synthetic previous price",()=>{
 const old={...obs,observedAt:prior,priceCents:34990};
 const different=[{...old,merchantKey:"another"},{...old,size:38},{...old,color:"Rosa"},{...old,offerKey:"other"}];
 assert.equal(historicalPrice(obs,different).dropPercent,null);
 const found=historicalPrice(obs,[old,...different]);assert.equal(found.previous?.priceCents,34990);
 assert.equal(found.lowest,24990);assert.equal(found.dropPercent,28.57);
 assert.equal(historicalPrice({...obs,previousCents:49980,advertisedDiscount:50},[]).previous,null);
 assert.equal(historicalPrice(obs,[{...old,available:false}]).dropPercent,null);
});
test("batch stable hash, idempotency, conflict and no implicit backdating",()=>{
 const other={...obs,offerKey:"different",variantKey:"different"};
 const input={manifestSha:"a".repeat(64),observedAt:at,rows:[obs,other]};
 const a=buildPriceBatch(input),b=buildPriceBatch({...input,rows:[other,obs,obs]});
 assert.equal(a.contentSha,b.contentSha);assert.equal(a.batchId,b.batchId);assert.equal(b.rows.length,2);
 assert.throws(()=>buildPriceBatch({...input,rows:[obs,{...obs,priceCents:10000}]}),/PRICE_BATCH_CONFLICT/);
 assert.throws(()=>buildPriceBatch({...input,rows:[{...obs,observedAt:prior}]}),/PRICE_BATCH_TIME/);
 assert.throws(()=>buildPriceBatch({...input,rows:[{...obs,advertisedDiscount:20}]}),/PRICE_OBSERVATION_REVIEW/);
});
test("ledger only writes isolated tables and checks the replay receipt",async()=>{
 const batch=buildPriceBatch({manifestSha:"a".repeat(64),observedAt:at,rows:[obs]});
 const queries:string[]=[];let replay=false;
 const tx={query:async(sql:string)=>{queries.push(sql);
 if(sql.includes("RETURNING batch_id"))return {rows:replay?[]:[{batch_id:batch.batchId}]};
 if(sql.includes("SELECT content_sha"))return {rows:[{content_sha:batch.contentSha,row_count:1}]};
 if(sql.includes("SELECT count"))return {rows:[{n:1}]};
 return {rows:[]};
 }};
 assert.deepEqual(await appendPriceBatch(tx,batch),{inserted:1,replay:false});
 replay=true;assert.deepEqual(await appendPriceBatch(tx,batch),{inserted:0,replay:true});
 assert.equal(queries.filter(q=>q.includes("INSERT INTO uppulse_price_history.observations")).length,1);
 assert.ok(queries.every(q=>q.includes("uppulse_price_history.")));
});
test("source reader uses per-variant price, not projection price; Netshoes size evidence scoped",async()=>{
 const row={provider:"rakuten",merchant_key:"43984",merchant:"Netshoes",product_id:"x",variant_key:"v",offer_key:"o",sku:"SG4-01QW-006-37",gtin:"00000000000001",
 product_name:base.name,brand_raw:"Nike",audience_normalized:"FEMININO",gender_normalized:"FEMININO",age_group_normalized:"ADULTO",
 universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],size:null,colour:"Preto",currency:"BRL",current_price:"249.90",original_price:null,savings_percent:null,in_stock:true,is_for_sale:true,last_seen_at:new Date(prior)};
 const db={query:async(sql:string,params?:any[])=>{assert.equal(sql,VARIANT_PRICE_SOURCE_SQL);assert.equal(params?.[1],"%Revolution%");return {rows:[row,{...row,variant_key:"v2",offer_key:"o2",sku:"SG4-01QW-006-38",current_price:"199.90"},{...row,variant_key:null}]} }};
 const result=await readVariantPrices(db,at,"%Revolution%");
 assert.equal(result.rejected,1);assert.equal(result.observations.length,2);assert.equal(result.offers[0].size,37);assert.equal(result.offers[1].priceCents,19990);
 assert.equal(result.observations[0].previousCents,null);
 assert.match(VARIANT_PRICE_SOURCE_SQL,/o\.variant_id/);assert.match(VARIANT_PRICE_SOURCE_SQL,/o\.current_price/);
});

import {assignCandidateEvidence} from "./modelEvidence";
import type {ModelIdentity} from "./modelCards";
test("research queue: shared GTIN corroborates only matching cards and preserves variant details",()=>{
 const a:ModelOffer={...base,name:"Tênis Nike Cosmic Runner Infantil",gender:"UNISSEX",ageGroup:"INFANTIL",gtin:"07891234567895",colorFamilyIds:["black"],affiliateUrl:"https://example.com/a"};
 const b:ModelOffer={...a,provider:"awin",merchantKey:"1",merchant:"Dafiti BR",productKey:"d1",variantKey:"dv",offerKey:"do",priceCents:19990,affiliateUrl:"https://example.com/b"};
 const make=(offer:ModelOffer,key:string)=>({offer,brand:"Nike",identity:{key,name:offer.name,evidence:"SOURCE_ONLY"} as ModelIdentity});
 const rows=[make(a,"a"),make(b,"b")],before=JSON.stringify(rows.map(r=>r.offer));
 const report=assignCandidateEvidence(rows);
 assert.equal(report.reviewed,85);assert.equal(report.corroborated,1);assert.equal(report.unconfirmed,84);
 assert.equal(rows[0].identity.key,rows[1].identity.key);assert.equal(rows[0].identity.evidence,"CORROBORATED_MODEL");
 assert.equal(JSON.stringify(rows.map(r=>r.offer)),before);
 for(const bad of [{...b,gtin:null},{...b,size:38},{...b,colorFamilyIds:["pink"]},{...b,gender:"FEMININO" as const},{...b,name:"Tênis Nike Cosmic Runner Se 2 Infantil"}]){
  const rejected=[make(a,"a"),make(bad,"b")];
  assert.equal(assignCandidateEvidence(rejected).corroborated,0);
  assert.notEqual(rejected[0].identity.key,rejected[1].identity.key);
 }
});

import {netshoesUrlColor,resolveVariantColor} from "./variantColor";
const colorTitle="Tênis Adidas Adizero Evo SL Masculino";
const colorSku="FBA-83DK-026-39";
const colorTarget="https://www.netshoes.com.br/p/tenis-adidas-adizero-evo-sl-masculino-preto%2Bbranco-FBA-83DK-026";
const trackedColor=(url:string)=>"https://click.linksynergy.com/link?id=AbCdEf12345&offerid=123.456&type=15&murl="+encodeURIComponent(url);
test("explicit color suffix belongs to the exact Netshoes SKU group, without visiting the link",()=>{
 const color=netshoesUrlColor(colorTitle,colorSku,trackedColor(colorTarget));
 assert.equal(color?.toLowerCase(),"preto + branco");
 assert.equal(netshoesUrlColor(colorTitle,colorSku,trackedColor(colorTarget+"-39")),color);
 for(const target of [
  colorTarget.replace("026","027"), colorTarget+"-40",
  colorTarget.replace("adizero-evo-sl","ultraboost"),
  colorTarget.replace("preto%2Bbranco","great-model"), colorTarget.replace("-preto%2Bbranco",""),
  colorTarget.replace("www.netshoes.com.br","www.netshoes.com.br.evil.example"),
 ])assert.equal(netshoesUrlColor(colorTitle,colorSku,trackedColor(target)),null,target);
 // A color-like word inside a model name is not a separate color suffix.
 assert.equal(netshoesUrlColor(colorTitle+" Preto Branco",colorSku,trackedColor(colorTarget)),null);
 assert.equal(netshoesUrlColor(colorTitle,colorSku,"https://evil.example/"),null);
});
test("declared variant color wins for every provider; missing evidence remains missing",()=>{
 const input={provider:"rakuten",merchantKey:"43984",merchant:"Netshoes",name:colorTitle,sku:colorSku,link:trackedColor(colorTarget),declared:null};
 const inferred=resolveVariantColor(input);
 assert.equal(inferred.origin,"NETSHOES_VARIANT_URL");
 assert.equal(inferred.color.raw?.toLowerCase(),"preto + branco");
 assert.ok(inferred.color.taxonomy.projectionEligible);
 for(const merchant of ["Netshoes","Dafiti BR","Loja futura"]){
  const v=resolveVariantColor({...input,merchant,declared:"Rosa"});
  assert.equal(v.origin,"SUPPLIER_ATTRIBUTE");assert.equal(v.color.raw,"Rosa");
 }
 assert.equal(resolveVariantColor({...input,provider:"awin",merchant:"Outra loja"}).color.raw,null);
 assert.equal(resolveVariantColor({...input,merchantKey:"99999"}).color.raw,null);
});
test("exact offer color and size use the same source row and retain their own price and link",async()=>{
 const row={provider:"rakuten",merchant_key:"43984",merchant:"Netshoes",product_id:"p",variant_key:"v",offer_key:"o",sku:colorSku,gtin:"00000000000001",
  product_name:colorTitle,brand_raw:"Adidas",audience_normalized:"MASCULINO",gender_normalized:"MASCULINO",age_group_normalized:"ADULTO",
  universe:"SNEAKER_CONFIRMED",style:"PERFORMANCE",activities:["RUNNING"],size:null,colour:null,currency:"BRL",current_price:"295.77",original_price:null,savings_percent:null,in_stock:true,is_for_sale:true,last_seen_at:new Date(prior),affiliate_url:trackedColor(colorTarget)};
 const other={...row,variant_key:"v2",offer_key:"o2",sku:"FBA-83DK-027-40",current_price:"299.99"};
 const result=await readVariantPrices({query:async()=>({rows:[row,other]})},at);
 assert.equal(result.rejected,0);
 assert.equal(result.offers[0].color?.toLowerCase(),"preto + branco");assert.equal(result.offers[0].size,39);
 assert.equal(result.offers[0].priceCents,29577);assert.equal(result.offers[0].affiliateUrl,row.affiliate_url);
 assert.equal(result.offers[0].colorOrigin,"NETSHOES_VARIANT_URL");
 assert.equal(result.observations[0].color?.toLowerCase(),"preto + branco");
 assert.equal(result.offers[1].color,null);assert.equal(result.offers[1].size,40);
 assert.equal(result.offers[1].priceCents,29999);
});
