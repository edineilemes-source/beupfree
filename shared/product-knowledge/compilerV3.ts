import {evaluateSelectedBrand,normalizeBrandPolicyName} from "./brand-policy";
import {sportLabelsFromActivities,sportFromLegacyTitle,SPORT_FILTER_OPTIONS,type SportFilterLabel} from "./sports-taxonomy";
import {compileProductName} from "./compiler";
import {compileProductNameV2} from "./compilerV2";

export const COMPILER_V3_VERSION="uppulse-sports-discovery-v3.1-20261202";
export type V3Input={name:string;brand:string|null;merchant:string;universe:string;style:string;activities:string[];sizes?:string[];colors?:string[]};
const fold=normalizeBrandPolicyName;
const normalized=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const nonFootwear=/\b(?:kit|packs?|camisas?|camisetas?|bolas?|raquetes?|meias?|bermudas?|mochilas?|bolsas?|bones?|sandalias?|chinelos?|sapatenis|sapato social|mocassins?)\b/;
const casual=/\b(?:casual|lifestyle|sportswear|streetwear|dia a dia|urbano)\b/;
const heritage=/\b(?:air force 1|court vision|court borough|dunk low|dunk high|japan s|superstar|hoops classic|gamma force|ebernon|caven 2 0|rebound v6|chuck taylor all star)\b/;
const stop=new Set("tenis sneakers sneaker calcado calcados chuteira chuteiras masculino masculina feminino feminina unissex unisex adulto infantil juvenil kids bebe corrida running caminhada walking treino training academia fitness basquete basketball futebol campo society futsal salao quadra tennis volei volleyball trilha trail skate aventura outdoor esporte esportivo esportiva performance para de do da e com sem leve confortavel original novo nova cor tamanho tam numero branco branca preto preta azul cinza verde vermelho vermelha rosa amarelo amarela laranja marrom bege roxo roxa lilas grafite marinho prata dourado dourada off white incolor menino menina meninos meninas vinho rose turquesa grey gray black blue red pink green yellow orange brown chalk escuro clara claro escura agua".split(" "));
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
export function evaluateV3(input:V3Input){
 const name=fold(input.name);
 const brand=evaluateSelectedBrand({sourceBrand:input.brand,productTitle:input.name});
 const result=(decision:"ELIGIBLE"|"EXCLUDED"|"REVIEW",reason:string,sports:SportFilterLabel[]=[])=>({decision,reason,brand:brand.brand,sports});
 if(brand.status==="NOT_SELECTED")return result("EXCLUDED","BRAND_NOT_SELECTED");
 if(brand.status!=="SELECTED")return result("REVIEW","BRAND_UNCERTAIN");
 if(nonFootwear.test(name))return result("EXCLUDED","NON_SPORT_SHOE_OR_KIT");
 if(input.universe==="NON_SNEAKER")return result("EXCLUDED","NON_SNEAKER");
 if(input.universe!=="SNEAKER_CONFIRMED"&&!/\bchuteiras?\b/.test(name))return result("REVIEW","FOOTWEAR_UNCERTAIN");
 const sports=sportEvidence(input);
 if(heritage.test(name))return result("REVIEW","HERITAGE_MODEL_REQUIRES_EVIDENCE",sports);
 if(input.style==="LIFESTYLE"||input.style==="SPORTSWEAR"){
  if(!sports.length)return result("EXCLUDED","CASUAL_ONLY");
  return result("REVIEW","CASUAL_SPORT_CONFLICT",sports);
 }
 if(casual.test(name))return result(sports.length?"REVIEW":"EXCLUDED",sports.length?"CASUAL_SPORT_CONFLICT":"CASUAL_ONLY",sports);
 if(!sports.length)return result("REVIEW","SPORT_NOT_CONFIRMED");
 if(input.style!=="PERFORMANCE"&&input.style!=="HYBRID"&&!sportFromLegacyTitle(input.name)&&!/\bchuteiras?\b/.test(name))return result("REVIEW","PURPOSE_NOT_CONFIRMED",sports);
 return result("ELIGIBLE","SPORT_EVIDENCE",sports);
}
// Discovery is deliberately a hypothesis, never a canonical Master key.
export function discoverV3(input:V3Input){
 const gate=evaluateV3(input);
 const v1=compileProductName(input.name,input.brand),v2=compileProductNameV2(input.name,input.brand);
 const base={...gate,v1Label:v1.canonicalName,v2Label:v2.decision==="PROPOSE_LABEL_ONLY"?v2.canonicalName:null,original:input.name,merchant:input.merchant,proposal:null as string|null,proposalKind:"NONE" as "NONE"|"TITLE_HYPOTHESIS"|"REVIEWED_SEED",masterMergeAllowed:false as const,publishAllowed:false as const};
 if(gate.decision!=="ELIGIBLE"||!gate.brand)return base;
 // Retain the exact model expression including decimal/roman/version suffixes.
 // Drop only explicit metadata, recognized colors and a terminal size corroborated by projection.
 let words:string[]=normalized(input.name).match(/[a-z0-9]+(?:[.-][a-z0-9]+)*/g)??[];
 const alias=fold(input.brand??gate.brand).split(" ");
 for(let i=0;i<=words.length-alias.length;i++)if(alias.every((x,j)=>fold(words[i+j])===x)){words.splice(i,alias.length);i--;}
 const sizes=new Set((input.sizes??[]).map(x=>String(Number(x))));
 const colors=new Set((input.colors??[]).flatMap(x=>fold(x).split(" ")));
 
 words=words.filter((w,i,a)=>!(/^\d{2}$/.test(w)&&["tamanho","tam","numero"].includes(a[i-1]??"")));
 words=words.filter(w=>!stop.has(w)&&!colors.has(w)&&w!=="off-white");
 // A bare final size is removable only with structured corroboration or the
 // observed manufacturer title format. Keep a lone model number (e.g. 530).
 const last=words.at(-1)??"";
 if(words.length>1&&/^(?:1[6-9]|[2-4]\d)$/.test(last)&&
   (sizes.has(last)||gate.brand==="Olympikus"&&/^Olympikus(?: BR)?$/i.test(input.merchant))&&
   !(gate.brand==="Asics"&&words.length===2&&/^(?:nimbus|cumulus|kayano)$/.test(words[0])))words.pop();
 // Do not silently delete alphanumeric model tokens: 1080V13 is not a SKU.
 words=words.map(w=>w.replace(/^(\d{3,4})v(\d+)$/,"$1 v$2")).flatMap(w=>w.split(" "));
 if(gate.brand==="Asics")words=words.flatMap(w=>w.startsWith("gel-")?w.split("-"):[w]);
 if(!words.length||words.length>10||!words.some(w=>/[a-z]/.test(w))&&words.length!==1)return base;
 const title=words.map(w=>/^(?:ii|iii|iv|vi|vii|viii|ix|xi|xii|xxi|fg|mg|ag|sg|tf|ic|in|ll|rx|jr|kr\d+|v\d+)$/.test(w)?w.toUpperCase():w.replace(/^[a-z]/,c=>c.toUpperCase())).join(" ");
 if(/^\d{2}$/.test(title))return base;
 const surface=gate.sports.filter(s=>s.startsWith("Futebol"));
 return {...base,proposal:gate.brand+" "+title+(surface.length===1?" · "+surface[0]:""),proposalKind:"TITLE_HYPOTHESIS" as const};
}
