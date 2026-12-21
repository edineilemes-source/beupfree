import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {commercialOfferLink} from "@/lib/commercialOfferLink";
import type {CatalogModelComparison,CatalogModelOption,CatalogModelPriceGroup,CatalogPriceVariantSummary} from "@/lib/catalogFilters";
const money=(v:string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function VariantSummary({variants,compact=false}:{variants:CatalogPriceVariantSummary[];compact?:boolean}){
 const visible=compact?variants.slice(0,3):variants;
 return <div className="space-y-0.5 text-[11px] text-muted-foreground">{visible.map(v=><p key={v.color??"unknown"}><span className="font-medium">{v.color||"Cor não informada"}</span>{v.sizes.length>0&&<> · Nº {v.sizes.map(s=>Number(s).toLocaleString("pt-BR")).join(", ")}</>}{v.unknownSize&&<> · Tamanho não informado</>}</p>)}{variants.length>visible.length&&<p>+ {variants.length-visible.length} cores</p>}</div>
}
function StorePrice({option,showVariant=true}:{option:CatalogModelOption;showVariant?:boolean}){
 const link=commercialOfferLink(option.offer.affiliateUrl)||commercialOfferLink(option.offer.previewTestUrl);
 return <div className="flex items-center gap-2 border-b border-border py-2 last:border-b-0">
  <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{option.merchant}</p>
   {showVariant&&<p className="text-[10px] text-muted-foreground">{[option.size!==null?"Nº "+option.size+(option.sizeOrigin?" BR · SKU":""):null,option.color].filter(Boolean).join(" · ")||"Variante não informada"}</p>}
   {option.priceGroupVariants?.length? <VariantSummary variants={option.priceGroupVariants} compact/>:null}
   {Number(option.priceGroupCount)>1&&<p className="text-[10px] font-medium text-muted-foreground">+ {Number(option.priceGroupCount)-1} outros preços nesta loja</p>}
  </div>
  <div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{money(option.offer.currentPrice)}</p>
   {Number(option.offer.discountPercent)>0&&option.offer.originalPrice&&<p className="text-[10px] text-muted-foreground"><s>{money(option.offer.originalPrice)}</s> <span className="font-semibold text-red-600">-{option.offer.discountPercent}%</span></p>}
   {option.history&&<p className="text-[10px] text-muted-foreground">Mín. observado em {option.history.windowDays} dias: {money(String(option.history.minimumCents/100))}{option.history.dropPercent!==null&&<span className="block text-emerald-700">Queda de {option.history.dropPercent.toLocaleString("pt-BR")}% desde a observação de {new Date(option.history.previousAt).toLocaleDateString("pt-BR")}</span>}</p>}
  </div>
  <Button type="button" size="sm" variant="outline" disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}} className="shrink-0 px-2 text-[11px]" aria-label={"Abrir oferta de "+option.merchant}>{option.offer.previewTestUrl?"Testar":"Ir"}</Button>
 </div>;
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
  <div className="flex justify-between gap-2"><p className="font-medium text-sm">{group.merchant}</p><p className="font-semibold tabular-nums text-sm">{money(String(group.priceCents/100))}</p></div>
  <VariantSummary variants={group.variants}/>
  <Button type="button" size="sm" variant="outline" className="w-full" onClick={()=>setOpen(!open)}>{open?"Ocultar opções":"Escolher cor e numeração"} ({group.offerCount})</Button>
  {open&&<div className="space-y-1">{data.isPending&&<p role="status" className="text-xs">Carregando variantes…</p>}{data.isError&&<p role="alert" className="text-xs">Não foi possível carregar. <Button variant="ghost" onClick={()=>data.refetch()}>Tentar novamente</Button></p>}
   {data.data&&<><div className="max-h-56 overflow-y-auto divide-y divide-border">{data.data.options.map(o=>{
    const link=commercialOfferLink(o.offer.affiliateUrl)||commercialOfferLink(o.offer.previewTestUrl);
    return <div key={o.sourceProductId+":"+o.offer.id} className="flex items-center justify-between gap-2 py-2"><div className="text-xs"><p>{o.color??"Cor não informada"} · {o.size===null?"Tamanho não informado":"Nº "+o.size}</p>{Number(o.offer.discountPercent)>0&&o.offer.originalPrice&&<p className="text-muted-foreground"><s>{money(o.offer.originalPrice)}</s> <span className="text-red-600">-{o.offer.discountPercent}%</span></p>}{o.history&&<p className="text-muted-foreground">Mín. observado em {o.history.windowDays} dias: {money(String(o.history.minimumCents/100))}</p>}</div><Button type="button" size="sm" variant="outline" disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}}>{o.offer.previewTestUrl?"Testar":"Ir"}</Button></div>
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
 return <div className="mt-3 rounded-lg border border-border bg-muted/20 px-2" data-testid={"model-comparison-"+comparison.id}>
  <p className="pt-2 text-xs font-semibold">{comparison.stores.length} {comparison.stores.length===1?"loja":"lojas"} · {comparison.offerCount} {comparison.offerCount===1?"oferta":"ofertas"}</p>
  <div className="divide-y divide-border">{comparison.stores.map(o=><StorePrice key={o.merchant} option={o}/>)}</div>
  {promo&&promo.offer.id!==comparison.stores[0]?.offer.id&&<p className="py-2 text-xs text-muted-foreground">Maior desconto anunciado: <strong className="text-red-600">-{promo.offer.discountPercent}%</strong> · {promo.merchant} · {money(promo.offer.currentPrice)}</p>}
  {comparison.offerCount>1&&<Button className="my-2 w-full" type="button" variant="outline" size="sm" onClick={()=>setOpen(true)}>Todas as cores, tamanhos e preços</Button>}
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
