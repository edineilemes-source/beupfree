import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {test,expect,type Page} from '@playwright/test';
import {computeCrossFacets,applyFilters,type CatalogProduct} from '../../../client/src/lib/catalogFilters';
import {filtersFromSearch,localCatalogFilters} from '../../../client/src/lib/catalogState';
import {COLOR_TAXONOMY_VERSION,COLOR_FILTER_CONTRACT_VERSION,parseColorFilter} from '../../../shared/colorTaxonomy';
const product=(id:string,raw:string,brand:string,price:number):CatalogProduct=>({id,mainName:`Tênis ${brand} masculino corrida 40 Br`,mainImageUrl:null,primaryColor:raw,brand:{name:brand},category:null,averageRating:null,totalReviews:0,catalogSource:'operational',demonstrative:false,bestOffer:{id:`o-${id}`,currentPrice:String(price),originalPrice:String(price*2),discountPercent:50,affiliateUrl:'#',freeShipping:false}});
const products=[product('navy','azul marinho mystery','Nike',250),product('black','preto denim','Nike',300),product('white','branco','Adidas',400),product('incolor','incolor','Nike',220)];
async function mockCatalog(page:Page,serverDriven=true,fixtureProducts=products){
 // Serve built frontend through browser interception; no listening socket/backend.
 await page.route('http://127.0.0.1:5178/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith('/api/'))return route.fallback();
  const root=resolve('dist/public'), file=path.startsWith('/assets/')?resolve(root,'.'+path):resolve(root,'index.html');
  if(!file.startsWith(root+'/'))return route.abort();
  const types:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
  return route.fulfill({contentType:types[extname(file)]??'application/octet-stream',body:await readFile(file)});
 });
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/me')return route.fulfill({status:401,json:{error:'unauthenticated'}});
  if(url.pathname==='/api/products'){
   const filters=localCatalogFilters(filtersFromSearch(url.search));
   if(serverDriven){try{parseColorFilter(url.searchParams.get('cor')??undefined);}catch{return route.fulfill({status:400,json:{code:'INVALID_COLOR_FAMILY',error:'Remova a seleção inválida.'}});}}
   const filtered=serverDriven?applyFilters(fixtureProducts,filters):fixtureProducts;
   return route.fulfill({json:{serverDriven,demonstrative:false,catalogSource:'operational',total:filtered.length,products:filtered,facets:computeCrossFacets(fixtureProducts,filters),colorTaxonomyVersion:COLOR_TAXONOMY_VERSION,colorFilterContractVersion:COLOR_FILTER_CONTRACT_VERSION}});
  }
  return route.fulfill({json:[]});
 });
 await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());
}
async function openColors(page:Page){
 const section=page.getByTestId('section-cor');
 if(!await page.getByTestId('filter-cor-azul').isVisible())await section.click();
}
for(const serverDriven of [true,false])test(`cor roundtrip, second click, multiple colors, history, V1/V2 intersection (${serverDriven?'API':'local'})`,async({page})=>{
 await mockCatalog(page,serverDriven);await page.goto('/catalogo?marca=Nike&priceMin=200');await openColors(page);
 const blue=page.getByTestId('filter-cor-azul');await expect(blue).toBeVisible();
 await blue.click();await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('azul');
 await expect(page.getByTestId('text-catalog-count')).toContainText('1 produto');
 await page.getByTestId('filter-cor-preto').click();await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('azul,preto');
 await expect(page.getByTestId('text-catalog-count')).toContainText('2 produtos');
 expect(new URL(page.url()).searchParams.get('priceMin')).toBe('200');expect(new URL(page.url()).searchParams.get('marca')).toBe('Nike');
 await page.goBack();await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('azul');
 await page.goForward();await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('azul,preto');
 await page.reload();await openColors(page);await page.getByTestId('filter-cor-preto').click();
 await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('azul');
 await blue.click();await expect.poll(()=>new URL(page.url()).searchParams.has('cor')).toBe(false);
 expect(new URL(page.url()).searchParams.has('color')).toBe(false);
});
test('selected zero remains removable; invalid selection survives API error',async({page})=>{
 await mockCatalog(page);await page.goto('/catalogo?cor=metalico&marca=Nike');await openColors(page);
 const zero=page.getByTestId('filter-cor-metalico');await expect(zero).toBeVisible();await expect(zero).toContainText('0');await zero.click();
 await expect.poll(()=>new URL(page.url()).searchParams.has('cor')).toBe(false);
 await page.goto('/catalogo?cor=pretolino');await openColors(page);
 await expect(page.getByTestId('filter-cor-pretolino')).toBeVisible();await page.getByTestId('filter-cor-pretolino').click();
 await expect.poll(()=>new URL(page.url()).searchParams.has('cor')).toBe(false);
 await expect(page.getByTestId('grid-catalog-products')).toBeVisible();
});


