import test from "node:test";
import assert from "node:assert/strict";
import {validateChange} from "./rehearse";
import {normalizeRakuten} from "./adapter";
test("review absences are preserved and cannot carry a candidate",()=>{
 const r={identityKey:"a".repeat(64),kind:"REVIEW_NOT_SEEN" as const,priorContentHash:"b".repeat(64),publicationAllowed:false as const};
 const out=validateChange(r);
 assert.equal(out.next_hash,null);
 assert.throws(()=>validateChange({...r,priorContentHash:null}),/REHEARSAL_PRIOR_INVALID/);
});
test("new candidate is revalidated, and update cannot reuse previous content hash",()=>{
 const f=Array<string>(38).fill("");Object.assign(f,{0:"123",1:"Tênis Nike Precision 8 Basquete",2:"ABC-40",3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:"399.90",16:"Nike",22:"in-stock",25:"BRL"});
 const c=normalizeRakuten(f,{mid:"43984",sid:"4787117",kind:"full"});
 const r={identityKey:c.identityKey,kind:"INSERT_CANDIDATE" as const,priorContentHash:null,currentContentHash:c.contentHash,candidate:c,publicationAllowed:false as const};
 assert.equal(validateChange(r).next_hash,c.contentHash);
 assert.throws(()=>validateChange({...r,kind:"METADATA_CHANGE_CANDIDATE",priorContentHash:c.contentHash}),/REHEARSAL_CANDIDATE_INVALID/);
});
