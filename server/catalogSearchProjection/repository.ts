import {findSelectedBrandFromField,SELECTED_BRAND_SOURCE_ALIASES} from "@shared/product-knowledge/brand-policy";
import {SPORT_FILTER_OPTIONS,SPORT_SOURCE_CODES} from "@shared/product-knowledge/sports-taxonomy";
import {DEMOGRAPHIC_TAXONOMY_VERSION, type Gender, type AgeGroup} from "@shared/demographicTaxonomy";
import {COLOR_TAXONOMY_VERSION, ColorFilterError, colorFamily} from "@shared/colorTaxonomy";
import type pg from "pg";
import {NETSHOES_SIZE_SQL, inferNetshoesSkuSize} from "../integrations/rakuten/skuSize";
import type { CatalogPreviewSort } from "@shared/catalogPreview";

// Normalize stored activity codes to the 21 public sports BEFORE DISTINCT,
// so one product tagged RUNNING+WALKING contributes only one facet count.
const sportSqlQuote=(s:string)=>"'"+s.replaceAll("'","''")+"'";
const sportActivityCase="CASE "+
  SPORT_FILTER_OPTIONS.map(label=>
    "WHEN item IN ("+SPORT_SOURCE_CODES[label].map(sportSqlQuote).join(",")+
    ") THEN "+sportSqlQuote(label)
  ).join(" ")+" ELSE NULL END";

export type SearchProjectionFilters={productionScope?:boolean;selectedBrandsOnly?:boolean;externalMerchantId?:string;merchant?:string;merchants?:string[];brands?:string[];colors?:string[];genders?:Gender[];ageGroups?:AgeGroup[];demographicVersion?:string;audiences?:string[];excludeAudiences?:string[];sizes?:number[];activities?:string[];styles?:string[];discountBuckets?:string[];priceMin?:number;priceMax?:number;available?:boolean;search?:string;impossible?:boolean;page:number;pageSize:number;sortReference?:string;sort:CatalogPreviewSort|"recent-desc"};
type AppliedFilters=Omit<SearchProjectionFilters,"page"|"pageSize"|"sort">;
export interface CatalogSearchProjectionRepository{listProducts(filters:SearchProjectionFilters):Promise<Record<string,unknown>[]>;countProducts(filters:AppliedFilters):Promise<number>;getProduct(productId:string):Promise<Record<string,unknown>[]>;getOffer(offerId:string):Promise<Record<string,unknown>|null>;getFacets(filters:AppliedFilters):Promise<Record<string,unknown>>;getVariantOptions?(productId:string):Promise<Record<string,unknown>[]>;getModelOptions?(modelId:string,filters:AppliedFilters,page:number,pageSize:number,group?:{merchant:string;priceCents:number}):Promise<{total:number;rows:Record<string,unknown>[]}>;getModelPriceGroups?(modelId:string,filters:AppliedFilters,page:number,pageSize:number):Promise<{total:number;rows:Record<string,unknown>[]}>}
type Queryable=Pick<pg.Pool,"query">;
const fold=(value:string)=>value.normalize("NFKC").trim().toLocaleLowerCase("pt-BR");
const searchTerms=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("pt-BR").split(/\s+/).filter(Boolean);

