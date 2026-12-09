# Próxima ação — 2026-11-10 (após migração da Missão 10)

```yaml
originating_mission: MISSAO10.3-CACHE-PG
recommended_next_mission: "Homologar leitura/escrita do cache PostgreSQL com Master ID real, dados sintéticos e ROLLBACK; em seguida integrar o adaptador ao fluxo da aplicação."
reason: "Migração autorizada aplicada com COMMIT; tabela product_intelligence_cache criada com 3 índices e zero registros; contagens de products, offers e catalog_search_products preservadas."
requires_user_decision: false
requires_chatgpt_review: true
```

- Referência: [docs/ESTADO_OPERACIONAL.md](../docs/ESTADO_OPERACIONAL.md).
- Relatório: [docs/relatorios/MISSAO10_3_MIGRACAO_CACHE_2026-11-10.md](../docs/relatorios/MISSAO10_3_MIGRACAO_CACHE_2026-11-10.md).
- Não rodar novamente a migração como se ainda estivesse pendente; não usar db:push; não disparar chamadas pagas para testar persistência.


## Atualização posterior — 2026-11-10: Missão 10.5

A homologação transacional PostgreSQL **foi aprovada no terminal normal do Codespaces**: `node --import tsx scripts/mission10-postgres-integration.ts` retornou `MISSÃO 10.5: integração PostgreSQL aprovada e registro sintético ausente após ROLLBACK`. A recomendação antiga no bloco YAML acima está superada quanto ao teste do cache real.

**Próxima ação efetiva:** revisar o diff local de `server/productIntelligence/postgresResearch.ts`, `server/productIntelligence/postgresCache.ts`, `server/productIntelligence/postgresCache.test.ts` e `scripts/mission10-postgres-integration.ts`; conferir segurança e testes; solicitar autorização explícita para commit/push de código. O código permanece apenas no Codespaces. Depois, planejar integração ao consumidor de aplicação/UI e controle de custos/concorrência. Não executar migrações, `db:push`, chamadas pagas nem deploy sem autorização.

Referência: [relatório da Missão 10.5](../docs/relatorios/MISSAO10_5_INTEGRACAO.md).


## Atualização mais recente — Missão 10.6 autorizada, 2026-11-10

O código da Missão 10.5 **já foi publicado** no commit `8afe2dd` na branch `feat/uppulse-missao10-supercatalogo`; a indicação anterior de código apenas local está superada. A homologação PostgreSQL transacional ocorreu antes dos ajustes finais do script, sem segunda execução real após os ajustes.

**Próxima ação:** executar a [Missão 10.6 — concorrência e custos](../docs/missoes/MISSAO10_6_CONCORRENCIA_CUSTOS.md). O Codex deve publicar somente o relatório `docs/relatorios/MISSAO10_6_CONCORRENCIA_CUSTOS.md`, este estado e `docs/ESTADO_OPERACIONAL.md`, conforme `AGENTS.md`. Código e migrações requerem autorização posterior. Não chamar APIs pagas ou executar migrações.

## Atualização — Missão 10.6 implementada localmente, 2026-11-10

A coordenação e o orçamento passaram em testes simulados. A homologação multi-instância permanece pendente. Revisar a proposta de migração, confirmar backup e obter autorização explícita antes de aplicá-la. Após autorização, testar coordenação, falha, recuperação e orçamento com dois clientes PostgreSQL e provedores simulados. Manter as APIs pagas desabilitadas. Código, testes e migração permanecem locais.

[Relatório e estado da publicação documental](../docs/relatorios/MISSAO10_6_CONCORRENCIA_CUSTOS.md).

**Publicação desta execução:** RELATÓRIO NÃO PUBLICADO. Consulte o comando de publicação documental no relatório.

## Prioridade de produto — Missão 11 (2026-11-10)

**Esta seção substitui as recomendações anteriores como próxima ação.** O foco agora é **colocar a aplicação no ar no preview, validar o catálogo real, integrar novos parceiros e evoluir o layout**, sem ficar repetindo a Missão 10.6. Plano operacional: [Missão 11 — retomada da aplicação, catálogo e layout](../docs/missoes/MISSAO11_RETOMADA_APLICACAO_CATALOGO_LAYOUT.md).

O relatório 10.6 já está publicado no GitHub. Seu código permanece local no Codespaces; não executar rebase/reset/force-push sobre esse checkout. A documentação GitHub não prova que o servidor HTTP esteja ativo. Preservar dados, não executar migração 10.6 nem API paga. Próxima evidência desejada: URL/porta de preview respondendo e navegação real catálogo → oferta, seguida de relatório de falhas e correções.

## Correção de prioridade — concluir a Missão 10.6 antes da 11 (2026-11-10)

**Esta seção é a orientação vigente e substitui a prioridade de retomada imediata da Missão 11.** Por decisão expressa do operador, encerrar primeiro a Missão 10.6: preservar o código/testes/migração ainda locais, revisar e publicar código com segurança sem sobrescrever a branch remota, revisar o SQL, confirmar backup e obter autorização antes de aplicar migração, homologar concorrência e orçamento com conexões PostgreSQL reais e provedores simulados, validar recuperação de reservas órfãs e registrar resultados verificáveis. Não ativar chamadas pagas nem realizar deploy. A Missão 11 já documentada fica **adiada**, não cancelada; retomá-la após o fechamento técnico da 10.6.

**Atenção ao checkout:** existem mudanças não commitadas e um commit local documental divergente; não usar rebase com working tree suja, reset, stash, force-push ou worktree nova para substituir o código local da 10.6. O conector GitHub não lê os arquivos ainda não versionados no Codespaces. Publicação documental 10.6 confirmada em `51cafac`, com retificação posterior.

## Próxima ação vigente — Missão 11 após homologação 10.6 (2026-11-10)
A migração aditiva 10.6 foi aplicada com autorização ao PostgreSQL de homologação e as contagens comerciais permaneceram iguais. O teste transacional real concluiu `M10_6_HOMOLOGATION_COMPLETE`, sem resíduos de teste. GitHub Actions reportado aprovado para TypeScript, testes unitários e integração PostgreSQL efêmera. O backup foi verificado por índice, não por restauração integral. Pesquisa paga continua desligada e a recuperação automática de claims órfãs não está homologada; tratar como pendência operacional, sem impedir o catálogo.
**Executar agora a Missão 11**: inicializar e verificar o UpPulse no Codespaces, navegar catálogo real Dafiti/FutFanatics, corrigir UX, preservar a branch local divergente e os arquivos não commitados. Referência: `docs/missoes/MISSAO11_RETOMADA_APLICACAO_CATALOGO_LAYOUT.md`. Não executar `git pull`, `reset`, `rebase` ou migrações adicionais sobre o checkout divergente.


## Missão 11.1 — validação executada no Codespaces (2026-11-12)
- Operador executou `scripts/mission11-1-real-preview-test.sh` com código remoto no commit `d385a98` em snapshot isolado `/tmp/uppulse-m11-ai-AeHhG5` e porta `5002`. A execução reportou `M11_1_REAL_CATALOG_AND_PLAYWRIGHT_OK`.
- Banco PostgreSQL existente estava acessível. GET `/api/products?limit=2` retornou `catalogSource: operational`, dois produtos e `total: 16945`. Produto utilizado na checagem: `02474478-a62e-40c8-8459-dd4deb47d5a0`.
- GET `/api/product-knowledge/<productId>` retornou `IDENTITY_ONLY`, Master ID correspondente e SuperHash `9f8964b20d0392db98f1c2e0b51860d200d0e9b099a1ad460d7e463f258e6299`. Isso confirma identidade calculada, **não** pesquisa/enriquecimento externos.
- Playwright no navegador real, com fixtures simuladas: **3 testes aprovados em 18,6 s**: filtros/recomendação/link, bloqueio de DEMO e ficha inteligente/SuperHash. Não confundir estes testes UI simulados com navegação completa no catálogo real.
- Não houve migração nem chamada paga; checkout local divergente preservado. Preview na aba PORTS → `5002` → Open in Browser.
- Próximo gate: conferir manualmente a experiência no preview com produtos reais, validar filtros e fluxo de oferta; auditar configuração de runtime e registrar eventuais erros. Pesquisa externa paga permanece desativada.


## Piloto 11.2 — Evo SL (2026-11-16)
- O laboratório de enriquecimento da ficha foi implementado na branch remota: botão `Testar ficha Evo SL — 3 fontes` no painel existente, visível apenas em desenvolvimento. Endpoint `/api/product-knowledge/pilot/evo-sl` desativado em produção.
- Três fontes públicas reais (adidas Brasil KJ1363, Centauro masculino, Netshoes masculino) deram origem a um **conjunto pré-extraído de evidências**, que é processado pelo orquestrador `enrichProduct` com provedor simulado. Mostra síntese, atributos, URLs, concordância e conflito. Não coleta automaticamente páginas, não faz inferência LLM ao clicar, não grava no PostgreSQL nem chama APIs pagas.
- O script `scripts/mission11-2-evo-sl-pilot.sh` prepara snapshot isolado, executa TypeScript, unitário e Playwright, verifica endpoint e realiza um único GET de teste por fonte para medir acessibilidade HTTP; preview porta 5005, preservando 5000–5004. **Execução e homologação pendentes** da saída do Codespaces. Relatório `docs/relatorios/MISSAO11_2_PILOTO_FICHA_EVO_SL.md`.
- Próximo gate após testes: protótipo de extração automática limitado a um único Master confirmado e três fontes, sob autorização explícita se houver APIs pagas; critérios de identidade, fontes, conflitos, custo e persistência.


