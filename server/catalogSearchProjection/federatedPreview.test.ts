import test from "node:test";
import assert from "node:assert/strict";
import {FederatedPreviewRepository,compareFederated,combineFacets,PreviewQueryCache,privateNetshoesDestination,privateNetshoesOffer} from "./federatedPreview";
const row=(id:string,price:number,shop:string)=>({product_id:id,merchant_id:shop,merchant_name:shop,representative_offer_id:id,affiliate_url:"https://example.test/",__federated_sort:String(price)});
function source(rows:ReturnType<typeof row>[]){
 return {
  async listProducts(f:any){return rows.slice((f.page-1)*f.pageSize,f.page*f.pageSize)},
  async countProducts(){return rows.length},
  async getFacets(){return {merchants:[{value:rows[0]?.merchant_name,count:rows.length}],priceMin:10,priceMax:40,discounts:{"Sem desconto":rows.length}}},
  async getProduct(id:string){return rows.filter(r=>r.product_id===id)},
  async getOffer(id:string){return rows.find(r=>r.representative_offer_id===id)??null}
 };
}
test("global paging interleaves sources and suppresses unverified tracking",async()=>{
 const repo=new FederatedPreviewRepository(source([row("a",10,"Other"),row("c",30,"Other")]),source([row("b",20,"Netshoes"),row("d",40,"Netshoes")]));
 const data=await repo.listProducts({page:2,pageSize:2,sort:"price-asc"});
 assert.deepEqual(data.map(x=>x.product_id),["c","d"]);
 assert.equal(data[1].affiliate_url,null);
 assert.equal(data[1].private_tracking_pending,true);
 assert.equal(await repo.countProducts({}),4);
 assert.equal(await repo.getOffer("d"),null);
 assert.equal((await repo.getProduct("d"))[0].affiliate_url,null);
});
test("facets sum projection rows and preserve genuine zero lower bound",()=>{
 const a={brands:[{value:"Nike",count:2}],priceMin:0,priceMax:60,discounts:{"Sem desconto":1}},b={brands:[{value:"Nike",count:3}],priceMin:20,priceMax:80,discounts:{"Sem desconto":3}};
 const out=combineFacets(a,b,true,true);
 assert.deepEqual(out.brands,[{value:"Nike",count:5}]);assert.equal(out.priceMin,0);assert.equal(out.priceMax,80);
 assert.deepEqual(out.discounts,{"Sem desconto":4});
});
test("tie ordering stable and null last in both directions",()=>{
 assert.ok(compareFederated(row("a",10,"Other"),row("b",10,"Netshoes"),"price-desc")<0);
 assert.ok(compareFederated({...row("a",10,"Other"),__federated_sort:null},row("b",10,"Netshoes"),"price-desc")>0);
});

test("identical concurrent requests coalesce, rejected loads retry, cache bounded",async()=>{
 let loads=0;const cache=new PreviewQueryCache<number>(30000,2);
 const load=async()=>++loads;
 assert.deepEqual(await Promise.all([cache.get("a",load),cache.get("a",load),cache.get("a",load)]),[1,1,1]);
 assert.equal(loads,1);
 await assert.rejects(cache.get("bad",async()=>{throw Error("transient")}),/transient/);
 assert.equal(await cache.get("bad",load),2);
 assert.equal(await cache.get("new",load),3);
 assert.equal(await cache.get("a",load),4);
});
test("private direct test link never sends Rakuten redirect or exposes invalid destination",()=>{
 const link=(dest:string)=>"https://click.linksynergy.com/link?id=AbCdEf12345&offerid=123.456&type=15&murl="+encodeURIComponent(dest);
 assert.equal(privateNetshoesDestination(link("https://www.netshoes.com.br/p/teste")),"https://www.netshoes.com.br/p/teste");
 for(const dest of ["https://evil.example/p","http://netshoes.com.br/p","https://netshoes.com.br.evil.example/p","https://u:p@netshoes.com.br/p"])
  assert.equal(privateNetshoesDestination(link(dest)),null);
 assert.equal(privateNetshoesDestination("https://netshoes.com.br/p"),null);
});

test("tracking gate stays closed by default and rejects a different publisher",()=>{
 const other="https://click.linksynergy.com/link?id=AbCdEf12345&offerid=123.456&type=15&murl="+encodeURIComponent("https://www.netshoes.com.br/p/teste");
 const row={affiliate_url:other};
 for(const flag of [false,true]){
  const out=privateNetshoesOffer(row,flag);
  assert.equal(out.affiliate_url,null);assert.equal(out.private_tracking_pending,true);
  assert.equal(out.private_netshoes_preview,true);assert.equal(out.preview_test_url,"https://www.netshoes.com.br/p/teste");
 }
});
