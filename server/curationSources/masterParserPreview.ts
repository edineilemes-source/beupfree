/**
 * Ponte read-only para a Curadoria V3.
 * Usa o parser HISTÓRICO do Produto Mestre sem copiar/alterar regra nenhuma.
 * Não decide igualdade, não cria identidade, não grava nem publica.
 */
import {parseProductIdentity} from "../../shared/product-identity/parser";
import {normalizeCatalogSize,normalizeCatalogColour} from "../integrations/awin/operationalCatalog";
import {VERSIONS} from "../productIdentity/contracts";
import {compileProductNameV2} from "../../shared/product-knowledge/compilerV2";

export type FeedMasterPreviewRow={
 externalIdentityId:string;productId:string;productName:string;brandName:string|null;
 variantId:string|null;sizeRaw:string|null;colorRaw:string|null;gtin:string|null;mpn:string|null;
};
export function masterParserPreview(row:FeedMasterPreviewRow){
 const original=parseProductIdentity({
  name:row.productName,brand:row.brandName,
  // AWIN size is raw merchant evidence; do not invent a validated BR size system.
  // Operational size normalizer below reports its independent classification.
  ...(row.gtin?{gtin:row.gtin}:{}),
  ...(row.mpn?{mpn:row.mpn}:{})
 });
 const normalizedSize=normalizeCatalogSize(row.sizeRaw);
 const normalizedColor=normalizeCatalogColour(row.colorRaw);
 const v2=compileProductNameV2(row.productName,row.brandName);
 return {
  externalIdentityId:row.externalIdentityId,productId:row.productId,
  variantId:row.variantId,rawName:row.productName,
  parserVersion:VERSIONS.parser,matcherVersion:VERSIONS.matcher,
  identity:{master:original.master,variant:original.variant,ambiguities:original.ambiguities},
  compilerV2:{
    compilerVersion:v2.compilerVersion,originalName:v2.originalName,
    proposedName:v2.canonicalName,displayProposal:v2.safeLabel,
    brand:v2.brand,family:v2.family,generation:v2.generation,
    status:v2.status,decision:v2.decision,reason:v2.reason,
    masterMergeAllowed:false as const,publishAllowed:false as const,
  },
  normalization:{size:normalizedSize,color:{
   raw:normalizedColor.raw,normalized:normalizedColor.normalized,
   status:normalizedColor.status,reasonCode:normalizedColor.reasonCode
  }},
  action:"PREVIEW_ONLY" as const,
  merged:false,published:false
 };
}
