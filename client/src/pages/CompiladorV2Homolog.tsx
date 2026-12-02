import {useEffect,useMemo,useState} from "react";
import {Link} from "wouter";
import {compileProductNameV2,V2_FAMILY_VOCABULARY,COMPILER_V2_VERSION} from "@shared/product-knowledge/compilerV2";
import {compileProductName} from "@shared/product-knowledge/compiler";
import {ArrowLeft,Download,RefreshCw,ShieldCheck} from "lucide-react";

type Case={
 original:string;brand:string|null;merchant:string;
 v1Label:string|null;v2Label:string|null;suggestedDisplay:string;
 v1Status:string;v2Status:string;decision:string;reason:string;
 family:string|null;generation:string|null;differs:boolean;
};
type Audit={
 mode:string;sampleOnly:boolean;truncated:boolean;compilerVersion:string;
 summary:{inspected:number;merchants:string[];proposed:number;changed:number;toReview:number;keptOriginal:number};
 cases:Case[];
 masterWrites:number;offerWrites:number;merged:number;published:number;notice:string;
};
const examples=[
 ["Olympikus","Tênis Olympikus Corre 3 número 40"],
 ["Olympikus","Tênis Olympikus Corre Vento 3 tamanho 40"],
 ["Olympikus","Tênis Olympikus Corre Grafeno 3"],
 ["Mizuno","Tênis Mizuno Wave Titan 3 tamanho 40"],
 ["Asics","Tênis Asics Gel Nimbus 26 preto"],
 ["Adidas","Tênis Adidas Modelo Desconhecido 7"]
];
const statusLabel=(s:string)=>s==="PROPOSE_LABEL_ONLY"?"PROPOSTA DE NOME":s==="REVIEW_REQUIRED"?"REVISÃO NECESSÁRIA":"MANTER ORIGINAL";
export default function CompiladorV2Homolog(){
 const [name,setName]=useState(examples[1][1]);
 const [brand,setBrand]=useState(examples[1][0]);
 const [audit,setAudit]=useState<Audit|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [onlyDifferences,setOnlyDifferences]=useState(false);
 const v1=useMemo(()=>compileProductName(name,brand||null),[name,brand]);
 const v2=useMemo(()=>compileProductNameV2(name,brand||null),[name,brand]);
 const rows=useMemo(()=>audit?.cases.filter(x=>!onlyDifferences||x.differs||x.decision==="REVIEW_REQUIRED")??[],[audit,onlyDifferences]);
 async function readSample(signal?:AbortSignal){
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/homolog/compiler-v2?limit=80",{
    method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"application/json"},signal});
   if(!response.ok)throw Error("A amostra real não está disponível (HTTP "+response.status+").");
   const json:Audit=await response.json();
   if(json.mode!=="READ_ONLY_ELIGIBLE_CATALOG_V2"||json.sampleOnly!==true||
      json.masterWrites!==0||json.merged!==0||json.published!==0)
     throw Error("A resposta não atende ao contrato de auditoria somente leitura.");
   setAudit(json);
  }catch(e){
   if(signal?.aborted)return;
   setAudit(null);
   setError(e instanceof Error?e.message:"Falha ao consultar a amostra");
  }finally{if(!signal?.aborted)setLoading(false)}
 }
 useEffect(()=>{
  const controller=new AbortController();
  void readSample(controller.signal);
  return()=>controller.abort();
 },[]);
 function exportAudit(){
  if(!audit)return;
  const data=JSON.stringify({kind:"UPPULSE_COMPILER_V2_HOMOLOG",generatedAt:new Date().toISOString(),...audit},null,2);
  const url=URL.createObjectURL(new Blob([data],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="uppulse-compilador-v2-homologacao.json";a.click();
  URL.revokeObjectURL(url);
 }
 const stat=(title:string,n:number)=><div className="rounded-xl bg-slate-100 p-3">
  <div className="text-2xl font-black">{n}</div><div className="text-xs text-slate-600">{title}</div>
 </div>;
 return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-900" data-testid="compiler-v2-homolog">
  <div className="mx-auto max-w-6xl space-y-6">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <Link href="/homologacao" className="flex items-center gap-2 font-semibold underline"><ArrowLeft className="h-4 w-4"/> Voltar à homologação</Link>
    <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold">5015 · APENAS HOMOLOGAÇÃO · SEM GRAVAÇÕES</span>
   </div>
   <section className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
    <h1 className="text-3xl font-black">Compilador V2 — teste de nomes e modelos</h1>
    <p className="text-sm text-slate-700">Compare o nome original, o compilador existente (V1) e a proposta V2. A amostra real contém somente tênis classificados como elegíveis no catálogo. Não altera Produto Mestre, preços, ofertas ou publicações.</p>
    <div className="flex gap-2 items-center text-xs font-semibold text-emerald-800"><ShieldCheck className="h-4 w-4"/> A igualdade dos nomes não autoriza unir produtos de lojas diferentes.</div>
    <p className="text-xs text-slate-500">Versão {COMPILER_V2_VERSION} · {V2_FAMILY_VOCABULARY.length} famílias de referência para propostas, sem equivalência automática.</p>
   </section>
   <section className="rounded-2xl bg-white p-6 shadow-sm space-y-4">
    <h2 className="font-bold text-xl">1. Experimente um nome</h2>
    <div className="flex flex-wrap gap-2">{examples.map(([b,n])=>
     <button key={n} type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-xs hover:bg-slate-100" onClick={()=>{setName(n);setBrand(b)}}>{n}</button>
    )}</div>
    <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
     <label className="space-y-1 text-xs font-semibold">Marca informada pela loja
      <input className="w-full rounded-lg border p-3 text-sm" value={brand} onChange={e=>setBrand(e.target.value)}/>
     </label>
     <label className="space-y-1 text-xs font-semibold">Nome original
      <input className="w-full rounded-lg border p-3 text-sm" value={name} onChange={e=>setName(e.target.value)}/>
     </label>
    </div>
    <div className="grid gap-3 md:grid-cols-3">
     <div className="rounded-lg bg-slate-100 p-4"><p className="text-xs font-semibold text-slate-600">Nome original</p><p className="mt-2 font-semibold">{name||"—"}</p></div>
     <div className="rounded-lg bg-slate-100 p-4"><p className="text-xs font-semibold text-slate-600">V1 · identificação atual</p><p className="mt-2 font-semibold">{v1.canonicalName??"Sem identificação completa"}</p></div>
     <div className="rounded-lg border-2 border-emerald-500 p-4"><p className="text-xs font-semibold text-slate-600">V2 · proposta</p><p className="mt-2 font-semibold">{v2.safeLabel||"—"}</p><p className="mt-2 text-xs">{statusLabel(v2.decision)} · {v2.reason}</p></div>
    </div>
   </section>
   <section className="rounded-2xl bg-white p-6 shadow-sm space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
     <div><h2 className="text-xl font-bold">2. Teste sobre o catálogo real</h2><p className="text-xs text-slate-600">Amostra limitada por parceiro, somente leitura e sem alteração de registros.</p></div>
     <div className="flex flex-wrap gap-2">
      <button type="button" className="flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-white font-semibold disabled:opacity-50" disabled={loading} onClick={()=>void readSample()}><RefreshCw className="h-4 w-4"/>{loading?"Consultando...":"Testar novamente"}</button>
      <button type="button" className="flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold disabled:opacity-50" disabled={!audit} onClick={exportAudit}><Download className="h-4 w-4"/> Baixar auditoria</button>
     </div>
    </div>
    {error&&<p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {loading&&<p role="status" className="text-sm">Consultando amostra elegível…</p>}
    {audit&&<>
     <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
      {stat("Registros examinados",audit.summary.inspected)}
      {stat("Nomes propostos",audit.summary.proposed)}
      {stat("Melhorias sobre V1",audit.summary.changed)}
      {stat("Para revisão",audit.summary.toReview)}
      {stat("Originais mantidos",audit.summary.keptOriginal)}
     </div>
     <p className="text-xs text-slate-600">Parceiros na amostra: {audit.summary.merchants.join(", ")||"nenhum"}. {audit.truncated?"Amostra truncada.":""} Esta amostra não comprova a precisão no catálogo inteiro.</p>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyDifferences} onChange={e=>setOnlyDifferences(e.target.checked)}/> Exibir somente diferenças e revisões</label>
     <div className="max-h-[640px] overflow-auto rounded-lg border">
      <table className="w-full min-w-[850px] text-left text-xs">
       <thead className="sticky top-0 bg-slate-100 text-slate-700"><tr>
        <th className="p-3">Loja</th><th className="p-3">Nome original</th><th className="p-3">Identificação V1</th><th className="p-3">Proposta V2</th><th className="p-3">Situação</th>
       </tr></thead>
       <tbody>{rows.map((r,i)=><tr key={i} className="border-t align-top">
        <td className="p-3">{r.merchant}</td><td className="p-3">{r.original}</td>
        <td className="p-3">{r.v1Label??"Não identificado"}</td>
        <td className="p-3 font-semibold">{r.v2Label??r.original}</td>
        <td className="p-3">{statusLabel(r.decision)}</td>
       </tr>)}</tbody>
      </table>
     </div>
     <p className="text-xs text-slate-500">{audit.notice} Nenhum Master fundido, nenhuma oferta publicada.</p>
    </>}
   </section>
  </div>
 </main>;
}
