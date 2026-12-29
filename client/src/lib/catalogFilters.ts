import {GENDERS, AGE_GROUPS, titleDemographics, demographicSelection, demographicFacets, type Gender, type AgeGroup} from "@shared/demographicTaxonomy";
import {normalizeColorName, translateColorName} from "@shared/colorNormalization";
import {interpretColor, colorFamily} from "@shared/colorTaxonomy";
import {SPORT_FILTER_OPTIONS,sportLabelsFromActivities,sportFromLegacyTitle,sportLabelFromSelection} from "@shared/product-knowledge/sports-taxonomy";

export interface CatalogBestOffer {
  id?: string;
  currentPrice: string;
  originalPrice: string | null;
  discountPercent: number | null;
  affiliateUrl: string;
  referenceUrl?: string | null;
  previewTestUrl?: string | null;
  marketplaceName?: string | null;
  sellerName?: string | null;
  storeLabel?: string | null;
  freeShipping: boolean;
  lastSeenAt?: string;
  demonstrative?: boolean;
}

export interface CatalogPriceVariantSummary {color:string|null;sizes:number[];unknownSize:boolean;offers:number}
export interface CatalogModelPriceGroup {merchant:string;priceCents:number;offerCount:number;variants:CatalogPriceVariantSummary[]}
export interface CatalogModelOption {
 sourceProductId:string;merchant:string;size:number|null;color:string|null;sizeOrigin?:string|null;colorOrigin?:string|null;
 offer:CatalogBestOffer;
 priceGroupCount?:number|null;storeOfferCount?:number|null;priceGroupVariants?:CatalogPriceVariantSummary[]|null;
 history?:{windowDays:number;points:number;previousCents:number;previousAt:string;minimumCents:number;dropPercent:number|null}|null;
}
export interface CatalogModelComparison {
 id:string;evidence:"SOURCE_ONLY"|"REVIEWED_MODEL"|"CURRENT_MASTER"|"SOURCE_MODEL"|"CORROBORATED_MODEL";sourceProductId:string;offerCount:number;
 stores:CatalogModelOption[];bestPromotion:CatalogModelOption|null;
}
export interface CatalogProduct {
  id: string;
  mainName: string;
  gender?: Gender|null;
  ageGroup?: AgeGroup|null;
  normalizedSizes?: number[];
  sizeOrigin?: string|null;
  activities?: string[];
  demographicTaxonomyVersion?: string|null;
  mainImageUrl: string | null;
  primaryColor: string | null;
  canonicalColorIds?: string[];
  colorFamilyIds?: string[];
  colorTaxonomyVersion?: string|null;
  colors?: Array<{
    name: string;
    normalized: string;
    source?: "title_inference" | "marketplace_attribute" | "marketplace_variation";
    confidence?: number;
  }>;
  brand: { name: string; slug?: string } | null;
  category: { name: string; slug?: string } | null;
  averageRating: number | null;
  totalReviews: number;
  catalogSource?: "demo" | "operational";
  demonstrative?: boolean;
  bestOffer: CatalogBestOffer | null;
  modelComparison?:CatalogModelComparison;
}

export type MultiFilterKey =
  | "marca"
  | "loja"
  | "cor"
  | "desconto"
  | "frete"
  | "tamanho"
  | "genero"
  | "idade"
  | "modalidade"
  | "tipo"
  | "avaliacao";

export interface CatalogFilters {
  marca: string[];
  loja: string[];
  cor: string[];
  desconto: string[];
  frete: string[];
  tamanho: string[];
  genero: string[];
  idade: string[];
  modalidade: string[];
  tipo: string[];
  avaliacao: string[];
  price: [number, number] | null;
}

export const EMPTY_FILTERS: CatalogFilters = {
  marca: [],
  loja: [],
  cor: [],
  desconto: [],
  frete: [],
  tamanho: [],
  genero: [],
  idade: [],
  modalidade: [],
  tipo: [],
  avaliacao: [],
  price: null,
};

export const DESCONTO_BUCKETS: { label: string; test: (d: number) => boolean }[] = [
  { label: "50% ou mais", test: (d) => d >= 50 },
  { label: "40% - 49%", test: (d) => d >= 40 && d < 50 },
  { label: "30% - 39%", test: (d) => d >= 30 && d < 40 },
  { label: "20% - 29%", test: (d) => d >= 20 && d < 30 },
  { label: "Até 19%", test: (d) => d > 0 && d < 20 },
  { label: "Sem desconto", test: (d) => d === 0 },
];

export const FRETE_OPTIONS = ["Sim", "Não"] as const;

