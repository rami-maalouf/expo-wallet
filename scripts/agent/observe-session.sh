#!/usr/bin/env bash
set -euo pipefail
mode=${1:?expected reproduce or verify}
case "$mode" in reproduce|verify) ;; *) exit 2;; esac
export EAS_CLI_VERSION=27.11.0
eas_cli=(bunx --package "eas-cli@$EAS_CLI_VERSION" eas)
if [[ -n "${EXPO_TOKEN_SIMULATOR:-}" ]]; then export EXPO_TOKEN="$EXPO_TOKEN_SIMULATOR"; fi
mkdir -p .observe
rm -f .observe/verdict .observe/evidence.md
"${eas_cli[@]}" simulator:start --platform ios --type agent-device --build-id "${BUILD_ID:?}" --max-duration-minutes 25 --non-interactive
trap '"${eas_cli[@]}" simulator:stop --non-interactive' EXIT
for attempt in {1..48}; do
  state=$("${eas_cli[@]}" simulator:get --json --non-interactive | jq -r .status)
  case "$state" in
    IN_PROGRESS) break ;;
    STOPPED|ERRORED) exit 1 ;;
  esac
  sleep 10
done
[[ "$state" == IN_PROGRESS ]]
scripts/agent/run-agent.sh run --profile gate --prompt-file ".eas/observe-$mode.md" --timeout 18m
test -s .observe/evidence.md
if [[ "$mode" == verify ]]; then grep -qx PASS .observe/verdict; else grep -qx REPRODUCED .observe/verdict; fi
