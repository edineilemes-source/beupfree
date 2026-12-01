import {sportLabelFromSelection,SPORT_FILTER_OPTIONS} from "@shared/product-knowledge/sports-taxonomy";
import {demographicSelection, demographicId} from "@shared/demographicTaxonomy";
import {colorSelection} from "@shared/colorTaxonomy";
import {interpretProductSearch} from "@shared/product-knowledge/compiler";
import {
  type CatalogFilters,
  type MultiFilterKey,
  countActiveFilters,
} from "./catalogFilters";

// Null endpoints are open bounds, never values inferred from a facet.
export type CatalogPrice = [number | null, number | null];
export type CatalogUrlFilters = Omit<CatalogFilters, "price"> & {
  price: CatalogPrice | null;
};
export type CatalogSortMode = "maior-desconto" | "relevantes" | "menor-preco" | "recentes";
export const URL_FILTER_KEYS: MultiFilterKey[] = [
  "marca", "loja", "cor", "desconto", "frete", "tamanho", "genero", "idade",
  "modalidade", "tipo", "avaliacao",
];

function priceFromParam(raw: string | null): number | null {
  if (raw === null || !raw.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function filtersFromSearch(search: string): CatalogUrlFilters {
  const params = new URLSearchParams(search);
  const filters: CatalogUrlFilters = {
    marca: [], loja: [], cor: [], desconto: [], frete: [], tamanho: [], genero: [],
    idade: [], modalidade: [], tipo: [], avaliacao: [], price: null,
  };
  for (const key of URL_FILTER_KEYS) {
    filters[key] = (params.get(key === "loja" ? "merchant" : key) ?? "").split(",").map(value => value.trim()).filter(Boolean);
    if (key === "genero" || key === "idade") filters[key] = demographicSelection(key, params.getAll(key));
    if (key === "modalidade") filters.modalidade = [...new Set(filters.modalidade.map(sportLabelFromSelection).filter((v):v is (typeof SPORT_FILTER_OPTIONS)[number]=>v!==null))];
    if (key === "cor") {
      // Stable families; keep invalid constraints visible and removable.
      filters.cor = Array.from(new Set(params.getAll("cor").flatMap(raw=>raw.split(",")).map(v=>v.trim()).filter(Boolean).map(colorSelection))).sort();
    }
  }
  const min = priceFromParam(params.get("priceMin"));
  const max = priceFromParam(params.get("priceMax"));
  if (min !== null || max !== null) filters.price = [min, max];
  return filters;
}

export function queryFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const official = params.get("busca");
  return (official?.trim() ? official : params.get("q") ?? "").trim();
}

export function toggleFilterSearch(search: string, key: MultiFilterKey, value: string): string {
  const params = new URLSearchParams(search);
  if(key === "cor") value=colorSelection(value);
  if(key === "modalidade") {const label=sportLabelFromSelection(value);if(!label)return search;value=label;}
  if(key === "genero" || key === "idade") { const id=demographicId(key,value); if(!id) return search; value=id; }
  const values = filtersFromSearch(search)[key];
  const next = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
  const canonical = key === "genero" || key === "idade" ? demographicSelection(key,next) : key === "cor" ? next.sort() : next;
  const paramKey = key === "loja" ? "merchant" : key;
  forgetAutomaticFilter(params,paramKey);
  if (canonical.length) params.set(paramKey, canonical.join(","));
  else params.delete(paramKey);
  return params.toString();
}

export function priceSearch(search: string, price: CatalogPrice | null): string {
  const params = new URLSearchParams(search);
  forgetAutomaticFilter(params,"priceMax");
  for (const [index, key] of ["priceMin", "priceMax"].entries()) {
    const value = price?.[index];
    if (value != null && Number.isFinite(value) && value >= 0) params.set(key, String(value));
    else params.delete(key);
  }
  return params.toString();
}

export function clearFiltersSearch(search: string): string {
  const params = new URLSearchParams(priceSearch(search, null));
  params.delete("upAuto");
  URL_FILTER_KEYS.forEach(key => params.delete(key === "loja" ? "merchant" : key));
  return params.toString();
}

// Tracks only filters automatically inferred from the previous search. This is
// URL state, not a second hidden catalog query or a persisted customer profile.
const AUTO_KEYS = new Set(["marca","cor","tamanho","genero","priceMax"]);
function forgetAutomaticFilter(params:URLSearchParams,key:string) {
 const keys=(params.get("upAuto")??"").split(",").filter(k=>AUTO_KEYS.has(k)&&k!==key);
 if(keys.length)params.set("upAuto",[...new Set(keys)].join(","));
 else params.delete("upAuto");
}
function removeOldAutomaticFilters(params:URLSearchParams){
 const old=(params.get("upAuto")??"").split(",").filter(k=>AUTO_KEYS.has(k));
 for(const key of old)params.delete(key);
 params.delete("upAuto");
}

/**
 * New front-door search: parse only reviewed, unambiguous lexemes.
 * The remaining free text searches the index, while recognized dimensions
 * appear as regular removable filter chips.
 * No SKU / Master merge is performed.
 */
export function structuredQuerySearch(search:string,raw:string):string{
 const params=new URLSearchParams(search);
 removeOldAutomaticFilters(params);
 const input=raw.trim();
 if(!input){
  params.delete("busca");params.delete("q");return params.toString();
 }
 const parsed=interpretProductSearch(input);
 if(parsed.queryText)params.set("busca",parsed.queryText);
 else params.delete("busca");
 params.delete("q");
 const used:string[]=[];
 for(const [key,value] of Object.entries(parsed.filters)){
  if(!AUTO_KEYS.has(key))continue;
  // The newly typed search explicitly overrides this dimension, while other
  // manually selected dimensions are preserved.
  if(key==="priceMax"){
   if(typeof value==="number"){params.set(key,String(value));used.push(key)}
  }else if(typeof value==="string"){
   params.set(key,value);used.push(key);
  }
 }
 if(used.length)params.set("upAuto",used.join(","));
 return params.toString();
}
/** Clearing the search removes its own automatic filters, not manual choices. */
export function clearStructuredQuerySearch(search:string):string{
 const params=new URLSearchParams(search);
 removeOldAutomaticFilters(params);
 params.delete("busca");params.delete("q");
 return params.toString();
}

export function querySearch(search: string, query: string): string {
  const params = new URLSearchParams(search);
  const value = query.trim();
  if (value) params.set("busca", value);
  else params.delete("busca");
  params.delete("q");
  return params.toString();
}

export function catalogLocation(search: string): string {
  return search ? `/catalogo?${search}` : "/catalogo";
}

// Only the demo's local predicate needs numeric infinities for open endpoints.
// They are never serialized into the URL or the API request.
export function localCatalogFilters(filters: CatalogUrlFilters): CatalogFilters {
  return { ...filters, price: filters.price
    ? [filters.price[0] ?? -Infinity, filters.price[1] ?? Infinity] : null };
}

export function catalogRequestParams(
  filters: CatalogUrlFilters, query: string, sort: CatalogSortMode, page: number, pageSize: number,
): URLSearchParams {
  const sorts = {
    "maior-desconto": "discount-desc", relevantes: "recommended",
    "menor-preco": "price-asc", recentes: "recent-desc",
  } as const;
  const params = new URLSearchParams({ limit: String(pageSize), offset: String((page - 1) * pageSize), sort: sorts[sort] });
  if (query) params.set("q", query);
  for (const key of URL_FILTER_KEYS) {
    const values = key === "genero" || key === "idade" ? demographicSelection(key,filters[key]) : filters[key];
    const checked = key === "modalidade" ? [...new Set(values.map(sportLabelFromSelection).filter((v):v is (typeof SPORT_FILTER_OPTIONS)[number]=>v!==null))] : values;
    if (checked.length) params.set(key === "loja" ? "merchant" : key, checked.join(","));
  }
  return new URLSearchParams(priceSearch(params.toString(), filters.price));
}

export function catalogScope(filters: CatalogUrlFilters, query: string, sort: CatalogSortMode): string {
  return JSON.stringify([filters, query, sort]);
}

export type CatalogPagination = { scope: string; page: number };
export function catalogPage(pagination: CatalogPagination, scope: string): number {
  // A changed URL/sort uses page 1 in this render, before React Query can fetch.
  return pagination.scope === scope ? pagination.page : 1;
}

export type CatalogEmptyState = "base" | "filtered" | null;
export function catalogEmptyState(total: number, filters: CatalogUrlFilters, query: string): CatalogEmptyState {
  if (total > 0) return null;
  return query || countActiveFilters(localCatalogFilters(filters)) > 0 ? "filtered" : "base";
}

export function catalogPriceControls(price: CatalogPrice | null, facetMin: number, facetMax: number) {
  // Facets remain suggestions. Keep valid URL selections even outside those bounds.
  const min = Math.min(facetMin, price?.[0] ?? facetMin, price?.[1] ?? facetMin);
  const max = Math.max(facetMax || 1, price?.[0] ?? 0, price?.[1] ?? 0, min);
  return { min, max, values: [price?.[0] ?? min, price?.[1] ?? max] as [number, number] };
}

export function changeCatalogPrice(
  price: CatalogPrice | null, endpoint: 0 | 1, raw: string, bounds: { min: number; max: number },
): CatalogPrice | null {
  const next: CatalogPrice = price ? [...price] : [null, null];
  if (!raw.trim()) next[endpoint] = null;
  else {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return price;
    const clamped = Math.min(bounds.max, Math.max(bounds.min, value));
    const other = next[endpoint === 0 ? 1 : 0];
    next[endpoint] = other === null ? clamped
      : endpoint === 0 ? Math.min(clamped, other) : Math.max(clamped, other);
  }
  return next[0] === null && next[1] === null ? null : next;
}
