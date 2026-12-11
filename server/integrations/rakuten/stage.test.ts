import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRakuten} from "./adapter";
import {candidateIdentity,makeReferenceIndex,compareCandidate,prepareRakuten} from "./stage";
import {mkdtemp,writeFile,readFile,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
const row=()=>{
 const r=Array<string>(38).fill("");
 Object.assign(r,{0:"123",1:"Tênis Nike Precision 8 Basquete",2:"ABC-40",3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:"399.90",16:"Nike",22:"in-stock",23:"4006381333931",25:"BRL"});
 return r;
};
test("SKU suffix is unverified and reference overlap is review only",()=>{
 const r=normalizeRakuten(row(),{mid:"43984",sid:"4787117",kind:"full"});
 const id=candidateIdentity(r);
 assert.equal(id.skuSizeHypothesis?.suffix,"40");assert.equal(id.skuSizeHypothesis?.verified,false);assert.equal(id.skuSizeHypothesis?.system,null);
 const idx=makeReferenceIndex([{productId:"p",merchantId:"a",name:r.name,brand:"Nike",variantId:"v",gtin:"4006381333931"}]);
 const result=compareCandidate(id,idx);assert.equal(result.gtinCount,1);assert.equal(result.reviewOnly,true);assert.equal(result.masterMergeAllowed,false);
 assert.equal(compareCandidate(id,makeReferenceIndex([])).gtinCount,0);
});
test("private stage is atomic, bound to baseline and never writes a database",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-stage-fixture-"));const path=join(dir,"43984_4787117_mp.txt.gz");
 try{
  const data=gzipSync("HDR|43984|Fixture|10/12/2026 15:09:14\n"+row().join("|")+"\nTRL|1\n");
  await writeFile(path,data);const hash=createHash("sha256").update(data).digest("hex");
  const ref={status:"FIXTURE",rows:[]};
  await assert.rejects(prepareRakuten(path,"0".repeat(64),1,undefined,ref),/RAKUTEN_BASELINE_CHANGED/);
  assert.deepEqual(await readdir(dir),["43984_4787117_mp.txt.gz"]);
  const result=await prepareRakuten(path,hash,1,undefined,ref);
  assert.equal(result.candidates,1);assert.equal(result.dbWrites,0);assert.equal(result.verifiedSizes,0);
  const dataOut=await readFile(join(result.localStage,"candidates.jsonl"),"utf8");
  assert.equal(createHash("sha256").update(dataOut).digest("hex"),result.artifactHash);
  assert.equal(JSON.parse(dataOut).publicationAllowed,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});
