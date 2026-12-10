import { lazy, Suspense } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Marca from "@/pages/Marca";
const CurationSources = lazy(() => import("@/pages/CurationSources"));
const AwinFeedUpload = lazy(() => import("@/pages/AwinFeedUpload"));
import NotFound from "@/pages/not-found";
import CatalogV2 from "@/pages/CatalogV2";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { AuthProvider } from "@/context/AuthContext";
import DemoProductDialogHost from "@/components/DemoProductDialog";
import HowItWorks from "@/pages/HowItWorks";
import About from "@/pages/About";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import TermsOfUse from "@/pages/TermsOfUse";
import Contact from "@/pages/Contact";
import { PUBLIC_DEMO_MODE, MAIN_CURATOR_PREVIEW } from "@/lib/publicDemo";
import ScrollToTop from "@/components/ScrollToTop";
const CatalogPreview = lazy(() => import("@/pages/CatalogPreview"));
const HomologacaoGeral = lazy(() => import("@/pages/HomologacaoGeral"));
const CompiladorV3Homolog = lazy(() => import("@/pages/CompiladorV3Homolog"));
const CompiladorV2Homolog = lazy(() => import("@/pages/CompiladorV2Homolog"));

const CATALOG_PREVIEW_ENABLED = import.meta.env.UPPULSE_CATALOG_PREVIEW_ENABLED === "true";

function Router() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted-foreground" role="status">Carregando…</div>}>
    <Switch>
      <Route path="/" component={CatalogV2} />
      <Route path="/catalogo" component={CatalogV2} />
      <Route path="/como-funciona" component={HowItWorks} />
      <Route path="/sobre" component={About} />
      <Route path="/politica-de-privacidade" component={PrivacyPolicy} />
      <Route path="/termos-de-uso" component={TermsOfUse} />
      <Route path="/contato" component={Contact} />
      <Route path="/marca/:slug" component={Marca} />
      {!PUBLIC_DEMO_MODE && <Route path="/admin/curadoria/listas" component={CurationSources} />}
      {(!PUBLIC_DEMO_MODE || MAIN_CURATOR_PREVIEW) && <Route path="/admin/curadoria/feeds" component={AwinFeedUpload} />}
      <Route path="/catalogo-v2" component={CatalogV2} />
      {import.meta.env.DEV && import.meta.env.VITE_UPPULSE_37_PREVIEW === "true" && <Route path="/homologacao" component={HomologacaoGeral} />}
      {import.meta.env.DEV && import.meta.env.VITE_UPPULSE_37_PREVIEW === "true" && <Route path="/compilador-v2" component={CompiladorV2Homolog} />}
      {import.meta.env.DEV && import.meta.env.VITE_UPPULSE_37_PREVIEW === "true" && <Route path="/compilador-v3" component={CompiladorV3Homolog} />}
      {CATALOG_PREVIEW_ENABLED && <Route path="/dev/catalogo-dafiti" component={CatalogPreview} />}
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <FavoritesProvider>
            <Toaster />
            <ScrollToTop />
            <DemoProductDialogHost />
            <Router />
          </FavoritesProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
