import {createHash} from "node:crypto";
import {createReadStream,realpathSync,statSync,readFileSync,mkdtempSync,openSync,closeSync,writeSync,writeFileSync,fsyncSync,renameSync,rmSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
import {assessRakuten,inspectTracking,type RakutenRecord} from "./adapter";
import {canonicalGtin} from "./reconcile";
import {findSelectedBrandFromField} from "../../../shared/product-knowledge/brand-policy";
const sha=(v:string)=>createHash("sha256").update(v).digest("hex");
const hex=/^[a-f0-9]{64}$/;
export const ENTRY_VERSION="rakuten-entry-v1";
type Evidence={identityKey:string;canonicalBrand:string|null;gtin:string|null;skuSuffixHypothesis:string|null;sizeConsensusHypothesis:boolean;sizeVerified:false;titleColorEvidence:string[];sourceTitleKey:string;modelSignature:string|null;status:string;publicationAllowed:false;masterMergeAllowed:false;candidates:Array<{productId:string;merchantId:string;variantId:string;brandAgrees:boolean;modelDecision:string;variantConflicts:string[];eligible:boolean}>};
type StageRow=RakutenRecord&{publicationAllowed:false};
function readManifest(dir:string){const p=join(dir,"manifest.json");if(!statSync(p).isFile()||statSync(p).size>1024*1024)throw Error("ENTRY_MANIFEST_LIMIT");return JSON.parse(readFileSync(p,"utf8"));}
function reader(path:string){
 if(!statSync(path).isFile()||statSync(path).size>1024**3)throw Error("ENTRY_FILE_LIMIT");
 const hash=createHash("sha256"),input=createReadStream(path);
 input.on("data",b=>hash.update(b));
 const lines=createInterface({input,crlfDelay:Infinity}),iterator=lines[Symbol.asyncIterator]();
 return {iterator,hash,close:()=>{lines.close();input.destroy();}};
}
export function planOffer(r:StageRow,e:Evidence){
 const brand=findSelectedBrandFromField(r.brand)?.canonical;
 if(r.provider!=="rakuten"||r.source?.mid!=="43984"||r.source?.sid!=="4787117"||r.source.kind!=="full"||!hex.test(r.identityKey)||r.identityKey!==e.identityKey||r.publicationAllowed!==false||e.publicationAllowed!==false||e.masterMergeAllowed!==false||e.sizeVerified!==false||!brand||brand!==e.canonicalBrand||canonicalGtin(r.validGtin)!==e.gtin)throw Error("ENTRY_IDENTITY_MISMATCH");
 // Re-evaluate the admitted offer using the same compiler; no promotion of
 // review-only rows, and no inferred size/color/GTIN from other merchants.
 if(assessRakuten(r).decision!=="CANDIDATE"||!inspectTracking(r.affiliateUrl,r.source.mid).structureValid||r.affiliateVerified!==false||r.price.status==="REVIEW_REQUIRED"||!r.price.currentPrice||r.price.currentPrice<=0||r.currency!=="BRL"||r.availability!=="in-stock"||!hex.test(r.contentHash))throw Error("ENTRY_COMMERCIAL_GATE");
 const suggestions=e.candidates.filter(c=>c.brandAgrees&&c.modelDecision==="AUTO_MATCH"&&c.eligible&&c.variantConflicts.length===0);
 return {provider:"rakuten",merchant:"Netshoes",mid:r.source.mid,sid:r.source.sid,identityKey:r.identityKey,contentHash:r.contentHash,
  sourceProductId:r.externalProductId,sku:r.sku,sourceName:r.name,brand,category:r.category,gtin:e.gtin,
  currentPrice:r.price.currentPrice,previousPrice:r.price.previousPrice,discountPercent:r.price.discountPercent,priceStatus:r.price.status,currency:r.currency,
  availability:r.availability,affiliateUrl:r.affiliateUrl,imageUrl:r.imageUrl,
  productMasterId:null,modelSignature:e.modelSignature,displayGroupHypothesis:sha(e.sourceTitleKey),
  size:null,sizeHypothesis:e.skuSuffixHypothesis,sizeConsensusHypothesis:e.sizeConsensusHypothesis,
  titleColorEvidence:e.titleColorEvidence,masterLinkSuggestions:suggestions.map(c=>({productId:c.productId,merchantId:c.merchantId,variantId:c.variantId})),
  status:"STAGED_REVIEW",publicationAllowed:false,affiliateAccountVerified:false};
}
export async function prepareEntry(stageDir:string,evidenceDir:string,stageHash:string,evidenceHash:string,count:number){
 if(!hex.test(stageHash)||!hex.test(evidenceHash)||!Number.isSafeInteger(count)||count<1||count>200000)throw Error("ENTRY_INPUT_INVALID");
 const stage=realpathSync(stageDir),evidence=realpathSync(evidenceDir),sm=readManifest(stage),em=readManifest(evidence);
 if(sm.status!=="PRIVATE_STAGE_READY"||sm.artifactHash!==stageHash||sm.candidates!==count||sm.publicationAllowed!==false||em.status!=="VARIANT_EVIDENCE_READY"||em.inputHash!==stageHash||em.evidenceHash!==evidenceHash||em.candidates!==count||em.publicationAllowed!==false)throw Error("ENTRY_MANIFEST_MISMATCH");
 const batchId=sha(JSON.stringify([ENTRY_VERSION,stageHash,evidenceHash,count]));
 const temporary=mkdtempSync(join(stage,".entry-plan-")),dest=join(stage,"entry-plan-"+batchId.slice(0,16)+"-"+temporary.split("-").at(-1));
 let fd:number|null=null;
 let a:ReturnType<typeof reader>|undefined,b:ReturnType<typeof reader>|undefined;
 const hash=createHash("sha256"),ids=new Set<string>(),titles=new Set<string>(),models=new Set<string>();
 let rows=0,withSuggestions=0,withSizeHypothesis=0,withConsensus=0,regular=0,promotion=0;
 try{
  a=reader(join(stage,"candidates.jsonl"));b=reader(join(evidence,"evidence.jsonl"));
  fd=openSync(join(temporary,"offers.jsonl"),"wx",0o600);
  while(true){
   const [x,y]=await Promise.all([a.iterator.next(),b.iterator.next()]);
   if(x.done||y.done){if(x.done!==y.done)throw Error("ENTRY_ROW_COUNT_MISMATCH");break;}
   if(!x.value||!y.value||x.value.length>256*1024||y.value.length>256*1024||++rows>count)throw Error("ENTRY_ROW_LIMIT");
   const row=planOffer(JSON.parse(x.value),JSON.parse(y.value));
   if(ids.has(row.identityKey))throw Error("ENTRY_DUPLICATE_IDENTITY");ids.add(row.identityKey);
   titles.add(row.displayGroupHypothesis);if(row.modelSignature)models.add(row.modelSignature);
   if(row.masterLinkSuggestions.length)withSuggestions++;
   if(row.sizeHypothesis)withSizeHypothesis++;if(row.sizeConsensusHypothesis)withConsensus++;
   if(row.priceStatus==="REGULAR_PRICE")regular++;else if(row.priceStatus==="PROMOTION_CONFIRMED")promotion++;
   const buf=Buffer.from(JSON.stringify(row)+"\n");let off=0;
   while(off<buf.length){const n=writeSync(fd,buf,off,buf.length-off);if(n<=0)throw Error("ENTRY_WRITE");off+=n;}
   hash.update(buf);if(rows%10000===0)console.error("RAKUTEN_ENTRY_PROGRESS",rows);
  }
  if(rows!==count||a.hash.digest("hex")!==stageHash||b.hash.digest("hex")!==evidenceHash||regular+promotion!==count)throw Error("ENTRY_HASH_OR_COUNT_MISMATCH");
  fsyncSync(fd);closeSync(fd);fd=null;
  const report={status:"ENTRY_PLAN_READY",version:ENTRY_VERSION,batchId,stageHash,evidenceHash,offersHash:hash.digest("hex"),rows,
   displayGroups:titles.size,modelSignatures:models.size,withMasterLinkSuggestions:withSuggestions,withSizeHypothesis,withConsensus,verifiedSizes:0,regular,promotion,
   dbWrites:0,masterWrites:0,published:0,publicationAllowed:false,affiliateAccountVerified:false};
  writeFileSync(join(temporary,"manifest.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
  renameSync(temporary,dest);return {...report,localPlan:dest};
 }catch(e){if(fd!==null)closeSync(fd);rmSync(temporary,{recursive:true,force:true});throw e;}finally{a?.close();b?.close();}
}
