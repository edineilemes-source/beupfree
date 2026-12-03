/**
 * UpPulse selected-brand policy — planning/curation only.
 * 37 owner-selected brands. Not a publication switch and not proof of authenticity.
 * Hints indicate product lines to investigate; never classify an item by brand alone.
 */
import {SPORT_FILTER_OPTIONS,type SportFilterLabel} from "./sports-taxonomy";

export const SELECTED_BRAND_POLICY_VERSION = "uppulse-selected-footwear-brands-v2-37-2026-11-30";
export const SUPPORTED_FOOTWEAR_CATEGORIES = SPORT_FILTER_OPTIONS;
export type FootwearCategory = SportFilterLabel;
export type BrandPolicyEntry = {
  canonical: string;
  aliases: readonly string[];
  /** Only these aliases are safe to propose from free-text titles alone. */
  titleAliases: readonly string[];
  cohort: "INITIAL_10" | "EXPANSION_18" | "EXPANSION_9";
  /** Discovery hints, NOT an approval of every product or style from that brand. */
  sports: readonly FootwearCategory[];
};
const entry = (
  canonical: string, aliases: string[], cohort: BrandPolicyEntry["cohort"],
  sports: FootwearCategory[], titleAliases: string[] = aliases,
): BrandPolicyEntry => ({canonical, aliases, titleAliases, cohort, sports:[...new Set(sports)]});

