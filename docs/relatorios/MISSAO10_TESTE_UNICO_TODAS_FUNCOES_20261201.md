# UpPulse — Teste único de todas as funcionalidades e pendências

**Data:** 01/12/2026, Campo Grande-MS  
**Código oficial de homologação:** `homolog/uppulse-consolidado-20261201`  
**Ambiente de execução:** Codespaces porta 5015; snapshot SHA imutável do GitHub, clone PostgreSQL auditado e sessões read-only.  
**Acesso:** `/homologacao` no preview 5015 (não disponível na interface operacional 5013 nem em produção).

## Regra principal

O objetivo do usuário é **um único ponto de homologação**, e não um novo conjunto de missões individuais. A Central de Homologação contém **todos os requisitos e lacunas** num registro versionado em `client/src/lib/homologationSuite.ts`. O comando **Executar teste único** consulta somente GET e avalia o compilador, os nomes, a API, as ofertas, os 37 filtros de marca, os 21 esportes, a segurança administrativa, o tamanho, a paginação e a busca. A página permite registrar manualmente testes de experiência, exibir pendências e exportar **um relatório JSON** consolidado.

A lista de testes, incluindo recursos pendentes, está organizada por área:
- **Catálogo e filtros:** 37 marcas, 21 esportes, lojas, produtos reais, ofertas, descontos, número 40, preços regulares Olympikus, cores, idade, gênero, invalidade de seleções e ordenação.
- **Compilador e nomes:** V1 integrado à busca, alias Olympikus/Olimpikus, identidade Nike Precision 8, consulta composta com teto de preço, preservação do nome original, famílias/gerações/variantes, auditoria V2 (CSV/GZ), V2.1 (AWIN real) e evolução de vocabulário.
- **Experiência de compra:** pesquisa na UI, filtros inicialmente recolhidos, Organizador V2 até três níveis, comparação entre produtos, Nota UpPulse e "Vale pagar?", favoritos, lista e importação, consultor UpPulse, mobile, links de afiliados e decisão de compra.
- **Curadoria e parceiros:** lojas cadastradas, painéis administrativos e autorização, auditoria e fluxo AWIN, upload, triagem, staging, Master, clonagem segura, publicação automática, preços regulares, produtos não-tênis, atualização/reimportação, integridade das projeções.
- **Produto Mestre:** matcher histórico, GTIN, vínculos comprovados entre lojas, candidatos em shadow, classificação por esporte/superfície e unificação automática somente após evidência.
- **Diferenciais futuros:** histórico verificável, alertas personalizados, Meu UpPulse, adequação esportiva, novos fornecedores e rastreio de influenciadores.
- **Infraestrutura:** GitHub fonte canônica, inventário das alterações locais, backup externo PostgreSQL/feeds, devcontainer reproduzível e Hostinger.

## O que um clique realmente prova

Um resultado `APROVADO` significa que aquela verificação foi executada nesta sessão. `NÃO COMPROVADO` significa que não havia dados ou acesso suficientes. `FALHOU` é defeito detectado. `PENDENTE DE IMPLEMENTAÇÃO` **nunca é marcado como aprovado pelo clique**. `TESTADO MANUALMENTE` só aparece após marcação explícita do responsável. Falhas e notas de cada cenário aparecem no relatório exportado.

A auditoria automática não acessa dados pessoais, não tenta autenticar usuário, não usa POST/PATCH/DELETE, não faz upload de feed, não aplica SQL de escrita, não integra Master, não visita redirecionamento afiliado, não publica nada e não envia notificações. Isso preserva o clone e a instância 5013.

## Execução da homologação unificada

1. Confirmar CI completo do **último SHA** da branch `homolog/uppulse-consolidado-20261201`.
2. O agente GitHub/Codespaces v1.4 já está instalado no ambiente, conforme Issues #138-#142. Abrir Issue para **PARAR PREVIEW** 5015, aguardar `SUCCESS` e porta livre. Em seguida criar **PREVIEW** com SHA exato, a branch unificada, `port:5015` e `profile:basic`. Não tocar na 5013.
3. Abrir PORTS → 5015 → /homologacao. O catálogo também tem o link **TESTE COMPLETO: TODAS AS FUNÇÕES** na faixa da versão.
4. Clicar uma vez em **Executar teste único**. Ler primeiro os itens FALHOU e NÃO COMPROVADO.
5. Os itens com botão **Abrir função para conferir** fazem parte da mesma sessão e do mesmo relatório. Após cada inspeção manual, marcar **Confirmei manualmente** ou registrar defeito.
6. Baixar `uppulse-homologacao-completa.json` e entregar como evidência final. Somente então decidir se alguma lacuna precisa ser implementada antes de um novo gate.

## Testes cobertos por CI

- `client/src/lib/homologationSuite.test.ts`: provas de abrangência, que cada consulta automática usa GET/credentials omit, que seleções inválidas dão zero resultados e que pendências não recebem aprovação implícita.
- `scripts/uppulse-homolog-contract.test.ts`: compilador V1, V2 shadow, 37 marcas/21 esportes, clone read-only.
- `npm run check`, `npm run test:unit` e `npm run build`: verificações comuns do código existente.
- `scripts/uppulse_codespace_agent.test.py`: garantias da ponte de snapshots e restrições de segurança.

## Pendências que não podem ser simuladas como funcionalidade pronta

1. **Compilador V2/V2.1:** somente análise shadow; ligação ao fluxo de importação e persistência da identidade exige implementação, testes com feeds reais e regras de merge revisadas.
2. **Novos parceiros AWIN e atualização:** o pipeline existente só poderá ser homologado com dados de um parceiro real, staging no clone autorizado, backup/rollback e confirmação visual — não habilitar escrita na 5015 só para "passar no teste".
3. **Produto Mestre multiloja:** candidatos não são provas de SKU idêntico; os vínculos e estatísticas reais são outra etapa.
4. **Histórico de preços, alertas, perfil pessoal, recomendações e influenciadores:** recursos do roadmap, não declarar integração operacional porque há componentes auxiliares.
5. **Recuperação integral do Codespaces:** cinco arquivos rastreados modificados e 78 não rastreados em Issue #138, muitos de cache; não limpar até reconciliar o conteúdo útil. Backup externo dos dados e reconstrução devcontainer ainda sem prova.
6. **Hostinger:** implantação final não faz parte deste teste read-only e exige gate próprio.

**Critério de honestidade:** "tudo na Central de Homologação" significa um inventário e um teste integrado transparente, **não** que tudo está implementado ou que o banco foi modificado. Nenhum código ou teste pré-existente foi removido.
