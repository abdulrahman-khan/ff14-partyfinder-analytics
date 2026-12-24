#!/usr/bin/env bash
# Installs dependencies, builds the site and restarts it. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
UNITS="$HOME/.config/systemd/user"

echo "==> python"
[ -d .venv ] || uv venv -q --python 3.13 .venv
uv pip install -q --python .venv/bin/python -r warehouse/requirements.txt

echo "==> website"
(cd web && npm ci --no-audit --no-fund && npm run build)

echo "==> services"
install -Dm644 deploy/ff14-web.service deploy/ff14-sync.service deploy/ff14-sync.timer -t "$UNITS"
systemctl --user daemon-reload
systemctl --user enable -q ff14-web.service
systemctl --user restart ff14-web.service
if [ -f "$HOME/.config/ff14-pf/gcs-reader.json" ]; then
  systemctl --user enable -q --now ff14-sync.timer
else
  echo "nightly sync is off: ~/.config/ff14-pf/gcs-reader.json is missing"
fi
systemctl --user is-active ff14-web.service
