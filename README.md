# UpPulse

Catálogo comercial de calçados esportivos e inteligência de compra. **main é a fonte única de instalação e evolução após promoção da release.** Não usar branches de missões, protótipos ou checkout local como distribuição. Dados, feeds, dumps e segredos não pertencem ao Git.

## Estrutura
- client/: vitrine React, busca, filtros, Organizador, favoritos e Ficha Inteligente.
- server/: APIs, catálogo operacional, autenticação, curadoria e integração AWIN.
- shared/: modelos, políticas de marca/esporte, compiladores e taxonomias.
- scripts/: workers, ferramentas de administração e verificação; migrations/: evolução do schema.
- docs/: contratos, configuração, implantação e estado operacional.

## Build reproduzível
Node.js 24 LTS, PostgreSQL persistente e credenciais de ambiente. Em clone limpo:
```sh
npm ci
npm run check
npm test
npm run build
npm start
```
Configurar ambiente com .env.example, sem segredos em Git. Catálogo operacional aprovado, sem fallback de demonstração. PUBLIC_DEMO_MODE=true é um guard legado de superfície pública, não seleção de produtos simulados. Produção: docs/public/PRODUCTION-RELEASE.md. Configuração, schema e dados exigem provisionamento prévio; não apontar produção para Codespaces.

## Preview main
Ponte restrita 1.4.6: PREVIEW branch main, SHA completo e porta 5016, build real, PostgreSQL auditado read-only, sem coleta automática. 5015 preservada. Após validação HTTP/API: PORTS → 5016 → Open in Browser. Não expor publicamente. A ponte não é dependência do deploy comercial.

## Operação contínua
Workers separados do site, pré-produção valida feeds e prepara diferenças, publicador promove lotes aprovados atomicamente. Atualização incremental completa ainda não homologada. Ver docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md e docs/ESTADO_OPERACIONAL.md.

## Histórico
archive/uppulse-main-anterior-20261208 e archive/uppulse-pre-limpeza-20261208. Não restaurar integrações antigas no runtime. Testes ficam no repositório, não na vitrine.
