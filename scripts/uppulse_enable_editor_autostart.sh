#!/usr/bin/env bash
# One-time owner-run activation for an existing Codespace without rebuilding.
# Usage: pass the exact folder currently open in the VS Code editor.
set -Eeuo pipefail
[[ "${CODESPACES:-}" == true && $# == 1 ]] || {
 echo "Usage in Codespaces: bash <installer> /workspaces/<editor-folder>"; exit 2;
}
source_root=/workspaces/uppulse-homologacao/missao9/codigo
workspace="$(realpath -e -- "$1")"
case "$workspace" in /workspaces/*) ;; *) echo "UPPULSE_EDITOR_WORKSPACE_OUTSIDE_WORKSPACES"; exit 2;; esac
[[ -d "$workspace" && -d "$source_root" ]] || exit 2
ref=origin/main
git -C "$source_root" rev-parse --verify "$ref^{commit}" >/dev/null
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
# Read exactly the fixed, reviewed files from the canonical branch.
files=(.vscode/tasks.json scripts/uppulse_bridge_post_start.sh)
for file in "${files[@]}"; do
 mkdir -p "$tmp/$(dirname "$file")"
 git -C "$source_root" show "$ref:$file" > "$tmp/$file"
 dest="$workspace/$file"
 parent="$(dirname "$dest")"
 # Refuse symlinks and existing divergent files; never overwrite local code.
 if [[ -L "$parent" || -L "$dest" ]]; then
  echo "UPPULSE_EDITOR_CONFIG_SYMLINK: $file"; exit 2
 fi
 if [[ -e "$dest" ]] && { [[ ! -f "$dest" ]] || ! cmp -s "$tmp/$file" "$dest"; }; then
  echo "UPPULSE_EDITOR_CONFIG_EXISTS: $file"; exit 2
 fi
done
for file in "${files[@]}"; do
 dest="$workspace/$file"
 if [[ ! -e "$dest" ]]; then
  mkdir -p "$(dirname "$dest")"
  (set -o noclobber; cat "$tmp/$file" > "$dest")
 fi
done
echo "UPPULSE_EDITOR_AUTOSTART_CONFIGURED"
echo "In VS Code: Tasks: Manage Automatic Tasks in Folder -> Allow Automatic Tasks (once)."
echo "After reopening the same workspace, check the private 5017. Do not rebuild."
