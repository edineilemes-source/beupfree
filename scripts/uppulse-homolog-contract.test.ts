import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {SELECTED_FOOTWEAR_BRANDS,selectedBrandFacets} from "../shared/product-knowledge/brand-policy";
import {SPORT_FILTER_OPTIONS} from "../shared/product-knowledge/sports-taxonomy";
import {compileProductName,interpretProductSearch} from "../shared/product-knowledge/compiler";

const source=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");

test("unified homolog contains the exact 37 brand / 21 sport policies and canonical compiler",()=>{
 assert.equal(SELECTED_FOOTWEAR_BRANDS.length,37);
 assert.equal(new Set(SELECTED_FOOTWEAR_BRANDS.map(x=>x.canonical)).size,37);
 assert.equal(SPORT_FILTER_OPTIONS.length,21);
 assert.equal(new Set(SPORT_FILTER_OPTIONS).size,21);
 for(const name of ["Nike","Olympikus","Oakley","Bull Terrier","Salomon","The North Face","Lacoste"])
  assert.ok(selectedBrandFacets([]).some(x=>x.label===name),name);
 for(const name of ["Futebol Society","Futebol de Salão (Futsal)","Tennis","Corrida e Caminhada"])
  assert.ok(SPORT_FILTER_OPTIONS.includes(name),name);
 const compiled=compileProductName("Olimpikus Corre 4 tamanho 40","Olympikus");
 assert.equal(compiled.brand,"Olympikus");
 assert.equal(compiled.generation,"4");
 assert.equal(compiled.size,"40");
 assert.equal(interpretProductSearch("Nike Precision 8 tamanho 40").filters.tamanho,"40");
});
test("V1 reader and V2 shadow audit both exist without silently merging Product Master",()=>{
 for(const path of [
  "shared/product-knowledge/compiler.ts",
  "shared/product-knowledge/vocabulary.ts",
  "shared/product-knowledge/shadow.ts",
  "scripts/product-knowledge-shadow.ts",
  "scripts/product-knowledge-db-shadow.ts",
  "server/productIdentity/jobs.ts",
  "scripts/awin-partner-onboard.py",
  "server/curationSources/masterPipeline.ts",
  "server/publicCatalog/operational.ts",
  "server/catalogSearchProjection/repository.ts",
  "scripts/uppulse_codespace_agent.py",
  "scripts/uppulse_bridge_install.sh",
 ])assert.ok(existsSync(resolve(process.cwd(),path)),path);
 assert.match(source("client/src/lib/catalogState.ts"),/interpretProductSearch/);
 assert.match(source("shared/product-knowledge/shadow.ts"),/compileProductName/);
 assert.match(source("server/publicCatalog/operational.ts"),/selectedBrandsOnly/);
});
test("new 5015 preview remains read-only; production workflow/hostinger untouched",()=>{
 const agent=source("scripts/uppulse_codespace_agent.py");
 assert.match(agent,/HOMOLOG_BRANCH="homolog\/uppulse-consolidado-20261201"/);
 assert.match(agent,/PREVIEW_VERIFIED_CLONE_REQUIRED/);
 assert.match(agent,/default_transaction_read_only=on/);
 assert.match(agent,/UPPULSE_CURATOR_AUTO_PUBLISH.*false/);
 assert.match(agent,/AUDITAR_WORKTREE/);
 assert.match(source("scripts/uppulse_bridge_install.sh"),/homolog\/uppulse-consolidado-20261201/);
});

test("consumer storefront does not expose technical homologation controls",()=>{
 const page=source("client/src/pages/CatalogV2.tsx");
 assert.doesNotMatch(page,/HOMOLOGAÇÃO 5015|TESTE COMPLETO: TODAS AS FUNÇÕES|homologacao-link/);
 assert.match(page,/preview37&&!findSelectedBrandFromField/);
 assert.match(source("client/src/App.tsx"),/import\.meta\.env\.DEV[^\n]+path="\/homologacao"/);
});

test("main storefront uses only operational catalog and no legacy collection/scheduler",()=>{
 const routes=source("server/routes.ts");
 assert.doesNotMatch(routes,/mercadoLivreService|runCollectJob|startScheduler|registerAdminCollectionsRoutes|ensureDefaultMarketplace/);
 assert.match(routes,/operationalPublicCatalogHandler/);
 assert.match(source("client/src/pages/CatalogV2.tsx"),/response\.catalogSource!=="operational"/);
 assert.match(source("scripts/uppulse_codespace_agent.py"),/MAIN_BRANCH="main"/);
});

test("main preview preserves the current AWIN curation screen without opening production administration",()=>{
 assert.match(source("client/src/App.tsx"),/MAIN_CURATOR_PREVIEW\) && <Route path="\/admin\/curadoria\/feeds"/);
 assert.match(source("client/src/components/Header.tsx"),/MAIN_CURATOR_PREVIEW\) && <Link href="\/admin\/curadoria\/feeds"/);
 assert.match(source("server/curationSources/awinFeedUpload.ts"),/canProcess:!isReadOnlyMainPreview\(\)/);
 assert.match(source("server/auth/session.ts"),/isReadOnlyMainPreview\(\) \? new session.MemoryStore/);
});
