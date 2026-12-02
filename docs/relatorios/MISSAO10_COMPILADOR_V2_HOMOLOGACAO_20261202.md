# UpPulse — Compilador V2 homologável (somente propostas)
**Data:** 02/12/2026
**Branch:** `homolog/uppulse-consolidado-20261201`
**Objetivo:** finalizar um V2 testável sobre tênis reais, preservando V1, Product Identity V1.5 e a publicação comercial.

## Resultado versionado

1. `shared/product-knowledge/compilerV2.ts` aplica famílias contextuais e de múltiplas palavras (Nike Precision e Pegasus; Olympikus Corre, Corre Vento, Corre Grafeno, Corre Trilha e Challenger; Mizuno Wave Titan e Wave Rider; Fila Racer Curve e KR7; Adidas Duramo Speed e Advantage; Asics Gel Nimbus e Gel Cumulus; On Cloudmonster e Cloudsurfer). A lista é uma **semente revisável de expressões**, não um catálogo completo nem uma prova de identidade de SKU/GTIN.
2. Exige marca identificada com política existente de 37 marcas, usa *longest exact family phrase*, exige geração adjacente (não presume qualquer número como geração), preserva versão permitida, tamanho com contexto e nome original. Sem família conhecida: mantém o original. Em caso de marca em conflito, categoria incompatível ou posição ambígua (ex.: Corre 3 Vento), exige revisão. `masterMergeAllowed=false` e `publishAllowed=false` por contrato.
3. `server/curationSources/masterParserPreview.ts` expõe o resultado V2 na resposta de prévia da Curadoria, sem substituir o parser/matcher histórico e sem alterar staging, catálogos ou banco.
4. `server/productIntelligence/compilerV2Homolog.ts` disponibiliza GET `/api/homolog/compiler-v2?limit=80` **somente no perfil de homologação da 5015**. Consulta `catalog_search_products` só para `universe='SNEAKER_CONFIRMED'`, `catalog_state='CATALOG_ELIGIBLE'` e `available=true`; limita a 24 exemplos por parceiro, 100 linhas no máximo. Transação `BEGIN READ ONLY`, verifica `SHOW transaction_read_only`, `ROLLBACK` em sucesso e falha. Nenhuma mutação ou busca paga. Esta é uma **amostra**, não cobertura exaustiva.
5. `/compilador-v2` mostra exemplos, aceita nomes novos digitados pelo usuário, coloca V1 e V2 lado a lado e lista exemplos reais com loja, proposta e razão. Pode exportar relatório JSON. A entrada é somente leitura.
6. O teste único `/homologacao` contém um teste automático extra da API V2 (18 testes automáticos; 50 verificações totais) e mantém explicitamente pendentes o aumento exaustivo da biblioteca e a ativação de mudanças no Produto Mestre.
7. Testes unitários adicionais cobrem famílias distintas, conflitos, preservação de nomes, políticas de habilitação de porta, SQL elegível/read-only, limites, rollback e zero fusões. A CI de homologação testa TypeScript e build.

## Como testar após reiniciar o Codespaces
- `PORTS → 5015 → Open in Browser` e `/compilador-v2`.
- Na tela 1, testar `Olympikus Corre 3`, `Corre Vento 3`, `Corre Grafeno 3`, `Mizuno Wave Titan 3` e um modelo ainda desconhecido.
- Na tela 2, conferir a amostra do catálogo real e as diferenças V1/V2, sem efeitos no banco.
- Em `/homologacao`, rodar o único teste consolidado (agora inclui o endpoint V2) e exportar JSON.
- Se a porta não estiver ligada, iniciar o Codespaces e usar recuperação segura de 5015 já definida no projeto. **Não executar reset/clean/rebuild.**

## Condições para autorizar V2 comercial
- Revisar as famílias e aliases com a origem oficial do produto e testar explicitamente negativos, homônimos e versões.
- Auditar amostras reais elegíveis de múltiplos parceiros, quantificar falso positivo, inconsistência e cobertura. Não confundir `CANDIDATE` com mesmo produto.
- Homologar separadamente a adoção em display comercial ou Curadoria. **Nenhuma fusão automática de Produto Mestre será autorizada apenas pelo compilador**; exige as regras históricas de identidade e evidência.
- Validar backup/restore e implantação em produção no gate próprio. A inclusão da Decathlon sem feed é outra missão, sem alterações aqui.

**Nota de honestidade:** CI verde valida código e testes controlados; não certifica a consulta real à base do Codespaces nem equivalência perfeita de modelos. O teste real pela API da 5015 é condição de homologação visual.
