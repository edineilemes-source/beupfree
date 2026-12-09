#!/usr/bin/env bash
# UpPulse 37/21: safe one-command replacement for managed preview 5015.
# No git checkout/reset/merge, no database writes, no Hostinger deployment.
set -Eeuo pipefail
cd /workspaces/uppulse-homologacao/missao9/codigo
repo="edineilemes-source/beupfree"
branch="feat/uppulse-37-marcas-21-esportes-20261130"
ref="origin/$branch"
sha="$(git rev-parse --verify 'FETCH_HEAD^{commit}')"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "UPPULSE_PREVIEW_INVALID_SHA";exit 2; }
remote_sha="$(git ls-remote origin "refs/heads/$branch" | cut -f1)"
[[ "$sha" == "$remote_sha" ]] || { echo "UPPULSE_PREVIEW_REF_NOT_LATEST";exit 2; }
[[ "$(git rev-parse --verify "$ref")" == "$sha" ]] || {
 echo "UPPULSE_PREVIEW_REMOTE_REF_NOT_MATCHED";exit 2;
}
gh auth status >/dev/null 2>&1 || { echo "UPPULSE_PREVIEW_NO_GITHUB_AUTH";exit 2; }
# Reinstall only the owned restricted agent, necessary if Codespaces has
# stopped polling. Leave ports, checkout, curated data and postgres untouched.
git show "$sha:scripts/uppulse_bridge_install.sh" |
 UPPULSE_BRIDGE_SOURCE_REF="$ref" bash
# A stop request already exists from the assistant; honor it and do not create
# a competing stop Issue. If it has already finished, create a new stop task
# so this helper is idempotent on subsequent test cycles.
stop_issue="133"
stop_state="$(gh issue view "$stop_issue" --repo "$repo" --json state --jq '.state')"
if [[ "$stop_state" != OPEN ]]; then
 stop_url="$(gh issue create --repo "$repo" --title '[UPPULSE-AGENT] PARAR PREVIEW' --body '{"port":5015}')"
 stop_issue="${stop_url##*/}"
fi
echo "UPPULSE_PREVIEW_STOP_ISSUE: https://github.com/$repo/issues/$stop_issue"
stopped=0
for ((attempt=0;attempt<50;attempt++)); do
 state="$(gh issue view "$stop_issue" --repo "$repo" --json state --jq '.state')"
 if [[ "$state" == CLOSED ]];then
  last="$(gh issue view "$stop_issue" --repo "$repo" --json comments --jq '.comments[-1].body // ""')"
  [[ "$last" == SUCCESS:* ]] || { echo "UPPULSE_PREVIEW_STOP_BLOCKED";exit 2; }
  stopped=1;break
 fi
 sleep 3
done
((stopped)) || { echo "UPPULSE_PREVIEW_STOP_PENDING_ISSUE:$stop_issue";exit 2; }
echo "UPPULSE_PREVIEW_OLD_5015_STOPPED"
# Give the owned preview process time to release only its bound port.
# Never kill an unexpected listener or another Codespaces service.
port_free=0
for ((attempt=0;attempt<20;attempt++)); do
 if [[ -z "$(ss -ltnH sport = :5015)" ]];then port_free=1;break;fi
 sleep 1
done
((port_free)) || { echo "UPPULSE_PREVIEW_5015_STILL_OCCUPIED";exit 2; }
body="{\"commit\":\"$sha\",\"branch\":\"$branch\",\"port\":5015,\"profile\":\"basic\"}"
url="$(gh issue create --repo "$repo" --title '[UPPULSE-AGENT] PREVIEW' --body "$body")"
new_issue="${url##*/}"
echo "UPPULSE_PREVIEW_NEW_ISSUE: $url"
ready=0
for ((attempt=0;attempt<100;attempt++)); do
 state="$(gh issue view "$new_issue" --repo "$repo" --json state --jq '.state')"
 if [[ "$state" == CLOSED ]];then
  last="$(gh issue view "$new_issue" --repo "$repo" --json comments --jq '.comments[-1].body // ""')"
  [[ "$last" == *"SUCCESS: Preview OK HTTP 200"* ]] || {
   echo "UPPULSE_PREVIEW_NEW_BLOCKED_ISSUE:$new_issue";exit 2;
  }
  ready=1;break
 fi
 sleep 3
done
((ready)) || { echo "UPPULSE_PREVIEW_NEW_PENDING_ISSUE:$new_issue";exit 2; }
echo "UPPULSE_PREVIEW_37_21_READY: Codespaces PORTS -> 5015 -> Open in Browser"
echo "VERIFY_UI_BANNER: HOMOLOGAÇÃO 5015 — 37 marcas selecionadas · 21 esportes"
echo "UPPULSE_PREVIEW_INVARIANTS: checkout preserved; 5013 untouched; DB read-only"