/** Explicit business selection by owner. No marketplace, stock or price evidence implied. */
export const SELECTED_FOOTWEAR_BRANDS: readonly BrandPolicyEntry[] = [
  entry("Nike", ["nike"], "INITIAL_10", ["Corrida e Caminhada","Futebol de Campo","Futebol de Salão (Futsal)","Basquete","Tennis","Academia e Fitness"]),
  entry("Adidas", ["adidas"], "INITIAL_10", ["Corrida e Caminhada","Futebol de Campo","Futebol de Salão (Futsal)","Basquete","Tennis","Academia e Fitness"]),
  entry("Olympikus", ["olympikus","olimpikus"], "INITIAL_10", ["Corrida e Caminhada","Corrida e Caminhada","Academia e Fitness"]),
  entry("Asics", ["asics"], "INITIAL_10", ["Corrida e Caminhada","Tennis","Vôlei","Academia e Fitness"]),
  entry("Mizuno", ["mizuno"], "INITIAL_10", ["Corrida e Caminhada","Futebol de Campo","Vôlei","Tennis"]),
  entry("Puma", ["puma"], "INITIAL_10", ["Futebol de Campo","Basquete","Corrida e Caminhada"]),
  entry("New Balance", ["new balance"], "INITIAL_10", ["Corrida e Caminhada","Basquete","Futebol de Campo"]),
  entry("Fila", ["fila"], "INITIAL_10", ["Corrida e Caminhada","Tennis"]),
  entry("Under Armour", ["under armour","underarmour"], "INITIAL_10", ["Academia e Fitness","Basquete","Corrida e Caminhada"]),
  entry("Skechers", ["skechers"], "INITIAL_10", ["Corrida e Caminhada","Corrida e Caminhada"]),
  entry("Brooks", ["brooks"], "EXPANSION_18", ["Corrida e Caminhada","Corrida e Caminhada"]),
  entry("Converse", ["converse"], "EXPANSION_18", ["Basquete"]),
  entry("Diadora", ["diadora"], "EXPANSION_18", ["Futebol de Campo","Tennis","Corrida e Caminhada"]),
  entry("Everlast", ["everlast"], "EXPANSION_18", ["Boxe","Academia e Fitness"]),
  entry("Hoka", ["hoka","hoka one one"], "EXPANSION_18", ["Corrida e Caminhada","Trilha","Corrida e Caminhada"]),
  entry("Kappa", ["kappa"], "EXPANSION_18", ["Futebol de Campo","Futebol de Salão (Futsal)"]),
  entry("Kelme", ["kelme"], "EXPANSION_18", ["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]),
  entry("Penalty", ["penalty"], "EXPANSION_18", ["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]),
  entry("Rainha", ["rainha"], "EXPANSION_18", ["Corrida e Caminhada","Academia e Fitness"]),
  entry("Topper", ["topper"], "EXPANSION_18", ["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]),
  entry("Umbro", ["umbro"], "EXPANSION_18", ["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]),
  entry("Wilson", ["wilson"], "EXPANSION_18", ["Tennis","Esportes com Raquete"]),
  // "on" is a common English preposition; require structured brand evidence
  // for this short alias. "On Running" may suggest a brand in title-only review.
  entry("On", ["on","on running","on-running"], "EXPANSION_18",
    ["Corrida e Caminhada","Corrida e Caminhada","Tennis"], ["on running","on-running"]),
  entry("Reebok", ["reebok"], "EXPANSION_18", ["Academia e Fitness","Corrida e Caminhada","Tennis"]),
  // A bare number (361) is not reliable evidence when embedded in a product title.
  entry("361°", ["361","361°","361º","361 degrees","361 degrees sports"], "EXPANSION_18",
    ["Corrida e Caminhada","Basquete"], ["361 degrees","361 degrees sports"]),
  entry("Joma", ["joma"], "EXPANSION_18", ["Futebol de Campo","Futebol de Salão (Futsal)","Tennis","Esportes com Raquete"]),
  entry("Babolat", ["babolat"], "EXPANSION_18", ["Tennis","Esportes com Raquete"]),
  // Six basketball shoes appear in Brazilian retail, but D'Six is a
  // distinct football-boot brand. "six" as a generic word is title-ambiguous.
  entry("Six", ["six"], "EXPANSION_18", ["Basquete"], []),

  entry("Oakley", ["oakley"], "EXPANSION_9", ["Skate","Ciclismo","Aventura"]),
  entry("Bull Terrier", ["bull terrier","bullterrier"], "EXPANSION_9", ["Aventura","Trilha"]),
  entry("Columbia", ["columbia","columbia sportswear"], "EXPANSION_9", ["Aventura","Trilha"]),
  entry("Macboot", ["macboot"], "EXPANSION_9", ["Aventura","Trilha","Pesca"]),
  entry("Qix", ["qix"], "EXPANSION_9", ["Skate"]),
  entry("Salomon", ["salomon"], "EXPANSION_9", ["Trilha","Aventura","Corrida e Caminhada"]),
  entry("The North Face", ["the north face","north face"], "EXPANSION_9", ["Aventura","Trilha"]),
  entry("Timberland", ["timberland"], "EXPANSION_9", ["Aventura","Trilha"]),
  entry("Lacoste", ["lacoste"], "EXPANSION_9", ["Tennis","Esportes com Raquete"]),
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

/**
 * Canonical brand filter facets. This is the public curated list, even when a
 * merchant has no stock for a selected brand. An unknown merchant brand is
 * deliberately not displayed, and aliases are collapsed into one brand.
 * Does not delete or mutate any source catalog data.
 */
export function selectedBrandFacets(
  source:readonly {label:string;count:number}[],
):{label:string;count:number}[]{
  const counts=new Map<string,number>();
  for(const item of source){
    const selected=findSelectedBrandFromField(item.label);
    if(!selected)continue;
    counts.set(selected.canonical,(counts.get(selected.canonical)??0)+item.count);
  }
  return SELECTED_FOOTWEAR_BRANDS.map(({canonical})=>({
    label:canonical,count:counts.get(canonical)??0,
  }));
}

/** Restrict free-form URL brand parameters to the approved exact aliases. */
export function selectedBrandNames(inputs:readonly string[]):string[]{
  return [...new Set(inputs.flatMap(raw=>{
    const brand=findSelectedBrandFromField(raw);
    return brand?[brand.canonical]:[];
  }))];
}

/** Exact source-brand spellings used only in the read-only preview SQL scope. */
export const SELECTED_BRAND_SOURCE_ALIASES:readonly string[]=[
  ...new Set(SELECTED_FOOTWEAR_BRANDS.flatMap(b=>b.aliases.map(
    alias=>alias.toLocaleLowerCase("pt-BR").trim(),
  ))),
];
