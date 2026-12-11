# Estado operacional — 08/12/2026

Base mais recente homologada: 6ec47efb617a40375fbedd1645c10807d4aad5fb (CI 48200054506 SUCCESS). main anterior 90dc17f, ancestral 809 commits atrás. Release candidata: limpeza de protótipos, coletores antigos e rotas destrutivas; catálogo operacional, 37/21, compilador, Organizador, Ficha Inteligente, favoritos, autenticação e curadoria AWIN. Promoção pendente de CI. Sem deploy externo.

## Dados reais
Clone auditado #195: 36.366 produtos, 104.864 ofertas, 20.604 linhas de projeção. #196 confirmou 5015 HTTP 200 no SHA 4ffafad. #192: 0 preços gravados, bloqueio PRICE_CLONE_COMMERCIAL_GATE, backup verificado. Dafiti: 695.668 registros analisados, 23.220 novas variantes candidatas, 80 candidatos a preço, 45.498 ausentes dos três feeds. Nenhuma inclusão/inativação automática homologada. Pré-produção persistente de preços implementada em código, CI aprovado f0e5e23, DB separado não provisionado.

## Próximos gates
- main fonte única após promoção. Preview 5016 com build real e clone auditado read-only, sem jobs externos. Bridge 1.4.6 deve ser instalada a partir de main. Preservar 5015 até confirmação.
- Consulta #197 do checkout local pendente; não importar alterações locais às cegas. Código de build independente do checkout local, exceto dependências do lockfile. Dados/segredos/feeds fora do Git.
- Concluir atualização incremental real Dafiti (preços, estoque, novos produtos), validar em pré-produção e publicar atomicamente sem parar o site. Infraestrutura permanente, DNS e produção só com autorização.

Histórico em archive/uppulse-pre-limpeza-20261208. Contrato: docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md. Produção: docs/public/PRODUCTION-RELEASE.md.

## 08/12/2026 — preview MAIN
main promovida para 0c589835, CI 48202432735/48202432617/48202432693 aprovados. Ponte 1.4.6 instalada; #198 aceitou, compilou e falhou no start por SESSION_SECRET ausente. Correção exclusivamente para preview 5016 read-only no clone 127.0.0.1:5436: chave aleatória por processo, sem modificar exigência de produção; não precisa reinstalar ponte. Novo SHA deve passar CI e ser solicitado via PREVIEW main. #197 confirmou 5 arquivos locais de pesquisa IA modificados, não sobrescritos. Não declarar 5016 disponível antes de HTTP e API real.

## 08/12/2026 — restauração da Curadoria na interface MAIN
#199 confirmou 5016 HTTP 200 e catálogo operacional. O perfil público bloqueava a Curadoria AWIN; não foi removida. Correção: menu e rota atual /admin/curadoria/feeds no preview fixado 5016; login de administrador existente com sessão em memória, proteção do allowlist e mesma origem mantidas, consultas e validação de arquivos sem gravar no banco, /process bloqueado e canProcess=false. Produção pública continua protegida. Publicação ainda depende do ambiente de pré-produção e do publicador; não anunciar curadoria integral de escrita na 5016. Não reativar coleta antiga. Gates e implantação do novo SHA pendentes.

## 11/12/2026 — Rakuten Netshoes
Acesso SFTP confirmado pelo operador. Catálogo completo MID 43984: 1.149.151 registros, 38 campos, trailer confere, 4.184 erros no primeiro parser. Adaptador TXT de auditoria read-only em feat/rakuten-netshoes-adaptador-20261211, sem alteração de banco/preview. Ver docs/integracoes/RAKUTEN_NETSHOES.md. Gate: CI e auditoria do gzip real antes da persistência; delta antigo não aplicar. Credenciais e feeds permanecem fora do Git.

## 11/12/2026 — Netshoes V2.1 homologada e etapa de pré-produção
V2.1 promovida para main 0afdfc0; CI 48810454742/48810454744 e seis testes no Codespace aprovados. Hash gzip 677619a6f2dcb16b0565c7a1f4570a60ddf675f432cf1714c22a4fec7381646f, 74.284 candidatos distintos, 29.382 revisão, 1.041.301 excluídos, 4.184 quarentena. Nenhuma escrita/publicação. Etapa seguinte cria lote JSONL privado reutilizável, hash e manifesto; revalida base completa uma vez e prepara cruzamento read-only com clone AWIN, sem fusão. Identidades/modelos e sufixos SKU são hipóteses, não tamanhos ou equivalência confirmada. Conta de tracking, preço/estoque atuais, política e preprodução persistente/publicação ainda pendentes.

## 11/12/2026 — Lote Netshoes e conciliação de variantes
Lote homologado PR #218, main 858720c, 8 testes locais e CI 48814081046/48814081090 verdes. 74.284 candidatos, 7.510 assinaturas, 67.925 GTIN válidos, 74.151 hipóteses SKU, 32.864 correspondências modelo; zero GTIN no primeiro índice de variantes ativas (20.604 linhas/produtos). Novo auditor usa somente lote JSONL já homologado, hash ea586dffac44959d525b73343cfb37c27d6934ffc8e5e2c6d0c25aa853a60058, consulta variantes AWIN ativas e inativas no clone fingerprint auditado, distingue GTIN/EAN/UPC, rejeita conflitos, compara marca/modelo, identifica texto de cor e tamanho explícito BR, sem confirmar numeração por sufixo. Arquivo privado evidence.jsonl e manifesto, sem escrita DB, fusão ou publicação. Cobertura histórica não é oferta atual. Persistência pré-produção, tracking e comprovação de tamanho continuam pendentes.

## 11/12/2026 — Cobertura de variantes AWIN
PR #219 homologado: main d8045e8, 11 testes locais e CI 48822712572/48822712558 verdes. 104.356 variantes, 23.529 códigos válidos, 4.929 linhas Netshoes com GTIN coincidente (4.260 elegíveis), nenhuma com marca/modelo corroborados na consulta bruta. 0 flags active, coerente com staging AWIN que mantém variantes e ofertas inativas e projeta elegibilidade separadamente. Revisão da consulta prioriza nome/marca da projeção elegível com fallback de cadastro, detecta divergência de marcas, registra motivos do matcher e usa somente normalizações NORMALIZED_SAFE de tamanho AWIN para hipótese de consenso GTIN+marca+sufixo, sem confirmar tamanho nem autorizar fusão. Mantém lote original e primeira evidência. Nenhuma escrita ou publicação.