export const AVALIACAO_BUCKETS: { label: string; min: number }[] = [
  { label: "4 estrelas ou mais", min: 4 },
  { label: "3 estrelas ou mais", min: 3 },
  { label: "2 estrelas ou mais", min: 2 },
  { label: "1 estrela ou mais", min: 1 },
];

// Brand and category are detected and persisted server-side at publish time
// (see server/services/productSync.ts), so the catalog reads them directly
// from the API instead of parsing the product title.
export function brandNameOf(p: CatalogProduct): string {
  return p.brand?.name || "Outras";
}

export function categoryNameOf(p: CatalogProduct): string {
  return p.category?.name || "Calçados";
}

export interface NormalizedColor {
  value: string;
  label: string;
}

// Display/comparison compatibility; filtering uses colorsOf and family IDs below.
export function normalizeColor(value: string | null | undefined): NormalizedColor | null {
  const label = translateColorName(value);
  if (!label) return null;
  const normalized = normalizeColorName(label);
  if (!normalized) return null;
  return { value: normalized, label };
}

export function colorsOf(p: CatalogProduct): NormalizedColor[] {
  // An explicit array (including empty) is authoritative. No legacy fallback.
  const ids = p.colorFamilyIds !== undefined ? p.colorFamilyIds
    : (p.colors?.length ? p.colors.map(c=>c.name || c.normalized) : [p.primaryColor])
      .flatMap(raw=>interpretColor(raw).colorFamilyIds);
  return Array.from(new Set(ids)).flatMap(id=>{const f=colorFamily(id);return f?[{value:f.id,label:f.label}]:[];});
}

// ---------------------------------------------------------------------------
// Atributos derivados do título do produto.
// Como o backend ainda não armazena gênero/tamanho/idade/modalidade por
// produto, derivamos esses dados a partir do título (mesmo padrão usado para
// marca/categoria). Só classificamos quando há sinal claro no texto — produtos
// sem o atributo simplesmente não entram quando aquele filtro está ativo.
// ---------------------------------------------------------------------------

// Explicit canonical fields (including null) are authoritative in API responses.
export function genderOf(p: CatalogProduct): string | null {
  const value = p.gender !== undefined ? p.gender : titleDemographics(p.mainName).gender.value;
  return GENDERS.find(x => x.value === value)?.label ?? null;
}
export function ageOf(p: CatalogProduct): string | null {
  const value = p.ageGroup !== undefined ? p.ageGroup : titleDemographics(p.mainName).ageGroup.value;
  return AGE_GROUPS.find(x => x.value === value)?.label ?? null;
}

// Tamanhos BR de calçado ficam entre 16 e 48. A convenção dos títulos do ML é
// colocar o tamanho logo antes de um "Br" no fim (ex.: "... 40 Br", "... 39.0 Br"),
// então priorizamos esse padrão para não confundir com um tamanho "Eu" que às vezes
// aparece depois (ex.: "... 40 Br ... 35 Eu"). Se não houver "Br", caímos no último
// número isolado de 2 dígitos dentro da faixa (\b...\b ignora códigos de modelo
// como "R7524100020015" ou "Cm6ow43te689").
export function sizesOf(p: CatalogProduct): string[] {
  if (p.normalizedSizes !== undefined) return p.normalizedSizes.map(String);
  const legacy = legacySizeOf(p);
  return legacy ? [legacy] : [];
}
export function sizeOf(p: CatalogProduct): string | null {
  return sizesOf(p)[0] ?? null;
}
function legacySizeOf(p: CatalogProduct): string | null {
  const brMatch = p.mainName.toLowerCase().match(/\b(\d{2})(?:[.,]0)?\s+br\b/);
  if (brMatch) {
    const n = Number(brMatch[1]);
    if (n >= 16 && n <= 48) return String(n);
  }
  const matches = p.mainName.match(/\b\d{2}\b/g);
  if (!matches) return null;
  const sizes = matches.map(Number).filter((n) => n >= 16 && n <= 48);
  if (sizes.length === 0) return null;
  return String(sizes[sizes.length - 1]);
}

export function modalitiesOf(p: CatalogProduct): string[] {
  // Structured codes are authoritative even when the list is empty.
  // Do not invent labels from titles for operational products.
  if (p.activities !== undefined) return sportLabelsFromActivities(p.activities);
  const inferred = sportFromLegacyTitle(p.mainName);
  return inferred ? [inferred] : [];
}
export function modalityOf(p: CatalogProduct): string | null {
  return modalitiesOf(p)[0] ?? null;
}

