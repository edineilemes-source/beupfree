import { Search, User, Heart, ShoppingCart, Settings, Sparkles } from "lucide-react";
import CatalogAssistant from "@/components/CatalogAssistant";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { NEON, DARK, DARK_NAV, alpha } from "@/lib/brand";
import logoUrl from "@assets/logo_uppulse_hd_transparent.png";
import FavoritesDrawer from "@/components/FavoritesDrawer";
import { useFavorites } from "@/context/FavoritesContext";
import { useAuth } from "@/context/AuthContext";
import AuthDialog from "@/components/AuthDialog";
import { PUBLIC_DEMO_MODE, MAIN_CURATOR_PREVIEW } from "@/lib/publicDemo";

import { catalogLocation, structuredQuerySearch } from "@/lib/catalogState";

const SEARCH_BORDER = "hsl(160 55% 38%)";

const NAV: { label: string; href: string }[] = [
  { label: "Masculino", href: "/catalogo?genero=masculino" },
  { label: "Feminino", href: "/catalogo?genero=feminino" },
  { label: "Infantil", href: "/catalogo?idade=infantil" },
  { label: "Acessórios", href: "/catalogo?tipo=Acessórios" },
  { label: "Marcas", href: "/catalogo" },
];

export default function Header() {
  const headerRef = useRef<HTMLElement>(null);
  const { favorites } = useFavorites();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const search = useSearch();
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(search);
  const officialQuery = searchParams.get("busca");
  const urlQuery = officialQuery?.trim()
    ? officialQuery
    : searchParams.get("q") ?? "";
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"login" | "register">("login");

  // Mantém o campo em sincronia quando a busca é limpa/alterada pela URL
  useEffect(() => {
    setSearchQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    const openRegister = () => { setAuthInitialMode("register"); setAuthOpen(true); };
    window.addEventListener("beupfree:open-auth-register", openRegister);
    return () => window.removeEventListener("beupfree:open-auth-register", openRegister);
  }, []);

  // Keep the sticky filters below the actual header even when its rows wrap.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--uppulse-header-height", `${Math.ceil(header.getBoundingClientRect().height)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => { observer.disconnect(); root.style.removeProperty("--uppulse-header-height"); };
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // The URL contains all persistent filters, including either price bound.
    setLocation(catalogLocation(structuredQuerySearch(search, searchQuery)));
  };

  return (
    <header ref={headerRef} className="sticky top-0 z-50" data-testid="storefront-header">
      {/* Main header */}
      <div className="relative overflow-hidden" style={{ backgroundColor: DARK }}>
        {/* diagonal green streaks */}
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            background: `linear-gradient(115deg, transparent 50%, ${alpha(NEON, 0.08)} 54%, transparent 58%), linear-gradient(115deg, transparent 66%, ${alpha(NEON, 0.06)} 70%, transparent 74%), linear-gradient(115deg, transparent 82%, ${alpha(NEON, 0.05)} 86%, transparent 90%)`,
          }}
        />
        <div className="relative flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          {/* Logo */}
          <Link href="/">
            <div
              className="flex flex-shrink-0 cursor-pointer items-center"
              data-testid="link-logo"
            >
              <img
                src={logoUrl}
                alt="UpPulse"
                className="h-[67px] w-auto sm:h-[90px] md:h-28"
                // Preserve original athlete, lettering and upper yellow strokes; mask only the two straplines.
                style={{ clipPath: "polygon(0 0, 100% 0, 100% 72%, 26.5% 72%, 26.5% 88%, 0 88%)" }}
                data-testid="img-logo"
              />
            </div>
          </Link>

          <button type="button" className="order-last rounded-md border px-3 py-2 text-sm font-semibold md:order-none" style={{borderColor:NEON,color:NEON}} onClick={()=>setAssistantOpen(true)} data-testid="open-catalog-assistant" aria-label="Conversar com consultor UpPulse"><span className="flex items-center gap-2"><Sparkles className="h-4 w-4"/> Consultor IA</span></button>
          {/* Search */}
          <form
            onSubmit={submitSearch}
            className="relative order-last w-full min-w-0 flex-1 md:order-none md:w-auto md:max-w-[440px]"
          >
            <Input
              type="search"
              aria-label="Buscar produtos"
              placeholder="Buscar produtos..."
              className="h-11 w-full rounded-full border bg-white/5 pl-5 pr-12 text-white placeholder:text-white/50"
              style={{ borderColor: SEARCH_BORDER }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="input-search"
            />
            <button
              type="submit"
              aria-label="Buscar"
              className="absolute right-4 top-1/2 -translate-y-1/2"
              data-testid="button-search"
            >
              <Search className="h-5 w-5" style={{ color: NEON }} />
            </button>
          </form>

          {/* Account / Favorites / Cart */}
          <div className="ml-auto flex flex-shrink-0 items-center gap-3 text-white sm:gap-5">
            {isLoading ? (
              <div className="flex min-w-[54px] flex-col items-center gap-1 px-2 py-1" aria-live="polite">
                <User className="h-6 w-6 opacity-50" />
                <span className="sr-only">Verificando sessão</span>
                <span aria-hidden="true" className="h-3 w-10 animate-pulse rounded bg-white/20" />
              </div>
            ) : isAuthenticated ? (
              <div
                className="flex max-w-40 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 sm:max-w-52 sm:px-3"
                data-testid="item-usuario"
              >
                <User className="h-6 w-6 flex-none" aria-hidden="true" />
                <div className="min-w-0 text-left">
                  <span className="block truncate text-[11px] font-medium" title={user?.name}>
                    Olá, {user?.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="mt-0.5 block rounded text-[11px] font-semibold text-white/75 underline-offset-2 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    data-testid="button-sair"
                  >
                    Sair
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setAuthInitialMode("login"); setAuthOpen(true); }}
                className="flex flex-col items-center gap-1 rounded-md px-2 py-1 hover-elevate active-elevate-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                data-testid="item-entrar"
              >
                <User className="h-6 w-6" />
                <span className="text-[11px] font-medium">Entrar</span>
              </button>
            )}
            <button
              type="button"
              aria-label={`Abrir Favoritos, ${favorites.length} ${favorites.length === 1 ? "produto salvo" : "produtos salvos"}`}
              onClick={() => setFavoritesOpen(true)}
              className="flex flex-col items-center gap-1 rounded-md px-2 py-1 hover-elevate active-elevate-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              data-testid="item-favoritos"
            >
              <span className="relative">
                <Heart className="h-6 w-6" />
                <span
                  className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-black"
                  style={{ backgroundColor: NEON }}
                  data-testid="text-favorites-count"
                >
                  {favorites.length}
                </span>
              </span>
              <span className="text-[11px] font-medium">Favoritos</span>
            </button>
            {!PUBLIC_DEMO_MODE && <div
              className="flex flex-col items-center gap-1 px-2 py-1"
              data-testid="item-carrinho"
            >
              <span className="relative">
                <ShoppingCart className="h-6 w-6" />
                <span
                  className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-black"
                  style={{ backgroundColor: NEON }}
                  data-testid="text-cart-count"
                >
                  0
                </span>
              </span>
              <span className="text-[11px] font-medium">Carrinho</span>
            </div>}
            {(!PUBLIC_DEMO_MODE || MAIN_CURATOR_PREVIEW) && <Link href="/admin/curadoria/feeds">
              <div
                className="flex cursor-pointer flex-col items-center gap-1 rounded-md px-2 py-1 hover-elevate active-elevate-2"
                data-testid="link-curadoria"
              >
                <Settings className="h-6 w-6" />
                <span className="text-[11px] font-medium">Curadoria</span>
              </div>
            </Link>}
          </div>
        </div>
      </div>

      {/* Dark green nav */}
      <nav style={{ backgroundColor: DARK_NAV }}>
        <div className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-2 text-[13px] font-semibold uppercase tracking-wide sm:justify-between sm:gap-x-4 md:px-8">
          {NAV.map((item) => (
            <Link key={item.label} href={item.href}>
              <span
                className="cursor-pointer text-white/85"
                data-testid={`link-${item.label.toLowerCase()}`}
              >
                {item.label}
              </span>
            </Link>
          ))}
          <Link href="/catalogo">
            <span
              className="cursor-pointer"
              style={{ color: NEON }}
              data-testid="link-ofertas"
            >
              % Desconto
            </span>
          </Link>
        </div>
      </nav>
      <FavoritesDrawer open={favoritesOpen} onOpenChange={setFavoritesOpen} />
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} initialMode={authInitialMode} />
      <CatalogAssistant open={assistantOpen} onOpenChange={setAssistantOpen} initialQuery={searchQuery} />
    </header>
  );
}
