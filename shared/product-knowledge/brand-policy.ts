/**
 * UpPulse selected-brand policy — planning/curation only.
 * 28 owner-selected brands. Not a publication switch and not proof of authenticity.
 * Hints indicate product lines to investigate; never classify an item by brand alone.
 */
export const SELECTED_BRAND_POLICY_VERSION = "uppulse-selected-footwear-brands-v1-2026-11-30";
export const SUPPORTED_FOOTWEAR_CATEGORIES = [
  "CORRIDA", "CAMINHADA", "TRILHA", "TREINO", "FUTEBOL_CAMPO",
  "FUTEBOL_SOCIETY", "FUTSAL", "BASQUETE", "TENIS_QUADRA",
  "PADEL", "GOLFE", "VOLEI", "BOXE", "CASUAL",
] as const;
export type FootwearCategory = typeof SUPPORTED_FOOTWEAR_CATEGORIES[number];
export type BrandPolicyEntry = {
  canonical: string;
  aliases: readonly string[];
  /** Only these aliases are safe to propose from free-text titles alone. */
  titleAliases: readonly string[];
  cohort: "INITIAL_10" | "EXPANSION_18";
  /** Discovery hints, NOT an approval of every product or style from that brand. */
  sports: readonly FootwearCategory[];
};
const entry = (
  canonical: string, aliases: string[], cohort: BrandPolicyEntry["cohort"],
  sports: FootwearCategory[], titleAliases: string[] = aliases,
): BrandPolicyEntry => ({canonical, aliases, titleAliases, cohort, sports});