// Tipo de produto. O catálogo é majoritariamente calçado, mas o menu também
// leva para "Acessórios" (meias, bonés, mochilas, etc.). Detectamos acessórios
// por palavras-chave no título; tudo que não casa é tratado como "Calçados".
const ACCESSORY_TERMS = [
  "meia",
  "meias",
  "boné",
  "bone",
  "mochila",
  "bolsa",
  "garrafa",
  "squeeze",
  "viseira",
  "touca",
  "luva",
  "munhequeira",
  "cadarço",
  "cadarco",
  "palmilha",
  "necessaire",
  "pochete",
  "sacola",
  "chaveiro",
  "acessório",
  "acessorio",
];

export const TIPO_OPTIONS = ["Calçados", "Acessórios"] as const;

export function typeOf(p: CatalogProduct): string {
  const lower = p.mainName.toLowerCase();
  return ACCESSORY_TERMS.some((t) => lower.includes(t)) ? "Acessórios" : "Calçados";
}

export function priceOf(p: CatalogProduct): number {
  const raw = p.bestOffer?.currentPrice;
  const n = raw ? parseFloat(raw) : NaN;
  return Number.isFinite(n) ? n : 0;
}

export function discountOf(p: CatalogProduct): number {
  const informedDiscount = p.bestOffer?.discountPercent;
  if (
    typeof informedDiscount === "number" &&
    Number.isFinite(informedDiscount) &&
    informedDiscount > 0
  ) {
    return Math.min(100, Math.round(informedDiscount));
  }

  const currentPrice = priceOf(p);
  const originalPrice = Number(p.bestOffer?.originalPrice);
  if (
    !Number.isFinite(currentPrice) ||
    !Number.isFinite(originalPrice) ||
    currentPrice <= 0 ||
    originalPrice <= 0 ||
    originalPrice <= currentPrice
  ) {
    return 0;
  }

  const calculatedDiscount = Math.round(
    ((originalPrice - currentPrice) / originalPrice) * 100,
  );
  return calculatedDiscount > 0 ? Math.min(100, calculatedDiscount) : 0;
}

export function ratingOf(p: CatalogProduct): number | null {
  return p.averageRating != null && p.averageRating > 0 ? p.averageRating : null;
}

function matchesAvaliacao(p: CatalogProduct, labels: string[]): boolean {
  if (labels.length === 0) return true;
  const r = ratingOf(p);
  if (r == null) return false;
  return labels.some((label) => {
    const bucket = AVALIACAO_BUCKETS.find((b) => b.label === label);
    return bucket ? r >= bucket.min : false;
  });
}

function matchesDesconto(p: CatalogProduct, labels: string[]): boolean {
  if (labels.length === 0) return true;
  const d = discountOf(p);
  return labels.some((label) => {
    const bucket = DESCONTO_BUCKETS.find((b) => b.label === label);
    return bucket ? bucket.test(d) : false;
  });
}

function matchesFrete(p: CatalogProduct, labels: string[]): boolean {
  if (labels.length === 0) return true;
  const free = p.bestOffer?.freeShipping ?? false;
  return labels.some((l) => (l === "Sim" ? free : !free));
}

export function applyFilters(products: CatalogProduct[], f: CatalogFilters): CatalogProduct[] {
  return products.filter((p) => {
    if (f.loja.length && !f.loja.includes(p.bestOffer?.marketplaceName ?? p.bestOffer?.sellerName ?? "")) return false;
    if (f.marca.length > 0) {
      if (!f.marca.includes(brandNameOf(p))) return false;
    }
    if (f.cor.length > 0) {
      const colors = colorsOf(p);
      if (!colors.some((color) => f.cor.includes(color.value))) return false;
    }
    if (!matchesDesconto(p, f.desconto)) return false;
    if (!matchesFrete(p, f.frete)) return false;
    if (f.tamanho.length > 0) {
      if (!sizesOf(p).some(s => f.tamanho.includes(s))) return false;
    }
    if (f.genero.length > 0) {
      const g = genderOf(p);
      if (!g || !demographicSelection("genero",f.genero).includes(g.toLowerCase())) return false;
    }
    if (f.idade.length > 0) {
      const age = ageOf(p);
      if (!age || !demographicSelection("idade",f.idade).includes(AGE_GROUPS.find(x=>x.label===age)!.id)) return false;
    }
    if (f.modalidade.length > 0) {
      if (!modalitiesOf(p).some(m => f.modalidade.some(s => sportLabelFromSelection(s)===m))) return false;
    }
    if (f.tipo.length > 0) {
      if (!f.tipo.includes(typeOf(p))) return false;
    }
    if (!matchesAvaliacao(p, f.avaliacao)) return false;
    if (f.price) {
      const price = priceOf(p);
      if (price < f.price[0] || price > f.price[1]) return false;
    }
    return true;
  });
}

