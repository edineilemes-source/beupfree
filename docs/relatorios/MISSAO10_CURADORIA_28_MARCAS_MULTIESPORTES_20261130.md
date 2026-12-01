# UpPulse — Política de 28 marcas selecionadas e calçados multiesportes

**Decisão do produto:** 30/11/2026  
**Branch de proposta:** `feat/uppulse-curadoria-28-marcas-multiesportes-20261130`  
**Origem:** estratégia de vitrine curada; 10 marcas iniciais + 18 solicitadas pelo operador.

## Novo posicionamento
**UpPulse — calçados esportivos de marcas selecionadas, comparados entre lojas.**

Em vez de limitar o negócio à categoria genérica "tênis", a seleção comercial cobre tênis esportivos e casuais, chuteiras de futebol e futsal, calçados de basquete, tênis de quadra, padel, golfe, vôlei, treino, caminhada, corrida, trilha e boxe.

O catálogo **permanece somente de calçados** nesta etapa: não são elegíveis camisas/camisetas, bolas, meias, raquetes, tacos, luvas ou equipamentos, mesmo de marcas selecionadas. **Chuteiras passam a ser alvo legítimo de curadoria**; o aparecimento de "chuteira" na auditoria anterior não basta para classificar o registro como lixo.

## Lista aprovada para avaliação comercial: 28 marcas
**Grupo inicial (10):**
1. Nike
2. Adidas
3. Olympikus
4. ASICS
5. Mizuno
6. Puma
7. New Balance
8. Fila
9. Under Armour
10. Skechers

**Expansão solicitada (18):**
11. Brooks
12. Converse
13. Diadora
14. Everlast
15. Hoka
16. Kappa
17. Kelme
18. Penalty
19. Rainha
20. Topper
21. Umbro
22. Wilson
23. On
24. Reebok
25. 361° (361 Degrees)
26. Joma
27. Babolat
28. Six

Lista declarativa: `shared/product-knowledge/brand-policy.ts`. O grupo `INITIAL_10` / `EXPANSION_18` é histórico de decisão, não ranking ou participação de mercado. A aprovação comercial de uma marca **não declara autenticidade, qualidade de cada item, estoque, presença em fornecedor ou identidade de SKU**.

### Atenção aos nomes ambíguos
- `On` é marca de calçados; `on` também é preposição em inglês. Só resolver o alias simples com campo estruturado `brand_name` ou evidência adicional; expressão `On Running` pode ser proposta em título para **revisão**.
- `361°` corresponde à marca **361 Degrees**. O número isolado `361` pode ser código de produto; não inferir marca de título apenas por ele.
- `Six` aparece em varejo brasileiro com tênis de basquete, mas **não é sinônimo de D'Six**, marca de chuteiras. O termo `six` em título isolado é ambíguo e requer marca estruturada ou verificação.
- `Olympikus` e `Olimpikus` referem-se à mesma marca homologada; `Hoka One One` é mapeamento controlado de Hoka. Não fazer casamento aproximado de grafias para outros termos.
- Fontes auxiliares de nomenclatura: https://www.361usa.com/pages/brand-introduction ; https://www.centauro.com.br/nav/marca/six ; https://www.centauro.com.br/nav/linha/dsix ; https://www.babolat.com/us/tennis/shoes.html . Links são referências de marca, não evidência de estoque ou parceria afiliada.

## Categorias para modelagem futura
`CORRIDA`, `CAMINHADA`, `TRILHA`, `TREINO`, `FUTEBOL_CAMPO`, `FUTEBOL_SOCIETY`, `FUTSAL`, `BASQUETE`, `TENIS_QUADRA`, `PADEL`, `GOLFE`, `VOLEI`, `BOXE`, `CASUAL`.

As áreas esportivas associadas às marcas no registro são **pistas para revisão de linhas de produtos**, não classificações automáticas. O mesmo fabricante pode produzir roupas e equipamentos fora do escopo. O tipo de calçado, superfície, modalidade, qualidade de dados e disponibilidade são eixos separados da marca.

## Implementação técnica nesta etapa
- Registro canônico versionado em `shared/product-knowledge/brand-policy.ts`, com 28 nomes, aliases exatos, grupo de aprovação e possíveis áreas esportivas.
- Funções `findSelectedBrandFromField` e `evaluateSelectedBrand` avaliam marca estruturada. Se faltar marca, se houver conflito ou se marca não estiver na seleção, **não autorizam publicação**; retorno `SELECTED`, `NOT_SELECTED` ou `REVIEW`. `publishable=false` em **todas** as respostas: aprovação de marca sozinha nunca basta.
- Compilador `shared/product-knowledge/compiler.ts` passa a reconhecer as 28 marcas estruturadas via `vocabulary.ts`, sem criar novas famílias, geradores, SKU, produtos ou equivalência entre lojas.
- Testes de regressão cobrindo exatamente 28 marcas (10+18), alias/nome ambíguo, marca ausente, marca não selecionada, conflitos entre título e metadado, e chuteiras/categorias de quadra e golfe.
- Nenhum backend de importação, publicação, Master, Curadoria nem projeção comercial é conectado a essa política nesta entrega. A lista é **registrada e reconhecida pelo compilador**, mas **ainda não está aplicada como filtro operacional**.

## Gate obrigatório antes da filtragem comercial
1. Auditoria PostgreSQL **READ ONLY** para medir por marca e por fornecedor os tênis/chuteiras realmente elegíveis; não usar como referência uma amostra bruta que contenha camisas e chuteiras em bloco.
2. Testes de reconhecimento de marca sobre os títulos e campos `brand_name` atuais; medir `SELECTED`, `NOT_SELECTED` e `REVIEW` e detectar alias ruim sem publicar. Atenção a On/361°/Six e marcas descritas apenas no título.
3. Simulação de exclusão para medir perda de ofertas por loja, tamanhos, modalidades, preços e ofertas comparáveis entre duas ou mais lojas; zero alterações no banco.
4. Definir fluxo de Curadoria de Marcas (SOLICITADA → ANALISE → APROVADA → PAUSADA/EXCLUIDA) com justificativa, evidências, sinônimos e autoria auditável.
5. Somente após relatório e validação, integrar flag de homologação ao pipeline: verificar **marca selecionada + calçado elegível + fornecedor permitido + oferta válida**. Não excluir registros históricos ou destruir feeds, somente evitar publicação de novos itens fora da política; tratar os já publicados em migração controlada e reversível.

## Invariantes comerciais
- Preço anterior ausente continua preço anterior efetivo = atual (desconto 0%).
- Mesma marca, modelo ou nome não autoriza fusão entre ofertas; matching Master continua verificável e independente.
- Sem alteração de Hostinger, pipeline comercial atual, PostgreSQL, catálogo 5013, preços, vínculos de afiliado ou produto mestre.
- O status desta etapa é **POLÍTICA REGISTRADA + COMPILADOR EM BRANCH DE HOMOLOGAÇÃO**. Não informar que o filtro já está ativo no catálogo público.
