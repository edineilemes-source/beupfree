# UpPulse — estado operacional canônico (Missão 10.1)
Atualizado: 2026-11-10. **Este documento substitui referências operacionais antigas em .ai/PROJECT_STATE.md; nunca substitui evidências reais.**

## Regra de retomada
Antes de propor execução: ler `AGENTS.md`, este arquivo, `.ai/PROJECT_STATE.md`, `.ai/NEXT_ACTION.md`, `docs/missao10-postgres.md`, os arquivos do módulo afetado e o histórico Git da branch. Se houver divergência, conferir por consultas read-only e registrar a correção. Não adivinhar host, porta, branch, estado de migração ou homologação.

## Código e ambiente
- Repositório: `edineilemes-source/beupfree`; branch da Missão 10: `feat/uppulse-missao10-supercatalogo`. Pasta de trabalho observada: `/workspaces/uppulse-homologacao/missao9/codigo`. A nomenclatura da pasta não define a missão ativa.
- As referências antigas a `codespace-working`, `/workspaces/beupfree` e a missões de setembro são **históricas**; não tratá-las como estado operacional atual sem confirmação.
- Stack: React/TS/Vite, Express/TS, Drizzle, PostgreSQL. Domínio multi-marketplace: Produto ≠ Oferta.
- Verificar branch e commit efetivos com `git branch --show-current && git rev-parse --short HEAD && git status --short`. Não fazer reset, merge, push forçado ou deploy.
- Testes já informados pelo operador: `npm run check` e `npm run test:mission10` passaram (14 testes) antes desta consolidação. Não afirmar execução de testes novos sem evidência.

## Banco de dados — CONFIRMADO em 2026-11-10 por SQL read-only
- Contêiner Docker: `beupfree-catalog-pg17`; imagem `postgres:17-alpine`; porta do host `127.0.0.1:5435` → 5432 no contêiner.
- Banco: `uppulse_catalog`; volume persistente `beupfree-catalog-pg17-data`.
- Contagens exatas: `public.products=32707`, `public.offers=96851`, `public.catalog_search_products=16945`; tamanho observado ~1112 MB.
- `products.id` é varchar; validar conteúdo e restrições reais antes de aplicar FK/migração. `product_intelligence_cache` **foi criada com sucesso em 2026-11-10**, por migração aditiva autorizada, com 0 linhas iniciais; índices `product_intelligence_cache_pkey`, `idx_m10_cache_master`, `idx_m10_cache_expiration`. Confirmado por SQL após COMMIT.
- `beupfree-recovery-postgres` (5434) estava ativo mas seu banco `postgres` não tinha tabelas de usuário; não é a referência do catálogo. Instâncias históricas `beupfree-postgres` (5433) e bases das Missões 7/8 não são fontes de verdade.
- Se o Codespace reiniciar, o contêiner 5435 pode estar parado. Inspecionar `docker ps -a` e o volume antes de iniciar **o contêiner existente**; jamais recriar/remover volumes.
- Credenciais **não** ficam no Git. O terminal da Missão 10 não tinha `DATABASE_URL`; não copiar `.env` antigo nem usar senha da Missão 8. Para leitura no contêiner, usar `docker exec -i beupfree-catalog-pg17 sh -c 'psql -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-postgres}" -X -v ON_ERROR_STOP=1'`.
- Backup pré-migração: **arquivo de 109 MB confirmado e índice legível por pg_restore -l em 2026-11-10; restauração completa ainda não testada**. A PK de products.id foi confirmada e o maior ID mede 36 caracteres (nenhum acima de 36). Relatório: docs/relatorios/MISSAO10_2_PREFLIGHT_2026-11-10.md. Não rodar `db:push`, migrações ou testes mutáveis antes de verificar backup e autorização.

## Produto e catálogo
- Missão 9 consolidou código/banco e o operador relatou agrupamentos reais funcionando na interface antes do recesso. Esse funcionamento é **relato histórico**, não homologação reproduzida nesta sessão.
- Catálogo de 16945 registros da projeção inclui elegíveis Dafiti/FutFanatics; Mercado Livre DEMO não deve ser confundido com catálogo operacional.
- Preservar Product Identity Master, variantes, ofertas, filtros, organizador e UX existentes. Confirmar layout aprovado pelos arquivos e screenshots do projeto antes de alterar.

## Missão 10 — inteligência de produtos
- Implementado: `server/productIntelligence/superCatalog.ts` (identidade, SuperHash e conflitos), `research.ts` (orquestração), `liveProvider.ts` (Tavily/OpenAI), `fileCache.ts` (cache persistente local), `postgresCache.ts` (adaptador SQL), testes relacionados e migração aditiva `migrations/mission10_product_intelligence_cache.sql`.
- Smoke real já informado: Adidas Adizero Adios Pro 4, resultado ENRICHED; segunda execução reutilizou cache local, sem novas chamadas pagas. Resultados de evidências podem divergir; não fundir Master IDs automaticamente.
- `scripts/mission10-first-research.ts` usa **cache em arquivo** e identidade piloto; NÃO está integrado ao PostgreSQL. Adaptador PG testado com executor simulado, não contra banco real. A migração foi aplicada em 2026-11-10; o adaptador PostgreSQL ainda não foi homologado com escrita/leitura real.
- Credenciais de API somente em ambiente seguro. Custos, limites, concorrência e TTL ainda exigem controle antes de pesquisa em escala. Não disparar pesquisa paga automaticamente.
- Documentos: `docs/missao10-research.md` e `docs/missao10-postgres.md`.

## Infraestrutura e publicação
- Codespaces + Docker local para homologação; Hostinger/produção e gates de publicação **não autorizados** por esta missão.
- Portas e volumes são fatos ambientais sujeitos a reinicialização; reconfirmar sem vasculhar bancos históricos indiscriminadamente.
- Não publicar segredos, dumps, relatórios contendo URLs com credenciais ou dados pessoais.

