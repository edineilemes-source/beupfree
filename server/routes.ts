import { createMasterIdentityRouter } from "./productIdentity/routes";
import { createProductKnowledgeRouter } from "./productIntelligence/knowledgeRoutes";
import { createTechnicalCatalogRouter } from "./productIntelligence/technicalRoutes";
import {createCompilerV3HomologRouter} from "./productIntelligence/compilerV3Homolog";
import {createCompilerV2HomologRouter} from "./productIntelligence/compilerV2Homolog";
import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import {
  askPerplexity,
  classifyProduct,
  searchProductInfo,
} from "./services/perplexity";
import { authSession } from "./auth/session";
import { createAuthRouter } from "./auth/routes";
import { userRepository } from "./auth/userRepository";
import { createFavoritesRouter } from "./favorites/routes";
import { favoritesRepository } from "./favorites/repository";
import { createCurationSourcesRouter } from "./curationSources/routes";
import { createAwinFeedUploadRouter } from "./curationSources/awinFeedUpload";
import { curationSourcesRepository } from "./curationSources/repository";
import {createPublicDemoGuard} from "./publicDemo";
import { createCatalogPreviewRouter } from "./catalogPreview/routes";
import { operationalPublicAffiliateClickHandler, operationalPublicCatalogHandler, operationalPublicProductDetailHandler } from "./publicCatalog/operational";

export async function registerRoutes(app: Express): Promise<Server> {
  app.set("trust proxy", 1);
  app.use("/api/master-identities", createMasterIdentityRouter());
  app.use("/api/product-knowledge", createProductKnowledgeRouter());
  app.use("/api/assistant/technical", createTechnicalCatalogRouter());
  // Isolated, strictly read-only, only active on the 5015 preview profile.
  app.use("/api/homolog/compiler-v2",createCompilerV2HomologRouter());
  app.use("/api/homolog/compiler-v3",createCompilerV3HomologRouter());
  app.use(authSession());
  app.use(createPublicDemoGuard());
  app.use("/api/auth", createAuthRouter(userRepository));
  app.use("/api/favorites", createFavoritesRouter(favoritesRepository));
  app.use("/api/catalog-preview", createCatalogPreviewRouter());
  // Segue o padrão administrativo atual, que ainda não possui autorização própria.
  app.use("/api/admin/curation-sources", createCurationSourcesRouter(curationSourcesRepository));
  app.use("/api/admin/awin-feeds", createAwinFeedUploadRouter());

  // ============ PUBLIC: CATALOG (products + offers) ============

  app.get("/api/products", operationalPublicCatalogHandler, (_req,res)=>res.status(503).json({error:"Catálogo operacional não configurado"}));

  app.get("/api/products/:id", operationalPublicProductDetailHandler, (_req,res)=>res.status(503).json({error:"Catálogo operacional não configurado"}));
  // ============ PUBLIC: AFFILIATE CLICK TRACKING ============

  app.get("/api/click/:offerId", operationalPublicAffiliateClickHandler, (_req,res)=>res.status(404).json({error:"Oferta não disponível"}));
  // ============ CATEGORIES & BRANDS ============

  app.get("/api/categories", async (req, res) => {
    try {
      const cats = await storage.getCategories();
      res.json(cats);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/brands", async (req, res) => {
    try {
      const b = await storage.getBrands();
      res.json(b);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============ NEWSLETTER ============

  app.post("/api/newsletter/subscribe", async (req, res) => {
    try {
      const { email, name } = req.body;
      if (!email) return res.status(400).json({ error: "Email é obrigatório" });

      const alreadySubscribed = await storage.isSubscribed(email);
      if (alreadySubscribed) return res.json({ success: true, message: "Você já está inscrito!" });

      await storage.subscribeNewsletter({ email, name });
      res.json({ success: true, message: "Inscrito com sucesso!" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============ SEARCH ============

  app.post("/api/search/log", async (req, res) => {
    try {
      const { query, filters, resultsCount, sessionId, clickedProductId } = req.body;
      await storage.logSearch({ query, filters, resultsCount, sessionId, clickedProductId });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/search/popular", async (req, res) => {
    try {
      const popular = await storage.getPopularSearches(10);
      res.json(popular);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ============ AI (PERPLEXITY) ============

  app.post("/api/ai/ask", async (req, res) => {
    try {
      const { question, systemPrompt } = req.body;
      if (!question) return res.status(400).json({ error: "Campo 'question' é obrigatório" });
      const result = await askPerplexity(question, systemPrompt);
      res.json(result);
    } catch (error: any) {
      console.error("Erro ao consultar Perplexity:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/classify", async (req, res) => {
    try {
      const { title, description } = req.body;
      if (!title) return res.status(400).json({ error: "Campo 'title' é obrigatório" });
      const classification = await classifyProduct(title, description);
      res.json(classification);
    } catch (error: any) {
      console.error("Erro ao classificar produto:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/search-product", async (req, res) => {
    try {
      const { productName, brand } = req.body;
      if (!productName || !brand) return res.status(400).json({ error: "Campos 'productName' e 'brand' são obrigatórios" });
      const info = await searchProductInfo(productName, brand);
      res.json(info);
    } catch (error: any) {
      console.error("Erro ao buscar informações:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // ============ HEALTH & INIT ============

  app.get("/api/health", async (req, res) => {
    try {
      const cats = await storage.getCategories();
      const b = await storage.getBrands();
      const prods = await storage.getProducts({ limit: 1 });

      res.json({
        status: "ok",
        database: "connected",
        perplexityConfigured: !!process.env.PERPLEXITY_API_KEY,
        stats: { categories: cats.length, brands: b.length, products: prods.length > 0 ? "has_products" : "empty" },
      });
    } catch (error: any) {
      res.json({
        status: "ok",
        database: "error",
        perplexityConfigured: !!process.env.PERPLEXITY_API_KEY,
        error: error.message,
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
