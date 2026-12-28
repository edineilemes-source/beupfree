import assert from 'node:assert/strict';
import test from 'node:test';
import {catalogRequestParams,filtersFromSearch} from '../lib/catalogState';
import {demoCatalogResponse} from '../lib/organizerPreview';

test('catálogo operacional pagina e filtra sem baixar lote global',()=>{
 const filters=filtersFromSearch('marca=Nike&priceMin=200');
 const first=catalogRequestParams(filters,'tenis','menor-preco',1,21);
 const third=catalogRequestParams(filters,'tenis','menor-preco',3,21);
 assert.equal(first.get('offset'),'0');assert.equal(third.get('offset'),'42');
 for(const params of [first,third]){
  assert.equal(params.get('limit'),'21');assert.equal(params.get('priceMin'),'200');
  assert.equal(params.get('marca'),'Nike');assert.equal(params.get('sort'),'price-asc');assert.equal(params.get('q'),'tenis');
 }
 assert.equal(third.get('priceMax'),null);
});
test('fallback demo preserva snapshot local, total próprio e isolamento de ofertas comerciais',()=>{
 const first=demoCatalogResponse(),again=demoCatalogResponse();
 assert.equal(first.serverDriven,false);assert.equal(first.catalogSource,'demo');assert.equal(first.demonstrative,true);
 assert.equal(first.total,first.products.length);assert.ok(first.total>21);
 assert.equal(new Set(first.products.map(p=>p.id)).size,first.total);
 assert.deepEqual(again,first);
 for(const product of first.products){assert.equal(product.demonstrative,true);assert.equal(product.bestOffer?.affiliateUrl,'');}
});

import {commercialOfferLink} from "../lib/commercialOfferLink";
test("commercial CTA only accepts valid absolute HTTP(S) merchant URLs",()=>{
 for(const url of [undefined,null,"","#","/catalogo","javascript:alert(1)","data:text/html,abc","https://user:pass@example.com"])assert.equal(commercialOfferLink(url),null);
 assert.equal(commercialOfferLink("https://www.awin1.com/cread.php?awinmid=123&awinaffid=456"),"https://www.awin1.com/cread.php?awinmid=123&awinaffid=456");
});


import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync} from "node:fs";
import {StorePrice} from "../components/ModelComparison";
import type {CatalogModelOption} from "../lib/catalogFilters";

const sampleStore:CatalogModelOption={
 sourceProductId:"fixture",merchant:"Netshoes",size:34,color:null,priceGroupCount:4,
 offer:{id:"fixture-offer",currentPrice:"295.77",originalPrice:null,discountPercent:null,affiliateUrl:"https://example.com/size34",freeShipping:false},
 history:{windowDays:30,points:2,previousCents:30000,previousAt:"2026-12-20T12:00:00Z",minimumCents:29577,dropPercent:null},
 priceGroupVariants:[{color:null,sizes:[34],unknownSize:true,offers:2}]
};
const renderStore=(option:CatalogModelOption)=>renderToStaticMarkup(createElement(StorePrice,{option,onOpenDetails(){}}));
test("store details are below the price and the exact variant CTA, never a lateral column",()=>{
 const html=renderStore(sampleStore);
 const indices=["model-store-name","model-store-price","Mín. observado em 30 dias","model-store-variants","Oferta do botão:","Abrir oferta de Netshoes"].map(s=>html.indexOf(s));
 assert.ok(indices.every(i=>i>=0));
 assert.deepEqual(indices,[...indices].sort((a,b)=>a-b));
 assert.match(html,/295,77/);
 assert.match(html,/Cor não informada/);
 assert.match(html,/Tamanho não informado/);
 assert.match(html,/3 outros preços nesta loja/);
 assert.match(html,/Ir para Netshoes/);
 assert.match(html,/min-h-11 w-full/);
 assert.doesNotMatch(html,/<s>/);
});
test("same-price colors remain tied to their own sizes; exact link absence stays disabled",()=>{
 const html=renderStore({...sampleStore,merchant:"Dafiti BR",size:39,color:"Rosa",
  offer:{...sampleStore.offer,currentPrice:"299.99",originalPrice:"399.99",discountPercent:25,affiliateUrl:""},
  history:null,priceGroupCount:1,priceGroupVariants:[{color:"Rosa",sizes:[39],unknownSize:false,offers:1},{color:"Azul",sizes:[34,35,36],unknownSize:false,offers:3}]});
 assert.match(html,/299,99/);assert.match(html,/399,99/);assert.match(html,/-25%/);
 assert.match(html,/Rosa<\/span>[^<]*Nº 39/);assert.match(html,/Azul<\/span>[^<]*Nº 34, 35, 36/);
 assert.match(html,/disabled=""/);assert.match(html,/Link indisponível/);
 assert.doesNotMatch(html,/Mín. observado|outros preços/);
});
test("storefront removes promo hero and preserves the original logo asset and navigation",()=>{
 const page=readFileSync("client/src/pages/CatalogV2.tsx","utf8");
 const header=readFileSync("client/src/components/Header.tsx","utf8");
 assert.doesNotMatch(page,/<Hero\b|hero-promo-|text-hero-title/);
 assert.match(header,/logo_uppulse_hd_transparent\.png/);
 assert.match(header,/clipPath:/);
 assert.match(header,/md:h-28/);
 for(const label of ["Consultor IA","input-search","item-favoritos","link-ofertas"])assert.ok(header.includes(label),label);
});