## Próxima ação e critérios de encerramento
1. Preservar este estado no GitHub e manter `.ai/` sincronizado; relatório da Missão 10.1 em `docs/relatorios/`.
2. Backup de 109 MB com índice legível; restauração completa não testada. Migração aditiva já executada e validada.
3. Homologar adaptador PG com produto Master real e dados sintéticos, sem API paga; limpar somente registros de teste mediante plano seguro.
4. Concluir integração de IA com orçamento, cache, evidências e UI testados; não chamar de concluída antes disso.

## Contrato permanente de continuidade
- Cada missão deve atualizar: branch/commit, alterações, testes **realmente** executados, versão do esquema, instância/banco/porta, contagens de referência quando verificadas, infraestrutura, layout, APIs/custos, decisões, riscos e próximo passo.
- Separar **CONFIRMADO**, **RELATADO**, **IMPLEMENTADO MAS NÃO HOMOLOGADO** e **PENDENTE**. Usar data e evidência; nunca transformar intenção em fato.
- Relatório versionado no GitHub, não exigir que o usuário copie logs para o chat. Em falha de validação, registrar bloqueio e não declarar missão concluída.


## Atualização — Missão 10.5, 2026-11-10 (posterior ao estado acima)
- **HOMOLOGADO no terminal normal do Codespaces:** `node --import tsx scripts/mission10-postgres-integration.ts` retornou `MISSÃO 10.5: integração PostgreSQL aprovada e registro sintético ausente após ROLLBACK`, com `DATABASE_URL` temporária apontando para o banco existente `uppulse_catalog` em `127.0.0.1:5435`. A evidência é o resultado fornecido pelo operador; o teste foi preparado para usar IDs reais e dados sintéticos sob transação.
- **IMPLEMENTADO LOCALMENTE, NÃO VERSIONADO:** `server/productIntelligence/postgresResearch.ts`, alterações em `postgresCache.ts` e `postgresCache.test.ts`, e `scripts/mission10-postgres-integration.ts`. O piloto em arquivo permanece. O código não foi publicado; não interpretar a publicação desta documentação como deploy ou integração ativa em produção.
- **TESTES DO CODEX:** `npm run check`, `npm run test:mission10` e testes direcionados do adaptador passaram; conexão TCP falhou apenas no sandbox. A homologação PostgreSQL ocorreu posteriormente no terminal normal.
- **PENDENTE:** revisão e autorização para commit/push do código, integração ao consumidor de aplicação/UI, controle de custos/concorrência e gates gerais. Não foram reconferidas contagens comerciais nesta etapa.
- Relatório: [Missão 10.5](relatorios/MISSAO10_5_INTEGRACAO.md). As afirmações anteriores de que o adaptador PostgreSQL não foi homologado representam o estado *anterior* a esta atualização.


## Atualização posterior — Missão 10.5 publicada, 2026-11-10

**PUBLICADO:** o código da Missão 10.5 foi revisado pelo Codex, considerado apto para publicação e enviado à branch `feat/uppulse-missao10-supercatalogo` no commit `8afe2dd`. Foram versionados exatamente quatro arquivos: `server/productIntelligence/postgresCache.ts`, `server/productIntelligence/postgresCache.test.ts`, `server/productIntelligence/postgresResearch.ts` e `scripts/mission10-postgres-integration.ts`. O resultado de push foi confirmado pelo operador. A homologação PostgreSQL transacional foi aprovada **antes** dos últimos ajustes de segurança do script; estes passaram nos testes de código, mas não foram reexecutados no banco real após os ajustes. As frases anteriores 'não versionado' são histórico superado. Não houve deploy nem ativação de pesquisas pagas. **Próxima missão: 10.6**, concorrência e limites de custos. Seguir o contrato de publicação documental em `AGENTS.md`.

## Atualização — Missão 10.6, 2026-11-10

- **IMPLEMENTADO E TESTADO LOCALMENTE:** deduplicação por SuperHash no processo, reserva compartilhada de execução para o serviço PostgreSQL e reserva de orçamento estimado antes de cada chamada Tavily/OpenAI. O checkout de código está em `8afe2dd`. A base documental remota consultada é `d698d23`.
- **PENDENTE DE HOMOLOGAÇÃO:** coordenação e orçamento em PostgreSQL real dependem da proposta aditiva local `migrations/mission10_research_coordination.sql`. A migração não foi aplicada. Manter `RESEARCH_PAID_ENABLED` e `RESEARCH_POSTGRES_HOMOLOGATED` desabilitados. Nenhum acesso a banco, alteração comercial ou chamada paga nesta execução.
- **Verificações:** TypeScript e testes Mission 10 passaram com provedores e armazenamento simulados. A evidência transacional da Missão 10.5 continua sendo a referência do cache instalado.
- [Relatório da Missão 10.6](relatorios/MISSAO10_6_CONCORRENCIA_CUSTOS.md).

**Publicação desta execução:** RELATÓRIO NÃO PUBLICADO. Consulte o comando de publicação documental no relatório.

## Confirmação remota — código da Missão 10.6 publicado (2026-11-10)

- **PUBLICADO NO GITHUB:** dez arquivos de implementação, testes e proposta de migração da Missão 10.6 foram confirmados por comparação entre `f25889c` e a branch remota `feat/uppulse-missao10-supercatalogo`: um commit adicional, dez arquivos alterados, sem divergência de histórico. A indicação anterior de que o código estava somente no Codespaces está superada.
- **NÃO HOMOLOGADO:** a publicação do arquivo `migrations/mission10_research_coordination.sql` não significa que ele foi aplicado ao PostgreSQL. Permanecem pendentes autorização de migração, confirmação de backup atual, testes com duas conexões PostgreSQL reais e validação de recuperação de reservas órfãs após falha abrupta.
- **NÃO EXECUTADO NESTA VERIFICAÇÃO:** TypeScript, testes automatizados, build, acesso ao banco, chamadas pagas e deploy. A conferência foi de conteúdo e histórico GitHub.
- **PRIORIDADE:** concluir a Missão 10.6 antes de iniciar a Missão 11. Não repetir transferência de arquivos já versionados.

