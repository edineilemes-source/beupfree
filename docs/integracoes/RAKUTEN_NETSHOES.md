# Rakuten — Netshoes, etapa 1 (11/12/2026)

Fonte TXT gzip conforme Appendix A/B/D oficial:
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8191594256013-Product-Catalog-Appendix-A-File-Field-Definitions
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8191697930509-Product-Catalog-Appendix-B-Attribute-File-Class-Definitions
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8192065921293-Product-Catalog-Appendix-D-Sample-Records
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/11258487715981-Product-Catalog-Data-Feed-Implementation-Guidelines

Evidência do diagnóstico inicial fornecido pelo operador: MID 43984, 1.149.151 linhas e trailer concordante, 1.144.967 interpretadas com 38 colunas, 4.184 erros de aspas. Nenhum dado comercial persistido. O formato de timestamp observado é ambíguo frente à especificação; preservá-lo literalmente até confirmar configuração regional. Não confundir registros/variantes com modelos.

Adaptador TXT read-only: gzip/UTF-8 e limites, HDR/TRl e contagem, quarentena de linhas ambíguas, hash de fonte, namespace Rakuten/MID/SID/ID/SKU. Usa taxonomia, política 37 marcas e compilador V3 comuns; preço normal quando sale ausente; sem inferir GTIN, cor ou tamanho pelo SKU. Classe 60 preserva tamanho declarado sem converter sistema. Link de tracking exige HTTPS, host/path e MID coerentes; demais hosts entram em revisão até evidência real. Candidato não é aprovação/publicação. Relatório agregado não inclui títulos, URLs, dados do afiliado ou senhas além do identificador de canal informado. Nenhuma API, banco, job, Curadoria UI ou porta alterados.

`npm run rakuten:audit -- /caminho/MID_SID_mp.txt.gz MID SID`

Delta 39 campos I/U/D apenas inspeção. Nunca aplicar delta anterior à base completa, nunca concluir desativação de ausências por delta parcial. Para próxima etapa: auditoria real, confirmar datas, links, campos de tamanho e duplicidade; adaptador de persistência multirrede separado da identidade AWIN, pré-produção, reconciliação, autorização e gate transacional. Sem publicação.

## Revisão v2 após auditoria real
O operador confirmou 1.144.967 links HTTPS no endpoint oficial /link com id,murl,offerid,type; nenhum offerid começa com o MID. Conforme https://pubhelp.rakutenadvertising.com/hc/en-us/articles/4412187768717-Link-Code, offerid identifica oferta e link, não equivale obrigatoriamente ao MID. A v2 distingue estrutura válida de conta/redirect/comissão verificados: aceita apenas formato documentado, tipo 15, parâmetros únicos, destino HTTPS Netshoes exato no escopo MID 43984. Não altera links, não gera cliques. CANDIDATE continua somente diagnóstico e NÃO autoriza escrita ou publicação. Agrega prefixos de oferta e quantidade de IDs de conta (sem expor os IDs), tipos de destino, erros e progresso a cada 100 mil registros. Os 4.184 casos com 38 colunas permanecem em quarentena; o relatório aponta campos com aspas problemáticas. Classes 70 (arte) e 140 (eletrônicos) não comprovam tamanho de calçado. Sem sale price para todos os registros interpretados; manter preço regular, sem desconto fictício. Validar link/conta e tamanhos em etapas futuras.

## V2.1 — correção de erro de stream
No Codespace, Node retornou AbortError durante o encerramento do pipeline, ocultando RAKUTEN_DATA_AFTER_TRAILER. Preservar a exceção original do consumidor assíncrono e propagar falhas de gzip; sem relaxar validação. Teste repetido com header/trailer inválidos, dados após trailer e CRC corrompido. A auditoria V2 real não iniciou porque o gate de testes bloqueou corretamente.

## 11/12/2026 — Netshoes V2.1 homologada e etapa de pré-produção
V2.1 promovida para main 0afdfc0; CI 48810454742/48810454744 e seis testes no Codespace aprovados. Hash gzip 677619a6f2dcb16b0565c7a1f4570a60ddf675f432cf1714c22a4fec7381646f, 74.284 candidatos distintos, 29.382 revisão, 1.041.301 excluídos, 4.184 quarentena. Nenhuma escrita/publicação. Etapa seguinte cria lote JSONL privado reutilizável, hash e manifesto; revalida base completa uma vez e prepara cruzamento read-only com clone AWIN, sem fusão. Identidades/modelos e sufixos SKU são hipóteses, não tamanhos ou equivalência confirmada. Conta de tracking, preço/estoque atuais, política e preprodução persistente/publicação ainda pendentes.

`npm run rakuten:stage -- <full.txt.gz> <sha256-homologado> <candidatos-esperados>` usa diretório privado junto ao feed, grava primeiro temporário, valida contagens/hash/duplicidade, renomeia somente após fechamento. Referência AWIN via transação READ ONLY em container auditado e fingerprint fixo; se indisponível, registra status e conserva candidatos, nunca modifica DB nem inicia container. Comparação GTIN/modelo é somente sugestão, sem atribuir Master ID; cobertura limitada explicitada. Nenhuma credencial/URL é enviada a GitHub.

## 11/12/2026 — Lote Netshoes e conciliação de variantes
Lote homologado PR #218, main 858720c, 8 testes locais e CI 48814081046/48814081090 verdes. 74.284 candidatos, 7.510 assinaturas, 67.925 GTIN válidos, 74.151 hipóteses SKU, 32.864 correspondências modelo; zero GTIN no primeiro índice de variantes ativas (20.604 linhas/produtos). Novo auditor usa somente lote JSONL já homologado, hash ea586dffac44959d525b73343cfb37c27d6934ffc8e5e2c6d0c25aa853a60058, consulta variantes AWIN ativas e inativas no clone fingerprint auditado, distingue GTIN/EAN/UPC, rejeita conflitos, compara marca/modelo, identifica texto de cor e tamanho explícito BR, sem confirmar numeração por sufixo. Arquivo privado evidence.jsonl e manifesto, sem escrita DB, fusão ou publicação. Cobertura histórica não é oferta atual. Persistência pré-produção, tracking e comprovação de tamanho continuam pendentes.
