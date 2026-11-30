import assert from "node:assert/strict";
import test from "node:test";
import {compileProductName,interpretProductSearch} from "./compiler";
import {PRODUCT_KNOWLEDGE_VERSION} from "./vocabulary";

test("same product name in different merchant orders becomes one canonical name, not a merged SKU",()=>{
 const titles=[
  "Tênis Nike Precision 8 Low Masculino Preto Tam 40",
  "Precision 8 Low Black - Nike Tamanho 40",
  "Nike Precision 8 Low Preto 40 BR",
  "Tênis Basketball Nike Precision 8 Low Preto Nº 40"
 ];
 const results=titles.map(name=>compileProductName(name));
 for(const r of results){
  assert.equal(r.canonicalName,"Nike Precision 8 Low");
  assert.equal(r.brand,"Nike");assert.equal(r.family,"Precision");
  assert.equal(r.generation,"8");assert.equal(r.modelVersion,"Low");
  assert.equal(r.color,"preto");assert.equal(r.size,"40");
  assert.equal(r.vocabularyVersion,PRODUCT_KNOWLEDGE_VERSION);
  assert.equal(r.status,"CANDIDATE");
 }
 assert.equal(new Set(results.map(r=>r.candidateSignature)).size,1);
 assert.equal(results[0].originalName,titles[0]);
});

test("Low and Mid must stay different models even when other tokens match",()=>{
 const low=compileProductName("Tênis Nike Precision 8 Low");
 const mid=compileProductName("Tênis Nike Precision 8 Mid");
 const family=compileProductName("Tênis Nike Precision 8");
 assert.notEqual(low.candidateSignature,mid.candidateSignature);
 assert.notEqual(family.candidateSignature,low.candidateSignature);
 assert.equal(family.modelVersion,null);
 assert.equal(family.canonicalName,"Nike Precision 8");
});

test("8 is generation, not size; vague numbers are not silently consumed",()=>{
 const p=compileProductName("Nike Precision 8");
 assert.equal(p.generation,"8");assert.equal(p.size,null);
 const a=interpretProductSearch("Nike Precision 8 40");
 assert.equal(a.compiled.generation,"8");
 assert.equal(a.filters.tamanho,"40");
 const b=interpretProductSearch("Nike 40");
 assert.equal(b.filters.tamanho,undefined);
 assert.equal(b.queryText,"40");
});

test("different or unknown merchant family remains unconfirmed",()=>{
 const unknown=compileProductName("Adidas Precision 8 Low");
 assert.equal(unknown.canonicalName,null);
 assert.equal(unknown.status,"UNRECOGNIZED");
 const conflict=compileProductName("Nike Adidas Precision 8 Low");
 assert.equal(conflict.status,"REVIEW");
 assert.ok(conflict.warnings.includes("BRAND_CONFLICT_IN_TITLE"));
 const sourced=compileProductName("Nike Precision 8 Low","Adidas");
 assert.equal(sourced.status,"REVIEW");
 assert.equal(sourced.canonicalName,null);
});

test("Nike Precision 8 is recognized as the same reviewed family regardless of source brand spelling",()=>{
 const p=compileProductName("CORRE 4 Masculino Preto Tamanho 40","Olimpikus");
 assert.equal(p.canonicalName,"Olympikus Corre 4");
 assert.equal(p.brand,"Olympikus");
 assert.equal(p.modelVersion,null);
 assert.equal(p.size,"40");
});

test("consumer text creates model search and selected attributes but does not invent a store",()=>{
 const r=interpretProductSearch("Tênis Nike Precision 8 Low preto tamanho 40 até R$ 350");
 assert.equal(r.queryText,"Precision 8 Low");
 assert.deepEqual(r.filters,{marca:"Nike",cor:"preto",tamanho:"40",priceMax:350});
 assert.equal(r.compiled.canonicalName,"Nike Precision 8 Low");
 assert.equal(r.compiled.candidateSignature,"nike precision 8 low");
 assert.equal((r.filters as any).merchant,undefined);
});
test("unknown words remain searchable; searches do not forcibly auto-match an unreviewed family",()=>{
 const plain=interpretProductSearch("tenis para basquete");
 assert.equal(plain.queryText,"tenis para basquete");
 assert.equal(plain.compiled.canonicalName,null);
 const brandOnly=interpretProductSearch("Nike");
 assert.equal(brandOnly.queryText,"");
 assert.equal(brandOnly.filters.marca,"Nike");
 const known=interpretProductSearch("Nike Precision");
 assert.equal(known.queryText,"Precision");
 assert.equal(known.compiled.status,"PARTIAL");
});

test("two regular prices never become a documented identity based on a string signature",()=>{
 const a=compileProductName("Nike Precision 8 Low");
 const b=compileProductName("Precision 8 Low Nike");
 assert.equal(a.candidateSignature,b.candidateSignature);
 assert.equal(a.status,"CANDIDATE");
 assert.equal(b.status,"CANDIDATE");
 assert.equal("masterId" in a,false);
 assert.equal("merchantId" in b,false);
});
