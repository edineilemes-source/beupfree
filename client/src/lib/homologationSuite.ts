import { SELECTED_FOOTWEAR_BRANDS, findSelectedBrandFromField } from "@shared/product-knowledge/brand-policy";
import { SPORT_FILTER_OPTIONS, sportActivityCodes } from "@shared/product-knowledge/sports-taxonomy";
import { compileProductName, interpretProductSearch } from "@shared/product-knowledge/compiler";
import { structuredQuerySearch } from "./catalogState";

/** The single functional homologation registry. Pending means NOT verified. */
export type HomologationMode = "automatic" | "assisted" | "pending";
export type HomologationStatus = "passed" | "failed" | "unverified" | "blocked";
export interface HomologationCase {
  id: string;
  group: string;
  title: string;
  mode: HomologationMode;
  expected: string;
  link?: string;
}
export interface HomologationResult {
  id: string;
  status: HomologationStatus;
  explanation: string;
}
const feature = (id:string, group:string, title:string, mode:HomologationMode, expected:string, link?:string):HomologationCase => ({
  id,group,title,mode,expected,link
});

/**
 * Keep EVERY previously discussed product area in this one manifest.
 * Do not silently mark unimplemented functionality as passed by CI.
 */
export const HOMOLOGATION_CASES:readonly HomologationCase[] = [
  feature("env","Ambiente e governança","Snapshot único do GitHub na 5015","automatic","Fonte operacional, ambiente de homologação e política das 37 marcas ativos","/catalogo"),
  feature("brands","Catálogo e filtros","Exatamente 37 marcas","automatic","37 marcas únicas e nenhuma marca extra","/catalogo"),
  feature("sports","Catálogo e filtros","Exatamente 21 esportes","automatic","21 modalidades oficiais, sem criar rótulos adicionais","/catalogo"),
  feature("merchants","Catálogo e filtros","Parceiros disponíveis","automatic","Facetas de lojas do catálogo consultáveis","/catalogo"),
  feature("prices","Catálogo e filtros","Preços reais e desconto zero","automatic","Sem preços demonstrativos ou desconto artificial","/catalogo"),
  feature("offers","Catálogo e filtros","Produto, imagem e oferta","automatic","IDs e preços das ofertas presentes quando houver registros","/catalogo"),
  feature("size","Catálogo e filtros","Filtro de numeração","automatic","Tamanho 40 aceito pelo catálogo sem falha na API","/catalogo?tamanho=40"),
  feature("sports-invalid","Catálogo e filtros","Esporte não autorizado","automatic","Golfe nunca expande os resultados do catálogo","/catalogo"),
  feature("brand-invalid","Catálogo e filtros","Marca não selecionada","automatic","Marca desconhecida não retorna produtos no preview","/catalogo"),
  feature("paging","Catálogo e filtros","Paginação e ordenação","automatic","Endpoint aceita limit e sort, sem resposta inconsistente","/catalogo"),
  feature("compiler","Compilador e nomes","Compilador V1: Nike Precision 8","automatic","Marca, família, geração e numeração interpretadas corretamente","/catalogo"),
  feature("compiler-v2","Compilador e nomes","V2: amostra real de tênis elegíveis","automatic","Auditoria sobre tênis elegíveis, propostas de nomes e zero gravações no Produto Mestre","/compilador-v2"),
  feature("alias","Compilador e nomes","Grafias Olympikus/Olimpikus","automatic","Compilador propõe marca canônica idêntica para as duas grafias","/catalogo"),
  feature("query","Compilador e nomes","Busca estruturada completa","automatic","Nike Precision 8 Low, cor, tamanho e teto de preço geram filtros","/catalogo"),
  feature("source-identity","Compilador e nomes","Nome de origem preservado","automatic","Identidade candidata não substitui SKU ou Produto Mestre","/catalogo"),
  feature("sport-codes","Compilador e nomes","Futebol Campo/Society/Futsal distintos","automatic","Categorias têm códigos separados sem equivalência inventada","/catalogo"),
  feature("detail","Catálogo e filtros","Ficha de produto real","automatic","Consulta de detalhe corresponde à identidade publicada","/catalogo"),
  feature("safe-admin","Curadoria e parceiros","Proteção de acesso administrativo","automatic","Consulta administrativa somente leitura, sem contornar autenticação","/admin/curadoria/feeds"),
  feature("search-ui","Experiência de compra","Busca Corre 4 número 40 na interface","assisted","Filtros visíveis, texto residual e resultados coerentes","/catalogo"),
  feature("filter-ui","Experiência de compra","Filtros recolhidos e preservação de estado","assisted","Marcas, cores, tamanhos, lojas, preços, gênero, idade e esportes","/catalogo"),
  feature("organizer","Experiência de compra","Organizador V2, três níveis e rolagem","assisted","Agrupamentos por marca, ordenação e scroll horizontal","/catalogo"),
  feature("comparison","Experiência de compra","Comparação lado a lado","assisted","Seleção de 2–3 produtos, Nota UpPulse e empate técnico","/catalogo"),
  feature("worth","Experiência de compra","Vale pagar a diferença?","assisted","Veredito fundamentado e indisponível quando faltar evidência","/catalogo"),
  feature("favorites","Experiência de compra","Favoritos e Minha Lista","assisted","Favoritar, desfavoritar, importar e persistir sem perder estado","/catalogo"),
  feature("assistant","Experiência de compra","Consultor UpPulse","assisted","Intenção, pesquisa e explicação sem inventar dados técnicos","/catalogo"),
  feature("mobile","Experiência de compra","Desktop, notebook e celular","assisted","Busca, painéis e cards sem truncamento nem controles ocultos","/catalogo"),
  feature("affiliate","Experiência de compra","Ofertas, parceiros e links afiliados","assisted","Loja e link da oferta corretos, sem efetuar compra","/catalogo"),
  feature("master-review","Produto Mestre e integração","Comparação multi-loja / matcher histórico","assisted","Distinguir produto confirmado, GTIN candidato e similaridade não persistida","/admin/curadoria/feeds"),
  feature("curation-audit","Curadoria e parceiros","Auditoria de loja e cobertura do Master","assisted","Mostrar estágios, rejeições, variantes e lacunas com dados reais","/admin/curadoria/feeds"),
  feature("staging","Curadoria e parceiros","Upload AWIN, triagem e staging","assisted","Requer clone de escrita isolado e feed de teste autorizado; NÃO executar na 5015","/admin/curadoria/feeds"),
  feature("publication","Curadoria e parceiros","Autopublicação de novo parceiro","assisted","Validar upload → Master → catálogo em clone separado, com backup e rollback","/admin/curadoria/feeds"),
  feature("regular","Curadoria e parceiros","Preços regulares Olympikus","assisted","Preço anterior só quando comprovado; desconto 0% sem promoção","/catalogo"),
  feature("feeds-update","Curadoria e parceiros","Atualização e reimportação incremental","pending","Política de refresh de parceiros existentes ainda não homologada"),
  feature("shadow-v2","Compilador e nomes","V2: auditoria shadow CSV/GZ","assisted","Execução somente leitura e revisão de ambiguidades nos feeds","/compilador-v2"),
  feature("shadow-v21","Compilador e nomes","V2.1: amostra real AWIN","assisted","Auditoria read-only já executada em 6.000 registros; não promove identidade","/compilador-v2"),
  feature("vocab-grow","Compilador e nomes","Biblioteca completa de modelos e versões","pending","Somente famílias revisadas podem ser canônicas; expansão ainda incompleta"),
  feature("compiler-publish","Compilador e nomes","Compilador ligado à publicação automática","pending","Ainda não integrado com persistência revisada do Produto Mestre"),
  feature("cross-store-auto","Produto Mestre e integração","Unificação automática segura entre lojas","pending","Exige evidência GTIN/modelo/variante e regras de confiança, não nome parecido"),
  feature("coverage-sports","Produto Mestre e integração","Cobertura real por modalidade/superfície","pending","Revisar classificação Campo, Society, Futsal e modalidades sem dados"),
  feature("brand-ingest","Curadoria e parceiros","Bloqueio de marcas fora da seleção na ingestão","pending","37 marcas restringem só o preview; ingestão ainda não está vinculada"),
  feature("price-history","Vantagem competitiva","Histórico de preços verificável","pending","Não há comprovação de histórico completo e atualizado na vitrine"),
  feature("alert","Vantagem competitiva","Alertas por preço e tamanho","pending","Fluxo de monitoramento e notificações ainda não homologado"),
  feature("personal","Vantagem competitiva","Meu UpPulse: preferências pessoais","pending","Preferências esportivas, numeração e orçamento persistentes ainda não integrados"),
  feature("personal-reco","Vantagem competitiva","Recomendação esportiva personalizada","pending","Adequação técnica e justificativas exigem evidência e motor específico"),
  feature("marketplaces","Produto Mestre e integração","Novos fornecedores e adaptadores multiloja","pending","Novos parceiros exigem teste real de ponta a ponta e refresh seguro"),
  feature("influencers","Vantagem competitiva","Identificador de influenciador/afiliado","pending","Rastreio e atribuição de comissões não homologados"),
  feature("repo-worktree","Infraestrutura e entrega","Conciliação dos cinco arquivos locais","pending","Mudanças rastreadas no checkout precisam ser revisadas e versionadas ou descartadas com autorização"),
  feature("backup","Infraestrutura e entrega","Backup externo e restauração do PostgreSQL","pending","Dump/feeds não pertencem ao GitHub; recuperação externa não comprovada"),
  feature("devcontainer","Infraestrutura e entrega","Reconstrução integral do Codespaces","pending","Devcontainer e postStart ainda não foram homologados"),
  feature("hostinger","Infraestrutura e entrega","Deploy Hostinger e domínio de produção","pending","Fora deste teste; exige ambiente e autorização de publicação")
];

