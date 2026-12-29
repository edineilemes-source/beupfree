import {findSelectedBrandFromField, selectedBrandFacets} from "@shared/product-knowledge/brand-policy";
import {SPORT_FILTER_OPTIONS,sportActivityCodes,sportFromActivity,sportLabelFromSelection} from "@shared/product-knowledge/sports-taxonomy";
import {demographicValues, demographicFacets, DEMOGRAPHIC_TAXONOMY_VERSION, DEMOGRAPHIC_FILTER_VERSION, GENDERS, AGE_GROUPS} from "@shared/demographicTaxonomy";
import {parseColorFilter, colorFamily, CANONICAL_COLORS, ColorFilterError, COLOR_TAXONOMY_VERSION, COLOR_FILTER_CONTRACT_VERSION} from "@shared/colorTaxonomy";
import type {RequestHandler} from "express";
import pg from "pg";
import {PgCatalogSearchProjectionRepository,type CatalogSearchProjectionRepository,type SearchProjectionFilters} from "../catalogSearchProjection/repository";
import {FederatedPreviewRepository} from "../catalogSearchProjection/federatedPreview";
import {PgModelIndexRepository} from "../catalogComparison/indexRepository";
import {resolvePublicCatalogSource} from "./policy";
import {isProductionRelease} from "./productionRelease";

