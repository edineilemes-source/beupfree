import {checkNetshoesAccount} from "../integrations/rakuten/trackingAccount";
import {inspectTracking} from "../integrations/rakuten/adapter";
import type {CatalogSearchProjectionRepository,SearchProjectionFilters} from "./repository";
type Row=Record<string,unknown>;
type Filters=Omit<SearchProjectionFilters,"page"|"pageSize"|"sort">;
const textOrder=(a:unknown,b:unknown)=>Buffer.compare(Buffer.from(String(a)),Buffer.from(String(b)));
export function compareFederated(a:Row,b:Row,sort:SearchProjectionFilters["sort"]){
 const x=a.__federated_sort,y=b.__federated_sort;
 let n=0;
 if(x==null||y==null)n=x==null?(y==null?0:1):-1;
 else{
  n=sort==="name-asc"||sort==="brand-asc"?textOrder(x,y):Number(x)-Number(y);
  if(["recommended","price-desc","discount-desc","recent-desc"].includes(sort))n=-n;
 }
 return n||textOrder(a.product_id,b.product_id)||textOrder(a.merchant_id,b.merchant_id);
}
const safe=(row:Row):Row=>{
 const {__federated_sort,...data}=row;
 return data;
};
export function privateNetshoesDestination(value:unknown):string|null{
 if(typeof value!=="string"||!inspectTracking(value,"43984").structureValid)return null;
 const url=new URL(new URL(value).searchParams.get("murl")!);
 // A merchant reference only, never an affiliate link or an open redirect.
 return url.href;
}
export function privateNetshoesOffer(row:Row,accountVerified=false):Row{
 const verified=accountVerified&&checkNetshoesAccount(row.affiliate_url).accountMatches;
 return {...row,private_netshoes_preview:true,preview_test_url:verified?null:privateNetshoesDestination(row.affiliate_url),affiliate_url:verified?row.affiliate_url:null,private_tracking_pending:!verified};
}
const dimensions=["brands","audiences","genders","ageGroups","sizes","styles","activities","merchants","colors"] as const;
export function combineFacets(a:Row,b:Row,hasA:boolean,hasB:boolean){
 const result:Row={};
 for(const key of dimensions){
  const counts=new Map<string,number>();
  for(const source of [a,b])for(const item of (source[key]??[]) as {value:string;count:number}[]){
   counts.set(item.value,(counts.get(item.value)??0)+Number(item.count));
  }
  result[key]=[...counts].map(([value,count])=>({value,count})).sort((x,y)=>key==="sizes"?Number(x.value)-Number(y.value):y.count-x.count||textOrder(x.value,y.value));
 }
 const discounts:Record<string,number>={};
 for(const source of [a,b])for(const [key,value] of Object.entries((source.discounts??{}) as Row))discounts[key]=(discounts[key]??0)+Number(value);
 result.discounts=discounts;
 result.priceMin=hasA&&hasB?Math.min(Number(a.priceMin),Number(b.priceMin)):hasA?Number(a.priceMin):hasB?Number(b.priceMin):0;
 result.priceMax=Math.max(Number(a.priceMax??0),Number(b.priceMax??0));
 return result;
}
/** Short bounded cache for read-only preview; failures never cached, identical
 requests coalesce, keys do not contain account or session data. */
