/**
 * UpPulse canonical product vocabulary v1.
 *
 * Curated, reviewable mappings. These are interpretation hints, NEVER
 * proof that two merchants' listings describe the same SKU/model.
 * Extend by reviewed dictionary versions, not hardcoded merchant IDs.
 */
export const PRODUCT_KNOWLEDGE_VERSION = "uppulse-product-knowledge-v1-2026-11-30";

export interface BrandEntry {
  canonical: string;
  aliases: readonly string[];
}
export interface FamilyEntry {
  brand: string;
  canonical: string;
  aliases: readonly string[];
  /** A generation is considered only when immediately adjacent to the family. */
  generationPattern: "numeric";
  /** Distinct commercial models, never interchangeable color/size variants. */
  versions: readonly string[];
}

export const BRAND_VOCABULARY: readonly BrandEntry[] = [
  {canonical:"Nike",aliases:["nike"]},
  {canonical:"Olympikus",aliases:["olympikus","olimpikus"]},
  {canonical:"Adidas",aliases:["adidas"]},
  {canonical:"Fila",aliases:["fila"]},
  {canonical:"Mizuno",aliases:["mizuno"]},
  {canonical:"Asics",aliases:["asics"]},
  {canonical:"Puma",aliases:["puma"]},
  {canonical:"New Balance",aliases:["new balance"]},
  {canonical:"Under Armour",aliases:["under armour"]},
  {canonical:"Skechers",aliases:["skechers"]},
  {canonical:"Reebok",aliases:["reebok"]},
  {canonical:"Umbro",aliases:["umbro"]},
  {canonical:"Penalty",aliases:["penalty"]}
] as const;

// Small, explicitly reviewed starter set. Unlisted families remain raw / REVIEW.
// Do not infer SKU equivalence, technical features, or manufacturer identifiers.
export const FAMILY_VOCABULARY: readonly FamilyEntry[] = [
  {brand:"Nike",canonical:"Precision",aliases:["precision"],generationPattern:"numeric",versions:["Low","Mid"]},
  {brand:"Olympikus",canonical:"Corre",aliases:["corre"],generationPattern:"numeric",versions:[]}
] as const;
