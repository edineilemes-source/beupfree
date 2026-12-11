import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {gzipSync} from "node:zlib";
import {parsePipe,sourceFromFilename,normalizeRakuten,assessRakuten,auditRakutenFile,inspectTracking} from "./adapter";
const source={mid:"43984",sid:"1234",kind:"full" as const};
const row=(over:Record<number,string>={})=>{
 const fields=Array<string>(38).fill("");
 Object.assign(fields,{0:"123",1:"Tênis Nike Precision 8 Basquete",2:"A-40",3:"Basquete",5:"https://click.linksynergy.com/link?id=fixture1234&offerid=98765.123&type=15&murl=https%3A%2F%2Fwww.netshoes.com.br%2Fproduto%2Ffixture",6:"https://example.invalid/a.jpg",13:"399.90",16:"Nike",22:"in-stock",25:"BRL"},over);
 return fields;
};
test("physical row parser handles pipe and quotes without consuming another row",()=>{
 assert.deepEqual(parsePipe('a|"b|c"|"x""y"|d"e|'),["a","b|c",'x"y','d"e',""]);
 assert.throws(()=>parsePipe('a|"b|c'),/QUOTE_UNCLOSED/);
 assert.throws(()=>parsePipe('a|"b"x|c'),/QUOTE_TRAILING_DATA/);
});
test("source, price, stock and identities stay independent of AWIN",()=>{
 const r=normalizeRakuten(row(),source);
 assert.equal(r.provider,"rakuten");assert.equal(r.price.status,"REGULAR_PRICE");assert.equal(r.price.currentPrice,399.9);assert.equal(r.price.discountPercent,0);
 assert.equal(r.affiliateVerified,false);assert.equal(r.affiliateStructure.structureValid,true);assert.equal(r.attributes.sizeRaw,null);
 assert.notEqual(r.identityKey,normalizeRakuten(row(),{...source,sid:"5678"}).identityKey);
 assert.equal(normalizeRakuten(row({12:"299.90"}),source).price.status,"PROMOTION_CONFIRMED");
 assert.equal(normalizeRakuten(row({12:"invalid"}),source).price.status,"REVIEW_REQUIRED");
 assert.ok(normalizeRakuten(row({10:"20",11:"amount"}),source).priceIssues.includes("DISCOUNT_UNPROVEN"));
 assert.equal(normalizeRakuten(row({5:"https://example.invalid/shop"}),source).affiliateStructure.structureValid,false);
 assert.equal(assessRakuten(normalizeRakuten(row({16:"SNIKGREEN"}),source)).decision,"EXCLUDED");
 assert.notEqual(assessRakuten(normalizeRakuten(row({1:"Bola de tênis de mesa Nike",3:"Jogos"}),source)).decision,"CANDIDATE");
 assert.notEqual(assessRakuten(normalizeRakuten(row({1:"Tênis Nike Air Force 1 Casual",3:"Casual"}),source)).decision,"CANDIDATE");
 assert.notEqual(assessRakuten(normalizeRakuten(row({22:"out-of-stock"}),source)).decision,"CANDIDATE");
});
test("38 fields, 39 delta fields and no application permission",()=>{
 assert.deepEqual(sourceFromFilename("43984_1234_mp_delta.txt.gz"),{...source,kind:"delta"});
 assert.throws(()=>sourceFromFilename("43984_1234_mp_template.txt.gz"));
 assert.equal(normalizeRakuten([...row(),"D"],{...source,kind:"delta"}).operation,"D");
 assert.throws(()=>normalizeRakuten([...row(),"X"],{...source,kind:"delta"}));
});
test("gzip audit reconciles all lines, quarantines quote errors and rejects broken framing",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-audit-"));const path=join(dir,"43984_1234_mp.txt.gz");
 try{
  const content="HDR|43984|Fixture|10/12/2026 15:09:14\n"+row().join("|")+"\n"+row({16:"Unlisted"}).join("|")+'\n"bad|line\nTRL|3\n';
  await writeFile(path,gzipSync(content));
  const report=await auditRakutenFile(path,"43984","1234");
  assert.equal(report.total,3);assert.equal(report.parsed,2);assert.equal(report.invalid,1);
  assert.equal(report.catalogWrites,0);assert.equal(report.publicationAllowed,false);assert.equal(report.deltaApplyAllowed,false);
  await assert.rejects(auditRakutenFile(path,"99999","1234"),/RAKUTEN_SOURCE_MISMATCH/);
  await writeFile(path,gzipSync(content.replace("TRL|3","TRL|4")));
  await assert.rejects(auditRakutenFile(path,"43984","1234"),/RAKUTEN_COUNT_MISMATCH/);
  await writeFile(path,gzipSync(content+"extra\n"));
  await assert.rejects(auditRakutenFile(path,"43984","1234"),/RAKUTEN_DATA_AFTER_TRAILER/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test("offer ID is not MID, target is constrained and account verification never implied",()=>{
 const url=row()[5];
 assert.equal(inspectTracking(url,"43984").structureValid,true);
 assert.equal(inspectTracking(url,"43984").offerPrefix,"98765");
 assert.equal(inspectTracking(url.replace("type=15","type=10"),"43984").structureValid,false);
 assert.equal(inspectTracking(url.replace("www.netshoes.com.br","www.netshoes.com.br.example.invalid"),"43984").structureValid,false);
 assert.equal(inspectTracking(url+"&id=duplicate","43984").structureValid,false);
 assert.equal(inspectTracking(url,"12345").structureValid,false);
 assert.equal(inspectTracking(url.replace("https%3A","http%3A"),"43984").structureValid,false);
});

test("stream cleanup never replaces structural errors with AbortError",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"rakuten-stream-"));const path=join(dir,"43984_1234_mp.txt.gz");
 try{
  const line=row().join("|")+"\n";
  const fixtures:[string,RegExp][]=[
   ["HDR|99999|Fixture|2026-12-10\n"+line+"TRL|1\n",/RAKUTEN_HEADER_INVALID/],
   ["HDR|43984|Fixture|2026-12-10\n"+line+"TRL|x\n",/RAKUTEN_TRAILER_INVALID/],
   ["HDR|43984|Fixture|2026-12-10\n"+line+"TRL|1\nextra\n"+line.repeat(1000),/RAKUTEN_DATA_AFTER_TRAILER/]
  ];
  for(const [content,expected] of fixtures){
   await writeFile(path,gzipSync(content));
   for(let i=0;i<5;i++)await assert.rejects(auditRakutenFile(path,"43984","1234"),expected);
  }
  const compressed=gzipSync("HDR|43984|Fixture|2026-12-10\n"+line+"TRL|1\n");
  compressed[compressed.length-8]^=1;
  await writeFile(path,compressed);
  await assert.rejects(auditRakutenFile(path,"43984","1234"));
 }finally{await rm(dir,{recursive:true,force:true});}
});