export interface CatalogFacets {
  brands: { label: string; count: number }[];
  merchants?: { label: string; count: number }[];
  colors: { value: string; label: string; count: number }[];
  desconto: Record<string, number>;
  frete: { Sim: number; Não: number };
  sizes: { label: string; count: number }[];
  generos: { value: string; label: string; count: number }[];
  idades: { value: string; label: string; count: number }[];
  modalidades: { label: string; count: number }[];
  tipos: { label: string; count: number }[];
  avaliacoes: Record<string, number>;
  priceMin: number;
  priceMax: number;
}

const TIPO_ORDER = ["Calçados", "Acessórios"];

export function computeFacets(products: CatalogProduct[]): CatalogFacets {
  const merchantCounts = new Map<string, number>();
  const brandCounts = new Map<string, number>();
  const colorCounts = new Map<string, { label: string; count: number }>();
  const sizeCounts = new Map<string, number>();
  const generoCounts = new Map<string, number>();
  const idadeCounts = new Map<string, number>();
  const modalidadeCounts = new Map<string, number>();
  const tipoCounts = new Map<string, number>();
  const desconto: Record<string, number> = {};
  DESCONTO_BUCKETS.forEach((b) => (desconto[b.label] = 0));
  const avaliacoes: Record<string, number> = {};
  AVALIACAO_BUCKETS.forEach((b) => (avaliacoes[b.label] = 0));
  const frete = { Sim: 0, Não: 0 };
  let priceMin = Infinity;
  let priceMax = 0;

  const bump = (m: Map<string, number>, key: string) =>
    m.set(key, (m.get(key) ?? 0) + 1);

  for (const p of products) {
    bump(brandCounts, brandNameOf(p));
    const merchant = p.bestOffer?.marketplaceName ?? p.bestOffer?.sellerName;
    if (merchant) bump(merchantCounts, merchant);
    const colors = colorsOf(p);
    for (const color of colors) {
      const current = colorCounts.get(color.value);
      colorCounts.set(color.value, {
        label: current?.label ?? color.label,
        count: (current?.count ?? 0) + 1,
      });
    }

    const d = discountOf(p);
    for (const bucket of DESCONTO_BUCKETS) {
      if (bucket.test(d)) desconto[bucket.label]++;
    }

    if (p.bestOffer?.freeShipping) frete.Sim++;
    else frete.Não++;

    const size = sizeOf(p);
    if (size) bump(sizeCounts, size);

    const genero = genderOf(p);
    if (genero) bump(generoCounts, genero);

    const age = ageOf(p);
    if (age) bump(idadeCounts, age);

    for (const modalidade of modalitiesOf(p)) bump(modalidadeCounts, modalidade);

    bump(tipoCounts, typeOf(p));

    const rating = ratingOf(p);
    if (rating != null) {
      for (const bucket of AVALIACAO_BUCKETS) {
        if (rating >= bucket.min) avaliacoes[bucket.label]++;
      }
    }

    const price = priceOf(p);
    if (price > 0) {
      priceMin = Math.min(priceMin, price);
      priceMax = Math.max(priceMax, price);
    }
  }

  const brands = Array.from(brandCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const colors = Array.from(colorCounts.entries())
    .map(([value, item]) => ({ value, ...item }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));

  const sizes = Array.from(sizeCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => Number(a.label) - Number(b.label));

  const orderedFacet = (m: Map<string, number>, order: string[]) =>
    order
      .filter((label) => m.has(label))
      .map((label) => ({ label, count: m.get(label) ?? 0 }));

  const generos = demographicFacets("genero", GENDERS.map(x=>({value:x.value,count:generoCounts.get(x.label)??0})));
  const idades = demographicFacets("idade", AGE_GROUPS.map(x=>({value:x.value,count:idadeCounts.get(x.label)??0})));
  const modalidades = SPORT_FILTER_OPTIONS.map(label => ({
    label, count: modalidadeCounts.get(label) ?? 0,
  }));
  const tipos = orderedFacet(tipoCounts, TIPO_ORDER);

  return {
    brands,
    merchants: Array.from(merchantCounts, ([label,count])=>({label,count})).sort((a,b)=>a.label.localeCompare(b.label,"pt-BR")),
    colors,
    desconto,
    frete,
    sizes,
    generos,
    idades,
    modalidades,
    tipos,
    avaliacoes,
    priceMin: Number.isFinite(priceMin) ? Math.floor(priceMin) : 0,
    priceMax: priceMax > 0 ? Math.ceil(priceMax) : 0,
  };
}

// ---------------------------------------------------------------------------
// Facetas cruzadas: a contagem de cada dimensão considera todos os filtros
// ativos EXCETO os da própria dimensão (padrão de e-commerce facetado).
// Ex.: ao marcar "Adidas", os tamanhos mostram só o que existe dentro da
// Adidas, e as outras marcas mostram quanto cada uma acrescentaria.
// ---------------------------------------------------------------------------

type FacetItem = { label: string; count: number };

// Garante que valores já selecionados continuem visíveis na lista (com
// contagem 0) mesmo quando os outros filtros os eliminam — senão o usuário
// não conseguiria desmarcá-los pela seção.
function withSelected(list: FacetItem[], selected: string[]): FacetItem[] {
  const have = new Set(list.map((i) => i.label));
  const missing = selected
    .filter((v) => !have.has(v))
    .map((label) => ({ label, count: 0 }));
  return missing.length > 0 ? [...list, ...missing] : list;
}

export function computeCrossFacets(
  products: CatalogProduct[],
  filters: CatalogFilters,
): CatalogFacets {
  const facetWithout = (key: MultiFilterKey) =>
    computeFacets(applyFilters(products, { ...filters, [key]: [] }));

  const marca = facetWithout("marca");
  const loja = facetWithout("loja");
  const cor = facetWithout("cor");
  const desconto = facetWithout("desconto");
  const frete = facetWithout("frete");
  const tamanho = facetWithout("tamanho");
  const genero = facetWithout("genero");
  const idade = facetWithout("idade");
  const modalidade = facetWithout("modalidade");
  const tipo = facetWithout("tipo");
  const avaliacao = facetWithout("avaliacao");
  const preco = computeFacets(applyFilters(products, { ...filters, price: null }));

  return {
    brands: withSelected(marca.brands, filters.marca),
    merchants: withSelected(loja.merchants ?? [], filters.loja),
    colors: preserveSelectedFacets(cor, filters).colors,
    desconto: desconto.desconto,
    frete: frete.frete,
    sizes: withSelected(tamanho.sizes, filters.tamanho).sort(
      (a, b) => Number(a.label) - Number(b.label),
    ),
    generos: genero.generos,
    idades: idade.idades,
    modalidades: modalidade.modalidades,
    tipos: withSelected(tipo.tipos, filters.tipo),
    avaliacoes: avaliacao.avaliacoes,
    priceMin: preco.priceMin,
    priceMax: preco.priceMax,
  };
}

export function countActiveFilters(f: CatalogFilters): number {
  return (
    f.marca.length +
    f.loja.length +
    f.cor.length +
    f.desconto.length +
    f.frete.length +
    f.tamanho.length +
    f.genero.length +
    f.idade.length +
    f.modalidade.length +
    f.tipo.length +
    f.avaliacao.length +
    (f.price ? 1 : 0)
  );
}

// Apply to API and local facets alike; never manufacture positive counts.
export function preserveSelectedFacets(facets: CatalogFacets, filters: Pick<CatalogFilters, MultiFilterKey>): CatalogFacets {
  const result = { ...facets };
  const dimensions = { brands: "marca", merchants: "loja", sizes: "tamanho", modalidades: "modalidade", tipos: "tipo" } as const;
  for (const [facet, filter] of Object.entries(dimensions) as [keyof typeof dimensions, MultiFilterKey][]) {
    result[facet] = withSelected((facets[facet] ?? []).filter(item => item.count > 0 || filters[filter].includes(item.label)), filters[filter]);
  }
  // Never add legacy or unknown sports into the customer-visible options.
  result.modalidades=SPORT_FILTER_OPTIONS.map(label=>({
    label,count:facets.modalidades.find(item=>item.label===label)?.count??0,
  }));
  for (const [facet, dimension] of [["generos","genero"],["idades","idade"]] as const) {
    const selected=demographicSelection(dimension,filters[dimension]);
    result[facet]=demographicFacets(dimension,facets[facet]).filter(x=>x.count>0||selected.includes(x.value));
  }
  const colors = facets.colors.filter(item => item.count > 0 || filters.cor.includes(item.value));
  result.colors = [...colors, ...filters.cor.filter(value => !colors.some(item => item.value === value)).map(value => ({ value, label: colorFamily(value)?.label??value, count: 0 }))];
  return result;
}
