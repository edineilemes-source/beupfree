import {findSelectedBrandFromField} from "@shared/product-knowledge/brand-policy";
import {DEMOGRAPHIC_FILTER_VERSION} from "@shared/demographicTaxonomy";
import {COLOR_FILTER_CONTRACT_VERSION} from "@shared/colorTaxonomy";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import CatalogFilterSidebar from "@/components/CatalogFilterSidebarV2";
import { Button } from "@/components/ui/button";
import { Search, Tag, X } from "lucide-react";
import {
  CatalogProduct,
  CatalogFacets,
  MultiFilterKey,
  applyFilters,
  computeCrossFacets,
  brandNameOf,
  categoryNameOf,
  discountOf,
  priceOf,
} from "@/lib/catalogFilters";
import CatalogResults from "@/components/CatalogResults";
import CatalogOrganizer from "@/components/CatalogOrganizer";
import {
  type CatalogPrice, type CatalogSortMode,
  filtersFromSearch, queryFromSearch, toggleFilterSearch, priceSearch, clearStructuredQuerySearch,
  clearFiltersSearch, querySearch, catalogLocation, localCatalogFilters,
  catalogRequestParams, catalogEmptyState,
} from "@/lib/catalogState";
import { useFavorites } from "@/context/FavoritesContext";
import type { FavoriteProduct } from "@/types/favorites";
import { toFavoriteProduct } from "@/lib/favoriteProductAdapter";
import {
  DEMO_PRICE_NOTICE,
} from "@/lib/publicDemo";

import { demoCatalogResponse } from "@/lib/organizerPreview";

interface ProductsResponse {
  total: number;
  limit?: number;
  offset?: number;
  serverDriven?: boolean;
  selectedBrandPolicy?: boolean;
  colorTaxonomyVersion?: string;
  colorFilterContractVersion?: string;
  catalogSource?: "demo" | "operational";
  demonstrative?: boolean;
  facets?: CatalogFacets;
  products: CatalogProduct[];
}

type SortMode = CatalogSortMode;

// 21 cards por página no desktop: 7 linhas × 3 colunas.
const PAGE_SIZE = 21;

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Busca por texto: todos os termos digitados precisam aparecer no nome ou na
// marca do produto (sem diferenciar acentos/maiúsculas).
function matchesQuery(product: CatalogProduct, tokens: string[]): boolean {
  const haystack = normalizeText(`${product.mainName} ${brandNameOf(product)}`);
  return tokens.every((token) => haystack.includes(token));
}

