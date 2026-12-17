import {commercialOfferLink} from "@/lib/commercialOfferLink";
import {findSelectedBrandFromField} from "@shared/product-knowledge/brand-policy";
import MasterOffers from "@/components/MasterOffers";
import {DEMOGRAPHIC_FILTER_VERSION} from "@shared/demographicTaxonomy";
import {COLOR_FILTER_CONTRACT_VERSION} from "@shared/colorTaxonomy";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard, { SHOW_INTELLIGENT_CARD } from "@/components/ProductCard";
import CatalogFilterSidebar from "@/components/CatalogFilterSidebarV2";
import { Button } from "@/components/ui/button";
import { Search, Tag, X } from "lucide-react";
import { NEON, DARK, GREEN_GLOW, alpha } from "@/lib/brand";
import heroBgUrl from "@assets/fundo_rascunho_be_up_1783981500992.png";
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
import FavoriteButton from "@/components/FavoriteButton";
import { useFavorites } from "@/context/FavoritesContext";
import type { FavoriteProduct } from "@/types/favorites";
import { toFavoriteProduct } from "@/lib/favoriteProductAdapter";
import ProductBadges from "@/components/ProductBadges";
import { getProductBadges } from "@/lib/productBadges";
import { Badge } from "@/components/ui/badge";
import { requestDemoProductNotice } from "@/components/DemoProductDialog";
import {
  DEMO_PRICE_NOTICE,
  DEMO_PRODUCT_LABEL,
  publicOfferSource,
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

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const HERO_PRIMARY_BRANDS = ["Nike", "Adidas", "Olympikus"];

function normalizeBrand(value: string): string {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  // Grafia alternativa vista nos dados coletados.
  return normalized === "olimpikus" ? "olympikus" : normalized;
}

// Rótulos de "marca não identificada" que não devem aparecer no banner.
const GENERIC_BRANDS = new Set(["outra", "outras"]);

function selectHeroProducts(products: CatalogProduct[]): CatalogProduct[] {
  const available = products
    .filter((product) => product.mainImageUrl && product.bestOffer && discountOf(product) > 0)
    .sort((a, b) => discountOf(b) - discountOf(a));

  const selected: CatalogProduct[] = [];
  const usedIds = new Set<string>();

  const pickByBrand = (brand: string) => {
    const normalized = normalizeBrand(brand);
    const product = available.find(
      (item) =>
        !usedIds.has(item.id) &&
        normalizeBrand(brandNameOf(item)).includes(normalized),
    );

    if (product) {
      selected.push(product);
      usedIds.add(product.id);
    }
  };

  // Um card para a melhor promoção de cada marca-âncora (Nike, Adidas,
  // Olympikus). Se alguma delas não tiver produto no catálogo no momento,
  // o espaço é completado abaixo com a melhor oferta de outra marca.
  HERO_PRIMARY_BRANDS.forEach(pickByBrand);

  // Preenche os espaços restantes com a melhor oferta de outra marca,
  // pulando produtos sem marca identificada ("Outra") para o banner
  // sempre exibir marcas reconhecíveis.
  for (const product of available) {
    if (selected.length >= 3) break;
    if (!usedIds.has(product.id) && !GENERIC_BRANDS.has(normalizeBrand(brandNameOf(product)))) {
      selected.push(product);
      usedIds.add(product.id);
    }
  }

  for (const product of available) {
    if (selected.length >= 3) break;
    if (!usedIds.has(product.id)) {
      selected.push(product);
      usedIds.add(product.id);
    }
  }

  return selected.slice(0, 3);
}

function PromoTile({ product }: { product: CatalogProduct }) {
  const demonstrative = product.demonstrative ?? product.bestOffer?.demonstrative ?? false;
  const price = priceOf(product);
  const oldPrice = product.bestOffer?.originalPrice
    ? parseFloat(product.bestOffer.originalPrice)
    : null;
  const discount = discountOf(product);
  const favoriteProduct = toFavoriteProduct(product);
  const badges = getProductBadges(favoriteProduct);
  const offerSource = publicOfferSource(product.bestOffer?.marketplaceName, product.bestOffer?.sellerName, demonstrative);
  const ratingText = product.averageRating != null && product.averageRating > 0
    ? `⭐ ${product.averageRating.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${product.totalReviews ? ` (${product.totalReviews.toLocaleString("pt-BR")})` : ""}`
    : "";

  return (
    <div
      className="group relative min-h-[340px] rounded-md border-2 border-black bg-white transition-transform hover:-translate-y-0.5"
      data-testid={`hero-promo-${product.id}`}
    >
      {discount > 0 && (
        <span className="absolute left-3 top-3 z-20 text-sm font-extrabold text-red-600">
          -{discount}%
        </span>
      )}
      <FavoriteButton product={favoriteProduct} className="absolute right-3 top-3 z-20" />
      <div className="flex min-h-[336px] flex-col p-5">
      <div className="flex h-44 items-center justify-center bg-white pr-8">
        {product.mainImageUrl && (
          <img
            src={product.mainImageUrl}
            alt={product.mainName}
            className="h-40 w-full object-contain transition-transform group-hover:scale-105"
          />
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col">
        {demonstrative && (
          <div className="mb-2">
            <Badge className="bg-slate-900 text-[10px] text-white">
              {DEMO_PRODUCT_LABEL}
            </Badge>
          </div>
        )}
        {!demonstrative && SHOW_INTELLIGENT_CARD && <MasterOffers productId={product.id} />}
        <ProductBadges badges={badges} productId={product.id} className="mb-2" />
        <p className="text-sm font-extrabold uppercase text-foreground">
          {brandNameOf(product)}
        </p>
        <p className="mt-2 line-clamp-2 min-h-[36px] text-xs font-semibold uppercase leading-snug text-foreground">
          {product.mainName}
        </p>
        <div className="mt-auto flex flex-wrap items-end gap-2 pt-3">
          <span className="text-lg font-extrabold text-primary">
            {formatBRL(price)}
          </span>
          {oldPrice && oldPrice > price && (
            <span className="text-[11px] text-muted-foreground line-through">
              {formatBRL(oldPrice)}
            </span>
          )}
        </div>
        {product.bestOffer?.freeShipping && (
          <p className="mt-2 text-xs font-semibold text-emerald-700">🚚 Frete grátis</p>
        )}
        {offerSource && (
          <p className="mt-1 truncate text-xs text-muted-foreground" title={offerSource}>
            {offerSource}
          </p>
        )}
        {ratingText && (
          <p className="mt-1 text-xs font-medium">{ratingText}</p>
        )}
        <Button
          type="button"
          size="sm"
          className="mt-3 w-full"
          disabled={!demonstrative && !commercialOfferLink(product.bestOffer?.affiliateUrl || product.bestOffer?.previewTestUrl)}
          onClick={() => {
            if (demonstrative) requestDemoProductNotice(product.bestOffer?.referenceUrl ?? undefined);
            else { const href=commercialOfferLink(product.bestOffer?.affiliateUrl || product.bestOffer?.previewTestUrl); if(href)window.open(href, "_blank", "noopener,noreferrer"); }
          }}
        >
          {demonstrative ? "Ver referência" : commercialOfferLink(product.bestOffer?.affiliateUrl || product.bestOffer?.previewTestUrl) ? (product.bestOffer?.previewTestUrl ? "Testar produto na loja (sem comissão)" : "Ver oferta") : "Link indisponível"}
        </Button>
      </div>
    </div>
    </div>
  );
}

function Hero({ products }: { products: CatalogProduct[] }) {
  const featured = useMemo(() => selectHeroProducts(products), [products]);
  const demonstrative = products[0]?.demonstrative ?? false;

  return (
    <section
      className="border-b border-border px-0 py-0"
      style={{
        backgroundImage: `url(${heroBgUrl})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="grid w-full grid-cols-1 gap-4 p-4 md:grid-cols-[330px_1fr] md:gap-5 md:p-6">
        <div
          className="relative flex min-h-[300px] items-center overflow-hidden px-9 py-8"
          style={{ backgroundColor: "black" }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(90% 70% at 90% 35%, ${alpha(GREEN_GLOW, 0.18)}, transparent 64%)`,
            }}
          />
          <h1
            className="relative text-[40px] font-extrabold italic leading-[0.95] tracking-normal text-white"
            data-testid="text-hero-title"
          >
            {demonstrative ? "PRODUTOS" : "TÊNIS"}
            <br />
            <span style={{ color: NEON }}>{demonstrative ? "PARA" : "ESPORTIVOS"}</span>
            <br />
            {demonstrative ? "EXPLORAR" : "EM PROMOÇÃO"}
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 md:gap-5">
          {featured.map((product) => (
            <PromoTile key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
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

      <Hero products={products} />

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
