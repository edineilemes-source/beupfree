import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {basename} from "node:path";
import {createGunzip} from "node:zlib";
import {Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {classifyProductTaxonomy,classifyCatalogEligibility} from "../awin/productTaxonomy";
import {evaluateCommercialPrice} from "../awin/operationalCatalog";
import {isValidAwinGtin} from "../awin/normalize";
import {findSelectedBrandFromField,normalizeBrandPolicyName} from "../../../shared/product-knowledge/brand-policy";
import {discoverV3,COMPILER_V3_VERSION} from "../../../shared/product-knowledge/compilerV3";

export const RAKUTEN_ADAPTER_VERSION="rakuten-txt-readonly-v2.1";
export type Source={mid:string;sid:string;kind:"full"|"delta"};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const MAX_LINE=256*1024, MAX_ROWS=2_000_000, MAX_RAW=4*1024**3, MAX_GZIP=1024**3;
const digits=/^\d{2,12}$/;
export function sourceFromFilename(filename:string):Source{
 const m=basename(filename).match(/^(\d{2,12})_(\d{2,12})_mp(_delta)?\.txt\.gz$/);
 if(!m)throw Error("RAKUTEN_FILENAME_INVALID");
 return {mid:m[1],sid:m[2],kind:m[3]?"delta":"full"};
}
// The feed is physical-line framed. Embedded pipes must be quoted; literal
// quotes in unquoted fields are not delimiters. Never join subsequent rows.
export function parsePipe(line:string):string[]{
 const out:string[]=[];
 let value="",state:"start"|"plain"|"quoted"|"closed"="start";
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(state==="quoted"){
   if(c==='"'){
    if(line[i+1]==='"'){value+='"';i++;}
    else state="closed";
   }else value+=c;
  }else if(c==="|"){out.push(value);value="";state="start";}
  else if(state==="closed")throw Error("QUOTE_TRAILING_DATA");
  else if(state==="start"&&c==='"')state="quoted";
  else {value+=c;state="plain";}
 }
 if(state==="quoted")throw Error("QUOTE_UNCLOSED");
 out.push(value);return out;
}
function text(v:string|undefined){return v?.trim()||null;}
function money(v:string|undefined):number|null{
 if(!v||!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(v.trim()))return null;
 const n=Number(v.trim().replace(",","."));
 return Number.isFinite(n)?n:null;
}
function https(v:string|null){try{const u=new URL(v??"");return u.protocol==="https:"&&!u.username&&!u.password?u:null;}catch{return null;}}
// Rakuten defines offerid as offer ID + link ID, not advertiser MID.
// This is a syntactic/merchant-target audit only. It does not verify the
// publisher's tracking ID, offer entitlement, redirect or commission credit.
export function inspectTracking(v:string|null,mid:string){
 const u=https(v), q=u?.searchParams;
 const id=q?.get("id")??"", offer=q?.get("offerid")??"", type=q?.get("type")??"";
 const offerMatch=offer.match(/^(\d{1,20})\.(\d{1,30})$/);
 const destRaw=q?.get("murl")??"";
 let destination:URL|null=null;try{destination=new URL(destRaw);}catch{}
 const host=destination?.hostname??"";
 const merchantTarget=mid==="43984"&&["netshoes.com.br","www.netshoes.com.br"].includes(host);
 const single=Boolean(q&&["id","offerid","type","murl"].every(k=>q.getAll(k).length===1));
 const scheme=destination?.protocol==="https:"?"HTTPS":destination?.protocol==="http:"?"HTTP":"OTHER";
 const idShape=/^[a-zA-Z0-9]{11}$/.test(id)?"ALPHANUMERIC_11":id?"OTHER":"MISSING";
 const reason=!u||u.hostname!=="click.linksynergy.com"||u.pathname!=="/link"||u.port||u.hash?"TRACKING_ENDPOINT_INVALID":
 !single?"TRACKING_PARAMETERS_INVALID":idShape!=="ALPHANUMERIC_11"?"TRACKING_ID_SHAPE_REVIEW":
 !offerMatch?"OFFER_ID_SHAPE_REVIEW":type!=="15"?"LINK_TYPE_REVIEW":
 !merchantTarget?"MERCHANT_TARGET_REVIEW":scheme!=="HTTPS"||destination?.username||destination?.password||destination?.port?"DESTINATION_HTTPS_REVIEW":null;
 return {structureValid:reason===null,reason:reason??"STRUCTURE_VALID_ACCOUNT_UNVERIFIED",
  offerPrefix:offerMatch?.[1]??"UNRECOGNIZED",idShape,
  type:/^\d{1,3}$/.test(type)?type:"OTHER",destination:merchantTarget?"NETSHOES":host?"OTHER_HOST":"MISSING",
  scheme,accountFingerprint:id?hash(id):null};
}
export function normalizeRakuten(fields:string[],source:Source){
 if(!digits.test(source.mid)||!digits.test(source.sid)||fields.length!==(source.kind==="delta"?39:38))throw Error("FIELD_COUNT");
 const sku=text(fields[2]),name=text(fields[1]),category=text(fields[3]),id=text(fields[0]),brand=text(fields[16]);
 if(!sku||sku.length>64||!name||name.length>255||!category)throw Error("REQUIRED_IDENTITY");
 if(id&&!/^\d{1,30}$/.test(id))throw Error("PRODUCT_ID_INVALID");
 const operation=source.kind==="delta"?fields[38]:null;
 if(source.kind==="delta"&&!["I","U","D"].includes(operation??""))throw Error("DELTA_OPERATION_INVALID");
 const sale=money(fields[12]),retail=money(fields[13]),salePresent=Boolean(text(fields[12]));
 const stated=money(fields[10]),discountType=text(fields[11])?.toLowerCase();
 const currency=text(fields[25]), availability=text(fields[22])?.toLowerCase()??null;
 const hasDiscount=Boolean(salePresent&&sale!==null&&retail!==null&&sale<retail);
 const price=evaluateCommercialPrice({currentPrice:salePresent?sale:retail,previousPrice:salePresent?retail:null,currency,
  discountPercent:discountType==="percentage"?stated:null});
 const priceIssues:string[]=[];
 if(retail===null||retail<=0)priceIssues.push("RETAIL_REQUIRED");
 if(text(fields[10])!==null&&stated===null)priceIssues.push("DISCOUNT_INVALID");
 if(stated!==null&&stated>0&&(!hasDiscount||!["amount","percentage"].includes(discountType??"")))priceIssues.push("DISCOUNT_UNPROVEN");
 if(hasDiscount&&discountType==="amount"&&stated!==null&&Math.abs(retail!-sale!-stated)>.011)priceIssues.push("DISCOUNT_AMOUNT_CONFLICT");
 if(text(fields[14])||text(fields[15]))priceIssues.push("VALIDITY_DATE_REQUIRES_VERIFIED_LOCALE");
 const affiliateUrl=text(fields[5]),imageUrl=text(fields[6]),gtin=text(fields[23]);
 const apparel=fields[24]==="60";
 const attributes={classId:text(fields[24]),productType:apparel?text(fields[29]):null,
  sizeRaw:apparel?text(fields[30]):null,sizeSystem:apparel?"SOURCE_US_DECLARED":null,
  color:apparel?text(fields[32]):null,gender:apparel?text(fields[33]):null,
  style:apparel?text(fields[34]):null,age:apparel?text(fields[35]):null};
 // Preserve exact network identity; never fabricate an AWIN id or a cross-store master.
 const identityKey=hash(JSON.stringify(["rakuten",source.mid,source.sid,id,sku]));
 return {provider:"rakuten" as const,source,operation,identityKey,sku,externalProductId:id,name,brand,category,
  secondaryCategory:text(fields[4]),description:text(fields[9]),shortDescription:text(fields[8]),
  mpn:text(fields[19]),gtin,validGtin:gtin&&isValidAwinGtin(gtin)?gtin:null,attributes,
  availability,currency,price,priceIssues,affiliateUrl,affiliateStructure:inspectTracking(affiliateUrl,source.mid),affiliateVerified:false as const,
  imageUrl,imageAvailable:Boolean(https(imageUrl)),contentHash:hash(JSON.stringify(fields))};
}
export type RakutenRecord=ReturnType<typeof normalizeRakuten>;
export function assessRakuten(record:RakutenRecord){
 const b=findSelectedBrandFromField(record.brand);
 if(!b)return {decision:"EXCLUDED" as const,reason:"BRAND_OUTSIDE_POLICY",brand:null,modelDocumented:false};
 const taxonomy=classifyProductTaxonomy({merchantCategory:record.category,categoryPath:record.secondaryCategory,
  productType:record.attributes.productType,name:record.name,description:record.shortDescription??record.description,brand:record.brand,
  attributes:record.attributes.style??""});
 const v3=discoverV3({name:record.name,brand:record.brand,merchant:"Rakuten",universe:taxonomy.universe,style:taxonomy.style,activities:taxonomy.activities,colors:record.attributes.color?[record.attributes.color]:[]});
 const result=classifyCatalogEligibility(taxonomy,{priceState:record.priceIssues.length?"REVIEW_REQUIRED":record.price.status,
  promotionConfirmed:record.price.status==="PROMOTION_CONFIRMED",validCurrentPrice:record.price.status!=="REVIEW_REQUIRED",
  validOldPrice:record.price.status==="PROMOTION_CONFIRMED",discountConsistent:record.price.status==="PROMOTION_CONFIRMED",
  imageAvailable:record.imageAvailable,brandAvailable:true,affiliateAvailable:record.affiliateStructure.structureValid,
  inStock:record.availability==="in-stock",identitySufficient:Boolean(record.sku)});
 const modelDocumented=Boolean(v3.reviewedModel);
 const reason=result.status==="OUT_OF_SCOPE_CONFIRMED"||v3.decision==="EXCLUDED"?"OUTSIDE_SPORT_FOOTWEAR":
  normalizeBrandPolicyName(record.category)==="casual"?"CASUAL_CATEGORY_REVIEW":
  record.operation==="D"?"DELTA_DELETE_REVIEW":
  record.priceIssues.length?record.priceIssues[0]:
  !record.affiliateStructure.structureValid?record.affiliateStructure.reason:
  result.status!=="IN_SCOPE_CONFIRMED"?result.reasons[0]:
  v3.decision!=="ELIGIBLE"||v3.brandEvidence!=="APPROVED_SOURCE_BRAND"?v3.reason:null;
 return {decision:reason==="OUTSIDE_SPORT_FOOTWEAR"?"EXCLUDED" as const:reason?"REVIEW" as const:"CANDIDATE" as const,reason:reason??"SPORT_FOOTWEAR_CANDIDATE",brand:b.canonical,modelDocumented};
}
export async function auditRakutenFile(path:string,expectedMid:string,expectedSid:string,progress?:(rows:number)=>void,onCandidate?:(record:RakutenRecord)=>void,onRecord?:(record:RakutenRecord,decision:ReturnType<typeof assessRakuten>)=>void){
 const source=sourceFromFilename(path);
 if(source.mid!==expectedMid||source.sid!==expectedSid)throw Error("RAKUTEN_SOURCE_MISMATCH");
 let header:string[]|null=null,declared:number|null=null,total=0,parsed=0,invalid=0,quoteRecoveryCandidates=0,rawBytes=0,compressedBytes=0;
 const sha=createHash("sha256");
 const counts={CANDIDATE:0,REVIEW:0,EXCLUDED:0};
 const reasons:Record<string,number>=Object.create(null),brands:Record<string,number>=Object.create(null),priceStates:Record<string,number>=Object.create(null),operations:Record<string,number>=Object.create(null);
 let documented=0,validGtins=0,structuredSizes=0,duplicateCandidateIdentities=0;
 const ids=new Set<string>();
 const accounts=new Set<string>();
 const trackingReasons:Record<string,number>=Object.create(null),offerPrefixes:Record<string,number>=Object.create(null),destinationTypes:Record<string,number>=Object.create(null),quoteFields:Record<string,number>=Object.create(null);
 let trackingStructureValid=0;
 const limitedAdd=(obj:Record<string,number>,key:string)=>{if(Object.keys(obj).length>=30&&!(key in obj))key="OTHER";add(obj,key);};
 const add=(obj:Record<string,number>,key:string)=>{obj[key]=(obj[key]??0)+1;};
 function line(raw:Buffer){
  if(raw.length>MAX_LINE)throw Error("RAKUTEN_LINE_LIMIT");
  let value:string;
  try{value=new TextDecoder("utf-8",{fatal:true}).decode(raw).replace(/\r$/,"");}catch{throw Error("RAKUTEN_ENCODING_INVALID");}
  if(!value.trim())return;
  if(declared!==null)throw Error("RAKUTEN_DATA_AFTER_TRAILER");
  if(!header){
   header=parsePipe(value);
   if(header.length!==4||header[0]!=="HDR"||header[1]!==source.mid||!header[2]||!header[3])throw Error("RAKUTEN_HEADER_INVALID");
   return;
  }
  if(value.startsWith("TRL|")){
   const row=parsePipe(value);if(row.length!==2||!/^\d{1,7}$/.test(row[1]))throw Error("RAKUTEN_TRAILER_INVALID");
   declared=Number(row[1]);return;
  }
  if(value.startsWith("HDR|"))throw Error("RAKUTEN_DUPLICATE_HEADER");
  if(++total>MAX_ROWS)throw Error("RAKUTEN_ROW_LIMIT");
  if(total%100000===0)progress?.(total);
  let fields:string[];
  try{fields=parsePipe(value);}catch{
   // A literal split can help diagnose the 4,184 quote errors. Never admit
   // a record recovered by a heuristic without independently verified fields.
   const literal=value.split("|");
   if(literal.length===(source.kind==="delta"?39:38)){
    quoteRecoveryCandidates++;
    for(let i=0;i<literal.length;i++){try{parsePipe(literal[i]);}catch{add(quoteFields,String(i+1));}}
   }
   invalid++;add(reasons,"QUOTE_INVALID");return;
  }
  let record:RakutenRecord;
  try{record=normalizeRakuten(fields,source);}catch(e){invalid++;add(reasons,e instanceof Error&&["FIELD_COUNT","REQUIRED_IDENTITY","PRODUCT_ID_INVALID","DELTA_OPERATION_INVALID"].includes(e.message)?e.message:"NORMALIZATION_INVALID");return;}
  parsed++;if(record.operation)add(operations,record.operation);
  const link=record.affiliateStructure;
  if(link.structureValid)trackingStructureValid++;
  if(link.accountFingerprint&&accounts.size<101)accounts.add(link.accountFingerprint);
  add(trackingReasons,link.reason);limitedAdd(offerPrefixes,link.offerPrefix);
  add(destinationTypes,link.destination+":"+link.scheme+":"+link.type+":"+link.idShape);
  const result=assessRakuten(record);
  onRecord?.(record,result);
  add(counts,result.decision);add(reasons,result.reason);
  if(result.brand)add(brands,result.brand);
  add(priceStates,record.priceIssues.length?"REVIEW_REQUIRED":record.price.status);
  if(record.validGtin)validGtins++;if(record.attributes.sizeRaw)structuredSizes++;
  if(result.modelDocumented)documented++;
  if(result.decision==="CANDIDATE"){if(ids.has(record.identityKey))duplicateCandidateIdentities++;else {ids.add(record.identityKey);onCandidate?.(record);}}
 }
 // Node pipeline may surface AbortError during async iterator cleanup instead of
 // the validation error thrown in the sink. Preserve the first sink failure.
 let sinkError:unknown;
 try{await pipeline(createReadStream(path),new Transform({transform(chunk:Buffer,_enc,cb){
  compressedBytes+=chunk.length;if(compressedBytes>MAX_GZIP)return cb(Error("RAKUTEN_COMPRESSED_LIMIT"));sha.update(chunk);cb(null,chunk);
 }}),createGunzip(),async(sourceStream)=>{
  try{
  let pending=Buffer.alloc(0);
  for await(const part of sourceStream){
   const chunk=Buffer.isBuffer(part)?part:Buffer.from(part);
   rawBytes+=chunk.length;if(rawBytes>MAX_RAW)throw Error("RAKUTEN_UNCOMPRESSED_LIMIT");
   let start=0;
   for(let i=0;i<chunk.length;i++){if(chunk[i]!==10)continue;
    line(pending.length?Buffer.concat([pending,chunk.subarray(start,i)]):chunk.subarray(start,i));pending=Buffer.alloc(0);start=i+1;}
   pending=Buffer.concat([pending,chunk.subarray(start)]);
   if(pending.length>MAX_LINE)throw Error("RAKUTEN_LINE_LIMIT");
  }
  if(pending.length)line(pending);
  }catch(error){sinkError=error;throw error;}
 });}catch(error){throw sinkError??error;}
 if(header===null||declared===null||total!==declared||total!==parsed+invalid||parsed!==counts.CANDIDATE+counts.REVIEW+counts.EXCLUDED)throw Error("RAKUTEN_COUNT_MISMATCH");
 const h=header as string[];
 return {adapterVersion:RAKUTEN_ADAPTER_VERSION,compilerVersion:COMPILER_V3_VERSION,mode:"READ_ONLY_AUDIT",
  source,sourceTimestampLiteral:h[3],compressedSha256:sha.digest("hex"),compressedBytes,rawBytes,declared,total,parsed,invalid,quoteRecoveryCandidates,counts,reasons,brands,priceStates,operations,documented,validGtins,structuredSizes,duplicateCandidateIdentities,distinctCandidateIdentities:ids.size,
  quoteFields,tracking:{structureValid:trackingStructureValid,reasons:trackingReasons,offerPrefixes,destinationTypes,distinctAccountIds:accounts.size,accountVerified:false,redirectVerified:false,commissionVerified:false},
  catalogWrites:0,published:0,masterMergeAllowed:false,deltaApplyAllowed:false,publicationAllowed:false};
}
