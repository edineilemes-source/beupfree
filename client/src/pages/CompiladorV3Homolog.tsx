import {useState} from "react";
import {Link} from "wouter";
type Group={name:string;count:number};
type Report={mode:string;version:string;projectionComplete:boolean;outsideProjectionProducts:number;outsideProjectionInspected:boolean;rawComplete?:boolean;rawSummary?:{inspected:number;eligible:number;excluded:number;review:number;proposals:number;reviewed:number};outsideSummary?:{inspected:number;eligible:number;excluded:number;review:number;proposals:number;reviewed:number};reviewedModelCount?:number;reviewedModels?:{canonicalName:string;sports:string[];source:string}[];summary:{inspected:number;eligible:number;excluded:number;review:number;v1:number;v2:number;v3:number;reviewed?:number};reasons:Group[];brands:Group[];sports:Group[];merchants:Group[];candidates:{name:string;brand:string;records:number;merchants:string[];sports:string[];approval:string}[];masterWrites:number;offerWrites:number;merged:number;published:number};
export default function CompiladorV3Homolog(){
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[filter,setFilter]=useState("");
 async function audit(){
  setBusy(true);setError("");setReport(null);
  try{const r=await fetch("/api/homolog/compiler-v3",{cache:"no-store"});if(!r.ok)throw Error("Auditoria indisponível: HTTP "+r.status);
   const j:Report=await r.json();if(j.mode!=="READ_ONLY_V3_PROJECTION"||!j.projectionComplete||j.masterWrites!==0||j.offerWrites!==0||j.merged!==0||j.published!==0)throw Error("Contrato de segurança inválido");setReport(j);
  }catch(e){setError(e instanceof Error?e.message:"Falha");}finally{setBusy(false);}
 }
 function download(){if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="uppulse-compilador-v3-homologacao.json";a.click();URL.revokeObjectURL(url);}
 return <main className="min-h-screen bg-slate-50 p-6 text-slate-900"><div className="mx-auto max-w-7xl space-y-5">
 <Link href="/homologacao" className="underline">Voltar à homologação</Link>
 <h1 className="text-3xl font-bold">Compilador V3 — descoberta esportiva</h1>
 <p>37 marcas · 21 esportes · somente calçados esportivos. Auditoria da projeção, do cadastro fora dela e dos feeds AWIN armazenados, sem gravar no banco. Nomes descobertos são hipóteses, não identidades aprovadas.</p>
 <button disabled={busy} onClick={()=>void audit()} className="rounded bg-emerald-800 px-4 py-3 text-white disabled:opacity-50">{busy?"Auditando catálogo…":"Auditar todo o cadastro"}</button>
 <button disabled={!report} onClick={download} className="ml-3 rounded border px-4 py-3 disabled:opacity-50">Baixar relatório</button>
 {error&&<p role="alert" className="text-red-700">{error}</p>}
 {report&&<><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(report.summary).map(([k,v])=><div key={k} className="rounded bg-white p-4"><strong className="text-2xl">{v}</strong><p>{({inspected:"Registros analisados",eligible:"Esportivos elegíveis",excluded:"Excluídos do aprendizado",review:"Revisão",v1:"Rótulos V1",v2:"Propostas V2",v3:"Propostas V3",reviewed:"Com evidência do fabricante"} as Record<string,string>)[k]}</p></div>)}</div>
 <p className="rounded border p-3">Produtos fora da projeção: {report.outsideProjectionProducts}. {report.outsideProjectionInspected?"Auditoria separada pelos campos do cadastro, não pelo feed bruto.":"Ainda não interpretados."} Precisão global não medida.</p>
 {report.rawSummary&&<section className="rounded bg-white p-4"><h2 className="font-bold">Feed AWIN bruto — auditoria separada</h2><p>Analisados: {report.rawSummary.inspected} · Elegíveis para estudo: {report.rawSummary.eligible} · Excluídos: {report.rawSummary.excluded} · Revisão: {report.rawSummary.review} · Com evidência do fabricante: {report.rawSummary.reviewed}</p><p className="text-sm">Registros de origem, não produtos únicos. Não somar aos totais do cadastro. Nenhum feed bruto exportado.</p></section>}
 {report.outsideSummary&&<section className="rounded bg-white p-4"><h2 className="font-bold">Fora da projeção (não comercial)</h2><p>Analisados: {report.outsideSummary.inspected} · Elegíveis para estudo: {report.outsideSummary.eligible} · Revisão: {report.outsideSummary.review} · Excluídos: {report.outsideSummary.excluded} · Propostas: {report.outsideSummary.proposals}</p></section>}
 {report.reviewedModels&&<section className="rounded bg-white p-4"><h2 className="font-bold">Biblioteca versionada — {report.reviewedModelCount} modelos com fonte do fabricante</h2>{report.reviewedModels.map(m=><p key={m.canonicalName}><a href={m.source} target="_blank" rel="noreferrer" className="underline">{m.canonicalName}</a> · {m.sports.join(", ")}</p>)}</section>}
 <div className="grid gap-3 md:grid-cols-2">{([["Motivos",report.reasons],["Marcas elegíveis",report.brands],["Modalidades elegíveis",report.sports],["Lojas analisadas",report.merchants]] as [string,Group[]][]).map(([label,rows])=><section key={label} className="rounded bg-white p-4"><h2 className="font-bold">{label}</h2>{rows.map(r=><p key={r.name} className="flex justify-between text-sm"><span>{r.name}</span><span>{r.count}</span></p>)}</section>)}</div>
 <h2 className="text-xl font-bold">Biblioteca candidata — {report.candidates.length} expressões</h2>
 <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filtrar modelo ou marca" className="rounded border p-2"/>
 <div className="max-h-[600px] overflow-auto"><table className="w-full bg-white text-left text-sm"><thead className="sticky top-0 bg-slate-200"><tr><th>Hipótese</th><th>Registros</th><th>Lojas</th><th>Esportes</th><th>Evidência</th></tr></thead><tbody>{report.candidates.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase())).slice(0,300).map(c=><tr className="border-t" key={c.name}><td className="p-2">{c.name}</td><td>{c.records}</td><td>{c.merchants.join(", ")}</td><td>{c.sports.join(", ")}</td><td>{c.approval}</td></tr>)}</tbody></table></div><p className="text-xs">Tela limitada a 300 hipóteses filtradas; relatório contém todas. Nenhuma fusão, publicação ou gravação comercial.</p>
 </>}
 </div></main>;
}
