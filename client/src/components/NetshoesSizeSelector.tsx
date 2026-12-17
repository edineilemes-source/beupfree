import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {commercialOfferLink} from "@/lib/commercialOfferLink";

type Variant={productId:string;size:number;sizeOrigin:string;offer:{currentPrice:string;affiliateUrl:string|null;previewTestUrl:string|null;affiliateTrackingPending?:boolean}};
export default function NetshoesSizeSelector({id,name}:{id:string;name:string}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState<string|null>(null);
 const q=useQuery<{variants:Variant[]}>({queryKey:["netshoes-size-options",id],enabled:open,staleTime:30000,queryFn:async({signal})=>{
  const res=await fetch("/api/products/"+encodeURIComponent(id)+"?variants=1",{signal});
  if(!res.ok)throw Error("Tamanhos indisponíveis");
  return res.json();
 }});
 const options=q.data?.variants??[];
 const choice=options.find(v=>v.productId===(selected??id));
 const link=choice&&(commercialOfferLink(choice.offer.affiliateUrl)||commercialOfferLink(choice.offer.previewTestUrl));
 return <Dialog open={open} onOpenChange={next=>{setOpen(next);setSelected(null)}}>
  <DialogTrigger asChild><Button variant="outline" className="mt-2 w-full" data-testid={"button-sizes-"+id}>Ver outras numerações</Button></DialogTrigger>
  <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
   <DialogHeader><DialogTitle>Escolha a numeração</DialogTitle><DialogDescription>{name}. Preço e oferta individuais por tamanho identificado pelo SKU da loja. Confirme a numeração na Netshoes.</DialogDescription></DialogHeader>
   {q.isPending?<p>Consultando numerações...</p>:q.isError?<Button onClick={()=>q.refetch()}>Tentar novamente</Button>:options.length<2?<p>Nenhuma outra numeração compatível identificada.</p>:<>
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Numerações">
     {options.map(v=><Button key={v.productId} variant={choice?.productId===v.productId?"default":"outline"} aria-pressed={choice?.productId===v.productId} className="h-auto flex-col py-2" onClick={()=>setSelected(v.productId)}><span>{v.size} BR</span><span className="text-xs">{Number(v.offer.currentPrice).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span></Button>)}
    </div>
    {choice&&<p className="font-semibold">Tamanho {choice.size}: {Number(choice.offer.currentPrice).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>}
    <Button disabled={!link} onClick={()=>{if(link)window.open(link,"_blank","noopener,noreferrer")}}>{choice?.offer.affiliateTrackingPending?"Testar na loja (sem comissão)":"Ver oferta deste tamanho"}</Button>
   </>}
  </DialogContent>
 </Dialog>;
}
