# UpPulse — Compilador V2: auditoria shadow do vocabulário e nomes reais

**Data:** 30/11/2026 (Campo Grande-MS).  
**Repositório:** `edineilemes-source/beupfree`.  
**Branch:** `feat/uppulse-compilador-shadow-v2-20261130`.  
**Base:** `feat/uppulse-missao10-supercatalogo` em `8d3c07bb3bf3426ca57079128c18b42ddd6d496b`.  
**Escopo:** desenvolvimento do compilador sem alteração no banco, importação, catálogo ou Produto Mestre.

## Implementação
- `shared/product-knowledge/shadow.ts`: acumulador incremental somente leitura sobre o compilador V1, com cobertura por marca, status CANDIDATE/PARTIAL/REVIEW/UNRECOGNIZED, conflitos de marca, tokens residuais e assinaturas candidatas repetidas. Nomes canônicos são propostas, não chaves de fusão.
- `scripts/product-knowledge-shadow.ts`: leitura local limitada de CSV ou CSV.GZ existente, utilizando `parseAwinCsv` e `openGzipFile` existentes. Limite padrão 50.000 linhas, máximo 200.000, arquivo máximo 250 MiB; sem rede, banco, exportação de linhas brutas, escrita de arquivo ou postagem de dados. Saída JSON agregada no terminal; comando registrado `npm run knowledge:shadow -- --file=/caminho/feed.csv.gz --max-rows=50000`.
- `shared/product-knowledge/shadow.test.ts`: regressão de conflito de marcas, revisão sem aprovação automática, Mid/Low distintos, comportamento sem merge e proteção da origem.
- `scripts/product-knowledge-shadow-fixture.test.ts`: regressão com amostra histórica **já versionada** no repositório: 13 nomes Fila e 141 outros nomes de concorrência, sem preços ou campos comerciais; demonstra reconhecimento da marca mas ausência de família Fila aprovada na biblioteca V1. `KR7` permanece apenas hipótese de termo para revisão.
- `.github/workflows/uppulse-knowledge-shadow-v2.yml`: TypeScript, testes shadow, leitura da fixture AWIN, suíte unitária e build. `package.json` registra novo comando e testes.

## Proteções
- Nenhuma identidade foi vinculada, fundida, reclassificada ou publicada. Nenhuma alteração no schema, produto mestre, preço, oferta, catálogo, Curadoria ou Hostinger.
- A contagem de assinaturas repetidas, mesmo entre duas fontes, **não** demonstra produto igual e não habilita fusão. A comparação entre lojas continua sujeita ao matcher histórico e evidências GTIN/modelo/variante validadas.
- Termos residuais são candidatos estatísticos; não se tornam aliases automaticamente. A biblioteca V1 foi mantida até revisão de casos reais com suficiente evidência.
- Nenhum feed operacional privado foi acessado nesta missão. O fixture histórico do repositório não equivale a uma auditoria completa e atualizada dos feeds no PostgreSQL.

## Validação
- Workflow inicial GitHub Actions https://github.com/edineilemes-source/beupfree/actions/runs/46527338737: `SUCCESS` em `957d283c30890ee666f44b5cbd9ad52bf6f5a698` (antes do teste adicional do fixture histórico e dos últimos ajustes).  
- Workflow após novas alterações: conferir SHA, status e resultado no GitHub; não considerar o CI anterior como prova de SHA novo.
- **Não executados até aqui:** leitura operacional dos feeds existentes do Codespaces, análise sobre PostgreSQL real, preview visual, vínculo ao Master e publicação.

## Próximos gates
1. Confirmar CI para o SHA final do código V2; avaliar os relatórios sobre Fila (KR7/Float Maxxi) como candidatos a expansão do vocabulário, sem normalizar automaticamente produtos já publicados.
2. Programar auditoria read-only dos feeds reais no Codespaces via ação restrita ou por fluxo autorizado, evitando uso de shell arbitrário em GitHub Issues e sem tocar no checkout.
3. Revisar novas famílias/versões com exemplos reais e testes negativos; só depois persistir conhecimento canônico versionado e planejar associação com o Master histórico.
4. Homologar a V1 da busca com URL/chips e visualização externa na 5013; o sucesso do preview HTTP não substitui navegador.

## Validação final confirmada (30/11/2026)
- GitHub Actions `46527742957`, commit de implementação `e1511ce4e124cefc2e67b7c7f57ba20631338117`: **SUCCESS**. Validou TypeScript, contratos do compilador, leitura CSV AWIN de fixture, suíte unitária completa (incluindo 154 nomes Fila) e build. Veja https://github.com/edineilemes-source/beupfree/actions/runs/46527742957.
- Duas execuções intermediárias falharam por assertividade excessiva da primeira versão do teste histórico: 151 dos 154 nomes ficaram UNRECOGNIZED e 3 em REVIEW. O teste foi corrigido para preservar a revisão e jamais confundir essas entradas com família aprovada. A execução final acima aprovou essa correção.
- Branch V2 permanece **sem merge** e **sem ativação em produção**; leitura de feed real atualizado e homologação visual ainda pendentes.
