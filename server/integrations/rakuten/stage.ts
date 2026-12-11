import {createHash} from "node:crypto";
import {openSync,writeSync,closeSync,fsyncSync,mkdtempSync,renameSync,rmSync,writeFileSync,realpathSync,statSync} from "node:fs";
import {dirname,join} from "node:path";
import {execFileSync} from "node:child_process";
import {parseProductIdentity} from "../../../shared/product-identity/parser";
import {masterIdentityKey,matchProductIdentities} from "../../../shared/product-identity/matcher";
import {normalizeBrandPolicyName} from "../../../shared/product-knowledge/brand-policy";
import {auditRakutenFile,type RakutenRecord} from "./adapter";

type Parsed=ReturnType<typeof parseProductIdentity>;
export type Reference={productId:string;merchantId:string;name:string;brand:string;variantId:string|null;gtin:string|null};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const inc=(m:Map<string,number>,k:string)=>m.set(k,(m.get(k)??0)+1);
const countMap=(m:Map<string,number>)=>Object.fromEntries([...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])));
export function candidateIdentity(r:RakutenRecord){
 const parsed=parseProductIdentity({name:r.name,brand:r.brand,gtin:r.validGtin??undefined,mpn:r.mpn??undefined});
 const matchable=Boolean(parsed.brand&&parsed.productType&&parsed.modelTokens.length&&!parsed.ambiguities.length);
 // SKU is source evidence only. A terminal number is a hypothesis, not size.
 const skuMatch=r.sku.match(/^(.+)-((?:1[5-9]|[2-4]\d|5[0-5]))$/);
 return {parsed,modelSignature:matchable?masterIdentityKey(parsed):null,
  sourceTitleKey:JSON.stringify([normalizeBrandPolicyName(r.brand??""),r.name.normalize("NFKC").trim().replace(/\s+/g," ")]),
  skuSizeHypothesis:skuMatch?{prefix:skuMatch[1],suffix:skuMatch[2],system:null,verified:false as const}:null};
}
export function makeReferenceIndex(rows:Reference[]){
 const gtin=new Map<string,Map<string,Reference>>();
 const models=new Map<string,Map<string,{r:Reference;p:Parsed}>>();
 const products=new Set<string>();
 for(const r of rows){
  if(!r.productId||!r.merchantId||!r.name||!r.brand)continue;
  const p=parseProductIdentity({name:r.name,brand:r.brand,gtin:r.gtin??undefined});
  const productKey=JSON.stringify([r.merchantId,r.productId]);
  const first=!products.has(productKey);products.add(productKey);
  if(p.variant.gtin&&r.variantId){
   const m=gtin.get(p.variant.gtin)??new Map<string,Reference>();
   m.set(JSON.stringify([r.merchantId,r.productId,r.variantId]),r);gtin.set(p.variant.gtin,m);
  }
  if(first&&p.brand&&p.productType&&p.modelTokens.length&&!p.ambiguities.length){
   const key=masterIdentityKey(p),m=models.get(key)??new Map<string,{r:Reference;p:Parsed}>();
   m.set(productKey,{r,p});models.set(key,m);
  }
 }
 return {gtin,models,products:products.size};
}
export function compareCandidate(id:ReturnType<typeof candidateIdentity>,index:ReturnType<typeof makeReferenceIndex>){
 const gtinMatches=id.parsed.variant.gtin?index.gtin.get(id.parsed.variant.gtin):undefined;
 const gtinCount=gtinMatches?.size??0;
 const bucket=id.modelSignature?index.models.get(id.modelSignature):undefined;
 let modelCount=0;
 const modelCandidates:Array<{productId:string;merchantId:string}>=[];
 // Oversized bins are reviewed, never sampled as complete matches.
 const modelCoverageLimited=Boolean(bucket&&bucket.size>100);
 if(bucket&&!modelCoverageLimited)for(const {r,p} of bucket.values()){
  if(matchProductIdentities(id.parsed,p).masterDecision==="AUTO_MATCH"){
   modelCount++;
   if(modelCandidates.length<20)modelCandidates.push({productId:r.productId,merchantId:r.merchantId});
  }
 }
 return {gtinCount,gtinCandidates:[...(gtinMatches?.values()??[])].slice(0,20).map(r=>({productId:r.productId,merchantId:r.merchantId,variantId:r.variantId})),modelCount,modelCandidates,
  modelCoverageLimited,reviewOnly:true as const,masterMergeAllowed:false as const};
}
const CONTAINER="beupfree-catalog-pg17-audit";
const SQL="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='25s'; SELECT json_build_object('productId',c.product_id,'merchantId',c.merchant_id,'name',c.product_name,'brand',c.brand_raw,'variantId',v.id,'gtin',v.gtin)::text FROM catalog_search_products c JOIN commerce_providers p ON p.id=c.provider_id LEFT JOIN product_variants v ON v.product_id=c.product_id AND v.provider_id=c.provider_id AND v.merchant_id=c.merchant_id AND v.active=true WHERE p.code='awin' AND c.available=true AND c.catalog_state='CATALOG_ELIGIBLE' AND c.universe='SNEAKER_CONFIRMED' ORDER BY c.product_id,c.merchant_id,v.id LIMIT 200001; ROLLBACK;";
export function loadAuditedReference():{status:string;rows:Reference[]}{
 try{
  const control=execFileSync("docker",["exec",CONTAINER,"pg_controldata","/var/lib/postgresql/data"],{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","ignore"]});
  if(!/Database system identifier:\s*7699654111778938913\b/.test(control))return {status:"CLONE_FINGERPRINT_MISMATCH",rows:[]};
  const raw=execFileSync("docker",["exec",CONTAINER,"sh","-c",'exec psql -X -qAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d uppulse_catalog -c "$1"',"rakuten-readonly",SQL],{encoding:"utf8",timeout:40000,maxBuffer:64*1024*1024,stdio:["ignore","pipe","ignore"]});
  const rows=raw.trim().split("\n").filter(Boolean).map(l=>JSON.parse(l) as Reference);
  if(rows.length>200000)return {status:"REFERENCE_LIMIT_EXCEEDED",rows:[]};
  if(rows.length===0)return {status:"REFERENCE_EMPTY",rows:[]};
  if(rows.some(x=>typeof x.productId!=="string"||typeof x.merchantId!=="string"||typeof x.name!=="string"||typeof x.brand!=="string"))return {status:"REFERENCE_SCHEMA_INVALID",rows:[]};
  return {status:"AUDITED_CLONE_READ_ONLY",rows};
 }catch{return {status:"REFERENCE_UNAVAILABLE",rows:[]};}
}
export async function prepareRakuten(path:string,expectedHash:string,expectedCount:number,progress?:(n:number)=>void,reference=loadAuditedReference()){
 if(!/^[a-f0-9]{64}$/.test(expectedHash)||!Number.isSafeInteger(expectedCount)||expectedCount<=0||expectedCount>200000)throw Error("RAKUTEN_BASELINE_INVALID");
 if(!path.endsWith("_mp.txt.gz"))throw Error("RAKUTEN_FULL_REQUIRED");
 const input=realpathSync(path),parent=dirname(input);
 if(!statSync(input).isFile()||!statSync(parent).isDirectory())throw Error("RAKUTEN_INPUT_INVALID");
 const temporary=mkdtempSync(join(parent,".rakuten-stage-"));
 const final=join(parent,"rakuten-stage-"+expectedHash.slice(0,12)+"-"+temporary.split("-").at(-1));
 let fd:number|null=null;
 const manifestHash=createHash("sha256");
 const index=makeReferenceIndex(reference.rows),titles=new Set<string>(),models=new Set<string>();
 const byBrand=new Map<string,number>(),skuGroups=new Map<string,{title:string;conflict:boolean;suffixes:Set<string>}>();
 let count=0,withGtin=0,skuSuffix=0,gtinOverlap=0,modelOverlap=0,both=0,coverageLimited=0;
 try{
  fd=openSync(join(temporary,"candidates.jsonl"),"wx",0o600);
  const report=await auditRakutenFile(input,"43984","4787117",progress,r=>{
   const id=candidateIdentity(r),comparison=compareCandidate(id,index);
   const payload={...r,affiliateVerified:false,identityEvidence:{modelSignature:id.modelSignature,sourceTitleKey:id.sourceTitleKey,
    skuSizeHypothesis:id.skuSizeHypothesis,parsed:id.parsed},comparison,publicationAllowed:false};
   const line=JSON.stringify(payload)+"\n";
   const buf=Buffer.from(line);let offset=0;while(offset<buf.length){const n=writeSync(fd!,buf,offset,buf.length-offset);if(n<=0)throw Error("RAKUTEN_STAGE_WRITE");offset+=n;}
   manifestHash.update(buf);
   count++;titles.add(id.sourceTitleKey);if(id.modelSignature)models.add(id.modelSignature);
   inc(byBrand,r.brand??"UNKNOWN");
   if(id.parsed.variant.gtin)withGtin++;
   if(comparison.gtinCount)gtinOverlap++;if(comparison.modelCount)modelOverlap++;if(comparison.gtinCount&&comparison.modelCount)both++;
   if(comparison.modelCoverageLimited)coverageLimited++;
   if(id.skuSizeHypothesis){
    skuSuffix++;const k=JSON.stringify([r.brand,id.skuSizeHypothesis.prefix]);
    const m=skuGroups.get(k)??{title:id.sourceTitleKey,conflict:false,suffixes:new Set<string>()};
    if(m.title!==id.sourceTitleKey)m.conflict=true;
    m.suffixes.add(id.skuSizeHypothesis.suffix);skuGroups.set(k,m);
   }
  });
  if(report.compressedSha256!==expectedHash||report.counts.CANDIDATE!==expectedCount||count!==expectedCount||report.duplicateCandidateIdentities!==0)throw Error("RAKUTEN_BASELINE_CHANGED");
  fsyncSync(fd);closeSync(fd);fd=null;
  const summary={status:"PRIVATE_STAGE_READY",mode:"FILE_STAGE_NOT_DATABASE",sourceHash:expectedHash,artifactHash:manifestHash.digest("hex"),
   candidates:count,sourceTitleGroups:titles.size,modelSignatures:models.size,withValidGtin:withGtin,skuNumericSuffixHypotheses:skuSuffix,
   consistentSkuPrefixGroups:[...skuGroups.values()].filter(m=>!m.conflict&&m.suffixes.size>=2).length,
   conflictingSkuPrefixGroups:[...skuGroups.values()].filter(m=>m.conflict).length,verifiedSizes:0,
   referenceStatus:reference.status,referenceRows:reference.rows.length,referenceProducts:index.products,gtinOverlap,modelOverlap,both,coverageLimited,
   brands:countMap(byBrand),invalid:report.invalid,review:report.counts.REVIEW,
   dbWrites:0,masterWrites:0,published:0,publicationAllowed:false};
  writeFileSync(join(temporary,"manifest.json"),JSON.stringify(summary,null,2)+"\n",{flag:"wx",mode:0o600});
  renameSync(temporary,final);
  return {...summary,localStage:final};
 }catch(e){if(fd!==null)closeSync(fd);rmSync(temporary,{recursive:true,force:true});throw e;}
}
