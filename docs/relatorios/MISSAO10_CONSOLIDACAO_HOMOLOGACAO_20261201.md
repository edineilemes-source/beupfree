# UpPulse — Consolidação de fonte única para homologação (01/12/2026)

**Repositório canônico:** `edineilemes-source/beupfree`  
**Branch consolidada:** `homolog/uppulse-consolidado-20261201`  
**Base verificável:** `feat/uppulse-37-marcas-21-esportes-20261130` no commit `c27ed8e41d0f911c52a2430e102984cdde083eaf`  
**Branch operacional preservada:** `feat/uppulse-missao10-supercatalogo`  
**Objetivo:** um só snapshot GitHub para homologação da vitrine e da pesquisa, sem reset, merge em operação, migração, restauração não solicitada ou deploy.

## 1. Histórico incluído, sem perda dos módulos anteriores

Os comparativos do GitHub registram que estas branches **não possuem commits exclusivos além da branch operacional**:
- `feat/uppulse-compilador-canonico-busca-v1-20261130` — atrás da operacional;
- `feat/uppulse-curadoria-publicacao-automatica-20261125` — atrás da operacional;
- `feat/uppulse-master-comparacao-4-lojas-20261126` — atrás da operacional.

O commit-base da branch unificada é descendente direto da operacional e inclui a sequência de PRs de desenvolvimento:
- #125 — Compilador V2 shadow;
- #127 — V2.1, auditoria real de amostra AWIN em clone;
- #129 — 28 marcas multiesportes;
- #130 — 37 marcas e filtros fechados de 21 esportes, inclusive correção da vitrine na 5015.

Nada foi apagado ou reescrito nas branches históricas. Os PRs de origem permanecem para auditoria; a branch unificada é o **único alvo de novos snapshots de homologação**, não uma substituição silenciosa da branch operacional.

### Branches históricas divergentes (não integrar às cegas)

A verificação adicional detectou **duas branches antigas divergentes** do estado operacional:
- `feat/uppulse-filtro-lojas-github` — cinco commits exclusivos de uma implementação antiga de facetas de lojas. O catálogo atual já possui filtro de parceiros; comparar comportamento antes de recuperar qualquer detalhe.
- `feat/uppulse-layout-ux` — cinco commits exclusivos de laboratório e auditoria visual. Contém `ux-previews/index.html` que referencia `logo-uppulse.png`; não há confirmação de que esse recurso esteja versionado no GitHub. **Não tratá-lo como aplicativo operacional ou teste aprovado da vitrine.**

Ambas permanecem preservadas no GitHub, sem merge automático. É necessário primeiro validar se o código ainda acrescenta algo não coberto pela versão moderna. Os caminhos históricos isolados em Codespaces também entram no inventário e não serão apagados.

## 2. Módulos tecnicamente presentes x efetivamente integrados

| Componente | Disponível na branch unificada | Usado automaticamente no pipeline comercial? |
| --- | --- | --- |
| Compilador V1 `shared/product-knowledge/compiler.ts` | Sim, integrado à busca `structuredQuerySearch` | Não há prova de adoção na entrada AWIN |
| Vocabulário 37 marcas `brand-policy.ts` | Sim | Escopo comercial de ingestão ainda pendente |
| 21 esportes `sports-taxonomy.ts` | Sim | Filtro público no preview somente; classificações por superfície pendentes de auditoria |
| V2 `shadow.ts` + analisador de CSV | Sim | Auditoria opcional, nunca autopublicação |
| V2.1 `product-knowledge-db-shadow.ts` | Sim | Auditoria pontual read-only; não vincula Master |
| Curadoria de novos parceiros AWIN | Código operacional herdado | Requer homologação completa com nova empresa, sem reimportar às cegas |
| Produto Mestre, agrupamento e ofertas | Código histórico preservado | Equivalência cross-store depende de evidência/revisão, nunca mero nome semelhante |

**Não declarar** que a V2 unifica produtos automaticamente ou que uma lista de marcas garante autenticidade, SKU, modalidade, preço ou estoque. O novo compilador só propõe identidade, e os vínculos comerciais continuam sujeitos aos gates históricos.

## 3. Autonomia, integridade e verificação

- `scripts/uppulse_codespace_agent.py` v1.4 só permite `PREVIEW` da branch consolidada na porta **5015** com SHA GitHub completo. Exige clone auditado `beupfree-catalog-pg17-audit`, banco `uppulse_catalog`, PostgreSQL em `5436`, sessões `default_transaction_read_only=on`, jobs externos e autopublicação desabilitados.
- A ação `AUDITAR_WORKTREE` é estritamente read-only: relata SHA local/remoto, contagem e nomes redigidos dos arquivos modificados/não versionados, sem conteúdos ou segredos. Inventário **ainda não representa conciliação** de arquivos locais: requer revisão de cada diferença antes de afirmar fonte única integral.
- `scripts/uppulse_homolog_activate.sh` só aceita o SHA atual da branch do GitHub, requer GitHub Actions **SUCCESS do mesmo SHA**, instala agente restrito, inventaria checkout, valida `build` em snapshot e substitui somente o preview 5015. Depois valida a resposta HTTP e a API para 37 marcas/21 esportes. Se falhar qualquer gate, bloqueia e relata Issue; não realiza ações destrutivas.
- `.github/workflows/uppulse-homolog-consolidado.yml`: Python, bash, TypeScript, contratos V1/V2/37/21, suíte unitária e build. Não utiliza banco nem feed privado.
- **5013/checkout operacional/Hostinger não foram alterados por essa consolidação no GitHub.**

## 4. Riscos restantes e significado de "tudo no GitHub"

1. **Código:** versão unificada, testes, scripts e documentação estão no GitHub; snapshots não partem de arquivos soltos do Codespaces.
2. **Alterações locais:** a última verificação do agente (Issue #132) acusava `local tracked changes: True`. Ainda não foram identificadas nem reconciliadas; nenhum reset ou limpeza deve ser executado.
3. **Banco PostgreSQL e feeds:** os registros reais vivem no volume/clone do Codespaces e não são código Git. Uma cópia persistente externa, com destino de armazenamento e política de criptografia/retensão, ainda precisa ser comprovada. **Não subir dumps, dados comerciais, `.env`, arquivos pessoais ou credenciais para o GitHub.**
4. **Devcontainer:** o repositório não possui configuração operacional completa de `.devcontainer/devcontainer.json`; inicialização/rebuild total sem dependência do ambiente existente não foi demonstrado.
5. **Aplicação:** HTTP 200 e testes automatizados não substituem teste no navegador e auditoria de dados reais.
6. **Integração funcional:** Compilador V2/V2.1 não está automaticamente ligado à publicação de novos feeds, e não deve ser tratado como concluído.

## 5. Próximo gate

1. Confirmar workflow verde para o SHA final de `homolog/uppulse-consolidado-20261201`.
2. No Codespaces atual, executar somente o inicializador aprovado da branch consolidada; a ferramenta cria Issues, inventaria as diferenças locais e valida antes de substituir o preview 5015.
3. Examinar o inventário e reconciliar alterações locais necessárias **no GitHub**, sem perda nem transferência automática de segredos.
4. Testar visualmente busca e facetas, e homologar Curadoria com parceiro real em clone separado e backups verificados.
5. Configurar armazenamento persistente externo para dados e homologar recriação em um Codespaces novo antes de declarar o ambiente totalmente descartável.

**Status:** `CODE_CONSOLIDATED_IN_GITHUB / WAITING_FOR_CI_AND_CODESPACE_HOMOLOGATION`. Nenhum dado comercial foi modificado por esta missão.