/** Explicit business selection by owner. No marketplace, stock or price evidence implied. */
export const SELECTED_FOOTWEAR_BRANDS: readonly BrandPolicyEntry[] = [
  entry("Nike", ["nike"], "INITIAL_10", ["CORRIDA","FUTEBOL_CAMPO","FUTSAL","BASQUETE","TENIS_QUADRA","GOLFE","TREINO","CASUAL"]),
  entry("Adidas", ["adidas"], "INITIAL_10", ["CORRIDA","FUTEBOL_CAMPO","FUTSAL","BASQUETE","TENIS_QUADRA","GOLFE","TREINO","CASUAL"]),
  entry("Olympikus", ["olympikus","olimpikus"], "INITIAL_10", ["CORRIDA","CAMINHADA","TREINO","CASUAL"]),
  entry("Asics", ["asics"], "INITIAL_10", ["CORRIDA","TENIS_QUADRA","VOLEI","TREINO"]),
  entry("Mizuno", ["mizuno"], "INITIAL_10", ["CORRIDA","FUTEBOL_CAMPO","VOLEI","TENIS_QUADRA"]),
  entry("Puma", ["puma"], "INITIAL_10", ["FUTEBOL_CAMPO","BASQUETE","CORRIDA","GOLFE","CASUAL"]),
  entry("New Balance", ["new balance"], "INITIAL_10", ["CORRIDA","BASQUETE","FUTEBOL_CAMPO","CASUAL"]),
  entry("Fila", ["fila"], "INITIAL_10", ["CORRIDA","TENIS_QUADRA","CASUAL"]),
  entry("Under Armour", ["under armour","underarmour"], "INITIAL_10", ["TREINO","BASQUETE","CORRIDA","GOLFE"]),
  entry("Skechers", ["skechers"], "INITIAL_10", ["CAMINHADA","CORRIDA","GOLFE","CASUAL"]),
  entry("Brooks", ["brooks"], "EXPANSION_18", ["CORRIDA","CAMINHADA"]),
  entry("Converse", ["converse"], "EXPANSION_18", ["CASUAL","BASQUETE"]),
  entry("Diadora", ["diadora"], "EXPANSION_18", ["FUTEBOL_CAMPO","TENIS_QUADRA","CORRIDA"]),
  entry("Everlast", ["everlast"], "EXPANSION_18", ["BOXE","TREINO","CASUAL"]),
  entry("Hoka", ["hoka","hoka one one"], "EXPANSION_18", ["CORRIDA","TRILHA","CAMINHADA"]),
  entry("Kappa", ["kappa"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTSAL","CASUAL"]),
  entry("Kelme", ["kelme"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTEBOL_SOCIETY","FUTSAL"]),
  entry("Penalty", ["penalty"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTEBOL_SOCIETY","FUTSAL"]),
  entry("Rainha", ["rainha"], "EXPANSION_18", ["CAMINHADA","TREINO","CASUAL"]),
  entry("Topper", ["topper"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTEBOL_SOCIETY","FUTSAL"]),
  entry("Umbro", ["umbro"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTEBOL_SOCIETY","FUTSAL"]),
  entry("Wilson", ["wilson"], "EXPANSION_18", ["TENIS_QUADRA","PADEL"]),
  // "on" is a common English preposition; require structured brand evidence
  // for this short alias. "On Running" may suggest a brand in title-only review.
  entry("On", ["on","on running","on-running"], "EXPANSION_18",
    ["CORRIDA","CAMINHADA","TENIS_QUADRA"], ["on running","on-running"]),
  entry("Reebok", ["reebok"], "EXPANSION_18", ["TREINO","CORRIDA","TENIS_QUADRA","CASUAL"]),
  // A bare number (361) is not reliable evidence when embedded in a product title.
  entry("361°", ["361","361°","361º","361 degrees","361 degrees sports"], "EXPANSION_18",
    ["CORRIDA","BASQUETE"], ["361 degrees","361 degrees sports"]),
  entry("Joma", ["joma"], "EXPANSION_18", ["FUTEBOL_CAMPO","FUTSAL","TENIS_QUADRA","PADEL"]),
  entry("Babolat", ["babolat"], "EXPANSION_18", ["TENIS_QUADRA","PADEL"]),
  // Six basketball shoes appear in Brazilian retail, but D'Six is a
  // distinct football-boot brand. "six" as a generic word is title-ambiguous.
  entry("Six", ["six"], "EXPANSION_18", ["BASQUETE"], []),
] as const;

export function normalizeBrandPolicyName(input: string): string {
  return input.normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[°º]/g,"").replace(/[^a-z0-9]+/g," ")
    .trim().replace(/\s+/g," ");
}
const lookup = new Map<string,BrandPolicyEntry>();
for (const brand of SELECTED_FOOTWEAR_BRANDS) {
  for (const alias of brand.aliases) {
    const normalized = normalizeBrandPolicyName(alias);
    if (lookup.has(normalized) && lookup.get(normalized)!==brand) {
      throw new Error("SELECTED_BRAND_ALIAS_CONFLICT");
    }
    lookup.set(normalized,brand);
  }
}
export function findSelectedBrandFromField(rawBrand: string | null | undefined):
  BrandPolicyEntry | null {
  if(!rawBrand?.trim())return null;
  return lookup.get(normalizeBrandPolicyName(rawBrand))??null;
}
function titleCandidates(rawTitle: string): BrandPolicyEntry[] {
  const title=" "+normalizeBrandPolicyName(rawTitle)+" ";
  if(title.length>502)return [];
  return SELECTED_FOOTWEAR_BRANDS.filter(brand=>
    brand.titleAliases.some(alias=>title.includes(" "+normalizeBrandPolicyName(alias)+" "))
  );
}
export type BrandAdmission = {
  status:"SELECTED"|"NOT_SELECTED"|"REVIEW";
  brand:string|null;
  reason:"APPROVED_SOURCE_BRAND"|"SOURCE_BRAND_OUTSIDE_SELECTION"|
    "SOURCE_BRAND_TITLE_CONFLICT"|"TITLE_ONLY_REQUIRES_REVIEW"|
    "MISSING_OR_AMBIGUOUS_BRAND";
  /** Brand approval alone is never a product-level publication decision. */
  publishable:false;
};
export function evaluateSelectedBrand(input:{
  sourceBrand?:string|null; productTitle?:string|null;
}):BrandAdmission {
  const source=input.sourceBrand?.trim()??"";
  const sourceEntry=findSelectedBrandFromField(source);
  const candidates=titleCandidates(input.productTitle??"");
  if(source){
    if(!sourceEntry)return {
      status:"NOT_SELECTED",brand:null,reason:"SOURCE_BRAND_OUTSIDE_SELECTION",publishable:false,
    };
    if(candidates.some(b=>b.canonical!==sourceEntry.canonical))return {
      status:"REVIEW",brand:sourceEntry.canonical,
      reason:"SOURCE_BRAND_TITLE_CONFLICT",publishable:false,
    };
    return {status:"SELECTED",brand:sourceEntry.canonical,
      reason:"APPROVED_SOURCE_BRAND",publishable:false};
  }
  return candidates.length===1
    ? {status:"REVIEW",brand:candidates[0].canonical,
       reason:"TITLE_ONLY_REQUIRES_REVIEW",publishable:false}
    : {status:"REVIEW",brand:null,
       reason:"MISSING_OR_AMBIGUOUS_BRAND",publishable:false};
}
