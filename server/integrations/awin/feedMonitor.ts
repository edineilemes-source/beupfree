import {Readable,Transform,PassThrough} from "node:stream";
import {pipeline} from "node:stream/promises";
import {createReadStream,createWriteStream} from "node:fs";
import {mkdir,open,readFile,rename,rm,stat,writeFile} from "node:fs/promises";
import {createHash,randomUUID} from "node:crypto";
import {join} from "node:path";
import {createGunzip,createGzip} from "node:zlib";
import {parseCsvRows,parseAwinCsv} from "./csv";
import {normalizeAwinItem,isInvalidAwinItem} from "./normalize";
import {assessAwinCompilerV3,V3_ADMISSION_VERSION} from "./compilerV3Admission";
import {COMPILER_V3_VERSION} from "../../../shared/product-knowledge/compilerV3";

const ids=/^\d{2,12}$/;
const stamps=/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;
const positive=(x:string)=>/^\d+$/.test(x)&&Number.isSafeInteger(Number(x))&&Number(x)>0;
const headers=["Advertiser ID","Advertiser Name","Primary Region","Membership Status","Datafeed Format","Feed ID","Feed Name","Language","Vertical","Last Imported","Last Checked","No of products","URL"];
export type FeedDescriptor={merchant:string;feed:string;name:string;stamp:string;count:number;url:string};
type Snapshot={merchant:string;feed:string;stamp:string;count:number;sha256:string;filename:string;eligible:number;review:number;excluded:number;invalid:number;sourceNameEligible:number;compiler:string;admission:string;status:"AUDITED_PENDING_RECONCILIATION"};
type Manifest={version:1;feeds:Record<string,Snapshot>};
type Fetcher=typeof fetch;
const key=(d:Pick<FeedDescriptor,"merchant"|"feed">)=>d.merchant+"-"+d.feed;
function limiter(max:number){let n=0;return new Transform({transform(chunk,_e,cb){n+=chunk.length;cb(n>max?Error("BYTE_LIMIT_EXCEEDED"):null,chunk)}});}
function safeLink(value:string){
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="productdata.awin.com"&&!u.port&&!u.username&&!u.password&&u.pathname.startsWith("/datafeed/download/")?u:null;}catch{return null;}
}
export async function parseFeedList(input:Readable,allowed:ReadonlySet<string>){
 let index:Record<string,number>|null=null;
 const result:FeedDescriptor[]=[];const seen=new Set<string>();
 for await(const row of parseCsvRows(input)){
  if(!index){index=Object.fromEntries(row.map((h,i)=>[h.trim(),i]));if(headers.some(h=>!Object.hasOwn(index!,h)))throw Error("FEED_LIST_HEADER_INVALID");continue;}
  if(row.length===1&&!row[0])continue;
  const val=(h:string)=>row[index![h]]?.trim()??"";
  const merchant=val("Advertiser ID"),feed=val("Feed ID");
  if(!allowed.has(merchant)||val("Membership Status").toLowerCase()!=="active"||val("Primary Region")!=="BR"||val("Datafeed Format").toLowerCase()!=="awin")continue;
  if(!ids.test(merchant)||!ids.test(feed)||!stamps.test(val("Last Imported"))||!positive(val("No of products")))throw Error("FEED_LIST_ROW_INVALID");
  const url=safeLink(val("URL"));if(!url)throw Error("FEED_LIST_URL_REJECTED");
  const d={merchant,feed,name:val("Feed Name"),stamp:val("Last Imported"),count:Number(val("No of products")),url:url.href};
  if(seen.has(key(d)))throw Error("FEED_LIST_DUPLICATE");seen.add(key(d));result.push(d);
  if(result.length>1000)throw Error("FEED_LIST_LIMIT");
 }
 if(!index)throw Error("FEED_LIST_EMPTY");
 return result.sort((a,b)=>key(a).localeCompare(key(b)));
}
export function feedListUrl(publisher:string,secret:string){
 if(!ids.test(publisher)||!secret||secret.length>512||! /^[A-Za-z0-9_-]+$/.test(secret))throw Error("AWIN_FEED_CREDENTIALS_INVALID");
 return "https://ui.awin.com/productdata-darwin-download/publisher/"+publisher+"/"+encodeURIComponent(secret)+"/1/feedList";
}
export function needsDownload(d:FeedDescriptor,old?:Snapshot){
 return !old||old.stamp!==d.stamp||old.count!==d.count||old.compiler!==COMPILER_V3_VERSION||old.admission!==V3_ADMISSION_VERSION;
}
async function getStream(fetcher:Fetcher,url:string,timeout:number){
 try{
  const r=await fetcher(url,{redirect:"error",signal:AbortSignal.timeout(timeout)});
  if(!r.ok||!r.body)throw Error("HTTP_"+r.status);
  return Readable.fromWeb(r.body as never);
 }catch{throw Error("AWIN_DOWNLOAD_FAILED");}
}
async function atomicJson(path:string,value:unknown){
 const tmp=path+"."+randomUUID()+".tmp";
 try{await writeFile(tmp,JSON.stringify(value,null,2),{mode:0o600,flag:"wx"});await rename(tmp,path);}finally{await rm(tmp,{force:true});await rm(packed,{force:true});}
}
async function loadManifest(path:string):Promise<Manifest>{
 try{const m=JSON.parse(await readFile(path,"utf8"));if(m.version!==1||!m.feeds||typeof m.feeds!=="object"||Array.isArray(m.feeds))throw Error("MANIFEST_INVALID");return m;}
 catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return {version:1,feeds:{}};throw Error("MANIFEST_INVALID");}
}
async function consumeBounded<T>(source:Readable,transforms:Transform[],consume:(input:Readable)=>Promise<T>){
 const output=new PassThrough();
 const done=pipeline([source,...transforms,output]);void done.catch(()=>{});
 try{const value=await consume(output);await done;return value;}
 finally{if(!output.readableEnded)output.destroy();await done.catch(()=>{});}
}
async function auditSnapshot(path:string,d:FeedDescriptor){
 return consumeBounded(createReadStream(path),[createGunzip(),limiter(4*1024**3)],async input=>{
 let seen=0;
 const counts={eligible:0,review:0,excluded:0,invalid:0,sourceNameEligible:0};
 for await(const row of parseAwinCsv(input)){
  if(++seen>d.count||seen>2_000_000)throw Error("FEED_COUNT_MISMATCH");
  if(row.raw.merchant_id?.trim()!==d.merchant||row.raw.data_feed_id?.trim()!==d.feed)throw Error("FEED_SOURCE_MISMATCH");
  const n=normalizeAwinItem(row,{feedId:d.feed});
  if(isInvalidAwinItem(n)){counts.invalid++;continue;}
  const a=assessAwinCompilerV3(n);
  if(a.eligibility.status==="IN_SCOPE_CONFIRMED"){counts.eligible++;if(a.identityResolution==="SOURCE_NAME_ONLY")counts.sourceNameEligible++;}
  else if(a.eligibility.status==="OUT_OF_SCOPE_CONFIRMED")counts.excluded++;
  else counts.review++;
 }
 if(seen!==d.count||seen!==counts.eligible+counts.excluded+counts.review+counts.invalid||counts.invalid>0)throw Error("FEED_INCOMPLETE_OR_INVALID");
 return counts;
 });
}
/** One pass; private files only. No database, publishing or deactivation.
 * Exclusive directory lock; operator must check stale lock after abrupt termination.
 * Refuse redirects, mismatched source, partial count or invalid rows.
 */
