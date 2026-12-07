import type {RequestHandler} from "express";
import {resolvePublicCatalogSource} from "./policy";
export const isProductionRelease=(env:NodeJS.ProcessEnv=process.env)=>env.UPPULSE_PRODUCTION_RELEASE==="true";
function postgres(value?:string){try{const u=new URL(value??"");return ["postgres:","postgresql:"].includes(u.protocol)&&Boolean(u.hostname&&u.username&&u.password&&u.pathname.length>1)?u:null;}catch{return null;}}
/** Explicit launch-only guard. Never auto-enable operational publishing. */
export function assertProductionReleaseConfig(env:NodeJS.ProcessEnv=process.env){
 if(!isProductionRelease(env))return;
 const app=postgres(env.DATABASE_URL),catalog=postgres(env.AWIN_CURATOR_DATABASE_URL);
 if(env.NODE_ENV!=="production"||env.CODESPACES==="true"||env.PUBLIC_DEMO_MODE!=="true"||env.UPPULSE_DISABLE_EXTERNAL_JOBS!=="true"||
    resolvePublicCatalogSource(env)!=="operational"||!app||!catalog||app.username===catalog.username||
    (env.SESSION_SECRET??"").length<32)
  throw Error("UPPULSE_PRODUCTION_RELEASE_CONFIG_REQUIRED");
}
const privatePrefixes=["/admin","/api/admin","/api/ml","/api/ai","/api/init","/api/master-identities","/api/product-knowledge","/api/assistant","/api/homolog","/api/catalog-preview"];
export function isPrivateReleasePath(path:string){
 // Express's routes are case-insensitive by default.
 const p=path.toLowerCase();
 return privatePrefixes.some(prefix=>p===prefix||p.startsWith(prefix+"/"));
}
export function createProductionReleaseBoundary(env:NodeJS.ProcessEnv=process.env):RequestHandler{
 return (req,res,next)=>{
  if(isProductionRelease(env)&&isPrivateReleasePath(req.path))return res.status(404).json({error:"Recurso não disponível"});
  next();
 };
}
