import {type CatalogSearchProjectionRepository,type SearchProjectionFilters,type FacetDimension} from "../catalogSearchProjection/repository";
import {PreviewQueryCache,privateNetshoesOffer} from "../catalogSearchProjection/federatedPreview";
import {findSelectedBrandFromField} from "../../shared/product-knowledge/brand-policy";
import {foldModelSearch} from "./indexBuilder";
import {SPORT_SOURCE_CODES,SPORT_FILTER_OPTIONS} from "../../shared/product-knowledge/sports-taxonomy";
type Row=Record<string,any>;
type Filters=Omit<SearchProjectionFilters,"page"|"pageSize"|"sort">;
type Queryable={query:(sql:string,params?:any[])=>Promise<{rows:Row[]}>};
const keys:Record<FacetDimension,(keyof Filters)[]>={brands:["brands"],genders:["genders"],ageGroups:["ageGroups"],audiences:["audiences","excludeAudiences"],sizes:["sizes"],styles:["styles"],activities:["activities"],merchants:["merchant","merchants"],colors:["colors"],discounts:["discountBuckets"],price:["priceMin","priceMax"]};
const buckets:Record<string,string>={"50% ou mais":"discount>=50","40% - 49%":"discount>=40 AND discount<50","30% - 39%":"discount>=30 AND discount<40","20% - 29%":"discount>=20 AND discount<30","Até 19%":"discount>0 AND discount<20","Sem desconto":"discount IS NULL"};
export function indexWhere(snapshotId:string,filters:Filters,exclude?:FacetDimension){
 if(!/^[a-f0-9]{64}$/.test(snapshotId))throw Error("MODEL_INDEX_SNAPSHOT");
 const f={...filters};if(exclude)for(const k of keys[exclude])delete f[k];
 const params:unknown[]=[snapshotId],parts=["snapshot_id=$1"],add=(x:unknown)=>{params.push(x);return "$"+params.length};
 if(f.impossible||f.available===false)parts.push("false");
 if(f.externalMerchantId)parts.push("merchant_key="+add(f.externalMerchantId));
 if(f.merchant)parts.push("merchant="+add(f.merchant));
 for(const [column,values] of [["merchant",f.merchants],["brand",f.brands?.flatMap(b=>{const brand=findSelectedBrandFromField(b)?.canonical;return brand?[brand]:[]})],["gender",f.genders],["age_group",f.ageGroups],["audience",f.audiences],["style",f.styles]] as const){
  if(values?.length)parts.push(column+"=ANY("+add(values)+"::text[])");
 }
 if(f.brands?.length&&!f.brands.some(b=>Boolean(findSelectedBrandFromField(b))))parts.push("false");
 if(f.excludeAudiences?.length)parts.push("NOT(audience=ANY("+add(f.excludeAudiences)+"::text[]))");
 if(f.sizes?.length)parts.push("size=ANY("+add(f.sizes)+"::numeric[])");
 if(f.colors?.length)parts.push("colors && "+add(f.colors)+"::text[]");
 if(f.activities?.length)parts.push("activities && "+add(f.activities)+"::text[]");
 if(f.discountBuckets?.length){const valid=f.discountBuckets.flatMap(b=>buckets[b]?["("+buckets[b]+")"]:[]);parts.push(valid.length?"("+valid.join(" OR ")+")":"false")}
 if(f.priceMin!=null)parts.push("price_cents>="+add(Math.ceil(f.priceMin*100)));
 if(f.priceMax!=null)parts.push("price_cents<="+add(Math.floor(f.priceMax*100)));
 if(f.search)for(const term of foldModelSearch(f.search).trim().split(/\s+/).filter(Boolean))parts.push("strpos(search_text,"+add(term)+")>0");
 return {sql:parts.join(" AND "),params};
}
const safeKey=(f:Filters)=>JSON.stringify(Object.entries(f).sort(([a],[b])=>a.localeCompare(b)));
const aggregateOrders:Record<SearchProjectionFilters["sort"],string>={
 "price-asc":"lowest ASC","price-desc":"lowest DESC","discount-desc":"best_discount DESC NULLS LAST","discount-asc":"COALESCE(best_discount,0) ASC","recent-desc":"latest DESC NULLS LAST",
 "name-asc":"name ASC","brand-asc":"brand ASC,name ASC",recommended:"best_discount DESC NULLS LAST,latest DESC NULLS LAST,lowest ASC"
};
/** All queries are pinned to a verified immutable snapshot in the isolated
 * private database. Never a page-local client grouping. */