export default function CatalogV2() {
  const { registerProducts } = useFavorites();
  const search = useSearch();
  const [, setLocation] = useLocation();
  const filters = useMemo(() => filtersFromSearch(search), [search]);
  const query = useMemo(() => queryFromSearch(search), [search]);
  const [sortMode, setSortMode] = useState<SortMode>("maior-desconto");
  const [brandGrouping, setBrandGrouping] = useState(false);
  const resultsStartRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const queryTokens = useMemo(
    () => normalizeText(query).split(/\s+/).filter(Boolean),
    [query],
  );

  const clearQuery = () => setLocation(catalogLocation(clearStructuredQuerySearch(search)));

  const { data: pagesData, isLoading, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery<ProductsResponse>({
    queryKey: ["/api/products", COLOR_FILTER_CONTRACT_VERSION, DEMOGRAPHIC_FILTER_VERSION, sortMode, query, filters],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      if (import.meta.env.DEV && import.meta.env.VITE_ORGANIZER_PREVIEW === "true") return demoCatalogResponse();
      const params = catalogRequestParams(filters, query, sortMode, Number(pageParam), PAGE_SIZE);
      const res = await fetch(`/api/products?${params}&view=products`);
      if (!res.ok) {
        if (res.status === 400) {
          const body = await res.json().catch(() => null);
          if (body?.code === "INVALID_COLOR_FAMILY" || body?.code === "INVALID_COLOR_PARAMETERS") {
            throw new Error("Remova a seleção de cor inválida nos filtros e escolha uma família de cor.");
          }
        }
        throw new Error("Falha ao carregar produtos");
      }
      const response = (await res.json()) as ProductsResponse;
      if (response.serverDriven!==true || response.catalogSource!=="operational" || response.demonstrative!==false) throw new Error("Catálogo operacional temporariamente indisponível");
      return response;
    },
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.serverDriven) return undefined;
      const loaded = allPages.reduce((count, page) => count + page.products.length, 0);
      return lastPage.products.length > 0 && loaded < lastPage.total ? allPages.length + 1 : undefined;
    },
  });
  const data = pagesData?.pages[0];
  // Do not compete with the first product query. Exact cross-facets load
  // independently after the first page; subsequent pages never recalculate them.
  const facetQuery = useQuery<ProductsResponse>({
    queryKey: ["/api/products/facets", COLOR_FILTER_CONTRACT_VERSION, DEMOGRAPHIC_FILTER_VERSION, query, filters],
    enabled: data?.serverDriven===true && !data.facets,
    staleTime: 30000,
    queryFn: async ({signal}) => {
      const params = catalogRequestParams(filters,query,sortMode,1,PAGE_SIZE);
      const res = await fetch(`/api/products?${params}&view=facets`,{signal});
      if(!res.ok)throw new Error("Falha ao carregar filtros");
      const response=await res.json() as ProductsResponse;
      if(!response.facets||response.catalogSource!=="operational")throw new Error("Filtros indisponíveis");
      return response;
    },
  });
  const preview37=data?.selectedBrandPolicy===true || import.meta.env.VITE_UPPULSE_37_PREVIEW==="true";
  const products = useMemo(() => {
    const seen = new Set<string>();
    return (pagesData?.pages ?? []).flatMap(page => page.products).filter(product => {
      if(preview37&&!findSelectedBrandFromField(brandNameOf(product)))return false;
      if (seen.has(product.id)) return false;
      seen.add(product.id);
      return true;
    });
  }, [pagesData,preview37]);
  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasNextPage || brandGrouping) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
    }, { rootMargin: "600px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, products.length, brandGrouping]);

  const catalogDemonstrative = data?.demonstrative ?? products[0]?.demonstrative ?? false;
  const favoriteProducts = useMemo<FavoriteProduct[]>(
    () => products.map(toFavoriteProduct),
    [products],
  );

  useEffect(() => {
    registerProducts(favoriteProducts);
  }, [favoriteProducts, registerProducts]);
  // A busca por texto restringe o universo de produtos; filtros e contadores
  // da barra lateral passam a refletir apenas os resultados da busca.
  const searched = useMemo(
    () =>
      queryTokens.length === 0
        ? products
        : products.filter((product) => matchesQuery(product, queryTokens)),
    [products, queryTokens],
  );
  const serverDriven=data?.serverDriven===true;
  const localFilters = useMemo(() => localCatalogFilters(filters), [filters]);
  const exactFacets=data?.facets??facetQuery.data?.facets;
  const facets = useMemo(() => exactFacets??computeCrossFacets(searched, localFilters), [exactFacets,searched,localFilters]);
  const filtered = useMemo(() => serverDriven?products:applyFilters(searched, localFilters), [serverDriven,products,searched, localFilters]);
  const sorted = useMemo(() => {
    const next = [...filtered];
    if(serverDriven)return next;

    if (sortMode === "maior-desconto") {
      return next.sort((a, b) => discountOf(b) - discountOf(a));
    }

    if (sortMode === "menor-preco") {
      return next.sort((a, b) => priceOf(a) - priceOf(b));
    }

    if (sortMode === "recentes") {
      return next.sort((a, b) => {
        const aTime = new Date(a.bestOffer?.lastSeenAt || 0).getTime();
        const bTime = new Date(b.bestOffer?.lastSeenAt || 0).getTime();
        return bTime - aTime;
      });
    }

    return next;
  }, [filtered, sortMode,serverDriven]);

  const resultTotal = serverDriven ? (data?.total ?? 0) : sorted.length;
  const visible = sorted;

  const toggle = (key: MultiFilterKey, value: string) =>
    setLocation(catalogLocation(toggleFilterSearch(search, key, value)));

  const setPrice = (price: CatalogPrice | null) =>
    setLocation(catalogLocation(priceSearch(search, price)));

  const clearAll = () => setLocation(catalogLocation(clearFiltersSearch(search)));

  return (
    <div className="flex min-h-screen flex-col bg-muted/35">
      <Header />

      <main className="flex-1">
        {catalogDemonstrative && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-950" role="note" data-testid="demo-price-notice">
            <strong>Catálogo demonstrativo.</strong> {DEMO_PRICE_NOTICE}
          </div>
        )}
        <div className="w-full px-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="flex items-center gap-2 text-xl font-extrabold" data-testid="text-catalog-title">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Tag className="h-3.5 w-3.5" />
                </span>
                {query ? `Resultados para "${query}"` : catalogDemonstrative ? "Produtos demonstrativos" : "Produtos esportivos"}
              </h2>
              {query && (
                <button
                  type="button"
                  onClick={clearQuery}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover-elevate active-elevate-2"
                  data-testid="button-clear-search"
                >
                  <Search className="h-3 w-3 text-muted-foreground" />
                  {query}
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <p className="text-xs text-muted-foreground" data-testid="text-catalog-count">
                {resultTotal} {resultTotal === 1 ? "produto" : "produtos"}
              </p>

            </div>
          </div>
        </div>

        <CatalogResults
          sidebar={
            serverDriven&&!exactFacets ? <div className="p-4 text-sm text-muted-foreground" role="status">{facetQuery.isError ? <Button variant="outline" onClick={()=>void facetQuery.refetch()}>Tentar carregar filtros</Button> : "Carregando filtros do catálogo..."}</div> : <CatalogFilterSidebar
              facets={facets}
              filters={filters}
              onToggle={toggle}
              onPriceChange={setPrice}
              onClearAll={clearAll}
            />
          }
          isLoading={isLoading}
          isError={isError}
          errorMessage={error?.message}
          emptyState={catalogEmptyState(resultTotal, filters, query)}
          demonstrative={catalogDemonstrative}
          resultsRef={resultsStartRef}
          onRetry={() => void refetch()}
          onResetSearch={() => setLocation("/catalogo")}
        >
          <CatalogOrganizer filters={filters} products={visible} sortMode={sortMode}
            onSortChange={setSortMode} serverDriven={serverDriven} total={resultTotal}
            query={query} onBrandGroupingChange={setBrandGrouping}>
            {(groupProducts, columnMode) => (
          <div
            className={columnMode ? "grid grid-cols-1 gap-4" : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"}
            data-testid="grid-catalog-products"
          >
            {groupProducts.map((product) => (
              <ProductCard
                key={product.id}
                id={product.id}
                name={product.mainName}
                brand={brandNameOf(product)}
                price={priceOf(product)}
                oldPrice={
                  product.bestOffer?.originalPrice
                    ? parseFloat(product.bestOffer.originalPrice)
                    : undefined
                }
                discount={discountOf(product) || undefined}
                image={product.mainImageUrl || ""}
                category={categoryNameOf(product)}
                affiliateUrl={product.bestOffer?.affiliateUrl || "#"}
                previewTestUrl={product.bestOffer?.previewTestUrl ?? undefined}
                skuSize={product.sizeOrigin==="NETSHOES_SKU_INFERRED"?product.normalizedSizes?.[0]:undefined}
                modelComparison={product.modelComparison}
                comparisonQuery={catalogRequestParams(filters,query,sortMode,1,PAGE_SIZE).toString()}
                referenceUrl={product.bestOffer?.referenceUrl ?? undefined}
                marketplaceName={product.bestOffer?.marketplaceName ?? undefined}
                sellerName={product.bestOffer?.sellerName ?? undefined}
                freeShipping={product.bestOffer?.freeShipping || false}
                averageRating={product.averageRating}
                totalReviews={product.totalReviews}
                lastSeenAt={product.bestOffer?.lastSeenAt}
                demonstrative={product.demonstrative ?? product.bestOffer?.demonstrative ?? catalogDemonstrative}
              />
            ))}
          </div>
            )}
          </CatalogOrganizer>

          {!brandGrouping && <div ref={loadMoreRef} className="mt-6 py-4 text-center text-sm text-muted-foreground" data-testid="catalog-infinite-scroll" aria-live="polite">
            {isFetchingNextPage ? "Carregando mais produtos..." : hasNextPage ? "Role para carregar mais produtos" : `Exibindo ${visible.length} de ${resultTotal} produtos`}
          </div>}
        </CatalogResults>
      </main>

      <Footer />
    </div>
  );
}
