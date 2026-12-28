import {selectedBrandFacets,findSelectedBrandFromField} from "@shared/product-knowledge/brand-policy";
import {SPORT_FILTER_OPTIONS} from "@shared/product-knowledge/sports-taxonomy";
import {demographicLabel, demographicSelection} from "@shared/demographicTaxonomy";
import React, { useId, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Search,
  Check,
  Star,
  X,
} from "lucide-react";
import {
  CatalogFacets,
  MultiFilterKey,
  DESCONTO_BUCKETS,
  FRETE_OPTIONS,
  AVALIACAO_BUCKETS,
  countActiveFilters,
  preserveSelectedFacets,
} from "@/lib/catalogFilters";

import {
  type CatalogUrlFilters, type CatalogPrice,
  catalogPriceControls, changeCatalogPrice, localCatalogFilters,
} from "@/lib/catalogState";

const PINNED_BRANDS = ["Nike", "Adidas", "Olympikus"];

function normalizeBrand(label: string) {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isSameBrand(a: string, b: string) {
  const normalizedA = normalizeBrand(a);
  const normalizedB = normalizeBrand(b);
  if (normalizedB === "olympikus") {
    return normalizedA === "olympikus" || normalizedA === "olimpikus";
  }
  return normalizedA === normalizedB;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  // Vitrine: todas as seções iniciam recolhidas, inclusive Cor e Tamanho.
  // O usuário controla cada seção individualmente; seleção/URL permanece intacta.
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <div className="border-b border-border py-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex w-full items-center justify-between text-left"
        data-testid={`section-${title.toLowerCase()}`}
      >
        <span className="text-xs font-bold uppercase tracking-wide text-foreground">
          {title}
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>
      <div id={contentId} className="mt-3" hidden={!open}>{children}</div>
    </div>
  );
}

function CheckRow({
  label,
  count,
  checked,
  onToggle,
  testId,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onToggle: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="group flex w-full items-center justify-between rounded-md px-1 py-1.5 hover-elevate"
      data-testid={testId}
    >
      <span className="flex items-center gap-2.5">
        <span
          className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-[4px] border transition-colors"
          style={{
            borderColor: checked ? "hsl(var(--primary))" : "hsl(var(--input))",
            backgroundColor: checked ? "hsl(var(--primary))" : "transparent",
          }}
        >
          {checked && <Check className="h-3 w-3 text-primary-foreground" />}
        </span>
        <span className="text-left text-sm leading-tight text-foreground">
          {label}
        </span>
      </span>
      {count !== undefined && (
        <span className="flex-shrink-0 text-xs text-muted-foreground">
          ({count})
        </span>
      )}
    </button>
  );
}

function Chip({ label, onRemove, testId }: { label: string; onRemove: () => void; testId: string }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="flex items-center gap-1 rounded-full border border-primary-border bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover-elevate"
      data-testid={testId}
    >
      <span className="leading-none">{label}</span>
      <X className="h-3 w-3" />
    </button>
  );
}

interface Props {
  facets: CatalogFacets;
  filters: CatalogUrlFilters;
  onToggle: (key: MultiFilterKey, value: string) => void;
  onPriceChange: (price: CatalogPrice | null) => void;
  onClearAll: () => void;
}

