#!/usr/bin/env python3
"""Release-tree gate; no prototype or obsolete executable integration."""
import pathlib,subprocess,re
paths=subprocess.check_output(["git","ls-files"],text=True).splitlines()
blocked=("artifacts/mockup-sandbox/","attached_assets/Pasted-","attached_assets/screenshots/","server/integrations/mercadolivre/")
old={"client/src/lib/mercadoLivre.ts","server/curationSources/mercadoLivreCollector.ts","server/services/mercadolivre.ts","server/services/mlBrandCollector.ts","server/services/mlCollectionsCollector.ts","server/services/mlScraper.ts","server/jobs/collect.ts","server/jobs/collectCollections.ts","server/jobs/scheduler.ts","server/routes/adminCollections.ts","server/routes/dealSections.ts","server/routes/brandSections.ts","client/src/pages/AdminTriagem.tsx","client/src/pages/Triagem.tsx",".replit"}
bad=[p for p in paths if p in old or p.startswith(blocked)]
if bad:raise SystemExit("OBSOLETE_RELEASE_PATHS: "+", ".join(bad))
for p in paths:
 if not p.startswith(("server/","client/src/","shared/")) or not p.endswith((".ts",".tsx")) or ".test." in p:continue
 content=pathlib.Path(p).read_text()
 if re.search(r"https?://[^\s\"'\x60]*mercadol(?:ivre|ibre)\.",content,re.I):bad.append(p)
 if re.search(r"from\s+[\"'][^\"']*(?:mlScraper|mlCollectionsCollector|mlBrandCollector|mercadoLivreCollector|mercadoLivre)[\"']",content,re.I):bad.append(p)
if bad:raise SystemExit("OBSOLETE_RUNTIME_REFERENCES: "+", ".join(sorted(set(bad))))
print("UPPULSE_RELEASE_TREE_OK")
