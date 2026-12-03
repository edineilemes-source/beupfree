/**
 * UpPulse name compiler V2 — a PROPOSAL engine, never a Master matcher.
 *
 * V1, its current commercial identity rules and the original title are
 * deliberately unchanged. A V2 candidate is NOT an SKU, GTIN, Master
 * membership, inventory confirmation, or authorization to publish.
 */
import {normalizeAttributeText} from "../attribute-extraction/normalization";
import {compileProductName,type CompiledName} from "./compiler";

export const COMPILER_V2_VERSION="uppulse-canonical-proposals-v2.0-20261202" as const;
export type FamilyV2={
  brand:string;
  family:string;
  aliases:readonly string[];
  /** Allowed words directly after a generation, never inferred otherwise. */
  versions?:readonly string[];
};
/** Small reviewed SEED of model expressions; all new output remains proposed.
 * Exact phrase + confirmed brand is required. Never admit generic "gel",
 * "wave", "racer" or ambiguous statistical tokens as a family.
 */
export const V2_FAMILY_VOCABULARY:readonly FamilyV2[]=[
  {brand:"Nike",family:"Precision",aliases:["precision"],versions:["Low","Mid"]},
  {brand:"Nike",family:"Pegasus",aliases:["pegasus"]},
  {brand:"Olympikus",family:"Corre Vento",aliases:["corre vento"]},
  {brand:"Olympikus",family:"Corre Grafeno",aliases:["corre grafeno"]},
  {brand:"Olympikus",family:"Corre Trilha",aliases:["corre trilha"]},
  {brand:"Olympikus",family:"Corre",aliases:["corre"]},
  {brand:"Olympikus",family:"Challenger",aliases:["challenger"]},
  {brand:"Mizuno",family:"Wave Titan",aliases:["wave titan"]},
  {brand:"Mizuno",family:"Wave Rider",aliases:["wave rider"]},
  {brand:"Fila",family:"Racer Curve",aliases:["racer curve"]},
  {brand:"Fila",family:"KR7",aliases:["kr7"]},
  {brand:"Adidas",family:"Duramo Speed",aliases:["duramo speed"]},
  {brand:"Adidas",family:"Advantage",aliases:["advantage"]},
  {brand:"Asics",family:"Gel Nimbus",aliases:["gel nimbus","gel-nimbus"]},
  {brand:"Asics",family:"Gel Cumulus",aliases:["gel cumulus","gel-cumulus"]},
  {brand:"On",family:"Cloudmonster",aliases:["cloudmonster"]},
  {brand:"On",family:"Cloudsurfer",aliases:["cloudsurfer"]},
] as const;

const tokens=(s:string)=>normalizeAttributeText(s).split(" ").filter(Boolean);
const gen=(s:string)=>/^[1-9]\d?$/.test(s);
const size=(s:string)=>/^(?:1[6-9]|[2-4]\d)$/.test(s);
const unsafe=/\b(?:camisa|camiseta|chuteira|kit|bola|meia|bermuda|mochila|bolsa|bone)\b/;
export type CompilerV2Result=CompiledName&{
  compilerVersion:typeof COMPILER_V2_VERSION;
  decision:"PROPOSE_LABEL_ONLY"|"REVIEW_REQUIRED"|"KEEP_SOURCE";
  safeLabel:string;
  /** A display proposal is NEVER sufficient evidence to merge products. */
  masterMergeAllowed:false;
  publishAllowed:false;
  reason:string;
};
type Located={entry:FamilyV2;at:number;length:number};
function findFamily(name:string,brand:string):Located|null{
  const words=tokens(name);
  const candidates:Located[]=[];
  for(const entry of V2_FAMILY_VOCABULARY){
    if(entry.brand!==brand)continue;
    for(const alias of entry.aliases){
      const parts=tokens(alias);
      for(let i=0;i<=words.length-parts.length;i++){
        if(parts.every((p,j)=>p===words[i+j])){
          candidates.push({entry,at:i,length:parts.length});
        }
      }
    }
  }
  candidates.sort((a,b)=>b.length-a.length||a.at-b.at||a.entry.family.localeCompare(b.entry.family));
  return candidates[0]??null;
}

export function compileProductNameV2(name:string,sourceBrand?:string|null):CompilerV2Result{
  const base=compileProductName(name,sourceBrand);
  const initial={...base,compilerVersion:COMPILER_V2_VERSION,masterMergeAllowed:false as const,publishAllowed:false as const};
  const fallback=(reason:string,needsReview=false):CompilerV2Result=>({
    ...initial,
    decision:needsReview?"REVIEW_REQUIRED":"KEEP_SOURCE",
    safeLabel:name,
    reason,
    status:needsReview?"REVIEW":base.status,
    candidateSignature:null,
  });
  if(!name.trim())return fallback("EMPTY_NAME",true);
  if(unsafe.test(tokens(name).join(" ")))return fallback("OUTSIDE_FOOTWEAR_SCOPE",true);
  if(base.warnings.some(w=>w.startsWith("BRAND_CONFLICT")||w==="SOURCE_BRAND_NOT_SELECTED"))
    return fallback("BRAND_PROVENANCE_CONFLICT",true);
  if(!base.brand)return fallback("BRAND_NOT_CONFIRMED",true);
  const match=findFamily(name,base.brand);
  if(!match)return fallback("FAMILY_NOT_IN_REVIEWED_SEED");
  const words=tokens(name);
  const after=match.at+match.length;
  let generation:string|null=null;
  if(gen(words[after]??""))generation=String(Number(words[after]));
  const versions=match.entry.versions??[];
  const atVersion=after+(generation?1:0);
  const version=versions.find(v=>tokens(v).join(" ")===words[atVersion])??null;
  // A structural qualifier between the family and its generation is ambiguous.
  // Do not guess a number elsewhere in the title or reinterpret a variant as a size.
  const remainder=words.slice(after+(generation?1:0)+(version?1:0));
  const guarded=match.entry.family==="Corre"&&
    remainder.some(t=>["vento","grafeno","trilha"].includes(t));
  if(guarded)return fallback("DIFFERENT_CORRE_FAMILY_POSITION",true);
  const canonicalName=[base.brand,match.entry.family,generation,version].filter(Boolean).join(" ");
  const warnings=[...base.warnings];
  // The V1 parser sees shorter families inside compound V2 families. Override
  // only the *label* and the family derived from this exact longest match.
  const result:CompilerV2Result={
    ...initial,canonicalName,brand:base.brand,
    family:match.entry.family,generation,modelVersion:version,
    candidateSignature:null, // no textual signature may identify a Master
    status:generation?"CANDIDATE":"PARTIAL",warnings,
    decision:"PROPOSE_LABEL_ONLY",safeLabel:canonicalName,
    reason:generation?"EXACT_FAMILY_AND_ADJACENT_GENERATION":"EXACT_FAMILY_GENERATION_UNKNOWN",
  };
  // Only a strictly contextual bare trailing size is copied. Otherwise
  // size comes from explicit "tamanho 40" / "40 BR" processed by V1.
  if(!result.size&&generation&&words.length>atVersion&&size(words[words.length-1]??"")&&
    !words.some(w=>["tamanho","numero","tam","size"].includes(w)))
    result.size=words[words.length-1];
  return result;
}
