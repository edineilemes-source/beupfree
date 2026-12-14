import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRakuten,assessRakuten} from "./adapter";
import {disposition,planRefresh} from "./refresh";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
const source={mid:"43984",sid:"4787117",kind:"full" as const};
function row(sku:string,price="399.90",brand="Nike"){
 const f=Array<string>(38).fill("");Object.assign(f,{0:"123",1:"Tênis Nike Precision 8 Basquete",2:sku,3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:price,16:brand,22:"in-stock",25:"BRL"});
 return f;
}
function base(f:string[]){
 const r=normalizeRakuten(f,source);
 return {identityKey:r.identityKey,contentHash:r.contentHash,provider:"rakuten",mid:source.mid,sid:source.sid,status:"STAGED_REVIEW",publicationAllowed:false as const,currentPrice:r.price.currentPrice!,previousPrice:r.price.previousPrice,discountPercent:r.price.discountPercent,priceStatus:r.price.status,currency:"BRL",availability:"in-stock"};
}
test("incremental disposition distinguishes price change and admission review",()=>{
 const old=base(row("ABC-40")),same=normalizeRakuten(row("ABC-40"),source),changed=normalizeRakuten(row("ABC-40","299.90"),source),excluded=normalizeRakuten(row("ABC-40","399.90","Unknown"),source);
 assert.equal(disposition(old,same,assessRakuten(same)),"NO_CHANGE");
 assert.equal(disposition(old,changed,assessRakuten(changed)),"COMMERCIAL_CHANGE_CANDIDATE");
 assert.equal(disposition(old,excluded,assessRakuten(excluded)),"REVIEW_NO_LONGER_ADMITTED");
});
test("full refresh reconciles exact baseline and never deactivates absences",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-refresh-"));
 try{
  const old=[base(row("ABC-40")),base(row("ABC-41")),base(row("ABC-42"))].map(x=>JSON.stringify(x)).join("\n")+"\n";
  const hash=createHash("sha256").update(old).digest("hex");
  await writeFile(join(dir,"offers.jsonl"),old);
  await writeFile(join(dir,"manifest.json"),JSON.stringify({status:"ENTRY_PLAN_READY",batchId:"a".repeat(64),offersHash:hash,rows:3,publicationAllowed:false}));
  const f=join(dir,"43984_4787117_mp.txt.gz");
  await writeFile(f,gzipSync("HDR|43984|Fixture|14/12/2026 10:00:00\n"+[row("ABC-40"),row("ABC-41","299.90"),row("ABC-43")].map(x=>x.join("|")).join("\n")+"\nTRL|3\n"));
  const result=await planRefresh(dir,hash,3,f);
  assert.equal(result.counts.NO_CHANGE,1);assert.equal(result.counts.COMMERCIAL_CHANGE_CANDIDATE,1);assert.equal(result.counts.INSERT_CANDIDATE,1);assert.equal(result.counts.REVIEW_NOT_SEEN,1);
  assert.equal(result.absenceInactivationAllowed,false);assert.equal(result.published,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});
