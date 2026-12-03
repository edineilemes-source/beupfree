/**
 * UpPulse canonical product vocabulary v1.
 *
 * Curated, reviewable mappings. These are interpretation hints, NEVER
 * proof that two merchants' listings describe the same SKU/model.
 * Extend by reviewed dictionary versions, not hardcoded merchant IDs.
 */
import {SELECTED_FOOTWEAR_BRANDS} from "./brand-policy";

export const PRODUCT_KNOWLEDGE_VERSION = "uppulse-product-knowledge-v2-28-marcas-2026-11-30";

export interface BrandEntry {
  canonical: string;
  aliases: readonly string[];
  /** Safe free-text aliases; short generic names require source-brand metadata. */
  titleAliases: readonly string[];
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

export const BRAND_VOCABULARY: readonly BrandEntry[] = SELECTED_FOOTWEAR_BRANDS.map(
  ({canonical,aliases,titleAliases})=>({canonical,aliases,titleAliases})
);

// Small, explicitly reviewed starter set. Unlisted families remain raw / REVIEW.
// Do not infer SKU equivalence, technical features, or manufacturer identifiers.
export const FAMILY_VOCABULARY: readonly FamilyEntry[] = [
  {brand:"Nike",canonical:"Precision",aliases:["precision"],generationPattern:"numeric",versions:["Low","Mid"]},
  {brand:"Olympikus",canonical:"Corre",aliases:["corre"],generationPattern:"numeric",versions:[]}
] as const;
