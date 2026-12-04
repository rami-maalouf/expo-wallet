#!/usr/bin/env bash
set -euo pipefail
. scripts/agent/comment-lib.sh
use_simulator_token
APP_ID=$(app_id)
# compare the running iOS update id with the exact group published by this run.
case "$UPDATE_GROUP_ID" in ""|*[!0-9a-fA-F-]*) echo "Missing update group id"; exit 1 ;; esac
updates=$(eas update:view "$UPDATE_GROUP_ID" --json)
candidate=$(jq -er --arg group "$UPDATE_GROUP_ID" '
  [.[] | select(.platform == "ios" and .group == $group and (.isRollBackToEmbedded != true)) | .id]
  | select(length == 1) | .[0] | select(test("^[0-9a-fA-F-]{36}$"))
' <<<"$updates")
candidate_runtime=$(jq -er --arg id "$candidate" '.[] | select(.id == $id) | .runtimeVersion | select(length > 0)' <<<"$updates")
store_runtime=$(eas build:view "$STORE_BUILD_ID" --json | jq -er '.runtime.version // .runtimeVersion | select(length > 0)')
if [[ "$candidate_runtime" != "$store_runtime" ]]; then echo "Update and store runtimes differ"; exit 1; fi
eas simulator:exec npx --yes agent-device@0.21.42 open "$APP_ID" expowallet:///admin --platform ios --session default
matched=false
for attempt in 1 2 3 4 5; do
  installation=$(eas simulator:exec npx --yes agent-device@0.21.42 snapshot --session default --platform ios)
  if grep -Fiq -- "$candidate" <<<"$installation"; then matched=true; break; fi
  sleep 3
done
if [ "$matched" != true ]; then echo "Expo Wallet is not running candidate $candidate"; exit 1; fi
eas simulator:exec npx --yes agent-device@0.21.42 open "$APP_ID" expowallet:/// --session default --platform ios
