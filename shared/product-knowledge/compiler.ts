import {normalizeAttributeText} from "../attribute-extraction/normalization";
import {COLOR_DICTIONARY} from "../attribute-extraction/dictionaries/colors";
import {colorSelection} from "../colorTaxonomy";
import {BRAND_VOCABULARY,FAMILY_VOCABULARY,PRODUCT_KNOWLEDGE_VERSION} from "./vocabulary";
import {findSelectedBrandFromField} from "./brand-policy";

type Status="CANDIDATE"|"PARTIAL"|"REVIEW"|"UNRECOGNIZED";
export interface CompiledName {
  originalName:string;
  canonicalName:string|null;
  brand:string|null;
  family:string|null;
  generation:string|null;
  modelVersion:string|null;
  size:string|null;
  color:string|null;
  gender:"masculino"|"feminino"|"unissex"|null;
  candidateSignature:string|null;
  status:Status;
  warnings:string[];
  residual:string[];
  vocabularyVersion:string;
}
export interface SearchInterpretation {
  queryText:string;
  compiled:CompiledName;
  filters:{marca?:string;cor?:string;tamanho?:string;genero?:string;priceMax?:number};
}
const normalize=(text:string)=>normalizeAttributeText(text);
const tokenize=(text:string)=>normalize(text).split(" ").filter(Boolean);
const isSize=(s:string)=>/^\d{2}$/.test(s)&&Number(s)>=16&&Number(s)<=48;
const isGeneration=(s:string)=>/^[1-9]\d?$/.test(s);
const genders:Record<string,CompiledName["gender"]>={
 masculino:"masculino",masculina:"masculino",feminino:"feminino",feminina:"feminino",
 unissex:"unissex",unisex:"unissex"
};
type ParseState={tokens:string[];used:Set<number>;warnings:string[]};
function matchAt(s:ParseState,parts:string[],index:number){
 return parts.every((v,i)=>s.tokens[index+i]===v&&!s.used.has(index+i));
}
function consume(s:ParseState,index:number,count:number){
 for(let i=index;i<index+count;i++)s.used.add(i);
}
function locate(s:ParseState,parts:string[],after=0):number {
 for(let i=after;i<=s.tokens.length-parts.length;i++)if(matchAt(s,parts,i))return i;
 return -1;
}
function extractFromTokens(raw:string,sourceBrand?:string|null){
 const s:ParseState={tokens:tokenize(raw),used:new Set(),warnings:[]};
 const titleBrands=BRAND_VOCABULARY.filter(b=>b.titleAliases.some(
  alias=>locate(s,tokenize(alias))>=0
 ));
 // The merchant's structured brand has stronger authority than free text.
 // "On", "Six" and "361" are intentionally source-only as bare title tokens.
 const approvedSource=findSelectedBrandFromField(sourceBrand);
 const declared=approvedSource
   ? BRAND_VOCABULARY.find(b=>b.canonical===approvedSource.canonical)??null
   : null;
 if(sourceBrand?.trim()&&!declared)s.warnings.push("SOURCE_BRAND_NOT_SELECTED");
 if(titleBrands.length>1)s.warnings.push("BRAND_CONFLICT_IN_TITLE");
 if(declared&&titleBrands.length&&titleBrands.some(b=>b.canonical!==declared.canonical))
  s.warnings.push("BRAND_CONFLICT_WITH_SOURCE");
 const brand=sourceBrand?.trim()
   ? declared
   : titleBrands.length===1?titleBrands[0]:null;
 if(brand){
  const matched=brand.aliases.map(a=>({tokens:tokenize(a),name:a}))
   .sort((a,b)=>b.tokens.length-a.tokens.length)
   .find(a=>locate(s,a.tokens)>=0);
  if(matched)consume(s,locate(s,matched.tokens),matched.tokens.length);
 }
 let family:null|(typeof FAMILY_VOCABULARY)[number]=null,gen:string|null=null,version:string|null=null;
 if(brand&&!s.warnings.some(w=>w.startsWith("BRAND_CONFLICT"))){
  const matches=FAMILY_VOCABULARY.filter(f=>f.brand===brand.canonical)
   .flatMap(f=>f.aliases.map(a=>({family:f,parts:tokenize(a)})))
   .filter(m=>locate(s,m.parts)>=0)
   .sort((a,b)=>b.parts.length-a.parts.length);
  if(matches.length){
   const chosen=matches[0];family=chosen.family;
   const at=locate(s,chosen.parts);
   consume(s,at,chosen.parts.length);
   const next=at+chosen.parts.length;
   // Only a token directly following the recognized family counts as generation.
   if(isGeneration(s.tokens[next]??"")&&!s.used.has(next)){
    gen=String(Number(s.tokens[next]));consume(s,next,1);
   }
   const choices=family.versions;
   const after=next+(gen?1:0);
   if(choices.some(v=>normalize(v)===s.tokens[after])&&!s.used.has(after)){
    version=choices.find(v=>normalize(v)===s.tokens[after])!;consume(s,after,1);
   }
  }
 }
 let size:string|null=null;
 for(let i=0;i<s.tokens.length-1;i++){
  const label=s.tokens[i];
  if(s.used.has(i)||!["tamanho","tam","numero","num","size"].includes(label))continue;
  const next=s.tokens[i+1];
  if(isSize(next)&&!s.used.has(i+1)){size=next;consume(s,i,2);break}
 }
 // "40 BR" is an explicit sizing convention; never assume every bare integer is size.
 if(!size)for(let i=0;i<s.tokens.length-1;i++){
  if(!s.used.has(i)&&!s.used.has(i+1)&&isSize(s.tokens[i])&&s.tokens[i+1]==="br"){
   size=s.tokens[i];consume(s,i,2);break;
  }
 }
 // Conversational shorthand is accepted only AFTER a known, complete model.
 if(!size&&brand&&family&&gen){
  const last=s.tokens.length-1;
  if(last>=0&&!s.used.has(last)&&isSize(s.tokens[last])){
   size=s.tokens[last];consume(s,last,1);
  }
 }
 let gender:CompiledName["gender"]=null;
 for(let i=0;i<s.tokens.length;i++)if(!s.used.has(i)&&genders[s.tokens[i]]){
  const found=genders[s.tokens[i]];
  if(gender&&gender!==found)s.warnings.push("GENDER_CONFLICT");
  gender=found;consume(s,i,1);
 }
 // Reuse existing checked color vocabulary. Color words are consumed only at
 // the end of a name/query or following a recognized family, not inside model names.
 const aliases=COLOR_DICTIONARY.flatMap(c=>c.aliases.map(alias=>({label:c.label,
  parts:tokenize(alias)}))).sort((a,b)=>b.parts.length-a.parts.length);
 let color:string|null=null;
 for(const a of aliases){
  const i=locate(s,a.parts);
  if(i<0)continue;
  const appearsAfterModel=Boolean(family)&&i>0;
  const suffix=s.tokens.slice(i+a.parts.length).every((_,offset)=>
   s.used.has(i+a.parts.length+offset));
  if(!appearsAfterModel&&!suffix)continue;
  const id=colorSelection(normalize(a.label));
  if(!id||color){if(color&&color!==id)s.warnings.push("MULTIPLE_COLORS");continue}
  color=id;consume(s,i,a.parts.length);
 }
 const canonicalName=brand&&family&&!s.warnings.some(w=>w.startsWith("BRAND_CONFLICT"))
  ? [brand.canonical,family.canonical,gen,version].filter(Boolean).join(" "):null;
 const status:Status=s.warnings.length?"REVIEW":!canonicalName?"UNRECOGNIZED":gen?"CANDIDATE":"PARTIAL";
 const candidateSignature=canonicalName&&gen&&s.warnings.length===0
  ? normalize([brand!.canonical,family!.canonical,gen,version].filter(Boolean).join(" ")):null;
 return {s,canonicalName,brand:brand?.canonical??null,family:family?.canonical??null,
  generation:gen,modelVersion:version,size,color,gender,status,candidateSignature};
}
/** Never writes IDs or changes the historical Master. Returns a proposed identity. */
export function compileProductName(name:string,sourceBrand?:string|null):CompiledName{
 const out=extractFromTokens(name,sourceBrand);
 const {s,...rest}=out;
 return {originalName:name,...rest,warnings:s.warnings,
  residual:s.tokens.filter((_,i)=>!s.used.has(i)),vocabularyVersion:PRODUCT_KNOWLEDGE_VERSION};
}
/** Same vocabulary for the consumer query; merchant name never becomes a hidden filter. */
export function interpretProductSearch(text:string):SearchInterpretation {
 // Cap complexity and never interpret partial/unknown strings as confirmed IDs.
 const clean=text.trim().slice(0,250);
 const out=extractFromTokens(clean);
 const {s,...attrs}=out;
 let priceMax:number|undefined;
 const normalized=normalize(clean);
 const price=normalized.match(/\b(?:ate|abaixo de|menos de)\s+(?:r\s*)?(\d{2,6})(?:\s+reais)?\b/);
 if(price){
  const n=Number(price[1]);
  if(n>0&&n<=100000){
   priceMax=n;
   const priceTokens=tokenize(price[0]);
   const start=locate(s,priceTokens);
   if(start>=0)consume(s,start,priceTokens.length);
  }
 }
 // Remove only generic leading product words when an exact family was recognized.
 if(attrs.family)for(let i=0;i<s.tokens.length;i++){
  if(!s.used.has(i)&&["tenis","sneaker","sneakers","calcado"].includes(s.tokens[i]))consume(s,i,1);
 }
 const remainder=s.tokens.filter((_,i)=>!s.used.has(i));
 const model=attrs.family
   ? [attrs.family,attrs.generation,attrs.modelVersion].filter(Boolean).join(" ")
   : "";
 const queryText=[model,...remainder].filter(Boolean).join(" ").trim();
 const compiled:CompiledName={originalName:clean,canonicalName:attrs.canonicalName,
  brand:attrs.brand,family:attrs.family,generation:attrs.generation,modelVersion:attrs.modelVersion,
  size:attrs.size,color:attrs.color,gender:attrs.gender,status:attrs.status,
  candidateSignature:attrs.candidateSignature,warnings:s.warnings,
  residual:remainder,vocabularyVersion:PRODUCT_KNOWLEDGE_VERSION};
 return {queryText,compiled,filters:{
  ...(attrs.brand?{marca:attrs.brand}:{}),
  ...(attrs.color?{cor:attrs.color}:{}),
  ...(attrs.size?{tamanho:attrs.size}:{}),
  ...(attrs.gender?{genero:attrs.gender}:{}),
  ...(priceMax!==undefined?{priceMax}:{})
 }};
}
