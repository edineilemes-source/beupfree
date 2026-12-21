import type {ModelIdentity,ModelOffer} from "./modelCards";
import {evaluateV3} from "../../shared/product-knowledge/compilerV3";
type Input={offer:ModelOffer;identity:ModelIdentity;brand:string};
const fold=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const source=(o:ModelOffer)=>JSON.stringify([o.provider,o.merchantKey]);
const product=(o:ModelOffer)=>JSON.stringify([o.provider,o.merchantKey,o.productKey]);
/** Strict title evidence. Only remove confirmed presentation metadata at
 * a boundary. Preserve model generations, punctuation and technical suffixes. */
export function strictModelTitle(o:ModelOffer,brand:string){
 if(!o.gender||!o.ageGroup||o.universe!=="SNEAKER_CONFIRMED"||!["PERFORMANCE","HYBRID"].includes(o.style))return null;
 const b=fold(brand),brandRx=escape(b);
 let name=fold(o.name);
 const prefix=new RegExp("^(?:tenis(?: de (?:corrida|treino|basquete|tenis|volei|trilha))? )?"+brandRx+" +");
 if(!prefix.test(name))return null;
 name=name.replace(prefix,"").replace(new RegExp(" +[-–—] +"+brandRx+"$"),"");
 const color=o.color&&o.colorFamilyIds?.length?fold(o.color):"";
 const gender=fold(o.gender),age=fold(o.ageGroup);
 // A colour is removable only as an explicit delimiter-separated, confirmed field.
 if(color){name=name.replace(new RegExp(" +[-–—] +"+escape(color)+"$"),"");
  name=name.replace(new RegExp("("+gender+"(?: +"+age+")?) +"+escape(color)+"$"),"$1");
 }
 if(o.size!==null)name=name.replace(new RegExp(" +(?:n[º°o]|tamanho|tam\\.?) *"+escape(String(o.size))+"(?: br)?$"),"");
 name=name.replace(new RegExp(" +"+gender+"(?: +"+age+")?$"),"").replace(new RegExp(" +"+age+"(?: +"+gender+")?$"),"").trim();
 if(name.length<4||name.length>80||!/^[a-z0-9][a-z0-9 .-]*$/.test(name)||!/\d/.test(name)||!/\b[a-z]{3,}\b/.test(name))return null;
 // Reject generic/ad copy and any remaining demographic/color label that could
 // indicate an unresolved disagreement. Exact technical tokens such as TR,
 // GTX, Wide, Shield, Clay, V2, EasyOn and model numbers are never stripped.
 if(/\b(?:modelo|original|confortavel|esportivo|esportiva|corrida|academia|casual|masculino|feminino|unissex|unisex|infantil|adulto|juvenil|bebe|kit|lote|sku|tamanho|preto|preta|branco|branca|azul|bege|rosa|verde|cinza|vermelho|amarelo|laranja|roxo|marrom)\b/.test(name))return null;
 const gate=evaluateV3(o);if(gate.decision!=="ELIGIBLE"||gate.brand!==brand)return null;
 const display=brand+" "+name.split(" ").map(w=>/^(?:tr|gtx|sl|ff|rc|tf|fg|ag|mg|ic|v\d+|x\d+)$/.test(w)?w.toUpperCase():w[0].toUpperCase()+w.slice(1)).join(" ");
 return {key:JSON.stringify([brand,name,o.gender,o.ageGroup]),name:display};
}
/** GS1 check digit; padded canonical GTIN only. Placeholder codes do not
 * supply evidence. Never transfer the actual SKU/link/price between sellers. */
export function validCanonicalGtin(value:unknown):value is string{
 if(typeof value!=="string"||!/^\d{14}$/.test(value)||/^0{6,}/.test(value)||/^(\d)\1{13}$/.test(value))return false;
 let sum=0;for(let i=0;i<13;i++)sum+=Number(value[i])*(i%2===0?3:1);
 return (10-sum%10)%10===Number(value[13]);
}
export function assignEvidenceModels(inputs:Input[]){
 const groups=new Map<string,{name:string;rows:Input[]}>();
 const gtins=new Map<string,Input[]>();
 const candidates=new Map<Input,string>();
 const cache=new Map<string,ReturnType<typeof strictModelTitle>>();
 for(const input of inputs){
  const o=input.offer;
  if(input.identity.evidence==="SOURCE_ONLY"&&!o.verifiedMaster){
   const ck=JSON.stringify([o.name,input.brand,o.gender,o.ageGroup,o.style,o.activities,o.universe,o.color,o.colorFamilyIds,o.size]);
   let c=cache.get(ck);if(c===undefined){c=strictModelTitle(o,input.brand);cache.set(ck,c)}
   if(c){const g=groups.get(c.key)??{name:c.name,rows:[]};g.rows.push(input);groups.set(c.key,g);candidates.set(input,c.key)}
  }
  if(validCanonicalGtin(o.gtin)){const list=gtins.get(o.gtin)??[];list.push(input);gtins.set(o.gtin,list)}
 }
 const corroborated=new Set<string>();
 for(const rows of gtins.values()){
  const key=candidates.get(rows[0]);if(!key||rows.some(r=>candidates.get(r)!==key))continue;
  if(new Set(rows.map(r=>r.offer.merchant)).size<2||new Set(rows.map(r=>source(r.offer))).size<2)continue;
  const sizes=new Set(rows.flatMap(r=>r.offer.size===null?[]:[r.offer.size]));
  const colors=[...new Map(rows.map(r=>r.offer.colorFamilyIds??[]).filter(c=>c.length).map(c=>[JSON.stringify([...c].sort()),c])).values()];
  if(sizes.size>1||colors.some(a=>colors.some(b=>!a.some(c=>b.includes(c)))))continue;
  corroborated.add(key);
 }
 for(const [key,g] of groups){
  if(corroborated.has(key)){
   for(const r of g.rows)r.identity={key:JSON.stringify(["corroborated-model",key]),name:g.name,evidence:"CORROBORATED_MODEL"};
   continue;
  }
  const local=new Map<string,Input[]>();
  for(const r of g.rows){const id=source(r.offer),list=local.get(id)??[];list.push(r);local.set(id,list)}
  for(const [id,rows] of local){
   if(new Set(rows.map(r=>product(r.offer))).size<2)continue;
   for(const r of rows)r.identity={key:JSON.stringify(["source-model",id,key]),name:g.name,evidence:"SOURCE_MODEL"};
  }
 }
}
