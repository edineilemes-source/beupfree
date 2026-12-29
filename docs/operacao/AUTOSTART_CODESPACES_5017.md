# Inicialização automática da homologação 5017

A configuração `.devcontainer/devcontainer.json` mantém a imagem padrão do GitHub Codespaces (não troca a imagem nem configura volumes novos). Encaminha somente a porta 5017, com a visibilidade privada padrão, e executa `scripts/uppulse_bridge_post_start.sh` no evento postStart. O hook aguarda autenticação do gh e o Docker existente, então solicita a execução da ponte instalada pelo proprietário. A ponte recupera os três bancos verificados e o último snapshot aceito; não captura outro índice, não altera os bancos de origem e não publica produção. Se não houver ponte instalada, o hook informa isso e não provisiona dados.

## Codespace atual (sem rebuild)

O Codespace já existente usa uma configuração efetiva anterior à inclusão do devcontainer no GitHub. Não reconstruir automaticamente: arquivos fora de /workspaces, inclusive instalação da ponte, configurações privadas e armazenamento do Docker, podem ser afetados. Confirmar a configuração efetiva e realizar backup/restauração verificáveis antes de qualquer rebuild.

Para uso pelo editor enquanto não se homologa postStart no container existente, a tarefa VS Code em `.vscode/tasks.json` executa o mesmo hook ao abrir a pasta (runOn: folderOpen). É necessário que a pasta realmente aberta no editor contenha ambos os arquivos, e que seu proprietário autorize tarefas automáticas nessa pasta uma única vez. Não executar git pull/reset no checkout de trabalho divergente; o proprietário pode adicionar somente os dois arquivos a partir do SHA oficial, sem sobrescrever configuração preexistente. Instalador explícito (uma vez, ajuste a pasta ao editor realmente aberto, não a um checkout escolhido arbitrariamente):
```bash
cd /workspaces/uppulse-homologacao/missao9/codigo
git fetch origin main &&
git show origin/main:scripts/uppulse_enable_editor_autostart.sh | bash -s -- /workspaces/beupfree
```
O instalador recusa arquivos divergentes ou symlinks; não modifica o checkout operacional, não executa git checkout e não reinicia os bancos. Depois, no VS Code, abra essa pasta e autorize Tasks: Manage Automatic Tasks in Folder -> Allow Automatic Tasks, uma vez. Isso permite reinicialização pelo editor sem terminal e sem reconstrução. Não equivale a postStart headless.

A instalação já existente também mantém a recuperação por abertura de terminal como contingência. O script ensure serializa chamadas simultâneas por lock; lotes, credenciais, volumes e catálogo não são alterados.

## Gate operacional

- CI: testes de ausência da instalação, espera de dependências, falha explícita e contrato do hook/porta.
- Não declarar postStart homologado no Codespace existente até aplicar sua configuração efetiva com proteção dos dados e executar um ciclo real de suspensão/início **sem abrir terminal**; conferir 5017 HTTP 200/API do SHA homologado e logs da ponte.
- A tarefa de editor também exige comprovação real após fechar/iniciar o Codespace e não abrir terminal.
- A porta não acorda uma VM desligada. Aguardar a recuperação da VM, Docker, PostgreSQL e snapshot após iniciar o Codespace.
- Não usar a homologação como servidor de produção.