export default function CatalogFilterSidebar({
  facets: availableFacets,
  filters,
  onToggle,
  onPriceChange,
  onClearAll,
}: Props) {
  const facets = preserveSelectedFacets(availableFacets, filters);
  const curatedBrands=selectedBrandFacets(facets.brands);
  const sports=SPORT_FILTER_OPTIONS.map(label=>({
    label,count:facets.modalidades.find(x=>x.label===label)?.count??0,
  }));
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [brandQuery, setBrandQuery] = useState("");

  const bounds = catalogPriceControls(filters.price, facets.priceMin, facets.priceMax);
  const priceMin = bounds.min;
  const priceMax = bounds.max;
  const price = bounds.values;
  const setMin = (raw: string) => onPriceChange(changeCatalogPrice(filters.price, 0, raw, bounds));
  const setMax = (raw: string) => onPriceChange(changeCatalogPrice(filters.price, 1, raw, bounds));

  const span = Math.max(1, priceMax - priceMin);
  const leftPct = ((price[0] - priceMin) / span) * 100;
  const rightPct = ((price[1] - priceMin) / span) * 100;
  const priceChanged = filters.price !== null;

  const pinnedBrands = PINNED_BRANDS.map((brand) => {
    const match = curatedBrands.find((b) => isSameBrand(b.label, brand));
    return { label: match?.label ?? brand, count: match?.count ?? 0 };
  });
  const otherBrands = curatedBrands.filter(
    (b) => !PINNED_BRANDS.some((brand) => isSameBrand(b.label, brand)),
  );
  const brandQueryNormalized = normalizeBrand(brandQuery);
  const searchedBrands = [...pinnedBrands, ...otherBrands].filter((b) =>
    normalizeBrand(b.label).includes(brandQueryNormalized),
  );
  const visibleBrands = brandQuery ? searchedBrands : pinnedBrands;
  const expandableBrands = brandQuery || !showAllBrands ? [] : otherBrands;

  const activeCount = countActiveFilters(localCatalogFilters(filters));
  const hasActive = activeCount > 0;

  const chips: { key: MultiFilterKey; value: string; label: string }[] = [];
  filters.marca.forEach((v) => chips.push({ key: "marca", value: v, label: v }));
  filters.loja.forEach((v) => chips.push({ key: "loja", value: v, label: `Loja: ${v}` }));
  filters.cor.forEach((v) => {
    const color = facets.colors.find((item) => item.value === v);
    chips.push({ key: "cor", value: v, label: `Cor: ${color?.label ?? v}` });
  });
  filters.tamanho.forEach((v) =>
    chips.push({ key: "tamanho", value: v, label: `Tamanho ${v}` }),
  );
  filters.genero.forEach((v) => chips.push({ key: "genero", value: v, label: demographicLabel("genero",v) }));
  filters.idade.forEach((v) => chips.push({ key: "idade", value: v, label: demographicLabel("idade",v) }));
  filters.modalidade.forEach((v) => chips.push({ key: "modalidade", value: v, label: v }));
  filters.avaliacao.forEach((v) => chips.push({ key: "avaliacao", value: v, label: v }));
  filters.desconto.forEach((v) => chips.push({ key: "desconto", value: v, label: v }));
  filters.frete.forEach((v) =>
    chips.push({ key: "frete", value: v, label: `Frete: ${v}` }),
  );
  // O filtro de tipo vem do menu (ex.: Acessórios) e não tem seção própria na
  // barra; o chip garante que ele fique visível e removível.
  filters.tipo.forEach((v) => chips.push({ key: "tipo", value: v, label: v }));

  return (
    <aside className="w-full flex-shrink-0 md:w-[250px]">
      <div
        className="border border-border bg-background px-4 pb-4 md:sticky md:top-[var(--uppulse-header-height,168px)] md:max-h-[calc(100vh-var(--uppulse-header-height,168px)-16px)] md:overflow-y-auto"
        style={{ scrollbarWidth: "thin" }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background py-4">
          <span className="flex items-center gap-2 text-[15px] font-bold text-foreground">
            <SlidersHorizontal className="h-4 w-4 text-primary" />
            Filtros
            {activeCount > 0 && (
              <span className="text-xs font-semibold text-muted-foreground">
                ({activeCount})
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={onClearAll}
            data-testid="button-limpar-todos"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Limpar todos
          </button>
        </div>

        {/* Selected filters */}
        {hasActive && (
          <div className="border-b border-border py-3" data-testid="active-filters">
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Filtros selecionados
            </span>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <Chip
                  key={`${c.key}-${c.value}`}
                  label={c.label}
                  onRemove={() => onToggle(c.key, c.value)}
                  testId={`chip-${c.key}-${c.value}`}
                />
              ))}
              {priceChanged && (
                <Chip
                  label={filters.price?.[0] == null ? `Até R$ ${filters.price?.[1]}`
                    : filters.price[1] == null ? `A partir de R$ ${filters.price[0]}`
                      : `R$ ${filters.price[0]} – R$ ${filters.price[1]}`}
                  onRemove={() => onPriceChange(null)}
                  testId="chip-price"
                />
              )}
            </div>
          </div>
        )}

        {/* Marca */}
        <Section title="Marca">
          <p className="mb-2 text-xs text-muted-foreground" data-testid="selected-brand-policy-count">37 marcas selecionadas</p>
          {curatedBrands.length > PINNED_BRANDS.length && (
            <div className="relative mb-2">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={brandQuery}
                onChange={(e) => setBrandQuery(e.target.value)}
                placeholder="Buscar marcas..."
                className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-2 text-xs text-foreground outline-none focus:border-primary"
                data-testid="input-brand-search"
              />
            </div>
          )}
          <div className="space-y-0.5">
            {visibleBrands.map((b) => (
              <CheckRow
                key={b.label}
                label={b.label}
                count={b.count}
                checked={filters.marca.some(v=>findSelectedBrandFromField(v)?.canonical===b.label)}
                onToggle={() => onToggle("marca", b.label)}
                testId={`filter-marca-${b.label}`}
              />
            ))}
            {expandableBrands.map((b) => (
              <CheckRow
                key={b.label}
                label={b.label}
                count={b.count}
                checked={filters.marca.some(v=>findSelectedBrandFromField(v)?.canonical===b.label)}
                onToggle={() => onToggle("marca", b.label)}
                testId={`filter-marca-${b.label}`}
              />
            ))}
            {visibleBrands.length === 0 && (
              <p className="px-1 py-2 text-xs text-muted-foreground">
                Nenhuma marca encontrada
              </p>
            )}
          </div>
          {!brandQuery && otherBrands.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllBrands((s) => !s)}
              data-testid="button-ver-mais-marcas"
              className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary"
            >
              {showAllBrands ? "Ver menos marcas" : "Outras marcas"}
              {showAllBrands ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </Section>

        {/* Cor: exibida somente quando produtos carregados têm primaryColor. */}
        {facets.colors.length > 0 && (
          <Section title="Cor">
            <div className="space-y-0.5">
              {facets.colors.map((color) => (
                <CheckRow
                  key={color.value}
                  label={color.label}
                  count={color.count}
                  checked={filters.cor.includes(color.value)}
                  onToggle={() => onToggle("cor", color.value)}
                  testId={`filter-cor-${color.value}`}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Tamanho */}
        {facets.sizes.length > 0 && (
          <Section title="Tamanho">
            <div className="grid grid-cols-4 gap-1.5">
              {facets.sizes.map((s) => {
                const selected = filters.tamanho.includes(s.label);
                return (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => onToggle("tamanho", s.label)}
                    aria-pressed={selected}
                    className={
                      selected
                        ? "rounded-md bg-primary py-1.5 text-sm font-semibold text-primary-foreground"
                        : "rounded-md border border-border py-1.5 text-sm text-foreground hover-elevate"
                    }
                    data-testid={`filter-tamanho-${s.label}`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* Desconto */}
        <Section title="Desconto">
          <div className="space-y-0.5">
            {DESCONTO_BUCKETS.map((b) => (
              <CheckRow
                key={b.label}
                label={b.label}
                count={facets.desconto[b.label]}
                checked={filters.desconto.includes(b.label)}
                onToggle={() => onToggle("desconto", b.label)}
                testId={`filter-desconto-${b.label}`}
              />
            ))}
          </div>
        </Section>

        {/* Preço */}
        <Section title="Preço">
          <div className="relative mb-4 mt-2 h-4">
            <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-muted" />
            <div
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary"
              style={{ left: `${leftPct}%`, right: `${100 - rightPct}%` }}
            />
            <input
              type="range"
              min={priceMin}
              max={priceMax}
              value={price[0]}
              onChange={(e) => setMin(e.target.value)}
              className="beup-range"
              aria-label="Preço mínimo"
              data-testid="range-price-min"
            />
            <input
              type="range"
              min={priceMin}
              max={priceMax}
              value={price[1]}
              onChange={(e) => setMax(e.target.value)}
              className="beup-range"
              aria-label="Preço máximo"
              data-testid="range-price-max"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="flex-1">
              <span className="mb-1 block text-[11px] text-muted-foreground">Mínimo:</span>
              <div className="flex items-center rounded-md border border-border px-2 py-1.5">
                <span className="mr-1 text-xs text-muted-foreground">R$</span>
                <input
                  type="number"
                  min={priceMin}
                  max={priceMax}
                  value={filters.price?.[0] ?? ""}
                  placeholder={String(price[0])}
                  onChange={(e) => setMin(e.target.value)}
                  className="w-full bg-transparent text-xs text-foreground outline-none"
                  data-testid="input-price-min"
                />
              </div>
            </label>
            <label className="flex-1">
              <span className="mb-1 block text-[11px] text-muted-foreground">Máximo:</span>
              <div className="flex items-center rounded-md border border-border px-2 py-1.5">
                <span className="mr-1 text-xs text-muted-foreground">R$</span>
                <input
                  type="number"
                  min={priceMin}
                  max={priceMax}
                  value={filters.price?.[1] ?? ""}
                  placeholder={String(price[1])}
                  onChange={(e) => setMax(e.target.value)}
                  className="w-full bg-transparent text-xs text-foreground outline-none"
                  data-testid="input-price-max"
                />
              </div>
            </label>
          </div>
        </Section>

        {/* Frete Grátis */}
        <Section title="Frete Grátis">
          <div className="space-y-0.5">
            {FRETE_OPTIONS.map((opt) => (
              <CheckRow
                key={opt}
                label={opt}
                count={facets.frete[opt]}
                checked={filters.frete.includes(opt)}
                onToggle={() => onToggle("frete", opt)}
                testId={`filter-frete-${opt}`}
              />
            ))}
          </div>
        </Section>

        {/* Gênero */}
        {facets.generos.length > 0 && (
          <Section title="Gênero">
            <div className="space-y-0.5">
              {facets.generos.map((g) => (
                <CheckRow
                  key={g.label}
                  label={g.label}
                  count={g.count}
                  checked={demographicSelection("genero", filters.genero).includes(g.value)}
                  onToggle={() => onToggle("genero", g.value)}
                  testId={`filter-genero-${g.value}`}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Idade */}
        {facets.idades.length > 0 && (
          <Section title="Idade">
            <div className="space-y-0.5">
              {facets.idades.map((i) => (
                <CheckRow
                  key={i.label}
                  label={i.label}
                  count={i.count}
                  checked={demographicSelection("idade", filters.idade).includes(i.value)}
                  onToggle={() => onToggle("idade", i.value)}
                  testId={`filter-idade-${i.value}`}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Avaliação */}
        {AVALIACAO_BUCKETS.some((b) => facets.avaliacoes[b.label] > 0) && (
          <Section title="Avaliação">
            <div className="space-y-0.5">
              {AVALIACAO_BUCKETS.filter((b) => facets.avaliacoes[b.label] > 0).map((b) => {
                const checked = filters.avaliacao.includes(b.label);
                return (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => onToggle("avaliacao", b.label)}
                    className="group flex w-full items-center justify-between rounded-md px-1 py-1.5 hover-elevate"
                    data-testid={`filter-avaliacao-${b.min}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-[4px] border transition-colors"
                        style={{
                          borderColor: checked ? "hsl(var(--primary))" : "hsl(var(--input))",
                          backgroundColor: checked ? "hsl(var(--primary))" : "transparent",
                        }}
                      >
                        {checked && <Check className="h-3 w-3 text-primary-foreground" />}
                      </span>
                      <span className="flex items-center gap-1 text-left text-sm leading-tight text-foreground">
                        {Array.from({ length: b.min }).map((_, i) => (
                          <Star
                            key={i}
                            className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400"
                          />
                        ))}
                        <span className="ml-0.5">ou mais</span>
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-xs text-muted-foreground">
                      ({facets.avaliacoes[b.label]})
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* Tipo de Uso */}
        {sports.length > 0 && (
          <Section title="Esportes">
            <div className="space-y-0.5">
              {sports.map((m) => (
                <CheckRow
                  key={m.label}
                  label={m.label}
                  count={m.count}
                  checked={filters.modalidade.includes(m.label)}
                  onToggle={() => onToggle("modalidade", m.label)}
                  testId={`filter-modalidade-${m.label}`}
                />
              ))}
            </div>
          </Section>
        )}

        {/* Lojas: estabelecimentos comerciais, não redes de afiliados */}
        {(facets.merchants?.length ?? 0) > 0 && (
          <Section title="Lojas">
            {facets.merchants!.map((store) => (
              <CheckRow key={store.label} label={store.label} count={store.count}
                checked={filters.loja.includes(store.label)}
                onToggle={() => onToggle("loja", store.label)}
                testId={`filter-loja-${store.label}`} />
            ))}
          </Section>
        )}


      </div>
    </aside>
  );
}