export async function monitorAwinFeeds(config:{publisher:string;secret:string;allowed:ReadonlySet<string>;directory:string;fetcher?:Fetcher;maxFeeds?:number}){
 const {directory,allowed}=config;const fetcher=config.fetcher??fetch;
 if(!allowed.size||[...allowed].some(x=>!ids.test(x)))throw Error("AWIN_EXPLICIT_MERCHANT_ALLOWLIST_REQUIRED");
 const max=config.maxFeeds??3;if(!Number.isInteger(max)||max<1||max>20)throw Error("AWIN_FEED_BATCH_LIMIT");
 await mkdir(directory,{mode:0o700,recursive:true});
 if((await stat(directory)).mode&0o077)throw Error("AWIN_PRIVATE_DIRECTORY_REQUIRED");
 const lock=join(directory,".monitor-lock");try{await mkdir(lock,{mode:0o700});}catch{throw Error("AWIN_MONITOR_LOCKED");}
 const manifestPath=join(directory,"manifest.json");
 try{
  const manifest=await loadManifest(manifestPath);
  const list=await consumeBounded(await getStream(fetcher,feedListUrl(config.publisher,config.secret),60_000),[limiter(16*1024**2)],input=>parseFeedList(input,allowed));
  const results:{merchant:string;feed:string;state:string;records:number}[]=[];
  let downloaded=0;
  for(const d of list){
   const id=key(d);const old=manifest.feeds[id];
   if(!needsDownload(d,old)){
    // Do not skip if the private snapshot disappeared.
    const exists=old&&/^\d{2,12}-\d{2,12}-[a-f0-9]{64}\.csv\.gz$/.test(old.filename)&&await stat(join(directory,old.filename)).then(s=>s.isFile(),()=>false);
    if(exists){results.push({merchant:d.merchant,feed:d.feed,state:"UNCHANGED_PENDING_RECONCILIATION",records:d.count});continue;}
   }
   if(downloaded>=max){results.push({merchant:d.merchant,feed:d.feed,state:"DEFERRED_BATCH_LIMIT",records:d.count});continue;}
   downloaded++;
   const tmp=join(directory,"."+randomUUID()+".part");
   const packed=tmp+".gz";
   try{
    await pipeline(await getStream(fetcher,d.url,15*60_000),limiter(1024**3),createWriteStream(tmp,{mode:0o600,flags:"wx"}));
    // The list endpoint promises CSV, not necessarily gzip. Accept either;
    // gzip locally when the HTTP payload is plain CSV. Reject ZIP/HTML via
    // strict identity, row count and schema checks during audit.
    const handle=await open(tmp,"r");let magic:Buffer;
    try{magic=Buffer.alloc(2);await handle.read(magic,0,2,0);}finally{await handle.close();}
    if(magic[0]===0x1f&&magic[1]===0x8b)await rename(tmp,packed);
    else await pipeline(createReadStream(tmp),createGzip(),limiter(1024**3),createWriteStream(packed,{mode:0o600,flags:"wx"}));
    const hash=createHash("sha256");for await(const chunk of createReadStream(packed))hash.update(chunk);
    const sha256=hash.digest("hex");const counts=await auditSnapshot(packed,d);
    const filename=id+"-"+sha256+".csv.gz";
    await rename(packed,join(directory,filename));
    manifest.feeds[id]={merchant:d.merchant,feed:d.feed,stamp:d.stamp,count:d.count,sha256,filename,...counts,compiler:COMPILER_V3_VERSION,admission:V3_ADMISSION_VERSION,status:"AUDITED_PENDING_RECONCILIATION"};
    await atomicJson(manifestPath,manifest);
    results.push({merchant:d.merchant,feed:d.feed,state:"AUDITED_PENDING_RECONCILIATION",records:d.count});
   }catch{results.push({merchant:d.merchant,feed:d.feed,state:"BLOCKED_DOWNLOAD_OR_AUDIT",records:d.count});}
   finally{await rm(tmp,{force:true});}
  }
  const report={mode:"ACQUISITION_AND_AUDIT_ONLY",checkedAt:new Date().toISOString(),results,missingFromList:Object.keys(manifest.feeds).filter(k=>!list.some(d=>key(d)===k)),catalogWrites:0,published:0};
  await atomicJson(join(directory,"last-run.json"),report);
  return report;
 }finally{await rm(lock,{recursive:true,force:true});}
}