export type FacetDimension = "brands" | "genders" | "ageGroups" | "audiences" | "sizes" | "styles" | "activities" | "merchants" | "colors" | "discounts" | "price";
const dimensionKeys: Record<FacetDimension, (keyof AppliedFilters)[]> = {
 genders:["genders"], ageGroups:["ageGroups"], brands: ["brands"], audiences: ["audiences", "excludeAudiences"], sizes: ["sizes"],
 styles: ["styles"], activities: ["activities"], merchants: ["merchant", "merchants"],
 colors: ["colors"], discounts: ["discountBuckets"], price: ["priceMin", "priceMax"],
};
// Search, eligibility and fixed integration scope are never facet dimensions.
export function buildProjectionWhere(filters:AppliedFilters, exclude?:FacetDimension){
 const input = {...filters};
 if(exclude) for(const key of dimensionKeys[exclude]) delete input[key];
 const clauses=[`c.catalog_state='CATALOG_ELIGIBLE'`],params:unknown[]=[];const add=(v:unknown)=>{params.push(v);return `$${params.length}`};if(input.impossible)clauses.push("false");
 if(input.externalMerchantId)clauses.push(`m.external_merchant_id=${add(input.externalMerchantId)}`);if(input.merchant)clauses.push(`m.name=${add(input.merchant)}`);
 if(input.merchants?.length)clauses.push(`m.name = ANY(${add(input.merchants)}::text[])`);
  // Only in the isolated UI homologation; source data is never rewritten.
  // Scope list, count and all facet CTEs before pagination.
  if(input.productionScope){
    input.selectedBrandsOnly=true;
    clauses.push("c.available=true","c.universe=\'SNEAKER_CONFIRMED\'","c.style NOT IN (\'LIFESTYLE\',\'SPORTSWEAR\')",`c.demographic_taxonomy_version=${add(DEMOGRAPHIC_TAXONOMY_VERSION)}`,`c.activities && ${add([...new Set(Object.values(SPORT_SOURCE_CODES).flat())])}::text[]`, "c.currency=\'BRL\' AND c.current_price>0","c.primary_image_url IS NOT NULL AND btrim(c.primary_image_url)<>\'\'","c.source_updated_at BETWEEN CURRENT_TIMESTAMP-interval \'3 days\' AND CURRENT_TIMESTAMP+interval \'5 minutes\'","((c.promotion_status=\'REGULAR_PRICE\' AND c.previous_price=c.current_price AND c.discount_percent=0) OR (c.promotion_status=\'PROMOTION_CONFIRMED\' AND c.previous_price>c.current_price AND c.discount_percent>0 AND c.discount_percent<=100))",`EXISTS (SELECT 1 FROM offers verified WHERE verified.id=c.representative_offer_id AND verified.product_id=c.product_id AND verified.merchant_id=c.merchant_id AND verified.provider_id=c.provider_id AND verified.in_stock IS TRUE AND verified.is_for_sale IS DISTINCT FROM false AND verified.current_price=c.current_price AND verified.currency=\'BRL\' AND verified.affiliate_url LIKE \'https://%\' AND verified.last_seen_at BETWEEN CURRENT_TIMESTAMP-interval \'3 days\' AND CURRENT_TIMESTAMP+interval \'5 minutes\')`);
  }
  if(input.selectedBrandsOnly){
    clauses.push(`lower(btrim(c.brand_raw)) = ANY(${add(SELECTED_BRAND_SOURCE_ALIASES)}::text[])`);
  }
 if(input.colors?.some(id=>!colorFamily(id)))throw new ColorFilterError("INVALID_COLOR_FAMILY");
 if(input.brands?.length){
    if(input.selectedBrandsOnly){
      const aliases=[...new Set(input.brands.flatMap(name=>
        findSelectedBrandFromField(name)?.aliases.map(v=>v.toLocaleLowerCase("pt-BR").trim())??[]
      ))];
      clauses.push(aliases.length
        ? `lower(btrim(c.brand_raw)) = ANY(${add(aliases)}::text[])`
        : "false");
    }else clauses.push(`c.brand_normalized = ANY(${add(input.brands.map(fold))}::text[])`);
  }if(input.colors?.length){clauses.push(`c.color_family_ids && ${add(input.colors)}::text[]`);clauses.push(`c.color_taxonomy_version=${add(COLOR_TAXONOMY_VERSION)}`);}if(input.audiences?.length)clauses.push(`c.audience_normalized = ANY(${add(input.audiences)}::text[])`);if(input.excludeAudiences?.length)clauses.push(`NOT (c.audience_normalized = ANY(${add(input.excludeAudiences)}::text[]))`);if(input.sizes?.length)clauses.push(`c.normalized_sizes && ${add(input.sizes)}::numeric[]`);if(input.activities?.length)clauses.push(`c.activities && ${add(input.activities)}::text[]`);if(input.styles?.length)clauses.push(`c.style = ANY(${add(input.styles)}::text[])`);
 if(input.demographicVersion)clauses.push(`c.demographic_taxonomy_version=${add(input.demographicVersion)}`);
 if(input.genders?.length)clauses.push(`c.gender_normalized = ANY(${add(input.genders)}::text[])`);
 if(input.ageGroups?.length)clauses.push(`c.age_group_normalized = ANY(${add(input.ageGroups)}::text[])`);
 if(input.discountBuckets?.length){const parts:string[]=[];for(const bucket of input.discountBuckets){if(bucket==="50% ou mais")parts.push("c.discount_percent>=50");else if(bucket==="40% - 49%")parts.push("(c.discount_percent>=40 AND c.discount_percent<50)");else if(bucket==="30% - 39%")parts.push("(c.discount_percent>=30 AND c.discount_percent<40)");else if(bucket==="20% - 29%")parts.push("(c.discount_percent>=20 AND c.discount_percent<30)");else if(bucket==="Até 19%")parts.push("(c.discount_percent>0 AND c.discount_percent<20)");else if(bucket==="Sem desconto")parts.push("c.discount_percent=0")}clauses.push(parts.length?`(${parts.join(" OR ")})`:"false")}
 if(input.priceMin!=null)clauses.push(`c.current_price>=${add(input.priceMin)}`);if(input.priceMax!=null)clauses.push(`c.current_price<=${add(input.priceMax)}`);if(input.available!=null)clauses.push(`c.available=${add(input.available)}`);
 if(input.search)for(const term of searchTerms(input.search))clauses.push(`translate(lower(c.product_name || ' ' || c.brand_raw || ' ' || m.name),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') LIKE ${add(`%${term}%`)}`);
 return{sql:clauses.join(" AND "),params};}

