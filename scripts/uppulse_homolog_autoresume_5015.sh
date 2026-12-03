#!/usr/bin/env bash
# Recover only UpPulse homologation 5015 after a Codespaces stop/start.
# Safe for shell attach and devcontainer postStart. NEVER changes checkout,
# production, Curadoria 5013, Master data, Docker volumes or other ports.
set -Eeuo pipefail
root="/workspaces/uppulse-homologacao/missao9/codigo"
branch="homolog/uppulse-consolidado-20261201"
repo="edineilemes-source/beupfree"
port="5015"
clone="beupfree-catalog-pg17-audit"
[[ -d "$root" ]] || { echo "UPPULSE_AUTOSTART_CHECKOUT_MISSING";exit 2; }
for c in git gh docker curl ss flock python3;do
 command -v "$c" >/dev/null || { echo "UPPULSE_AUTOSTART_DEPENDENCY_MISSING:$c";exit 2; }
done
gitdir="$(git -C "$root" rev-parse --absolute-git-dir 2>/dev/null)" ||
 { echo "UPPULSE_AUTOSTART_GITDIR_MISSING";exit 2; }
remote_url="$(git -C "$root" remote get-url origin 2>/dev/null)" || exit 2
[[ "$remote_url" == *"github.com/edineilemes-source/beupfree"* ]] ||
 { echo "UPPULSE_AUTOSTART_WRONG_REPO";exit 2; }
state="$gitdir/uppulse-bridge"
mkdir -p "$state"
exec 9>"$state/autoresume-5015.lock"
flock -n 9 || { echo "UPPULSE_AUTOSTART_ALREADY_RUNNING";exit 0; }
[[ ! -f "$state/autoresume-5015.disabled" ]] ||
 { echo "UPPULSE_AUTOSTART_DISABLED_BY_OWNER";exit 0; }
is_listening(){ [[ -n "$(ss -ltnH sport = :$port 2>/dev/null)" ]]; }
api_ok(){
  curl -fsS --max-time 9 "http://127.0.0.1:$port/api/products?limit=1" 2>/dev/null |
    python3 -c '
import json,sys
try:d=json.load(sys.stdin)
except (ValueError,UnicodeError):sys.exit(1)
f=d.get("facets") or {}
sys.exit(0 if d.get("catalogSource")=="operational" and
 d.get("selectedBrandPolicy") is True and
 d.get("demonstrative") is False and
 len(f.get("brands") or [])==37 and
 len(f.get("modalidades") or [])==21 else 1)
' 2>/dev/null
}
if api_ok;then
 echo "UPPULSE_AUTOSTART_5015_READY: existing application HTTP 200"
 exit 0
fi
if is_listening;then
 echo "UPPULSE_AUTOSTART_PORT_BUSY: no process terminated or replaced"
 exit 2
fi
gh auth status >/dev/null 2>&1 ||
 { echo "UPPULSE_AUTOSTART_GITHUB_AUTH_REQUIRED";exit 2; }
remote_sha="$(git -C "$root" ls-remote origin "refs/heads/$branch" | cut -f1)" || exit 2
[[ "$remote_sha" =~ ^[0-9a-f]{40}$ ]] ||
 { echo "UPPULSE_AUTOSTART_REMOTE_SHA_INVALID";exit 2; }
# Never start unpublished code: require GitHub CI SUCCESS on exact immutable SHA.
if ! gh api "repos/$repo/actions/runs?branch=homolog%2Fuppulse-consolidado-20261201&per_page=70" |
 python3 -c '
import json,sys
sha=sys.argv[1]
runs=json.load(sys.stdin).get("workflow_runs",[])
ok=any(r.get("head_sha")==sha and r.get("status")=="completed" and
 r.get("conclusion")=="success" and
 str(r.get("path","")).endswith("uppulse-homolog-consolidado.yml") for r in runs)
sys.exit(0 if ok else 1)
' "$remote_sha";then
 echo "UPPULSE_AUTOSTART_EXACT_SHA_CI_NOT_GREEN"
 exit 2
fi
# The audited PostgreSQL clone is an existing container. Start it if stopped,
# but never create/recreate containers, drop data, migrate or open write API.
for i in 1 2 3 4 5 6 7 8 9 10;do
 docker info >/dev/null 2>&1 && break
 sleep 2
