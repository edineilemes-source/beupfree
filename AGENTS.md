# UpPulse — instruções do repositório

Fonte canônica: **main**, após aprovação dos gates e promoção sem force-push. Desenvolvimento em branches curtas, PRs e testes. Branches antigas são histórico, não fontes operacionais.

- Calçados esportivos, 37 marcas/21 modalidades, sem casual/não calçado. Nome do fornecedor quando a identidade canônica não é comprovada; nunca inventar desconto. Arquitetura multi-parceiro, feeds autorizados AWIN e Rakuten (Rakuten inicialmente somente auditoria). Não reativar coletores antigos nem demos na vitrine.
- Site independente de atualização comercial: pré-produção isolada, validação automática, publicação incremental atômica, backup online. Ver docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md.
- Testes/migrações são parte profissional do repositório, mas não telas de consumo. Não excluir histórico de migrações, reescrever dados, usar reset ou remover funcionalidade atual sem evidência. Não usar APIs pagas nem publicar produção sem autorização.
- Ler README.md, docs/ESTADO_OPERACIONAL.md e .ai/NEXT_ACTION.md. GitHub é fonte de código; dados, credenciais e feeds ficam fora do Git. Codespaces executa snapshots SHA, sem modificar checkout local. Preview main: 5016, clone auditado read-only.
- Gates: npm ci, check, test, build, fixture PostgreSQL 17, auditoria npm runtime. Provar API real e interface do SHA. CI verde não implica publicação de dados.
- Arquivos de recuperação: archive/uppulse-pre-limpeza-20261208 (6ec47ef), archive/uppulse-main-anterior-20261208. Não apagar essas referências.