## Homologação PostgreSQL Missão 10.6 — confirmada em 2026-11-10
- Operador executou migração aditiva autorizada em `uppulse_catalog`, contêiner `beupfree-catalog-pg17`, PostgreSQL 17.11: `research_claims` e `research_budget` criadas em transação com COMMIT.
- Contagens antes e depois: 32.707 produtos, 96.851 ofertas, 16.945 projeções; nenhuma alteração nas contagens.
- Backup `/workspaces/backups/uppulse_catalog_pre_missao10.dump` (114.180.296 bytes) com índice e entradas TABLE DATA conferidas pelo pg_restore 17; restauração integral não comprovada.
- Testes do GitHub Actions reportados aprovados: TypeScript, testes Missão 10 e concorrência/orçamento em PostgreSQL efêmero. Execução real no Codespaces do script `scripts/mission10-6-homologate.sh`: `M10_6_HOMOLOGATION_SQL_ROLLBACK_OK` e `M10_6_HOMOLOGATION_COMPLETE`, zero linhas remanescentes em ambas as tabelas de controle. Esse script verifica regras SQL transacionais, não simula dois processos no banco de homologação.
- Pesquisas pagas seguem desativadas. Reserva órfã após falha abrupta ainda exige recuperação operacional segura; não declarar ativação de IA paga autorizada.
- Checkout local continua divergente (1 commit exclusivo local, 29 remotos na verificação anterior), com alterações locais; não executar pull/rebase/reset destrutivos.
- **Próxima prioridade: Missão 11**, iniciar aplicação e validar catálogo e UX com dados reais. Não bloquear o catálogo por ativação de IA paga.


## Missão 11.1 — validação executada no Codespaces (2026-11-12)
- Operador executou `scripts/mission11-1-real-preview-test.sh` com código remoto no commit `d385a98` em snapshot isolado `/tmp/uppulse-m11-ai-AeHhG5` e porta `5002`. A execução reportou `M11_1_REAL_CATALOG_AND_PLAYWRIGHT_OK`.
- Banco PostgreSQL existente estava acessível. GET `/api/products?limit=2` retornou `catalogSource: operational`, dois produtos e `total: 16945`. Produto utilizado na checagem: `02474478-a62e-40c8-8459-dd4deb47d5a0`.
- GET `/api/product-knowledge/<productId>` retornou `IDENTITY_ONLY`, Master ID correspondente e SuperHash `9f8964b20d0392db98f1c2e0b51860d200d0e9b099a1ad460d7e463f258e6299`. Isso confirma identidade calculada, **não** pesquisa/enriquecimento externos.
- Playwright no navegador real, com fixtures simuladas: **3 testes aprovados em 18,6 s**: filtros/recomendação/link, bloqueio de DEMO e ficha inteligente/SuperHash. Não confundir estes testes UI simulados com navegação completa no catálogo real.
- Não houve migração nem chamada paga; checkout local divergente preservado. Preview na aba PORTS → `5002` → Open in Browser.
- Próximo gate: conferir manualmente a experiência no preview com produtos reais, validar filtros e fluxo de oferta; auditar configuração de runtime e registrar eventuais erros. Pesquisa externa paga permanece desativada.


## Missão 11.1 — melhoria de busca e diagnóstico (2026-11-12)
- Após constatação do operador de resultados repetidos, o consultor foi atualizado para distinguir **nova busca** de **refinamento por preço/tamanho**, limpar filtros antigos em novas pesquisas e não reutilizar resultados em mensagens não compreendidas.
- A interface agora exibe filtros ativos e **total informado pelo backend operacional** (até seis ofertas exibidas); mostra aviso para modalidade trilha ainda sem filtro específico; botão `Nova pesquisa` reinicializa o estado.
- Testes unitários adicionais cobrem troca de marca, preservação intencional de filtros, perguntas não reconhecidas e modalidade sem filtro. Playwright adicional cobre mudança de consulta, contagens, bloqueio da repetição e limpeza de estado.
- Script de homologação `scripts/mission11-1-real-preview-test.sh` foi atualizado para usar a **porta 5003** e realizar consultas distintas diretamente ao banco de homologação, preservando os previews anteriores nas portas 5000/5002.
- **PENDENTE:** execução dessa nova versão do script e confirmação dos novos testes; não declarar aprovação antes da saída do terminal. IA externa paga continua desabilitada e a IA interna continua baseada em regras/filtros, não em LLM.


## Missão 11.1.3 — investigação do screenshot e integração de atributos técnicos (2026-11-12)
- O screenshot fornecido pelo operador continha a frase `Encontrei 6 opções para você avaliar`, presente **apenas no componente antigo**, e não exibia `Filtros realmente aplicados` ou `assistant-version`. Evidência de que estava visualizando uma instância antiga (provavelmente porta 5002), não a revisão 11.1.2. Não atribuir automaticamente esta captura à versão corrigida.
- A revisão v11.1.3 identifica a versão no título, reinicializa texto e filtros quando a janela é fechada/aberta e evita carregar a antiga pesquisa da barra do cabeçalho. Nova consulta reconhecida limpa preço/tamanho não mencionados; refinamentos explícitos podem conservar filtros.
- Busca técnica agora encaminha `tecnica` para endpoint read-only `GET /api/assistant/technical/search`. Ele cruza `product_intelligence_cache` com `catalog_search_products`, `commerce_merchants` e `offers`, aplica critérios de catálogo operacional, exige status `ENRICHED` e campos `VERIFIED` ou `SINGLE_SOURCE`, retorna no máximo 6 ofertas e identifica claramente evidências de fonte única. Não consulta Tavily/OpenAI.
- Reconhece amortecimento, maciez, conforto, cabedal, drop, solado e material com correspondência **literal e limitada**. Ausência de evidências armazenadas retorna zero resultados, sem alegar que o produto não possui a característica. Ainda não é mecanismo semântico/LLM nem pesquisa integral sobre produtos não enriquecidos. Dados técnicos não são inventados.
- Testes unitários e Playwright novos incluem reprodução exata de `quero um tenis nike de corrida` após busca de Adidas com R$500/tamanho 41, busca técnica cache-only, ausência de conhecimento e reinicialização da janela. O script de homologação usa preview isolado porta **5004** e smoke SQL/HTTP de filtros comerciais e de evidências reais. **Aguardando execução nova no Codespaces; não declarar aprovação desta revisão**. Mantidas chamadas pagas desabilitadas, sem migração e sem alterar checkout local divergente.


