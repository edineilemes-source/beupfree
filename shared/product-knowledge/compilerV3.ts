import {evaluateSelectedBrand,normalizeBrandPolicyName} from "./brand-policy";
import {sportLabelsFromActivities,sportFromLegacyTitle,SPORT_FILTER_OPTIONS,type SportFilterLabel} from "./sports-taxonomy";
import {compileProductName} from "./compiler";
import {compileProductNameV2} from "./compilerV2";
import {findReviewedModelV3,findReviewedCasualV3,requiresFamilyReviewV3} from "./reviewedModelsV3";

export const COMPILER_V3_VERSION="uppulse-sports-discovery-v3.9-20261229";
export type V3Input={name:string;brand:string|null;merchant:string;universe:string;style:string;activities:string[];sizes?:string[];colors?:string[];titleSizes?:string[];titleColors?:string[]};
const fold=normalizeBrandPolicyName;
const normalized=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const nonFootwear=/\b(?:kit|packs?|camisas?|camisetas?|bolas?|raquetes?|meias?|bermudas?|mochilas?|bolsas?|bones?|sandalias?|chinelos?|sapatenis|sapato social|mocassins?)\b/;
const nonFootwearPrefix=/^(?:(?:infantil|juvenil|adulto|masculino|feminino|unissex|bebe)\s+)*(?:kit|packs?|camisas?|camisetas?|calcas?|calcao|calcoes|cuecas?|meias?|meiao|meioes|bermudas?|shorts?|regatas?|croppeds?|jaquetas?|moletom|moletons|blusas?|polos?|tops?|bodys?|bodies|macacao|macacoes|bandeiras?|agasalhos?|conjuntos?|mochilas?|malas?|bolsas?|bones?|buckets?|oculos|luvas?|caneleiras?|munhequeiras?|bolas?|raquetes?|chinelos?|sandalias?|papetes?|sapatenis|mocassins?|mai[oô]s?|sungas?|toucas?|garrafas?|porta chuteiras?)\b/;
const casual=/\b(?:casual|lifestyle|sportswear|streetwear|dia a dia|urbano)\b/;
const heritage=/\b(?:air force 1|court vision|court borough|dunk low|dunk high|japan s|superstar|hoops classic|gamma force|ebernon|caven 2 0|rebound v6|chuck taylor all star)\b/;
const stop=new Set("tenis sneakers sneaker calcado calcados chuteira chuteiras masculino masculina feminino feminina unissex unisex adulto infantil juvenil kids bebe corrida running caminhada walking treino training academia fitness basquete basketball futebol campo society futsal salao quadra tennis volei volleyball trilha trail skate aventura outdoor esporte esportivo esportiva performance para de do da e com sem leve confortavel original novo nova cor tamanho tam numero branco branca preto preta azul cinza verde vermelho bordo violeta cobre vermelha rosa amarelo amarela laranja marrom bege roxo roxa lilas grafite marinho prata dourado dourada off white incolor menino menina meninos meninas vinho rose turquesa grey gray black blue red pink green yellow orange brown chalk escuro clara claro escura agua".split(" "));
function sportEvidence(input:V3Input):SportFilterLabel[]{
 const title=fold(input.name), codes=input.activities.map(x=>x.toUpperCase());
 const explicit=sportFromLegacyTitle(input.name);
 const surface:SportFilterLabel[]=[];
 if(/\b(?:society|tf)\b/.test(title))surface.push("Futebol Society");
 if(/\b(?:futsal|ic|salao)\b/.test(title))surface.push("Futebol de Salão (Futsal)");
 if(/\b(?:campo|fg|mg|ag|sg)\b/.test(title)&&/\bchuteiras?\b/.test(title))surface.push("Futebol de Campo");
 if(surface.length>1)return [];
 const sports=sportLabelsFromActivities(codes.filter(c=>!["FOOTBALL","SOCCER"].includes(c)));
 if(codes.includes("TENNIS_COURT"))sports.push("Tennis");
 if(surface.length){
  const football=sports.filter(s=>s.startsWith("Futebol"));
  if(football.some(s=>s!==surface[0]))return [];
  sports.push(surface[0]);
 }else if(explicit)sports.push(explicit);
 return SPORT_FILTER_OPTIONS.filter(x=>sports.includes(x));
}
function extractModelV3(input:V3Input,brand:string):string|null{
 // Retain the exact model expression including decimal/roman/version suffixes.
 // Drop only explicit metadata, recognized colors and a terminal size corroborated by projection.
 // Normalize ordinal size markers before NFKD turns Nº into "no". Strip only
 // explicitly labelled Brazilian shoe sizes, including half sizes, never a model number.
 const marked=input.name.replace(/\bn[º°]\s*/gi," numero ").replace(/\b(?:nro|num)\.?\s*(?=[:\d])/gi," numero ");
 const titleWithoutExplicitSize=normalized(marked).replace(/\b(?:tamanho|tam\.?|numero)\s*[:.-]?\s*(?:1[6-9]|[2-4]\d|5[0-5])(?:[.,]5)?(?:\s*br)?(?=$|[^a-z0-9.,])/g," ").replace(/\b(?:1[5-9]|[2-4]\d|5[0-5])(?:[.,]5)?\s*br\s*$/,"").replace(/\b(?:liso|lisa|estampado|estampada|geometrico|geometrica)\s*$/,"");
 let words:string[]=titleWithoutExplicitSize.match(/[a-z0-9]+(?:[.-][a-z0-9]+)*/g)??[];
 const alias=fold(input.brand??brand).split(" ").filter(Boolean);
 for(let i=0;alias.length&&i<=words.length-alias.length;i++)if(alias.every((x,j)=>fold(words[i+j])===x)){words.splice(i,alias.length);i--;}
 const sizes=new Set((input.titleSizes??input.sizes??[]).map(x=>String(Number(x))));
 // Structured colour values are merchant metadata, not a global stopword list.
 // "Carbon" may be a colour field AND a meaningful model token (Racer Carbon 3).
 const colorPhrases=(input.titleColors??input.colors??[]).map(x=>fold(x).split(" ").filter(t=>t&&!stop.has(t))).filter(x=>x.length>0).sort((a,b)=>b.length-a.length);
 const isKnown=()=>Boolean(findReviewedModelV3(brand,words.join(" "))||findReviewedCasualV3(brand,words.join(" ")));
 const stripTrailingColor=()=>{
  if(isKnown())return;
  for(const phrase of colorPhrases){
   if(fold(words.join(" ")).endsWith(" "+phrase.join(" "))){
    for(let n=1;n<words.length;n++){
     if(fold(words.slice(-n).join(" "))===phrase.join(" ")){words.splice(-n);return;}
    }
   }
  }
 };
 
 words=words.filter((w,i,a)=>!(/^\d{2}$/.test(w)&&["tamanho","tam","numero"].includes(a[i-1]??"")));
 words=words.filter(w=>!stop.has(w)&&w!=="off-white"&&!(w.includes("-")&&w.split("-").every(t=>stop.has(t))));
 stripTrailingColor();
 if(brand==="Adidas")words=words.map(w=>w.replace(/^(sl|rc)(\d+)$/,"$1 $2")).flatMap(w=>w.split(" "));
 // A numeric suffix is not necessarily a shoe size. Preserve a lone
 // generation (Pegasus 40, Gel Nimbus 26, 1080), even if it equals an
 // offer's size. A second number after a complete model can be stripped
 // when corroborated by size metadata or by exact reviewed model + color.
 const last=words.at(-1)??"";
 const preceding=words.slice(0,-1);
 const complete=preceding.some(w=>/\d/.test(w)||/^(?:ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xxi)$/.test(w));
 const knownPrefix=Boolean(findReviewedModelV3(brand,preceding.join(" ")));
 const raw=normalized(input.name);
 const suffix=/^\d{2}(?:[.,]5)?$/.test(last)?raw.match(new RegExp("(?:^|[^a-z0-9])"+last+"(?:\\s+|\\s*[-–—]\\s*)([^0-9]+)$")):null;
 const confirmedColors=(input.titleColors??input.colors??[]).map(fold).filter(Boolean);
 const colorAfter=Boolean(suffix&&confirmedColors.some(color=>fold(suffix[1])===color));
 if(words.length>1&&/^(?:1[6-9]|[2-4]\d|5[0-5])(?:[.,]5)?$/.test(last)&&!isKnown()&&
   ((complete||knownPrefix)&&sizes.has(String(Number(last.replace(",","."))))||knownPrefix&&complete&&(colorAfter||brand==="Olympikus"&&/^Olympikus(?: BR)?$/i.test(input.merchant))))words.pop();
 stripTrailingColor();
 // Do not silently delete alphanumeric model tokens: 1080V13 is not a SKU.
 words=words.map(w=>w.replace(/^(\d{3,4})v(\d+)$/,"$1 v$2")).flatMap(w=>w.split(" "));
 if(brand==="Asics")words=words.flatMap(w=>w.startsWith("gel-")?w.split("-"):[w]);
 if(!words.length||words.length>10||!words.some(w=>/[a-z]/.test(w))&&words.length!==1)return null;
 const title=words.map(w=>/^(?:sl|rc|ii|iii|iv|vi|vii|viii|ix|xi|xii|xxi|fg|mg|ag|sg|tf|ic|in|ll|rx|jr|kr\d+|v\d+)$/.test(w)?w.toUpperCase():w.replace(/^[a-z]/,c=>c.toUpperCase())).join(" ");
 if(/^\d{2}$/.test(title))return null;
 return title;
}
export function evaluateV3(input:V3Input){
 const name=fold(input.name);
 const brand=evaluateSelectedBrand({sourceBrand:input.brand,productTitle:input.name});
 const result=(decision:"ELIGIBLE"|"EXCLUDED"|"REVIEW",reason:string,sports:SportFilterLabel[]=[])=>({decision,reason,brand:brand.brand,sports});
 if(nonFootwearPrefix.test(name))return result("EXCLUDED","NON_SPORT_SHOE_OR_KIT");
 if(input.universe==="NON_SNEAKER")return result("EXCLUDED","NON_SNEAKER");
 if(brand.status==="NOT_SELECTED")return result("EXCLUDED","BRAND_NOT_SELECTED");
 if(nonFootwear.test(name))return result("EXCLUDED","NON_SPORT_SHOE_OR_KIT");
 // Never override a conflicting or unselected structured brand.
 if(brand.status!=="SELECTED"&&brand.reason!=="TITLE_ONLY_REQUIRES_REVIEW")return result("REVIEW",brand.reason);
 const expression=brand.brand?extractModelV3(input,brand.brand):null;
 const known=brand.brand?findReviewedModelV3(brand.brand,expression):undefined;
 const negative=brand.brand?findReviewedCasualV3(brand.brand,expression):undefined;
 const explicitShoe=/\b(?:tenis|sneakers?|chuteiras?)\b/.test(name);
 if(negative&&explicitShoe)return result("EXCLUDED","MANUFACTURER_CASUAL_EVIDENCE");
 if(brand.brand&&requiresFamilyReviewV3(brand.brand,expression))return result("REVIEW","HERITAGE_MODEL_REQUIRES_EVIDENCE");
 // Exact model evidence plus an unambiguous title brand can support learning
 // without inventing a structured source-brand value. No publication allowed.
 const sports=sportEvidence(input);
 if(brand.reason==="TITLE_ONLY_REQUIRES_REVIEW"){
  if(known&&explicitShoe&&!casual.test(name)&&!heritage.test(name))
   return result("ELIGIBLE","MANUFACTURER_MODEL_EVIDENCE",[...known.sports]);
  return result("REVIEW",brand.reason);
 }
 if(input.universe!=="SNEAKER_CONFIRMED"&&!/\bchuteiras?\b/.test(name)&&!(known&&explicitShoe))return result("REVIEW","FOOTWEAR_UNCERTAIN");
 if(heritage.test(name)||heritage.test(fold(expression??""))||brand.brand==="Reebok"&&/\bclassic\b/.test(name))return result("REVIEW","HERITAGE_MODEL_REQUIRES_EVIDENCE",sports);
 if(casual.test(name))return result(sports.length?"REVIEW":"EXCLUDED",sports.length?"CASUAL_SPORT_CONFLICT":"CASUAL_ONLY",sports);
 if(known)return result("ELIGIBLE","MANUFACTURER_MODEL_EVIDENCE",[...known.sports]);
 if(input.style==="LIFESTYLE"||input.style==="SPORTSWEAR"){
  if(!sports.length)return result("EXCLUDED","CASUAL_ONLY");
  return result("REVIEW","CASUAL_SPORT_CONFLICT",sports);
 }
 if(!sports.length)return result("REVIEW","SPORT_NOT_CONFIRMED");
 if(input.style!=="PERFORMANCE"&&input.style!=="HYBRID"&&!sportFromLegacyTitle(input.name)&&!/\bchuteiras?\b/.test(name))return result("REVIEW","PURPOSE_NOT_CONFIRMED",sports);
 return result("ELIGIBLE","SPORT_EVIDENCE",sports);
}
// Discovery is deliberately a hypothesis, never a canonical Master key.
export function discoverV3(input:V3Input){
 const gate=evaluateV3(input);
 const v1=compileProductName(input.name,input.brand),v2=compileProductNameV2(input.name,input.brand);
 const base={...gate,brandEvidence:evaluateSelectedBrand({sourceBrand:input.brand,productTitle:input.name}).reason,v1Label:v1.canonicalName,v2Label:v2.decision==="PROPOSE_LABEL_ONLY"?v2.canonicalName:null,original:input.name,merchant:input.merchant,proposal:null as string|null,reviewedModel:null as ReturnType<typeof findReviewedModelV3>|null,proposalKind:"NONE" as "NONE"|"TITLE_HYPOTHESIS"|"REVIEWED_SEED",masterMergeAllowed:false as const,publishAllowed:false as const};
 if(gate.decision!=="ELIGIBLE"||!gate.brand)return base;
 const title=extractModelV3(input,gate.brand);
 if(!title)return base;
 const reviewed=findReviewedModelV3(gate.brand,title);
 if(reviewed&&gate.reason==="MANUFACTURER_MODEL_EVIDENCE")return {...base,proposal:reviewed.canonicalName,proposalKind:"REVIEWED_SEED" as const,reviewedModel:reviewed};
 const surface=gate.sports.filter(s=>s.startsWith("Futebol"));
 return {...base,proposal:gate.brand+" "+title+(surface.length===1?" · "+surface[0]:""),proposalKind:"TITLE_HYPOTHESIS" as const};
}

// An expression from an unresolved shoe is a research lead, never a proposed identity.
export function reviewExpressionV3(input:V3Input,gate:ReturnType<typeof evaluateV3>):string|null{
 if(gate.decision!=="REVIEW"||!gate.brand||gate.reason==="SOURCE_BRAND_TITLE_CONFLICT")return null;
 if(!/\b(?:tenis|sneakers?|chuteiras?)\b/.test(fold(input.name)))return null;
 const expression=extractModelV3(input,gate.brand);
 return expression?gate.brand+" "+expression:null;
}
