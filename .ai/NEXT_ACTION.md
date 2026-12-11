# Próxima ação
1. Validar release/uppulse-main-20261208 no CI completo, PostgreSQL e segurança; promover main via fast-forward sem force. Confirmar SHA final.
2. Conferir #197 sem sobrescrever alterações locais. Instalar ponte 1.4.6 a partir de origin/main; PREVIEW main porta 5016, HTTP e catálogo operacional não vazio, 37 marcas/21 esportes. Não parar 5015 até validação.
3. Finalizar atualização incremental real Dafiti (preço, estoque, novos produtos), pré-produção/produção separadas, sem parada. Lançamento: dados recentes, parceiros autorizados, infraestrutura, segurança, backup/PITR e smoke tests.

## 08/12/2026 — preview MAIN
main promovida para 0c589835, CI 48202432735/48202432617/48202432693 aprovados. Ponte 1.4.6 instalada; #198 aceitou, compilou e falhou no start por SESSION_SECRET ausente. Correção exclusivamente para preview 5016 read-only no clone 127.0.0.1:5436: chave aleatória por processo, sem modificar exigência de produção; não precisa reinstalar ponte. Novo SHA deve passar CI e ser solicitado via PREVIEW main. #197 confirmou 5 arquivos locais de pesquisa IA modificados, não sobrescritos. Não declarar 5016 disponível antes de HTTP e API real.

## 08/12/2026 — restauração da Curadoria na interface MAIN
#199 confirmou 5016 HTTP 200 e catálogo operacional. O perfil público bloqueava a Curadoria AWIN; não foi removida. Correção: menu e rota atual /admin/curadoria/feeds no preview fixado 5016; login de administrador existente com sessão em memória, proteção do allowlist e mesma origem mantidas, consultas e validação de arquivos sem gravar no banco, /process bloqueado e canProcess=false. Produção pública continua protegida. Publicação ainda depende do ambiente de pré-produção e do publicador; não anunciar curadoria integral de escrita na 5016. Não reativar coleta antiga. Gates e implantação do novo SHA pendentes.

## 11/12/2026 — Rakuten Netshoes
Acesso SFTP confirmado pelo operador. Catálogo completo MID 43984: 1.149.151 registros, 38 campos, trailer confere, 4.184 erros no primeiro parser. Adaptador TXT de auditoria read-only em feat/rakuten-netshoes-adaptador-20261211, sem alteração de banco/preview. Ver docs/integracoes/RAKUTEN_NETSHOES.md. Gate: CI e auditoria do gzip real antes da persistência; delta antigo não aplicar. Credenciais e feeds permanecem fora do Git.

## 11/12/2026 — Netshoes V2.1 homologada e etapa de pré-produção
V2.1 promovida para main 0afdfc0; CI 48810454742/48810454744 e seis testes no Codespace aprovados. Hash gzip 677619a6f2dcb16b0565c7a1f4570a60ddf675f432cf1714c22a4fec7381646f, 74.284 candidatos distintos, 29.382 revisão, 1.041.301 excluídos, 4.184 quarentena. Nenhuma escrita/publicação. Etapa seguinte cria lote JSONL privado reutilizável, hash e manifesto; revalida base completa uma vez e prepara cruzamento read-only com clone AWIN, sem fusão. Identidades/modelos e sufixos SKU são hipóteses, não tamanhos ou equivalência confirmada. Conta de tracking, preço/estoque atuais, política e preprodução persistente/publicação ainda pendentes.
