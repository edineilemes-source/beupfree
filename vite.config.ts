import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

function partnerVerificationMeta() {
  return {
    name: "partner-verification-meta",
    transformIndexHtml() {
      const token = process.env.AWIN_VERIFICATION_TOKEN?.trim();
      if (!token) return [];
      return [{
        tag: "meta",
        attrs: { name: "awin-verification", content: token },
        injectTo: "head" as const,
      }];
    },
  };
}

export default defineConfig({
  cacheDir: path.resolve(import.meta.dirname, ".cache/vite"),
  // Offline validation can explicitly use an empty directory instead of loading .env.
  envDir: process.env.UPPULSE_VITE_ENV_DIR,
  define: {
    "import.meta.env.PUBLIC_DEMO_MODE": JSON.stringify(
      process.env.PUBLIC_DEMO_MODE === "true" ? "true" : "false",
    ),
    "import.meta.env.PUBLIC_CONTACT_EMAIL": JSON.stringify(
      process.env.PUBLIC_CONTACT_EMAIL ?? "",
    ),
    "import.meta.env.UPPULSE_MAIN_CURATOR_PREVIEW": JSON.stringify(
      process.env.CODESPACES === "true" && process.env.PORT === "5016" &&
      process.env.UPPULSE_PRODUCTION_RELEASE === "false" &&
      process.env.PGOPTIONS === "-c default_transaction_read_only=on" &&
      process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY === "true" &&
      /^[a-f0-9]{40}$/.test(process.env.UPPULSE_PREVIEW_SOURCE_SHA ?? "") ? "true" : "false"
    ),
    "import.meta.env.UPPULSE_CATALOG_PREVIEW_ENABLED": JSON.stringify(
      process.env.UPPULSE_CATALOG_PREVIEW_ENABLED === "true" ? "true" : "false",
    ),
  },
  plugins: [
    react(),
    partnerVerificationMeta(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
