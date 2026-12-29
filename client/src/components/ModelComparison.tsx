import React,{useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {commercialOfferLink} from "@/lib/commercialOfferLink";
import type {CatalogModelComparison,CatalogModelOption,CatalogModelPriceGroup,CatalogPriceVariantSummary} from "@/lib/catalogFilters";
const money=(v:string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const sizeLabel=(size:number)=>"Nº "+Number(size).toLocaleString("pt-BR");
const knownColor=(color:string|null)=>color?.trim()&&!/^(?:cor\s+)?n[aã]o informad[oa]$/i.test(color.trim())?color.trim():"";
function variantLabel(color:string|null,size:number|null){
 return [size!==null?sizeLabel(size):"",knownColor(color)].filter(Boolean).join(" · ");
}
function VariantSummary({variants,compact=false}:{variants:CatalogPriceVariantSummary[];compact?:boolean}){
 // Unknown fields are still retained in the index and the individual offer list.
 // Do not mix them with confirmed sizes or give the impression that a known
 // number is also unknown. Color and size remain associated by price group.
 const known=variants.filter(v=>knownColor(v.color)||v.sizes.length>0);
 const visible=compact?known.slice(0,3):known;
 if(!visible.length)return null;
 return <div className="space-y-0.5 break-words text-xs leading-relaxed text-muted-foreground">{visible.map(v=><p key={v.color??"unknown"}>{knownColor(v.color)&&<span className="font-medium">{knownColor(v.color)}</span>}{v.sizes.length>0&&<>{knownColor(v.color)?" · ":""}Nº {v.sizes.map(s=>Number(s).toLocaleString("pt-BR")).join(", ")}</>}</p>)}{known.length>visible.length&&<p>Mais opções na comparação de preços</p>}</div>
}
function StoreOfferButton({option,showVariant=false}:{option:CatalogModelOption;showVariant?:boolean}){
 const affiliateLink=commercialOfferLink(option.offer.affiliateUrl);
 const link=affiliateLink||commercialOfferLink(option.offer.previewTestUrl);
 const variant=showVariant?variantLabel(option.color,option.size):"";
 const label=!link?"Link indisponível":affiliateLink?"Ir para "+option.merchant:"Testar na loja (sem comissão)";
 return <Button type="button" variant="outline" size="sm" disabled={!link}
  onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}}
  className="h-auto min-h-8 max-w-full whitespace-normal border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
  aria-label={label+" · "+money(option.offer.currentPrice)+(variant?" · "+variant:"")}
  data-testid="model-store-link">{label}{link&&variant?" · "+variant:""}</Button>
}
export function StorePrice({option}:{option:CatalogModelOption}){
 const variant=variantLabel(option.color,option.size);
 const groups=option.priceGroupVariants??[];
 const hasKnownGroup=groups.some(v=>knownColor(v.color)||v.sizes.length>0);
 return <section className="min-w-0 space-y-2 py-3" data-testid="model-store-offer">
  <p className="break-words text-sm font-semibold" data-testid="model-store-name">{option.merchant}</p>
  <div data-testid="model-store-price">
   <p className="text-xl font-bold tabular-nums text-primary">{money(option.offer.currentPrice)}</p>
   {Number(option.offer.discountPercent)>0&&option.offer.originalPrice&&<p className="text-xs text-muted-foreground"><s>{money(option.offer.originalPrice)}</s> <span className="font-semibold text-red-600">-{Number(option.offer.discountPercent).toLocaleString("pt-BR",{maximumFractionDigits:2})}%</span></p>}
   {option.history&&<p className="text-xs leading-snug text-muted-foreground">Mín. observado em {option.history.windowDays} dias: {money(String(option.history.minimumCents/100))}{option.history.dropPercent!==null&&<span className="block text-emerald-700">Queda de {option.history.dropPercent.toLocaleString("pt-BR")}% desde a observação de {new Date(option.history.previousAt).toLocaleDateString("pt-BR")}</span>}</p>}
  </div>
  {(hasKnownGroup||variant)&&<div className="space-y-1 text-xs leading-relaxed" data-testid="model-store-variants">
   <p className="font-medium">Neste preço:</p>
   {hasKnownGroup?<VariantSummary variants={groups} compact/>:<p className="break-words text-muted-foreground">{variant}</p>}
  </div>}
  <StoreOfferButton option={option} showVariant/>
  {option.colorOrigin==="NETSHOES_VARIANT_URL"&&<p className="text-xs text-muted-foreground">Cor identificada no link da loja.</p>}
  {option.size!==null&&option.sizeOrigin==="NETSHOES_SKU_INFERRED"&&<p className="text-xs text-muted-foreground">Numeração identificada pelo SKU.</p>}
  {hasKnownGroup&&!variant&&<p className="text-xs text-muted-foreground">Confira a variante do link na loja.</p>}
 </section>;
}
type Options={total:number;page:number;pageSize:number;options:CatalogModelOption[]};
type Groups={total:number;page:number;pageSize:number;groups:CatalogModelPriceGroup[]};
function PriceGroup({group,modelId,filterQuery}:{group:CatalogModelPriceGroup;modelId:string;filterQuery:string}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1);
 useEffect(()=>{setPage(1);setOpen(false)},[filterQuery,modelId,group.merchant,group.priceCents]);
 const data=useQuery<Options>({queryKey:["model-price-options",modelId,filterQuery,group.merchant,group.priceCents,page],enabled:open,queryFn:async({signal})=>{
  const p=new URLSearchParams(filterQuery);p.set("view","model-options");p.set("modelId",modelId);p.set("page",String(page));p.set("groupMerchant",group.merchant);p.set("groupPriceCents",String(group.priceCents));
  const r=await fetch("/api/products?"+p,{signal});if(!r.ok)throw Error("Variantes indisponíveis");return r.json()
 }});
 return <div className="rounded-lg border border-border p-3 space-y-2">
  <div className="space-y-1"><p className="font-medium text-sm">{group.merchant}</p><p className="font-bold tabular-nums text-lg text-primary">{money(String(group.priceCents/100))}</p></div>
  <VariantSummary variants={group.variants}/>
  <Button type="button" size="sm" variant="outline" className="w-full" onClick={()=>setOpen(!open)}>{open?"Ocultar opções":"Escolher cor e numeração"} ({group.offerCount})</Button>
  {open&&<div className="space-y-1">{data.isPending&&<p role="status" className="text-xs">Carregando variantes…</p>}{data.isError&&<p role="alert" className="text-xs">Não foi possível carregar. <Button variant="ghost" onClick={()=>data.refetch()}>Tentar novamente</Button></p>}
   {data.data&&<><div className="max-h-56 overflow-y-auto divide-y divide-border">{data.data.options.map(o=>{
    return <div key={o.sourceProductId+":"+o.offer.id} className="space-y-2 py-2"><div className="text-xs"><p>{variantLabel(o.color,o.size)||"Confira a variante na loja"}</p>{o.colorOrigin==="NETSHOES_VARIANT_URL"&&<p className="text-muted-foreground">Cor identificada no link da loja.</p>}{Number(o.offer.discountPercent)>0&&o.offer.originalPrice&&<p className="text-muted-foreground"><s>{money(o.offer.originalPrice)}</s> <span className="text-red-600">-{o.offer.discountPercent}%</span></p>}{o.history&&<p className="text-muted-foreground">Mín. observado em {o.history.windowDays} dias: {money(String(o.history.minimumCents/100))}</p>}</div><StoreOfferButton option={o}/></div>
   })}</div>{data.data.total>data.data.pageSize&&<div className="flex items-center justify-between gap-2"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page}</span><Button variant="outline" size="sm" disabled={page*data.data.pageSize>=data.data.total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>}</>}
  </div>}
 </div>
}
export default function ModelComparison({comparison,name,filterQuery}:{comparison:CatalogModelComparison;name:string;filterQuery:string}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1);
 useEffect(()=>{setPage(1)},[filterQuery,comparison.id]);
 const result=useQuery<Groups>({queryKey:["model-price-groups",comparison.id,filterQuery,page],enabled:open,queryFn:async({signal})=>{
  const params=new URLSearchParams(filterQuery);params.set("view","model-price-groups");params.set("modelId",comparison.id);params.set("page",String(page));
  const r=await fetch("/api/products?"+params,{signal});if(!r.ok)throw Error("Ofertas indisponíveis");return r.json()
 }});
 const promo=comparison.bestPromotion;
 return <div className="mt-3 rounded-lg border border-border bg-muted/20 px-3" data-testid={"model-comparison-"+comparison.id}>
  <p className="pt-2 text-xs font-semibold">{comparison.stores.length} {comparison.stores.length===1?"loja":"lojas"} · {comparison.offerCount} {comparison.offerCount===1?"oferta":"ofertas"}</p>
  <div className="divide-y divide-border">{comparison.stores.map(o=><StorePrice key={o.merchant} option={o}/>)}</div>
  {promo&&promo.offer.id!==comparison.stores[0]?.offer.id&&<p className="py-2 text-xs text-muted-foreground">Maior desconto anunciado: <strong className="text-red-600">-{promo.offer.discountPercent}%</strong> · {promo.merchant} · {money(promo.offer.currentPrice)}</p>}
  {comparison.offerCount>1&&<Button className="my-2 min-h-9 w-full whitespace-normal" type="button" variant="outline" size="sm" data-testid="model-all-prices" onClick={()=>{setPage(1);setOpen(true)}}>Ver todos os preços, cores e tamanhos</Button>}
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
   <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>Todos os preços das lojas nesta seleção, agrupados por loja e valor. Escolha a cor e a numeração da oferta antes de comprar.</DialogDescription></DialogHeader>
   {result.isPending&&<p role="status">Carregando preços…</p>}
   {result.isError&&<p role="alert">Não foi possível carregar. <Button variant="ghost" onClick={()=>result.refetch()}>Tentar novamente</Button></p>}
   {result.data&&<><p className="text-xs text-muted-foreground">{result.data.total} combinações de loja e preço</p>{result.data.groups.map(g=><PriceGroup key={g.merchant+":"+g.priceCents} group={g} modelId={comparison.id} filterQuery={filterQuery}/>)}
    {result.data.total>result.data.pageSize&&<div className="flex items-center justify-between gap-2"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page}</span><Button variant="outline" size="sm" disabled={page*result.data.pageSize>=result.data.total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>}
   </>}
  </DialogContent></Dialog>
 </div>
}
