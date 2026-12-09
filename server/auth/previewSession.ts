import {randomBytes} from "node:crypto";

/** Only the pinned read-only Codespaces distribution preview can use an
 * ephemeral per-process session key. Production always requires a provisioned
 * secret; no hard-coded key or credential is written to disk or logs. */
export function isReadOnlyMainPreview(env:NodeJS.ProcessEnv=process.env):boolean {
 if(env.NODE_ENV!=="production"||env.CODESPACES!=="true"||
    env.PORT!=="5016"||env.UPPULSE_PRODUCTION_RELEASE!=="false"||
    env.UPPULSE_DISABLE_EXTERNAL_JOBS!=="true"||env.PUBLIC_DEMO_MODE!=="true"||
    env.UPPULSE_PUBLIC_CATALOG_SOURCE!=="operational"||env.UPPULSE_PUBLIC_CATALOG_APPROVED!=="true"||
    env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY!=="true"||
    env.PGOPTIONS!=="-c default_transaction_read_only=on"||
    !/^[a-f0-9]{40}$/.test(env.UPPULSE_PREVIEW_SOURCE_SHA??"")||
    !env.DATABASE_URL||env.DATABASE_URL!==env.AWIN_CURATOR_DATABASE_URL)return false;
 try{
  const db=new URL(env.DATABASE_URL);
  if(!["postgres:","postgresql:"].includes(db.protocol)||db.hostname!=="127.0.0.1"||db.port!=="5436"||db.pathname!=="/uppulse_catalog"||db.search||db.hash)return false;
 }catch{return false;}
 return true;
}
export function initializePreviewSessionSecret(env:NodeJS.ProcessEnv=process.env):boolean {
 if(env.SESSION_SECRET||!isReadOnlyMainPreview(env))return false;
 env.SESSION_SECRET=randomBytes(48).toString("base64url");
 return true;
}
