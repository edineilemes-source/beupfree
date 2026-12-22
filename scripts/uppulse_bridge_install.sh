#!/usr/bin/env bash
# One-time non-destructive install; the first manual command is unavoidable
# because GitHub repository access alone cannot run a terminal in Codespaces.
set -Eeuo pipefail
cd /workspaces/uppulse-homologacao/missao9/codigo
ref="${UPPULSE_BRIDGE_SOURCE_REF:-origin/main}"
case "$ref" in
  origin/feat/uppulse-missao10-supercatalogo|origin/feat/uppulse-conhecimento-auditoria-feeds-reais-20261130|origin/feat/uppulse-37-marcas-21-esportes-20261130|origin/homolog/uppulse-consolidado-20261201|origin/main) ;;
  *) echo "BRIDGE_SOURCE_BRANCH_NOT_APPROVED";exit 2 ;;
esac
if [[ "$ref" == origin/main || "$ref" == origin/feat/uppulse-conhecimento-auditoria-feeds-reais-20261130 || "$ref" == origin/feat/uppulse-37-marcas-21-esportes-20261130 || "$ref" == origin/homolog/uppulse-consolidado-20261201 ]];then
  if [[ "$(git rev-parse "$ref" 2>/dev/null)" != "$(git rev-parse FETCH_HEAD 2>/dev/null)" ]];then
    echo "BRIDGE_SOURCE_SHA_MISMATCH";exit 2
  fi
fi
target="$HOME/.local/share/uppulse-bridge"
# Worktrees can use a .git FILE. Ask Git for the actual metadata directory.
git_dir="$(git rev-parse --absolute-git-dir 2>/dev/null)" || {
 echo "BRIDGE_GIT_METADATA_NOT_FOUND"; exit 2;
}
if [[ ! -d "$git_dir" ]]; then
 echo "BRIDGE_GIT_METADATA_INVALID"; exit 2
fi
state="$git_dir/uppulse-bridge"
mkdir -p "$target" "$state"
if ! command -v gh >/dev/null || ! command -v python3 >/dev/null; then
 echo "BRIDGE_NEEDS_GH_AND_PYTHON3: no changes made to running services";exit 2
fi
if ! gh auth status >/dev/null 2>&1; then
 echo "BRIDGE_GH_NOT_AUTHENTICATED: sign into gh in Codespaces first";exit 2
fi
git show "$ref:scripts/uppulse_bridge_doctor.py" > "$target/uppulse_bridge_doctor.py"
echo "=== AGENT DEPENDENCY AND VERSION PREFLIGHT ==="
python3 "$target/uppulse_bridge_doctor.py"
old_checksum=""
if [[ -f "$target/uppulse_codespace_agent.py" ]]; then
 old_checksum="$(sha256sum "$target/uppulse_codespace_agent.py" | cut -d' ' -f1)"
fi
git show "$ref:scripts/uppulse_codespace_agent.py" > "$target/uppulse_codespace_agent.py.new"
git show "$ref:scripts/sql/uppulse-model-multistore.sql" > "$target/uppulse-model-multistore.sql.new"
mv "$target/uppulse-model-multistore.sql.new" "$target/uppulse-model-multistore.sql"
python3 -m py_compile "$target/uppulse_codespace_agent.py.new"
new_checksum="$(sha256sum "$target/uppulse_codespace_agent.py.new" | cut -d' ' -f1)"
mv "$target/uppulse_codespace_agent.py.new" "$target/uppulse_codespace_agent.py"
git show "$ref:scripts/uppulse_bridge_ensure.sh" > "$target/uppulse_bridge_ensure.sh"
chmod u+x "$target/uppulse_bridge_ensure.sh"
# Recovery on next terminal attach. Does not claim to wake a stopped Codespace.
hook='[[ -f "$HOME/.local/share/uppulse-bridge/uppulse_bridge_ensure.sh" ]] && bash "$HOME/.local/share/uppulse-bridge/uppulse_bridge_ensure.sh" >/dev/null 2>&1 || true'
if ! grep -Fqx "$hook" "$HOME/.bashrc" 2>/dev/null; then
 printf '\n# UpPulse Codespaces bridge: restore on interactive terminal attach\n%s\n' "$hook" >> "$HOME/.bashrc"