## Piloto 11.2 — Evo SL (2026-11-16)
- O laboratório de enriquecimento da ficha foi implementado na branch remota: botão `Testar ficha Evo SL — 3 fontes` no painel existente, visível apenas em desenvolvimento. Endpoint `/api/product-knowledge/pilot/evo-sl` desativado em produção.
- Três fontes públicas reais (adidas Brasil KJ1363, Centauro masculino, Netshoes masculino) deram origem a um **conjunto pré-extraído de evidências**, que é processado pelo orquestrador `enrichProduct` com provedor simulado. Mostra síntese, atributos, URLs, concordância e conflito. Não coleta automaticamente páginas, não faz inferência LLM ao clicar, não grava no PostgreSQL nem chama APIs pagas.
- O script `scripts/mission11-2-evo-sl-pilot.sh` prepara snapshot isolado, executa TypeScript, unitário e Playwright, verifica endpoint e realiza um único GET de teste por fonte para medir acessibilidade HTTP; preview porta 5005, preservando 5000–5004. **Execução e homologação pendentes** da saída do Codespaces. Relatório `docs/relatorios/MISSAO11_2_PILOTO_FICHA_EVO_SL.md`.
- Próximo gate após testes: protótipo de extração automática limitado a um único Master confirmado e três fontes, sob autorização explícita se houver APIs pagas; critérios de identidade, fontes, conflitos, custo e persistência.


## Integração operacional Codespaces via GitHub Issues — 2026-11-17
Foi publicado um agente restrito e um instalador para o Codespace de homologação, no repositório e branch indicados em AGENTS.md; **não foram instalados no Codespaces nesta etapa**. O agente cria snapshots isolados para validação e preview, usa somente portas 5011–5015, sem tocar servidores antigos nem banco de dados por alterações administrativas. A primeira tarefa de status é a Issue #20 no GitHub, aguardando instalação. A recuperação automática após Codespace reiniciado/reconstruído ainda precisa ser homologada, sem presumir devcontainer ativo. Relatório: `docs/relatorios/UPPULSE_PONTE_GITHUB_CODESPACES_FASE1.md`.


## Padronização GitHub ↔ Codespaces — 2026-11-17
**CÓDIGO CANÔNICO = commit na branch do GitHub. CODESPACES = EXECUTOR em snapshot isolado por SHA.**
- Regra principal em `docs/PROTOCOLO_GITHUB_CODESPACES_FONTE_UNICA.md`, registrada também em `AGENTS.md`. Diferenças entre SHA local e remoto são esperadas; não executar pull/reset automático.
- Publicação de código autorizada pelo conector GitHub, com revisão por missão. A homologação do Codespaces não altera checkout nem aplica patch. Logs e resultados são ligados ao SHA, devolvidos por GitHub Issues.
- Implementado no GitHub mas **não instalado/validado no Codespaces**: agente `scripts/uppulse_codespace_agent.py`, Doctor `scripts/uppulse_bridge_doctor.py`, instalador `scripts/uppulse_bridge_install.sh`, teste de contrato e GitHub Actions. Estado local do agente guardado em `.git/uppulse-bridge`; inicialização automática após rebuild pendente do devcontainer efetivo.
- GitHub Issue #20 aguarda resposta real do agente. Portas exclusivas da ponte 5011–5015; não modificar serviços antigos.
- Node recomendado 24 LTS após avaliação de compatibilidade, Node 22+ aceito no primeiro preflight; Node 20 EOL. `gh codespace` e Codex CLI não são dependências para consumir a fila de Issues já dentro do Codespaces.
- **Enriquecimento da Ficha Inteligente segue congelado**, sem novas pesquisas pagas ou divulgação comercial.


