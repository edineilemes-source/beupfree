import {titleDemographicsAgree,type ModelIdentity,type ModelOffer} from "./modelCards";
import {evaluateV3,discoverV3} from "../../shared/product-knowledge/compilerV3";
type Input={offer:ModelOffer;identity:ModelIdentity;brand:string};
const fold=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const source=(o:ModelOffer)=>JSON.stringify([o.provider,o.merchantKey]);
const product=(o:ModelOffer)=>JSON.stringify([o.provider,o.merchantKey,o.productKey]);
/** Strict title evidence. Only remove confirmed presentation metadata at
 * a boundary. Preserve model generations, punctuation and technical suffixes. */
export function strictModelTitle(o:ModelOffer,brand:string,allowUnknownAge=false){
 if(!titleDemographicsAgree(o)||!o.gender||(!o.ageGroup&&!allowUnknownAge)||o.universe!=="SNEAKER_CONFIRMED"||!["PERFORMANCE","HYBRID"].includes(o.style))return null;
 const b=fold(brand),brandRx=escape(b);
 let name=fold(o.name);
 const prefix=new RegExp("^(?:tenis(?: de (?:corrida|treino|basquete|tenis|volei|trilha))? )?"+brandRx+" +");
 if(!prefix.test(name))return null;
 name=name.replace(prefix,"").replace(new RegExp(" +[-–—] +"+brandRx+"$"),"");
 const colors=[...new Set([...(o.titleColors??[]),...(o.color&&o.colorFamilyIds?.length?[o.color]:[])].map(fold).filter(Boolean))].sort((a,b)=>b.length-a.length);
 const gender=fold(o.gender),age=o.ageGroup?fold(o.ageGroup):null;
 const sizes=new Set([...(o.titleSizes??[]),...(o.size===null?[]:[String(o.size)])].map(Number));
 // Strip only a verified color suffix or a size belonging to this supplier
 // product. Require a preceding model generation for a bare number, never
 // delete the single generation (e.g. Pegasus 40).
 let prior:string;
 do{
  prior=name;
  for(const color of colors){
   const suffix=new RegExp(" +(?:[-–—] +)?"+escape(color)+"$");
   const match=name.match(suffix);
   if(match&&(/\d|\b(?:ii|iii|iv|v|vi|vii|viii|ix|x|xi|xxi)\b/.test(name.slice(0,match.index))||/[-–—]/.test(match[0])||name.slice(0,match.index).endsWith(gender)))name=name.slice(0,match.index).trim();
  }
  const explicit=name.match(/ +(?:n[º°o]|tamanho|tam\.?) *(\d{2}(?:[.,]5)?)(?: br)?$/);
  if(explicit&&sizes.has(Number(explicit[1].replace(",","."))))name=name.slice(0,explicit.index).trim();
  const bare=name.match(/ +(\d{2}(?:[.,]5)?)$/);
  if(bare&&sizes.has(Number(bare[1].replace(",",".")))&&/\d|\b(?:ii|iii|iv|v|vi|vii|viii|ix|x|xi|xxi)\b/.test(name.slice(0,bare.index)))name=name.slice(0,bare.index).trim();
 }while(name!==prior);
 // Suppliers sometimes append the same audience twice, e.g.
 // "Revolution 8 Utility Masculino - Masculino". Remove only trailing
 // tokens which match the structured demographics, not other editions.
 const labels=[gender,...(age?[age]:[])].map(escape).join("|");
 const audienceSuffix=new RegExp("(?: +[-–—] +| +)(?:"+labels+")$");
 let previous:string;
 do{previous=name;name=name.replace(audienceSuffix,"").trim()}while(name!==previous);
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
   const ck=JSON.stringify([o.name,input.brand,o.gender,o.ageGroup,o.style,o.activities,o.universe,o.color,o.colorFamilyIds,o.size,o.titleSizes,o.titleColors]);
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

/** Frozen research queue #311, #313–322: 85 hypotheses, not Master assignments. */
const reviewKeys=new Set([["Penalty","Penalty Matis XXI · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty Matis XXI · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Puma","Puma Flyer Runner V","UNISSEX","INFANTIL"],["Umbro","Umbro Class Neo · Futebol Society","UNISSEX","INFANTIL"],["Puma","Puma Attacanto II Tt · Futebol Society","UNISSEX","INFANTIL"],["Nike","Nike Flex Runner 4","UNISSEX","INFANTIL"],["Nike","Nike Cosmic Runner","UNISSEX","INFANTIL"],["Penalty","Penalty Matis XXI · Futebol Society","UNISSEX","INFANTIL"],["Joma","Joma Top Flex · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty RX Locker Y-3 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Class Footballer · Futebol de Campo","UNISSEX","INFANTIL"],["Umbro","Umbro Pro 5 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Adamant Top Speed · Futebol Society","UNISSEX","INFANTIL"],["Penalty","Penalty RX Locker Y-3 · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Adamant Top Speed · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Invictus JR · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Umbro","Umbro Invictus · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Kick · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Asics","Asics Novablast 5 Gs","UNISSEX","INFANTIL"],["Umbro","Umbro Class Neo · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Ultimate · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Ux · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Techno II · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty Max 200 Y-1 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty Matis XXI · Futebol Society","MASCULINO","INFANTIL"],["Umbro","Umbro Class Footballer · Futebol Society","UNISSEX","INFANTIL"],["Penalty","Penalty Se7e XXI · Futebol Society","UNISSEX","INFANTIL"],["Nike","Nike V5 Runner","UNISSEX","INFANTIL"],["Penalty","Penalty RX Locker Y-3 · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Umbro","Umbro Class Footballer · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Kick · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Velocita · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Fast II · Futebol Society","UNISSEX","INFANTIL"],["Nike","Nike Star Runner 5","UNISSEX","INFANTIL"],["Nike","Nike Cosmic Runner Se 3","UNISSEX","INFANTIL"],["Umbro","Umbro Invictus · Futebol Society","UNISSEX","INFANTIL"],["Nike","Nike Cosmic Runner Se 2","UNISSEX","INFANTIL"],["Umbro","Umbro Mutant · Futebol Society","UNISSEX","INFANTIL"],["Adidas","Adidas F50 Club · Futebol Society","UNISSEX","INFANTIL"],["Penalty","Penalty Bravo Y-4 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Puma","Puma Future 9 Play · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty Classic Y-1 · Futebol de Campo","UNISSEX","INFANTIL"],["Umbro","Umbro Ultimate · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Nike","Nike Cosmic Runner Swoosh","UNISSEX","INFANTIL"],["Penalty","Penalty Bravo Y-4 · Futebol de Campo","UNISSEX","INFANTIL"],["Puma","Puma Flyer Runner V Ps","UNISSEX","INFANTIL"],["Puma","Puma Flyer Lite 3","UNISSEX","INFANTIL"],["Penalty","Penalty Tornado · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Invictus JR · Futebol Society","MASCULINO","INFANTIL"],["Umbro","Umbro Ux · Futebol Society","UNISSEX","INFANTIL"],["Penalty","Penalty Tornado Y-2 · Futebol Society","UNISSEX","INFANTIL"],["Puma","Puma Ultra 6 Play · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Fast II · Futebol de Campo","UNISSEX","INFANTIL"],["Joma","Joma Evolution · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Ux · Futebol de Campo","UNISSEX","INFANTIL"],["Adidas","Adidas F50 Club · Futebol de Campo","UNISSEX","INFANTIL"],["Joma","Joma Top Flex JR · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Adidas","Adidas F50 League · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Adidas","Adidas Predator Essentials · Futebol Society","UNISSEX","INFANTIL"],["Puma","Puma Ultra 6 Play · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Umbro","Umbro Invictus · Futebol de Campo","UNISSEX","INFANTIL"],["Umbro","Umbro Class Neo · Futebol de Campo","UNISSEX","INFANTIL"],["Penalty","Penalty Matis Turbo · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Brave · Futebol de Campo","UNISSEX","INFANTIL"],["Umbro","Umbro Domain · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Joma","Joma Top Flex JR · Futebol Society","MASCULINO","INFANTIL"],["Olympikus","Olympikus Acqua","MASCULINO","INFANTIL"],["Penalty","Penalty Brasil 70 Pro Y-1 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Techno II · Futebol de Campo","UNISSEX","INFANTIL"],["Penalty","Penalty Max 400 Y-1 · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Puma","Puma Flyer Runner Mesh V Ps Bdp","UNISSEX","INFANTIL"],["Umbro","Umbro Neo Striker · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Umbro","Umbro Heatmap · Futebol Society","MASCULINO","INFANTIL"],["Umbro","Umbro Ultimate JR Dia Los Muertos · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Penalty","Penalty Matis · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Umbro","Umbro Pro 5 Kintsugi · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Joma","Joma Top Flex JR · Futebol de Salão (Futsal)","MASCULINO","INFANTIL"],["Mizuno","Mizuno Regent As · Futebol Society","UNISSEX","INFANTIL"],["Umbro","Umbro Class Neo · Futebol Society","MASCULINO","INFANTIL"],["Puma","Puma Ultra 6 Play FG AG · Futebol de Campo","UNISSEX","INFANTIL"],["Umbro","Umbro Class Neo · Futebol de Campo","MASCULINO","INFANTIL"],["Olympikus","Olympikus Perfect 3","FEMININO","INFANTIL"],["Mizuno","Mizuno Regent IN · Futebol de Salão (Futsal)","UNISSEX","INFANTIL"],["Puma","Puma Ultra 6 Play Tt · Futebol Society","UNISSEX","INFANTIL"],["Puma","Puma Pounce Lite","UNISSEX","INFANTIL"]].map(k=>JSON.stringify(k)));
export function assignCandidateEvidence(inputs:Input[],titleResult?:{confirmedKeys:Set<string>;mergedCards:number},confirmedOut?:Set<string>){
 const byCard=new Map<string,Input[]>(),byGtin=new Map<string,Input[]>(),keys=new Map<Input,string>(),cache=new Map<string,string|null>();
 for(const i of inputs){
  const o=i.offer;
  const card=byCard.get(i.identity.key)??[];card.push(i);byCard.set(i.identity.key,card);
  if(validCanonicalGtin(o.gtin)){const g=byGtin.get(o.gtin)??[];g.push(i);byGtin.set(o.gtin,g)}
  if(!["SOURCE_ONLY","SOURCE_MODEL"].includes(i.identity.evidence)||o.verifiedMaster||!o.gender||!o.ageGroup)continue;
  const ck=JSON.stringify([o.name,o.brand,o.merchant,o.style,o.universe,o.activities,o.colors,o.sizes,o.titleSizes,o.titleColors,o.gender,o.ageGroup]);
  let key=cache.get(ck);
  if(key===undefined){
   const p=discoverV3(o);
   key=p.decision==="ELIGIBLE"&&p.proposalKind==="TITLE_HYPOTHESIS"&&p.brand===i.brand&&p.proposal?JSON.stringify([p.brand,p.proposal,o.gender,o.ageGroup]):null;
   cache.set(ck,key);
  }
  if(key)keys.set(i,key);
 }
 // Do not split cards previously determined by supplier grouping.
 const eligible=new Map<string,string>();
 for(const [card,rows] of byCard){
  const key=keys.get(rows[0]);if(key&&rows.every(r=>keys.get(r)===key))eligible.set(card,key);
 }
 // Every occurrence of an anchoring GTIN must agree. No title-only join,
 // no link, price, color or size copying; only change the presentation key.
 const edges=new Map<string,Set<string>>();
 const add=(a:string,b:string)=>{const s=edges.get(a)??new Set<string>();s.add(b);edges.set(a,s)};
 for(const rows of byGtin.values()){
  const key=eligible.get(rows[0].identity.key);
  if(!key||rows.some(r=>eligible.get(r.identity.key)!==key))continue;
  const signature=(r:Input)=>JSON.stringify([r.brand,r.offer.gender,r.offer.ageGroup,r.offer.style,[...(r.offer.activities??[])].sort(),r.offer.size,[...(r.offer.colorFamilyIds??[])].sort()]);
  if(rows.some(r=>r.offer.size===null||!r.offer.colorFamilyIds?.length||signature(r)!==signature(rows[0])))continue;
  if(new Set(rows.map(r=>r.offer.merchant)).size<2||new Set(rows.map(r=>source(r.offer))).size<2)continue;
  const cards=[...new Set(rows.map(r=>r.identity.key))];
  for(const a of cards)for(const b of cards)if(a!==b)add(a,b);
 }
 const confirmed=new Set<string>(titleResult?.confirmedKeys),seen=new Set<string>();let mergedCards=titleResult?.mergedCards??0;
 for(const start of edges.keys()){
  if(seen.has(start))continue;
  const component:string[]=[],stack=[start];
  while(stack.length){const a=stack.pop()!;if(seen.has(a))continue;seen.add(a);component.push(a);for(const b of edges.get(a)??[])stack.push(b)}
  if(component.length<2)continue;
  const key=eligible.get(start)!;const [,name]=JSON.parse(key) as string[];
  const identity:ModelIdentity={key:JSON.stringify(["candidate-corroborated",key,component.sort()]),name,evidence:"CORROBORATED_MODEL"};
  for(const card of component)for(const row of byCard.get(card)!)row.identity=identity;
  confirmed.add(key);mergedCards+=component.length-1;
 }
 for(const k of confirmed)if(reviewKeys.has(k))confirmedOut?.add(k);
 return {reviewed:reviewKeys.size,corroborated:[...confirmed].filter(k=>reviewKeys.has(k)).length,unconfirmed:reviewKeys.size-[...confirmed].filter(k=>reviewKeys.has(k)).length,mergedCards};
}

/** Exact independently supplied model titles: conservative presentation identity
 * for the entire catalog, not a commercial Master membership or SKU equality.
 * The strict parser and the V3 compiler must independently agree; unknown
 * demographics, ambiguous model titles, and conflicting GTINs stay separate. */
export function assignExactCompilerModels(inputs:Input[]){
 const cards=new Map<string,Input[]>(),gtins=new Map<string,Input[]>();
 const groups=new Map<string,{name:string;rows:Input[]}>(),keys=new Map<Input,string>();
 const cache=new Map<string,{key:string;name:string}|null>();
 for(const i of inputs){
  const o=i.offer;const rows=cards.get(i.identity.key)??[];rows.push(i);cards.set(i.identity.key,rows);
  if(validCanonicalGtin(o.gtin)){const rows=gtins.get(o.gtin)??[];rows.push(i);gtins.set(o.gtin,rows)}
  if(!["SOURCE_ONLY","SOURCE_MODEL"].includes(i.identity.evidence)||o.verifiedMaster)continue;
  const ck=JSON.stringify([o.name,o.brand,o.merchant,o.gender,o.ageGroup,o.style,o.universe,o.activities,o.color,o.colorFamilyIds,o.size,o.sizes,o.colors,o.titleSizes,o.titleColors]);
  let c=cache.get(ck);
  if(c===undefined){
   const strict=strictModelTitle(o,i.brand),compiled=discoverV3(o);
   // Exact agreement preserves technical suffixes; football surfaces require
   // explicit review or GTIN corroboration, never a generic surface inference.
   const sports=compiled.sports;
   c=strict&&compiled.proposalKind==="TITLE_HYPOTHESIS"&&compiled.proposal&&
    fold(strict.name)===fold(compiled.proposal)&&sports.length===1&&!sports[0].startsWith("Futebol")
    ?{key:JSON.stringify([strict.key,sports[0]]),name:strict.name}:null;
   cache.set(ck,c);
  }
  if(c){keys.set(i,c.key);const g=groups.get(c.key)??{name:c.name,rows:[]};g.rows.push(i);groups.set(c.key,g)}
 }
 const blocked=new Set<string>();
 for(const rows of cards.values()){
  const k=keys.get(rows[0]);
  if(!k||rows.some(r=>keys.get(r)!==k))for(const r of rows){const key=keys.get(r);if(key)blocked.add(key)}
 }
 for(const rows of gtins.values()){
  const first=keys.get(rows[0]);
  const sizes=new Set(rows.flatMap(r=>r.offer.size===null?[]:[r.offer.size]));
  const colors=rows.map(r=>r.offer.colorFamilyIds??[]).filter(c=>c.length);
  if(!first||rows.some(r=>keys.get(r)!==first)||sizes.size>1||colors.some(a=>colors.some(b=>!a.some(c=>b.includes(c)))))
   for(const r of rows){const k=keys.get(r);if(k)blocked.add(k)}
 }
 for(const [key,g] of groups){
  if(blocked.has(key)||new Set(g.rows.map(r=>r.offer.merchant)).size<2||new Set(g.rows.map(r=>source(r.offer))).size<2)continue;
  const identity:ModelIdentity={key:JSON.stringify(["exact-compiler-model",key]),name:g.name,evidence:"EXACT_COMPILER_MODEL"};
  for(const r of g.rows)r.identity=identity;
 }
}

/** Catalog-reviewed expressions from the 85 real cross-store research groups.
 * New football titles also qualify with explicit surface and model generation.
 * Model-level comparison only: require exact V3 expression and a second,
 * ordered token check. No GTIN equality across different color/size variants. */
const titleWords=(s:string)=>fold(s).match(/[a-z0-9]+(?:[.-][a-z0-9]+)*/g)??[];
const presentation=new Set("tenis sneakers sneaker calcado calcados chuteira chuteiras de do da para masculino masculina feminino feminina unissex unisex adulto infantil juvenil kids bebe menino menina meninos meninas cor tamanho tam numero br".split(" "));
const simpleColors=new Set("branco branca preto preta azul cinza verde vermelho vermelha rosa amarelo amarela laranja marrom bege roxo roxa lilas grafite marinho prata dourado dourada off white incolor bordo vinho rose turquesa violeta cobre chalk grey gray black blue red pink green yellow orange brown escuro escura claro clara".split(" "));
const reviewedBuckets=new Set([...reviewKeys].map(k=>{const [brand,,gender,age]=JSON.parse(k);return JSON.stringify([brand,gender,age])}));
function catalogTitleKey(i:Input,universal=false){
 const o=i.offer;
 const explicitSurface=/\b(?:futsal|salao|society|campo)\b/.test(fold(o.name));
 if(!titleDemographicsAgree(o)||(!universal&&(!o.gender||!o.ageGroup))||o.universe!=="SNEAKER_CONFIRMED"||(!universal&&!reviewedBuckets.has(JSON.stringify([i.brand,o.gender,o.ageGroup]))&&!explicitSurface))return null;
 const p=discoverV3(o);
 if(p.proposalKind!=="TITLE_HYPOTHESIS"||p.decision!=="ELIGIBLE"||p.brand!==i.brand||!p.proposal)return null;
 const key=JSON.stringify([i.brand,p.proposal,o.gender,o.ageGroup]);
 const reviewed=reviewKeys.has(key);
 const [model,surface]=p.proposal.split(" · ");
 if(!reviewed&&(!universal||surface)){
  // New football models must explicitly name the same surface in the raw
  // supplier title. Do not equate inferred TF/TT/FG/AG/IC with one another.
  const raw=fold(o.name);
  const stated=surface==="Futebol Society"?/\bsociety\b/:surface==="Futebol de Salão (Futsal)"?/\b(?:futsal|salao)\b/:surface==="Futebol de Campo"?/\bcampo\b/:null;
  if(!stated?.test(raw))return null;
 }
 const tokenize=(value:string)=>universal?titleWords(fold(value.replace(/\bn[º°]\s*/gi," numero ").replace(/\b(?:nro|num)\.?\s*(?=[:\d])/gi," numero ")).replace(/(\d),5\b/g,"$1.5")).flatMap(w=>{
  if(i.brand==="Asics"&&w.startsWith("gel-"))return w.split("-");
  if(i.brand==="Adidas"&&/^(?:sl|rc)\d+$/.test(w))return w.replace(/^(sl|rc)(\d+)$/,"$1 $2").split(" ");
  if(/^\d{3,4}v\d+$/.test(w))return w.replace(/^(\d{3,4})(v\d+)$/,"$1 $2").split(" ");
  return [w];
 }):titleWords(value);
 const modelWords=tokenize(model),brandWords=tokenize(i.brand),brandAlias=tokenize(o.brand??i.brand);
 if(!brandWords.every((w,j)=>w===modelWords[j]))return null;
 const expected=modelWords.slice(brandWords.length),words=tokenize(o.name);
 if(!expected.length||!words.length)return null;
 // Outside the reviewed set require a distinctive generation/model code,
 // not a generic football family or an unlabeled single word.
 if(!reviewed&&(expected.length<2||!expected.some(w=>/\d/.test(w)||/^(?:ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xxi)$/.test(w))))return null;
 if(universal&&expected.some(w=>/^(?:modelo|original|confortavel|esportivo|esportiva|kit|lote|generico|premium)$/.test(w)))return null;
 // All technical words must survive, in order. Ignore only known metadata,
 // confirmed simple colors, and sizes explicitly labeled and corroborated.
 const sourceColors=new Set(titleWords([o.color??"",...(o.colors??[]),...(o.titleColors??[]),...(o.colorFamilyIds??[])].join(" ")).filter(w=>simpleColors.has(w)));
 const suffixColors=universal?[...(o.titleColors??[]),...(o.colors??[])].map(tokenize).filter(p=>p.length&&!p.some(w=>/^(?:carbon|carbono|wide|tr|gtx|clay|shield|pro|elite|max|turbo|easyon|low|mid|high)$/.test(w))):[];
 const allowedSport=new Set<string>();
 if(surface){
  if(p.sports.filter(x=>x.startsWith("Futebol")).length!==1||!p.sports.some(x=>x===surface))return null;
  allowedSport.add("futebol");
  if(surface==="Futebol Society")allowedSport.add("society");
  if(surface==="Futebol de Salão (Futsal)")for(const w of ["futsal","salao","quadra"])allowedSport.add(w);
  if(surface==="Futebol de Campo")allowedSport.add("campo");
 }else if(p.sports.includes("Corrida e Caminhada"))for(const w of ["corrida","caminhada","running","walking"])allowedSport.add(w);
 else if(p.sports.includes("Academia e Fitness"))for(const w of ["treino","training","academia","fitness"])allowedSport.add(w);
 if(universal&&!surface){
  if(!p.sports.length||p.sports.some(s=>s.startsWith("Futebol")))return null;
  if(p.sports.includes("Corrida e Caminhada"))for(const w of ["corrida","caminhada","running","walking"])allowedSport.add(w);
  if(p.sports.includes("Academia e Fitness"))for(const w of ["treino","training","academia","fitness"])allowedSport.add(w);
 }
 // Sport designators before the model are category labels, not editions.
 // Never remove technical suffixes like Trail, Outdoor or Skate after it.
 const sportPrefixes=new Set<string>();
 if(universal&&!surface){
  for(const [label,tokens] of [
   ["Basquete",["basquete","basketball"]],["Vôlei",["volei","volleyball"]],
   ["Tennis",["tennis","quadra"]],["Trilha",["trilha","trail"]],
   ["Aventura",["aventura","outdoor"]],["Skate",["skate"]]
  ] as const)if(p.sports.some(s=>s===label))for(const token of tokens)sportPrefixes.add(token);
 }
 let at=0,brandSeen=false;
 for(let n=0;n<words.length;n++){
  const w=words[n];
  if(w===expected[at]){at++;continue}
  const alias=[brandWords,brandAlias].find(a=>a.length&&a.every((x,j)=>words[n+j]===x));
  if(alias){brandSeen=true;n+=alias.length-1;continue}
  if(["masculino","masculina","menino","meninos"].includes(w)&&o.gender!=="MASCULINO")return null;
  if(["feminino","feminina","menina","meninas"].includes(w)&&o.gender!=="FEMININO")return null;
  if(["unissex","unisex"].includes(w)&&o.gender!=="UNISSEX")return null;
  if(["infantil","juvenil","kids"].includes(w)&&o.ageGroup!=="INFANTIL")return null;
  if(w==="bebe"&&o.ageGroup!=="BEBE")return null;
  if(w==="adulto"&&o.ageGroup!=="ADULTO")return null;
  if(presentation.has(w)||allowedSport.has(w)||at===0&&sportPrefixes.has(w))continue;
  if(w.split("-").every(x=>sourceColors.has(x)))continue;
  if(universal&&at===expected.length){
   // Known color words after a reviewed exact model are title metadata,
   // even when the particular merchant did not provide variant color.
   // Never copy these words into the actual offer's color field.
   // All qualifying models already require a reviewed expression or an exact
   // distinctive numbered expression. A trailing plain chromatic label is
   // presentation metadata, even without a variant attribute. A qualifier
   // such as "claro" or "off" alone is not sufficient.
   const qualifier=(x:string)=>["claro","clara","escuro","escura","off"].includes(x);
   const isColor=(token:string)=>Boolean(token)&&token.split("-").every(x=>sourceColors.has(x)||simpleColors.has(x))&&token.split("-").some(x=>!qualifier(x));
   if(isColor(w)||qualifier(w)&&(isColor(words[n-1])||isColor(words[n+1])))continue;
   if(w==="e"&&isColor(words[n-1])&&isColor(words[n+1]))continue;
   const color=suffixColors.find(p=>p.every((x,j)=>words[n+j]===x));
   if(color){n+=color.length-1;continue}
   if(w==="incolor")continue;
   if(/^(?:1[6-9]|[2-4]\d|5[0-5])(?:[.-]5)?$/.test(w)&&(["tam","tamanho","numero"].includes(words[n-1]??"")||words[n+1]==="br"))continue;
  }
  if(at===expected.length&&/^\d{2}$/.test(w)&&[...(o.titleSizes??[]),...(o.size===null?[]:[String(o.size)])].includes(w)&&(["tam","tamanho","numero"].includes(words[n-1]??"")||expected.some(x=>/\d/.test(x)||universal&&/^(?:ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xxi)$/.test(x))))continue;
  // Do not erase TR, GTX, TF/TT, FG/AG, IC/IN, versions, edition names,
  // arbitrary adjectives, or unconfirmed numeric suffixes.
  return null;
 }
 // Structured selected brand is independently verified by V3; a missing
 // title brand alone need not fragment a distinctive, exact model.
 return at===expected.length&&(brandSeen||universal&&p.brandEvidence==="APPROVED_SOURCE_BRAND")?(universal?JSON.stringify([i.brand,p.proposal,o.gender,o.ageGroup,surface?[surface]:[...p.sports].sort()]):key):null;
}
export function assignReviewedCatalogTitles(inputs:Input[]){
 const groups=new Map<string,Input[]>(),byCard=new Map<string,Input[]>(),gtins=new Map<string,Input[]>(),keys=new Map<Input,string>();
 const cache=new Map<string,string|null>();
 for(const i of inputs){
  const o=i.offer;const rows=byCard.get(i.identity.key)??[];rows.push(i);byCard.set(i.identity.key,rows);
  if(validCanonicalGtin(o.gtin)){const list=gtins.get(o.gtin)??[];list.push(i);gtins.set(o.gtin,list)}
  const ck=JSON.stringify([o.name,o.brand,o.merchant,i.brand,o.gender,o.ageGroup,o.universe,o.style,o.activities,o.colors,o.color,o.colorFamilyIds,o.sizes,o.size,o.titleSizes,o.titleColors]);
  let k=cache.get(ck);if(k===undefined){k=catalogTitleKey(i);cache.set(ck,k)}
  if(k)keys.set(i,k);
 }
 // An incomplete/conflicting supplier card stays as-is; it must never be
 // split to make a match. Other independently verified cards can still join.
 const reject=new Set<string>();
 for(const rows of gtins.values()){
  const k=keys.get(rows[0]);
  const sizes=new Set(rows.flatMap(r=>r.offer.size===null?[]:[r.offer.size]));
  const colors=rows.map(r=>r.offer.colorFamilyIds??[]).filter(c=>c.length);
  if(!k||rows.some(r=>keys.get(r)!==k)||sizes.size>1||colors.some(a=>colors.some(b=>!a.some(x=>b.includes(x)))))for(const r of rows)if(keys.has(r))reject.add(r.identity.key);
 }
 for(const [card,rows] of byCard){
  const k=keys.get(rows[0]);
  if(!k||reject.has(card)||rows.some(r=>keys.get(r)!==k||r.offer.verifiedMaster||!["SOURCE_ONLY","SOURCE_MODEL"].includes(r.identity.evidence)))continue;
  const g=groups.get(k)??[];g.push(...rows);groups.set(k,g);
 }
 const confirmedKeys=new Set<string>();let mergedCards=0;
 for(const [key,rows] of groups){
  const previous=new Set(rows.map(r=>r.identity.key));
  if(previous.size<2||new Set(rows.map(r=>r.offer.merchant)).size<2||new Set(rows.map(r=>source(r.offer))).size<2)continue;
  const [,name]=JSON.parse(key) as string[];
  const identity:ModelIdentity=reviewKeys.has(key)
   ?{key:JSON.stringify(["catalog-reviewed-title",key]),name,evidence:"CATALOG_REVIEWED_TITLE"}
   :{key:JSON.stringify(["catalog-exact-football-title",key]),name,evidence:"EXACT_COMPILER_MODEL"};
  for(const r of rows)r.identity=identity;
  if(reviewKeys.has(key)){confirmedKeys.add(key);mergedCards+=previous.size-1;}
 }
 return {confirmedKeys,mergedCards};
}

/** Exact repeated source titles, including rows whose age is unknown.
 * No cross-store matching and no mixing known and unknown age. The entire
 * original card must agree; no source/variant/offer record is changed.
 * This catches identical merchant titles even when variant metadata is absent. */
export function assignRepeatedSupplierTitles(inputs:Input[]){
 const cards=new Map<string,Input[]>(),groups=new Map<string,{name:string;rows:Input[]}>();
 const cache=new Map<string,{key:string;name:string}|null>();
 for(const i of inputs){const group=cards.get(i.identity.key)??[];group.push(i);cards.set(i.identity.key,group)}
 const keyFor=(i:Input)=>{
  const o=i.offer;
  if(i.identity.evidence!=="SOURCE_ONLY"||o.verifiedMaster)return null;
  const ck=JSON.stringify([source(o),o.merchant,o.name,i.brand,o.gender,o.ageGroup,o.universe,o.style,o.activities,o.color,o.colorFamilyIds,o.size,o.sizes,o.colors,o.titleSizes,o.titleColors]);
  let cached=cache.get(ck);if(cached!==undefined)return cached;
  const strict=strictModelTitle(o,i.brand,true);
  const v3=strict?discoverV3(o):null;
  cached=strict&&v3?.proposalKind==="TITLE_HYPOTHESIS"&&v3.proposal&&v3.sports.length>0&&fold(v3.proposal.split(" · ")[0])===fold(strict.name)
   ?{key:JSON.stringify([source(o),strict.key,[...v3.sports].sort()]),name:strict.name}:null;
  cache.set(ck,cached);return cached;
 };
 for(const rows of cards.values()){
  const key=keyFor(rows[0]);
  if(!key||rows.some(r=>keyFor(r)?.key!==key.key))continue;
  const group=groups.get(key.key)??{name:key.name,rows:[]};group.rows.push(...rows);groups.set(key.key,group);
 }
 for(const [key,g] of groups){
  if(new Set(g.rows.map(r=>r.identity.key)).size<2||new Set(g.rows.map(r=>product(r.offer))).size<2)continue;
  const identity:ModelIdentity={key:JSON.stringify(["source-exact-title",key]),name:g.name,evidence:"SOURCE_MODEL"};
  for(const r of g.rows)r.identity=identity;
 }
}

/** Reconcile surviving whole cards using ordered title tokens, confirmed
 * demographics and sport/surface. Existing reviewed/master identities are
 * never replaced by weaker evidence. Shared GTIN conflicts veto a card.
 * This is presentation grouping only: no SKU/offer fields or Master writes. */
export function assignUniversalCatalogTitles(inputs:Input[]){
 const cards=new Map<string,Input[]>(),gtins=new Map<string,Input[]>(),keys=new Map<Input,string>(),cache=new Map<string,string|null>();
 const allowed=new Set<ModelIdentity["evidence"]>(["SOURCE_ONLY","SOURCE_MODEL","EXACT_COMPILER_MODEL","CATALOG_REVIEWED_TITLE","CORROBORATED_MODEL"]);
 for(const i of inputs){
  const o=i.offer;const r=cards.get(i.identity.key)??[];r.push(i);cards.set(i.identity.key,r);
  if(validCanonicalGtin(o.gtin)){const g=gtins.get(o.gtin)??[];g.push(i);gtins.set(o.gtin,g)}
  if(o.verifiedMaster||!allowed.has(i.identity.evidence))continue;
  const ck=JSON.stringify([o.name,o.brand,i.brand,o.merchant,o.gender,o.ageGroup,o.style,o.universe,o.activities,o.colors,o.color,o.colorFamilyIds,o.size,o.sizes,o.titleSizes,o.titleColors]);
  let k=cache.get(ck);if(k===undefined){k=catalogTitleKey(i,true);cache.set(ck,k)}
  if(k)keys.set(i,k);
 }
 const reject=new Set<string>();
 for(const rows of gtins.values()){
  if(rows.length<2)continue;
  const k=keys.get(rows[0]),sizes=new Set(rows.flatMap(r=>r.offer.size===null?[]:[r.offer.size]));
  const colors=rows.map(r=>r.offer.colorFamilyIds??[]).filter(a=>a.length);
  if(!k||rows.some(r=>keys.get(r)!==k)||sizes.size>1||colors.some(a=>colors.some(b=>!a.some(x=>b.includes(x)))))
   for(const r of rows)reject.add(r.identity.key);
 }
 const groups=new Map<string,Input[][]>();
 for(const [card,rows] of cards){
  const k=keys.get(rows[0]);
  if(!k||reject.has(card)||rows.some(r=>keys.get(r)!==k))continue;
  const g=groups.get(k)??[];g.push(rows);groups.set(k,g);
 }
 const confirmedKeys=new Set<string>();let mergedCards=0;
 const merge=(key:string,units:Input[][],cross:boolean)=>{
  if(units.length<2)return;
  const rows=units.flat();
  if(new Set(rows.map(r=>product(r.offer))).size<2)return;
  const anchors=units.map(u=>u[0].identity).filter(i=>!["SOURCE_ONLY","SOURCE_MODEL"].includes(i.evidence));
  const [brand,name,gender,age]=JSON.parse(key) as string[];
  const reviewedKey=JSON.stringify([brand,name,gender,age]);
  const identity:ModelIdentity=anchors.length===1?anchors[0]:{
   key:JSON.stringify([cross?"universal-catalog-title":"universal-source-title",key,...(cross?[]:[source(rows[0].offer)])]),
   name,evidence:cross?"EXACT_COMPILER_MODEL":"SOURCE_MODEL"
  };
  for(const r of rows)r.identity=identity;
  if(cross&&reviewKeys.has(reviewedKey)){confirmedKeys.add(reviewedKey);mergedCards+=units.length-1}
 };
 for(const [key,units] of groups){
  const rows=units.flat();
  const stores=new Set(rows.map(r=>r.offer.merchant)),origins=new Set(rows.map(r=>source(r.offer)));
  // Unknown demographics are never equated with known ones or combined
  // across suppliers; exact local titles can still form a single card.
  if(rows[0].offer.gender&&rows[0].offer.ageGroup&&stores.size>=2&&origins.size>=2){merge(key,units,true);continue}
  const local=new Map<string,Input[][]>();
  for(const unit of units){
   const id=source(unit[0].offer);
   if(unit.some(r=>source(r.offer)!==id))continue;
   const list=local.get(id)??[];list.push(unit);local.set(id,list);
  }
  for(const group of local.values())merge(key,group,false);
 }
 return {confirmedKeys,mergedCards};
}