export class PgCatalogSearchProjectionRepository implements CatalogSearchProjectionRepository{constructor(private db:Queryable,private productionScope=false,private federatedOrder=false,private netshoesSkuSizes=false){if(netshoesSkuSizes&&(!federatedOrder||productionScope))throw Error("NETSHOES_SIZE_SCOPE");}
 private sizeJoin(){return this.netshoesSkuSizes?" LEFT JOIN product_variants v ON v.id=o.variant_id AND v.product_id=c.product_id AND v.provider_id=c.provider_id AND v.merchant_id=c.merchant_id":"";}
 private sizeWhere(sql:string){return this.netshoesSkuSizes?sql.replaceAll("c.normalized_sizes",()=> "("+NETSHOES_SIZE_SQL+")"):sql;}
 private sizeSelect(){return this.netshoesSkuSizes?",("+NETSHOES_SIZE_SQL+") AS normalized_sizes,CASE WHEN cardinality(c.normalized_sizes)=0 AND cardinality(("+NETSHOES_SIZE_SQL+"))>0 THEN 'NETSHOES_SKU_INFERRED' ELSE NULL END AS size_origin":"";}
 private scope<T extends AppliedFilters>(filters:T):T{return this.productionScope?{...filters,productionScope:true,selectedBrandsOnly:true}:filters;}
 async listProducts(f:SearchProjectionFilters){const q=buildProjectionWhere(this.scope(f)),reference=this.federatedOrder&&f.sort==="recommended"?(q.params.push(f.sortReference??new Date().toISOString()),"$"+q.params.length+"::timestamptz"):"CURRENT_TIMESTAMP",recommended=`((CASE WHEN c.available THEN 20 ELSE 0 END)+(CASE WHEN c.primary_image_url IS NOT NULL THEN 15 ELSE 0 END)+(CASE WHEN cardinality(c.normalized_sizes)>0 THEN 10 ELSE 0 END)+(CASE WHEN cardinality(c.normalized_colors)>0 THEN 5 ELSE 0 END)+LEAST(cardinality(c.activities),2)*5+LEAST(GREATEST(c.discount_percent,0),50)*0.2+GREATEST(0,10-LEAST(EXTRACT(EPOCH FROM (${reference}-c.source_updated_at))/86400,10)))`,sort:Record<SearchProjectionFilters["sort"],string>= {recommended:recommended+" DESC","discount-desc":"c.discount_percent DESC","discount-asc":"c.discount_percent ASC","price-asc":"c.current_price ASC","price-desc":"c.current_price DESC","name-asc":"c.product_name ASC","brand-asc":"c.brand_normalized ASC","recent-desc":"c.source_updated_at DESC"};const keys:Record<SearchProjectionFilters["sort"],string>={recommended:`round((${recommended})::numeric,6)`,"discount-desc":"c.discount_percent","discount-asc":"c.discount_percent","price-asc":"c.current_price","price-desc":"c.current_price","name-asc":'c.product_name COLLATE "C"',"brand-asc":'c.brand_normalized COLLATE "C"',"recent-desc":"EXTRACT(EPOCH FROM c.source_updated_at)*1000000"};const key=keys[f.sort],desc=["recommended","discount-desc","price-desc","recent-desc"].includes(f.sort),order=this.federatedOrder?`${key} ${desc?"DESC":"ASC"} NULLS LAST,c.product_id::text COLLATE "C",c.merchant_id::text COLLATE "C"`:`${sort[f.sort]},c.product_id,c.merchant_id`;q.params.push(f.pageSize,(f.page-1)*f.pageSize);
 // Rank narrow rows, hydrate full records only after LIMIT.
 if(this.federatedOrder){
  const filterSize=this.netshoesSkuSizes&&Boolean(f.sizes?.length);
  const sql=`WITH ranked AS MATERIALIZED (
   SELECT c.product_id,c.merchant_id,c.representative_offer_id,${key} AS __federated_sort
   FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id
   JOIN offers o ON o.id=c.representative_offer_id${filterSize?this.sizeJoin():""}
   WHERE ${this.sizeWhere(q.sql)} ORDER BY ${order} LIMIT $${q.params.length-1} OFFSET $${q.params.length}
  ) SELECT c.*,o.affiliate_url,m.name merchant_name${this.sizeSelect()},r.__federated_sort
   FROM ranked r JOIN catalog_search_products c ON c.product_id=r.product_id AND c.merchant_id=r.merchant_id AND c.representative_offer_id=r.representative_offer_id
   JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id${this.sizeJoin()}
   ORDER BY r.__federated_sort ${desc?"DESC":"ASC"} NULLS LAST,c.product_id::text COLLATE "C",c.merchant_id::text COLLATE "C"`;
  return(await this.db.query(sql,q.params)).rows;
 }
 return(await this.db.query(`SELECT c.*,o.affiliate_url,m.name merchant_name${this.sizeSelect()}${this.federatedOrder?`,${key} AS __federated_sort`:""} FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id${this.sizeJoin()} WHERE ${this.sizeWhere(q.sql)} ORDER BY ${order} LIMIT $${q.params.length-1} OFFSET $${q.params.length}`,q.params)).rows;}
 async countProducts(f:AppliedFilters){const q=buildProjectionWhere(this.scope(f));return Number((await this.db.query(`SELECT count(*)::int total FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id${this.netshoesSkuSizes&&f.sizes?.length?" JOIN offers o ON o.id=c.representative_offer_id"+this.sizeJoin():""} WHERE ${this.sizeWhere(q.sql)}`,q.params)).rows[0]?.total??0);}
 /** Private, on-demand supplier grouping; never rewrites Master or list totals. */
 async getVariantOptions(productId:string){
  if(!this.netshoesSkuSizes)return [];
  const seed=(await this.db.query(`SELECT v.merchant_product_id sku,v.gtin,c.product_name,c.brand_normalized,c.merchant_id,c.provider_id
   FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id
   JOIN offers o ON o.id=c.representative_offer_id${this.sizeJoin()}
   WHERE c.product_id=$1 AND m.external_merchant_id='43984' AND m.name='Netshoes'
   AND c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true AND c.demographic_taxonomy_version=$2`,[productId,DEMOGRAPHIC_TAXONOMY_VERSION])).rows;
  if(seed.length!==1||!/^[0-9]{14}$/.test(String(seed[0].gtin??"")))return [];
  const group=inferNetshoesSkuSize(seed[0].sku);
  if(!group)return [];
  const rows=(await this.db.query(`SELECT c.*,o.affiliate_url,m.name merchant_name,v.merchant_product_id sku,v.gtin,o.current_price AS variant_price,o.in_stock AS variant_in_stock,o.is_for_sale AS variant_for_sale${this.sizeSelect()}
   FROM product_variants v JOIN offers o ON o.variant_id=v.id AND o.product_id=v.product_id AND o.provider_id=v.provider_id AND o.merchant_id=v.merchant_id
   JOIN catalog_search_products c ON c.representative_offer_id=o.id AND c.product_id=v.product_id AND c.provider_id=v.provider_id AND c.merchant_id=v.merchant_id
   JOIN commerce_merchants m ON m.id=c.merchant_id
   WHERE v.merchant_id=$1 AND v.provider_id=$2 AND v.merchant_product_id LIKE $3
   AND m.external_merchant_id='43984' AND m.name='Netshoes'
   AND c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true AND c.demographic_taxonomy_version=$4
   LIMIT 34`,[seed[0].merchant_id,seed[0].provider_id,group.group+"-%",DEMOGRAPHIC_TAXONOMY_VERSION])).rows;
  // Reject an entire ambiguous group, including unsupported sizes, not just
  // the conflicting member. A group is a supplier hypothesis, not Master.
  if(rows.length<2||rows.length>33||!rows.some(r=>r.product_id===productId))return [];
  const sizes=new Set<number>(),gtins=new Set<string>();
  for(const r of rows){
   const size=inferNetshoesSkuSize(r.sku);
   if(!size||size.group!==group.group||!/^[0-9]{14}$/.test(String(r.gtin??""))||gtins.has(r.gtin)||sizes.has(size.size)||
     r.product_name!==seed[0].product_name||r.brand_normalized!==seed[0].brand_normalized||
     Number(r.current_price)<=0||!Number.isFinite(Number(r.current_price))||r.currency!=="BRL"||Number(r.variant_price)!==Number(r.current_price)||r.variant_in_stock!==true||r.variant_for_sale===false||
     !Array.isArray(r.normalized_sizes)||r.normalized_sizes.length!==1||Number(r.normalized_sizes[0])!==size.size)return [];
   gtins.add(r.gtin);sizes.add(size.size);
  }
  return rows.sort((a,b)=>Number(a.normalized_sizes[0])-Number(b.normalized_sizes[0]));
 }
 async getProduct(productId:string){if(this.productionScope){const q=buildProjectionWhere(this.scope({}));q.params.push(productId);return(await this.db.query(`SELECT c.*,o.affiliate_url,m.name merchant_name FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id WHERE ${q.sql} AND c.product_id=$${q.params.length} ORDER BY c.merchant_id`,q.params)).rows;}return(await this.db.query(`SELECT c.*,o.affiliate_url,m.name merchant_name${this.sizeSelect()} FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id${this.sizeJoin()} WHERE c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true AND c.demographic_taxonomy_version=$2 AND c.product_id=$1 ORDER BY c.merchant_id`,[productId,DEMOGRAPHIC_TAXONOMY_VERSION])).rows;}
 async getOffer(offerId:string){if(this.productionScope){const q=buildProjectionWhere(this.scope({}));q.params.push(offerId);return(await this.db.query(`SELECT c.product_id,c.representative_offer_id,c.brand_raw,o.affiliate_url,m.name merchant_name FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id WHERE ${q.sql} AND c.representative_offer_id=$${q.params.length}`,q.params)).rows[0]??null;}return(await this.db.query(`SELECT c.product_id,c.representative_offer_id,c.brand_raw,o.affiliate_url,m.name merchant_name FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id JOIN offers o ON o.id=c.representative_offer_id WHERE c.catalog_state='CATALOG_ELIGIBLE' AND c.available=true AND c.representative_offer_id=$1`,[offerId])).rows[0]??null;}
 async getFacets(f:AppliedFilters){
  const params:unknown[]=[];
  const shared=new Map<string,string>();
  const ctes=Object.keys(dimensionKeys).map(key=>{
   const dimension=key as FacetDimension, q=buildProjectionWhere(this.scope(f),dimension);
   // Equivalent filter scopes share one narrow materialized scan in the private
   // federated preview. Excluding an actually selected dimension still gets
   // its independent universe, preserving cross-facet counts.
   const identity=JSON.stringify([q.sql,q.params]), prior=this.federatedOrder?shared.get(identity):undefined;
   if(prior)return `facet_${dimension} AS (SELECT * FROM ${prior})`;
   const offset=params.length;params.push(...q.params);
   const sql=this.sizeWhere(q.sql.replace(/\$(\d+)/g,(_,n)=>"$"+(Number(n)+offset)));
   if(this.federatedOrder)shared.set(identity,`facet_${dimension}`);
   const columns=this.federatedOrder?"c.brand_raw,c.audience_normalized,c.gender_normalized,c.age_group_normalized,"+(this.netshoesSkuSizes?"("+NETSHOES_SIZE_SQL+") AS normalized_sizes":"c.normalized_sizes")+",c.style,c.activities,c.color_family_ids,c.color_taxonomy_version,c.discount_percent,c.current_price":"c.*";
   return `facet_${dimension} AS ${this.federatedOrder?"MATERIALIZED ":""}(SELECT ${columns},m.name merchant_name FROM catalog_search_products c JOIN commerce_merchants m ON m.id=c.merchant_id${this.netshoesSkuSizes?" JOIN offers o ON o.id=c.representative_offer_id"+this.sizeJoin():""} WHERE ${sql})`;
  });
  // One round trip, independent dimension universes; counts are projection rows (product/merchant).
  return(await this.db.query(`WITH ${ctes.join(",")} SELECT jsonb_build_object('brands',COALESCE((SELECT jsonb_agg(x) FROM(SELECT brand_raw value,count(*)::int count FROM facet_brands GROUP BY brand_raw ORDER BY count DESC,brand_raw)x),'[]'::jsonb),'audiences',COALESCE((SELECT jsonb_agg(x) FROM(SELECT audience_normalized value,count(*)::int count FROM facet_audiences GROUP BY audience_normalized ORDER BY count DESC,value)x),'[]'::jsonb),'genders',COALESCE((SELECT jsonb_agg(x) FROM(SELECT gender_normalized value,count(*)::int count FROM facet_genders WHERE gender_normalized IS NOT NULL GROUP BY gender_normalized ORDER BY value)x),'[]'::jsonb),'ageGroups',COALESCE((SELECT jsonb_agg(x) FROM(SELECT age_group_normalized value,count(*)::int count FROM facet_ageGroups WHERE age_group_normalized IS NOT NULL GROUP BY age_group_normalized ORDER BY value)x),'[]'::jsonb),'sizes',COALESCE((SELECT jsonb_agg(x) FROM(SELECT size::text value,count(*)::int count FROM facet_sizes CROSS JOIN LATERAL unnest(normalized_sizes) size GROUP BY size ORDER BY size)x),'[]'::jsonb),'styles',COALESCE((SELECT jsonb_agg(x) FROM(SELECT style value,count(*)::int count FROM facet_styles GROUP BY style ORDER BY count DESC,style)x),'[]'::jsonb),'activities',COALESCE((SELECT jsonb_agg(x) FROM(SELECT activity value,count(*)::int count FROM facet_activities CROSS JOIN LATERAL (SELECT DISTINCT ${sportActivityCase} activity FROM unnest(activities) item) display_activities WHERE activity IS NOT NULL GROUP BY activity ORDER BY count DESC,activity)x),'[]'::jsonb),'merchants',COALESCE((SELECT jsonb_agg(x) FROM(SELECT merchant_name value,count(*)::int count FROM facet_merchants GROUP BY merchant_name ORDER BY count DESC,merchant_name)x),'[]'::jsonb),'colors',COALESCE((SELECT jsonb_agg(x) FROM(SELECT color value,count(*)::int count FROM facet_colors CROSS JOIN LATERAL (SELECT DISTINCT unnest(color_family_ids) color) colors WHERE color_taxonomy_version='${COLOR_TAXONOMY_VERSION}' GROUP BY color ORDER BY count DESC,color)x),'[]'::jsonb),'discounts',jsonb_build_object('50% ou mais',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent>=50),'40% - 49%',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent>=40 AND discount_percent<50),'30% - 39%',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent>=30 AND discount_percent<40),'20% - 29%',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent>=20 AND discount_percent<30),'Até 19%',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent>0 AND discount_percent<20),'Sem desconto',(SELECT count(*)::int FROM facet_discounts WHERE discount_percent=0)),'priceMin',COALESCE((SELECT floor(min(current_price))::int FROM facet_price),0),'priceMax',COALESCE((SELECT ceil(max(current_price))::int FROM facet_price),0)) facets`,params)).rows[0]?.facets??{};
 }
}


export {removeStaleMerchantProjection} from "./persistence";
