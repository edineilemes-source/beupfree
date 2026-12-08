import test from "node:test";
import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {feedListUrl,parseFeedList,monitorAwinFeeds} from "./feedMonitor";
const header="Advertiser ID,Advertiser Name,Primary Region,Membership Status,Datafeed Format,Feed ID,Feed Name,Language,Vertical,Last Imported,Last Checked,No of products,URL\n";
const row=(merchant="12345",feed="56789",state="active",count=1,stamp="2026-12-07 12:00:00",url="https://productdata.awin.com/datafeed/download/apikey/PRIVATE")=>[merchant,"Shop","BR",state,"Awin",feed,"Feed","Portuguese","Fashion",stamp,stamp,count,url].join(",")+"\n";
const item="merchant_id,data_feed_id,merchant_name,product_name,brand_name,product_type,aw_product_id,merchant_product_id,aw_deep_link,merchant_image_url,search_price,currency,in_stock,Fashion:size,colour\n12345,56789,Shop,Tênis Asics Corrida Masculino Preto 40,Asics,Calçados - Corrida,123,abc,https://awin.example/a,https://image.example/p,299.90,BRL,1,40,Preto\n";
test("list selects active allowlisted legacy feeds; no untrusted URL",async()=>{
 const l=await parseFeedList(Readable.from([header+row()+row("12345","56790","pending")+row("99999")]),new Set(["12345"]));
 assert.equal(l.length,1);assert.equal(l[0].feed,"56789");
 await assert.rejects(parseFeedList(Readable.from([header+row("12345","56789","active",1,undefined,"https://productdata.awin.com.evil.test/datafeed/download/apikey/a")]),new Set(["12345"])),/URL_REJECTED/);
 assert.throws(()=>feedListUrl("12345","a/b"),/CREDENTIALS_INVALID/);
});
test("download once, preserve audited snapshot on failed update, no secret in report",async()=>{
 const directory=await mkdtemp(join(tmpdir(),"awin-monitor-"));
 let stamp="2026-12-07 12:00:00",count=1,downloads=0;
 const fetcher:typeof fetch=async input=>{
  if(String(input).includes("feedList"))return new Response(header+row("12345","56789","active",count,stamp));
  downloads++;return new Response(new Uint8Array(gzipSync(item)));
 };
 const config={publisher:"12345",secret:"PRIVATE",allowed:new Set(["12345"]),directory,fetcher};
 try{
  const a=await monitorAwinFeeds(config);assert.equal(a.results[0].state,"AUDITED_PENDING_RECONCILIATION");assert.equal(a.catalogWrites,0);
  const path=join(directory,"manifest.json");const first=await readFile(path,"utf8");assert.equal(JSON.parse(first).feeds["12345-56789"].sourceNameEligible,1);
  assert.ok(!first.includes("PRIVATE"));assert.ok(!JSON.stringify(a).includes("PRIVATE"));
  const b=await monitorAwinFeeds(config);assert.equal(downloads,1);assert.match(b.results[0].state,/UNCHANGED/);
  stamp="2026-12-08 12:00:00";count=2;
  const c=await monitorAwinFeeds(config);assert.equal(c.results[0].state,"BLOCKED_DOWNLOAD_OR_AUDIT");assert.equal(c.results[0].reason,"FEED_INCOMPLETE_OR_INVALID");assert.equal(await readFile(path,"utf8"),first);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test("plain CSV can be acquired; corrupt gzip is blocked without losing prior state",async()=>{
 const directory=await mkdtemp(join(tmpdir(),"awin-monitor-"));
 let stamp="2026-12-07 12:00:00",bad=false;
 const fetcher:typeof fetch=async input=>String(input).includes("feedList")?new Response(header+row("12345","56789","active",1,stamp)):bad?new Response(new Uint8Array([31,139,1,2,3])):new Response(item);
 const config={publisher:"12345",secret:"PRIVATE",allowed:new Set(["12345"]),directory,fetcher};
 try{
  const a=await monitorAwinFeeds(config);assert.equal(a.results[0].state,"AUDITED_PENDING_RECONCILIATION");
  const before=await readFile(join(directory,"manifest.json"),"utf8");
  stamp="2026-12-08 12:00:00";bad=true;
  const b=await monitorAwinFeeds(config);assert.equal(b.results[0].state,"BLOCKED_DOWNLOAD_OR_AUDIT");assert.equal(await readFile(join(directory,"manifest.json"),"utf8"),before);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test("requests explicit full columns, gzip and comma; failure reports contain no secret",async()=>{
 const directory=await mkdtemp(join(tmpdir(),"awin-monitor-"));
 let observed=false;
 const fetcher:typeof fetch=async input=>{
  if(String(input).includes("feedList"))return new Response(header+row());
  observed=true;
  const url=new URL(String(input));
  assert.equal(url.hostname,"productdata.awin.com");
  for(const part of ["/language/pt/fid/56789/","merchant_id","data_feed_id","Fashion%3Asize","/format/csv/delimiter/%2C/compression/gzip/"])assert.ok(url.pathname.includes(part),part);
  return new Response(null,{status:403});
 };
 try{
  const result=await monitorAwinFeeds({directory,publisher:"12345",secret:"PRIVATE",allowed:new Set(["12345"]),fetcher});
  assert.equal(observed,true);assert.equal(result.results[0].reason,"AWIN_HTTP_403");
  assert.ok(!JSON.stringify(result).includes("PRIVATE"));
 }finally{await rm(directory,{recursive:true,force:true});}
});
