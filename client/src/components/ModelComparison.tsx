import React,{useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {commercialOfferLink} from "@/lib/commercialOfferLink";
import type {CatalogModelComparison,CatalogModelOption,CatalogModelPriceGroup,CatalogPriceVariantSummary} from "@/lib/catalogFilters";
const money=(v:string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function VariantSummary({variants,compact=false}:{variants:CatalogPriceVariantSummary[];compact?:boolean}){
 const visible=compact?variants.slice(0,3):variants;
 return <div className="space-y-0.5 break-words text-xs leading-relaxed text-muted-foreground">{visible.map(v=><p key={v.color??"unknown"}><span className="font-medium">{v.color||"Cor não informada"}</span>{v.sizes.length>0&&<> · Nº {v.sizes.map(s=>Number(s).toLocaleString("pt-BR")).join(", ")}</>}{v.unknownSize&&<> · Tamanho não informado</>}</p>)}{variants.length>visible.length&&<p>+ {variants.length-visible.length} cores</p>}</div>
}
export function StorePrice({option,onOpenDetails}:{option:CatalogModelOption;onOpenDetails:()=>void}){
 const affiliateLink=commercialOfferLink(option.offer.affiliateUrl);
 const link=affiliateLink||commercialOfferLink(option.offer.previewTestUrl);
 const variant=[option.size!==null?"Nº "+option.size+(option.sizeOrigin?" BR · SKU":""):"Tamanho não informado",option.color||"Cor não informada"].join(" · ");
 const grouped=!!option.priceGroupVariants?.length;
 const otherPrices=Math.max(0,Number(option.priceGroupCount??1)-1);
 return <section className="min-w-0 space-y-2 py-3" data-testid="model-store-offer">
  <p className="break-words text-sm font-semibold" data-testid="model-store-name">{option.merchant}</p>
  <div data-testid="model-store-price">
   <p className="text-xl font-bold tabular-nums text-primary">{money(option.offer.currentPrice)}</p>
   {Number(option.offer.discountPercent)>0&&option.offer.originalPrice&&<p className="text-xs text-muted-foreground"><s>{money(option.offer.originalPrice)}</s> <span className="font-semibold text-red-600">-{Number(option.offer.discountPercent).toLocaleString("pt-BR",{maximumFractionDigits:2})}%</span></p>}
   {option.history&&<p className="text-xs leading-snug text-muted-foreground">Mín. observado em {option.history.windowDays} dias: {money(String(option.history.minimumCents/100))}{option.history.dropPercent!==null&&<span className="block text-emerald-700">Queda de {option.history.dropPercent.toLocaleString("pt-BR")}% desde a observação de {new Date(option.history.previousAt).toLocaleDateString("pt-BR")}</span>}</p>}
  </div>
  <div className="space-y-1 text-xs leading-relaxed" data-testid="model-store-variants">
   <p className="font-medium">Disponível neste preço:</p>
   {grouped?<VariantSummary variants={option.priceGroupVariants!} compact/>:<p className="break-words text-muted-foreground">{variant}</p>}
   {grouped&&<p className="break-words text-muted-foreground">Oferta do botão: {variant}</p>}
   {otherPrices>0&&<button type="button" className="text-left text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onOpenDetails}>+ {otherPrices} {otherPrices===1?"outro preço":"outros preços"} nesta loja</button>}
  </div>
  <Button type="button" disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}} className="min-h-11 w-full whitespace-normal text-sm" aria-label={"Abrir oferta de "+option.merchant}>{!link?"Link indisponível":affiliateLink?"Ir para "+option.merchant:"Testar na loja (sem comissão)"}</Button>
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
    const link=commercialOfferLink(o.offer.affiliateUrl)||commercialOfferLink(o.offer.previewTestUrl);
    return <div key={o.sourceProductId+":"+o.offer.id} className="space-y-2 py-2"><div className="text-xs"><p>{o.color??"Cor não informada"} · {o.size===null?"Tamanho não informado":"Nº "+o.size}</p>{Number(o.offer.discountPercent)>0&&o.offer.originalPrice&&<p className="text-muted-foreground"><s>{money(o.offer.originalPrice)}</s> <span className="text-red-600">-{o.offer.discountPercent}%</span></p>}{o.history&&<p className="text-muted-foreground">Mín. observado em {o.history.windowDays} dias: {money(String(o.history.minimumCents/100))}</p>}</div><Button type="button" className="min-h-11 w-full whitespace-normal" disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}}>{!link?"Link indisponível":commercialOfferLink(o.offer.affiliateUrl)?"Ir para "+o.merchant:"Testar na loja (sem comissão)"}</Button></div>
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
  <div className="divide-y divide-border">{comparison.stores.map(o=><StorePrice key={o.merchant} option={o} onOpenDetails={()=>{setPage(1);setOpen(true)}}/>)}</div>
  {promo&&promo.offer.id!==comparison.stores[0]?.offer.id&&<p className="py-2 text-xs text-muted-foreground">Maior desconto anunciado: <strong className="text-red-600">-{promo.offer.discountPercent}%</strong> · {promo.merchant} · {money(promo.offer.currentPrice)}</p>}
  {comparison.offerCount>1&&<Button className="my-2 min-h-9 w-full whitespace-normal" type="button" variant="outline" size="sm" onClick={()=>setOpen(true)}>Todas as cores, tamanhos e preços</Button>}
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
   <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>Um preço por loja para as cores e numerações disponíveis. Escolha a variante exata antes de comprar.</DialogDescription></DialogHeader>
   {result.isPending&&<p role="status">Carregando preços…</p>}
   {result.isError&&<p role="alert">Não foi possível carregar. <Button variant="ghost" onClick={()=>result.refetch()}>Tentar novamente</Button></p>}
   {result.data&&<><p className="text-xs text-muted-foreground">{result.data.total} preços por loja</p>{result.data.groups.map(g=><PriceGroup key={g.merchant+":"+g.priceCents} group={g} modelId={comparison.id} filterQuery={filterQuery}/>)}
    {result.data.total>result.data.pageSize&&<div className="flex items-center justify-between gap-2"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page}</span><Button variant="outline" size="sm" disabled={page*result.data.pageSize>=result.data.total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>}
   </>}
  </DialogContent></Dialog>
 </div>
}
