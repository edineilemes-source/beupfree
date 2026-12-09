# Próxima ação
1. Validar release/uppulse-main-20261208 no CI completo, PostgreSQL e segurança; promover main via fast-forward sem force. Confirmar SHA final.
2. Conferir #197 sem sobrescrever alterações locais. Instalar ponte 1.4.6 a partir de origin/main; PREVIEW main porta 5016, HTTP e catálogo operacional não vazio, 37 marcas/21 esportes. Não parar 5015 até validação.
3. Finalizar atualização incremental real Dafiti (preço, estoque, novos produtos), pré-produção/produção separadas, sem parada. Lançamento: dados recentes, parceiros autorizados, infraestrutura, segurança, backup/PITR e smoke tests.

## 08/12/2026 — preview MAIN
main promovida para 0c589835, CI 48202432735/48202432617/48202432693 aprovados. Ponte 1.4.6 instalada; #198 aceitou, compilou e falhou no start por SESSION_SECRET ausente. Correção exclusivamente para preview 5016 read-only no clone 127.0.0.1:5436: chave aleatória por processo, sem modificar exigência de produção; não precisa reinstalar ponte. Novo SHA deve passar CI e ser solicitado via PREVIEW main. #197 confirmou 5 arquivos locais de pesquisa IA modificados, não sobrescritos. Não declarar 5016 disponível antes de HTTP e API real.
