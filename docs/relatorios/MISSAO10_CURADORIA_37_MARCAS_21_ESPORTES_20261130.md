# UpPulse — 37 marcas selecionadas e exatamente 21 filtros de esportes

**Decisão do proprietário:** 30/11/2026 (Campo Grande-MS).  
**Branch:** `feat/uppulse-37-marcas-21-esportes-20261130`, derivada da PR #129 (28 marcas).  
**Escopo:** política de curadoria e experiência de filtro; sem deploy, merge, alteração de dados ou autorização de publicação.

## Expansão de marcas (28 → 37)
O proprietário acrescentou expressamente **nove marcas** à lista das 28 já homologadas como seleção comercial:
1. Oakley
2. Bull Terrier
3. Columbia
4. Macboot
5. Qix
6. Salomon
7. The North Face
8. Timberland
9. Lacoste

**Total: 37 marcas únicas** (10 iniciais + 18 da primeira expansão + nove desta etapa).

O registro de marcas fica centralizado em `shared/product-knowledge/brand-policy.ts`, com aliases explícitos para nomes compostos como Bull Terrier e The North Face. O compilador `vocabulary.ts` usa esse registro automaticamente. Uma marca selecionada **não prova** que um anúncio é calçado, autêntico, pertence a determinado modelo/SKU ou pode ser publicado.

## Contrato exclusivo de esportes (21)

**Este é o conjunto fechado e a ordem oficial do filtro Esportes. Não acrescentar esportes por inferência, feed ou alteração automática.**

| # | Esporte, grafia oficial do usuário |
|---|---|
| 1 | Academia e Fitness |
| 2 | Aventura |
| 3 | Basquete |
| 4 | Beisebol |
| 5 | Boxe |
| 6 | Ciclismo |
| 7 | Trilha |
| 8 | Corrida e Caminhada |
| 9 | Esportes com Raquete |
| 10 | Futebol Americano |
| 11 | Futebol de Campo |
| 12 | Futebol Society |
| 13 | Futebol de Salão (Futsal) |
| 14 | Handebol |
| 15 | Lutas e Artes Marciais |
| 16 | Musculação |
| 17 | Pesca |
| 18 | Rugby |
| 19 | Skate |
| 20 | Tennis |
| 21 | Vôlei |

**Observações de classificação:** `Tennis` e `Esportes com Raquete` permanecem **duas seleções diferentes**, conforme pedido; tennis é a modalidade própria e esportes de raquete é agrupamento de outras modalidades (ex.: padel). `Corrida e Caminhada` é uma seleção única, não duas. `Futebol de Campo`, `Futebol Society` e `Futebol de Salão (Futsal)` são seleções independentes. `Golfe`, `Casual`, `Padel`, `Treino` e `Futebol` genérico **não aparecem como opções adicionais**. Isso não declara que produtos dessas descrições foram apagados do banco, apenas que não criam novos esportes no filtro.

