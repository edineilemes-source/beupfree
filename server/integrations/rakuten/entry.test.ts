import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRakuten} from "./adapter";
import {planOffer,prepareEntry} from "./entry";
import {validatePreproductionUrl} from "./entryDb";
import {mkdtemp,writeFile,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
function fixture(){
 const f=Array<string>(38).fill("");Object.assign(f,{0:"123",1:"Tênis Nike Precision 8 Basquete",2:"ABC-40",3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:"399.90",16:"Nike",22:"in-stock",23:"4006381333931",25:"BRL"});
 const r={...normalizeRakuten(f,{mid:"43984",sid:"4787117",kind:"full"}),publicationAllowed:false as const};
 const e={identityKey:r.identityKey,canonicalBrand:"Nike",gtin:"04006381333931",skuSuffixHypothesis:"40",sizeConsensusHypothesis:true,sizeVerified:false as const,titleColorEvidence:[],sourceTitleKey:"fixture",modelSignature:"model",status:"NO_GTIN_OVERLAP",publicationAllowed:false as const,masterMergeAllowed:false as const,candidates:[]};
 return {r,e};
}
test("unmatched sports offer is staged without invented size, master or discount",()=>{
 const {r,e}=fixture(),p=planOffer(r,e);
 assert.equal(p.status,"STAGED_REVIEW");assert.equal(p.size,null);assert.equal(p.productMasterId,null);assert.equal(p.discountPercent,0);assert.equal(p.currentPrice,399.9);assert.equal(p.publicationAllowed,false);
 assert.throws(()=>planOffer(r,{...e,identityKey:"bad"}),/ENTRY_IDENTITY_MISMATCH/);
});
test("preproduction URL rejects clone and privileged role",()=>{
 assert.throws(()=>validatePreproductionUrl("postgresql://postgres:secret@127.0.0.1:5436/uppulse_catalog"));
 assert.throws(()=>validatePreproductionUrl("postgresql://uppulse_stage_writer:secret@127.0.0.1:5436/uppulse_preproduction"));
 assert.throws(()=>validatePreproductionUrl("postgresql://uppulse_stage_writer:secret@127.0.0.1:5437/uppulse_preproduction?host=other"));
 assert.equal(validatePreproductionUrl("postgresql://uppulse_stage_writer:secret@127.0.0.1:5437/uppulse_preproduction").port,"5437");
});
test("atomic entry plan verifies both inputs and leaves no partial plan",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-entry-"));
 try{
  const {r,e}=fixture(),a=JSON.stringify(r)+"\n",b=JSON.stringify(e)+"\n";
  await writeFile(join(dir,"candidates.jsonl"),a);await writeFile(join(dir,"evidence.jsonl"),b);
  // The two directories are normally distinct; use a nested evidence directory.
  const ev=await mkdtemp(join(dir,"evidence-"));
  await writeFile(join(ev,"evidence.jsonl"),b);
  await writeFile(join(dir,"manifest.json"),JSON.stringify({status:"PRIVATE_STAGE_READY",artifactHash:sha(a),candidates:1,publicationAllowed:false}));
  await writeFile(join(ev,"manifest.json"),JSON.stringify({status:"VARIANT_EVIDENCE_READY",inputHash:sha(a),evidenceHash:sha(b),candidates:1,publicationAllowed:false}));
  await writeFile(join(ev,"evidence.jsonl"),b+" ");
  await assert.rejects(prepareEntry(dir,ev,sha(a),sha(b),1),/ENTRY_ROW_COUNT_MISMATCH/);
  assert.equal((await readdir(dir)).filter(x=>x.startsWith(".entry-plan-")).length,0);
  await writeFile(join(ev,"evidence.jsonl"),b);
  const report=await prepareEntry(dir,ev,sha(a),sha(b),1);
  assert.equal(report.rows,1);assert.equal(report.regular,1);assert.equal(report.published,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});
