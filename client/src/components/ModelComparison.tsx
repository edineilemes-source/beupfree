import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {commercialOfferLink} from "@/lib/commercialOfferLink";
import type {CatalogModelComparison,CatalogModelOption} from "@/lib/catalogFilters";
const money=(v:string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function StorePrice({option,showVariant=true}:{option:CatalogModelOption;showVariant?:boolean}){
 const link=commercialOfferLink(option.offer.affiliateUrl)||commercialOfferLink(option.offer.previewTestUrl);
 return <div className="flex items-center gap-2 border-b border-border py-2 last:border-b-0">
  <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{option.merchant}</p>
   {showVariant&&<p className="text-[10px] text-muted-foreground">{[option.size!==null?"Nº "+option.size+(option.sizeOrigin?" BR · SKU":""):null,option.color].filter(Boolean).join(" · ")||"Variante não informada"}</p>}
  </div>
  <div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{money(option.offer.currentPrice)}</p>
   {Number(option.offer.discountPercent)>0&&option.offer.originalPrice&&<p className="text-[10px] text-muted-foreground"><s>{money(option.offer.originalPrice)}</s> <span className="font-semibold text-red-600">-{option.offer.discountPercent}%</span></p>}
   {option.history&&<p className="text-[10px] text-muted-foreground">Mín. observado em {option.history.windowDays} dias: {money(String(option.history.minimumCents/100))}{option.history.dropPercent!==null&&<span className="block text-emerald-700">Queda de {option.history.dropPercent.toLocaleString("pt-BR")}% desde a observação de {new Date(option.history.previousAt).toLocaleDateString("pt-BR")}</span>}</p>}
  </div>
  <Button type="button" size="sm" variant="outline" disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}} className="shrink-0 px-2 text-[11px]" aria-label={"Abrir oferta de "+option.merchant}>{option.offer.previewTestUrl?"Testar":"Ir"}</Button>
 </div>;
}
type Options={total:number;page:number;pageSize:number;options:CatalogModelOption[]};
export default function ModelComparison({comparison,name,filterQuery}:{comparison:CatalogModelComparison;name:string;filterQuery:string}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1);
 useEffect(()=>{setPage(1)},[filterQuery,comparison.id]);
 const result=useQuery<Options>({queryKey:["model-options",comparison.id,filterQuery,page],enabled:open,queryFn:async({signal})=>{
  const params=new URLSearchParams(filterQuery);params.set("view","model-options");params.set("modelId",comparison.id);params.set("page",String(page));
  const r=await fetch("/api/products?"+params,{signal});if(!r.ok)throw Error("Ofertas indisponíveis");return r.json()
 }});
 const promo=comparison.bestPromotion;
 return <div className="mt-3 rounded-lg border border-border bg-muted/20 px-2" data-testid={"model-comparison-"+comparison.id}>
  <p className="pt-2 text-xs font-semibold">{comparison.stores.length} {comparison.stores.length===1?"loja":"lojas"} · {comparison.offerCount} {comparison.offerCount===1?"oferta":"ofertas"}</p>
  <div className="divide-y divide-border">{comparison.stores.map(o=><StorePrice key={o.merchant} option={o}/>)}</div>
  {promo&&promo.offer.id!==comparison.stores[0]?.offer.id&&<p className="py-2 text-xs text-muted-foreground">Maior desconto anunciado: <strong className="text-red-600">-{promo.offer.discountPercent}%</strong> · {promo.merchant} · {money(promo.offer.currentPrice)}</p>}
  {comparison.offerCount>1&&<Button className="my-2 w-full" type="button" variant="outline" size="sm" onClick={()=>setOpen(true)}>Todas as ofertas e variantes</Button>}
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
   <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>Preços das ofertas que correspondem aos filtros selecionados. Confira cor e numeração antes de comprar.</DialogDescription></DialogHeader>
   {result.isPending&&<p role="status">Carregando ofertas…</p>}
   {result.isError&&<p role="alert">Não foi possível carregar. <Button variant="ghost" onClick={()=>result.refetch()}>Tentar novamente</Button></p>}
   {result.data&&<><p className="text-xs text-muted-foreground">{result.data.total} opções</p>{result.data.options.map(o=><StorePrice key={o.merchant+":"+o.offer.id+":"+o.sourceProductId} option={o}/>)}
    <div className="flex items-center justify-between gap-2"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page}</span><Button variant="outline" size="sm" disabled={page*result.data.pageSize>=result.data.total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>
   </>}
  </DialogContent></Dialog>
 </div>
}