## Plataforma operacional e lançamento UpPulse — execução de 2026-11-17
- **CÓDIGO oficial = GitHub remoto**, Codespaces só executor de commits em snapshots isolados; regra `docs/PROTOCOLO_GITHUB_CODESPACES_FONTE_UNICA.md`.
- Ponte comprovada: Issue #20 STATUS respondeu e fechou; Issue #21 testes básicos passaram no SHA cda8173c. Falhas reais: Issue #22 PREVIEW 5011 (BLOCKED), Issue #23 validação build (BLOCKED) sem causa específica no agente V1.
- Corrigidos no GitHub: diagnóstico seguro de falhas, ações DIAGNOSTICO e CATALOGO read-only, script de recuperação do agente ao abrir terminal (`scripts/uppulse_bridge_ensure.sh`), upgrade idempotente do instalador, CI `.github/workflows/uppulse-release-gate.yml`. Essas melhorias **não foram ativadas no Codespaces ainda**, pois versão anterior do agente continua na memória; requer uma atualização de instalador executada pelo operador, uma única vez.
- Etapa após atualizar agente: ChatGPT aciona DIAGNOSTICO + CATALOGO, resolve bloqueio concreto de PREVIEW/BUILD, homologa porta e gate de release. Não declarar servidor no ar antes de HTTP verificado. Reinício após abertura de terminal tem hook preparado, reconstrução completa do devcontainer segue não homologada.
- Relatório detalhado: `docs/relatorios/UPPULSE_PREPARACAO_LANCAMENTO_2026-11-17.md`. Banco histórico `uppulse_catalog` não é base pública de produção. Publicação Hostinger pendente de acesso/ambiente autorizados e validação de dados/compras; nenhuma publicação ou migração executada.
- **Ficha Inteligente segue congelada; sem novas pesquisas IA pagas.**

 
## Auditoria Olympikus / Loja — 2026-11-17
- GitHub Issue #54: confirmação read-only dos totais do contêiner `beupfree-catalog-pg17` após recebimento do feed AWIN 17698/51837: 33.520 produtos, 102.018 ofertas e 16.945 projeções. Baseline: 32.707/96.851/16.945. **A diferença de 5.167 ofertas não prova vínculo por anunciante nem Produto Mestre**.
- API de auditoria por merchant e painel na Curadoria implementados na branch remota: coberturas de identidade Master, classificações, evidências comerciais, normalizações e projeções; execução real por merchant pendente.
- O filtro Loja lê valores dinamicamente da projeção operacional, não de lista hardcoded. Olympikus só pode aparecer com ofertas realmente elegíveis e projetadas; nenhuma projeção foi criada por esta missão.
- Relatório: [Olympikus / Produto Mestre / Loja](relatorios/MISSAO11_OLYMPIKUS_PRODUTO_MASTER_E_LOJA_2026-11-17.md). Status `PENDING_HOMOLOGATION` dos dados reais; migrações/publicação não executadas.

 
## Curadoria V3 — etapa 1, preservação do Produto Mestre (2026-11-18)
- Regra mandatória: não reescrever nem perder parser V1.5, matcher V1.2, extração do nome/modelo/cor/tamanho, retrieval e agrupamento; bibliotecas originais permanecem intactas. Inventário, testes e artefatos de regressão em `docs/relatorios/CURADORIA_V3_ETAPA1_PRESERVACAO_MASTER_2026-11-18.md`.
- Implementadas ponte do parser histórico e esteira versionada por loja na Curadoria, com consulta read-only por amostragem de 20 identidades; não realiza matching/persistência por conta própria.
- Release Gate do código base `d08f2f966956ecacf415b42acd2fb5da83e3dc16` aprovado (run 44330425674). Ainda exige verificação do preview e dados reais de Olympikus. Não executou migração, publicação nem API paga.
- Próximo gate: orquestrar jobs existentes, classificação, normalização, evidência comercial, publicação, rejeições e atualização agendada, com histórico persistente sem modificar o mecanismo Master.

 
## Curadoria V3 — robô automático de triagem após recebimento (2026-11-23)
- Código canônico da branch reutiliza as regras já homologadas (AWIN normalize/assess, parser de Product Identity V1.5, tamanho/cor e classificação de público). Recebimento do feed gera automaticamente resumo de candidatos e ambiguidades com arquivo versionado; novo endpoint administrativo de paginação e UI para inspecioná-los.
- `package.json` foi atualizado para incluir todos os novos testes de Curadoria V3 no release gate oficial, além dos testes existentes.
- **Ainda não há publicação automática ponta a ponta**: worker persistente de Master, classificações/evidências comerciais, projeção/Loja e rotina de feed remoto ficam pendentes. Não tratar triagem como equivalência/homologação comercial.
- Referência: `docs/relatorios/CURADORIA_V3_TRIAGEM_AUTOMATICA_2026-11-23.md`. Banco de catálogo não alterado por esta etapa.

 
## Curadoria V3 — controle de execução persistente (2026-11-23)
- Implementados e versionados o planejamento read-only por loja e a esteira incremental com checkpoints, tratamento de falhas e idempotência por merchant/feed/sha256; adapter PostgreSQL preparado mas não ligado aos handlers comerciais.
- Migração `migrations/curadoria_v3_workflow_runs_PROPOSTA.sql` é **PROPOSTA NÃO APLICADA**. Sem backup/restauração e autorização não executar.
- GitHub Actions `45279307377` aprovou código SHA `bfa0ecc57e573458cdbf40dc373e2de06c1cf140` (incluindo testes direcionados).
- Banco, tabela Master, ofertas e projeção pública não sofreram escritas nesta etapa. Preview real ainda depende da recuperação do Codespaces/DB.
- Relatório: `docs/relatorios/CURADORIA_V3_WORKFLOW_PERSISTENTE_2026-11-23.md`.

 
## Curadoria V3 — matcher histórico executável via painel (2026-11-23)
- `masterShadowPreview.ts`: botão/UI e endpoint administrativo de simulação comparativa do parser/matcher/retrieval/grouping originais com até 100 identidades do anunciante mais até 100 candidatas de outras lojas; *somente leitura*, não conclui equivalência global nem publica ofertas.
- Testes do novo endpoint HTTP e limites integrados no Release Gate, **SUCCESS** run `45280828634`, commit `061ccd973555263f2fe75f688c143f8cc9819c9d`.
- A migração proposta para journal continua não aplicada; workers comerciais/projeção automáticos ainda não conectados. Preview Codespaces depende de ponte e banco online.
- Relatório `docs/relatorios/CURADORIA_V3_COMPARACAO_MASTER_EM_TELA_2026-11-23.md`.

 
## Recuperação do catálogo e reconhecimento pela ponte (23/11/2026)
- Usuário iniciou cópia do volume original `beupfree-catalog-pg17-data` no volume separado `beupfree-catalog-pg17-restaurado-20261123`, contêiner `beupfree-catalog-pg17-audit`, porta local `5436`, PostgreSQL 17.
- Banco `uppulse_catalog` validado por consultas **reais**: 33.520 produtos, 102.018 ofertas, 16.945 produtos na busca — contagens idênticas ao histórico. Volume original preservado.
- Consulta `information_schema.tables` sob esquema `public` com nomes `product_master%` e `product_identity%` retornou zero. Isto NÃO confirma ausência dos dados Master: consultar `pg_catalog` em todos esquemas e confirmar migrações antes de usar vínculo Master como gate.
- Ponte antes não reconhecia o novo contêiner. Agente v1.3.1 agora admite exclusivamente `beupfree-catalog-pg17-audit` após verificar system identifier `7699654111778938913` e as 3 contagens históricas; busca credencial do contêiner antigo sem registrá-la em log. Não modifica dados.
- Instalador `scripts/uppulse_bridge_install.sh` atualizado para enfileirar preview na porta 5013. **A versão que roda no Codespaces não muda sozinha com o push:** requer executar instalador idempotente no Codespaces. Não alegar preview aberto sem resposta de Issue e HTTP 200.