test("vitrine abre com todos os grupos de filtro fechados, permite abrir Cor e Tamanho sem perder seleções",async({page})=>{
 await mockCatalog(page,false);
 await page.goto('/catalogo?cor=azul&tamanho=40');
 const groups=page.locator('button[data-testid^="section-"]');
 await expect(groups.first()).toBeVisible();
 const count=await groups.count();
 expect(count).toBeGreaterThanOrEqual(5);
 for(let i=0;i<count;i++)await expect(groups.nth(i)).toHaveAttribute('aria-expanded','false');
 await expect(page.getByTestId('filter-cor-azul')).toBeHidden();
 await expect(page.getByTestId('chip-cor-azul')).toBeVisible();
 await expect(page.getByTestId('chip-tamanho-40')).toBeVisible();
 const color=page.getByTestId('section-cor'),size=page.getByTestId('section-tamanho');
 await color.click();
 await expect(color).toHaveAttribute('aria-expanded','true');
 await expect(page.getByTestId('filter-cor-azul')).toBeVisible();
 await size.click();
 await expect(size).toHaveAttribute('aria-expanded','true');
 await expect(page.getByTestId('filter-tamanho-40')).toBeVisible();
 await color.click();
 await expect(color).toHaveAttribute('aria-expanded','false');
 await expect(size).toHaveAttribute('aria-expanded','true');
 await page.reload();
 await expect(page.getByTestId('section-cor')).toHaveAttribute('aria-expanded','false');
 await expect(page.getByTestId('section-tamanho')).toHaveAttribute('aria-expanded','false');
 await expect(page.getByTestId('chip-cor-azul')).toBeVisible();
 await expect(page.getByTestId('chip-tamanho-40')).toBeVisible();
});


test("busca compilada gera filtros selecionados e conserva alterações manuais",async({page})=>{
 await mockCatalog(page,true);
 await page.goto('/catalogo');
 await page.getByTestId('input-search').fill('Tênis Nike Precision 8 Low preto tamanho 40 até R$ 350');
 await page.getByTestId('button-search').click();
 await expect.poll(()=>new URL(page.url()).searchParams.get('busca')).toBe('Precision 8 Low');
 await expect.poll(()=>new URL(page.url()).searchParams.get('marca')).toBe('Nike');
 await expect.poll(()=>new URL(page.url()).searchParams.get('cor')).toBe('preto');
 await expect.poll(()=>new URL(page.url()).searchParams.get('tamanho')).toBe('40');
 await expect.poll(()=>new URL(page.url()).searchParams.get('priceMax')).toBe('350');
 await expect(page.getByTestId('section-cor')).toHaveAttribute('aria-expanded','false');
 await expect(page.getByTestId('section-tamanho')).toHaveAttribute('aria-expanded','false');
 await expect(page.getByTestId('chip-cor-preto')).toBeVisible();
 await expect(page.getByTestId('chip-tamanho-40')).toBeVisible();
 await page.getByTestId('chip-cor-preto').click();
 await expect.poll(()=>new URL(page.url()).searchParams.has('cor')).toBe(false);
 await page.reload();
 await expect(page.getByTestId('chip-tamanho-40')).toBeVisible();
 await expect(page.getByTestId('section-tamanho')).toHaveAttribute('aria-expanded','false');
});


