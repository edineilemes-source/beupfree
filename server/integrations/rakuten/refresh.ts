import {createHash} from "node:crypto";
import {createReadStream,statSync,readFileSync,realpathSync,mkdtempSync,openSync,writeSync,fsyncSync,closeSync,writeFileSync,renameSync,rmSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
import {auditRakutenFile,sourceFromFilename,type RakutenRecord,type assessRakuten} from "./adapter";
const hex=/^[a-f0-9]{64}$/;
type Baseline={identityKey:string;contentHash:string;provider:string;mid:string;sid:string;status:string;publicationAllowed:false;currentPrice:number;previousPrice:number|null;discountPercent:number;priceStatus:string;currency:string;availability:string};
type Decision=ReturnType<typeof assessRakuten>;
export function disposition(old:Baseline|undefined,r:RakutenRecord,d:Decision){
 if(d.decision!=="CANDIDATE")return old?"REVIEW_NO_LONGER_ADMITTED":null;
 if(!old)return "INSERT_CANDIDATE";
 if(old.contentHash===r.contentHash)return "NO_CHANGE";
 if(old.currentPrice!==r.price.currentPrice||old.previousPrice!==r.price.previousPrice||old.discountPercent!==r.price.discountPercent||old.priceStatus!==r.price.status||old.currency!==r.currency||old.availability!==r.availability)return "COMMERCIAL_CHANGE_CANDIDATE";
 return "METADATA_CHANGE_CANDIDATE";
}
async function baseline(dir:string,expected:string,count:number){
 const mf=join(dir,"manifest.json"),fp=join(dir,"offers.jsonl");
 if(!statSync(mf).isFile()||statSync(mf).size>1024*1024||!statSync(fp).isFile()||statSync(fp).size>1024**3)throw Error("REFRESH_INPUT_LIMIT");
 const manifest=JSON.parse(readFileSync(mf,"utf8"));
 if(manifest.status!=="ENTRY_PLAN_READY"||manifest.offersHash!==expected||manifest.rows!==count||manifest.publicationAllowed!==false||!hex.test(manifest.batchId))throw Error("REFRESH_BASELINE_MANIFEST");
 const digest=createHash("sha256"),input=createReadStream(fp);input.on("data",b=>digest.update(b));
 const lines=createInterface({input,crlfDelay:Infinity}),rows=new Map<string,Baseline>();
 try{
  for await(const line of lines){
   if(!line||line.length>256*1024||rows.size>=count)throw Error("REFRESH_BASELINE_LIMIT");
   const r=JSON.parse(line) as Baseline;
   if(r.provider!=="rakuten"||r.mid!=="43984"||r.sid!=="4787117"||r.status!=="STAGED_REVIEW"||r.publicationAllowed!==false||!hex.test(r.identityKey)||!hex.test(r.contentHash)||rows.has(r.identityKey)||!Number.isFinite(r.currentPrice)||r.currentPrice<=0)throw Error("REFRESH_BASELINE_ROW");
   rows.set(r.identityKey,r);
  }
  if(rows.size!==count||digest.digest("hex")!==expected)throw Error("REFRESH_BASELINE_HASH");
 }finally{lines.close();input.destroy();}
 return {manifest,rows};
}
export async function planRefresh(planDir:string,expected:string,count:number,feed:string,progress?:(n:number)=>void){
 if(!hex.test(expected)||!Number.isSafeInteger(count)||count<1||count>200000)throw Error("REFRESH_EXPECTED_INVALID");
 const source=sourceFromFilename(feed);if(source.kind!=="full"||source.mid!=="43984"||source.sid!=="4787117")throw Error("REFRESH_FULL_REQUIRED");
 const dir=realpathSync(planDir),old=await baseline(dir,expected,count);
 const temporary=mkdtempSync(join(dir,".refresh-")),dest=join(dir,"refresh-"+temporary.split("-").at(-1));
 const counts={INSERT_CANDIDATE:0,NO_CHANGE:0,COMMERCIAL_CHANGE_CANDIDATE:0,METADATA_CHANGE_CANDIDATE:0,REVIEW_NO_LONGER_ADMITTED:0,REVIEW_NOT_SEEN:0};
 const seen=new Set<string>(),digest=createHash("sha256");
 let fd:number|null=null,lines=0;
 function write(row:unknown){
  const buf=Buffer.from(JSON.stringify(row)+"\n");let off=0;
  while(off<buf.length){const n=writeSync(fd!,buf,off,buf.length-off);if(n<=0)throw Error("REFRESH_WRITE");off+=n;}
  digest.update(buf);lines++;
 }
 try{
  fd=openSync(join(temporary,"changes.jsonl"),"wx",0o600);
  const report=await auditRakutenFile(feed,"43984","4787117",progress,undefined,(r,d)=>{
   const previous=old.rows.get(r.identityKey),kind=disposition(previous,r,d);
   if(!kind)return;
   if(seen.has(r.identityKey))throw Error("REFRESH_DUPLICATE_IDENTITY");seen.add(r.identityKey);
   counts[kind]++;
   if(kind==="NO_CHANGE")return;
   write({identityKey:r.identityKey,kind,priorContentHash:previous?.contentHash??null,
    currentContentHash:r.contentHash,decision:d.decision,reason:d.reason,
    candidate:d.decision==="CANDIDATE"?r:null,publicationAllowed:false});
  });
  if(report.duplicateCandidateIdentities!==0)throw Error("REFRESH_DUPLICATE_IDENTITY");
  for(const key of old.rows.keys())if(!seen.has(key)){
   counts.REVIEW_NOT_SEEN++;write({identityKey:key,kind:"REVIEW_NOT_SEEN",priorContentHash:old.rows.get(key)!.contentHash,publicationAllowed:false});
  }
  if(counts.NO_CHANGE+counts.COMMERCIAL_CHANGE_CANDIDATE+counts.METADATA_CHANGE_CANDIDATE+counts.REVIEW_NO_LONGER_ADMITTED+counts.REVIEW_NOT_SEEN!==count||counts.NO_CHANGE+counts.INSERT_CANDIDATE+counts.COMMERCIAL_CHANGE_CANDIDATE+counts.METADATA_CHANGE_CANDIDATE!==report.counts.CANDIDATE)throw Error("REFRESH_RECONCILIATION_MISMATCH");
  fsyncSync(fd);closeSync(fd);fd=null;
  const summary={status:"REFRESH_PLAN_READY_REVIEW_ONLY",baselineBatch:old.manifest.batchId,baselineHash:expected,baselineRows:count,
   sourceHash:report.compressedSha256,sourceTimestampLiteral:report.sourceTimestampLiteral,sourceTimestampVerified:false,
   total:report.total,invalid:report.invalid,currentCandidates:report.counts.CANDIDATE,counts,changesRows:lines,changesHash:digest.digest("hex"),
   absenceInactivationAllowed:false,affiliateAccountVerified:false,commercialWrites:0,masterWrites:0,published:0,publicationAllowed:false};
  writeFileSync(join(temporary,"manifest.json"),JSON.stringify(summary,null,2)+"\n",{flag:"wx",mode:0o600});
  renameSync(temporary,dest);return {...summary,localRefreshPlan:dest};
 }catch(e){if(fd!==null)closeSync(fd);rmSync(temporary,{recursive:true,force:true});throw e;}
}
