# UpPulse — pacote de lançamento comercial (07/12/2026)

Status: PENDING_HOMOLOGATION. Não é autorização para publicar. Sem escrita no banco nem alteração de DNS. O site comercial só deverá ser habilitado depois dos gates abaixo.

## Infraestrutura escolhida para validação
- Hostinger Node.js, Node 24; build npm ci + npm run build; start npm start; porta entregue pelo host. A versão build também gera dist/workers/awin-feed-monitor.js e dist/workers/awin-refresh-plan.js.
- PostgreSQL persistente separado do Codespaces. Prover usuário aplicativo e usuário de catálogo somente leitura com GRANT SELECT mínimo; não usar postgres/admin no servidor público. Confirmar permissões efetivas em sessão real e conexão TLS.
- Hostinger Business não oferece PostgreSQL nativo nem worker permanente. Cron UTC com limite 30 min. Usar worker de execução finita; dimensionar mediante teste com feed real, considerar VPS somente se necessário. Não contratar serviços automaticamente.
- Chaves AWIN e credenciais de banco apenas no ambiente privado. Não colocar em Vite, logs, Git, URL pública ou issue.

## Variáveis privadas do processo web (valores a provisionar)
UPPULSE_PRODUCTION_RELEASE=true
NODE_ENV=production
PUBLIC_DEMO_MODE=true
UPPULSE_DISABLE_EXTERNAL_JOBS=true
UPPULSE_PUBLIC_CATALOG_SOURCE=operational
UPPULSE_PUBLIC_CATALOG_APPROVED=true
DATABASE_URL=<conexão do usuário aplicativo>
AWIN_CURATOR_DATABASE_URL=<conexão do leitor>
SESSION_SECRET=<segredo aleatório de pelo menos 32 caracteres>
PUBLIC_CONTACT_EMAIL=<email institucional>

PUBLIC_DEMO_MODE=true mantém bloqueios legados; as respostas do catálogo operacional explicitam demonstrative=false. O flag UPPULSE_PRODUCTION_RELEASE habilita fronteira de rotas antes de qualquer router, valida configuração, reduz logs e aplica escopo esportivo e validade de oferta de 3 dias nas consultas públicas de lista, facetas, detalhe e redirecionamento. Isso não prova que todo produto da projeção histórica tenha sido validado pelo V3, nem substitui revisão de acesso e testes reais. Conferir interface e avisos de demonstração no build. Não ativar flag com base antiga vazia ou desatualizada.

## Gates restantes antes do site público
1. Codespace ativo, Issue #174 resolvida, preview em SHA testado. Segredo AWIN_DATAFEED_KEY (somente datafeed key, não publisher API), AWIN_PUBLISHER_ID, lista permitida de merchants, diretório privado 0700. Homologar os três feeds Dafiti e Studio Z; manter 37 marcas/21 esportes, fallback de nome original.
2. Comparar plano incremental, resolver chaves históricas, implementar e provar transação que atualize preço/evidência, estoque, raw, Master e projeção. Ausência em feed parcial nunca desativa oferta; os planos atuais são somente leitura. Não publicar pela rotina de onboarding que rejeita merchant existente.
3. Corrigir vulnerabilidades de runtime relevantes (npm ci sinalizou 2 críticas, 8 altas e 7 moderadas; verificar npm audit --omit=dev e impacto). Sem upgrade forçado às cegas.
4. Provisionar PostgreSQL persistente, migrar schema/dados autorizados em destino separado, verificar contagens, roles, constraints, backup e restauração. Confirmar segredo de sessão e DNS/HTTPS. Não apontar o site para DB do Codespaces.
5. Habilitar cron privado apenas após reconciliação transacional homologada. Monitor hoje baixa/audita, não atualiza catálogo. Configurar alertas, espaço/retention, idempotência e bloqueio de concorrência. Confirmar tempo real abaixo do limite do host.
6. Smoke público com catálogo recente não vazio, card/detail/clique afiliado, filtro 37/21, preço regular, login/favoritos, mobile, páginas legais e disclosure. Verificar 404 das rotas internas, ausência de tokens, nenhuma chamada paga. Testar fallback nome original e agrupamentos existentes sem reescrever Master.
7. Só então aprovar publicação e DNS. Se falhar, interromper publicação sem trocar para produtos simulados nem disponibilizar preços expirados.

Referências técnicas: https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/ ; https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/ ; https://www.hostinger.com/support/which-databases-and-data-tools-are-supported-at-hostinger/ ; https://help.awin.com/developers/docs/downloading-a-list-of-your-product-feeds

## Regra superveniente de arquitetura
A decisão de 08/12/2026 em docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md prevalece sobre o fluxo transitório de clone descrito acima. Separar pré-produção, produção, workers e web; backup online independente e promoção incremental atômica. Nenhuma parada de rotina comercial. Sem deploy ainda.