## Próxima ação — Missão 11.3: IA externa real, somente um Evo SL (2026-11-16)
- Usuário autorizou um teste real da dupla Tavily/OpenAI, não apenas pré-extração simulada. Script remoto `scripts/mission11-3-run-real-once.sh` deve ser executado no Codespaces depois de `git fetch`; precisa de `TAVILY_API_KEY` e `OPENAI_API_KEY` disponíveis apenas no ambiente, sem exibi-las.
- O executor `scripts/mission11-3-evo-sl-live-research.ts --execute` limita a **1 pesquisa Tavily e 3 extrações OpenAI**, registra URL dos candidatos, URLs selecionadas, atributos com evidências e erros em `/tmp/uppulse-evo-sl-real-research.json`. Não altera banco; lock evita repetir cobrança sem revisão.
- Após pesquisar, o script tenta abrir novo preview **5006**, sem interromper 5005, e a ficha inclui `Ver resultado da IA real`. O ambiente de preview roda com pesquisas pagas desativadas e sem variáveis de chave de API.
- **PENDENTE:** execução real, avaliação do acesso via Tavily (403 no Node direto não prova bloqueio na Tavily), revisão de qualidade das fontes e custo efetivo; se falhar, não promover a pesquisa em escala. A implementação por GitHub não significa execução/homologação.

## Atualização — Missão 11.4: fontes técnicas reais V2
- Código publicado, **ainda não executado/homologado no Codespaces**. Roteiro `scripts/mission11-4-run-v2-once.sh`, branch `feat/uppulse-missao10-supercatalogo`.
- Duas pesquisas Tavily de até 10 candidatos cada, três extrações OpenAI no máximo, unicamente para Adidas Adizero Evo SL, com bloqueio de repetição e tests/TypeScript antes de cobrar.
- Exclui YouTube e site institucional da Tavily, prioriza evidência técnica, exige modelo e marca no trecho, não duplica adidas.com/adidas.com.br como fabricantes independentes.
- Relatório separado `/tmp/uppulse-evo-sl-real-research-v2.json`, preview **5007**, botão `Ver IA real — rodada 2`. V1 e previews 5005/5006 preservados. Não alterar PostgreSQL.
- Critério: evidência de dois domínios e pelo menos um campo com concordância verificável. Se não passar, usar resultado para decidir pesquisa mais rica (ex.: extração de conteúdo pelas APIs), **não ativar lote**.


## Missão 11.6 — Ficha narrativa com fontes (2026-11-16)
- Usuário aprovou **síntese curta + citações azuis pequenas por característica + todas as evidências recolhidas na auditoria**, sem votar por maioria nem atribuir correção automática à fabricante.
- Implementação publicada: `server/productIntelligence/customerKnowledge.ts`, `client/src/components/IntelligentProductCard.tsx`; ligada a `ProductKnowledge.tsx` e ao relatório real do Evo SL V2 em `EvoSlPilot.tsx`. `reportReconciliation.ts` preserva tipos das fontes. Sem APIs pagas, sem escrita no catálogo.
- Testes adicionados em `customerKnowledge.test.ts` e `tests/e2e/ai/consultor-ficha.spec.ts`. **Ainda aguardam execução no Codespaces.**
- Comando único: `git fetch origin feat/uppulse-missao10-supercatalogo && git show origin/feat/uppulse-missao10-supercatalogo:scripts/mission11-6-intelligent-card-preview.sh | bash` a partir de `/workspaces/uppulse-homologacao/missao9/codigo`. Valida tipos/testes, inicia porta **5009**, executa Playwright e deixa botão `Ver IA real — rodada 2` para inspeção.
- A ficha atual produz síntese **determinística** de evidências auditáveis, não texto gerado novamente por LLM; futura evolução poderá sintetizar por OpenAI com verificação de claims, sem esconder fonte única/conflitos. Alinhar `masterId` operacional com Master confirmado antes da publicação em escala.


## Missão 11.7 — Ficha em página inteira, tradução pt-BR e unidades métricas
- Mudanças publicadas; **validação pendente no Codespaces**. Abrir `Características do produto · Ficha inteligente` agora ocupa `100dvh x 100vw`, com conteúdo largo e rolagem.
- A apresentação V2 do Evo SL aparece antes dos diagnósticos. Tradução determinística dos trechos do relatório V2, com drop/alturas em milímetros, pesos em gramas e numeração dos calçados explicitamente marcada como US. Originais e fontes continuam acessíveis na auditoria; dados comerciais intocados.
- Testes adicionados em `server/productIntelligence/technicalPresentation.test.ts`; Playwright existente verifica tela cheia, entressola traduzida e peso em gramas.
- Preview novo e isolado na porta **5010**, sem chamadas externas: `cd /workspaces/uppulse-homologacao/missao9/codigo && git fetch origin feat/uppulse-missao10-supercatalogo && git show origin/feat/uppulse-missao10-supercatalogo:scripts/mission11-7-ficha-fullscreen-ptbr.sh | bash`.
- Não usar a porta antiga 5009 para verificar o novo código. No sucesso, esperar `FICHA_TELA_CHEIA_PTBR_OK`.
- Tradução coberta para as expressões já coletadas; **não é tradução universal de texto futuro**. Não pesquisar novos produtos antes da aprovação visual.


## Ponte ChatGPT → GitHub → Codespaces (fase 1, 2026-11-17)
- Implementada **no GitHub**, ainda aguardando instalação inicial e validação no Codespaces: `scripts/uppulse_codespace_agent.py`, `scripts/uppulse_bridge_install.sh`, testes e workflow de segurança. Relatório: `docs/relatorios/UPPULSE_PONTE_GITHUB_CODESPACES_FASE1.md`.
- Issue de diagnóstico inicial criada: https://github.com/edineilemes-source/beupfree/issues/20 (título `[UPPULSE-AGENT] STATUS`). Será processada apenas após o agente estar ativo no Codespaces.
- Comando único para bootstrap: `cd /workspaces/uppulse-homologacao/missao9/codigo && git fetch origin feat/uppulse-missao10-supercatalogo && git show origin/feat/uppulse-missao10-supercatalogo:scripts/uppulse_bridge_install.sh | bash`.
- Agent V1: STATUS / VALIDAR / PREVIEW (portas 5011–5015) / PARAR PREVIEW. Não aplica patches locais nem inicia Codespace desligado. Persistência após rebuild ainda não configurada.
- **Ficha Inteligente permanece congelada**, inclusive Mission 11.7 pendente de validação. Não executar novas pesquisas Tavily/OpenAI.

## Revisão do coordenador e fonte única (2026-11-17)
- Protocolo obrigatório: `docs/PROTOCOLO_GITHUB_CODESPACES_FONTE_UNICA.md` (GitHub remoto canônico; Codespaces apenas executor de snapshot por SHA). `AGENTS.md` atualizado.
- Doctor de dependências: `scripts/uppulse_bridge_doctor.py`; instalador `scripts/uppulse_bridge_install.sh` chama o Doctor. Requisitos Python 3.9+, Node 22+ (preferência Node 24 LTS testada), GH CLI, git, npm, tar, curl, ss; Docker para preview. `gh codespace` e Codex CLI não são requisitos da ponte em execução.
- Perfis do agente: basic, unit, build, ui. Estado persistente em `.git/uppulse-bridge`; autostart após rebuild ainda **não** preparado porque falta confirmar configuração real do devcontainer.
- **Não declarar agente funcionando antes de receber resposta da Issue #20**, nem considerar resolução de persistência. Consulta/instalação manual inicial pendente.


