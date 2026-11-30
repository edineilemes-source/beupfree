# UpPulse — Compilador V2.1: auditoria real somente leitura dos feeds AWIN

**Data:** 30/11/2026.  
**Branch desta etapa:** `feat/uppulse-conhecimento-auditoria-feeds-reais-20261130`.  
**Base da etapa:** `feat/uppulse-compilador-shadow-v2-20261130` (PR #125 em rascunho).  
**Objetivo:** analisar os nomes originais dos feeds que já estão guardados na base de homologação e encontrar famílias/modelos candidatos à biblioteca canônica, sem efeitos comerciais.

## Confirmação de ambiente anterior à implantação
A Issue https://github.com/edineilemes-source/beupfree/issues/126 foi processada pelo agente instalado no Codespaces:
- Contêiner auditado: `beupfree-catalog-pg17-audit`;
- `products`: **36.366**;
- `offers`: **104.864**;
- `catalog_search_products`: **20.604**.

Essas são contagens confirmadas no banco do Codespaces, **não** contagens da análise de nomes. A auditoria de nomes ainda requer ativação da nova ação do agente.

## Implementação
1. `scripts/product-knowledge-db-shadow.ts`: consulta guardada e fixa aos registros AWIN de `commerce_raw_feed_items`, com filtro por provedor, seleção limitada a 12 merchants e 1.200 nomes por merchant, transação `BEGIN ... READ ONLY`, verificação do `transaction_read_only=on`, timeout SQL e `ROLLBACK`. A cada registro alimenta o compilador V1/V2. Nenhuma tabela é alterada.
2. `scripts/product-knowledge-db-shadow.test.ts`: testes sintéticos garantem origem AWIN, limite por merchant, rollback em sucesso/erro, bloqueio se read-only não for comprovado, nenhuma modificação, saída somente agregada.
3. `scripts/uppulse_codespace_agent.py`: ação restrita **[UPPULSE-AGENT] AUDITAR_NOMES** aceita apenas SHA de commit completo. Confere clone auditado, porta 5436 e banco `uppulse_catalog`. Busca o commit explicitamente da branch fixa desta missão, valida um snapshot isolado e executa a análise com credenciais apenas em processo local. Publica estatísticas limitadas e termos candidatos, não nomes completos nem segredos.
4. `scripts/uppulse_codespace_agent.test.py`: testes sobre autorização dos parâmetros, verificação do clone antes do snapshot, não divulgação de informações privadas e ausência de SQL arbitrário.
5. `scripts/uppulse_bridge_install.sh`: aceita **somente** a branch canônica ou a branch fixa desta missão como fonte de instalação, e exige `FETCH_HEAD` correspondente para a segunda; preserva reinicialização controlada do agente instalado, sem alterar checkout ou outros servidores.
6. Workflow `.github/workflows/uppulse-knowledge-db-audit.yml`: testa Python, bash, TypeScript, contrato SQL, suíte unitária completa e build.

## Segurança, limites e interpretações
- A transação é somente leitura e encerrada por `ROLLBACK`; a execução não toca staging, Produto Mestre, pesquisa paga, ofertas, desconto, links ou Hostinger.
- Os títulos vêm do último conteúdo armazenado dos feeds AWIN no banco de homologação; não são uma atualização em tempo real dos feeds originais.
- A amostragem é limitada e ordenada pelo ID de registro; não constitui levantamento exaustivo. Famílias `KR7`, `Float Maxxi` e outras precisam de revisão com variantes, geração, códigos e conflitos antes de virar vocabulário oficial.
- O dicionário V1 **não foi modificado**; nenhuma fusão de duas lojas é permitida por assinatura textual ou tokens.
- A Issue do agente contém somente agregados, e a credencial de PostgreSQL não é incluída no relatório público.
- O código da ação foi publicado em branch isolada; **agente residente ainda não atualizado**. CI é diferente de teste real no Codespaces.

## Ativação ainda necessária
Não há terminal remoto exposto ao conector GitHub. O agente antigo (1.3.7) não aceita `AUDITAR_NOMES` e não pode atualizar seu próprio código pela Issue. Após CI e revisão de segurança, será necessária uma única atualização pelo instalador em execução explícita no Codespaces, sem `git checkout`, `pull`, `merge` ou `reset`. Depois o ChatGPT cria a Issue com o SHA final e lê seu resultado automaticamente. Não abrir a Issue antes de confirmar a atualização do agente e o SHA.

## Evidências e próximos gates
- Primeira leitura de estado real: Issue #126 `CATALOGO` sucesso, números acima.
- CI desta branch: conferir execução da workflow `UpPulse AWIN Name Audit - Read Only` para o SHA do código antes de solicitar instalação.
- Pendente: instalar agente atualizado, executar `AUDITAR_NOMES` no clone, registrar resultados reais por merchant, revisar manualmente propostas, atualizar vocabulário versionado com regressões e só então planejar eventual uso em Curadoria/Produto Mestre.
- Não foi publicado deploy de produção nem merge do PR #125 ou desta etapa.