export class PgModelIndexRepository implements CatalogSearchProjectionRepository{
 private readonly pages=new PreviewQueryCache<Row[]>(120000,48);
 private readonly totals=new PreviewQueryCache<number>(300000,64);
 private readonly facets=new PreviewQueryCache<Row>(300000,48);
 constructor(private db:Queryable,private snapshotId:string,private fallback:CatalogSearchProjectionRepository,private accountVerified:boolean){
  if(!/^[a-f0-9]{64}$/.test(snapshotId))throw Error("MODEL_INDEX_SNAPSHOT");
 }
 private safe(row:Row){return row.provider==="rakuten"&&row.merchant_key==="43984"?privateNetshoesOffer(row,this.accountVerified):row}
 private async attachHistory(rows:Row[]){
  if(!rows.length)return;
  const inputs=rows.map((r,ord)=>({ord,provider:r.provider,merchant_key:r.merchant_key,variant_key:r.variant_key,offer_key:r.offer_key,size:r.size,color:r.color}));
  const results=await this.db.query(`SELECT x.ord,prior.price_cents prior_cents,prior.observed_at prior_at,points.minimum,points.n
   FROM jsonb_to_recordset($2::jsonb) x(ord int,provider text,merchant_key text,variant_key text,offer_key text,size numeric,color text)
   JOIN uppulse_model_index.snapshots s ON s.id=$1
   LEFT JOIN LATERAL (SELECT min(o.price_cents) minimum,count(DISTINCT o.observed_at)::int n FROM uppulse_price_history.observations o
    WHERE o.provider=x.provider AND o.merchant_key=x.merchant_key AND o.variant_key=x.variant_key AND o.offer_key=x.offer_key AND o.size IS NOT DISTINCT FROM x.size AND o.color IS NOT DISTINCT FROM x.color
    AND o.available AND o.observed_at>=s.observed_at-interval '30 days' AND o.observed_at<=s.observed_at) points ON true
   LEFT JOIN LATERAL (SELECT min(o.price_cents) price_cents,o.observed_at FROM uppulse_price_history.observations o
    WHERE o.provider=x.provider AND o.merchant_key=x.merchant_key AND o.variant_key=x.variant_key AND o.offer_key=x.offer_key AND o.size IS NOT DISTINCT FROM x.size AND o.color IS NOT DISTINCT FROM x.color AND o.available
    AND o.observed_at>=s.observed_at-interval '30 days' AND o.observed_at<s.observed_at GROUP BY o.observed_at HAVING min(o.price_cents)=max(o.price_cents) ORDER BY o.observed_at DESC LIMIT 1) prior ON true`,[this.snapshotId,JSON.stringify(inputs)]);
  for(const h of results.rows){const row=rows[h.ord];if(!row||Number(h.n)<2||h.prior_cents==null)continue;
   const current=Math.round(Number(row.current_price)*100),prior=Number(h.prior_cents);
   row.price_history={windowDays:30,points:Number(h.n),previousCents:prior,previousAt:h.prior_at,minimumCents:Number(h.minimum),dropPercent:prior>current?Math.floor((prior-current)*10000/prior)/100:null};
  }
 }
 listProducts(f:SearchProjectionFilters){return this.pages.get(JSON.stringify([safeKey(f),f.page,f.pageSize,f.sort]),()=>this.loadProducts(f))}
 private async loadProducts(f:SearchProjectionFilters){
  const offset=(f.page-1)*f.pageSize;
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(f.pageSize)||f.pageSize<1||f.pageSize>100)throw Error("MODEL_INDEX_PAGE");
  const q=indexWhere(this.snapshotId,f),sort=aggregateOrders[f.sort]??aggregateOrders.recommended;
  q.params.push(f.pageSize,offset);
  // Rank narrow rows once, then use snapshot/model index lookups for only the
  // selected page. OFFSET 0 prevents flattening the correlated lookup into
  // a global join that grows with retained snapshots and price history.
  const result=await this.db.query(`WITH groups AS (SELECT model_id,min(price_cents) lowest,max(discount) best_discount,max(last_seen_at) latest,min(name) name,min(brand) brand,count(*)::int offer_count FROM uppulse_model_index.offers WHERE ${q.sql} GROUP BY model_id),
 page AS MATERIALIZED (SELECT *,row_number() over(ORDER BY ${sort},model_id) position FROM groups ORDER BY ${sort},model_id LIMIT $${q.params.length-1} OFFSET $${q.params.length}),
 page_offers AS MATERIALIZED (SELECT o.model_id,o.merchant,o.price_cents,o.offer_id,o.discount,o.size,o.payload
 FROM page p CROSS JOIN LATERAL (
 SELECT model_id,merchant,price_cents,offer_id,discount,size,payload FROM uppulse_model_index.offers
 WHERE ${q.sql} AND model_id=p.model_id OFFSET 0
 ) o),
 cheapest AS (SELECT DISTINCT ON (m.model_id) m.model_id,m.payload FROM page_offers m ORDER BY m.model_id,m.price_cents,m.offer_id),
 stores AS (SELECT DISTINCT ON (m.model_id,m.merchant) m.model_id,m.merchant,m.price_cents,m.offer_id,m.payload FROM page_offers m ORDER BY m.model_id,m.merchant,m.price_cents,m.offer_id),
 store_counts AS (SELECT m.model_id,m.merchant,count(DISTINCT m.price_cents)::int price_count,count(*)::int offer_count FROM page_offers m GROUP BY m.model_id,m.merchant),
 low_colors AS (SELECT m.model_id,m.merchant,NULLIF(btrim(m.payload->>'color'),'') color,array_agg(DISTINCT m.size ORDER BY m.size) FILTER(WHERE m.size IS NOT NULL) sizes,bool_or(m.size IS NULL) unknown_size,count(*)::int offers
 FROM page_offers m JOIN stores s ON s.model_id=m.model_id AND s.merchant=m.merchant AND s.price_cents=m.price_cents GROUP BY m.model_id,m.merchant,NULLIF(btrim(m.payload->>'color'),''))
 , low_summary AS (SELECT model_id,merchant,jsonb_agg(jsonb_build_object('color',color,'sizes',COALESCE(to_jsonb(sizes),'[]'::jsonb),'unknownSize',unknown_size,'offers',offers) ORDER BY color NULLS LAST) variants FROM low_colors GROUP BY model_id,merchant),
 promotions AS (SELECT DISTINCT ON (m.model_id) m.model_id,m.payload FROM page_offers m WHERE m.discount IS NOT NULL ORDER BY m.model_id,m.discount DESC,m.price_cents,m.offer_id)
 SELECT p.model_id,p.offer_count,c.payload,pr.payload promotion,
 COALESCE((SELECT jsonb_agg(s.payload||jsonb_build_object('price_group_count',sc.price_count,'store_offer_count',sc.offer_count,'price_group_variants',ls.variants) ORDER BY s.price_cents,s.merchant,s.offer_id) FROM stores s JOIN store_counts sc USING(model_id,merchant) JOIN low_summary ls USING(model_id,merchant) WHERE s.model_id=p.model_id),'[]'::jsonb) stores
 FROM page p JOIN cheapest c USING(model_id) LEFT JOIN promotions pr USING(model_id) ORDER BY p.position`,q.params);
  await this.attachHistory(result.rows.flatMap(r=>r.stores));
  return result.rows.map(r=>({...this.safe(r.payload),model_id:r.model_id,model_offer_count:r.offer_count,model_stores:r.stores.map((s:Row)=>this.safe(s)),model_promotion:r.promotion?this.safe(r.promotion):null}));
 }
 countProducts(f:Filters){return this.totals.get(safeKey(f),async()=>{const q=indexWhere(this.snapshotId,f);const sql=q.sql==="snapshot_id=$1"?"SELECT model_count total FROM uppulse_model_index.snapshots WHERE id=$1":"SELECT count(DISTINCT model_id)::int total FROM uppulse_model_index.offers WHERE "+q.sql;return Number((await this.db.query(sql,q.params)).rows[0]?.total??0)})}
 getFacets(f:Filters){return this.facets.get(safeKey(f),()=>this.loadFacets(f))}
 private async loadFacets(f:Filters){
  const specs=[["brands","brand"],["genders","gender"],["ageGroups","age_group"],["audiences","audience"],["sizes","size"],["styles","style"],["merchants","merchant"],["colors","unnest(colors)"]] as const;
  // Bounded sequential scans: avoid nine concurrent heavy queries on the small preview database.
  const result:Row={};
  for(const [dimension,expr] of specs){
   const q=indexWhere(this.snapshotId,f,dimension);
   result[dimension]=(await this.db.query(`SELECT value::text value,count(DISTINCT model_id)::int count FROM
    (SELECT model_id,${expr} value FROM uppulse_model_index.offers WHERE ${q.sql}) x WHERE value IS NOT NULL GROUP BY value ORDER BY count DESC,value`,q.params)).rows;
  }
  const sport=indexWhere(this.snapshotId,f,"activities");
  const labels=SPORT_FILTER_OPTIONS.flatMap(label=>SPORT_SOURCE_CODES[label].map(code=>({label,code})));
  sport.params.push(JSON.stringify(labels));
  result.activities=(await this.db.query(`SELECT l.label value,count(DISTINCT o.model_id)::int count FROM
    (SELECT model_id,unnest(activities) code FROM uppulse_model_index.offers WHERE ${sport.sql}) o
    JOIN jsonb_to_recordset($${sport.params.length}::jsonb) l(label text,code text) USING(code) GROUP BY l.label ORDER BY count DESC,l.label`,sport.params)).rows;
  const q=indexWhere(this.snapshotId,f,"discounts");
  result.discounts=(await this.db.query("SELECT jsonb_build_object("+Object.entries(buckets).map(([label,predicate])=>"'"+label+"',count(DISTINCT model_id) FILTER(WHERE "+predicate+")").join(",")+") discounts FROM uppulse_model_index.offers WHERE "+q.sql,q.params)).rows[0]?.discounts??{};
  const p=indexWhere(this.snapshotId,f,"price");
  const price=(await this.db.query("SELECT COALESCE(floor(min(price_cents)/100.0),0)::int min,COALESCE(ceil(max(price_cents)/100.0),0)::int max FROM uppulse_model_index.offers WHERE "+p.sql,p.params)).rows[0];
  result.priceMin=price.min;result.priceMax=price.max;return result;
 }
 async getModelOptions(modelId:string,f:Filters,page:number,pageSize:number,group?:{merchant:string;priceCents:number}){
  if(!/^[a-f0-9]{64}$/.test(modelId)||!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)throw Error("MODEL_OPTIONS_SCOPE");
  const q=indexWhere(this.snapshotId,f);q.params.push(modelId);
  let where=q.sql+" AND model_id=$"+q.params.length;
  if(group){if(!group.merchant||group.merchant.length>150||!Number.isSafeInteger(group.priceCents)||group.priceCents<1)throw Error("MODEL_PRICE_GROUP_SCOPE");q.params.push(group.merchant,group.priceCents);where+=" AND merchant=$"+(q.params.length-1)+" AND price_cents=$"+q.params.length;}
  const total=Number((await this.db.query("SELECT count(*)::int total FROM uppulse_model_index.offers WHERE "+where,q.params)).rows[0]?.total??0);
  q.params.push(pageSize,(page-1)*pageSize);
  const rows=(await this.db.query("SELECT payload FROM uppulse_model_index.offers WHERE "+where+" ORDER BY price_cents,merchant,offer_id LIMIT $"+(q.params.length-1)+" OFFSET $"+q.params.length,q.params)).rows.map(r=>r.payload as Row);
  await this.attachHistory(rows);
  return {total,rows:rows.map(r=>this.safe(r))};
 }
 async getModelPriceGroups(modelId:string,f:Filters,page:number,pageSize:number){
  if(!/^[a-f0-9]{64}$/.test(modelId)||!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>50)throw Error("MODEL_PRICE_GROUP_SCOPE");
  const q=indexWhere(this.snapshotId,f);q.params.push(modelId);
  const where=q.sql+" AND model_id=$"+q.params.length;
  const total=Number((await this.db.query("SELECT count(*)::int total FROM (SELECT merchant,price_cents FROM uppulse_model_index.offers WHERE "+where+" GROUP BY merchant,price_cents) groups",q.params)).rows[0]?.total??0);
  q.params.push(pageSize,(page-1)*pageSize);
  const rows=(await this.db.query(`WITH matched AS MATERIALIZED (SELECT * FROM uppulse_model_index.offers WHERE ${where}),
   groups AS (SELECT merchant,price_cents,count(*)::int offers FROM matched GROUP BY merchant,price_cents),
   page AS MATERIALIZED (SELECT * FROM groups ORDER BY price_cents,merchant LIMIT $${q.params.length-1} OFFSET $${q.params.length}),
   colors AS (SELECT m.merchant,m.price_cents,NULLIF(btrim(m.payload->>'color'),'') color,array_agg(DISTINCT m.size ORDER BY m.size) FILTER(WHERE m.size IS NOT NULL) sizes,bool_or(m.size IS NULL) unknown_size,count(*)::int offers
    FROM matched m JOIN page p USING(merchant,price_cents) GROUP BY m.merchant,m.price_cents,NULLIF(btrim(m.payload->>'color'),''))
   SELECT p.merchant,p.price_cents::text price_cents,p.offers,
    (SELECT jsonb_agg(jsonb_build_object('color',c.color,'sizes',COALESCE(to_jsonb(c.sizes),'[]'::jsonb),'unknownSize',c.unknown_size,'offers',c.offers) ORDER BY c.color NULLS LAST) FROM colors c WHERE c.merchant=p.merchant AND c.price_cents=p.price_cents) variants
   FROM page p ORDER BY p.price_cents,p.merchant`,q.params)).rows;
  return {total,rows};
 }
 async getProduct(id:string){if(!/^[a-f0-9]{64}$/.test(id))return this.fallback.getProduct(id);return (await this.getModelOptions(id,{},1,100)).rows}
 getOffer(id:string){return this.fallback.getOffer(id)}
 getVariantOptions(id:string){return this.fallback.getVariantOptions?.(id)??Promise.resolve([])}
}
