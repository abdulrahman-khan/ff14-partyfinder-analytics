#!/usr/bin/env bash
# The site keeps its last good data if any step before publish fails.
set -euo pipefail
cd "$(dirname "$0")/.."

sync_status=0
.venv/bin/python warehouse/sync/sync.py || sync_status=$?  # 1 when single files fail; they retry next run
(cd warehouse/dbt && ../../.venv/bin/dbt build)
.venv/bin/python warehouse/publish.py
exit "$sync_status"
