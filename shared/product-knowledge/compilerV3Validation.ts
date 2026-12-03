import {SPORT_FILTER_OPTIONS} from "./sports-taxonomy";
export type V3Prediction={id:string;decision:string;name:string|null;sports:string[];kind:string};
type Decision="ELIGIBLE"|"EXCLUDED"|"UNCERTAIN";
const validDecisions=new Set(["ELIGIBLE","EXCLUDED","UNCERTAIN"]);
const fold=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const ratio=(n:number,d:number)=>d?n/d:null;
function evidence(value:unknown):boolean{
 if(typeof value!=="string")return false;
 try{const u=new URL(value);return u.protocol==="https:"&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}
}
/** Scores externally supplied labels, not self-generated ground truth.
 * URLs are syntactically checked only; the reviewer must actually verify sources.
 * Stratified titles are not a weighted estimate of the population. */
export function evaluateV3IndependentLabels(predictions:readonly V3Prediction[],document:unknown){
 if(!document||typeof document!=="object"||!Array.isArray((document as {cases?:unknown}).cases))throw Error("Arquivo de revisão inválido.");
 const rows=(document as {cases:unknown[]}).cases;
 const known=new Map(predictions.map(p=>[p.id,p]));
 const used=new Set<string>();
 let labeled=0,uncertain=0,unlabeled=0,tp=0,fp=0,fn=0,tn=0,abstained=0,modelChecked=0,modelCorrect=0,sportChecked=0,sportCorrect=0;
 const mismatches:{id:string;dimension:string}[]=[];
 for(const row of rows){
  if(!row||typeof row!=="object")throw Error("Registro de revisão inválido.");
  const x=row as {id?:unknown;expectedDecision?:unknown;expectedModel?:unknown;expectedSports?:unknown;evidenceUrl?:unknown};
  if(typeof x.id!=="string"||!known.has(x.id)||used.has(x.id))throw Error("Amostra divergente ou ID duplicado.");
  used.add(x.id);const p=known.get(x.id)!;
  if(x.expectedDecision==null){unlabeled++;continue;}
  if(typeof x.expectedDecision!=="string"||!validDecisions.has(x.expectedDecision))throw Error("Classificação de referência inválida.");
  const d=x.expectedDecision as Decision;
  if(d==="UNCERTAIN"){uncertain++;continue;}
  if(!evidence(x.evidenceUrl))throw Error("Cada classificação conclusiva exige URL HTTPS de evidência.");
  labeled++;
  if(p.decision==="REVIEW")abstained++;
  if(d==="ELIGIBLE"){
   if(p.decision==="ELIGIBLE")tp++;else{fn++;mismatches.push({id:x.id,dimension:"ADMISSION"});}
  }else if(p.decision==="ELIGIBLE"){fp++;mismatches.push({id:x.id,dimension:"ADMISSION"});}
  else if(p.decision==="EXCLUDED")tn++;
  if(d==="ELIGIBLE"&&p.decision==="ELIGIBLE"&&typeof x.expectedModel==="string"&&x.expectedModel.trim()){
   modelChecked++;if(p.name&&fold(p.name)===fold(x.expectedModel))modelCorrect++;else mismatches.push({id:x.id,dimension:"MODEL"});
  }
  if(d==="ELIGIBLE"&&p.decision==="ELIGIBLE"&&Array.isArray(x.expectedSports)&&x.expectedSports.length){
   if(x.expectedSports.some(s=>typeof s!=="string"||!(SPORT_FILTER_OPTIONS as readonly string[]).includes(s)))throw Error("Modalidade fora da lista de 21 esportes.");
   sportChecked++;if(JSON.stringify([...new Set(x.expectedSports)].sort())===JSON.stringify([...new Set(p.sports)].sort()))sportCorrect++;else mismatches.push({id:x.id,dimension:"SPORT"});
  }
 }
 unlabeled+=predictions.length-used.size;
 return {sampleSize:predictions.length,labeled,uncertain,unlabeled,tp,fp,fn,tn,abstained,
  admissionPrecision:ratio(tp,tp+fp),admissionRecall:ratio(tp,tp+fn),modelChecked,modelCorrect,modelPrecision:ratio(modelCorrect,modelChecked),
  sportChecked,sportCorrect,sportExactMatch:ratio(sportCorrect,sportChecked),mismatches,sourceVerification:"REVIEWER_ATTESTED_NOT_AUTOMATICALLY_VERIFIED",populationEstimate:false};
}
