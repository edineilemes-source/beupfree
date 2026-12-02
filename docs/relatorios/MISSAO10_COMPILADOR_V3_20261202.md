# Compilador V3 — primeira implementação

Issue #152. Gate de 37 marcas, 21 modalidades e calçado esportivo; exclusão lógica de casuais e kits. Descoberta de hipóteses por título e metadados da projeção. Auditoria paginada por cursor em transação read-only, contagem reconciliada, relatório JSON e tela /compilador-v3 em 5015. V1/V2 preservados. Nenhuma alteração comercial. 

Limites: cobertura da projeção inteira, produtos externos à projeção apenas contados, não interpretados; hipóteses não aprovadas nem persistidas no banco, biblioteca aprovada e validação independente de precisão pendentes. Não confundir hipótese de nome com equivalência. CI e validação real pendentes no momento da criação deste commit. Sem merge ou produção.

## Homologação real V3.0 — arquivo enviado pelo proprietário
20604 registros da projeção, 6192 elegíveis, 10862 excluídos, 3550 revisão; V1 181, V2 366, V3 6168 hipóteses, 2186 expressões, 263 com múltiplas lojas. 15762 produtos fora da projeção ainda não interpretados. Nenhuma família aprovada, precisão não medida, zero gravações comerciais. Corrigidos no V3.1: marca repetida, tamanho contextual, versão 1080V13, Gel com hífen, cores adicionais, siglas e separação de superfície de chuteiras. CI e nova auditoria ainda pendentes. Não afirmar conclusão da missão.

## V3.1 homologado; V3.2 em implementação — 02/12/2026
V3.1 CI 46924526805 e Issue #156 HTTP 200; JSON real confirmou 20604 inspecionados, 6192 elegíveis, 6180 propostas, 2005 expressões distintas, 357 em mais de uma loja (antes 263). V3.2 adiciona biblioteca versionada de 10 modelos com evidência pública do fabricante, associação exata por marca/modelo e esporte, e auditoria separada de todos os produtos fora da projeção usando campos existentes do cadastro (não feed bruto). Não publicar raw, não alterar Master/ofertas, sem migração. A biblioteca não prova equivalência de SKU. Precisão independente e ampliação da biblioteca, validação do feed bruto, CI e homologação V3.2 pendentes. Manter preview anterior até CI verde. Acionar GitHub Issues agente, não pedir comandos manuais.