## Plataforma operacional e lançamento UpPulse — execução de 2026-11-17
- **CÓDIGO oficial = GitHub remoto**, Codespaces só executor de commits em snapshots isolados; regra `docs/PROTOCOLO_GITHUB_CODESPACES_FONTE_UNICA.md`.
- Ponte comprovada: Issue #20 STATUS respondeu e fechou; Issue #21 testes básicos passaram no SHA cda8173c. Falhas reais: Issue #22 PREVIEW 5011 (BLOCKED), Issue #23 validação build (BLOCKED) sem causa específica no agente V1.
- Corrigidos no GitHub: diagnóstico seguro de falhas, ações DIAGNOSTICO e CATALOGO read-only, script de recuperação do agente ao abrir terminal (`scripts/uppulse_bridge_ensure.sh`), upgrade idempotente do instalador, CI `.github/workflows/uppulse-release-gate.yml`. Essas melhorias **não foram ativadas no Codespaces ainda**, pois versão anterior do agente continua na memória; requer uma atualização de instalador executada pelo operador, uma única vez.
- Etapa após atualizar agente: ChatGPT aciona DIAGNOSTICO + CATALOGO, resolve bloqueio concreto de PREVIEW/BUILD, homologa porta e gate de release. Não declarar servidor no ar antes de HTTP verificado. Reinício após abertura de terminal tem hook preparado, reconstrução completa do devcontainer segue não homologada.
- Relatório detalhado: `docs/relatorios/UPPULSE_PREPARACAO_LANCAMENTO_2026-11-17.md`. Banco histórico `uppulse_catalog` não é base pública de produção. Publicação Hostinger pendente de acesso/ambiente autorizados e validação de dados/compras; nenhuma publicação ou migração executada.
- **Ficha Inteligente segue congelada; sem novas pesquisas IA pagas.**

 
## Continuidade de prioridade — Olympikus (2026-11-17)
- Verificar pela rota `/api/admin/awin-feeds/merchant/17698/audit` ou pelo painel Curadoria → Feeds os números **por anunciante** no banco `uppulse_catalog`.
- Diagnosticar ausência/cobertura da Master e da classificação/preço/projeção. A importação de 5.167 ofertas **em staging** não equivale a publicação. Não criar filtro fixo com produtos ainda não elegíveis.
- Se a etapa de preço regular depender da migração 0014, confirmar backup/teste de restauração e autorização antes de tocar no esquema. Não executar API paga nem credenciar provisoriamente produtos sem validação.
- Relatório: `docs/relatorios/MISSAO11_OLYMPIKUS_PRODUTO_MASTER_E_LOJA_2026-11-17.md`.

 
## Curadoria V3 — prioridade de implementação (2026-11-18)
- Etapa 1 codificada e validada no CI: contrato `server/curationSources/masterPipeline.ts` e bridge `masterParserPreview.ts` usam **bibliotecas históricas**; interface integrada à Curadoria e sem novas fusões.
- Validar preview da branch canônica e endpoint `/api/admin/awin-feeds/merchant/17698/master-preview`.
- Próxima etapa: orquestrador persistente de novas lojas/feeds e worker que use `productIdentity/jobs.ts`, `operational.ts`, `catalogPersistence.ts` e projeção existente, SEM duplicar regras, SEM disparar mudanças no banco antes do gate e SEM publicar itens sem desconto comprovado.
- Relatório: `docs/relatorios/CURADORIA_V3_ETAPA1_PRESERVACAO_MASTER_2026-11-18.md`.

 
## Bloqueio operacional comprovado — Curadoria V3, 2026-11-18
- GitHub Actions validou etapa 1 (SHA `d08f2f966956ecacf415b42acd2fb5da83e3dc16`).
- Issue #56 tentou preview 5012 da versão com documentação; retornou `CATALOG_DATABASE_NOT_UNIQUELY_VERIFIED`.
- Diagnóstico read-only issue #57 confirmou `catalog_db_container=exited`: o contêiner existente `beupfree-catalog-pg17` está parado. Nenhuma intervenção foi feita no volume.
- Para homologar visualmente e consultar Master, iniciar **somente contêiner existente**, reconfirmar DB canônico e repetir `PREVIEW` de SHA remoto, sem reset/rebuild/migração. Não declarar homologado antes da confirmação.

 
## Prioridade — Curadoria V3 automática (2026-11-23)
- Implementados a análise de identidade automática por registro durante upload, relatório de ambiguidades paginado, relatório de rejeições original preservado e sua apresentação na UI. Não há acionamento de IA externa por produto.
- CI oficial agora inclui testes criados para Curadoria V3 no `test:unit`. Verificar release gate da branch a partir do commit `bb8fb55ad9ac781922ed24c79a346de50ac5fc83`.
- Implementar próximo: jobs persistentes e idempotentes por merchant/feed e estado do pipeline; worker histórico de Produto Mestre em escopo seguro; normalização/evidências; projeção pública após validação e atualização periódica de feeds. Não executar migração ou publicação prematura.
- Codespaces: issues #58/#59 ainda exigem resposta do agente; restabelecer DB preservando volume.
- Relatório: `docs/relatorios/CURADORIA_V3_TRIAGEM_AUTOMATICA_2026-11-23.md`.

 
## Próxima ação — Curadoria V3 e teste nas portas Codespaces (2026-11-23)
- Concluir ponte Codespaces e recuperar de forma não destrutiva o contêiner `beupfree-catalog-pg17` caso ainda esteja em falha; não recriar volumes.
- Validar commit imutável da etapa `bfa0ecc57e573458cdbf40dc373e2de06c1cf140` no agente restrito (GitHub Issues); executar preview 5011–5015 somente após banco verificado.
- Revisar/obter autorização de migração do journal; não executá-la nesta sessão; não ativar handlers que alteram `offers`, `product_master_memberships` ou `catalog_search_products` antes de preflight e testes.
- Continuar implementação dos adaptadores reais existentes e agendador de atualização para fechar o ciclo upload → Master → validação → loja.
- Documentação `docs/relatorios/CURADORIA_V3_WORKFLOW_PERSISTENTE_2026-11-23.md`.

 
## Próximo passo prioritário (2026-11-23) — validar Curadoria V3 no Codespaces
- Release Gate SUCCESS `45280828634`, commit `061ccd973555263f2fe75f688c143f8cc9819c9d`. Testar no Codespaces snapshot de SHA remoto com versão documental atual, sem mexer no checkout.
- Endpoint de simulação `/api/admin/awin-feeds/merchant/17698/master-shadow?limit=100` e botão Curadoria → Feeds: testar depois de restaurar banco.
- Issues de ponte #58/#59/#61/#62 abertas sem resposta na última inspeção. Código GitHub funciona, terminal Codespaces não acessível; não alegar preview no ar.
- Prosseguir com integração de handlers reais em ambiente de homologação após banco verificado e migração do journal autorizada com backup; não publicar automaticamente sem gates comerciais por oferta.
- Relatório `docs/relatorios/CURADORIA_V3_COMPARACAO_MASTER_EM_TELA_2026-11-23.md`.

## Próxima ação — Olympikus 0% (24/11/2026)
- Regra de negócio reafirmada: 0% de desconto e preço atual igual ao anterior de compatibilidade representam preço regular sem promoção; permitir comparação e indexação quando elegível.
- Código no GitHub preparado: `scripts/olympikus_regular_clone_release.py` executa backup/restauração integral antes da migração `0014` e está limitado ao clone verificado. Reinstalar agente a partir do GitHub e executar release com flag explícita somente no Codespaces, sem Hostinger. A publicação ainda não ocorreu.
- Verificar a Issue #93 e testar o catálogo/merchant facets após execução; preservar ofertas regulares sem inventar desconto. Referência: `docs/relatorios/MISSAO10_OLYMPIKUS_PRECO_REGULAR_20261124.md`.

## Entrada de parceiros AWIN multiempresa — 25/11/2026
- Integração genérica publicada no GitHub com `scripts/awin-partner-onboard.py`, `scripts/awin-partner-master.ts`, `scripts/awin-partner-versions.ts`, ponte GitHub com ação autenticada `INTEGRAR_AWIN` e testes. Relatório: `docs/relatorios/MISSAO10_PIPELINE_GENERIC_AWIN_20261125.md`.
- O usuário faz upload e Processar aceitos na Curadoria; após staging, criar Issue de proprietário `[UPPULSE-AGENT] INTEGRAR_AWIN` com corpo `{"merchant":"ID_AWIN","feedId":"ID_FEED"}`; o restante do ciclo usa verificação, backup/restauração, Master histórico, preço regular 0%, classificação, normalização e projeção no clone auditado. Não executar na produção.
- É preciso atualizar a ponte do Codespaces UMA vez para versão 1.3.6. A integração de um segundo fornecedor ainda precisa ser homologada com dados reais e testes completos; não declarar produção.
- Recusar refresh de lojista já processado sem fluxo incremental; não executar reimportação/migração às cegas.

## Próxima ação prioritária — homologar Curadoria 5013 de ponta a ponta
1. Confirmar GitHub Actions (TypeScript, Python, unit, build) e disponibilizar o novo SHA do branch canônico em snapshot isolado da 5013. Evitar reset, pull ou alteração local no Codespaces.
2. Na Curadoria (navegador), reenviar feed original Clovis AWIN 107702/98680; a interface deve executar upload, processar 2.846 aprovados, monitorar job e terminar com `COMPLETED`/`ALREADY_ONBOARDED`, sem duplicar produtos. Conferir filtro Loja e catálogo na própria porta 5013.
3. Homologar um **novo parceiro real** com `AWIN_PARTNER_CATALOG_READY` para provar caminho completo de primeiro onboarding e isolamento dos demais lojistas. Não usar Issue `INTEGRAR_AWIN` como substituto desse teste.
4. Se bloqueado, ler o motivo seguro do job. Dados de staging e backup devem ficar intactos; sem alterar produção/Hostinger.

## Homologação de Master multi-loja — próxima ação
1. Publicar versão testada na 5013 por snapshot do GitHub, sem tocar em PostgreSQL ou checkout local; acessar Curadoria → Feeds de parceiros, clicar “Verificar tênis em duas ou mais lojas”.
2. Registrar contagem de Master comprovado entre lojas, candidatos pelo matcher histórico e por GTIN, nomes e preços reais. Se 0 grupos confirmados, não apresentar candidato como oferta consolidada; planejar reconciliação revisada com provas por modelo/variante e backup antes de qualquer escrita.
3. A Ficha Inteligente permanece desativada até validação da funcionalidade. Conservar preço regular 0% como produto elegível, sem etiqueta de promoção.

## Vitrine de homologação 5013: filtros iniciais fechados
1. **Concluído:** Issue #122 confirmou HTTP 200 e profile basic na porta 5013 para o SHA `b24bb62ca5af3206236fc89f67fe9ce7281f2f70`. Abertura pública ainda requer inspeção no navegador.
2. Abrir pela aba PORTAS do Codespaces e verificar que cada grupo de filtro inicia fechado, incluindo Cor/Tamanho; clicar para expandir individualmente; validar seleções e preços/ordenação inalterados. Browser externo ainda pode exigir verificação do forwarding.
3. Se desejar aumentar timeout, titular define até 240 min em https://github.com/settings/codespaces; sugeridos 120 min e atenção a custos. **Não recriar o Codespace antigo nem automatizar keepalive**; não há confirmação de mudança de timeout no Codespace existente.

## Compilador de nomes canônicos — continuação prioritária
1. Código da V1 no branch feat/uppulse-compilador-canonico-busca-v1-20261130: dicionário de marcas/famílias e normalização candidata sem fusão do Master. TypeScript, testes unitários, build e Playwright aprovados em GitHub Actions #46522663342; snapshot 5013 ativado com HTTP 200 pelo agente (Issue #124); conferir URL pública e navegação.
2. Testar na vitrine: buscar "Nike Precision 8 Low preto tamanho 40 até R$ 350", visualizar chips de marca/cor/tamanho/preço, remover um chip e confirmar ausência de restrição textual escondida; testar consulta "Nike Precision 8" e comparação de gerações.
3. Etapa V2: avaliar nomes de produtos reais dos feeds em modo read-only/shadow, expandir vocabulário com evidência, planejar índice de conhecimento versionado e associação validada com Produto Mestre histórico. Não gravar vínculo cross-store por assinatura textual; não executar migração sem backup/autorizações.

