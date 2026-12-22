# Catálogo por modelo e histórico multiloja (decisão 17/12/2026)

## Regra comercial
A unidade da vitrine deixa de ser a oferta por loja e passa a ser o modelo
canônico com gênero e faixa etária preservados (quando desconhecida, não
consolidar com faixa conhecida). O card mostra menor preço observado para
a seleção, lojas e suas opções de cor/numeração, e separadamente a melhor
promoção anunciada comprovada. Não apresentar a diferença entre lojas como
desconto de uma loja. A foto, o preço e o link de compra devem representar
a mesma oferta real. Não substituir o link de uma variante pelo de outra.

Identidade: memberships atuais e validadas do Produto Mestre ou modelo
exato revisado pelo compilador V3 permitem comparação no nível do modelo.
A segunda evidência NÃO altera ou confirma memberships e não comprova
equivalência de SKU, cor ou tamanho. Nome parecido, hipótese de compilação,
família sem geração e referência expirada não são autorização de unir
modelos. Sem evidência, preservar o produto da fonte. Ex.: Nike Revolution
7, 8, 8 EasyOn, adulto/infantil e masculino/feminino não devem se misturar.

## Histórico
Capturar em todas as lojas aprovadas, não apenas Netshoes. Chave do preço:
provider + merchant externo + variant key + offer key. Guardar centavos,
moeda, disponibilidade, cor, tamanho, instante real de observação, data
da fonte quando conhecida, manifesto do lote e preço anterior/desconto
informado pela loja quando comprovados. Preço anunciado não é observação
histórica; a primeira captura nunca inventa passado. Queda histórica usa
a observação anterior da MESMA variante/loja/oferta/dimensões, com data;
menor preço observado é calculado a partir dos pontos reais, com janela
explícita no futuro endpoint. Melhor preço atual entre lojas não equivale
a desconto anunciado ou histórico. Não supor preços atuais a partir de
snapshots antigos.

Histórico terá writer transacional separado, append-only, role sem UPDATE,
DELETE, TRUNCATE ou ownership das tabelas; leitor limitado para a vitrine.
Snapshot e observações na mesma transação; replay por id de lote/hash,
conflito bloqueia. Provisionamento SQL separado
`scripts/sql/uppulse-price-history.sql`, fora dos bancos auditados e
fora do startup da web. Captura inicial opcional
`npm run price-history:capture-private -- --capture-private-preview`
é limitada às fontes 5436/5437 em read-only e ao banco separado
uppulse_price_history em 5438, somente role uppulse_history_writer.
Exige infraestrutura, credencial e schema explicitamente provisionados;
não instala agendador nem cria banco. Registra a data da captura do
snapshot local existente, não uma cotação em tempo real. Somente dados
elegíveis com chave e preço válidos; rejeições contabilizadas.

## Entrega 1 (esta branch)
- Contratos executáveis de agrupamento por modelo, filtro sobre
  variante verdadeira, melhor preço e promoção independente, ordenação
  global antes de paginação, opções de cada loja.
- Leitor de ofertas individuais (não a união de variantes da projeção),
  histórico idempotente, schema e ensaio de baseline isolado; não
  altera produtos/ofertas ou memberships. Testes unitários e
  diagnóstico read-only do caso Nike Revolution 8, feminino e número 37.
- **Não conectado à API/UI, não populado, não publicado.**

## Próximas entregas e gates
1. Executar diagnóstico real, analisar a cobertura e as rejeições dos
   modelos revisados e memberships vigentes (inclusive fontes federadas).
   Confirmar títulos equivalentes, versão, gênero e faixa. Aumentar a
   cobertura com revisão e evidência, não por igualdade textual frágil.
2. Provisionar histórico isolado e capturar primeira observação real;
   validar lote/replay/rollback e retenção. Integrar captura à aprovação
   incremental de todas as fontes por manifesto, sem bloquear web.
3. Materializar índice de comparação por modelo + oferta/variante;
   não agrupar só a página carregada nem baixar catálogo inteiro no
   navegador. Aplicar filtros a oferta individual, reunir lojas,
   paginar e contar modelos e calcular facetas coerentes. Preservar
   escopo de disponibilidade, política esportiva, rastreamento e validade.
4. Card de modelo: imagem vinculada à oferta escolhida, título canônico,
   preço a partir de/menor preço na seleção, ofertas por loja,
   seletor cor/tamanho, melhor promoção comprovada claramente vinculada
   àquela oferta, mínimo e queda históricos com período e evidência.
   Endpoints por chave estável, favoritos e clique preservados, não
   expor dados internos ou links não verificados.
5. Homologar 5017 mediante cenário Revolution 8 feminino (lojas e 37),
   variantes concorrentes, paginação/contagem/facetas/ordenação, card
   detalhe e links; medir tempo e memória. Produção somente após autorização.