done
docker info >/dev/null 2>&1 ||
 { echo "UPPULSE_AUTOSTART_DOCKER_NOT_READY";exit 2; }
status="$(docker inspect --format '{{.State.Status}}' "$clone" 2>/dev/null || true)"
[[ -n "$status" ]] ||
 { echo "UPPULSE_AUTOSTART_AUDIT_CLONE_NOT_FOUND";exit 2; }
if [[ "$status" != "running" ]];then
 [[ "$status" == "exited" || "$status" == "created" ]] ||
  { echo "UPPULSE_AUTOSTART_AUDIT_CLONE_BAD_STATE";exit 2; }
 docker start "$clone" >/dev/null ||
  { echo "UPPULSE_AUTOSTART_CLONE_START_FAILED";exit 2; }
 echo "UPPULSE_AUTOSTART_EXISTING_AUDIT_CLONE_STARTED"
fi
# The existing restricted bridge remains responsible for SHA verification,
# schema/read-only safeguards, and owned-process supervision.
agent="$HOME/.local/share/uppulse-bridge/uppulse_codespace_agent.py"
ensure="$HOME/.local/share/uppulse-bridge/uppulse_bridge_ensure.sh"
[[ -f "$agent" && -f "$ensure" ]] ||
 { echo "UPPULSE_AUTOSTART_AGENT_NOT_INSTALLED";exit 2; }
bash "$ensure" >/dev/null ||
 { echo "UPPULSE_AUTOSTART_AGENT_RESTORE_FAILED";exit 2; }
# A preexisting queue item for this exact commit must be reused; no new
# duplicate Issue on simultaneous shell attach, and no command in Issue body.
issues="$(gh issue list --repo "$repo" --state open --limit 100 --json title,body,number)" ||
 { echo "UPPULSE_AUTOSTART_QUEUE_CHECK_FAILED";exit 2; }
queue="$(printf '%s' "$issues" | python3 -c '
import json,sys
sha=sys.argv[1]
try:items=json.load(sys.stdin)
except (ValueError,UnicodeError):sys.exit(2)
current=0;other=0
for item in items:
 if item.get("title")!="[UPPULSE-AGENT] PREVIEW":continue
 try:d=json.loads(item.get("body") or "{}")
 except (TypeError,ValueError):continue
 if d.get("port")!=5015:continue
 if d.get("commit")==sha:current+=1
 else:other+=1
print(str(current)+" "+str(other))
' "$remote_sha")" ||
 { echo "UPPULSE_AUTOSTART_QUEUE_PARSE_FAILED";exit 2; }
read -r pending other <<<"$queue"
[[ "$pending" =~ ^[0-9]+$ && "$other" =~ ^[0-9]+$ ]] ||
 { echo "UPPULSE_AUTOSTART_QUEUE_CHECK_FAILED";exit 2; }
(( other == 0 )) || { echo "UPPULSE_AUTOSTART_OTHER_5015_PREVIEW_QUEUED";exit 2; }
if (( pending == 0 ));then
 payload="$(printf '{"commit":"%s","branch":"%s","port":5015,"profile":"basic"}' "$remote_sha" "$branch")"
 issue="$(gh issue create --repo "$repo" --title "[UPPULSE-AGENT] PREVIEW" --body "$payload")" ||
  { echo "UPPULSE_AUTOSTART_QUEUE_CREATE_FAILED";exit 2; }
 echo "UPPULSE_AUTOSTART_PREVIEW_QUEUED: $issue"
else
 echo "UPPULSE_AUTOSTART_PREVIEW_ALREADY_QUEUED"
fi
# Non-interactive hook: retry an HTTP check within a bounded window. Never
# kill an unknown listener and never queue a second preview automatically.
for ((i=0;i<80;i++));do
 if api_ok;then
  echo "UPPULSE_AUTOSTART_5015_READY: API HTTP 200; Codespaces PORTS -> 5015"
  exit 0
 fi
 if is_listening;then
  # A managed launch can bind the port before the catalog finishes loading.
  :
 fi
 sleep 2
done
echo "UPPULSE_AUTOSTART_PREVIEW_PENDING_OR_BLOCKED: see latest [UPPULSE-AGENT] PREVIEW issue in GitHub"
exit 2