## Continuidade — Compilador V2, auditoria shadow de nomes (30/11/2026)
- Branch independente `feat/uppulse-compilador-shadow-v2-20261130`, derivada da homologação em `8d3c07bb3bf3426ca57079128c18b42ddd6d496b`. Sem merge na branch de homologação.
- Implementado leitor incremental de CSV/CSV.GZ AWIN em modo somente leitura com resumo agregador e vocabulário V1, análise de conflitos, termos residuais e assinaturas repetidas sem indicar mesma identidade. Código em `shared/product-knowledge/shadow.ts` e `scripts/product-knowledge-shadow.ts`.
- Teste de 154 nomes Fila históricos versionados como fixture (13 foco + 141 concorrência) reforça que a biblioteca V1 não possui família Fila revisada; `KR7` não é aprovado automaticamente.
- Banco, importador, Produto Mestre, Curadoria, preços, catálogo, preview 5013 e produção não foram modificados.
- Primeiro CI do shadow foi SUCCESS em `957d283c3`; reconferir CI para SHA final antes de declarar testes completos.
- Próxima ação: análise realmente read-only de arquivo de feed no Codespaces com execução autorizada; relatório de hipóteses e revisão humana das famílias/gerações/versões; integrar com Master só depois de evidência e backup. Homologação visual da busca V1 continua pendente.
- Relatório: `docs/relatorios/MISSAO10_COMPILADOR_SHADOW_V2_20261130.md`.

### Confirmação de CI V2 — 30/11/2026
- GitHub Actions **SUCCESS**: https://github.com/edineilemes-source/beupfree/actions/runs/46527742957 no SHA `e1511ce4e124cefc2e67b7c7f57ba20631338117`, TypeScript, testes unitários completos incluindo fixture histórica Fila, leitura CSV sintética e build.
- Distribuição do conjunto histórico: 154 nomes Fila, sendo 151 UNRECOGNIZED e 3 REVIEW, sem criação de nomes canônicos ou fusão de produtos. Não extrapolar essa amostra para todas as ofertas atuais.
- Próxima dependência: avaliação read-only de feeds atuais em ambiente de homologação, ainda não realizada. PR de rascunho #125 aguarda eventual integração autorizada; não há merge.

