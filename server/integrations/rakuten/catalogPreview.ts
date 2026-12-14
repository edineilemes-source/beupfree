import pg from "pg";
import {createHash} from "node:crypto";
import {createReadStream,readFileSync,statSync,statfsSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
import {assessRakuten,inspectTracking,type RakutenRecord} from "./adapter";
import {classifyProductTaxonomy} from "../awin/productTaxonomy";
import {CATALOG_CLASSIFIER_VERSION,CATALOG_NORMALIZER_VERSION,normalizeCatalogColour} from "../awin/operationalCatalog";
import {buildCatalogSearchProjection,type ProjectionSourceRow} from "../../catalogSearchProjection/builder";
import {PgCatalogSearchProjectionRepository} from "../../catalogSearchProjection/repository";
import {findSelectedBrandFromField} from "../../../shared/product-knowledge/brand-policy";
import {canonicalGtin} from "./reconcile";
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const hex=/^[a-f0-9]{64}$/;
const key=(...v:unknown[])=>hash(["rakuten-preview-v1",...v]);
const id=(h:string)=>[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");
const provider=id(key("provider")),merchant=id(key("merchant","43984")),feed=id(key("feed","43984","4787117"));
type Row=Record<string,unknown>;
const cols={
 brands:"id,name,slug,display_name",
 commerce_providers:"id,code,name,provider_type,active",
 commerce_merchants:"id,provider_id,external_merchant_id,name,active",
 commerce_feeds:"id,provider_id,merchant_id,external_feed_id,name,active,metadata",
 products:"id,brand_id,main_name,slug,main_image_url,catalog_status",
 external_product_identities:"product_id,provider_id,merchant_id,feed_id,external_product_key,identity_method,publication_state,active",
 product_variants:"id,product_id,provider_id,merchant_id,external_variant_key,merchant_product_id,gtin,mpn,size,colour,attributes,active,last_seen_at",
 offers:"id,product_id,variant_id,provider_id,merchant_id,external_offer_key,current_price,original_price,discount_percent,currency,affiliate_url,seller_name,in_stock,is_for_sale,stock_status,active,status,last_seen_at",
 product_images:"product_id,url,provider_id,is_primary",
 commerce_raw_feed_items:"provider_id,merchant_id,feed_id,external_product_id,merchant_product_id,identity_hash,content_hash,raw_payload,last_seen_at",
 offer_promotion_evidence:"offer_id,feed_id,promotion_status,promotion_evidence_type,old_price,current_price,discount_percent,evidence_source,evidence_observed_at",
 product_catalog_classifications:"product_id,provider_id,merchant_id,universe,style,activities,confidence,reason_codes,operational_state,classifier_version,classified_at,source_evidence",
 product_variant_normalizations:"variant_id,size_raw,size_normalized,size_status,colour_raw,colour_normalized,colour_status,colour_taxonomy,normalizer_version,normalized_at,reason_codes",
 catalog_search_products:"product_id,provider_id,merchant_id,representative_offer_id,product_name,brand_raw,brand_normalized,audience_raw,audience_normalized,gender_normalized,age_group_normalized,demographic_taxonomy_version,demographic_evidence,universe,style,activities,current_price,previous_price,discount_percent,promotion_status,currency,available,normalized_sizes,normalized_colors,color_family_ids,color_taxonomy_version,primary_image_url,catalog_state,classifier_version,normalizer_version,source_snapshot,projection_version,source_updated_at,projected_at"
} as const;
type Table=keyof typeof cols;
const snake=(o:Row)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k.replace(/[A-Z]/g,m=>"_"+m.toLowerCase()),v]));
function manifest(path:string){if(statSync(path).size>1024*1024)throw Error("PREVIEW_MANIFEST_LIMIT");return JSON.parse(readFileSync(path,"utf8"));}
function reader(path:string){
 if(!statSync(path).isFile()||statSync(path).size>1024**3)throw Error("PREVIEW_FILE_LIMIT");
 const h=createHash("sha256"),input=createReadStream(path);input.on("data",b=>h.update(b));const lines=createInterface({input,crlfDelay:Infinity});
 return {h,input,lines,it:lines[Symbol.asyncIterator]()};
}
export function mapPreviewRow(r:RakutenRecord,e:any,observed:string){
 const brand=findSelectedBrandFromField(r.brand)?.canonical;
 if(!brand||assessRakuten(r).decision!=="CANDIDATE"||r.source.mid!=="43984"||r.source.sid!=="4787117"||r.source.kind!=="full"||r.affiliateVerified!==false||!inspectTracking(r.affiliateUrl,"43984").structureValid||!hex.test(r.identityKey)||!hex.test(r.contentHash)||e.provider!=="rakuten"||e.mid!=="43984"||e.sid!=="4787117"||e.status!=="STAGED_REVIEW"||e.publicationAllowed!==false||e.affiliateAccountVerified!==false||e.identityKey!==r.identityKey||e.contentHash!==r.contentHash||e.sourceName!==r.name||e.sku!==r.sku||e.sourceProductId!==r.externalProductId||e.brand!==brand||e.gtin!==canonicalGtin(r.validGtin)||e.currentPrice!==r.price.currentPrice||e.previousPrice!==r.price.previousPrice||e.priceStatus!==r.price.status||e.discountPercent!==r.price.discountPercent||e.currency!=="BRL"||e.availability!=="in-stock"||e.imageUrl!==r.imageUrl||e.affiliateUrl!==r.affiliateUrl||e.size!==null||e.productMasterId!==null)throw Error("PREVIEW_ROW_MISMATCH");
 if(!r.price.currentPrice||!r.imageUrl||!r.affiliateUrl)throw Error("PREVIEW_COMMERCIAL_INVALID");
 const t=classifyProductTaxonomy({merchantCategory:r.category,categoryPath:r.secondaryCategory,productType:r.attributes.productType,name:r.name,description:r.shortDescription??r.description,brand:r.brand,attributes:r.attributes.style??""});
 // Local preview only: source product ID plus exact title/brand and taxonomy.
 // Missing ID isolates the SKU. Neither grouping nor GTIN creates a master.
 const pk=key("product",r.externalProductId??r.identityKey,r.name,brand,t.universe,t.style,[...t.activities].sort()),pid=id(pk),vid=id(key("variant",r.identityKey)),oid=id(key("offer",r.identityKey)),bid=id(key("brand",brand));
 const color=normalizeCatalogColour(r.attributes.color);
 const source:ProjectionSourceRow={productId:pid,providerId:provider,merchantId:merchant,productName:r.name!,brandRaw:brand,audienceRaw:r.attributes.gender,catalogState:"CATALOG_ELIGIBLE",universe:t.universe,style:t.style,activities:t.activities,classifierVersion:CATALOG_CLASSIFIER_VERSION,variantId:vid,sizeNormalized:null,sizeStatus:"RAW_ONLY",colorRaw:r.attributes.color,colorNormalized:color.normalized,colorStatus:color.status,normalizerVersion:CATALOG_NORMALIZER_VERSION,offerId:oid,currentPrice:r.price.currentPrice,previousPrice:r.price.previousPrice??r.price.currentPrice,discountPercent:r.price.discountPercent,currency:"BRL",inStock:true,promotionStatus:r.price.status,primaryImageUrl:r.imageUrl,feedId:feed,sourceUpdatedAt:observed};
 return {pk,pid,vid,oid,bid,brand,source,t,color,identity:r.identityKey,content:r.contentHash,sku:r.sku,external:r.externalProductId,mpn:r.mpn,gtin:canonicalGtin(r.validGtin),sizeRaw:r.attributes.sizeRaw,image:r.imageUrl,affiliate:r.affiliateUrl,entry:e,rawBrand:r.brand};
}
export async function importPreview(stage:string,plan:string,refresh:string,acquisition:string,url:string,batch:string,stageHash:string,offersHash:string,count:number){
 const u=new URL(url);
 if(u.hostname!=="127.0.0.1"||u.port!=="5437"||u.pathname!=="/uppulse_rakuten_catalog_preview"||u.username!=="uppulse_rakuten_preview_writer"||!u.password||u.search||u.hash)throw Error("PREVIEW_DB_SCOPE");
 if(![batch,stageHash,offersHash].every(x=>hex.test(x))||!Number.isSafeInteger(count)||count<1||count>200000)throw Error("PREVIEW_INPUT");
 const sm=manifest(join(stage,"manifest.json")),em=manifest(join(plan,"manifest.json")),rm=manifest(join(refresh,"manifest.json")),am=manifest(acquisition);
 if(sm.artifactHash!==stageHash||sm.candidates!==count||em.batchId!==batch||em.stageHash!==stageHash||em.offersHash!==offersHash||em.rows!==count||rm.baselineBatch!==batch||rm.baselineHash!==offersHash||rm.counts?.NO_CHANGE!==count||rm.changesRows!==0||rm.sourceHash!==am.sha256||am.mid!=="43984"||am.sid!=="4787117"||!Number.isFinite(Date.parse(am.downloadedAt))||[sm,em,rm,am].some(x=>x.publicationAllowed!==false))throw Error("PREVIEW_MANIFEST_MISMATCH");
 const observed=new Date(am.downloadedAt).toISOString();
 const db=new pg.Client({connectionString:url,application_name:"rakuten_private_catalog_preview",connectionTimeoutMillis:10000});
 let phase="CONNECT",activeTable:string|null=null;
 await db.connect();
 try{
  await db.query("BEGIN");await db.query("SET LOCAL statement_timeout='120s'");await db.query("SET LOCAL lock_timeout='10s'");
  const g=(await db.query("SELECT current_database() db,current_user usr,session_user sess,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows[0];
  if(g.db!=="uppulse_rakuten_catalog_preview"||g.usr!=="uppulse_rakuten_preview_writer"||g.sess!==g.usr||[g.rolsuper,g.rolcreatedb,g.rolcreaterole,g.rolreplication,g.rolbypassrls].some(x=>x!==false))throw Error("PREVIEW_ROLE");
  await db.query("SELECT pg_advisory_xact_lock(43984,4787117)");
  const repo=new PgCatalogSearchProjectionRepository(db,false);
  const existing=(await db.query("SELECT batch_id,offers_hash,source_hash,report FROM public.rakuten_preview_journal")).rows;
  if(existing.length){
   if(existing.length!==1||existing[0].batch_id!==batch||existing[0].offers_hash!==offersHash||existing[0].source_hash!==rm.sourceHash)throw Error("PREVIEW_DIFFERENT_BATCH");
   const report=existing[0].report;
   if(await repo.countProducts({externalMerchantId:"43984",available:true})!==report.searchRows||Number((await db.query("SELECT count(*)::int n FROM public.offers")).rows[0].n)!==count)throw Error("PREVIEW_REPLAY_COUNT");
   await db.query("COMMIT");return {...report,status:"PRIVATE_CATALOG_ALREADY_IMPORTED",replay:true};
  }
  phase="EMPTY_DATABASE";
  for(const t of Object.keys(cols) as Table[])if((await db.query("SELECT EXISTS(SELECT 1 FROM public."+t+" LIMIT 1) AS has")).rows[0].has)throw Error("PREVIEW_NOT_EMPTY");
  function checkDisk(){
   const disk=statfsSync("/workspaces");
   if(disk.bavail*disk.bsize<1024**3)throw Error("PREVIEW_DISK_RESERVE");
  }
  checkDisk();
  async function insert(t:Table,rows:Row[]){
   activeTable=t;
   checkDisk();
   for(let i=0;i<rows.length;i+=500)await db.query("INSERT INTO public."+t+"("+cols[t]+") SELECT "+cols[t]+" FROM jsonb_populate_recordset(NULL::public."+t+",$1::jsonb)",[JSON.stringify(rows.slice(i,i+500))]);
  }
  phase="READ_VERIFIED_ROWS";
  const a=reader(join(stage,"candidates.jsonl")),b=reader(join(plan,"offers.jsonl"));
  const groups=new Map<string,ReturnType<typeof mapPreviewRow>[]>(),seen=new Set<string>(),brands=new Map<string,Row>();
  try{
   while(true){
    const [x,y]=await Promise.all([a.it.next(),b.it.next()]);
    if(x.done||y.done){if(x.done!==y.done)throw Error("PREVIEW_ROW_COUNT");break;}
    if(!x.value||!y.value||x.value.length>256*1024||y.value.length>256*1024||seen.size>=count)throw Error("PREVIEW_ROW_LIMIT");
    const v=mapPreviewRow(JSON.parse(x.value),JSON.parse(y.value),observed);
    if(seen.has(v.identity))throw Error("PREVIEW_DUPLICATE");seen.add(v.identity);
    const bucket=groups.get(v.pid)??[];bucket.push(v);groups.set(v.pid,bucket);
    brands.set(v.bid,{id:v.bid,name:v.brand,slug:"rakuten-"+v.bid,display_name:v.brand});
   }
   if(seen.size!==count||a.h.digest("hex")!==stageHash||b.h.digest("hex")!==offersHash)throw Error("PREVIEW_HASH");
  }finally{a.lines.close();b.lines.close();a.input.destroy();b.input.destroy();}
  const colourConstraint=(await db.query("SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='public.product_variant_normalizations'::regclass AND conname='chk_variant_colour_status'")).rows[0]?.definition as string|undefined;
  const legacyColour=Boolean(colourConstraint?.includes("NORMALIZED_SAFE")&&!colourConstraint.includes("EXACT"));
  phase="PROVIDER";
  await insert("brands",[...brands.values()]);
  await insert("commerce_providers",[{id:provider,code:"rakuten",name:"Rakuten Advertising",provider_type:"affiliate_network",active:false}]);
  await insert("commerce_merchants",[{id:merchant,provider_id:provider,external_merchant_id:"43984",name:"Netshoes",active:false}]);
  await insert("commerce_feeds",[{id:feed,provider_id:provider,merchant_id:merchant,external_feed_id:"43984:4787117:full",name:"Netshoes Product Catalog",active:false,metadata:{privatePreview:true,sourceHash:rm.sourceHash,observedAt:observed,sourceTimestampVerified:false}}]);
  phase="COMMERCIAL_INSERT";
  let products=0,searchRows=0,regular=0,promotion=0;
  const all=[...groups.values()];
  for(let start=0;start<all.length;start+=200){
   const group=all.slice(start,start+200),rows=group.flat(),firsts=group.map(g=>g[0]);
   await insert("products",firsts.map(v=>({id:v.pid,brand_id:v.bid,main_name:v.source.productName,slug:"rakuten-"+v.pk,main_image_url:v.image,catalog_status:"draft"})));
   await insert("external_product_identities",firsts.map(v=>({product_id:v.pid,provider_id:provider,merchant_id:merchant,feed_id:feed,external_product_key:v.pk,identity_method:"source_id_exact_title_preview",publication_state:"staging",active:false})));
   await insert("product_variants",rows.map(v=>({id:v.vid,product_id:v.pid,provider_id:provider,merchant_id:merchant,external_variant_key:v.identity,merchant_product_id:v.sku,gtin:v.gtin,mpn:v.mpn,size:null,colour:v.source.colorRaw,attributes:{sourceProductId:v.external,sizeRaw:v.sizeRaw,sizeHypothesis:v.entry.sizeHypothesis,masterLinkSuggestions:v.entry.masterLinkSuggestions,privatePreview:true},active:false,last_seen_at:observed})));
   await insert("offers",rows.map(v=>({id:v.oid,product_id:v.pid,variant_id:v.vid,provider_id:provider,merchant_id:merchant,external_offer_key:v.identity,current_price:v.source.currentPrice,original_price:v.entry.previousPrice,discount_percent:Math.round(v.source.discountPercent),currency:"BRL",affiliate_url:v.affiliate,seller_name:"Netshoes",in_stock:true,is_for_sale:true,stock_status:"in-stock",active:false,status:"paused",last_seen_at:observed})));
   await insert("product_images",firsts.map(v=>({product_id:v.pid,url:v.image,provider_id:provider,is_primary:true})));
   await insert("commerce_raw_feed_items",rows.map(v=>({provider_id:provider,merchant_id:merchant,feed_id:feed,external_product_id:v.external,merchant_product_id:v.sku,identity_hash:v.identity,content_hash:v.content,raw_payload:{...v.entry,sourceBrand:v.rawBrand,privatePreview:true},last_seen_at:observed})));
   await insert("offer_promotion_evidence",rows.map(v=>({offer_id:v.oid,feed_id:feed,promotion_status:v.source.promotionStatus,promotion_evidence_type:"MERCHANT_FEED",old_price:v.source.previousPrice,current_price:v.source.currentPrice,discount_percent:v.source.discountPercent,evidence_source:"rakuten_full",evidence_observed_at:observed})));
   await insert("product_catalog_classifications",firsts.map(v=>({product_id:v.pid,provider_id:provider,merchant_id:merchant,universe:v.t.universe,style:v.t.style,activities:v.t.activities,confidence:v.t.confidence,reason_codes:v.t.reasons,operational_state:"CATALOG_ELIGIBLE",classifier_version:CATALOG_CLASSIFIER_VERSION,classified_at:observed,source_evidence:{privatePreview:true,affiliateAccountVerified:false}})));
   await insert("product_variant_normalizations",rows.map(v=>({variant_id:v.vid,size_raw:v.sizeRaw,size_normalized:null,size_status:"RAW_ONLY",colour_raw:v.source.colorRaw,colour_normalized:v.color.normalized,colour_taxonomy:v.color.taxonomy,colour_status:legacyColour?(v.color.normalized?.length?"NORMALIZED_SAFE":v.color.status==="REVIEW"?"SUSPICIOUS":"RAW_ONLY"):v.color.status,normalizer_version:CATALOG_NORMALIZER_VERSION,normalized_at:observed,reason_codes:["SIZE_UNVERIFIED"]})));
   const projection=buildCatalogSearchProjection(rows.map(v=>v.source),observed);
   if(projection.rows.length!==group.length||projection.rows.some(x=>x.normalizedSizes.length!==0))throw Error("PREVIEW_PROJECTION");
   await insert("catalog_search_products",projection.rows.map(v=>snake({...v,sourceSnapshot:rm.sourceHash})));
   products+=group.length;searchRows+=projection.rows.length;
   for(const v of rows)if(v.source.promotionStatus==="REGULAR_PRICE")regular++;else promotion++;
   if(start%2000===0)console.error("CATALOG_PREVIEW_PROGRESS",products);
  }
  phase="VERIFY_REAL_REPOSITORY";
  checkDisk();
  const filters={externalMerchantId:"43984",available:true};
  const total=await repo.countProducts(filters),sample=await repo.listProducts({...filters,page:1,pageSize:10,sort:"price-asc"}),facets=await repo.getFacets(filters);
  const c=(await db.query("SELECT (SELECT count(*)::int FROM public.products) products,(SELECT count(*)::int FROM public.product_variants) variants,(SELECT count(*)::int FROM public.offers) offers,(SELECT count(*)::int FROM public.offers WHERE active OR status='active') active,(SELECT count(*)::int FROM public.products WHERE catalog_status='published') published")).rows[0];
  if(total!==searchRows||!sample.length||sample.some(x=>x.merchant_name!=="Netshoes")||c.products!==products||c.variants!==count||c.offers!==count||c.active!==0||c.published!==0||regular+promotion!==count)throw Error("PREVIEW_INTEGRITY");
  const report={status:"PRIVATE_CATALOG_IMPORTED",database:"uppulse_rakuten_catalog_preview",products,variants:count,offers:count,searchRows,regular,promotion,brands:brands.size,repositoryCount:total,facets:{brands:(facets.brands as unknown[]|undefined)?.length??0,merchants:facets.merchants,activities:facets.activities},sizeVerified:0,masterWrites:0,publicationAllowed:false,affiliateAccountVerified:false,published:0,sourceTimestampVerified:false,commercialProductionWrites:0};
  await db.query("INSERT INTO public.rakuten_preview_journal(batch_id,offers_hash,source_hash,report) VALUES($1,$2,$3,$4)",[batch,offersHash,rm.sourceHash,report]);
  await db.query("COMMIT");return report;
 }catch(e){const err=e as {code?:string;constraint?:string;table?:string};const c=err?.code;const safe=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_]{1,100}$/.test(v)?v:null;console.error("CATALOG_PREVIEW_DIAGNOSTIC",JSON.stringify({phase,table:safe(err?.table)??activeTable,constraint:safe(err?.constraint),code:typeof c==="string"&&/^[A-Z0-9_]{2,32}$/.test(c)?c:"UNKNOWN"}));await db.query("ROLLBACK").catch(()=>{});throw e;}finally{await db.end();}
}
