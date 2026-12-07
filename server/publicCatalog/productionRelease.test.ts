import assert from "node:assert/strict";
import test from "node:test";
import {assertProductionReleaseConfig,isPrivateReleasePath,createProductionReleaseBoundary} from "./productionRelease";
const env={NODE_ENV:"production",PUBLIC_DEMO_MODE:"true",UPPULSE_PRODUCTION_RELEASE:"true",UPPULSE_DISABLE_EXTERNAL_JOBS:"true",UPPULSE_PUBLIC_CATALOG_SOURCE:"operational",UPPULSE_PUBLIC_CATALOG_APPROVED:"true",DATABASE_URL:"postgresql://app:password@db.example/uppulse",AWIN_CURATOR_DATABASE_URL:"postgresql://reader:password@db.example/uppulse",SESSION_SECRET:"x".repeat(48)};
test("production requires operational catalog, no legacy jobs, separate reader, secure configuration",()=>{
 assert.doesNotThrow(()=>assertProductionReleaseConfig(env));
 for(const patch of [{CODESPACES:"true"},{PUBLIC_DEMO_MODE:"false"},{UPPULSE_DISABLE_EXTERNAL_JOBS:"false"},{UPPULSE_PUBLIC_CATALOG_APPROVED:"false"},{SESSION_SECRET:"weak"},{DATABASE_URL:""},{AWIN_CURATOR_DATABASE_URL:env.DATABASE_URL}]){
  assert.throws(()=>assertProductionReleaseConfig({...env,...patch}),/RELEASE_CONFIG_REQUIRED/);
 }
 assert.doesNotThrow(()=>assertProductionReleaseConfig({}));
});
test("production boundary blocks private paths before router mount, keeps public checkout redirects",()=>{
 for(const p of ["/admin","/API/ADMIN/awin-feeds","/api/master-identities/list","/api/assistant/technical","/api/homolog/compiler-v3","/api/catalog-preview","/api/ml/auth","/api/init"])assert.equal(isPrivateReleasePath(p),true,p);
 for(const p of ["/","/api/products","/api/products/one","/api/click/one","/api/auth/login","/api/favorites","/api/health"])assert.equal(isPrivateReleasePath(p),false,p);
 let next=0,status=0;
 const res={status(n:number){status=n;return this},json(){return this}} as any;
 createProductionReleaseBoundary(env)({path:"/API/ADMIN"} as any,res,()=>{next++});
 assert.equal(status,404);assert.equal(next,0);
 createProductionReleaseBoundary({})({path:"/api/admin"} as any,res,()=>{next++});assert.equal(next,1);
});