## Olympikus com preço regular — avanço em 24/11/2026
- Banco recuperado no clone auditado `beupfree-catalog-pg17-audit`: 33.520 produtos, 102.018 ofertas, 16.945 registros de busca; Olympikus AWIN 17698/51837: 813 produtos e 5.167 preços regulares, sem promoção real comprovada. Todos os 813 são elegíveis no dry-run regular, não no fluxo promocional exclusivo.
- Migração `0014_regular_price_offer_evidence.sql` ainda pendente (constraints atuais exigem desconto positivo). Execução controlada com backup/restauração e snapshot remoto preparada, sem aplicação ainda. Status e riscos em `docs/relatorios/MISSAO10_OLYMPIKUS_PRECO_REGULAR_20261124.md`.

## Pipeline AWIN genérico após Olympikus — 25/11/2026
- Regra permanente: `REGULAR_PRICE` com preço anterior de compatibilidade igual ao atual e 0% de desconto é comercialmente elegível se tênis confirmado, com estoque, imagem e link afiliado válido. Não inferir desconto de `base_price` ou parcelas.
- O pipeline de novos parceiros da Curadoria agora tem executor em `scripts/awin-partner-onboard.py`, Produto Mestre histórico em `scripts/awin-partner-master.ts`, versões em `scripts/awin-partner-versions.ts`, testes em `scripts/awin-partner-onboard.test.ts` e ponte `INTEGRAR_AWIN` na versão 1.3.6.
- Processamento automático a partir do staging administrativo, acionado com Issue GitHub autenticada de proprietário. Sem publicação Hostinger, merge cruzado de masters, refresh de lojista existente nem aplicação na base original. Detalhes em `docs/relatorios/MISSAO10_PIPELINE_GENERIC_AWIN_20261125.md`.

## Curadoria 5013 — publicação automática de parceiros (25/11/2026)
- Código implementado na branch de homologação para publicar novos parceiros AWIN **a partir do próprio botão de envio da Curadoria**: upload → triagem → importação em staging → job idempotente → pipeline histórico com backup/restauração verificada → Produto Mestre → preço regular 0% ou promoção comprovada → projeção de busca → confirmação de visibilidade.
- Endpoint `POST /api/admin/awin-feeds/process` passou a iniciar a esteira no clone homologado, sem Issue/SQL manual. Consulta autenticada de progresso: `GET /api/admin/awin-feeds/publication/:merchant/:feedId/:sha256`. A interface distingue QUEUED/RUNNING/COMPLETED/BLOCKED e mantém registros recusados em quarentena.
- O processo funciona no perfil seguro da ponte v1.3.6 já usado na 5013 (ou v1.3.7 atualizada), exclusivamente no clone auditado `127.0.0.1:5436/uppulse_catalog`. Sem alteração em Hostinger, main, base original ou outros fornecedores.
- Clovis AWIN 107702/feed 98680: 2.846 produtos disponibilizados anteriormente via Issue #106, total 20.604 na busca. **Essa contagem é um baseline**, não demonstra o novo fluxo visual. O teste real deve partir de upload na Curadoria 5013, conferir status final e vitrine.
- Fonte detalhada: `docs/relatorios/MISSAO10_CURADORIA_AUTOPUBLICACAO_5013_20261125.md`. O procedimento antigo de abrir Issues é apenas recuperação excepcional.

## Teste do Produto Mestre entre quatro lojas — 26/11/2026
- Implementado diagnóstico estritamente somente leitura em Curadoria → Feeds de parceiros: botão “Verificar tênis em duas ou mais lojas”, que distingue Master confirmado, GTIN em revisão e pareamento sugerido pelo matcher histórico não persistido. Preços regulares 0% estão incluídos; Ficha Inteligente continua desativada na V1. A contagem real de produtos cruzados dependerá da consulta no PostgreSQL da homologação, sem inferir duplicatas a partir de volume de catálogo. Relatório: `docs/relatorios/MISSAO10_MASTER_COMPARACAO_QUATRO_LOJAS_20261126.md`.

## Vitrine filtros recolhidos e timeout do Codespaces — 26/11/2026
- **Implementado e testado**: vitrine Catálogo V2 inicia com todos os grupos de filtros recolhidos (Cor, Tamanho, Marca, Preço, Desconto, etc.), preserva seleções/URL e permite abrir os grupos individualmente. Testes Node e Playwright desktop/mobile concluídos em GitHub Actions #45907013539 SUCCESS, commit de código `b24bb62ca5af3206236fc89f67fe9ce7281f2f70`.
- Codespaces: limite padrão configurável de 5 a 240 min pelo titular em Settings → Codespaces. **Nenhum ajuste automático foi aplicado ao Codespace existente**; mudanças padrão só são garantidas para novos Codespaces. Evitar keepalive e recriação por custo/preservação PostgreSQL. Relatório: `docs/relatorios/MISSAO10_FILTROS_RECOLHIDOS_TIMEOUT_CODESPACES_20261126.md`.
- Preview 5013: Issue #122 **SUCCESS** — HTTP 200 e profile basic passaram no snapshot de código `b24bb62ca5af`; encaminhamento externo ainda não verificado.

## Compilador de Identidade e busca estruturada — 30/11/2026
- Implementada primeira etapa da biblioteca canônica versionada de produtos em shared/product-knowledge/vocabulary.ts e compiler.ts: interpretação de nomes da Nike Precision e Olympikus Corre, marca, família, geração, versão Low/Mid, cor, tamanho, gênero e evidência de conflito. A saída CANDIDATE/REVIEW não valida equivalência comercial nem cria Master.
- Busca do Header passa a converter texto reconhecido em filtros normais da URL (marca, cor, tamanho, priceMax, gênero), com estado upAuto para distinguir seleções automáticas de manuais; limpar a busca não apaga filtros manuais e não mantém restrições escondidas. A vitrine segue com cartões existentes até a homologação da reconciliação entre lojas.
- Nenhuma alteração no PostgreSQL, feeds AWIN, comércio, preço ou produção. Workflow GitHub Actions #46522663342 SUCCESS para TypeScript, testes unitários, build, desktop/mobile; relatório docs/relatorios/MISSAO10_COMPILADOR_CANONICO_BUSCA_V1_20261130.md. Preview 5013 confirmado pelo agente: Issue #124 SUCCESS HTTP 200, profile basic passou. Teste pelo navegador em URL externa e resultados reais ainda pendentes.