## Compilador V2.1 — auditoria dos feeds AWIN armazenados (30/11/2026)
- O agente existente (Issue #126) confirmou o clone `beupfree-catalog-pg17-audit`: **36.366** produtos, **104.864** ofertas e **20.604** itens projetados no catálogo. Não representam auditoria de nomes.
- Nova branch de trabalho `feat/uppulse-conhecimento-auditoria-feeds-reais-20261130`, derivada da V2 `feat/uppulse-compilador-shadow-v2-20261130`. Nenhum merge nem modificação de dados.
- Implementada auditoria read-only de até 1.200 registros brutos por merchant AWIN e no máximo 12 merchants, transação READ ONLY + rollback, apenas estatísticas e termos para revisão; saída sem nomes completos.
- Agente v1.3.8 inclui Issue `[UPPULSE-AGENT] AUDITAR_NOMES` estritamente restrita a SHA na branch fixa, clone auditado porta 5436, sem comandos arbitrários; instalador suporta origem fixa para atualização única.
- GitHub Actions **SUCCESS** na execução https://github.com/edineilemes-source/beupfree/actions/runs/46530956318, commit `27f0fdd7a8828e2bd4f5255df445d353a0d3740f`: TypeScript, teste de transação, bridge allowlist, unit e build.
- **PENDENTE:** instalar versão atualizada do agente no Codespaces (v1.3.7 não compreende a nova Issue); depois emitir AUDITAR_NOMES usando SHA exato da branch de missão e ler resposta; revisar famílias por amostra, sem fusão de Master.
- Relatório: `docs/relatorios/MISSAO10_COMPILADOR_FEEDS_REAIS_SHADOW_20261130.md`.

## Status da auditoria real — issue #128 concluída (30/11/2026)
- Ponte v1.3.8 instalada pelo usuário e **AUDITAR_NOMES respondeu SUCCESS**, no SHA `5b09cad50f4ddbdd60382c937830cdf38bcf76e3`; evidência: https://github.com/edineilemes-source/beupfree/issues/128 .
- Foram inspecionados **6.000 nomes brutos AWIN armazenados** (5 lojas x 1.200): `CANDIDATE=85`, `PARTIAL=247`, `REVIEW=67`, `UNRECOGNIZED=5601`; `masterWrites=0`, `offerWrites=0`, `published=0`.
- O resultado inclui itens que não são tênis (camisas, chuteiras e kits). A taxa de 93,35% de UNRECOGNIZED **não** é uma avaliação de precisão entre tênis elegíveis.
- Nova ação recomendada: analisar apenas itens com `universe=SNEAKER_CONFIRMED`, `catalog_state=CATALOG_ELIGIBLE`, `available=true` usando projeção read-only, limites por loja, termos contextualizados por marca e testes negativos; não adicionar família automaticamente.
- Propostas para revisão: Olympikus Eros, Versa, Challenger, Marte, Jogging; demais marcas Gel, Advantage, Carina, Racer e Court. Nomes de cor/categoria não são modelos por padrão.
- Relatório atualizado: `docs/relatorios/MISSAO10_COMPILADOR_FEEDS_REAIS_SHADOW_20261130.md`.

## Decisão vigente — Vitrine multiesportes com 28 marcas selecionadas (30/11/2026)
- Operador ampliou seleção de 10 para **28 marcas**; lista completa, aliases e pistas esportivas em `shared/product-knowledge/brand-policy.ts`. `Six` não é sinônimo de `D'Six`; `On` e `361°` requerem provas de marca quando a menção é ambígua.
- A V2 do compilador utiliza as 28 marcas em branch isolada `feat/uppulse-curadoria-28-marcas-multiesportes-20261130` / PR #129. CI do código **SUCCESS** em `46543296917`, SHA `1b4d19a803a63fa7d94f4cb844fddecb23c3916b` com TypeScript, unit e build.
- Novo escopo inclui chuteiras de campo/society/futsal e calçados para basquete, quadra, padel, golfe, corrida etc. Excluir camisas, bolas, raquetes e equipamentos mesmo que sejam de marca selecionada.
- **NÃO ATIVAR BLOQUEIO de marcas** antes de medir o catálogo elegível de cada fornecedor e separar calçados de outras categorias; registro e reconhecimento não são publicação.
- Prioridade agora: auditoria READ ONLY sobre catálogo elegível por marca/loja/esporte/tamanho com distribuição de itens fora das 28; classificador multiesporte com testes de chuteira positiva e camisa negativa; desenho futuro de Curadoria de Marcas com revisão humana. Não mexer em preços, SKU, Master, importação ou Hostinger.
- Relatório: `docs/relatorios/MISSAO10_CURADORIA_28_MARCAS_MULTIESPORTES_20261130.md`. Permanecem pendentes homologação visual, integração e merge dos PRs empilhados #125 → #127 → #129.

## Continuidade vigente — Curadoria 37 marcas / 21 esportes (30/11/2026)
- Decisão final do usuário: acrescentar Oakley, Bull Terrier, Columbia, Macboot, Qix, Salomon, The North Face, Timberland e Lacoste às 28, resultando em **37 marcas**.
- Filtro de esportes **fechado** nas 21 entradas listadas em `shared/product-knowledge/sports-taxonomy.ts`; nenhum esporte ou subdivisão pode entrar na interface sem nova decisão explícita. Grafia `Tennis` preservada conforme usuário, diferente de `Esportes com Raquete`.
- Nova branch `feat/uppulse-37-marcas-21-esportes-20261130` contém política canônica, testes, filtros UI V2/legado, persistência URL, tradução das activities e facets backend/SQL sem gravação. Sem merge nem atualização de agente em Codespaces.
- Rodar e confirmar CI para SHA da implementação final; atualizar regressões legadas que pressupunham `Futebol` agregado ou `Corrida` isolada (atualizadas).
- Após CI: PR rascunho sobre #129, eventual preview isolado e auditoria READ ONLY do catálogo com cobertura por modalidade/loja/marca. Não ligar exclusão de marcas, não migrar ou excluir dados. Modelo `FOOTBALL` antigo pode não provar superfície Campo, sujeito a auditoria.
- Documentação: `docs/relatorios/MISSAO10_CURADORIA_37_MARCAS_21_ESPORTES_20261130.md`.

### Gate técnico aprovado — 37 marcas / 21 esportes (30/11/2026)
- **CI verde**: https://github.com/edineilemes-source/beupfree/actions/runs/46549026867, SHA `ea335c78d062c6733e6f671d09602107e560473c`; TypeScript, contratos, unitários e build. PR #130 em rascunho sobre #129: https://github.com/edineilemes-source/beupfree/pull/130 .
- Pendente antes de integrar ou publicar: revisão visual do filtro de 21 opções em preview; auditoria no banco para coverage por modalidade (sobretudo Campo/Society/Futsal); avaliação reversível da seleção de 37 marcas sobre produtos elegíveis. Não executar migração, merge ou publicação implicitamente.

### Próxima ação imediata: testar UI 37 marcas / 21 esportes em 5015 (2026-12-01)
- CI verde de agente/launcher/TypeScript/unit/build: https://github.com/edineilemes-source/beupfree/actions/runs/46751954618, SHA `aee41629286f17a67c53efbf8fbda71c1ba9da4d`.
- Para iniciar: no Codespaces (checkout atual preservado) executar uma vez `cd /workspaces/uppulse-homologacao/missao9/codigo && git fetch --no-tags origin feat/uppulse-37-marcas-21-esportes-20261130 && git show FETCH_HEAD:scripts/uppulse_preview_37_21_start.sh | bash`. O launcher atualiza o agente restrito e cria Issue PREVIEW na porta 5015; depois consultar GitHub Issue e abrir PORTS 5015 (não 5013).
- **Preview ainda não executado** no Codespaces nesta missão; não confundir CI com homologação em navegador. Não modificar preços, Master, Curadoria ou dados do clone. Depois de teste visual, auditoria da classificação real para Campo/Society/Futsal e marcas.

## Próxima ação prioritária — homologação consolidada (01/12/2026)
1. GitHub `homolog/uppulse-consolidado-20261201` é a fonte única do código de homologação V1 + V2/V2.1 + 37 marcas/21 esportes, com a Curadoria anterior preservada. Nenhum merge foi feito na branch operacional ou `main`.
2. Validar CI `.github/workflows/uppulse-homolog-consolidado.yml` no último SHA. Só quando SUCCESS, executar no Codespaces atual: `cd /workspaces/uppulse-homologacao/missao9/codigo && git fetch --no-tags origin homolog/uppulse-consolidado-20261201 && git show FETCH_HEAD:scripts/uppulse_homolog_activate.sh | bash`. Não troca checkout; o script checa o CI exato, realiza inventário local, testa build em snapshot isolado e substitui somente a porta 5015 após os gates.
3. Buscar Issue `AUDITAR_WORKTREE` emitida pelo agente; conferir arquivos rastreados alterados e não versionados. Preservar e avaliar cada patch antes de concluir que o Codespaces não guarda código exclusivo. Não copiar dumps, `.env`, segredos ou dados comerciais para Git.
4. Validar interface e API na 5015, confirmar 37/21, busca estruturada e catálogo real. A implementação de V2 ainda é shadow; não autoriza fusão Master nem reclassificação de feeds.
5. Backups externos criptografados do PostgreSQL/feeds e devcontainer reproduzível permanecem bloqueios para eliminar dependência operacional do Codespaces atual. Não recriar ou limpar volumes antes de verificação de restauração. Nenhuma publicação na Hostinger.


## Compilador V3 — 02/12/2026
Issue #152: usar GitHub diretamente, agente restrito para validação e preview, sem Codex manual. Primeira implementação V3 em homologação: gate esportivo 37/21, mineração de hipóteses da projeção integral, contagem separada fora da projeção, tela /compilador-v3 e exportação JSON. CI e auditoria real pendentes; biblioteca aprovada persistente, auditoria fora da projeção e precisão rotulada ainda não concluídas. Não alterar Master, ofertas, catálogo ou produção.

## V3.1 homologado; V3.2 em implementação — 02/12/2026
V3.1 CI 46924526805 e Issue #156 HTTP 200; JSON real confirmou 20604 inspecionados, 6192 elegíveis, 6180 propostas, 2005 expressões distintas, 357 em mais de uma loja (antes 263). V3.2 adiciona biblioteca versionada de 10 modelos com evidência pública do fabricante, associação exata por marca/modelo e esporte, e auditoria separada de todos os produtos fora da projeção usando campos existentes do cadastro (não feed bruto). Não publicar raw, não alterar Master/ofertas, sem migração. A biblioteca não prova equivalência de SKU. Precisão independente e ampliação da biblioteca, validação do feed bruto, CI e homologação V3.2 pendentes. Manter preview anterior até CI verde. Acionar GitHub Issues agente, não pedir comandos manuais.

## V3.2 homologado; V3.3 implementado — 02/12/2026
JSON de homologação V3.2: 20604 projeção, 6286 elegíveis, 6274 propostas, 235 registros com evidência em dez modelos; 2003 expressões, 357 multilojas. Fora da projeção 15762 examinados, 64 elegíveis, 204 excluídos, 15494 revisão (15254 BRAND_UNCERTAIN). Zero gravações comerciais; precisão independente não medida. V3.3 prioriza exclusão por tipo explícito, distingue causas de marca incerta, retira sufixo explícito de numeração BR e cores compostas reconhecidas, amplia biblioteca para 15 modelos com fontes públicas e audita todos os registros AWIN armazenados em cursor separado read-only (não somar ao cadastro). Não exporta payload bruto. CI e homologação V3.3 pendentes; não autoriza fusão, publicação ou deploy. Manter branch única, porta 5015 e clone 5436.

## V3.3 homologado; V3.4 em validação — 02/12/2026
JSON real V3.3: 104356 registros AWIN de cinco parceiros (22777 elegíveis, 61929 excluídos, 19650 revisão; 1675 com referência de fabricante), não aditivos ao cadastro. Projeção 20604: 6288 elegíveis, 6276 propostas, 322 associados a 15 modelos, 1989 expressões e 358 multilojas. Fora da projeção 15762: 66 elegíveis, 11956 excluídos, 3740 revisão. V3.4 recupera para aprendizado marca de título inequívoca apenas com expressão exata de modelo documentado; mantém conflito e marca não selecionada bloqueados. Adiciona nove modelos esportivos e duas referências de uso casual, corrige prefixos singulares, exporta agrupamentos completos de propostas e prioridades de pesquisa do feed (sem payload bruto) e contagens por parceiro. Sem alteração de produtos, ofertas ou publicação. Precisão independente não medida; integração ao pipeline permanece pendente. CI e preview V3.4 pendentes. Manter homologação isolada 5015.

## 03/12/2026 — prioridade lançamento piloto
Ver docs/relatorios/UPPULSE_LANCAMENTO_PILOTO_20261203.md. Prospecção AWIN, melhorias UX, homologação comercial, persistência externa e publicação autorizada. V3.4 CI 46931472643 e Issue #164 HTTP 200; auditoria real V3.4 ainda pendente, sem fusão de Master. Priorizar experiência e parceiros em vez de ciclos ilimitados de mineração. CI e preview desta alteração pendentes.

## 03/12/2026 — V3 comercial, integração da entrada AWIN
Base 425c39b: integra V3 à triagem e ao processamento de novos feeds pela Curadoria, mesma função pura em ambos. Interseção do gate esportivo 37/21 e elegibilidade comercial histórica, sem relaxar marca estruturada, preço regular, estoque, imagem, link ou identidade; provável/incerto em revisão. Modelo documentado gera vetor com chave de modelo (não SKU/Master), família, geração, esporte e fonte. Fila de pesquisa agrupada por frequência, persistida por feed/SHA em sidecar privado, relatório admin e resumo na UI; frequência não aprova modelos, pesquisa externa automática ainda não implementada. Não substituir matcher histórico nem renomear Master ou produtos existentes. Testes novos de admissão, regular, conflito, variantes, fila e API; CI ainda pendente. 5015 read-only, 5013 preservada. Homologar V3.4 e novo parceiro real antes da ativação operacional; precisão independente, ampliação da biblioteca e comparação de SKU pendentes. Nenhum dado, preço, oferta, migração ou deploy alterado.

## 03/12/2026 — validação final comercial V3 (incremento)
Base 2513fd6e10f5dcde69cfe80dc8d154f56f27efe8; CI anterior 47129752153/47129733168 SUCCESS. Simulação de admissão integral nos feeds AWIN armazenados: usa normalizeAwinItem e assessAwinCompilerV3 exatamente como Curadoria, feedId real do banco; conta inválidos separadamente, reconcilia totais por parceiro, preço regular e modelos documentados, fila de pesquisa. Amostra determinística de até 8 títulos distintos por parceiro/classe V3, com exportação cega de títulos e previsões separadas; sem estimativa populacional, sem rótulos independentes ainda. Não altera SQL comercial, Master, oferta, importação ou produção. Testes unitários novos e CI a verificar. Próximo gate: executar auditoria real 5015 e revisar fontes independentes; homologar novo parceiro 5013 sem fusão automática. Pesquisa externa automatizada não implementada; fila e biblioteca versionada existentes. Não declarar V3 concluído comercialmente até esses gates.

Validação independente: avaliador puro de rótulos importados por ID da amostra, exige URL HTTPS declarada para decisões conclusivas, rejeita IDs divergentes/duplicados e esportes fora da taxonomia, mostra precisão/recall de admissão, correspondência de modelo/esporte e denominadores. Sem rótulos, não calcula precisão. Não verifica fonte automaticamente nem estima precisão populacional. UI exporta resultado junto ao JSON. CI desta revisão pendente.

## 03/12/2026 — correção HTTP 504 em homologação V3
Screenshot do usuário confirma 504 no botão Auditar todo o cadastro em preview #169 (SHA 8498f9e86d97639c91bc5a2b54f7e36210ac8064). Causa provável: requisição síncrona longa após replay comercial; não há log do proxy para afirmar causa exata. Substituído por job único em memória, POST 202 imediato, GET curto para progresso, GET separado para relatório, reconexão e retomada ao atualizar página, processamento por lotes com yield, TTL 30 min após conclusão e limite de execução verificado entre lotes. Preserva a mesma auditoria integral, transação read-only, sem escrita comercial, sem truncar registros. Job não sobrevive a reinício/suspensão do Codespaces. Testes de deduplicação, progresso, retenção e falha segura. CI e homologação real da correção pendentes. Não declarar precisão ou conclusão comercial.

## 03/12/2026 — auditoria comercial integral confirmada; V3.5
JSON real recebido após correção 504 (fd4fbc8): 104356 normalizados, 25953 aptos ao staging, 66296 excluídos, 12107 revisão, 5945 regulares, 2394 documentados aptos; cinco parceiros. Projeção 20604, elegíveis 6333, propostas 6321, 509 documentados; fora 15762, elegíveis 190, revisão 2597; auditoria bruta de descoberta separada 23044 elegíveis, 18857 revisão, 2410 documentados. Não comparar estes dois critérios como se fossem iguais. 3302 expressões na fila comercial, 35230 registros (23559 aptos), amostra estratificada 164 títulos sem rótulos. Zero escritas/fusões/publicação. Pesquisa direcionada a falhas reais e prioridades: adicionadas 15 referências esportivas verificadas por páginas de fabricantes em 03/12 e 4 casuais, correção de detecção de família histórica mesmo com marca intercalada e cores estruturadas na admissão. 39 modelos esportivos, 6 casuais. Mantém gates legados, não presume admissão comercial por evidência de modelo. Casos usados para ajuste não são validação independente futura; precisão global não medida. Pesquisa externa automática não implementada. CI/preview do V3.5 pendentes. Próximo gate: homologar V3.5 e testar novo parceiro autorizado na Curadoria, sem fusão automática. Nenhuma alteração comercial.

## 03/12/2026 — auditoria real V3.5 recebida; correção V3.6
JSON V3.5 real após preview #173: 104356 normalizados, zero inválidos; 25955 aptos (+2), 66548 excluídos (+252), 11853 revisão (-254), 5958 regulares (+13), 3380 documentados (+986); 3260 expressões comerciais (-42), 33977 registros desconhecidos, 22575 aptos na fila. Projeção 20604/6372 elegíveis/6360 propostas/651 documentados; fora 15762/237 elegíveis/190 documentados. 167 títulos de validação sem rótulos independentes. Zero gravações/fusão/publicação. Regressão observada: V3.4 agrupava Fila Racer Carbon 3 em 131 registros; V3.5 registra 30 documentados e 101 na expressão Fila Racer 3, além de 12 Racer 3 Tri e 7 Racer 3 Tri Bianco. Fabricante confirma Carbon como parte do modelo (https://www.fila.com.br/lancamento-fila-racer-carbon-3), e TRI variante distinta (https://www.fila.com.br/fila-ironman-brasil). Causa provável comprovada por teste sintético: remoção global de cada palavra do campo cor. V3.6 restringe remoção de cor estruturada ao sufixo completo, preserva modelo documentado exato antes de remover tamanho ou cor e mantém variantes. Testes adicionados no compilador e na admissão AWIN. Não amplia automaticamente biblioteca nem altera gates comerciais; CI e homologação do ajuste pendentes. Próxima etapa de lançamento: validação independente e parceiro real via Curadoria autorizada 5013; não exigir resolver todas as 3260 expressões antes de iniciar teste comercial em clone. Pesquisa externa automática ainda pendente; nenhuma publicação em produção.

## 03/12/2026 — revisão dirigida antes da liberação V3.6
Pesquisa externa em fontes oficiais, seleção dirigida da amostra V3.5 (167 títulos, sem avaliação representativa; não cega nem independente do desenvolvimento após uso como regressão). Questar 3 (admitido, corrida confirmada; academia adicional não confirmada) https://www.adidas.com/us/questar-3-running-shoes/ID6320.html; Neo Vista 2 (admitido, corrida confirmada) https://www.mizuno.com.br/tenis-de-corrida-mizuno-neo-vista-2-102328001-009/p; Court Slide 4 (revisão, tênis de quadra comprovado) https://www.asics.com/pt/en-pt/court-slide-4/p/1041A483-401.html; Game Court 2 (revisão, tênis de quadra comprovado) https://www.adidas.com/us/gamecourt-2-tennis-shoes/KI0780.html; Air Max AP (admitido incorretamente como corrida, fabricante lista no lifestyle) https://www.nike.com/ph/w/nike-air-max-lifestyle-13jrmz7yfbz98pddzstp2; Grand Court Base 2.0 (excluído, casual confirmado) https://www.adidas.com.br/tenis-grand-court-base-2.0/IV1970.html; Carina (um em revisão e um excluído, linha casual) https://br.puma.com/colecoes/lifestyle/carina. Referências de família sem verificação da geração específica: 327 V1 e 574 V2 da New Balance, The Roger Advantage 2 da On, agora REVIEW conservador, não exclusão definitiva. Não medir precisão comercial com título isolado, não supor que revisão de calçado esportivo é erro comercial (outros gates). Incorporadas seis identidades esportivas (incluindo Challenger 6 e Revolution 8 fora dos casos dirigidos), três exclusões exatas, três expressões em revisão por família. 45 modelos esportivos, 9 casuais. Casos agora regressões, não amostra independente para V3.6. Sem escrita no banco. CI anterior 47143109245 e 47143122031 SUCCESS para 287089ad; CI do novo commit pendente. A pesquisa externa automática permanece não implementada; não liberar produção. Priorizar teste de parceiro real após preview consolidado.

## 03/12/2026 — preparação da entrada de novo parceiro e aprendizagem contínua
V3.6 SHA 006d399cb83fb4e0271235e8c3338ae6c1094218 CI 47143619017 SUCCESS. Stop #174 ainda sem resposta; não enviar PREVIEW concorrente. Próximo incremento mantém versão do compilador, adiciona descoberta automática gratuita de fontes: links diretos AWIN em domínios oficiais explicitamente selecionados (10 marcas), consulta de pesquisa direcionada, deduplicação e limite de 3 links por expressão, sem parâmetros ou fragmentos; cada pista continua AWAITING_SOURCE_REVIEW, não é evidência confirmada. Mesma coleta na Curadoria e auditoria integral. Relatório privado recebe sufixo de versão do compilador e do esquema de pesquisa para impedir leitura de relatório obsoleto do mesmo feed; preserva arquivos antigos. Interface administrativa mostra links e pesquisa. Nenhuma chamada externa, nenhum custo de API, nenhuma alteração de Ficha Inteligente, banco ou publicação. A busca externa automatizada e aprovação de conhecimento continuam pendentes; não confundir descoberta de pistas com pesquisa validada. CI pendente. Para piloto comercial, homologar arquivo original de parceiro AWIN autorizado não cadastrado na Curadoria 5013; confirmar clone, autorização e job completo, preservar outras lojas. Não criar missão por parceiro nem exigir conclusão de 3260 expressões.

## 07/12/2026 — política de lançamento: identidade não bloqueia oferta válida
Por decisão do proprietário, publicar calçados esportivos elegíveis com nome original do lojista quando não houver identidade canônica comprovada. Aceitar cards separados em vez de fusão incerta; preservar identidade externa, marca selecionada, esporte comprovado, preço, estoque, imagem, link e exclusões casual/não calçado. V3 comercial-2 deixa de exigir proposta de nome; SOURCE_NAME_ONLY distingue casos. Não substituir automaticamente Master, não usar similaridade de palavras como prova. O catálogo existente já usa productName da origem, metadado displayName é diagnóstico; reconciliação visual e comportamento do matcher histórico ainda precisam ser homologados.
Novo monitor AWIN opt-in, independente do processo web, CLI --watch ou execução unitária por cron, lista oficial de feeds (https://help.awin.com/developers/docs/downloading-a-list-of-your-product-feeds), somente comerciantes autorizados em allowlist, BR/active/Awin. Segredo AWIN_DATAFEED_KEY (diferente da API de publisher), AWIN_PUBLISHER_ID, UPPULSE_AWIN_MONITOR_ENABLED=true, UPPULSE_AWIN_MONITOR_MERCHANTS (IDs separados por vírgula), UPPULSE_AWIN_MONITOR_DIRECTORY (diretório absoluto privado fora do Git, permissão 0700), UPPULSE_AWIN_MONITOR_MINUTES=120. npm run awin:monitor -- --watch. Máximo 3 feeds por ciclo, download streaming, limites de bytes, SHA256, conferência de quantidade e origem, auditoria V3, manifest privado, não baixar quando timestamp/contagem/versão iguais e arquivo existe. Sem URLs secretas em relatório. Bloqueia feed inválido, preserva anterior, nenhuma desativação por ausência. Arquivos completos podem ser muito grandes: limite 1GiB comprimido/4GiB descompactado, 2M linhas; reserva e retenção de disco ainda precisam de política. Não é sincronização comercial completa; downloads ficam AUDITED_PENDING_RECONCILIATION, nenhum DB write. Sem webhook público: polling é apropriado para lista AWIN. Próximos gates: download real Dafiti (três feeds), reconciliação incremental transacional incluindo indisponíveis e projeção, Studio Z, PostgreSQL persistente, worker privado em produção, backup e smoke tests. Não ativar produção nem executar códigos de banco antes desses gates. CI pendente.

## 07/12/2026 — atualização incremental e produção: próxima etapa
CI 47944944227/47944955394 SUCCESS para ebaeef2996d1d475c4aebf402f05412eed5e836e. Monitor acquisition-only aprovado em testes simulados, não em rede AWIN. Nova etapa: planAwinRefresh, comparação por identidade externa do feed completo contra raw histórico da mesma fonte em transação REPEATABLE READ READ ONLY, verifica SHA256, quantidade, merchant/feed, versão, duplicidades, classifica alterações comerciais, metadados, novas ofertas, identidade alterada e ausência. Não afirma correspondência às chaves reais persistidas; plano somente leitura, nenhuma desativação, sem merge. CLI npm run awin:refresh:plan -- --read-only --merchant=17697 --feed=53075. Build de workers separado em dist/workers para execução sem tsx em produção. CI pendente. Hostinger Business/Cloud: Node cron UTC até 30 min, sem worker sempre ativo e sem PostgreSQL nativo; usar banco PostgreSQL gerenciado separado e ciclos limitados de processamento. Se o volume real não couber em cron, avaliar VPS sem contratar automaticamente. Fontes: https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/ e https://www.hostinger.com/support/which-databases-and-data-tools-are-supported-at-hostinger/. Próximo gate: download real no Codespace com segredo AWIN, plano Dafiti por feed, confrontar chaves históricas persistidas antes de writes, atualização transacional e teste Studio Z. Nenhuma publicação comercial ainda. Issue #174 continua sem resposta.

## 07/12/2026 — pacote de produção protegido
Plano incremental SHA 4d416dcde6fdedf3cbfe8511ccefa4f4b3d5b303 CI 47945994038 SUCCESS (TypeScript, regressões, unit, build); apenas auditoria. Novo flag UPPULSE_PRODUCTION_RELEASE=true bloqueia rotas internas antes dos routers, exige ambiente operacional explícito e usuários separados, evita logging de corpo e erro interno; leitura pública lista/contagem/facetas/detalhe/clique restringe marcas, modalidades, frescor de 3 dias, estoque, preços coerentes e link HTTPS. Build inclui workers; docs/public/PRODUCTION-RELEASE.md registra configuração e gates. CI pendente. Não implica catálogo pronto, autorização de deploy, reconciliação transacional ou acesso Hostinger. Issue #174 continua sem resposta. Confirmar permissões reais do banco, teste de segurança e dados atualizados antes de produção.

## 07/12/2026 — homologação real AWIN
Issue #175 confirmou preview 5015 HTTP 200 para b094db21da0e7ca3de4958f4867d4e2d4a94870f; CI 47946449293/47946461144 SUCCESS. Issue #176 solicitou contagem somente leitura. Ponte 1.4.1 acrescenta AUDITAR_FEEDS_AWIN: somente SHA completo da homologação e merchant numérico, chave AWIN_DATAFEED_KEY local ou ~/.config/uppulse/awin-datafeed.key (arquivo regular privado), publisher 3047653, somente clone auditado, até três downloads por ciclo, arquivo privado, sem banco/gravação comercial/URLs ou credenciais em Issue. Precisa atualizar a ponte residente uma vez e cadastrar chave de datafeed em ambiente privado; não reenviar chave pelo chat. CI pendente. Monitor atual audita, ainda não reconcilia banco. Nenhum deploy ou ativação de catálogo.

## 08/12/2026 — preparação em paralelo à coleta real
Ponte 1.4.1 homologada CI 47948978264/47948987334 SUCCESS, instalada pelo proprietário. Issue #177 bloqueou por chave inválida; chave corrigida localmente, #178 aceita pelo agente, resultado ainda não confirmado. Endpoint/lista conferidos com documentação oficial AWIN atualizada 04/11/2026. Nova auditoria histórica integrada ao plano incremental READ ONLY: confronta raw por feed com variante (dois identificadores externos, provider e merchant), oferta ligada ao mesmo produto e evidência do mesmo feed; informa candidatos exatos, ausências e ambiguidades. Não prova novas chaves nem autoriza escrita. Workflow separado de segurança npm audit --omit=dev --audit-level=high para identificar vulnerabilidades de runtime antes de produção, não altera dependências. CI pendente. Não reiniciar ponte ou enviar segunda coleta concorrente. Próximo: resultado #178, reconciliação com feed real, correções dirigidas de dependências e transação comercial homologada.

## 08/12/2026 — primeira descoberta real AWIN confirmada
Issue #178: lista real autenticada retornou Dafiti 53075=328686, 53089=212317, 53091=154665 (695668 linhas); três downloads/auditorias bloqueados, nenhum write. Motivo antigo não detalhado; sem presumir causa. Revisão do monitor: construir URL completa no formato fornecido pelo proprietário (pt, todas colunas, CSV vírgula, gzip), preservar escopo de feed e autenticação, sem redirects; registrar reason com enum seguro no last-run.json privado (HTTP, rede, redirect, gzip, contagem, origem, validação e disco). Bridge 1.4.1 continua compatível, mas resume apenas estado, não reason; se falhar novamente consultar relatório privado sem expor chave. CI pendente; repetir somente após aprovação. Não alterar política de zero inválidos sem evidência real. Não publicar ainda.

## 08/12/2026 — segurança e segunda coleta
CI correção 9b89a4b1187ca3a526e78649cc3bbff02db17319 aprovado 48179391291/48179403566. Issue #179 coleta real aceita, resultado ainda pendente. Segurança isolada: 48180146915 correções compatíveis passaram TS/unit/política/build, reduziram 11 para 5 vulnerabilidades runtime (0 críticas, 3 altas, 2 moderadas); 48180917600 atualização dirigida Drizzle 0.45.4/Zod 4.6.7/Express 4.22.3 encontrou 3 chamadas z.record incompatíveis, corrigidas na branch security SHA c37d6058fe38ec9bf98fca7b44adb067801f5119, run 48181235148 em curso. Nenhum merge da segurança. Ponte proposta 1.4.2: DIAGNOSTICAR_FEEDS_AWIN lê último relatório privado e retorna contagens/enum de falha; PLANEJAR_ATUALIZACAO_AWIN exige SHA completo da homologação, IDs numéricos, clone verificado, PGOPTIONS read-only + transação read-only, snapshot auditado, saída agregada validada; sem novo download nem alteração comercial. CI pendente; NÃO instalar enquanto #179 estiver em curso. Não alterar a porta 5015 nem a chave local. Próximos gates: resultado real, teste diagnóstico/plano, atualização transacional e segurança aprovada.

## 08/12/2026 — aquisição real AWIN aprovada e segurança consolidada
Issue #179 AUDIT_COMPLETE: Dafiti 53075 328686, 53089 212317, 53091 154665; total 695668 registros baixados e auditados, arquivos privados, sem gravação comercial. Segurança isolada 48181235148 SUCCESS: npm audit --omit=dev retorna 0 vulnerabilidades; TS, unit, política pública e build aprovados. Consolidando manifesto com 6 dependências diretas ajustadas, 24 entradas de lock revisadas e 3 chamadas z.record compatíveis com Zod 4. Auditoria completa incluindo dev ainda apontava 7 (6 moderadas, 1 alta); não confundir com runtime. CI da consolidação pendente; verificar npm ci e auditoria de runtime antes de considerar release. Não alterar dependências residentes do Codespace enquanto a porta 5015 está ativa. Ponte 1.4.2 requer instalação explícita após CI; planejamento read-only antes de transações. Nenhuma publicação.

## 08/12/2026 — ponte 1.4.2 instalada, planos na fila
CI consolidado 6dfadedef51750e8b4773c5607ca40bd7a9ef735: 48181714632/48181723841 SUCCESS, segurança de produção 48181714885 SUCCESS. Proprietário confirmou BRIDGE_PREFLIGHT_READY e novas ações instaladas; #182 infantil aceito, #181 masculino e #180 feminino aguardam agente. Todos os planos usam SHA d099bd456c06643dfdd44021baa5c0874929e9de (anterior à atualização de dependências, compatível com node_modules residente). Acrescentado teste CI isolado PostgreSQL 17 com tabelas temporárias sintéticas, escopo fixo e transação READ ONLY, para confrontar casos reais de SQL (identificadores de outra loja/feed, ausência, ambiguidade, evidência duplicada). CI pendente. Não altera DB de homologação, não autoriza escrita comercial. Hook postStart após rebuild segue não verificado.

## 08/12/2026 — primeiros planos reais aprovados
#182 infantil: baseline 21626, novos elegíveis 4587, alterações comerciais 25, metadados 459, identidade revisão 204, ausentes 13981; #181 masculino baseline 32765, novos elegíveis 11866, alterações comerciais 39, metadados 2073, identidade revisão 245, ausentes 20755; cadeias históricas exatas 54391/54391, zero ambiguidades. #180 feminino em execução. CI 38b36293a64a20f4ce9c3db26ab19ebdd524b822 48182695245/48182695210/48182705851 SUCCESS, inclusive PostgreSQL 17 real sintético. Novo plano merchant-wide presença Dafiti: exige os três feeds exatos, ciclo completo privado de até 24h, manifesto, SHA, contagens e escopo de banco, transação READ ONLY; compara par AWIN ID+SKU e separa mesma seção, mudança de seção, múltiplas, conflito, identidade insuficiente e ausência em todos. Ainda não autoriza desativação; não afirma indisponibilidade global. CLI npm run awin:presence:plan -- --read-only --merchant=17697; build worker incluído. CI pendente; ação de ponte ainda não implementada, não pedir nova instalação até agrupar próximos gates. Não alterar DB/preview.

## 08/12/2026 — três planos completos e preflight comercial individual
#180 feminino aprovado: baseline 20.577, elegíveis novos 6.767, comerciais 16, metadados 1.037, revisão 51, ausentes 12.473. Total três feeds 695.668 linhas, 23.220 elegíveis novos, 80 comerciais, 3.569 metadados, 500 revisões, 47.209 ausências por feed, 74.968/74.968 cadeias históricas exatas. Zero writes. Presença merchant-wide falhou TS em cc34b71/05a2918, corrigida em fcdabaa, CI 48185135300 SUCCESS (TS, unit, regressão, build). Preflight comercial individual b055a26/f8ac17e: compara preço anterior com oferta/evidência persistidas, exige unicidade do par em todo lojista, variante/oferta/evidência e feed exato, BRL, preço em centavos, disponibilidade, distingue mudança efetiva de preço e outras alterações. Teste sintético PG17 ampliado, CI ainda pendente, não executado com dados reais. Ponte 1.4.2 residente ainda não expõe preflight nem presença conjunta; agrupar na próxima atualização, não reinstalar agora. Próximo: confirmar CI, testar ambos em clone somente leitura, implementar transação de atualização e reprojeção com rollback, sem COMMIT não autorizado; não tratar 80 candidatos como 80 preços alterados. Relatório docs/relatorios/UPPULSE_AWIN_INCREMENTAL_PREFLIGHT_2026-12-08.md. Não tocar em produção, porta 5015, Ficha Inteligente ou catálogo existente.

## 08/12/2026 — pacote único de leitura real, ponte 1.4.3
CI 0f37de87 aprovado 48185703826/48185711841, fixture PG17 48185703828 SUCCESS. Ponte proposta 1.4.3 reúne PLANEJAR_PRESENCA_AWIN (Dafiti piloto, três feeds exatos, SHA de homologação, clone verificado, PGOPTIONS read-only) e exposição agregada de commercialPreflight no PLANEJAR_ATUALIZACAO_AWIN existente; valida partições, escopo, proíbe parâmetros shell, não expõe IDs/segredos, não autoriza writes. Compatibilidade retroativa do resumo para snapshots antigos. CI pendente; instalação residente ainda não efetuada. A próxima instalação única será após CI e permitirá medir presença e preflight real sem repetir download se ciclo privado ainda válido. Dependências residentes podem divergir da homologação; não atualizar automaticamente nem contornar validação. Nenhuma ação de escrita nova; transação e projeção continuam pendentes.

## 08/12/2026 — primeira transação experimental de preço com rollback
Ponte 1.4.3 e07a7d65 CI 48186485397/48186495333 SUCCESS; ainda não instalada. Novo módulo refreshPriceRehearsal executa transação SERIALIZABLE somente em tabelas temporárias do PostgreSQL CI fixture (banco/usuário/versão/namespace verificados), revalida preflight, oferta/evidência/projeção, restringe uma oferta por produto/lojista, atualiza as três estruturas e sempre ROLLBACK. Teste preço regular, promoção, falha injetada e rejeição multi-oferta, comparação de snapshots antes/depois. CI pendente. Não altera dados reais, raw histórico, estoque, frescor, múltiplas variantes, classificação ou publicação; não é aplicador de produção. Próximo gate: CI, instalação única 1.4.3 para presença/preflight real, ampliar transação para grupos multi-oferta usando regra de representante existente e persistir raw/projeção em conjunto. Nunca COMMIT não autorizado.

## 08/12/2026 — ensaio multi-oferta e escolha representativa
CI 0f33572 aprovado (48188048829 PG17, 48188048936/48188059316 consolidação). Ensaio ampliado para múltiplas ofertas/variantes de um produto no mesmo lojista/provedor, reaproveita chooseRepresentativeOffer por tipo genérico, exige cadeia e evidência única de todas as ofertas do grupo e projeção anterior consistente. Testa troca de representante por preço, promoção de oferta não representante, bloqueio de evidência incompleta e rollback. Não modifica estoque/membership/raw/frescor nem habilita COMMIT ou DB real; CI pendente. Ponte 1.4.3 aprovada e ainda não instalada; próxima ação operacional real exige instalação única para presença e preflight, não repetir coleta se ciclo válido. Sem alteração da porta 5015 ou produção.

## 08/12/2026 — instalação 1.4.3 e trilha raw de preço
Usuário confirmou BRIDGE_PREFLIGHT_READY e UPPULSE_BRIDGE_READY com PLANEJAR_PRESENCA_AWIN. CI 59af3e1 aprovado (48189375371/48189382133 consolidação e 48189375384 PostgreSQL 17). Issues #183 presença; #184 feminino; #185 masculino; #186 infantil, primeira aceitação registrada, resultados ainda pendentes no momento deste commit. Novo contrato puro refreshPriceSource vincula replay ao hash de identidade/conteúdo efetivamente armazenado, exige fingerprint de todos os campos não-preço, permite somente campos de preço e timestamp literal, rejeita baseline alterada ou payload reconstruído divergente. Não escreve, não expõe payload no relatório e não modifica versão da ponte. A comparação usa hashes reais do raw quando disponíveis. Testes CI pendentes. Próximo: receber homologação real, ligar replay à transação com rollback e validar integridade do grupo e frescor; sem publicar/alterar DB.

## 08/12/2026 — homologação real completa e ensaio raw transacional
Ponte 1.4.3 instalada. Issues #183–186 SUCCESS somente leitura, 695.668 linhas, 74.968 cadeias históricas exatas, 23.220 novos elegíveis (variantes), 80/80 preços aprovados no preflight anterior (16/39/25). Presença conjunta: 27.759 mesmo feed, 0 outros/múltiplos, 1.711 conflitos de identificadores, 45.498 ausências em todos; zero writes/publicações/desativações. CI 8f50e4f aprovado (48190314749/48190322937; PG17 48190314635). Ensaio CI passa a incluir raw_payload/content_hash na mesma transação, valida preço reconstruído e identidade, rollback de quatro tabelas inclusive falha e stale hash. CLI de preflight passa a exigir replay raw validado para readyPriceChange, sem alteração de ponte ou formato do relatório: 80 anteriores não equivalem a 80 candidatos aprovados neste gate mais estrito. CI pendente. Não reaplicar no clone, não mudar estoque/validade/frescor ou publicação. Próximo: CI, repetir preflight estrito nos três feeds ainda válidos (sem nova coleta), depois gate transacional de lote e frescor. Não desativar ausentes.

## 08/12/2026 — execução comercial objetiva
CI a84a45f aprovado. #188–189 validaram 64 preços com hash; #187 restante em execução ao iniciar. Novo modo CLI de lote --rehearse-audited-clone ou --apply-to-audited-clone, contagem explícita, clone fingerprint e usuário verificados, ciclo recente, SHA/contagem do feed, advisory lock, transação serializable única por feed, raw/evidência/oferta/projeção e rollback integral. Não autoriza por si só execução real; exige backup/restauração e executor restrito ainda a integrar. Nenhum COMMIT executado. Não atualizar timestamps de oferta não verificada nem desativar ausentes. Próximo: CI e wrapper operacional com backup; confirmar catálogo/preview #190–191. Não usar fluxo onboarding para lojista existente.

## 08/12/2026 — pacote operacional de preço em lote, ponte 1.4.4 proposta
Acionamento fechado ATUALIZAR_PRECOS_AWIN_CLONE: SHA, lojista, até 3 feeds/contagens explícitas, confirmação de clone. Backup completo/restauração verificada usando helper existente, lock compartilhado com onboarding, execução serializable por feed, parada se falhar, relatório parcial explícito, contagens e projeção de outras lojas preservadas. A projeção histórica é alimentada por ofertas staging paused/active=false; preservar esse estado (não ativar nem pausar) e exigir par coerente. Nenhum COMMIT foi executado; CI pendente, ponte 1.4.4 ainda não instalada. O instalador deverá ser executado somente depois de encerrar as tarefas atuais e confirmar CI. Não é sincronização completa: inclusão/estoque/produção continuam pendentes. Sem novos refinamentos do compilador.

## 08/12/2026 — regra do proprietário: site continuamente disponível
Separação obrigatória do processo web de coleta/curadoria e publicação. Ponte 1.4.5: fila independente para preview 5015 read-only e diagnóstico, tarefas comerciais serializadas; claim persistido com lock, fetch por ref, nenhuma mudança da 5013. Lote de preço: leitura/validação de TODOS os feeds em transação somente leitura; depois uma única transação SERIALIZABLE que revalida hashes/cadeias e atualiza somente candidatos; falha em qualquer feed reverte o lote inteiro. Sem reiniciar web, sem reconstruir catálogo, sem desativação por ausência. #192 já executa versão 1.4.4 por feed, não interromper; #196 aguardava fila antiga. Banco recuperado #195 (36.366 produtos, 104.864 ofertas, 20.604 registros catálogo). CI e instalação 1.4.5 pendentes; não afirmar teste de disponibilidade real, nem atualização incremental completa de estoque/novos produtos. Produção: worker fora do web, transações curtas, backup periódico independente com restauração verificada, observabilidade; não exigir dump completo a cada ciclo normal após homologar recuperação.

## 08/12/2026 — arquitetura permanente de produção
Decisão do proprietário: processo incremental automático, pré-produção com banco separado e validação, promoção transacional ao banco produtivo online, manutenção excepcional anunciada. Ver docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md. CI 6c9e0ec aprovado; #192 zero writes por PRICE_CLONE_COMMERCIAL_GATE, #196 HTTP 200. Novo estágio PRICE_ONLY em DB dedicado, hash e quarentena, sem produção; SQL não aplicado, DB ainda não provisionado. Teste concorrente sintético/CI pendente. Não instalar ponte nem reiniciar site nesta etapa. Próximos: banco pré-produção/espelho versionado, publicador idempotente destino isolado, novos produtos e estoque, infraestrutura permanente e smoke contínuo.

## 08/12/2026 — vitrine comercial sem controles de teste
Solicitação do proprietário: retirar faixa HOMOLOGAÇÃO 5015 e botão TESTE COMPLETO da página inicial. Mantida política 37/21, filtros, rotas internas DEV /homologacao, /compilador-v2 e /compilador-v3; não apagar testes. CI do commit f0e5e23 aprovado (48198859125 e 48198864142); pré-produção dedicada ainda não provisionada. #192 confirmou 0 alterações comerciais, #196 HTTP 200 no snapshot 4ffafad. Nova interface ainda não aplicada ao preview; não interromper web para ingestão. Prioridade de entrega: sincronização real Dafiti e vitrine sem elementos técnicos.