export const HOMOLOGATION_GROUPS = [...new Set(HOMOLOGATION_CASES.map(c=>c.group))];

/** Only GET calls to relative same-origin URLs; Codespaces forwarded ports can require origin cookies. Never sends credentials to third-party origins or performs mutations. */
async function getJSON(url:string, fetcher:typeof fetch):Promise<{ok:boolean;status:number;data:any}> {
  const response=await fetcher(url,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
  let data:any=null;
  try{data=await response.json()}catch{}
  return {ok:response.ok,status:response.status,data};
}
const result=(id:string,status:HomologationStatus,explanation:string):HomologationResult=>({id,status,explanation});
const pass=(id:string,msg:string)=>result(id,"passed",msg);
const fail=(id:string,msg:string)=>result(id,"failed",msg);
const unverified=(id:string,msg:string)=>result(id,"unverified",msg);

/** Runs a single bounded read-only suite, no staging, uploads, writes or external affiliate visits. */
export async function runHomologationReadOnly(fetcher:typeof fetch=fetch):Promise<HomologationResult[]> {
  const results:HomologationResult[]=[];
  const push=(item:HomologationResult)=>{results.push(item)};
  let base:any=null;
  try{
    const response=await getJSON("/api/products?limit=3&sort=recommended",fetcher);
    if(!response.ok||!response.data||!Array.isArray(response.data.products)){
      push(fail("env","Catálogo indisponível: HTTP "+response.status));
    }else{
      base=response.data;
      push(base.catalogSource==="operational"&&base.selectedBrandPolicy===true&&base.demonstrative===false
        ?pass("env","API operacional em preview com política de marcas e sem modo demonstrativo")
        :fail("env","A resposta não comprova a versão segura de homologação"));
    }
  }catch(e){push(fail("env","Falha de rede ao consultar a API do catálogo na mesma origem: "+(e instanceof Error?e.message:"requisição")+". Verifique se a aba foi aberta pela porta 5015 do Codespaces e se a sessão de acesso está válida."))}
  const facets=base?.facets;
  const brands=Array.isArray(facets?.brands)?facets.brands:[];
  const sports=Array.isArray(facets?.modalidades)?facets.modalidades:[];
  push(base?(brands.length===37&&brands.every((b:any,i:number)=>b.label===SELECTED_FOOTWEAR_BRANDS[i]?.canonical)
    ?pass("brands","37 marcas oficiais, ordem e nomes confirmados")
    :fail("brands","A API não retornou as 37 marcas canônicas")):unverified("brands","A API principal não pôde ser consultada"));
  push(base?(sports.length===21&&sports.every((s:any,i:number)=>s.label===SPORT_FILTER_OPTIONS[i])
    ?pass("sports","21 modalidades oficiais, sem outras opções")
    :fail("sports","A API não respeitou o contrato de 21 esportes")):unverified("sports","A API principal não pôde ser consultada"));
  const merchants=facets?.merchants;
  push(base?(Array.isArray(merchants)&&merchants.length>0
    ?pass("merchants",String(merchants.length)+" lojas nas facetas")
    :unverified("merchants","Nenhuma loja elegível nas facetas; verificar dados")):unverified("merchants","Sem catálogo disponível"));
  const products=Array.isArray(base?.products)?base.products:[];
  push(!base?unverified("prices","Sem catálogo"):products.length===0
    ?unverified("prices","Sem produtos para inspecionar preço")
    :products.every((p:any)=>p.demonstrative===false&&p.bestOffer?.demonstrative===false&&
      (p.bestOffer?.priceState!=="REGULAR_PRICE"||
        (Number(p.bestOffer.discountPercent)===0&&p.bestOffer.originalPrice===null)))
      ?pass("prices","Ofertas sem preço demonstrativo e regra de preço regular preservada na amostra")
      :fail("prices","Inconsistência de preço real, promoção ou referência"));
  push(!base?unverified("offers","Sem catálogo"):products.length===0
    ?unverified("offers","Nenhum produto para conferir")
    :products.every((p:any)=>typeof p.id==="string"&&Boolean(p.mainName)&&
      Number(p.bestOffer?.currentPrice)>0&&p.bestOffer?.id)
      ?pass("offers","Produto, oferta e preço válidos na amostra; imagens requerem inspeção visual")
      :fail("offers","Produto ou oferta sem identificação/preço válido"));
  try{
    const response=await getJSON("/api/products?tamanho=40&limit=1",fetcher);
    push(response.ok&&Array.isArray(response.data?.products)?pass("size","Numeração 40 processada; "+response.data.total+" resultados")
      :fail("size","Busca de tamanho retornou HTTP "+response.status));
  }catch{push(unverified("size","Consulta da numeração indisponível"))}
  try{
    const response=await getJSON("/api/products?modalidade=Golfe&limit=1",fetcher);
    push(response.ok&&response.data?.total===0?pass("sports-invalid","Esporte não autorizado não retorna produtos")
      :fail("sports-invalid","Filtro Golfe retornou resultados ou erro"));
  }catch{push(unverified("sports-invalid","Consulta de esporte inválido indisponível"))}
  try{
    const response=await getJSON("/api/products?marca=Marca%20Nao%20Selecionada&limit=1",fetcher);
    push(response.ok&&response.data?.total===0?pass("brand-invalid","Marca estranha bloqueada no preview")
      :fail("brand-invalid","Marca estranha retornou resultados ou erro"));
  }catch{push(unverified("brand-invalid","Consulta de marca desconhecida indisponível"))}
  try{
    const response=await getJSON("/api/products?limit=2&offset=2&sort=price-asc",fetcher);
    push(response.ok&&Array.isArray(response.data?.products)&&response.data.limit===2
      ?pass("paging","Paginação e ordenação aceitas; total "+response.data.total)
      :fail("paging","Falha em offset/limit/sort"));
  }catch{push(unverified("paging","Consulta paginada indisponível"))}
  // Separate V2 eligible-catalog proof: still a GET on the same-origin preview.
  // This is not a certificate that all models have been compiled.
  try{
    const response=await getJSON("/api/homolog/compiler-v2?limit=40",fetcher);
    const data=response.data;
    push(response.ok && data?.mode==="READ_ONLY_ELIGIBLE_CATALOG_V2" &&
      data?.sampleOnly===true && data?.masterWrites===0 && data?.offerWrites===0 &&
      data?.merged===0 && data?.published===0 && Array.isArray(data?.cases) &&
      data?.summary?.inspected===data.cases.length &&
      data.cases.length>0
       ?pass("compiler-v2","V2 comparou "+data.cases.length+" tênis elegíveis; zero gravações ou fusões")
       :response.ok && data?.summary?.inspected===0
         ?unverified("compiler-v2","Nenhum tênis elegível na amostra atual")
         :fail("compiler-v2","Não foi possível comprovar a auditoria segura do V2; HTTP "+response.status));
  }catch{push(unverified("compiler-v2","Endpoint V2 indisponível neste ambiente de homologação"))}
  const nike=compileProductName("Nike Precision 8 Low preto tamanho 40","Nike");
  push(nike.brand==="Nike"&&nike.family==="Precision"&&nike.generation==="8"&&nike.size==="40"
    ?pass("compiler","Nike Precision 8 Low com geração 8 e tamanho 40")
    :fail("compiler","Falha ao interpretar nome Nike Precision"));
  const olympikus=compileProductName("Olimpikus Corre 4 tamanho 40","Olimpikus");
  push(olympikus.brand==="Olympikus"&&olympikus.family==="Corre"&&olympikus.generation==="4"&&olympikus.size==="40"
    ?pass("alias","Olimpikus normalizado para Olympikus Corre 4 / 40")
    :fail("alias","Alias Olimpikus não reconhecido"));
  const parsed=interpretProductSearch("Nike Precision 8 Low preto tamanho 40 até R$ 350");
  const params=new URLSearchParams(structuredQuerySearch("","Nike Precision 8 Low preto tamanho 40 até R$ 350"));
  push(parsed.filters.marca==="Nike"&&parsed.filters.tamanho==="40"&&params.get("priceMax")==="350"
    ?pass("query","Marca, tamanho e teto R$ 350 convertidos em filtros removíveis")
    :fail("query","Busca estruturada não extraiu os atributos esperados"));
  push(nike.originalName.includes("Nike")&&nike.canonicalName!==null&&Boolean(nike.candidateSignature)
    ?pass("source-identity","Nome original preservado; proposta de identidade gerada")
    :unverified("source-identity","Proposta de identidade incompleta; verificar revisão"));
  const football=sportActivityCodes(["Futebol de Campo","Futebol Society","Futebol de Salão (Futsal)"]);
  push(football.labels.length===3&&new Set(football.codes).size===football.codes.length&&
    football.codes.includes("FUTSAL")&&football.codes.includes("SOCCER_SOCIETY")&&football.codes.includes("FOOTBALL")
      ?pass("sport-codes","Campo, Society e Futsal são opções distintas")
      :fail("sport-codes","Não foi possível separar as modalidades de futebol"));
  if(products.length&&typeof products[0].id==="string"){
    try{
      const response=await getJSON("/api/products/"+encodeURIComponent(products[0].id),fetcher);
      push(response.ok&&response.data?.id===products[0].id
        ?pass("detail","Ficha do produto consultada, ID consistente")
        :unverified("detail","Detalhe indisponível ou incongruente; HTTP "+response.status));
    }catch{push(unverified("detail","Consulta de detalhe indisponível"))}
  }else push(unverified("detail","Sem produto real para consultar"));
  // 401/403 confirms the administrative route exists and is protected; it
  // DOES NOT prove upload, staging or publication work. Same-origin cookies may
  // be sent to the forwarded port, never to external services; only GET is used.
  try{
    const response=await getJSON("/api/admin/awin-feeds/status",fetcher);
    if(response.status===401||response.status===403)push(pass("safe-admin","Curadoria exige autenticação; nenhuma escrita executada"));
    else if(response.ok)push(unverified("safe-admin","Curadoria acessível; autorização deve ser revisada separadamente"));
    else push(unverified("safe-admin","Resposta administrativa HTTP "+response.status));
  }catch{push(unverified("safe-admin","Consulta de autorização administrativa indisponível"))}
  return results;
}

export function completeHomologationReport(results:readonly HomologationResult[],manual:Record<string,boolean>,notes:Record<string,string>,executedAt?:string){
 const measured=new Map(results.map(r=>[r.id,r]));
 return {
  kind:"UPPULSE_HOMOLOGATION_ONE_RUN",
  protocol:"v1.0-readonly-and-manual",
  generatedAt:executedAt??new Date().toISOString(),
  executionState:results.length===HOMOLOGATION_CASES.filter(c=>c.mode==="automatic").length?"completed":"not_executed_or_incomplete",
  automaticChecksCount:results.length,
  target:"homolog/uppulse-consolidado-20261201",
  warning:"Ações que escrevem no banco, fusão Master e publicação NÃO são executadas neste teste.",
  cases:HOMOLOGATION_CASES.map(c=>({
    id:c.id,group:c.group,title:c.title,mode:c.mode,
    status:c.mode==="automatic"?(measured.get(c.id)?.status??"unverified")
      :c.mode==="pending"?"blocked":manual[c.id]?"manually_confirmed":"unverified",
    evidence:c.mode==="automatic"?(measured.get(c.id)?.explanation??"Não executado")
      :c.mode==="pending"?c.expected:manual[c.id]?"Confirmado pelo usuário; sem execução automática":c.expected,
    note:notes[c.id]??""
  }))
 };
}
