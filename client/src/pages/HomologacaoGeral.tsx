import { useEffect,useMemo,useRef,useState } from "react";
import { Link } from "wouter";
import { ArrowLeft,ClipboardCheck,Download,FlaskConical,Play,ShieldAlert } from "lucide-react";
import {
  HOMOLOGATION_CASES,HOMOLOGATION_GROUPS,completeHomologationReport,
  runHomologationReadOnly,
  type HomologationResult,
  type HomologationCase
} from "@/lib/homologationSuite";

const labelStatus:Record<string,string>={
  passed:"APROVADO",failed:"FALHOU",unverified:"NÃO COMPROVADO",
  blocked:"PENDENTE DE IMPLEMENTAÇÃO",manually_confirmed:"TESTADO MANUALMENTE"
};
const colors:Record<string,string>={
  passed:"bg-emerald-100 text-emerald-900",
  failed:"bg-red-100 text-red-900",
  unverified:"bg-slate-100 text-slate-700",
  blocked:"bg-amber-100 text-amber-900",
  manually_confirmed:"bg-sky-100 text-sky-900"
};
const modeLabel:Record<string,string>={
  automatic:"Automático, sem escrita",assisted:"Teste assistido na interface",pending:"Ainda não homologado"
};
function StatusPill({status}:{status:string}){
 return <span className={"inline-flex rounded-full px-2 py-1 text-[10px] font-semibold tracking-wide "+(colors[status]??colors.unverified)}>
  {labelStatus[status]??status}
 </span>;
}
export default function HomologacaoGeral(){
  const [results,setResults]=useState<HomologationResult[]>([]);
  const [manual,setManual]=useState<Record<string,boolean>>({});
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [runCompleted,setRunCompleted]=useState(false);
  const [lastRunAt,setLastRunAt]=useState<string|null>(null);
  const started=useRef(false);
  const running=useRef(false);
  const automaticCount=HOMOLOGATION_CASES.filter(item=>item.mode==="automatic").length;
  const canExport=runCompleted&&!busy&&results.length===automaticCount;
  const [error,setError]=useState("");
  const [showOnlyIssues,setShowOnlyIssues]=useState(false);
  const [copyStatus,setCopyStatus]=useState("");
  const resultsById=useMemo(()=>new Map(results.map(r=>[r.id,r])),[results]);
  const report=useMemo(()=>completeHomologationReport(results,manual,notes,lastRunAt??undefined),[results,manual,notes,lastRunAt]);
  const counters=useMemo(()=>{
    const entries=report.cases;
    return {
      passed:entries.filter(c=>c.status==="passed").length,
      failed:entries.filter(c=>c.status==="failed").length,
      manual:entries.filter(c=>c.status==="manually_confirmed").length,
      pending:entries.filter(c=>c.mode==="pending").length,
      unverified:entries.filter(c=>c.status==="unverified").length,
      automatic:entries.filter(c=>c.mode==="automatic").length
    };
  },[report]);
  const byGroup=(group:string)=>HOMOLOGATION_CASES.filter(c=>c.group===group);
  const computedStatus=(item:HomologationCase)=>
    item.mode==="pending"?"blocked":item.mode==="assisted"
      ?manual[item.id]?"manually_confirmed":"unverified"
      :resultsById.get(item.id)?.status??"unverified";
  async function executeAll(){
    // Prevent duplicate runs on React development effect replay or repeated clicks.
    if(running.current)return;
    running.current=true;
    setBusy(true);setRunCompleted(false);setResults([]);setLastRunAt(null);
    setError("");setCopyStatus("");
    try{
      const next=await runHomologationReadOnly();
      setResults(next);
      if(next.length===automaticCount){
        setLastRunAt(new Date().toISOString());
        setRunCompleted(true);
      }else{
        setError("Execução incompleta: foram recebidos "+next.length+" dos "+automaticCount+" resultados automáticos. O relatório ficará bloqueado.");
      }
    }catch(e){setError("Falha inesperada da execução: "+(e instanceof Error?e.message:"erro desconhecido"))}
    finally{running.current=false;setBusy(false)}
  }
  useEffect(()=>{
    // Automatically perform the one safe read-only run when the page is opened.
    // It uses relative same-origin GET only and does not publish or mutate.
    if(started.current)return;
    started.current=true;
    void executeAll();
  },[]);
  function reportJSON(){
    return JSON.stringify(report,null,2);
  }
  async function copyReport(){
    if(!canExport)return;
    try{await navigator.clipboard.writeText(reportJSON());setCopyStatus("Relatório copiado")}
    catch{setCopyStatus("Use Baixar JSON se a cópia não estiver disponível")}
  }
  function downloadReport(){
    if(!canExport)return;
    const blob=new Blob([reportJSON()],{type:"application/json;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;
    a.download="uppulse-homologacao-completa.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  return <div className="min-h-screen bg-slate-50 text-slate-900" data-testid="homologacao-geral">
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
        <Link href="/catalogo" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
          <ArrowLeft className="h-4 w-4"/> Voltar ao catálogo
        </Link>
        <span className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-950">
          5015 · SOMENTE HOMOLOGAÇÃO
        </span>
      </div>
    </header>
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-emerald-800">
          <FlaskConical className="h-5 w-5"/>
          <span className="text-xs font-bold uppercase tracking-widest">Central de Homologação Geral</span>
        </div>
        <h1 className="text-2xl font-black leading-tight md:text-4xl" data-testid="homologacao-title">
          Um único teste. Todas as funções e pendências do UpPulse.
        </h1>
        <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-600">
          A execução automática verifica contratos do compilador, catálogo, preços, marcas, esportes,
          segurança e API no ambiente real. Abaixo também estão todos os testes assistidos e os
          recursos ainda pendentes de implementação. Nada fica invisível ou é marcado como aprovado
          sem evidência.
        </p>
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
          <strong>Compilador V2 em homologação:</strong> compare nomes de modelos e teste a amostra real de tênis elegíveis sem alterar o Produto Mestre.
          <Link href="/compilador-v2" className="ml-2 font-bold underline" data-testid="compiler-v2-test-link">ABRIR TESTE DO COMPILADOR V2</Link>
          <Link href="/compilador-v3" className="ml-2 font-bold underline" data-testid="compiler-v3-test-link">ABRIR TESTE DO COMPILADOR V3</Link>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={()=>void executeAll()} disabled={busy}
            data-testid="button-run-homologacao"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2 font-bold text-white hover:bg-emerald-900 disabled:opacity-60">
            <Play className="h-4 w-4"/>{busy?"Executando verificações…":runCompleted?"Executar novamente":"Executar teste único"}
          </button>
          <button type="button" onClick={()=>void copyReport()} disabled={!canExport} title={canExport?"Copiar o resultado da execução concluída":"Disponível após a conclusão dos "+automaticCount+" testes automáticos"}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
            <ClipboardCheck className="h-4 w-4"/> Copiar relatório
          </button>
          <button type="button" onClick={downloadReport} disabled={!canExport} title={canExport?"Baixar relatório da execução concluída":"Disponível após a conclusão dos "+automaticCount+" testes automáticos"}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
            <Download className="h-4 w-4"/> Baixar resultado completo
          </button>
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-700" role="status" data-testid="homologacao-execution-state">
          {busy?"Testes automáticos em execução. O relatório será liberado somente após terminar.":
            canExport?"Os "+automaticCount+" testes automáticos foram executados. Agora é possível baixar o relatório; os demais itens continuam com sua situação real.":
            "Nenhum relatório válido disponível. Execute os testes para habilitar a exportação."}
        </p>
        {error&&<p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
        {copyStatus&&<p className="mt-3 text-sm text-emerald-800" role="status">{copyStatus}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-5" data-testid="homologacao-summary">
          {[
            ["Aprovados",counters.passed],
            ["Falhas",counters.failed],
            ["Manuais confirmados",counters.manual],
            ["Não comprovados",counters.unverified],
            ["Pendentes reais",counters.pending]
          ].map(([title,value])=><div key={String(title)} className="rounded-lg bg-slate-100 px-3 py-3">
            <div className="text-2xl font-black tabular-nums">{value}</div>
            <div className="text-xs text-slate-600">{title}</div>
          </div>)}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {busy?"Execução iniciada automaticamente nesta visita.":
            canExport?String(results.length)+" verificações automáticas concluídas nesta sessão.":
            "Ainda não foi concluída uma execução válida dos testes automáticos."}
          {" "}A tabela completa contém {HOMOLOGATION_CASES.length} pontos de homologação.
        </p>
      </section>
      <section className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4" role="note">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"/>
        <div className="text-sm text-amber-950">
          <strong>Proteção dos dados:</strong> este botão realiza apenas consultas GET e testes locais.
          Não envia feeds, não publica produtos, não altera preços, não funde Produtos Mestre e não faz
          deploy. Os itens comerciais que exigem escrita estão explicitamente identificados para
          execução posterior em clone autorizado com backup.
        </div>
      </section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Todos os testes e pendências</h2>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={showOnlyIssues} onChange={e=>setShowOnlyIssues(e.target.checked)}/>
          Mostrar somente não aprovados
        </label>
      </div>
      {HOMOLOGATION_GROUPS.map(group=>{
        const items=byGroup(group).filter(item=>!showOnlyIssues||computedStatus(item)!=="passed"&&computedStatus(item)!=="manually_confirmed");
        if(items.length===0)return null;
        return <section key={group} className="overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid={"homolog-group-"+group}>
          <div className="border-b bg-slate-100 px-5 py-4">
            <h3 className="font-extrabold">{group}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{items.length} verificações e requisitos</p>
          </div>
          <div className="divide-y divide-slate-100">
            {items.map(item=>{
              const r=resultsById.get(item.id),status=computedStatus(item);
              return <article key={item.id} className="space-y-2 px-5 py-4" data-testid={"homolog-case-"+item.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold">{item.title}</h4>
                  <StatusPill status={status}/>
                </div>
                <p className="text-xs text-slate-500">{modeLabel[item.mode]}</p>
                <p className="text-sm text-slate-700">{item.expected}</p>
                {r&&<p className={"text-xs font-semibold "+(r.status==="failed"?"text-red-700":"text-emerald-800")} role="status">{r.explanation}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  {item.link&&<Link className="text-xs font-semibold underline text-emerald-800" href={item.link}>Abrir função para conferir</Link>}
                  {item.mode==="assisted"&&<label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={Boolean(manual[item.id])} onChange={e=>setManual(v=>({...v,[item.id]:e.target.checked}))}/>
                    Confirmei manualmente
                  </label>}
                </div>
                {item.mode!=="automatic"&&<input type="text" value={notes[item.id]??""}
                  onChange={e=>setNotes(n=>({...n,[item.id]:e.target.value}))}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  placeholder={item.mode==="pending"?"Registrar condição de desbloqueio ou evidência":"Observação ou defeito encontrado"}/>}
              </article>
            })}
          </div>
        </section>;
      })}
      <footer className="pb-6 text-center text-xs text-slate-500">
        Código e testes versionados no GitHub · Homologação em clone isolado · Nenhum item pendente foi ocultado.
      </footer>
    </main>
  </div>;
}