fi
# Determine ownership from /proc rather than trusting a potentially stale PID file.
# The prior upgrade left the original process holding singleton.lock while
# agent.pid was overwritten by the failed second launch.
mapfile -t bridge_pids < <(python3 - "$target/uppulse_codespace_agent.py" <<'PY'
import os,sys
agent=sys.argv[1]
for item in os.listdir("/proc"):
 if not item.isdigit(): continue
 try:
  raw=open("/proc/"+item+"/cmdline","rb").read().split(bytes([0]))
  args=[a.decode("utf-8","replace") for a in raw if a]
  if args and args[-1]==agent and os.path.basename(args[0]).startswith("python"):
   print(item)
 except (OSError,PermissionError): pass
PY
)
# It is possible to have duplicate UpPulse agents after a stale pidfile.
# These PIDs were discovered by exact executable + script pathname, not by a
# broad process-name match; terminate only these specifically owned agents.
if (( ${#bridge_pids[@]} > 0 )); then
 echo "UPPULSE_BRIDGE_OWNED_PIDS: ${bridge_pids[*]}"
 for pid in "${bridge_pids[@]}"; do
  # Re-check ownership at signal time to avoid terminating a reused PID.
  if [[ -r "/proc/$pid/cmdline" ]] && python3 - "$pid" "$target/uppulse_codespace_agent.py" <<'PY'
import os,sys
pid,agent=sys.argv[1:]
try:
 args=[x.decode("utf-8","replace") for x in open("/proc/"+pid+"/cmdline","rb").read().split(bytes([0])) if x]
except OSError: sys.exit(1)
sys.exit(0 if args and args[-1]==agent and os.path.basename(args[0]).startswith("python") else 1)
PY
  then
   kill -TERM "$pid"
  fi
 done
 for attempt in {1..30};do
  alive=0
  for pid in "${bridge_pids[@]}";do
   if kill -0 "$pid" 2>/dev/null;then
    # Zombie process has already released its singleton lock.
    stat="$(ps -o stat= -p "$pid" 2>/dev/null || true)"
    if [[ "$stat" != Z* ]];then alive=1;fi
   fi
  done
  if (( alive == 0 ));then break;fi
  sleep 0.2
 done
 if (( alive != 0 ));then
  echo "UPPULSE_BRIDGE_OLD_PROCESS_STILL_RUNNING: no duplicate will be started";exit 2
 fi
fi
UPPULSE_BRIDGE_STATE_DIR="$state" nohup python3 -u "$target/uppulse_codespace_agent.py" >>"$state/bridge.log" 2>&1 </dev/null &
echo "$!" > "$state/agent.pid"
sleep 3
if ! kill -0 "$(cat "$state/agent.pid")" 2>/dev/null;then
 echo "UPPULSE_BRIDGE_START_FAILED: inspect $state/bridge.log"
 exit 2
fi
if ! tail -20 "$state/bridge.log" | grep -q UPPULSE_BRIDGE_READY;then
 echo "UPPULSE_BRIDGE_PENDING: check log $state/bridge.log"
 exit 2
fi
echo "UPPULSE_BRIDGE_READY: GitHub Issues queue active (after dependency preflight)"
echo "Actions: STATUS, RECUPERAR_BANCOS (existing verified PostgreSQL containers only), VALIDAR, PREVIEW (5011-5016; main=5016), PREVIEW_NETSHOES (private 5017, main SHA), AUDITAR_CARDS_MULTILOJA (read-only active 5017), AUDITAR_CANDIDATOS_MODELOS (read-only model research), CAPTURAR_HISTORICO_MODELOS (isolated 5438, explicit capture), PREVIEW_MODELOS_NETSHOES (private 5017, verified index), AUDITAR_MASTER_NETSHOES (read-only, main SHA, no restart), AUDITAR_NUMERACAO_NETSHOES, MEDIR_VITRINE_NETSHOES, MEDIR_VITRINE_MODELOS (private 5017, bounded read-only load), HOMOLOGAR_MODELOS, PARAR PREVIEW, INTEGRAR_AWIN, AUDITAR_NOMES, AUDITAR_WORKTREE, AUDITAR_FEEDS_AWIN, DIAGNOSTICAR_FEEDS_AWIN, PLANEJAR_ATUALIZACAO_AWIN, PLANEJAR_PRESENCA_AWIN (read-only catalog), ATUALIZAR_PRECOS_AWIN_CLONE (verified clone only)"
echo "Catalog writes only through owner-authorized INTEGRAR_AWIN or ATUALIZAR_PRECOS_AWIN_CLONE on verified clone; no reset/checkout/commit/push"
echo
echo "Recovery installed on terminal attach; stopped Codespace still requires opening the workspace; postStart rebuild hook not yet verified"
# The normal path is now fully inside the Curadoria interface. The Issue
# action remains an explicitly authorised recovery tool, not the standard flow.
echo "UPPULSE_CURADORIA_5013: upload -> staging -> automatic guarded publication -> catalog. No GitHub Issue needed for new feeds."
echo "INTEGRAR_AWIN remains an exceptional recovery action only; it is NOT the Curadoria workflow."