let operationalPool:pg.Pool|undefined;
let netshoesPool:pg.Pool|undefined;
let federatedPreview: FederatedPreviewRepository|undefined;
let modelIndexPool:pg.Pool|undefined;
let modelIndex:PgModelIndexRepository|undefined;
export function privateRakutenPreview(env:NodeJS.ProcessEnv=process.env){
 if(env.UPPULSE_RAKUTEN_PRIVATE_PREVIEW!=="true")return false;
 const url=new URL(env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL??"");
 const awin=new URL(env.AWIN_CURATOR_DATABASE_URL??"");
 if(isProductionRelease(env)||env.CODESPACES!=="true"||env.PORT!=="5017"||env.PUBLIC_DEMO_MODE!=="true"||env.UPPULSE_DISABLE_EXTERNAL_JOBS!=="true"||
 !/^[0-9a-f]{40}$/.test(env.UPPULSE_PREVIEW_SOURCE_SHA??"")||
 url.protocol!=="postgresql:"||url.hostname!=="127.0.0.1"||url.port!=="5437"||url.pathname!=="/uppulse_rakuten_catalog_preview"||url.username!=="uppulse_rakuten_preview_writer"||
 awin.hostname!=="127.0.0.1"||awin.port!=="5436"||awin.pathname!=="/uppulse_catalog")throw Error("PRIVATE_RAKUTEN_PREVIEW_SCOPE");
 return true;
}
function repository():CatalogSearchProjectionRepository{
 const preview=privateRakutenPreview();
 operationalPool??=new pg.Pool({connectionString:process.env.AWIN_CURATOR_DATABASE_URL,max:4,application_name:"uppulse_public_catalog"});
 if(!preview)return new PgCatalogSearchProjectionRepository(operationalPool,isProductionRelease());
 netshoesPool??=new pg.Pool({connectionString:process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL,max:3,options:"-c default_transaction_read_only=on",application_name:"uppulse_private_netshoes"});
 const accountVerified=process.env.UPPULSE_RAKUTEN_PREVIEW_TRACKING_VERIFIED==="true";
 const original=federatedPreview??=new FederatedPreviewRepository(new PgCatalogSearchProjectionRepository(operationalPool,false,true),new PgCatalogSearchProjectionRepository(netshoesPool,false,true,true),accountVerified);
 if(process.env.UPPULSE_MODEL_INDEX_DATABASE_URL){
  const url=new URL(process.env.UPPULSE_MODEL_INDEX_DATABASE_URL),snapshot=process.env.UPPULSE_MODEL_INDEX_SNAPSHOT_ID??"";
  if(url.protocol!=="postgresql:"||url.hostname!=="127.0.0.1"||url.port!=="5438"||url.pathname!=="/uppulse_price_history"||url.username!=="uppulse_model_reader"||!/^[a-f0-9]{64}$/.test(snapshot))throw Error("PRIVATE_MODEL_INDEX_SCOPE");
  modelIndexPool??=new pg.Pool({connectionString:url.href,max:3,options:"-c default_transaction_read_only=on -c statement_timeout=30000",application_name:"uppulse_private_model_index"});
  return modelIndex??=new PgModelIndexRepository(modelIndexPool,snapshot,original,accountVerified);
 }
 return original;
}
function enabled(){return resolvePublicCatalogSource(process.env)==="operational"}
function brandPreviewOnly(){
 // The installed 1.3.9 preview agent predates the feature-flag addition.
 // It already pins a verified source SHA, port 5015 and an isolated DB clone.
 // Detect that session without requiring another terminal/agent installation.
 return isProductionRelease()||process.env.UPPULSE_PREVIEW_BRAND_POLICY_ONLY==="true"||
  (process.env.PORT==="5015" &&
   /^[0-9a-f]{40}$/.test(process.env.UPPULSE_PREVIEW_SOURCE_SHA??"") &&
   process.env.UPPULSE_PUBLIC_CATALOG_SOURCE==="operational");
}
function numeric(value:unknown){if(typeof value!=="string"||!value.trim())return undefined;const parsed=Number(value);return Number.isFinite(parsed)?parsed:undefined}
function list(value:unknown){return typeof value==="string"?value.split(",").map(item=>item.trim()).filter(Boolean):undefined}
function offer(row:any){const current=Number(row.current_price),previous=Number(row.previous_price);return{id:row.representative_offer_id,currentPrice:row.current_price,originalPrice:row.promotion_status==="REGULAR_PRICE"?null:row.previous_price,discountPercent:Number(row.discount_percent),priceState:row.promotion_status??"PROMOTION_CONFIRMED",affiliateUrl:row.private_tracking_pending?null:row.affiliate_url,affiliateTrackingPending:row.private_tracking_pending===true,previewTestUrl:row.private_tracking_pending?row.preview_test_url??null:null,marketplaceName:row.merchant_name,sellerName:row.merchant_name,storeLabel:row.merchant_name,freeShipping:false,lastSeenAt:row.source_updated_at,formattedPrice:`R$ ${current.toFixed(2).replace(".",",")}`,formattedOriginalPrice:row.promotion_status!=="REGULAR_PRICE"&&Number.isFinite(previous)?`R$ ${previous.toFixed(2).replace(".",",")}`:null,demonstrative:false}}
function product(row:any){return{gender:GENDERS.find(x=>x.value===row.gender_normalized)?.value??null,ageGroup:AGE_GROUPS.find(x=>x.value===row.age_group_normalized)?.value??null,normalizedSizes:(row.normalized_sizes??[]).map(Number),sizeOrigin:row.size_origin??null,activities:row.activities??[],demographicTaxonomyVersion:row.demographic_taxonomy_version??null,id:row.model_id??row.product_id,mainName:row.product_name,mainImageUrl:row.primary_image_url,primaryColor:row.normalized_colors?.[0]??null,colors:(row.normalized_colors??[]).map((color:string)=>({name:color,normalized:CANONICAL_COLORS.find(c=>c.label===color)?.id??color,source:"marketplace_variation"})),canonicalColorIds:row.color_taxonomy_version===COLOR_TAXONOMY_VERSION?(row.normalized_colors??[]).flatMap((label:string)=>{const c=CANONICAL_COLORS.find(c=>c.label===label);return c?[c.id]:[];}):[],colorFamilyIds:row.color_taxonomy_version===COLOR_TAXONOMY_VERSION?(row.color_family_ids??[]):[],colorTaxonomyVersion:row.color_taxonomy_version??null,catalogStatus:row.private_netshoes_preview?"draft":"published",slug:row.model_id??row.product_id,brand:{name:brandPreviewOnly()?(findSelectedBrandFromField(row.brand_raw)?.canonical??row.brand_raw):row.brand_raw,slug:row.brand_normalized},category:{name:row.universe,slug:String(row.universe).toLowerCase()},averageRating:null,totalReviews:0,catalogSource:"operational",demonstrative:false}}
function modelOption(row:any){return {sourceProductId:row.product_id,merchant:row.merchant_name,size:row.size??null,color:row.color??null,sizeOrigin:row.size_origin??null,colorOrigin:row.color_origin??null,history:row.price_history??null,priceGroupCount:row.price_group_count??null,storeOfferCount:row.store_offer_count??null,priceGroupVariants:row.price_group_variants??null,offer:offer(row)}}
function modelComparison(row:any){return typeof row.model_id==="string"&&Array.isArray(row.model_stores)?{id:row.model_id,evidence:row.model_evidence,sourceProductId:row.product_id,offerCount:row.model_offer_count,stores:row.model_stores.map(modelOption),bestPromotion:row.model_promotion?modelOption(row.model_promotion):null}:undefined}
export function operationalFilters(query:any):Omit<SearchProjectionFilters,"page"|"pageSize"|"sort"> {
 const shipping=list(query.frete)??[],types=list(query.tipo)??[],ratings=list(query.avaliacao)??[];
 const genders=demographicValues("genero",query.genero) as SearchProjectionFilters["genders"];
 const ageGroups=demographicValues("idade",query.idade) as SearchProjectionFilters["ageGroups"];
 const requestedSports=list(query.modalidade)??[];
 const sports=sportActivityCodes(requestedSports);
 const invalidSports=requestedSports.length>0&&(sports.unsupported.length>0||sports.codes.length===0);
 return {selectedBrandsOnly:brandPreviewOnly(),demographicVersion:DEMOGRAPHIC_TAXONOMY_VERSION,available:true,merchants:list(query.merchant),styles:list(query.style),brands:list(query.marca),colors:parseColorFilter(query.cor),genders:genders?.length?genders:undefined,ageGroups:ageGroups?.length?ageGroups:undefined,sizes:list(query.tamanho)?.map(Number).filter(Number.isFinite),activities:requestedSports.length?sports.codes:undefined,discountBuckets:list(query.desconto),priceMin:numeric(query.priceMin),priceMax:numeric(query.priceMax),search:typeof query.q==="string"?query.q:typeof query.busca==="string"?query.busca:undefined,impossible:(shipping.length===1&&shipping[0]==="Sim")||(types.length===1&&types[0]==="Acessórios")||ratings.length>0||invalidSports};
}
export function publicFacets(raw:any,curated=false){const items=(values:any[]|undefined,transform=(value:string)=>value)=>(values??[]).map(item=>({label:transform(String(item.value)),count:Number(item.count)}));const total=Number(raw.total??0);
const sports=new Map<string,number>();
for(const item of raw.activities??[]){
 const value=String(item.value??"");
 const label=sportLabelFromSelection(value)??sportFromActivity(value);
 if(!label)continue;
 sports.set(label,(sports.get(label)??0)+Number(item.count??0));
}
return{brands:curated?selectedBrandFacets(items(raw.brands)):items(raw.brands),colors:(raw.colors??[]).flatMap((item:any)=>{const family=colorFamily(String(item.value));return family?[{value:family.id,label:family.label,count:Number(item.count)}]:[];}),desconto:raw.discounts??{},frete:{Sim:0,"Não":total},sizes:items(raw.sizes),generos:demographicFacets("genero",raw.genders),idades:demographicFacets("idade",raw.ageGroups),modalidades:SPORT_FILTER_OPTIONS.map(label=>({label,count:sports.get(label)??0})),tipos:[{label:"Calçados",count:total},{label:"Acessórios",count:0}],avaliacoes:{},priceMin:Number(raw.priceMin??0),priceMax:Number(raw.priceMax??0),merchants:(raw.merchants??[]).map((item:any)=>({label:String(item.label??item.value),count:Number(item.count)}))}}

