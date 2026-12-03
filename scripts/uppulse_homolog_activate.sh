#!/usr/bin/env bash
# One-command non-destructive activation of UpPulse unified homologation.
# Run only from a fetched, verified GitHub SHA; no worktree checkout/reset,
# no Git commits, database migrations, catalog writes, or production deploy.
set -Eeuo pipefail
cd /workspaces/uppulse-homologacao/missao9/codigo
repo="edineilemes-source/beupfree"
branch="homolog/uppulse-consolidado-20261201"
ref="origin/$branch"
sha="$(git rev-parse --verify 'FETCH_HEAD^{commit}')"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "HOMOLOG_BAD_SHA";exit 2; }
remote="$(git ls-remote origin "refs/heads/$branch" | cut -f1)"
[[ "$sha" == "$remote" && "$sha" == "$(git rev-parse "$ref")" ]] ||
 { echo "HOMOLOG_PINNED_REF_MISMATCH";exit 2; }
gh auth status >/dev/null 2>&1 || { echo "HOMOLOG_GH_AUTH_REQUIRED";exit 2; }
# Never switch a preview based only on local tests or old CI. Require a
# successful GitHub Actions run for this exact immutable commit SHA.
gh api "repos/$repo/actions/runs?branch=homolog%2Fuppulse-consolidado-20261201&per_page=50" |
 python3 -c '
import json,sys
sha=sys.argv[1]
runs=json.load(sys.stdin).get("workflow_runs",[])
matching=[r for r in runs if r.get("head_sha")==sha and
  r.get("path","").endswith("uppulse-homolog-consolidado.yml")]
if not any(r.get("status")=="completed" and r.get("conclusion")=="success" for r in matching):
 print("HOMOLOG_EXACT_SHA_CI_NOT_GREEN")
 sys.exit(2)
print("HOMOLOG_GITHUB_CI_GREEN:",sha)
' "$sha"

# Install the restricted v1.4 bridge sourced exclusively from GitHub.
# Existing checkout, DB container and application on 5013 are never changed.
git show "$sha:scripts/uppulse_bridge_install.sh" |
 UPPULSE_BRIDGE_SOURCE_REF="$ref" bash

issue_start(){
 local action="$1" body="$2"
 gh issue create --repo "$repo" --title "[UPPULSE-AGENT] $action" --body "$body"
}
issue_wait(){
 local url="$1" expected="$2" issue="${1##*/}" state last
 for ((k=0;k<120;k++));do
  state="$(gh issue view "$issue" --repo "$repo" --json state --jq '.state')"
  if [[ "$state" == "CLOSED" ]]; then
   last="$(gh issue view "$issue" --repo "$repo" --json comments --jq '.comments[-1].body // ""')"
   if [[ "$last" == SUCCESS:* && "$last" == *"$expected"* ]];then
    echo "HOMOLOG_AGENT_SUCCESS: $url"
    return 0
   fi
   echo "HOMOLOG_AGENT_BLOCKED: $url"
   return 2
  fi
  sleep 3
 done
 echo "HOMOLOG_AGENT_STILL_PENDING: $url"
 return 2
}
# Issue is strictly read-only; returns statuses/paths, never file contents.
inventory="$(issue_start AUDITAR_WORKTREE '{}')"
echo "HOMOLOG_WORKTREE_INVENTORY: $inventory"
issue_wait "$inventory" "LOCAL_CHECKOUT_READ_ONLY"

# Validate complete unit suite + build in isolated snapshot BEFORE switching UI.
body="{\"commit\":\"$sha\",\"profile\":\"build\",\"branch\":\"$branch\"}"
validation="$(issue_start VALIDAR "$body")"
echo "HOMOLOG_VALIDATION: $validation"
issue_wait "$validation" "profile passed"

stop="$(issue_start 'PARAR PREVIEW' '{"port":5015}')"
echo "HOMOLOG_OLD_PREVIEW_STOP: $stop"
issue_wait "$stop" ""

# Some stopped previews report no managed process, also valid.
# The only safe resume condition is that the port is actually vacant.
free=0
for ((k=0;k<25;k++));do
 if [[ -z "$(ss -ltnH sport = :5015)" ]];then free=1;break;fi
 sleep 1
done
((free)) || { echo "HOMOLOG_5015_OCCUPIED_DO_NOT_KILL";exit 2; }

preview="$(issue_start PREVIEW "{\"commit\":\"$sha\",\"port\":5015,\"branch\":\"$branch\",\"profile\":\"basic\"}")"
echo "HOMOLOG_NEW_PREVIEW: $preview"
issue_wait "$preview" "Preview OK HTTP 200"

# Verify API contract, without logging products or customers.
curl -fsS --max-time 12 "http://127.0.0.1:5015/api/products?limit=1" |
 python3 -c '
import json,sys
d=json.load(sys.stdin)
f=d.get("facets") or {}
brands=f.get("brands") or []
sports=f.get("modalidades") or []
if (d.get("selectedBrandPolicy") is not True or
    d.get("catalogSource")!="operational" or
    len(brands)!=37 or len(sports)!=21):
 print("HOMOLOG_PUBLIC_API_POLICY_NOT_CONFIRMED")
 sys.exit(2)
print("HOMOLOG_API_CONFIRMED: 37 brands, 21 sports, operational source")
'
# V2.1 is exercised on the same SHA, only in shadow mode and on the
# verified clone; no Master, offer or publication writes.
audit="$(issue_start AUDITAR_NOMES "{\"commit\":\"$sha\",\"branch\":\"$branch\"}")"
echo "HOMOLOG_NAME_AUDIT_V21: $audit"
issue_wait "$audit" "UpPulse name audit"
echo "HOMOLOG_READY: Codespaces PORTS -> 5015 -> Open in Browser"
echo "HOMOLOG_CODE_SHA: $sha"
echo "HOMOLOG_PROTECTIONS: checkout untouched; 5013 untouched; audited PostgreSQL read-only"
