import {createHash} from "node:crypto";
import {createReadStream,realpathSync,statSync,readFileSync,mkdtempSync,openSync,closeSync,writeSync,writeFileSync,fsyncSync,renameSync,rmSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {parseProductIdentity} from "../../../shared/product-identity/parser";
import {matchProductIdentities} from "../../../shared/product-identity/matcher";
import {findSelectedBrandFromField} from "../../../shared/product-knowledge/brand-policy";
import {candidateIdentity} from "./stage";
import type {RakutenRecord} from "./adapter";
type Reference={variantId:string;productId:string;merchantId:string;name:string;brand:string|null;active:boolean;eligible:boolean;gtin:string|null;ean:string|null;upc:string|null;size:string|null;colour:string|null};
type Staged=RakutenRecord&{comparison:{modelCount:number};publicationAllowed:false};
const container="beupfree-catalog-pg17-audit";
const SQL="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='35s'; SELECT json_build_object('variantId',v.id,'productId',v.product_id,'merchantId',v.merchant_id,'name',p.main_name,'brand',b.name,'active',v.active,'eligible',EXISTS(SELECT 1 FROM catalog_search_products c WHERE c.product_id=v.product_id AND c.provider_id=v.provider_id AND c.merchant_id=v.merchant_id AND c.available AND c.catalog_state='CATALOG_ELIGIBLE' AND c.universe='SNEAKER_CONFIRMED'),'gtin',v.gtin,'ean',v.ean,'upc',v.upc,'size',v.size,'colour',v.colour)::text FROM product_variants v JOIN commerce_providers cp ON cp.id=v.provider_id JOIN products p ON p.id=v.product_id LEFT JOIN brands b ON b.id=p.brand_id WHERE cp.code='awin' ORDER BY v.id LIMIT 200001; ROLLBACK;";
export function canonicalGtin(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const s=value.trim();
 if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(s)||/^(\d)\1+$/.test(s))return null;
 const digits=[...s].map(Number),check=digits.pop()!;
 return (10-digits.reverse().reduce((sum,d,i)=>sum+d*(i%2?1:3),0)%10)%10===check?s.padStart(14,"0"):null;
}
export function referenceIndex(rows:Reference[]){
 const index=new Map<string,Reference[]>();
 const coverage={rows:rows.length,active:0,eligible:0,withValidGtin:0,activeWithValidGtin:0,eligibleWithValidGtin:0,gtinFieldValid:0,eanFieldValid:0,upcFieldValid:0,conflictingIdentifiers:0,withSize:0,withColour:0};
 const seen=new Set<string>();
 for(const r of rows){
  if(!r.variantId||seen.has(r.variantId))throw Error("RAKUTEN_REFERENCE_DUPLICATE");seen.add(r.variantId);
  if(r.active)coverage.active++;if(r.eligible)coverage.eligible++;
  if(r.size)coverage.withSize++;if(r.colour)coverage.withColour++;
  const codes=[canonicalGtin(r.gtin),canonicalGtin(r.ean),canonicalGtin(r.upc)];
  if(codes[0])coverage.gtinFieldValid++;if(codes[1])coverage.eanFieldValid++;if(codes[2])coverage.upcFieldValid++;
  const distinct=[...new Set(codes.filter((x):x is string=>x!==null))];
  if(distinct.length>1){coverage.conflictingIdentifiers++;continue;}
  if(!distinct.length)continue;
  coverage.withValidGtin++;if(r.active)coverage.activeWithValidGtin++;if(r.eligible)coverage.eligibleWithValidGtin++;
  const bucket=index.get(distinct[0])??[];bucket.push(r);index.set(distinct[0],bucket);
 }
 return {index,coverage:{...coverage,distinctGtins:index.size}};
}
export function readReference():Reference[]{
 const control=execFileSync("docker",["exec",container,"pg_controldata","/var/lib/postgresql/data"],{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","ignore"]});
 if(!/Database system identifier:\s*7699654111778938913\b/.test(control))throw Error("RAKUTEN_CLONE_FINGERPRINT");
 const raw=execFileSync("docker",["exec",container,"sh","-c",'exec psql -X -qAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d uppulse_catalog -c "$1"',"rakuten-variant-audit",SQL],{encoding:"utf8",timeout:50000,maxBuffer:100*1024*1024,stdio:["ignore","pipe","ignore"]});
 const rows=raw.trim().split("\n").filter(Boolean).map(s=>JSON.parse(s) as Reference);
 if(rows.length===0||rows.length>200000||rows.some(r=>typeof r.variantId!=="string"||typeof r.name!=="string"||typeof r.active!=="boolean"||typeof r.eligible!=="boolean"))throw Error("RAKUTEN_REFERENCE_COVERAGE");
 return rows;
}
// A size in the title with an explicit BR label is stronger than a SKU suffix,
// but still source text, not verification of the currently offered variant.
export function explicitBrSize(name:string):string|null{
 const m=[...name.normalize("NFKD").matchAll(/\b(?:tamanho|tam\.?|numera[cç][aã]o)\s*(?:BR\s*)?[:\-]?\s*((?:1[5-9]|[2-4]\d|5[0-5])(?:[.,]5)?)\s*BR\b/gi)];
 const values=[...new Set(m.map(x=>x[1].replace(",",".")))];
 return values.length===1?values[0]:null;
}
function numericSize(s:string|null):string|null{
 const v=s?.trim().replace(",",".");
 return v&&/^(?:1[5-9]|[2-4]\d|5[0-5])(?:\.5)?$/.test(v)?String(Number(v)):null;
}
export function compareVariant(r:Staged,ref:ReturnType<typeof referenceIndex>){
 const id=candidateIdentity(r),code=canonicalGtin(r.validGtin),suffix=id.skuSizeHypothesis?.suffix??null;
 const matches=code?ref.index.get(code)??[]:[];
 const explicit=explicitBrSize(r.name);
 const brand=findSelectedBrandFromField(r.brand)?.canonical??null;
 const candidates=matches.length<=100?matches.map(m=>{
  const rb=findSelectedBrandFromField(m.brand)?.canonical??null;
  const left=parseProductIdentity({name:r.name,brand,gtin:r.validGtin??undefined});
  const right=parseProductIdentity({name:m.name,brand:rb,gtin:code??undefined});
  const decision=matchProductIdentities(left,right);
  return {variantId:m.variantId,productId:m.productId,merchantId:m.merchantId,active:m.active,eligible:m.eligible,
   brandAgrees:Boolean(brand&&rb&&brand===rb),modelDecision:decision.masterDecision,variantDecision:decision.variantDecision,
   sizeRaw:m.size,colourRaw:m.colour,suffixAgrees:Boolean(suffix&&numericSize(m.size)===suffix),explicitAgrees:Boolean(explicit&&numericSize(m.size)===String(Number(explicit)))};
 }):[];
 const corroborated=candidates.filter(m=>m.brandAgrees&&m.modelDecision==="AUTO_MATCH");
 const status=matches.length>100?"GTIN_BUCKET_LIMIT":matches.length===0?"NO_GTIN_OVERLAP":corroborated.length===0?"GTIN_MODEL_OR_BRAND_REVIEW":corroborated.length>1?"GTIN_MULTIPLE_REFERENCE_REVIEW":"GTIN_MODEL_CORROBORATED_REVIEW";
 return {identityKey:r.identityKey,canonicalBrand:brand,gtin:code,skuSuffixHypothesis:suffix,explicitBrSizeEvidence:explicit,titleColorEvidence:id.parsed.colors,
  sourceTitleKey:id.sourceTitleKey,modelSignature:id.modelSignature,referenceCount:matches.length,corroboratedCount:corroborated.length,
  eligibleMatchCount:matches.filter(m=>m.eligible).length,activeMatchCount:matches.filter(m=>m.active).length,
  candidates:candidates.slice(0,20),candidateListTruncated:matches.length>20,
  status,previousModelOverlap:r.comparison.modelCount>0,
  sizeCorroborated:corroborated.some(m=>m.suffixAgrees||m.explicitAgrees),sizeVerified:false,masterMergeAllowed:false,publicationAllowed:false};
}
export async function reconcileStage(directory:string,expectedHash:string,expectedCount:number,rows:Reference[],progress?:(n:number)=>void){
 if(!/^[a-f0-9]{64}$/.test(expectedHash)||!Number.isSafeInteger(expectedCount)||expectedCount<1||expectedCount>200000)throw Error("RAKUTEN_EXPECTED_STAGE_INVALID");
 const dir=realpathSync(directory);
 const manifestPath=join(dir,"manifest.json"),path=join(dir,"candidates.jsonl");
 if(!statSync(manifestPath).isFile()||statSync(manifestPath).size>1024*1024||!statSync(path).isFile()||statSync(path).size>1024**3)throw Error("RAKUTEN_STAGE_LIMIT");
 const manifest=JSON.parse(readFileSync(manifestPath,"utf8"));
 if(manifest.status!=="PRIVATE_STAGE_READY"||manifest.artifactHash!==expectedHash||manifest.candidates!==expectedCount||manifest.publicationAllowed!==false)throw Error("RAKUTEN_STAGE_MANIFEST_MISMATCH");
 const ref=referenceIndex(rows),hash=createHash("sha256"),outputHash=createHash("sha256");
 const temp=mkdtempSync(join(dir,".variant-audit-")),dest=join(dir,"variant-audit-"+temp.split("-").at(-1));
 let fd:number|null=null,count=0,valid=0,overlap=0,eligibleOverlap=0,activeOverlap=0,explicit=0,colors=0,corroboratedSizes=0,modelOverlap=0;
 const ids=new Set<string>(),gtins=new Map<string,number>(),brands:Record<string,number>=Object.create(null),states:Record<string,number>=Object.create(null);
 const input=createReadStream(path);input.on("data",b=>hash.update(b));
 const reader=createInterface({input,crlfDelay:Infinity});
 try{
  fd=openSync(join(temp,"evidence.jsonl"),"wx",0o600);
  for await(const line of reader){
   if(!line||line.length>256*1024||++count>expectedCount)throw Error("RAKUTEN_STAGE_ROW_INVALID");
   const r=JSON.parse(line) as Staged;
   if(r.provider!=="rakuten"||r.source?.mid!=="43984"||r.source?.sid!=="4787117"||r.publicationAllowed!==false||!r.identityKey||ids.has(r.identityKey)||typeof r.name!=="string"||typeof r.sku!=="string")throw Error("RAKUTEN_STAGE_IDENTITY_INVALID");
   ids.add(r.identityKey);
   const e=compareVariant(r,ref);
   if(e.gtin){valid++;gtins.set(e.gtin,(gtins.get(e.gtin)??0)+1);}
   if(e.referenceCount)overlap++;if(e.activeMatchCount)activeOverlap++;if(e.eligibleMatchCount)eligibleOverlap++;
   if(e.explicitBrSizeEvidence)explicit++;if(e.titleColorEvidence.length)colors++;if(e.sizeCorroborated)corroboratedSizes++;
   if(e.previousModelOverlap)modelOverlap++;
   const brand=e.canonicalBrand??"UNKNOWN";brands[brand]=(brands[brand]??0)+1;states[e.status]=(states[e.status]??0)+1;
   const buf=Buffer.from(JSON.stringify(e)+"\n");let offset=0;
   while(offset<buf.length){const n=writeSync(fd,buf,offset,buf.length-offset);if(n<=0)throw Error("RAKUTEN_EVIDENCE_WRITE");offset+=n;}
   outputHash.update(buf);
   if(count%10000===0)progress?.(count);
  }
  if(count!==expectedCount||hash.digest("hex")!==expectedHash)throw Error("RAKUTEN_STAGE_HASH_MISMATCH");
  fsyncSync(fd);closeSync(fd);fd=null;
  const report={status:"VARIANT_EVIDENCE_READY",mode:"PRIVATE_FILE_READ_ONLY_CLONE",inputHash:expectedHash,evidenceHash:outputHash.digest("hex"),candidates:count,validGtinRows:valid,distinctCandidateGtins:gtins.size,
   repeatedCandidateGtins:[...gtins.values()].filter(n=>n>1).length,referenceCoverage:ref.coverage,
   gtinOverlap:overlap,activeGtinOverlap:activeOverlap,eligibleGtinOverlap:eligibleOverlap,previousModelOverlap:modelOverlap,
   explicitBrSizeEvidence:explicit,titleColorEvidence:colors,corroboratedSizeHypotheses:corroboratedSizes,verifiedSizes:0,brands,states,dbWrites:0,masterWrites:0,published:0,publicationAllowed:false};
  writeFileSync(join(temp,"manifest.json"),JSON.stringify(report,null,2)+"\n",{mode:0o600,flag:"wx"});
  renameSync(temp,dest);return {...report,localEvidence:dest};
 }catch(e){if(fd!==null)closeSync(fd);rmSync(temp,{recursive:true,force:true});throw e;}finally{reader.close();input.destroy();}
}
