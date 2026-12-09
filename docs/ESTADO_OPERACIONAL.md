# Estado operacional — 08/12/2026

Base mais recente homologada: 6ec47efb617a40375fbedd1645c10807d4aad5fb (CI 48200054506 SUCCESS). main anterior 90dc17f, ancestral 809 commits atrás. Release candidata: limpeza de protótipos, coletores antigos e rotas destrutivas; catálogo operacional, 37/21, compilador, Organizador, Ficha Inteligente, favoritos, autenticação e curadoria AWIN. Promoção pendente de CI. Sem deploy externo.

## Dados reais
Clone auditado #195: 36.366 produtos, 104.864 ofertas, 20.604 linhas de projeção. #196 confirmou 5015 HTTP 200 no SHA 4ffafad. #192: 0 preços gravados, bloqueio PRICE_CLONE_COMMERCIAL_GATE, backup verificado. Dafiti: 695.668 registros analisados, 23.220 novas variantes candidatas, 80 candidatos a preço, 45.498 ausentes dos três feeds. Nenhuma inclusão/inativação automática homologada. Pré-produção persistente de preços implementada em código, CI aprovado f0e5e23, DB separado não provisionado.

## Próximos gates
- main fonte única após promoção. Preview 5016 com build real e clone auditado read-only, sem jobs externos. Bridge 1.4.6 deve ser instalada a partir de main. Preservar 5015 até confirmação.
- Consulta #197 do checkout local pendente; não importar alterações locais às cegas. Código de build independente do checkout local, exceto dependências do lockfile. Dados/segredos/feeds fora do Git.
- Concluir atualização incremental real Dafiti (preços, estoque, novos produtos), validar em pré-produção e publicar atomicamente sem parar o site. Infraestrutura permanente, DNS e produção só com autorização.

Histórico em archive/uppulse-pre-limpeza-20261208. Contrato: docs/arquitetura/UPPULSE_OPERACAO_CONTINUA.md. Produção: docs/public/PRODUCTION-RELEASE.md.