## Código modificado (branch isolada)
- `shared/product-knowledge/sports-taxonomy.ts`: lista única de 21 nomes, tipos e conversão explícita de atividades do catálogo. Strings de fonte desconhecidas não viram novos rótulos; categorias não suportadas resultam em nenhuma seleção.
- `shared/product-knowledge/brand-policy.ts`: novo grupo `EXPANSION_9`, 37 marcas e sugestões esportivas limitadas ao conjunto fechado. Sem inferência automática de autenticidade, estoque ou vínculo entre lojas.
- `client/src/lib/catalogFilters.ts`: rótulos com base no vocabulário fechado e combinação conservadora de códigos da API; produtos sem evidência de esporte não recebem classificação artificial. Facets exatas e 21 opções mesmo com contagem zero.
- `client/src/lib/catalogState.ts`: persistência do filtro na URL somente em nomes aprovados; aliases históricos seguros podem ser convertidos (ex.: `Corrida` → `Corrida e Caminhada`); termos ambíguos não são convertidos de forma indevida.
- `client/src/components/CatalogFilterSidebarV2.tsx`, `CatalogFilterSidebar.tsx` e `FilterSidebar.tsx`: substituição de "Tipo de Uso"/"Modalidade Esportiva" pelo conjunto de opções `Esportes` definido pelo usuário; sem modalidades inventadas.
- `server/publicCatalog/operational.ts`: API aceita somente opções aprovadas, preserva a distinção de modalidades de futebol e bloqueia parâmetro desconhecido com `impossible=true` (sem transformar seleção inválida em busca irrestrita).
- `server/catalogSearchProjection/repository.ts`: facetas normalizam códigos internos em um conjunto fechado de 21 rótulos; `DISTINCT` por linha evita dupla contagem de `RUNNING` + `WALKING` numa mesma oferta. Não regrava dados.
- Testes de contrato em `sports-taxonomy.test.ts`, `sportsFilterContract.test.ts`, `brand-policy.test.ts`, `brand-compiler-expansion.test.ts`, `operational.test.ts`, `facets.missao8.test.ts`, `catalogState.test.ts`; regressão do Organizador ajustada ao novo rótulo.

## Riscos e gates
- A lista de marcas é política comercial versionada, **não está ativada como bloqueio no importador**. Marcas não incluídas ainda podem existir na base histórica.
- Alguns esportes ainda não têm dados de classificação confiáveis na projeção do catálogo. Mostrar **0** é preferível a inventar correspondências por título. O código `FOOTBALL` legado é genérico e deve ser revisitado na próxima evolução para garantir separação por superfície.
- Essa etapa **não modifica** os dados das 104.864 ofertas da última verificação, preços, Master, PostgreSQL, classificação AWIN, projeção materializada, estoque, catálogo de produção nem Hostinger.
- Antes de ligar a política à publicação, auditar read-only por marca e esporte, com destaque para chuteiras (campo/society/futsal) e fornecedores sem modalidade explícita. Reclassificação operacional, migração ou bloqueio permanente exigem gate específico.
- Novo CI: `.github/workflows/uppulse-37-brands-21-sports.yml`, executa TypeScript, contratos, suíte unitária completa e build em GitHub Actions. O CI deve ser verificado para o SHA exato do código, não presumido por execução anterior.

## Próxima ação
Após CI, abrir PR rascunho empilhado sobre #129 para revisão. Homologar a visualização em snapshot da aplicação sem alterar banco; medir cobertura da classificação por 21 esportes e 37 marcas usando consulta somente leitura, depois decidir integração de admissão comercial.

## Resultado do gate GitHub Actions e PR (30/11/2026)
- Workflow **UpPulse 37 Marcas e 21 Esportes**: execução https://github.com/edineilemes-source/beupfree/actions/runs/46549026867, **SUCCESS**, commit exato do código/testes `ea335c78d062c6733e6f671d09602107e560473c`.
- Etapas aprovadas: `npm ci`, `npm run check`, testes específicos de política de 37 marcas / filtro de 21 esportes, **suíte `npm run test:unit` completa**, e `npm run build`. Falha intermediária anterior `46548853394` corrigida com testes históricos adaptados ao novo contrato sem supressão de cobertura.
- Pull Request de revisão **#130** (rascunho): https://github.com/edineilemes-source/beupfree/pull/130, base #129. Nenhum merge executado.
- Não há teste visual de navegador nem execução do novo filtro no catálogo PostgreSQL real; GitHub Actions confirmou comportamento de código e testes, **não** ativação do checkout Codespaces nem deploy.

