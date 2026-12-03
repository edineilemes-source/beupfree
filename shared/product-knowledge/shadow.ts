import {compileProductName, type CompiledName} from "./compiler";
import {PRODUCT_KNOWLEDGE_VERSION} from "./vocabulary";

/**
 * Statistical reconnaissance only: never creates IDs, writes records or
 * treats a candidate signature as proof that offers belong to the same Master.
 */
export type ShadowInput = {
  productName: string;
  sourceBrand?: string | null;
  /** Optional provenance label for comparing feeds, never used as an identity key. */
  source?: string | null;
};
type Status = CompiledName["status"];
type StatusCounter = Record<Status, number>;
type SignatureCount = {count: number; sources: Set<string>};
const initialStatuses = (): StatusCounter => ({
  CANDIDATE: 0, PARTIAL: 0, REVIEW: 0, UNRECOGNIZED: 0,
});
const sortCounts = (a: {count: number; value: string}, b: {count: number; value: string}) =>
  b.count - a.count || a.value.localeCompare(b.value);

const STOP = new Set([
  "tenis", "tenis", "calcado", "sneaker", "sneakers", "masculino", "feminino", "unissex",
  "adulto", "adultos", "infantil", "juvenil", "novo", "original", "confortavel",
  "para", "com", "sem", "cor", "tamanho", "tam", "numero", "num", "black",
  "white", "preto", "branco", "azul", "cinza", "verde", "vermelho", "br",
]);

export class ProductKnowledgeShadow {
  private total = 0;
  private emptyNames = 0;
  private statuses = initialStatuses();
  private brands = new Map<string, {count: number; statuses: StatusCounter}>();
  private warnings = new Map<string, number>();
  private residualTokens = new Map<string, number>();
  private signatures = new Map<string, SignatureCount>();

  add(row: ShadowInput): void {
    this.total++;
    if (!row.productName.trim()) {
      this.emptyNames++;
      return;
    }
    const result = compileProductName(row.productName, row.sourceBrand);
    this.statuses[result.status]++;
    const brand = result.brand ?? "NAO_IDENTIFICADA";
    let group = this.brands.get(brand);
    if (!group) {
      group = {count: 0, statuses: initialStatuses()};
      this.brands.set(brand, group);
    }
    group.count++;
    group.statuses[result.status]++;
    for (const code of result.warnings) {
      this.warnings.set(code, (this.warnings.get(code) ?? 0) + 1);
    }
    // Only hypotheses for review. Not newly approved family aliases.
    if (result.brand && !result.family) {
      for (const token of new Set(result.residual)) {
        if (/^[a-z][a-z0-9-]{2,27}$/.test(token) && !STOP.has(token)) {
          this.residualTokens.set(token, (this.residualTokens.get(token) ?? 0) + 1);
        }
      }
    }
    if (result.candidateSignature) {
      const entry = this.signatures.get(result.candidateSignature) ?? {
        count: 0, sources: new Set<string>(),
      };
      entry.count++;
      if (row.source) entry.sources.add(row.source.slice(0, 80));
      this.signatures.set(result.candidateSignature, entry);
    }
  }

  report() {
    const brandCounts = [...this.brands].map(([brand, value]) => ({
      brand, count: value.count, statuses: value.statuses,
    })).sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand));
    const countMap = (map: Map<string, number>, limit: number) =>
      [...map].map(([value, count]) => ({value, count})).sort(sortCounts).slice(0, limit);
    const repeatSignatures = [...this.signatures]
      .filter(([, entry]) => entry.count > 1)
      .map(([signature, entry]) => ({
        signature, records: entry.count, distinctSources: entry.sources.size,
      }))
      .sort((a, b) => b.records - a.records || a.signature.localeCompare(b.signature))
      .slice(0, 15);
    const multiSource = [...this.signatures.values()]
      .filter(entry => entry.sources.size > 1).length;
    return {
      mode: "READ_ONLY_SHADOW" as const,
      vocabularyVersion: PRODUCT_KNOWLEDGE_VERSION,
      scanned: this.total,
      emptyNames: this.emptyNames,
      statuses: this.statuses,
      recognizedBrands: brandCounts,
      warnings: countMap(this.warnings, 30),
      unreviewedTokenHypotheses: countMap(this.residualTokens, 25),
      candidateSignatures: this.signatures.size,
      repeatedSignatureExamples: repeatSignatures,
      multiSourceSignatureObservations: multiSource,
      proofOfSameProduct: false as const,
      merged: 0 as const,
      published: 0 as const,
      changesToMaster: 0 as const,
      notes: [
        "Assinaturas de nomes sao candidatas, nao comprovacao de equivalencia entre lojas.",
        "Tokens desconhecidos sao sugestoes estatisticas, nao novas familias aprovadas.",
        "A contagem reflete somente linhas analisadas; nenhum SKU, GTIN ou Master foi reconciliado.",
      ],
    };
  }
}
