# UpPulse — retomada da homologação 5015 após Codespaces parar

**Motivo:** o Codespaces desligou, consequentemente seu processo Node no preview 5015 deixou de existir. O antigo hook `uppulse_bridge_ensure.sh` religava o agente no attach de terminal, mas **não restaurava a aplicação da 5015**. A porta pode aparecer como Inactive até que haja novamente um listener HTTP.

**Solução versionada no GitHub:**
- `scripts/uppulse_homolog_autostart_install.sh` — instalação inicial, uma vez, dentro de um Codespace reaberto. Pina SHA da branch de homologação, exige CI verde do SHA, instala o agente restrito, copia script de retomada ao HOME, registra hook idempotente em `~/.bashrc` e tenta configurar `remote.autoForwardPorts=true` e `remote.portsAttributes["5015"].onAutoForward="openBrowser"` sem alterar outras preferências de VS Code. Nada é publicado na produção.
- `scripts/uppulse_homolog_autoresume_5015.sh` — usado no boot de um **terminal Codespaces** e na instalação inicial. Abre lock exclusivo no gitdir para não criar solicitações duplicadas, confirma CI do **último commit remoto da branch**, verifica se a 5015 já atende a API, confirma GH/Docker, somente inicia contêiner já existente `beupfree-catalog-pg17-audit` se estiver parado, recupera o agente restrito, e enfileira uma única `[UPPULSE-AGENT] PREVIEW` para o SHA. O agente continua sendo responsável por verificar identidade/contagem do clone, SQL read-only, snapshots imutáveis e portas permitidas. Não altera 5013, branches, Produto Mestre, ofertas, dumps, devcontainer, bancos ou código local.
- CI de homologação valida sintaxe Bash, contrato estático de segurança, suíte unitária e build.

## Ação inicial depois de abrir o Codespaces pela interface do GitHub

No terminal do Codespace reaberto (uma vez):

```bash
cd /workspaces/uppulse-homologacao/missao9/codigo && \
git fetch --no-tags origin homolog/uppulse-consolidado-20261201 && \
git show FETCH_HEAD:scripts/uppulse_homolog_autostart_install.sh | bash
```

Depois, usar **PORTS → 5015 → Open in Browser** e `/homologacao`. O instalador tenta iniciar o ambiente agora; nos próximos **attaches de terminal**, tenta fazê-lo novamente de forma automática e sem tocar nos serviços já ativos.

**Como conferir o estado, sem alterar nada:**
```bash
cd /workspaces/uppulse-homologacao/missao9/codigo
ss -ltnH sport = :5015
curl -fsS -o /dev/null -w '%{http_code}\n' --max-time 8 'http://127.0.0.1:5015/api/products?limit=1'
```

## Limitações honestas

1. **O chat e o agente dentro do Codespaces não acordam um Codespace desligado.** O usuário precisa abrir/iniciar a máquina Codespaces pelo GitHub. O agente não executa enquanto o Codespaces está parado.
2. O hook `~/.bashrc` funciona ao **abrir um terminal**, não é um `postStartCommand` do contêiner. Quando abrir Codespaces sem terminal, a aplicação não tem garantia de estar ativa. Para retorno autônomo no boot **sem terminal**, identificar previamente a configuração `devcontainer.json` efetiva (não versionada nesta branch), preservar funcionalidades e banco, e instalar/testar um `postStartCommand` no devcontainer correto.
3. Modificações em devcontainer de Codespace já existente exigem rebuild. Por orientação da própria documentação GitHub, rebuild pode descartar modificações fora de `/workspaces` (como hook no HOME). Não executar rebuild nem full rebuild antes de backup externo PostgreSQL/feeds e conciliação das cinco alterações locais.
4. Port forward não substitui processo em escuta; o VS Code pode exigir reabrir a aba **PORTS** ou reenquadrar autenticação no GitHub.
5. Caso falhe, registrar código de erro `UPPULSE_AUTOSTART_*` em Issue apropriada; **não** dar `docker rm`, `git reset`, `git clean`, reaplicar feeds ou substituir banco para fazer a porta responder.
6. Um `gh issue create` com PREVIEW só é processado após o agente estar ativo no Codespace. O instalador apenas restaura a aplicação; não configura disponibilidade 24/7 nem impede suspensão automática por inatividade.

Referências oficiais GitHub: `https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace`, `https://docs.github.com/en/codespaces/setting-up-your-project-for-codespaces/adding-a-dev-container-configuration/introduction-to-dev-containers`, `https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle`.
