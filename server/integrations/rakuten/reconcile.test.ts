import test from "node:test";
import assert from "node:assert/strict";
import {canonicalGtin,referenceIndex,explicitBrSize,compareVariant,reconcileStage} from "./reconcile";
import {normalizeRakuten} from "./adapter";
import {mkdtemp,writeFile,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
const reference={variantId:"v1",productId:"p1",merchantId:"m1",name:"Tênis Nike Precision 8",brand:"Nike",active:false,eligible:true,gtin:null,ean:"4006381333931",upc:null,size:"40",colour:"Preto"};
test("GTIN normalization includes EAN/UPC, inactive rows and excludes conflicting codes",()=>{
 assert.equal(canonicalGtin("4006381333931"),"04006381333931");
 assert.equal(canonicalGtin("4006381333930"),null);
 assert.equal(canonicalGtin("00000000"),null);
 const i=referenceIndex([reference,{...reference,variantId:"v2",gtin:"5901234123457"}]);
 assert.equal(i.coverage.rows,2);assert.equal(i.coverage.withValidGtin,1);assert.equal(i.coverage.activeWithValidGtin,0);assert.equal(i.coverage.eligibleWithValidGtin,1);assert.equal(i.coverage.conflictingIdentifiers,1);
});
const row=()=>{
 const f=Array<string>(38).fill("");Object.assign(f,{0:"123",1:"Tênis Nike Precision 8",2:"ABC-40",3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:"399.90",16:"Nike",22:"in-stock",23:"4006381333931",25:"BRL"});
 return {...normalizeRakuten(f,{mid:"43984",sid:"4787117",kind:"full"}),comparison:{modelCount:1},publicationAllowed:false as const};
};
test("explicit BR size is evidence only; inactive GTIN matches never allow a merge",()=>{
 assert.equal(explicitBrSize("Tênis modelo 40"),null);
 assert.equal(explicitBrSize("Tênis tamanho 40 BR"),"40");
 const result=compareVariant(row(),referenceIndex([reference]));
 assert.equal(result.referenceCount,1);assert.equal(result.activeMatchCount,0);assert.equal(result.eligibleMatchCount,1);
 assert.equal(result.sizeVerified,false);assert.equal(result.masterMergeAllowed,false);
});
test("reconciliation uses stage hash and commits only private evidence",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-reconcile-"));
 try{
  const text=JSON.stringify(row())+"\n",hash=createHash("sha256").update(text).digest("hex");
  await writeFile(join(dir,"candidates.jsonl"),text);
  await writeFile(join(dir,"manifest.json"),JSON.stringify({status:"PRIVATE_STAGE_READY",artifactHash:hash,candidates:1,publicationAllowed:false}));
  await writeFile(join(dir,"candidates.jsonl"),text+" ");
  await assert.rejects(reconcileStage(dir,hash,1,[reference]),/RAKUTEN_STAGE_ROW_INVALID/);
  assert.equal((await readdir(dir)).length,2);
  await writeFile(join(dir,"candidates.jsonl"),text);
  const result=await reconcileStage(dir,hash,1,[reference]);
  assert.equal(result.gtinOverlap,1);assert.equal(result.dbWrites,0);assert.equal(result.publicationAllowed,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test("projection brand/size evidence does not turn SKU suffix into verified size",()=>{
 const projected={...reference,registryBrand:null,projectionBrand:"Nike",projectionName:reference.name,sizeStatus:"NORMALIZED_SAFE",sizeNormalized:"40.00"};
 // PostgreSQL numeric scale may be 40.00.
 const e=compareVariant(row(),referenceIndex([projected]));
 assert.equal(e.sizeConsensusHypothesis,true);assert.equal(e.sizeVerified,false);
 const conflict=compareVariant(row(),referenceIndex([{...projected,sizeNormalized:"40",registryBrand:"Adidas"}]));
 assert.equal(conflict.sizeConsensusHypothesis,false);
 assert.equal(conflict.candidates[0].sourceBrandConflict,true);
 const inconsistent=compareVariant(row(),referenceIndex([{...projected,sizeNormalized:"40"},{...projected,variantId:"v2",sizeNormalized:"41"}]));
 assert.equal(inconsistent.sizeConsensusHypothesis,false);
});
