import pg from "pg";
import {createReadStream} from "node:fs";
import {readFile,lstat} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join,isAbsolute} from "node:path";
import {createGunzip} from "node:zlib";
import {PassThrough,Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {parseAwinCsv} from "../server/integrations/awin/csv";
import {planMerchantPresence,type PresenceRow} from "../server/integrations/awin/merchantPresence";
import {V3_ADMISSION_VERSION} from "../server/integrations/awin/compilerV3Admission";
import {COMPILER_V3_VERSION} from "../shared/product-knowledge/compilerV3";
const args=process.argv.slice(2),arg=(name:string)=>args.find(x=>x.startsWith(name+"="))?.slice(name.length+1);
const merchant=arg("--merchant")??"",directory=process.env.UPPULSE_AWIN_MONITOR_DIRECTORY??"";
type ManifestSnapshot={merchant:string;feed:string;status:string;compiler:string;admission:string;invalid:number;count:number;sha256:string;filename:string};
type CycleRow={merchant:string;feed:string;state:string;records:number};
const feeds=["53075","53089","53091"]; // first homologated complete merchant: Dafiti
async function privateFile(name:string,max:number){
 const path=join(directory,name),s=await lstat(path);
 if(!s.isFile()||s.isSymbolicLink()||s.mode&0o077||s.uid!==process.getuid?.()||s.size>max)throw Error("PRESENCE_PRIVATE_FILE_REQUIRED");
 return path;
}
async function main(){
 if(!args.includes("--read-only")||merchant!=="17697"||!isAbsolute(directory)||!process.env.AWIN_CURATOR_DATABASE_URL)throw Error("PRESENCE_CONFIG_REQUIRED");
 const d=await lstat(directory);
 if(!d.isDirectory()||d.isSymbolicLink()||d.mode&0o077||d.uid!==process.getuid?.())throw Error("PRESENCE_PRIVATE_DIRECTORY_REQUIRED");
 const manifest: {version:number;feeds?:Record<string,ManifestSnapshot|undefined>}=JSON.parse(await readFile(await privateFile("manifest.json",1024**2),"utf8"));
 const last: {checkedAt:string;mode:string;catalogWrites:number;published:number;results:CycleRow[]}=JSON.parse(await readFile(await privateFile("last-run.json",128*1024),"utf8"));
 const checked=Date.parse(last.checkedAt);
 if(last.mode!=="ACQUISITION_AND_AUDIT_ONLY"||last.catalogWrites!==0||last.published!==0||!Number.isFinite(checked)||checked>Date.now()||Date.now()-checked>24*3600_000||!Array.isArray(last.results))throw Error("PRESENCE_CURRENT_COMPLETE_CYCLE_REQUIRED");
 const actual=last.results.filter((r:CycleRow)=>r.merchant===merchant);
 if(actual.length!==feeds.length||new Set(actual.map((r:CycleRow)=>r.feed)).size!==feeds.length||actual.some((r:CycleRow)=>!feeds.includes(r.feed)||!["AUDITED_PENDING_RECONCILIATION","UNCHANGED_PENDING_RECONCILIATION"].includes(r.state)))throw Error("PRESENCE_COMPLETE_FEED_SET_REQUIRED");
 const snapshots: {merchant:string;feed:string;count:number;sha256:string;path:string}[]=[];
 for(const feed of feeds){
  const s:ManifestSnapshot|undefined=manifest.feeds?.[merchant+"-"+feed];
  const row:CycleRow|undefined=actual.find(r=>r.feed===feed);
  if(manifest.version!==1||s?.merchant!==merchant||s.feed!==feed||s.status!=="AUDITED_PENDING_RECONCILIATION"||s.compiler!==COMPILER_V3_VERSION||s.admission!==V3_ADMISSION_VERSION||s.invalid!==0||!Number.isSafeInteger(s.count)||s.count<1||s.count>2_000_000||row?.records!==s.count||! /^[a-f0-9]{64}$/.test(s.sha256)||s.filename!==merchant+"-"+feed+"-"+s.sha256+".csv.gz")throw Error("PRESENCE_SNAPSHOT_INVALID");
  snapshots.push({merchant,feed,count:s.count,sha256:s.sha256,path:await privateFile(s.filename,1024**3)});
 }
 const pool=new pg.Pool({connectionString:process.env.AWIN_CURATOR_DATABASE_URL,max:1,connectionTimeoutMillis:10_000});
 try{
 const db=await pool.connect();
 try{
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
 await db.query("SET LOCAL statement_timeout='30s'");
 if((await db.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only!=="on")throw Error("PRESENCE_READ_ONLY_REQUIRED");
 const stored=(await db.query("SELECT f.id,f.external_feed_id FROM commerce_feeds f JOIN commerce_merchants m ON m.id=f.merchant_id JOIN commerce_providers p ON p.id=f.provider_id WHERE m.external_merchant_id=$1 AND p.code='awin'",[merchant])).rows;
 if(stored.length!==feeds.length||new Set(stored.map(r=>r.external_feed_id)).size!==feeds.length||stored.some(r=>!feeds.includes(r.external_feed_id)))throw Error("PRESENCE_DATABASE_FEED_SET_MISMATCH");
 async function* baseline():AsyncGenerator<PresenceRow>{
  for(const f of stored){
   let after="";
   while(true){
    const batch=(await db.query("SELECT id,external_product_id,merchant_product_id FROM commerce_raw_feed_items WHERE feed_id=$1 AND id>$2 ORDER BY id LIMIT 1000",[f.id,after])).rows;
    for(const r of batch){after=r.id;yield {merchant,feed:f.external_feed_id,awId:r.external_product_id??"",merchantSku:r.merchant_product_id??""};}
    if(batch.length<1000)break;
   }
  }
 }
 async function* incoming():AsyncGenerator<PresenceRow>{
  for(const s of snapshots){
   const hash=createHash("sha256");let bytes=0;
   const bound=new Transform({transform(chunk,_e,cb){hash.update(chunk);cb(null,chunk);}});
   const limit=new Transform({transform(chunk,_e,cb){bytes+=chunk.length;cb(bytes>4*1024**3?Error("PRESENCE_BYTE_LIMIT"):null,chunk);}});
   const out=new PassThrough(),done=pipeline(createReadStream(s.path),bound,createGunzip(),limit,out);void done.catch(()=>{});
   try{
    for await(const row of parseAwinCsv(out))yield {merchant:row.raw.merchant_id??"",feed:row.raw.data_feed_id??"",awId:row.raw.aw_product_id??"",merchantSku:row.raw.merchant_product_id??""};
    await done;if(hash.digest("hex")!==s.sha256)throw Error("PRESENCE_HASH_MISMATCH");
   }finally{if(!out.readableEnded)out.destroy();await done.catch(()=>{});}
  }
 }
 const result=await planMerchantPresence(merchant,snapshots,baseline(),incoming());
 await db.query("ROLLBACK");console.log(JSON.stringify(result,null,2));
 }catch(e){await db.query("ROLLBACK").catch(()=>{});throw e;}finally{db.release();}
 }finally{await pool.end();}
}
void main().catch(e=>{const msg=e instanceof Error?e.message:"";console.error(/^PRESENCE_[A-Z_]{3,80}$/.test(msg)?msg:"PRESENCE_RUN_BLOCKED");process.exitCode=1;});
