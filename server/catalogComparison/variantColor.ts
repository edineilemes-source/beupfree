import {interpretColor} from "../../shared/colorTaxonomy";
import {normalizeCatalogColour} from "../integrations/awin/operationalCatalog";
import {inspectTracking} from "../integrations/rakuten/adapter";

export type VariantColorOrigin="SUPPLIER_ATTRIBUTE"|"NETSHOES_VARIANT_URL";
const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const slug=(s:string)=>fold(s).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");

/** Netshoes exact variant-group URL only. No network call, image guessing,
 * global SKU-color dictionary or cross-store model-level color borrowing.
 * The URL must explicitly append colors to the complete source title and
 * end in this offer's SKU group (or its exact full SKU). */
export function netshoesUrlColor(name:unknown,sku:unknown,link:unknown):string|null{
 if(typeof name!=="string"||typeof sku!=="string"||typeof link!=="string"||
    !/^[A-Z0-9]{3}-[A-Z0-9]{4}-[0-9]{3}-[0-9]{2}$/.test(sku)||
    !inspectTracking(link,"43984").structureValid)return null;
 try{
  const target=new URL(new URL(link).searchParams.get("murl")!);
  const path=decodeURIComponent(target.pathname).replace(/\/$/,"");
  const match=path.match(/^\/(?:p|produto)\/([a-z0-9+\-]+)$/i);
  if(!match)return null;
  const key=sku.toLowerCase(),group=key.slice(0,-3);
  const body=match[1].toLowerCase();
  const ending=body.endsWith("-"+key)?"-"+key:body.endsWith("-"+group)?"-"+group:null;
  if(!ending)return null;
  const title=slug(name);
  const before=body.slice(0,-ending.length);
  if(!title||!before.startsWith(title+"-"))return null;
  const suffix=before.slice(title.length+1);
  if(!suffix||suffix.length>100)return null;
  // + is an explicit color separator in the retailer's slug. A hyphen
  // within a label represents a word separator (except canonical off-white).
  const raw=suffix.split("+").map(part=>part==="off-white"?part:part.replace(/-/g," ")).join(" + ");
  const color=interpretColor(raw);
  if(!["EXACT","ALIAS","COMPOUND"].includes(color.classification)||
     color.reviewRequired||!color.projectionEligible||!color.canonicalColors.length)return null;
  return color.canonicalColors.join(" + ");
 }catch{return null;}
}

/** Shared commercial variant contract: supplier attributes win for every
 * merchant. Any fallback must be explicitly scoped to a verified adapter. */
export function resolveVariantColor(input:{provider:unknown;merchantKey:unknown;merchant:unknown;name:unknown;sku:unknown;link:unknown;declared:unknown}){
 const raw=typeof input.declared==="string"&&input.declared.trim()?input.declared.trim():null;
 if(raw!==null)return {color:normalizeCatalogColour(raw),origin:"SUPPLIER_ATTRIBUTE" as const};
 const inferred=input.provider==="rakuten"&&input.merchantKey==="43984"&&input.merchant==="Netshoes"
  ?netshoesUrlColor(input.name,input.sku,input.link):null;
 return {color:normalizeCatalogColour(inferred),origin:inferred?"NETSHOES_VARIANT_URL" as const:null};
}
