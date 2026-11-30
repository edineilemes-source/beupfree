# UpPulse — Compilador de nomes canônicos e busca por atributos (primeira etapa)

**Data:** 30/11/2026 (Campo Grande-MS).
**Repositório:** edineilemes-source/beupfree.
**Branch de implementação:** feat/uppulse-compilador-canonico-busca-v1-20261130.
**Branch oficial de homologação:** feat/uppulse-missao10-supercatalogo.
**Banco/feeds:** sem alterações; nenhum produto é fundido ou republicado.

## Objetivo
Iniciar a arquitetura "Compilador de Identidade de Produtos" descrita pelo usuário. Nomes de lojas diferentes são interpretados em marca, família, geração, versão, cor e tamanho, propondo nomenclatura canônica. A mesma biblioteca alimenta buscas que selecionam filtros pertinentes. Não confundir candidatos com equivalência confirmada.

## Implementado
1. shared/product-knowledge/vocabulary.ts: vocabulário versionado de marcas e famílias iniciais revisadas (Nike Precision e Olympikus Corre). Regras não são específicas de merchant.
2. shared/product-knowledge/compiler.ts: compileProductName(name,sourceBrand?) preserva origem e gera status CANDIDATE, PARTIAL, REVIEW ou UNRECOGNIZED. Nome canônico é PROPOSTA; assinatura de candidato não é prova para unir SKUs. Geração 8 diferente de tamanho 40; Mid/Low distintos; conflitos de marcas geram REVIEW.
3. interpretProductSearch(text): marca, cor, tamanho, gênero e preço máximo convertidos em filtros normais, com texto residual da família/modelo. Termos desconhecidos permanecem no texto livre; nenhuma loja selecionada automaticamente.
4. client/src/lib/catalogState.ts: structuredQuerySearch converte buscas do Header em URL normal (busca, marca, cor, tamanho, priceMax); upAuto registra somente filtros inferidos. Nova pesquisa remove inferências antigas, edições manuais eliminam controle automático daquela dimensão e limpar a busca preserva filtros manuais.
5. client/src/components/Header.tsx + client/src/pages/CatalogV2.tsx: busca do visitante usa compilador e filtros aparecem como seleções na sidebar. Ao submeter, o campo mostra o texto residual (modelo); as condições ficam nos chips de filtro.
6. Testes em shared/product-knowledge/compiler.test.ts, client/src/lib/catalogState.test.ts e tests/e2e/filters-v3/colors.spec.ts, todos cobertos pela suíte e por .github/workflows/uppulse-compilador-busca.yml.

## Exemplos
- "Nike Precision 8 Low Preto Tam 40", "Precision 8 Low Black - Nike Tamanho 40" -> proposta Nike Precision 8 Low, atributos segregados; NUNCA fusão.
- "Nike Precision 8" -> geração 8, não tamanho 8.
- "Nike Precision 8 Mid" -> identidade candidata distinta de Low.
- "Olimpikus Corre 4" -> alias de marca para Olympikus Corre 4.
- Pesquisa "Tênis Nike Precision 8 Low preto tamanho 40 até R$ 350" -> busca "Precision 8 Low", filtros Nike, preto, 40 e preço máximo R$350.
- Pesquisa "tênis para basquete" -> texto normal, sem fabricar modelo.

## Limitações
- Não altera staging/importador nem grava nomes normalizados no PostgreSQL: primeira etapa preparada para integração read-only/shadow com Curadoria e revisão da proveniência.
- Não agrupa ofertas entre lojas; leitor histórico do Produto Mestre continua autoridade. A vitrine segue com cartões por produto projetado até agrupamento comprovado.
- Famílias iniciais conservadoras. Marca sem família revisada não ganha modelo canônico fictício.
- Desconto 0% e política de preços preservados. Nenhum segredo/SQL de escrita/migração/produção.
- O campo de busca exibirá texto residual após compilação; filtros/chips visíveis indicam os atributos extraídos.

## Homologação
1. GitHub Actions: TypeScript, testes unitários, build e Playwright de desktop/mobile verdes.
2. Integrar por fast-forward em homologação e abrir snapshot imutável da 5013, sem alterar PostgreSQL ou checkout local.
3. Buscar Nike Precision 8 Low preto tamanho 40 até 350, conferir URL/chips, remover filtro Cor e confirmar ausência de restrição invisível.
4. Próxima etapa: ampliar biblioteca revisada, avaliar dados reais de feeds em shadow, vincular propostas ao Master histórico com evidência e somente depois planejar índice de conhecimento persistente.

**Evidência CI:** GitHub Actions https://github.com/edineilemes-source/beupfree/actions/runs/46523066643 — SUCCESS no commit 75df1cf20c8f7b00e88b470f59cdff4f2a38f8d7 (TypeScript, compilador, suíte unitária, build e Playwright responsivo). **Preview 5013:** GitHub Issue https://github.com/edineilemes-source/beupfree/issues/124 — SUCCESS: Preview OK HTTP 200; profile basic passed no snapshot 75df1cf20c8f7b00e88b470f59cdff4f2a38f8d7. O encaminhamento da URL externa continua pendente de teste pelo navegador.
