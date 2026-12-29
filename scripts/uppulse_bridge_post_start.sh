#!/usr/bin/env bash
# Called by Codespaces postStart or a trusted VS Code folder-open task.
# Never installs software, creates databases, modifies checkouts or publishes.
set -Eeuo pipefail
[[ "${CODESPACES:-}" == true ]] || exit 0
ensure="$HOME/.local/share/uppulse-bridge/uppulse_bridge_ensure.sh"
# A new/rebuilt container may not have the owner-installed bridge.
# Do not implicitly provision a fresh catalog or overwrite existing resources.
if [[ ! -f "$ensure" ]]; then
  echo "UPPULSE_AUTOSTART_NOT_INSTALLED"
  exit 0
fi
# GH credentials and the existing Docker daemon may become ready after the
# lifecycle hook starts. Wait boundedly; never print authentication details.
for ((attempt=1; attempt<=30; attempt++)); do
  if timeout 5 gh auth status >/dev/null 2>&1 &&
     timeout 5 docker info --format '{{.ServerVersion}}' >/dev/null 2>&1; then
    bash "$ensure"
    echo "UPPULSE_AUTOSTART_BRIDGE_REQUESTED"
    exit 0
  fi
  if (( attempt < 30 )); then sleep 2; fi
done
echo "UPPULSE_AUTOSTART_WAIT_EXPIRED: check GH authentication and Docker"
exit 1