export class PreviewQueryCache<T>{
 private readonly entries=new Map<string,{expires:number;value:Promise<T>;pending:boolean}>();
 constructor(private ttl=30000,private max=64){}
 get(key:string,load:()=>Promise<T>):Promise<T>{
  const now=Date.now(),found=this.entries.get(key);
  if(found&&(found.pending||found.expires>now))return found.value;
  if(found)this.entries.delete(key);
  for(const [k,v] of this.entries)if(!v.pending&&v.expires<=now)this.entries.delete(k);
  while(this.entries.size>=this.max){
   const idle=[...this.entries].find(([,v])=>!v.pending);
   if(!idle)return Promise.reject(Error("PRIVATE_PREVIEW_BUSY"));
   this.entries.delete(idle[0]);
  }
  const entry={expires:now+this.ttl,value:Promise.resolve().then(load),pending:true};
  this.entries.set(key,entry);
  entry.value.then(()=>{entry.pending=false;entry.expires=Date.now()+this.ttl},()=>{if(this.entries.get(key)===entry)this.entries.delete(key)});
  return entry.value;
 }
}
const filterKey=(f:Filters)=>JSON.stringify(Object.entries(f).filter(([,v])=>v!==undefined).sort(([a],[b])=>textOrder(a,b)).map(([k,v])=>[k,Array.isArray(v)?[...v].sort():v]));
/** Private homologation only. Projection counts are per product/merchant, not Master groups. */
export class FederatedPreviewRepository implements CatalogSearchProjectionRepository {
 private totals=new PreviewQueryCache<number>();
 private facets=new PreviewQueryCache<Row>();
 private pages=new PreviewQueryCache<Row[]>(15000,48);
 constructor(private existing:CatalogSearchProjectionRepository,private netshoes:CatalogSearchProjectionRepository,private accountVerified=false){}
 private scope<T extends Filters>(f:T):T{return {...f,externalMerchantId:"43984",selectedBrandsOnly:true}}
 listProducts(f:SearchProjectionFilters){return this.pages.get(JSON.stringify([filterKey(f),f.page,f.pageSize,f.sort]),()=>this.loadProducts(f))}
 private async loadProducts(f:SearchProjectionFilters){
  const offset=(f.page-1)*f.pageSize,end=offset+f.pageSize;
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(end)||f.pageSize<1||f.pageSize>100)throw Error("PRIVATE_PREVIEW_PAGE");
  const chunk=Math.min(500,end),sortReference=new Date().toISOString();
  const sources=[this.existing,this.netshoes];
  const streams=sources.map(()=>({rows:[] as Row[],index:0,page:1,done:false}));
  const fill=async(i:number)=>{
   const s=streams[i];if(s.index<s.rows.length||s.done)return;
   if(s.page>1&&s.rows.length<chunk){s.done=true;return}
   const filters={...f,page:s.page++,pageSize:chunk,sortReference};
   const rows=await sources[i].listProducts(i===1?this.scope(filters):filters);
   s.rows=rows;s.index=0;if(!rows.length)s.done=true;
  };
  const output:Row[]=[];let processed=0;
  while(processed<end){
   await Promise.all([fill(0),fill(1)]);
   const x=streams[0].rows[streams[0].index],y=streams[1].rows[streams[1].index];
   if(!x&&!y)break;
   const i=!x?1:!y?0:compareFederated(x,y,f.sort)<=0?0:1;
   const row=streams[i].rows[streams[i].index++];
   if(processed++>=offset)output.push(safe(i===1?privateNetshoesOffer(row,this.accountVerified):row));
  }
  return output;
 }
 countProducts(f:Filters){return this.totals.get(filterKey(f),async()=>{const [a,b]=await Promise.all([this.existing.countProducts(f),this.netshoes.countProducts(this.scope(f))]);return a+b})}
 getFacets(f:Filters){return this.facets.get(filterKey(f),()=>this.loadFacets(f))}
 private async loadFacets(f:Filters){
  const {priceMin,priceMax,...priceScope}=f;
  const [a,b,ca,cb]=await Promise.all([this.existing.getFacets(f),this.netshoes.getFacets(this.scope(f)),this.existing.countProducts(priceScope),this.netshoes.countProducts(this.scope(priceScope))]);
  return combineFacets(a,b,ca>0,cb>0);
 }
 async getProduct(id:string){
  const [a,b]=await Promise.all([this.existing.getProduct(id),this.netshoes.getProduct(id)]);
  if(a.length&&b.length)throw Error("PRIVATE_PREVIEW_ID_COLLISION");
  return a.length?a:b.filter(x=>x.merchant_name==="Netshoes").map(row=>privateNetshoesOffer(row,this.accountVerified));
 }
 async getVariantOptions(id:string){
  const rows=await this.netshoes.getVariantOptions?.(id)??[];
  return rows.filter(row=>row.merchant_name==="Netshoes").map(row=>privateNetshoesOffer(row,this.accountVerified));
 }
 async getOffer(id:string){
  const existing=await this.existing.getOffer(id);
  if(existing||!this.accountVerified)return existing;
  const row=await this.netshoes.getOffer(id);
  return row?.merchant_name==="Netshoes"&&checkNetshoesAccount(row.affiliate_url).accountMatches?privateNetshoesOffer(row,true):null;
 }
}