export function createOperationalPublicCatalogHandlers(getRepository:()=>CatalogSearchProjectionRepository=repository){
 const listHandler:RequestHandler=async(req,res,next)=>{if(!enabled())return next();try{if(req.query.audience!==undefined)return res.status(400).json({code:"INVALID_LEGACY_AUDIENCE_FILTER",error:"Use genero e idade."});if(req.query.view==="model-price-groups"){const repo=getRepository(),modelId=typeof req.query.modelId==="string"?req.query.modelId:"";if(!repo.getModelPriceGroups||!/^[a-f0-9]{64}$/.test(modelId))return res.status(404).json({error:"Modelo indisponível"});const page=Math.max(1,Math.floor(numeric(req.query.page)??1)),groups=await repo.getModelPriceGroups(modelId,operationalFilters(req.query),page,20);return res.json({total:groups.total,page,pageSize:20,groups:groups.rows.map(row=>({merchant:row.merchant,priceCents:Number(row.price_cents),offerCount:row.offers,variants:row.variants}))})}if(req.query.view==="model-options"){const repo=getRepository(),modelId=typeof req.query.modelId==="string"?req.query.modelId:"";if(!repo.getModelOptions||!/^[a-f0-9]{64}$/.test(modelId))return res.status(404).json({error:"Modelo indisponível"});const page=Math.max(1,Math.floor(numeric(req.query.page)??1)),groupMerchant=req.query.groupMerchant,groupPrice=req.query.groupPriceCents,group=groupMerchant===undefined&&groupPrice===undefined?undefined:typeof groupMerchant==="string"&&groupMerchant.length>0&&groupMerchant.length<=150&&typeof groupPrice==="string"&&/^\d{1,10}$/.test(groupPrice)&&Number(groupPrice)>0?{merchant:groupMerchant,priceCents:Number(groupPrice)}:null;if(group===null)return res.status(400).json({error:"Grupo de preço inválido"});const options=await repo.getModelOptions(modelId,operationalFilters(req.query),page,50,group);return res.json({total:options.total,page,pageSize:50,options:options.rows.map(modelOption)})}const view=req.query.view==="products"?"products":req.query.view==="facets"?"facets":"all";const pageSize=Math.min(Math.max(numeric(req.query.limit)??21,1),100),offset=Math.max(numeric(req.query.offset)??0,0),requestedSort=typeof req.query.sort==="string"?req.query.sort:"recommended",sorts=new Set(["recommended","discount-desc","discount-asc","price-asc","price-desc","name-asc","brand-asc","recent-desc"]),applied=operationalFilters(req.query),projectionFilters:SearchProjectionFilters={...applied,page:Math.floor(offset/pageSize)+1,pageSize,sort:(sorts.has(requestedSort)?requestedSort:"recommended") as SearchProjectionFilters["sort"]},repo=getRepository(),timings:Record<string,number>={},timed=async<T,>(key:string,fn:()=>Promise<T>)=>{const start=performance.now();try{return await fn()}finally{timings[key]=Math.round(performance.now()-start)}},[rows,total,rawFacets]=await Promise.all([view==="facets"?Promise.resolve([]):timed("list",()=>repo.listProducts(projectionFilters)),timed("count",()=>repo.countProducts(applied)),view==="products"?Promise.resolve(null):timed("facets",()=>repo.getFacets(applied))]);res.setHeader("Server-Timing",Object.entries(timings).map(([key,ms])=>`${key};dur=${ms}`).join(", "));res.setHeader("X-UpPulse-Catalog-Source","operational");res.json({demographicFilterVersion:DEMOGRAPHIC_FILTER_VERSION,demographicTaxonomyVersion:DEMOGRAPHIC_TAXONOMY_VERSION,colorTaxonomyVersion:COLOR_TAXONOMY_VERSION,colorFilterContractVersion:COLOR_FILTER_CONTRACT_VERSION,total,limit:pageSize,offset,catalogSource:"operational",selectedBrandPolicy:brandPreviewOnly(),serverDriven:true,demonstrative:false,facets:rawFacets===null?undefined:publicFacets({...rawFacets,total},brandPreviewOnly()),products:rows.map((row:any)=>({...product(row),offersCount:row.model_offer_count??1,bestOffer:offer(row),modelComparison:modelComparison(row)}))})}catch(error){if(error instanceof ColorFilterError)return res.status(400).json({code:error.code,error:"Seleção de cor inválida. Remova a seleção e escolha uma família de cor."});console.error("Operational public catalog failed",error instanceof Error?error.message:"unknown");res.status(503).json({error:"Catálogo operacional temporariamente indisponível"})}};
 const detail:RequestHandler=async(req,res,next)=>{if(!enabled())return next();try{const repo=getRepository(),rows=await repo.getProduct(req.params.id);const approvedRows=brandPreviewOnly()
  ?rows.filter((row:any)=>Boolean(findSelectedBrandFromField(row.brand_raw)))
  :rows;
  if(!approvedRows.length)return res.status(404).json({error:"Produto não encontrado"});const first:any=approvedRows[0];
 const options=req.query.variants==="1"&&first.private_netshoes_preview===true&&repo.getVariantOptions
  ? (await repo.getVariantOptions(req.params.id)).filter(r=>r.private_netshoes_preview===true&&typeof r.brand_raw==="string"&&Boolean(findSelectedBrandFromField(r.brand_raw))):[];
 const variants=options.map((r:any)=>({productId:r.product_id,size:Number(r.normalized_sizes[0]),sizeOrigin:"NETSHOES_SKU_INFERRED",offer:offer(r)}));
 res.setHeader("X-UpPulse-Catalog-Source","operational");res.json({...product(first),images:first.primary_image_url?[{url:first.primary_image_url,isPrimary:true}]:[],offers:approvedRows.map(offer),...(req.query.variants==="1"?{variants}: {})})}catch(error){console.error("Operational product detail failed",error instanceof Error?error.message:"unknown");res.status(503).json({error:"Catálogo operacional temporariamente indisponível"})}};
 const click:RequestHandler=async(req,res,next)=>{if(!enabled())return next();try{const row:any=await getRepository().getOffer(req.params.offerId);if(!row?.affiliate_url||brandPreviewOnly()&&!findSelectedBrandFromField(row.brand_raw))return res.status(404).json({error:"Oferta não encontrada"});const target=new URL(row.affiliate_url);if(target.username||target.password||(isProductionRelease()?target.protocol!=="https:":target.protocol!=="https:"&&target.protocol!=="http:"))return res.status(404).json({error:"Oferta não encontrada"});res.redirect(row.affiliate_url)}catch(error){console.error("Operational affiliate click failed",error instanceof Error?error.message:"unknown");res.status(503).json({error:"Oferta temporariamente indisponível"})}};
 return{list:listHandler,detail,click};
}
const handlers=createOperationalPublicCatalogHandlers();
export const operationalPublicCatalogHandler=handlers.list;
export const operationalPublicProductDetailHandler=handlers.detail;
export const operationalPublicAffiliateClickHandler=handlers.click;
