/**
 * UpPulse sports filter contract — the ONLY 21 customer-facing sports.
 * Order and spelling are chosen by the product owner, not auto-expanded from feeds.
 * A sport label may legitimately have zero current catalog products.
 */
export const SPORT_FILTER_OPTIONS = [
  "Academia e Fitness",
  "Aventura",
  "Basquete",
  "Beisebol",
  "Boxe",
  "Ciclismo",
  "Trilha",
  "Corrida e Caminhada",
  "Esportes com Raquete",
  "Futebol Americano",
  "Futebol de Campo",
  "Futebol Society",
  "Futebol de Salão (Futsal)",
  "Handebol",
  "Lutas e Artes Marciais",
  "Musculação",
  "Pesca",
  "Rugby",
  "Skate",
  "Tennis",
  "Vôlei",
] as const;

export type SportFilterLabel = typeof SPORT_FILTER_OPTIONS[number];

/** Internal activity codes, not additional public sports. No broad/fuzzy matching. */
export const SPORT_SOURCE_CODES: Readonly<Record<SportFilterLabel, readonly string[]>> = {
  "Academia e Fitness":["TRAINING","FITNESS"],
  "Aventura":["ADVENTURE","OUTDOOR"],
  "Basquete":["BASKETBALL"],
  "Beisebol":["BASEBALL"],
  "Boxe":["BOXING"],
  "Ciclismo":["CYCLING"],
  "Trilha":["TRAIL","TRAIL_RUNNING","HIKING"],
  "Corrida e Caminhada":["RUNNING","WALKING"],
  "Esportes com Raquete":["RACKET_SPORTS","PADEL","BADMINTON","SQUASH"],
  "Futebol Americano":["AMERICAN_FOOTBALL"],
  "Futebol de Campo":["FOOTBALL","SOCCER"],
  "Futebol Society":["FUTEBOL_SOCIETY","SOCCER_SOCIETY"],
  "Futebol de Salão (Futsal)":["FUTSAL"],
  "Handebol":["HANDBALL"],
  "Lutas e Artes Marciais":["MARTIAL_ARTS","COMBAT_SPORTS"],
  "Musculação":["WEIGHTLIFTING","BODYBUILDING"],
  "Pesca":["FISHING"],
  "Rugby":["RUGBY"],
  "Skate":["SKATE"],
  "Tennis":["TENNIS"],
  "Vôlei":["VOLLEYBALL","VOLEI"],
};
const normalize = (value:string)=>value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .toUpperCase().replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"");
const byCode = new Map<string,SportFilterLabel>();
for (const label of SPORT_FILTER_OPTIONS) for (const code of SPORT_SOURCE_CODES[label]) {
  if (byCode.has(code)) throw Error("SPORT_ACTIVITY_CODE_COLLISION");
  byCode.set(code,label);
}
const byLabel = new Map<string,SportFilterLabel>(
  SPORT_FILTER_OPTIONS.map(label=>[normalize(label),label])
);
const legacyLabels:Readonly<Record<string,SportFilterLabel>> = {
  CORRIDA:"Corrida e Caminhada",
  CAMINHADA:"Corrida e Caminhada",
  TREINO:"Academia e Fitness",
  FUTSAL:"Futebol de Salão (Futsal)",
  FUTEBOL_DE_SALAO:"Futebol de Salão (Futsal)",
  VOLEI:"Vôlei",
  TENIS_DE_QUADRA:"Tennis",
  TENNIS_DE_QUADRA:"Tennis",
  // Generic 'Futebol' is deliberately NOT mapped to Campo/Society/Futsal.
  // Generic 'Casual', 'Golf' and 'Padel' are not customer-facing options.
};
export function sportLabelFromSelection(input:string):SportFilterLabel|null {
  return byLabel.get(normalize(input))??legacyLabels[normalize(input)]??null;
}
export function sportFromActivity(code:string):SportFilterLabel|null {
  return byCode.get(normalize(code))??null;
}
export function sportLabelsFromActivities(codes:readonly string[]):SportFilterLabel[] {
  const seen=new Set(codes.map(sportFromActivity).filter((v):v is SportFilterLabel=>v!==null));
  return SPORT_FILTER_OPTIONS.filter(label=>seen.has(label));
}
export function sportActivityCodes(labels:readonly string[]):{
  labels:SportFilterLabel[];codes:string[];unsupported:string[];
} {
  const seen=new Set<SportFilterLabel>();
  const unsupported:string[]=[];
  for (const raw of labels) {
    const label=sportLabelFromSelection(raw);
    if(label)seen.add(label);
    else unsupported.push(raw);
  }
  return {
    labels:SPORT_FILTER_OPTIONS.filter(x=>seen.has(x)),
    codes:[...new Set([...seen].flatMap(x=>SPORT_SOURCE_CODES[x]))],
    unsupported,
  };
}
/**
 * Conservative, only when the feed has no structured activities.
 * No default classification for a generic shoe, boot or sneaker.
 * In particular 'Tênis Nike' never means the sport Tennis.
 */
export function sportFromLegacyTitle(input:string):SportFilterLabel|null {
  const title=" "+input.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase()+" ";
  const match=(pattern:RegExp)=>pattern.test(title);
  if(match(/\b(futsal|futebol de salao|salao)\b/))return "Futebol de Salão (Futsal)";
  if(match(/\b(society|socie?ty|futebol society)\b/))return "Futebol Society";
  if(match(/\b(futebol de campo|campo de futebol)\b/))return "Futebol de Campo";
  if(match(/\b(basquete|basketball)\b/))return "Basquete";
  if(match(/\b(tenis de quadra|tennis|tenis para quadra)\b/))return "Tennis";
  if(match(/\b(padel|badminton|squash)\b/))return "Esportes com Raquete";
  if(match(/\b(corrida|running|caminhada|walking)\b/))return "Corrida e Caminhada";
  if(match(/\b(trilha|trail|hiking)\b/))return "Trilha";
  if(match(/\b(academia|fitness|crossfit|treino)\b/))return "Academia e Fitness";
  if(match(/\b(musculacao|bodybuilding|weightlifting)\b/))return "Musculação";
  if(match(/\b(ciclismo|cycling)\b/))return "Ciclismo";
  if(match(/\b(beisebol|baseball)\b/))return "Beisebol";
  if(match(/\b(futebol americano|american football)\b/))return "Futebol Americano";
  if(match(/\b(handebol|handball)\b/))return "Handebol";
  if(match(/\b(jiu jitsu|judo|karate|mma|taekwondo|artes marciais)\b/))return "Lutas e Artes Marciais";
  if(match(/\b(boxe|boxing)\b/))return "Boxe";
  if(match(/\b(pesca|fishing)\b/))return "Pesca";
  if(match(/\b(rugby)\b/))return "Rugby";
  if(match(/\b(skate|skateboarding)\b/))return "Skate";
  if(match(/\b(volei|volleyball)\b/))return "Vôlei";
  if(match(/\b(aventura|outdoor)\b/))return "Aventura";
  return null;
}
