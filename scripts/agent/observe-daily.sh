#!/usr/bin/env bash
set -euo pipefail
cd scripts/generator
args=(--daily)
if [[ "${FOLIO_SEND_SIMULATED:-}" == 1 ]]; then args+=(--send); fi
bun src/backfill.ts "${args[@]}"