## Ativação do preview isolado 5015 (2026-12-01)
- A navegação visual das 37 marcas/21 esportes exige um snapshot da branch desta missão; o agente residente 1.3.8 não aceita essa branch na ação PREVIEW. A versão 1.3.9 permite a branch **exata** `feat/uppulse-37-marcas-21-esportes-20261130`, exclusivamente na porta **5015**, com SHA GitHub validado. Continua proibido executar shell arbitrário por Issues.
- O preview usa o contêiner auditado `beupfree-catalog-pg17-audit` / banco `uppulse_catalog` / porta 5436. Define sessão PostgreSQL read-only via `PGOPTIONS`, desativa jobs externos, pesquisas pagas, autopublicação e bypass de autenticação de Curadoria; não troca checkout e não interrompe 5013.
- Criado `scripts/uppulse_preview_37_21_start.sh`: instalador com preflight+fonte remota validada cria a Issue `[UPPULSE-AGENT] PREVIEW` e entrega instruções para PORTS → 5015 → Open in Browser. **A execução no Codespaces depende de um único comando do usuário**, pois o conector GitHub não pode executar shell direto ou atualizar agente instalado autonomamente.
- GitHub Actions https://github.com/edineilemes-source/beupfree/actions/runs/46751954618: **SUCCESS** no commit de código `aee41629286f17a67c53efbf8fbda71c1ba9da4d` (contrato do agente, instalador, launcher, TypeScript, testes unitários, build). Esta evidência não significa que o preview já esteja online.
- A abertura em navegador, o HTTP real e os filtros sobre os dados do clone só poderão ser confirmados após a Issue de PREVIEW retornar SUCCESS. A lista de 37 marcas continua registrada para curadoria, **não aplicada como bloqueio comercial definitivo**.

## Correção de homologação após avaliação real da porta 5015 (2026-12-01)
- **Falha encontrada:** a biblioteca de 37 marcas era usada apenas pelo compilador, enquanto `CatalogFilterSidebarV2` e o catálogo operacional continuavam expondo livremente todas as marcas das facetas PostgreSQL. Aprovação em testes anteriores não validava o conjunto de marcas de saída.
- O preview da Issue #131 usava o snapshot imutável `b6bbe19b88b3952da789d5e4db1159104855f21d`. Editar a branch GitHub não substitui um processo já ativo na 5015; o agente precisa PARAR PREVIEW e PREVIEW em um novo SHA, sequencialmente.
- **Correção no código da branch:** fonte única das 37 marcas em `shared/product-knowledge/brand-policy.ts`; função `selectedBrandFacets` agrega aliases e exclui marcas não homologadas, mantendo zero estoque quando necessário.
- Filtros V2 e legado só mostram as 37 marcas canônicas, não todas as marcas retornadas pelo banco. Seletor de esportes continua com **exatamente os 21 nomes escolhidos**, sem novas entradas.
- A prévia recebe `UPPULSE_PREVIEW_BRAND_POLICY_ONLY=true` e `VITE_UPPULSE_37_PREVIEW=true`. A API operacional passa `selectedBrandsOnly` ao repositório. SQL somente-leitura restringe listagem, contagem e todas as facetas a marcas estruturadas explícitas antes de LIMIT/OFFSET. A marca exibida é normalizada somente em resposta, não no banco.
- Links diretos para produtos/ofertas fora das 37 marcas retornam 404 neste preview. O catálogo operacional padrão permanece inalterado quando a flag não está ativa.
- A página mostra faixa `HOMOLOGAÇÃO 5015 — 37 marcas selecionadas · 21 esportes` para evidenciar que o browser abriu o snapshot novo e não uma aplicação antiga. Lista de marcas exibe `37 marcas selecionadas`.
- Regressões acrescentadas: menus 37/21, alias de marca, SQL obrigatoriamente restritivo em todas as dimensões, API e bloqueio de links diretos. Não desativar segurança ou publicar antes de CI verde.
- **Sem migração, escrita no PostgreSQL, edição de Produto Mestre, reprocessamento da Curadoria ou deploy no Hostinger.** A política de 37 marcas só opera como filtro de exposição nesta homologação, não altera a ingestão real de novos feeds.
