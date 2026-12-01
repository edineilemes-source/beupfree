#!/usr/bin/env bash
# Launch one non-destructive 37-brand / 21-sport consumer preview by restricted agent.
# Usage from current Codespace:
# git fetch origin feat/uppulse-37-marcas-21-esportes-20261130 &&
# git show FETCH_HEAD:scripts/uppulse_preview_37_21_start.sh | bash
set -Eeuo pipefail
cd /workspaces/uppulse-homologacao/missao9/codigo
repo="edineilemes-source/beupfree"
branch="feat/uppulse-37-marcas-21-esportes-20261130"
ref="origin/$branch"
sha="$(git rev-parse --verify FETCH_HEAD^{commit})"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "PREVIEW_BAD_COMMIT"; exit 2; }
# Confirm the selected ref, with no arbitrary URLs, paths or commands.
remote_sha="$(git ls-remote origin "refs/heads/$branch" | cut -f1)"
[[ "$remote_sha" == "$sha" ]] || { echo "PREVIEW_FETCH_STALE";exit 2; }
[[ "$(git rev-parse --verify "$ref")" == "$sha" ]] || {
 echo "PREVIEW_REMOTE_TRACKING_REF_MISMATCH";exit 2;
}
# This port is reserved for the 37/21 test and never replaces Curadoria 5013.
if [[ -n "$(ss -ltnH sport = :5015)" ]]; then
 echo "PREVIEW_5015_ALREADY_IN_USE";exit 2
fi
# Verify GitHub Issue auth before any agent update.
gh auth status >/dev/null 2>&1 || { echo "PREVIEW_GITHUB_AUTH_MISSING";exit 2; }
# Install only the versioned, allowlisted bridge; preserves working checkout.
git show "$sha:scripts/uppulse_bridge_install.sh" |
 UPPULSE_BRIDGE_SOURCE_REF="$ref" bash
# The resident agent handles the preview asynchronously through the GitHub queue.
body="{\"commit\":\"$sha\",\"branch\":\"$branch\",\"port\":5015,\"profile\":\"basic\"}"
url="$(gh issue create --repo "$repo" --title '[UPPULSE-AGENT] PREVIEW' --body "$body")"
echo "UPPULSE_PREVIEW_37_21_ISSUE: $url"
echo "UPPULSE_PREVIEW_37_21_QUEUED: Codespaces PORTS > 5015 > Open in Browser"
echo "UPPULSE_PREVIEW_ONLY: checkout, catalog, products, Master and prices preserved"