## Continuidade — Compilador de Identidade V2 shadow (30/11/2026)
- Base de homologação GitHub confirmada: `feat/uppulse-missao10-supercatalogo` em `8d3c07bb3bf3426ca57079128c18b42ddd6d496b`; código V2 em branch isolada `feat/uppulse-compilador-shadow-v2-20261130`.
- Sem mudança no catálogo ou banco, nenhuma importação, migração, merge, API paga ou deploy. O código V2 examina arquivos AWIN locais existentes em read-only e retorna apenas agregados.
- Incluído teste com nomes reais históricos Fila do fixture versionado (`v15-real-regression-fixture.json`) sem assumir equivalência entre lojas ou inventar família KR7.
- Testes CI iniciais da V2 bem-sucedidos na execução `46527338737`, SHA `957d283c3`; resultado final depende de nova CI após mudanças incrementais. Código existente da V1 da busca preservado e não homologado visualmente em navegador externo.
- Próximo passo: CI final; read-only shadow em feeds atuais sob perfil seguro Codespaces; revisão de dicionário; somente depois integração de nomes ao fluxo de curadoria, persistência e associação Master.
- Consulte `docs/relatorios/MISSAO10_COMPILADOR_SHADOW_V2_20261130.md`.

### Confirmação de CI V2 — 30/11/2026
- GitHub Actions **SUCCESS**: https://github.com/edineilemes-source/beupfree/actions/runs/46527742957 no SHA `e1511ce4e124cefc2e67b7c7f57ba20631338117`, TypeScript, testes unitários completos incluindo fixture histórica Fila, leitura CSV sintética e build.
- Distribuição do conjunto histórico: 154 nomes Fila, sendo 151 UNRECOGNIZED e 3 REVIEW, sem criação de nomes canônicos ou fusão de produtos. Não extrapolar essa amostra para todas as ofertas atuais.
- Próxima dependência: avaliação read-only de feeds atuais em ambiente de homologação, ainda não realizada. PR de rascunho #125 aguarda eventual integração autorizada; não há merge.

## Compilador V2.1 — acesso em modo sombra a nomes de feeds armazenados (30/11/2026)
- Issue #126 (CATALOGO) respondeu a partir do agente no Codespaces: contêiner `beupfree-catalog-pg17-audit`, `products=36366`, `offers=104864`, `catalog_search_products=20604`. Esses dados são contagens, não a nova auditoria.
- V2.1 implementada isoladamente na branch `feat/uppulse-conhecimento-auditoria-feeds-reais-20261130`: script SQL read-only de nomes brutos AWIN, testes sintéticos e ação GitHub Issues estritamente autorizada `AUDITAR_NOMES`, com limites de linhas/lojas e proteção de credenciais.
- GitHub Actions SUCCESS na execução `46530956318` no SHA `27f0fdd7a8828e2bd4f5255df445d353a0d3740f`, incluindo unitário, build e bridge. Nenhum teste real de auditoria de nomes executado no banco.
- Não houve merge, deploy, atualização da ponte residente, migração, criação de Master, escrita em PostgreSQL ou publicação na Hostinger.
- Ação seguinte: atualização autorizada e única do agente v1.3.8 via instalador, confirmação do STATUS e execução AUDITAR_NOMES em clone auditado. Conservar resultados como hipóteses para expansão versionada da biblioteca V1.
- Relatório `docs/relatorios/MISSAO10_COMPILADOR_FEEDS_REAIS_SHADOW_20261130.md`.

## 2026-11-30 — Agente atualizado e Compilador V2.1 auditado em feeds REAIS
- Instalação de ponte UpPulse v1.3.8 comprovada no Codespaces com `BRIDGE_PREFLIGHT_READY` e `UPPULSE_BRIDGE_READY`; o agente reconhece `AUDITAR_NOMES`. Checkout da branch canônica não foi substituído.
- GitHub Issue #128: https://github.com/edineilemes-source/beupfree/issues/128 — **SUCCESS** para `READ_ONLY_RAW_FEED_SHADOW` em snapshot SHA `5b09cad50f4ddbdd60382c937830cdf38bcf76e3`. 5 lojas, 6.000 títulos brutos, 85 candidatos, 247 parciais, 67 revisão, 5.601 não reconhecidos.
- Confirmado pelo executor: `masterWrites=0`, `offerWrites=0`, `published=0`. Nenhum merge, deploy, importação ou escrita em banco foi executado nesta auditoria.
- A amostra contém itens fora do universo de tênis. Não tratar a taxa de não reconhecidos como acurácia do compilador no catálogo. Próximo gate: amostra somente de tênis confirmados e elegíveis, comparação contextual por marca, revisão das famílias antes de versionar conhecimento.
- Relatório completo em `docs/relatorios/MISSAO10_COMPILADOR_FEEDS_REAIS_SHADOW_20261130.md`; PR #127 ainda em rascunho; sem merge.