test("compact storefront: original logo, no promo area, each store price above its variants",async({page})=>{
 const fixture=product("model-fixture","azul","Nike",295.77);
 fixture.modelComparison={id:"model-fixture",sourceProductId:fixture.id,evidence:"REVIEWED_MODEL",offerCount:4,bestPromotion:null,stores:[
  {sourceProductId:fixture.id,merchant:"Netshoes",size:34,color:null,priceGroupCount:2,priceGroupVariants:[{color:null,sizes:[34],unknownSize:true,offers:1}],offer:{id:"net-34",currentPrice:"295.77",originalPrice:null,discountPercent:null,affiliateUrl:"https://example.com/net-34",freeShipping:false}},
  {sourceProductId:fixture.id,merchant:"Dafiti BR",size:39,color:"Rosa",priceGroupCount:1,priceGroupVariants:[{color:"Rosa",sizes:[39],unknownSize:false,offers:1},{color:"Azul",sizes:[34,35],unknownSize:false,offers:2}],offer:{id:"daf-39",currentPrice:"299.99",originalPrice:"399.99",discountPercent:25,affiliateUrl:"https://example.com/daf-39",freeShipping:false}}
 ]};
 await mockCatalog(page,true,[fixture]);
 const fixtureStores=fixture.modelComparison.stores;
 const requestedScopes:string[]=[];
 await page.route('**/api/products?**',async route=>{
  const params=new URL(route.request().url()).searchParams;
  if(params.get('view')==='model-price-groups'){
   requestedScopes.push("all:"+String(params.get('groupMerchant')));
   return route.fulfill({json:{total:2,page:1,pageSize:20,groups:fixtureStores.map(o=>({merchant:o.merchant,priceCents:Math.round(Number(o.offer.currentPrice)*100),offerCount:1,variants:o.priceGroupVariants}))}});
  }
  if(params.get('view')==='model-options'){
   const merchant=params.get('groupMerchant'),price=params.get('groupPriceCents');
   requestedScopes.push(merchant+":"+price);
   const options=fixtureStores.filter(o=>o.merchant===merchant&&Math.round(Number(o.offer.currentPrice)*100)===Number(price));
   return route.fulfill({json:{total:options.length,page:1,pageSize:20,options}});
  }
  return route.fallback();
 });
 await page.goto('/catalogo');
 const logo=page.getByTestId('img-logo');
 await expect(logo).toBeVisible();
 expect(await logo.evaluate(el=>getComputedStyle(el).clipPath)).toContain("polygon");
 await expect(page.getByTestId('input-search')).toBeVisible();
 await expect(page.getByTestId('text-hero-title')).toHaveCount(0);
 await expect(page.locator('[data-testid^="hero-promo-"]')).toHaveCount(0);
 const stores=page.getByTestId('model-store-offer');
 const primary=page.getByTestId('button-buy-model-fixture');
 const primaryBox=await primary.boundingBox();
 expect(primaryBox).toBeTruthy();
 await expect(stores).toHaveCount(2);
 for(const store of await stores.all()){
  const name=await store.getByTestId('model-store-name').boundingBox();
  const price=await store.getByTestId('model-store-price').boundingBox();
  const variants=await store.getByTestId('model-store-variants').boundingBox();
  const button=store.getByTestId('model-store-link');
  const cta=await button.boundingBox();
  expect(name&&price&&variants&&cta).toBeTruthy();
  expect(price!.y).toBeGreaterThanOrEqual(name!.y+name!.height);
  expect(variants!.y).toBeGreaterThanOrEqual(price!.y+price!.height);
  expect(cta!.y).toBeGreaterThanOrEqual(variants!.y+variants!.height);
  expect(cta!.height).toBeLessThan(primaryBox!.height);
  expect(cta!.width).toBeLessThanOrEqual(primaryBox!.width);
  expect(await button.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(await primary.evaluate(el=>getComputedStyle(el).backgroundColor));
 }
 await expect(stores.nth(0)).toContainText('295,77');
 await expect(stores.nth(1)).toContainText('299,99');
 await expect(stores.nth(1)).toContainText('Nº 39');
 await expect(stores.nth(1)).toContainText('Nº 34, 35');
 // Exact links are verified without navigating to or clicking a merchant.
 await page.evaluate(()=>{window.open=(...args)=>{document.body.dataset.testOpenedUrl=String(args[0]);return null}});
 await stores.nth(0).getByTestId('model-store-link').click();
 await expect(page.locator('body')).toHaveAttribute('data-test-opened-url','https://example.com/net-34');
 await stores.nth(1).getByTestId('model-store-link').click();
 await expect(page.locator('body')).toHaveAttribute('data-test-opened-url','https://example.com/daf-39');
 await expect(stores.nth(0)).not.toContainText('Tamanho não informado');
 await expect(stores.nth(0)).not.toContainText('Cor não informada');
 await expect(stores.nth(1)).not.toContainText('Oferta do botão');
 await expect(page.getByTestId('model-all-prices')).toHaveCount(1);
 await page.getByTestId('model-all-prices').click();
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText('Netshoes');
 await expect(dialog).toContainText('Dafiti BR');
 await expect(dialog).toContainText('295,77');
 await expect(dialog).toContainText('299,99');
 expect(requestedScopes).toContain('all:null');
 await dialog.getByRole('button',{name:/Escolher cor e numeração/}).nth(1).click();
 await expect(dialog.getByTestId('model-store-link')).toHaveCount(1);
 expect(requestedScopes).toContain('Dafiti BR:29999');
 await dialog.getByTestId('model-store-link').click();
 await expect(page.locator('body')).toHaveAttribute('data-test-opened-url','https://example.com/daf-39');
});
