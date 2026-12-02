#!/usr/bin/env bash
# Install safe resume-on-terminal-attach for current UpPulse Codespaces.
# This does NOT rebuild/checkout/reset the current Codespace or change 5013.
set -Eeuo pipefail
root="/workspaces/uppulse-homologacao/missao9/codigo"
repo="edineilemes-source/beupfree"
branch="homolog/uppulse-consolidado-20261201"
ref="origin/$branch"
cd "$root"
for cmdname in git gh python3;do
 command -v "$cmdname" >/dev/null || { echo "UPPULSE_AUTOSTART_INSTALL_NEEDS:$cmdname";exit 2; }
done
gh auth status >/dev/null 2>&1 || { echo "UPPULSE_AUTOSTART_INSTALL_GH_AUTH_REQUIRED";exit 2; }
# Fetch only GitHub metadata; local branch, uncommitted files and DB untouched.
git fetch --no-tags origin "$branch"
sha="$(git rev-parse 'FETCH_HEAD^{commit}')"
remote_sha="$(git ls-remote origin "refs/heads/$branch" | cut -f1)"
tracking_sha="$(git rev-parse "$ref")"
[[ "$sha" =~ ^[0-9a-f]{40}$ && "$sha" == "$remote_sha" && "$sha" == "$tracking_sha" ]] ||
 { echo "UPPULSE_AUTOSTART_INSTALL_PIN_MISMATCH";exit 2; }
if ! gh api "repos/$repo/actions/runs?branch=homolog%2Fuppulse-consolidado-20261201&per_page=70" |
 python3 -c '
import json,sys
sha=sys.argv[1]
runs=json.load(sys.stdin).get("workflow_runs",[])
sys.exit(0 if any(r.get("head_sha")==sha and r.get("status")=="completed" and
 r.get("conclusion")=="success" and
 str(r.get("path","")).endswith("uppulse-homolog-consolidado.yml")
 for r in runs) else 1)
' "$sha";then
 echo "UPPULSE_AUTOSTART_INSTALL_GITHUB_CI_NOT_GREEN"
 exit 2
fi
echo "UPPULSE_AUTOSTART_VERIFIED_SHA: $sha"
# Restore/update only the existing restricted Issues agent and approved hook.
git show "$sha:scripts/uppulse_bridge_install.sh" |
 UPPULSE_BRIDGE_SOURCE_REF="$ref" bash
target="$HOME/.local/share/uppulse-bridge"
mkdir -p "$target"
git show "$sha:scripts/uppulse_homolog_autoresume_5015.sh" > "$target/uppulse_homolog_autoresume_5015.sh"
chmod u+x "$target/uppulse_homolog_autoresume_5015.sh"
hook='[[ -x "$HOME/.local/share/uppulse-bridge/uppulse_homolog_autoresume_5015.sh" ]] && ( nohup bash "$HOME/.local/share/uppulse-bridge/uppulse_homolog_autoresume_5015.sh" >>"/workspaces/uppulse-homologacao/missao9/codigo/.git/uppulse-autoresume-5015.log" 2>&1 </dev/null & ) || true'
# Use the versioned path in HOME for the log; worktrees might have .git FILE.
gitdir="$(git rev-parse --absolute-git-dir)"
state="$gitdir/uppulse-bridge"
mkdir -p "$state"
hook='[[ -x "$HOME/.local/share/uppulse-bridge/uppulse_homolog_autoresume_5015.sh" ]] && ( nohup bash "$HOME/.local/share/uppulse-bridge/uppulse_homolog_autoresume_5015.sh" >/dev/null 2>&1 </dev/null & ) || true'
if ! grep -Fqx "$hook" "$HOME/.bashrc" 2>/dev/null;then
 printf '\n# UpPulse 5015: safe recovery when a Codespaces terminal attaches\n%s\n' "$hook" >> "$HOME/.bashrc"
fi
# Port forwarding is separate from starting the HTTP server. Update only
# matching VS Code user-level settings (if valid JSON); preserve every other
# setting. Do NOT expose this preview publicly or modify sharing visibility.
python3 - <<'PY'
import json,os,pathlib,tempfile
p=pathlib.Path.home()/".vscode-remote/data/Machine/settings.json"
try:
 data=json.loads(p.read_text()) if p.is_file() else {}
 if not isinstance(data,dict):raise ValueError("settings not a JSON object")
 attrs=data.get("remote.portsAttributes",{})
 if not isinstance(attrs,dict):raise ValueError("portsAttributes not an object")
 existing=attrs.get("5015",{})
 if not isinstance(existing,dict):raise ValueError("5015 attributes not an object")
 attrs["5015"]={**existing,"label":"UpPulse Homologacao","onAutoForward":"openBrowser"}
 data["remote.portsAttributes"]=attrs
 data["remote.autoForwardPorts"]=True
 p.parent.mkdir(parents=True,exist_ok=True)
 fd,temp=tempfile.mkstemp(prefix="uppulse-vscode-settings-",dir=str(p.parent))
 try:
  with os.fdopen(fd,"w") as f:
   json.dump(data,f,ensure_ascii=False,indent=2);f.write("\n")
  if p.exists():os.chmod(temp,p.stat().st_mode & 0o777)
  os.replace(temp,p)
 except BaseException:
  try:os.unlink(temp)
  except OSError:pass
  raise
 print("UPPULSE_AUTOSTART_VSCODE_FORWARD_5015_CONFIGURED")
except (ValueError,OSError) as exc:
 # Fail safely for VS Code JSONC/comments and leave user preferences intact.
 print("UPPULSE_AUTOSTART_VSCODE_SETTINGS_UNCHANGED: configure forwarding in PORTS tab")
PY
echo "UPPULSE_AUTOSTART_INSTALLED: next terminal attach will restore 5015"
echo "UPPULSE_AUTOSTART_GUARD: no devcontainer rebuild, no checkout, no DB import, 5013 untouched"
echo "UPPULSE_AUTOSTART_STARTING_NOW"
bash "$target/uppulse_homolog_autoresume_5015.sh"