## 2026-11-30 — Política de 28 marcas e calçados multiesportes
- Seleção comercial ampliada por decisão do usuário de dez para **28 marcas**: Nike, Adidas, Olympikus, ASICS, Mizuno, Puma, New Balance, Fila, Under Armour, Skechers; e Brooks, Converse, Diadora, Everlast, Hoka, Kappa, Kelme, Penalty, Rainha, Topper, Umbro, Wilson, On, Reebok, 361°, Joma, Babolat, Six.
- Escopo de calçados esportivos inclui agora chuteiras para campo/society/futsal, além de corrida, caminhada, trilha, treino, basquete, tênis de quadra, padel, golfe, vôlei, boxe e casual. Camisas/raquetes/bolas/equipamentos continuam fora do escopo. Categorias esportivas da marca são indícios de revisão, não aprovação de cada item.
- Branch isolada `feat/uppulse-curadoria-28-marcas-multiesportes-20261130` (PR #129 rascunho, derivado da V2.1), sem merge. Código versionado: `shared/product-knowledge/brand-policy.ts`, `vocabulary.ts`, `compiler.ts`, testes dedicados e workflow CI. Validação `SUCCESS` em https://github.com/edineilemes-source/beupfree/actions/runs/46543296917, código no SHA `1b4d19a803a63fa7d94f4cb844fddecb23c3916b`. O novo registro expõe `publishable=false` e não foi conectado à publicação.
- Distinções críticas: `On` é alias de marca de origem estruturada (não inferir da preposição inglesa), `361°` é 361 Degrees e `Six` (basquete) não é `D'Six` (chuteiras).
- Nenhum dado do catálogo foi alterado, nenhum filtro foi ativado no backend, sem reprocessamento, migração, deploy, alteração de preços, feed, lojas ou Master. Próximo passo: simulação read-only de impacto por loja/marca/modalidade/tamanho e revisão do classificador para incluir chuteiras, com ativação apenas após homologação.
- Detalhes: `docs/relatorios/MISSAO10_CURADORIA_28_MARCAS_MULTIESPORTES_20261130.md`.

## 2026-11-30 — Política 37 marcas e filtro fechado de 21 esportes
- Proprietário ampliou as 28 marcas para **37**, acrescentando Oakley, Bull Terrier, Columbia, Macboot, Qix, Salomon, The North Face, Timberland e Lacoste.
- Filtro de **Esportes** limitado exatamente aos 21 nomes informados: Academia e Fitness; Aventura; Basquete; Beisebol; Boxe; Ciclismo; Trilha; Corrida e Caminhada; Esportes com Raquete; Futebol Americano; Futebol de Campo; Futebol Society; Futebol de Salão (Futsal); Handebol; Lutas e Artes Marciais; Musculação; Pesca; Rugby; Skate; Tennis; Vôlei. Não adicionar outros rótulos por inferência.
- Implementação isolada `feat/uppulse-37-marcas-21-esportes-20261130`, derivada da PR #129, centraliza catálogo declarativo de marcas e esportes, atualiza compilador, filtros front-end V2/legado, filtros URL, facets da API e SQL do catálogo; conserva preços/itens e não mescla identidades.
- Testes próprios incluem exatamente 37 marcas/21 esportes, origem autoritativa, aliases, classificação conservadora, URL segura, futebol Campo/Society/Futsal independente e ausência de esportes não solicitados. GitHub Actions deste SHA deve ser verificado; primeira execução intermediária falhou por testes legados que assumiam união indevida de Futebol/Futsal, atualizados sem remoção.
- Nenhuma alteração no PostgreSQL, API operacional do Codespaces, deploy Hostinger, produtos existentes, oferta, Master, migração, merge ou filtro de admissão comercial. A lista de 37 marcas é contrato para futura admissão, não bloqueio já ativado.
- Relatório: `docs/relatorios/MISSAO10_CURADORIA_37_MARCAS_21_ESPORTES_20261130.md`.

### Validação final da política 37/21 (30/11/2026)
- GitHub Actions `46549026867`: **SUCCESS** no SHA `ea335c78d062c6733e6f671d09602107e560473c` para TypeScript, contratos de 37 marcas/21 esportes, suíte unitária completa e build.
- Pull Request #130 (rascunho, sobre #129): https://github.com/edineilemes-source/beupfree/pull/130 . Nenhum merge, deploy ou mudança no catálogo operacional; revisão visual e auditoria READ ONLY por modalidade pendentes.

### Preparação do preview de homologação 5015 (2026-12-01)
- Ponte de preview 1.3.9 aprovada em CI https://github.com/edineilemes-source/beupfree/actions/runs/46751954618 (SHA de código `aee41629286f17a67c53efbf8fbda71c1ba9da4d`); allowlist da branch 37/21 somente na porta 5015, banco de clone auditado e sessões read-only.
- Launcher único `scripts/uppulse_preview_37_21_start.sh` faz upgrade não destrutivo do agente via branch fixa e dispara Issue PREVIEW com SHA validado. A execução pelo usuário no terminal ainda está pendente. O projeto ainda não foi aberto na porta nem homologado visualmente.
- Preservar 5013/checkout, sem deploy, merge ou alterações comerciais. Validar lista exata 21 esportes e filtros por modalidade no navegador, inclusive opções zeradas; marcas novas só aparecem como ofertas se presentes no catálogo atual.

## Consolidação única de homologação — 01/12/2026
- Fonte de código unificada para novos testes: `homolog/uppulse-consolidado-20261201` (GitHub); base `c27ed8e` da branch 37/21, descendente da operacional. Nenhum merge, checkout/reset, alteração no banco ou deploy feito.
- Verificação de ancestrais: Compilador V1, Curadoria automática 25/11 e comparação de quatro lojas 26/11 já estão na branch operacional. As etapas V2, V2.1, 28 marcas e 37/21 estavam empilhadas na branch 37/21 e agora estão preservadas num único snapshot de homologação.
- A integração do Compilador V1 com busca do cliente existe. V2/V2.1 são auditorias read-only; associação automática ao Master e pipeline de publicação não foi concluída pelo compilador.
- Agente restrito v1.4 tem comando `AUDITAR_WORKTREE` (somente metadados locais) e admite a branch unificada exclusivamente na 5015 com clone auditado e PG read-only. Inicializador `scripts/uppulse_homolog_activate.sh` checa CI do SHA exato, inventaria alterações locais, valida em snapshot e só então substitui 5015.
- Pendentes: executar o inicializador no Codespaces, analisar alterações locais sinalizadas pelo agente, demonstrar backup externo de banco/feeds e homologar reconstrução total do devcontainer. Nunca afirmar que todos os dados estão guardados no GitHub; dumps/segredos não pertencem ao repositório.
- Relatório e procedimento: `docs/relatorios/MISSAO10_CONSOLIDACAO_HOMOLOGACAO_20261201.md`.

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
