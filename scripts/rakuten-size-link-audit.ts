import {createHash} from "node:crypto";
import {createReadStream,readFileSync,existsSync,readdirSync,lstatSync} from "node:fs";
import {createInterface} from "node:readline";
import {createGunzip} from "node:zlib";
import {join} from "node:path";
import {parsePipe,inspectTracking} from "../server/integrations/rakuten/adapter";
import {explicitBrSize} from "../server/integrations/rakuten/reconcile";
const ROOT="/workspaces/uppulse-rakuten-inbox",STAGE=join(ROOT,"rakuten-stage-677619a6f2dc-qxR5YT");
const SOURCE="677619a6f2dcb16b0565c7a1f4570a60ddf675f432cf1714c22a4fec7381646f",STAGE_HASH="ea586dffac44959d525b73343cfb37c27d6934ffc8e5e2c6d0c25aa853a60058";
const COUNT=74284,FILE="43984_4787117_mp.txt.gz";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const valid=(p:string,max:number)=>{try{const s=lstatSync(p);return s.isFile()&&s.size>0&&s.size<=max}catch{return false}};
async function digest(p:string){const h=createHash("sha256");for await(const b of createReadStream(p))h.update(b);return h.digest("hex")}
const add=(m:Record<string,number>,k:string)=>{m[k]=(m[k]??0)+1};
const classes:Record<string,number>=Object.create(null),accounts=new Set<string>(),skuSuffix:Record<string,number>=Object.create(null);
const ids=new Set<string>();
let explicitTitle=0,explicitDescription=0,structuredSize=0,structuredBR=0,skuNumeric=0,validLinks=0,linkHasSizeParam=0;
async function main(){
 const manifest=JSON.parse(readFileSync(join(STAGE,"manifest.json"),"utf8"));
 if(manifest.sourceHash!==SOURCE||manifest.artifactHash!==STAGE_HASH||manifest.candidates!==COUNT)throw Error("SIZE_AUDIT_MANIFEST");
 const stage=join(STAGE,"candidates.jsonl");
 if(!valid(stage,1024**3)||await digest(stage)!==STAGE_HASH)throw Error("SIZE_AUDIT_HASH");
 const reader=createInterface({input:createReadStream(stage),crlfDelay:Infinity});
 for await(const line of reader){
  if(line.length>256*1024||ids.size>=COUNT)throw Error("SIZE_AUDIT_LIMIT");
  const x=JSON.parse(line);if(!/^[a-f0-9]{64}$/.test(x.identityKey)||ids.has(x.identityKey))throw Error("SIZE_AUDIT_ID");
  ids.add(x.identityKey);const a=x.attributes??{};
  add(classes,/^\d{1,4}$/.test(a.classId??"")?a.classId:"other");
  if(a.sizeRaw){structuredSize++;if(explicitBrSize(a.sizeRaw))structuredBR++}
  if(explicitBrSize(x.name??""))explicitTitle++;
  if(explicitBrSize((x.shortDescription??"")+" "+(x.description??"")))explicitDescription++;
  const suffix=String(x.sku??"").match(/(?:^|[-_.])(\d{2})$/)?.[1];
  if(suffix&&Number(suffix)>=16&&Number(suffix)<=55){skuNumeric++;add(skuSuffix,suffix)}
  const link=inspectTracking(x.affiliateUrl,"43984");
  if(link.structureValid){validLinks++;if(link.accountFingerprint)accounts.add(link.accountFingerprint);
   const url=new URL(new URL(x.affiliateUrl).searchParams.get("murl")!);
   if([...url.searchParams.keys()].some(k=>/^(size|tamanho|numeracao|number|shoeSize)$/i.test(k)))linkHasSizeParam++;
  }
 }
 if(ids.size!==COUNT)throw Error("SIZE_AUDIT_COUNT");
 // Inspect raw source fields only when the exact original snapshot still exists.
 const candidates=[join(ROOT,FILE),join(ROOT,"automatic",SOURCE,FILE)];
 for(const name of readdirSync(ROOT,{withFileTypes:true}).filter(x=>x.isDirectory()).slice(0,50))candidates.push(join(ROOT,name.name,FILE));
 let source:string|null=null;
 for(const p of new Set(candidates))if(valid(p,1024**3)&&await digest(p)===SOURCE){source=p;break}
 const fields=Array.from({length:10},(_,i)=>({field:i+29,nonempty:0,explicitBR:0,numericSizeLike:0}));
 let rawMatched=0,rawRows=0;const seen=new Set<string>();
 if(source){
  const stream=createReadStream(source).pipe(createGunzip());
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  for await(const line of lines){
   if(line.length>256*1024||++rawRows>2000002)throw Error("SIZE_RAW_LIMIT");
   if(line.startsWith("HDR|")||line.startsWith("TRL|"))continue;
   let f:string[];try{f=parsePipe(line)}catch{continue}
   if(f.length!==38)continue;
   const id=sha(JSON.stringify(["rakuten","43984","4787117",f[0].trim()||null,f[2].trim()||null]));
   if(!ids.has(id))continue;
   if(seen.has(id))throw Error("SIZE_RAW_DUPLICATE");seen.add(id);rawMatched++;
   fields.forEach((v,i)=>{const value=f[i+28].trim();if(value){v.nonempty++;if(explicitBrSize(value))v.explicitBR++;if(/^(?:1[6-9]|[2-4]\d|5[0-5])(?:[.,]5)?$/.test(value))v.numericSizeLike++;}});
  }
  if(rawMatched!==COUNT)throw Error("SIZE_RAW_COVERAGE");
 }
 console.log(JSON.stringify({status:"NETSHOES_SIZE_LINK_EVIDENCE",rows:COUNT,classes,structuredSize,structuredBR,explicitTitle,explicitDescription,skuNumeric,skuSuffix,rawSourceAvailable:Boolean(source),rawMatched,fields:source?fields:[],validLinks,distinctTrackingAccounts:accounts.size,linkHasSizeParam,verifiedSizes:0,affiliateAccountVerified:false,dbWrites:0,published:0}));
}
main().catch(()=>{console.error("NETSHOES_SIZE_LINK_EVIDENCE_BLOCKED");process.exitCode=1});