## Entrega 2 — índice e card em homologação privada
Índice PostgreSQL 17 separado 5438 com ofertas individuais, snapshots imutáveis e ponteiro de snapshot ativo. A captura explícita da ponte 1.5.3 registra ofertas de todas as lojas elegíveis com manifesto e data real da captura do snapshot local; valida memberships atuais no mesmo contrato do leitor. Sem fusão de Master. Agrupa modelos revisados/confirmados e, como fallback Netshoes, SKU estrito de mesmo título/cor/demografia e tamanhos/GTINs distintos; demais preservam a identidade de origem. Não ativa índice incompleto: exige cobertura de cada produto esportivo elegível nas fontes 5436/5437. Índice e histórico são privados, roles separadas e leitura exclusiva na web. Cards contam modelos, escolhem menor preço entre ofertas que respeitam os filtros, ordenam por melhor desconto anunciado ou menor preço global, oferecem resumo loja e detalhe paginado das variantes. Histórico por oferta/dimensões, somente após dois pontos, janela 30 dias. 
Ação nova CAPTURAR_HISTORICO_MODELOS exige SHA main e confirm CAPTURE_PRIVATE_HISTORY; provisiona somente container/volume próprios e 5438 loopback, com reserva de disco; retorna contagens agregadas e recibo. PREVIEW_MODELOS_NETSHOES exige SHA + snapshot verificados. PREVIEW_NETSHOES legado permanece disponível. Validar CI, instalar ponte 1.5.3, capturar sem parar 5017, conferir cobertura; parar apenas 5017 e abrir novo preview se captura completa. Se cobertura incompleta, histórico pode ter sido gravado, mas não trocar a vitrine. Nenhum job recorrente nem produção ativados. Retenção/backup e integração com publicador incremental seguem pendentes.

## Entrega 3 — variantes comerciais por preço e ampliação conservadora
Decisão do operador 21/12: modelo único, nunca um card para cada cor ou tamanho. Uma loja pode ter diversos preços; cada preço exato reúne somente as combinações de cor e tamanho que realmente possuem esse preço; não inferir produto cartesiano. O card mostra o mínimo por loja, combinações dessa faixa e número de outros preços; detalhe global paginado por loja/preço, seleção de variante concreta mantém o próprio link, desconto e histórico. Filtros aplicados às ofertas individuais antes da agregação. A versão TR permanece independente da versão de rua do Novablast 5.
Ampliação de identidade na projeção privada: modelos revisados e memberships vigentes mantêm precedência. SOURCE_MODEL (título expresso estrito, mesma origem, múltiplos produtos, demografia conhecida, geração/marcador numérico e metadados confirmados; ausência de evidência mantém fallback), CORROBORATED_MODEL (mesma expressão estrita, mesmo gênero/faixa/marca, GTIN canônico validado por dígito verificador presente em lojas independentes, sem conflito de expressão/tamanho/cor). Não equivaler SKUs, não criar memberships comerciais. Preço e cor nunca são chaves de identidade. IDs de cards antes isolados podem mudar com resolução; favoritos de identidades antigas ainda exigem migração. A contagem multi-loja mensura a cobertura efetivamente comprovada, não todos os possíveis matches.

## Entrega 4 — motor de classificação contínua e redução de carga
O motor de indexação agora avalia todo o lote recebido, não apenas a fila histórica de 85 candidatos. Mantém precedência de seeds revisados e Master vigente. A conciliação GTIN não é limitada à fila histórica; o recibo de 85 continua contando exclusivamente essa fila. EXACT_COMPILER_MODEL é identidade de apresentação: exige título estrito com marcador numérico, concordância exata com o compilador V3, modalidade única não futebol, demografia definida, duas fontes comerciais independentes e ausência de conflito de GTIN ou card preexistente. Não é prova de SKU nem gravação de membership. Candidatos ambíguos permanecem separados. O ID dessa classe deriva da expressão normalizada e modalidade, não do conjunto de ofertas. Cor, tamanho, preço e link continuam por oferta. A classificação roda na construção do índice, fora do atendimento HTTP; integração automática com lotes incrementais aprovados e registro persistente de identidades ainda precisam de homologação própria.
A consulta da página agrega colunas leves antes de buscar JSON de ofertas apenas para os modelos selecionados. Caches limitados e single-flight por snapshot imutável: páginas 120s, totais/facetas 300s. Não altera filtro, paginação, preço ou histórico. Medir p50/p95 de página inicial, filtros e detalhe, frio/quente e concorrência 4/10/25 em homologação; não confundir desempenho no Codespace com capacidade de produção. A medição Netshoes legada exige 74.284 ofertas e precisa de adaptação para catálogo por modelo. Nenhuma publicação.

## Entrega 5 — ampliação dos 85 candidatos reais
Evidência CATALOG_REVIEWED_TITLE: para a fila histórica #311/#313–322, identidade de apresentação por expressão V3 exata e verificação independente de todos os tokens técnicos na ordem do título original. A mesma expressão, marca, gênero, idade e superfície de futebol é exigida; no mínimo duas lojas independentes e dois cards de origem. Cor estruturada e tamanho explicitamente indicado não são identidade de modelo. Se um GTIN contradiz a expressão, excluir o card envolvido; preservar cards com membros divergentes e Master vigente. Não exige um GTIN comum para variantes distintas, e não grava memberships comerciais. A lista serve também a novas ofertas com a mesma expressão, não é evidência de fabricante nem aprovação comercial. A métrica legada candidateValidation.corroborated conta união de identidades corroboradas por títulos de catálogo ou GTIN, não apenas GTIN; mergedCards conta cards de origem consolidados. As demais hipóteses continuam com regras anteriores. Para expansão posterior, repetir auditoria dos grupos restantes, priorizar número de lojas/cards e verificar expressões adicionais.
