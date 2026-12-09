import {useEffect,useRef,useState} from "react";
import {evaluateV3IndependentLabels,type V3Prediction} from "@shared/product-knowledge/compilerV3Validation";
import {Link} from "wouter";
type AuditJob={id:string;status:"running"|"completed"|"failed";progress:{phase:string;processed:number;total:number|null};error:string|null};
const auditEndpoint="/api/homolog/compiler-v3";
const phases:Record<string,string>={starting:"Preparando auditoria",projection:"Projeção comercial",outside:"Cadastro fora da projeção",raw:"Feeds AWIN e simulação comercial",finalizing:"Consolidando relatório"};
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
type Group={name:string;count:number};
type CommercialAudit={version:string;summary:{inspected:number;invalid:number;normalized:number;eligible:number;excluded:number;review:number;regularEligible:number;documentedEligible:number};byMerchant:{merchant:string;inspected:number;invalid:number;eligible:number;excluded:number;review:number}[];validation:{method:string;sampleSize:number;blindReview:unknown[];predictions:V3Prediction[];precisionMeasured:boolean};writes:number};
type Report={commercialAudit?:CommercialAudit;mode:string;version:string;projectionComplete:boolean;outsideProjectionProducts:number;outsideProjectionInspected:boolean;rawComplete?:boolean;rawByMerchant?:{merchant:string;inspected:number;eligible:number;excluded:number;review:number;reviewed:number}[];rawModelCandidates?:{name:string;records:number;merchants:string[];reviewedRecords:number}[];rawReviewCandidates?:{name:string;brand:string;records:number;merchants:string[];reasons:string[]}[];reviewedCasualModels?:{brand:string;aliases:readonly string[];source:string}[];rawSummary?:{inspected:number;eligible:number;excluded:number;review:number;proposals:number;reviewed:number};outsideSummary?:{inspected:number;eligible:number;excluded:number;review:number;proposals:number;reviewed:number};reviewedModelCount?:number;reviewedModels?:{canonicalName:string;sports:string[];source:string}[];summary:{inspected:number;eligible:number;excluded:number;review:number;v1:number;v2:number;v3:number;reviewed?:number};reasons:Group[];brands:Group[];sports:Group[];merchants:Group[];candidates:{name:string;brand:string;records:number;merchants:string[];sports:string[];approval:string}[];masterWrites:number;offerWrites:number;merged:number;published:number};
export default function CompiladorV3Homolog(){
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[filter,setFilter]=useState("");
 const [evaluation,setEvaluation]=useState<ReturnType<typeof evaluateV3IndependentLabels>|null>(null),[reviewError,setReviewError]=useState("");
 async function importReview(file:File){if(!report?.commercialAudit)return;setEvaluation(null);setReviewError("");try{if(file.size>2*1024*1024)throw Error("Arquivo de revisão maior que 2 MB.");setEvaluation(evaluateV3IndependentLabels(report.commercialAudit.validation.predictions,JSON.parse(await file.text())));}catch(e){setReviewError(e instanceof Error?e.message:"Falha na revisão");}}
 const pct=(n:number|null)=>n===null?"Não medido":(n*100).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
 const [job,setJob]=useState<AuditJob|null>(null),[connection,setConnection]=useState("");
 const active=useRef<AbortController|null>(null);
 async function audit(start=true){
  if(active.current)return;
  const controller=new AbortController();active.current=controller;
  const {signal}=controller;
  setBusy(true);setError("");setConnection("");
  if(start){setReport(null);setEvaluation(null);setReviewError("");setJob(null);}
  async function request(path:string,method="GET"){
   const r=await fetch(auditEndpoint+path,{method,cache:"no-store",signal});
   if(!r.ok){
    const err=Object.assign(new Error("Auditoria indisponível: HTTP "+r.status),{retryable:[502,503,504].includes(r.status)});
    throw err;
   }
   return r;
  }
  async function status(){
   // Transient forwarding errors do not create another job or discard the result.
   for(let i=0;;i++){
    try{const r=await request("");const j=await r.json() as {job:AuditJob|null};if(!signal.aborted)setConnection("");return j.job;}
    catch(e){if(signal.aborted||i>=9||(e instanceof Error&&"retryable" in e&&!e.retryable))throw e;
     setConnection("Conexão temporariamente indisponível. Reconectando à auditoria…");await delay(2000);}
   }
  }
  try{
   let current:AuditJob|null;
   if(start){
    // An ambiguous POST response may mean the server already started the job.
    // Recover status, rather than automatically issuing another POST.
    try{const r=await request("","POST");current=(await r.json() as {job:AuditJob}).job;}
    catch(e){if(signal.aborted)throw e;current=await status();if(!current)throw e;}
   }else current=await status();
   if(!current)return;
   const id=current.id;
   for(;;){
    if(signal.aborted)return;
    if(current.id!==id)throw Error("A auditoria foi substituída. Atualize a página para recuperar a execução atual.");
    setJob(current);
    if(current.status==="failed")throw Error("Falha da auditoria: "+(current.error??"V3_AUDIT_UNAVAILABLE"));
    if(current.status==="completed"){
     let j:Report|undefined;
     for(let i=0;;i++){
      try{const r=await request("/result/"+encodeURIComponent(id));if(r.status===202)throw Error("Relatório ainda em preparação");j=await r.json() as Report;break;}
      catch(e){if(signal.aborted||i>=9||(e instanceof Error&&"retryable" in e&&!e.retryable))throw e;
       setConnection("Recuperando relatório concluído…");await delay(2000);}
     }
     if(j.mode!=="READ_ONLY_V3_PROJECTION"||!j.projectionComplete||!j.rawComplete||j.masterWrites!==0||j.offerWrites!==0||j.merged!==0||j.published!==0)throw Error("Contrato de segurança inválido");
     if(!signal.aborted){setReport(j);setConnection("");}return;
    }
    await delay(1800);
    const next=await status();if(!next)throw Error("A execução não está mais disponível. O servidor pode ter reiniciado; inicie uma nova auditoria.");
    current=next;
   }
  }catch(e){if(!signal.aborted)setError(e instanceof Error?e.message:"Falha");}
  finally{if(active.current===controller){active.current=null;if(!signal.aborted)setBusy(false);}}
 }
 useEffect(()=>{void audit(false);return()=>{active.current?.abort();active.current=null;};},[]);
 function downloadReview(){if(!report?.commercialAudit)return;const url=URL.createObjectURL(new Blob([JSON.stringify({version:report.commercialAudit.version,method:report.commercialAudit.validation.method,cases:report.commercialAudit.validation.blindReview},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="uppulse-v3-amostra-independente.json";a.click();URL.revokeObjectURL(url);}
 function download(){if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...report,independentEvaluation:evaluation},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="uppulse-compilador-v3-homologacao.json";a.click();URL.revokeObjectURL(url);}
 return <main className="min-h-screen bg-slate-50 p-6 text-slate-900"><div className="mx-auto max-w-7xl space-y-5">
 <Link href="/homologacao" className="underline">Voltar à homologação</Link>
 <h1 className="text-3xl font-bold">Compilador V3 — descoberta esportiva</h1>
 <p>37 marcas · 21 esportes · somente calçados esportivos. Auditoria da projeção, do cadastro fora dela e dos feeds AWIN armazenados, sem gravar no banco. Nomes descobertos são hipóteses, não identidades aprovadas.</p>
 <button disabled={busy} onClick={()=>void audit()} className="rounded bg-emerald-800 px-4 py-3 text-white disabled:opacity-50">{busy?"Auditando catálogo…":"Auditar todo o cadastro"}</button>
 <button disabled={!report} onClick={download} className="ml-3 rounded border px-4 py-3 disabled:opacity-50">Baixar relatório</button>
 {job&&<section className="my-3 rounded border bg-white p-4" role="status" aria-live="polite"><p className="font-semibold">{job.status==="completed"?"Auditoria concluída":job.status==="failed"?"Auditoria interrompida":phases[job.progress.phase]??"Processando"}</p><p>{job.progress.processed.toLocaleString("pt-BR")}{job.progress.total!==null?" / "+job.progress.total.toLocaleString("pt-BR"):""} registros nesta etapa</p>{job.progress.total!==null&&job.progress.total>0&&<progress className="mt-2 h-3 w-full" max={job.progress.total} value={job.progress.processed}/>}<p className="text-sm text-slate-600">O resultado fica disponível por 30 minutos após a conclusão enquanto o servidor permanecer ativo.</p></section>}
 {connection&&<p role="status" className="text-amber-800">{connection}</p>}
 {error&&<p role="alert" className="text-red-700">{error}</p>}
 {report&&<><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(report.summary).map(([k,v])=><div key={k} className="rounded bg-white p-4"><strong className="text-2xl">{v}</strong><p>{({inspected:"Registros analisados",eligible:"Esportivos elegíveis",excluded:"Excluídos do aprendizado",review:"Revisão",v1:"Rótulos V1",v2:"Propostas V2",v3:"Propostas V3",reviewed:"Com evidência do fabricante"} as Record<string,string>)[k]}</p></div>)}</div>
 <p className="rounded border p-3">Produtos fora da projeção: {report.outsideProjectionProducts}. {report.outsideProjectionInspected?"Auditoria separada pelos campos do cadastro, não pelo feed bruto.":"Ainda não interpretados."} Precisão global não medida.</p>
 {report.commercialAudit&&<section className="rounded border border-emerald-200 bg-white p-4"><h2 className="font-bold">V3 comercial — simulação integral da entrada AWIN</h2><p className="text-sm">Mesma admissão da Curadoria, sem importar nem publicar. Estoque e preço são os dados históricos armazenados, não disponibilidade atual.</p><p>Registros: {report.commercialAudit.summary.inspected} · Inválidos: {report.commercialAudit.summary.invalid} · Aptos ao staging: {report.commercialAudit.summary.eligible} · Excluídos: {report.commercialAudit.summary.excluded} · Revisão: {report.commercialAudit.summary.review}</p><p>Preço regular apto: {report.commercialAudit.summary.regularEligible} · Modelos documentados aptos: {report.commercialAudit.summary.documentedEligible}</p><div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Parceiro</th><th>Linhas</th><th>Aptos</th><th>Excluídos</th><th>Revisão</th><th>Inválidos</th></tr></thead><tbody>{report.commercialAudit.byMerchant.map(m=><tr key={m.merchant}><td>{m.merchant}</td><td>{m.inspected}</td><td>{m.eligible}</td><td>{m.excluded}</td><td>{m.review}</td><td>{m.invalid}</td></tr>)}</tbody></table></div><h3 className="mt-4 font-bold">Validação independente — {report.commercialAudit.validation.sampleSize} títulos</h3><p className="text-sm">Amostra estratificada para revisão cega por fonte independente. Não representa uma estimativa populacional e não há precisão medida ainda.</p><button type="button" onClick={downloadReview} className="mt-2 rounded border px-3 py-2">Baixar amostra sem respostas do compilador</button><label className="mt-3 block text-sm font-semibold">Importar amostra revisada com evidências<input className="mt-1 block" type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];if(file)void importReview(file);e.target.value="";}}/></label>{reviewError&&<p role="alert" className="text-red-700">{reviewError}</p>}{evaluation&&<div className="mt-3 rounded border p-3"><p>Classificados com evidência: {evaluation.labeled}/{evaluation.sampleSize} · Incertos: {evaluation.uncertain} · Sem rótulo: {evaluation.unlabeled}</p><p>Precisão de admissão: {pct(evaluation.admissionPrecision)} · Recuperação: {pct(evaluation.admissionRecall)} · Precisão de modelo: {pct(evaluation.modelPrecision)} ({evaluation.modelChecked} avaliados) · Modalidades exatas: {pct(evaluation.sportExactMatch)} ({evaluation.sportChecked} avaliadas)</p><p>Falsos elegíveis: {evaluation.fp} · Esportivos não admitidos: {evaluation.fn}. Evidências declaradas pelo revisor, não verificadas automaticamente; resultados somente da amostra.</p></div>}</section>}
 {report.rawSummary&&<section className="rounded bg-white p-4"><h2 className="font-bold">Feed AWIN bruto — auditoria separada</h2><p>Analisados: {report.rawSummary.inspected} · Elegíveis para estudo: {report.rawSummary.eligible} · Excluídos: {report.rawSummary.excluded} · Revisão: {report.rawSummary.review} · Com evidência do fabricante: {report.rawSummary.reviewed}</p><p className="text-sm">Registros de origem, não produtos únicos. Não somar aos totais do cadastro. Nenhum feed bruto exportado.</p></section>}
 {report.rawByMerchant&&<section className="rounded bg-white p-4 overflow-auto"><h2 className="font-bold">Resultado por parceiro — feed bruto</h2><table className="w-full text-left text-sm"><thead><tr><th>Loja</th><th>Registros</th><th>Elegíveis</th><th>Excluídos</th><th>Revisão</th><th>Com evidência</th></tr></thead><tbody>{report.rawByMerchant.map(m=><tr key={m.merchant}><td>{m.merchant}</td><td>{m.inspected}</td><td>{m.eligible}</td><td>{m.excluded}</td><td>{m.review}</td><td>{m.reviewed}</td></tr>)}</tbody></table></section>}
 {report.rawModelCandidates&&<p className="rounded bg-white p-4">Feed bruto: {report.rawModelCandidates.length} expressões candidatas distintas (não produtos únicos). Relatório inclui todas.</p>}
 {report.rawReviewCandidates&&<section className="rounded bg-white p-4"><h2 className="font-bold">Prioridades de pesquisa — {report.rawReviewCandidates.length} expressões em revisão</h2><p>Ocorrências de títulos normalizados; não são modelos aprovados.</p><div className="max-h-80 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Expressão</th><th>Registros</th><th>Lojas</th><th>Motivos</th></tr></thead><tbody>{report.rawReviewCandidates.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase())).slice(0,100).map(c=><tr key={c.name}><td>{c.name}</td><td>{c.records}</td><td>{c.merchants.join(", ")}</td><td>{c.reasons.join(", ")}</td></tr>)}</tbody></table></div><p className="text-xs">Exibe até 100 prioridades; JSON completo.</p></section>}
 {report.reviewedCasualModels&&<section className="rounded bg-white p-4"><h2 className="font-bold">Modelos de uso casual com evidência</h2>{report.reviewedCasualModels.map(m=><p key={m.source}><a href={m.source} target="_blank" rel="noreferrer" className="underline">{m.brand} {m.aliases[0]}</a></p>)}</section>}
 {report.outsideSummary&&<section className="rounded bg-white p-4"><h2 className="font-bold">Fora da projeção (não comercial)</h2><p>Analisados: {report.outsideSummary.inspected} · Elegíveis para estudo: {report.outsideSummary.eligible} · Revisão: {report.outsideSummary.review} · Excluídos: {report.outsideSummary.excluded} · Propostas: {report.outsideSummary.proposals}</p></section>}
 {report.reviewedModels&&<section className="rounded bg-white p-4"><h2 className="font-bold">Biblioteca versionada — {report.reviewedModelCount} modelos com fonte do fabricante</h2>{report.reviewedModels.map(m=><p key={m.canonicalName}><a href={m.source} target="_blank" rel="noreferrer" className="underline">{m.canonicalName}</a> · {m.sports.join(", ")}</p>)}</section>}
 <div className="grid gap-3 md:grid-cols-2">{([["Motivos",report.reasons],["Marcas elegíveis",report.brands],["Modalidades elegíveis",report.sports],["Lojas analisadas",report.merchants]] as [string,Group[]][]).map(([label,rows])=><section key={label} className="rounded bg-white p-4"><h2 className="font-bold">{label}</h2>{rows.map(r=><p key={r.name} className="flex justify-between text-sm"><span>{r.name}</span><span>{r.count}</span></p>)}</section>)}</div>
 <h2 className="text-xl font-bold">Biblioteca candidata — {report.candidates.length} expressões</h2>
 <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filtrar modelo ou marca" className="rounded border p-2"/>
 <div className="max-h-[600px] overflow-auto"><table className="w-full bg-white text-left text-sm"><thead className="sticky top-0 bg-slate-200"><tr><th>Hipótese</th><th>Registros</th><th>Lojas</th><th>Esportes</th><th>Evidência</th></tr></thead><tbody>{report.candidates.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase())).slice(0,300).map(c=><tr className="border-t" key={c.name}><td className="p-2">{c.name}</td><td>{c.records}</td><td>{c.merchants.join(", ")}</td><td>{c.sports.join(", ")}</td><td>{c.approval}</td></tr>)}</tbody></table></div><p className="text-xs">Tela limitada a 300 hipóteses filtradas; relatório contém todas. Nenhuma fusão, publicação ou gravação comercial.</p>
 </>}
 </div></main>;
}
