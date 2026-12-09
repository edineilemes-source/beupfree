import assert from "node:assert/strict";
import test from "node:test";
import {initializePreviewSessionSecret} from "./previewSession";
const url="postgresql://fixture:fixture@127.0.0.1:5436/uppulse_catalog";
const base={NODE_ENV:"production",CODESPACES:"true",PORT:"5016",UPPULSE_PRODUCTION_RELEASE:"false",UPPULSE_DISABLE_EXTERNAL_JOBS:"true",PUBLIC_DEMO_MODE:"true",UPPULSE_PUBLIC_CATALOG_SOURCE:"operational",UPPULSE_PUBLIC_CATALOG_APPROVED:"true",UPPULSE_PREVIEW_BRAND_POLICY_ONLY:"true",PGOPTIONS:"-c default_transaction_read_only=on",UPPULSE_PREVIEW_SOURCE_SHA:"a".repeat(40),DATABASE_URL:url,AWIN_CURATOR_DATABASE_URL:url};
test("pinned read-only preview receives an unpredictable process-local key",()=>{
 const first:NodeJS.ProcessEnv={...base},second:NodeJS.ProcessEnv={...base};
 assert.equal(initializePreviewSessionSecret(first),true);
 assert.equal(initializePreviewSessionSecret(second),true);
 assert.equal(first.SESSION_SECRET?.length,64);
 assert.notEqual(first.SESSION_SECRET,second.SESSION_SECRET);
 const key=first.SESSION_SECRET;
 assert.equal(initializePreviewSessionSecret(first),false);
 assert.equal(first.SESSION_SECRET,key);
});
test("every scope guard is required; production never receives an implicit key",()=>{
 for(const key of Object.keys(base)){
  const env:NodeJS.ProcessEnv={...base};delete env[key];
  assert.equal(initializePreviewSessionSecret(env),false,key);
  assert.equal(env.SESSION_SECRET,undefined,key);
 }
 for(const overrides of [{UPPULSE_PRODUCTION_RELEASE:"true"},{PORT:"5000"},{PGOPTIONS:""},{DATABASE_URL:url.replace("5436","5432"),AWIN_CURATOR_DATABASE_URL:url.replace("5436","5432")},{DATABASE_URL:url+"?options=bad",AWIN_CURATOR_DATABASE_URL:url+"?options=bad"}]){
  const env:NodeJS.ProcessEnv={...base,...overrides};
  assert.equal(initializePreviewSessionSecret(env),false);
  assert.equal(env.SESSION_SECRET,undefined);
 }
 const existing={...base,SESSION_SECRET:"provided"};
 assert.equal(initializePreviewSessionSecret(existing),false);
 assert.equal(existing.SESSION_SECRET,"provided");
});
