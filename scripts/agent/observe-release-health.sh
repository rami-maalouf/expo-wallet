#!/usr/bin/env bash
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
mkdir -p .observe
rm -f .observe/health.md
eas_cli=(bunx --package eas-cli@27.11.0 eas)
args=(--platform ios --environment production --days 7 --json)
"${eas_cli[@]}" observe:metrics-summary "${args[@]}" --metric tti --stat median --stat eventCount >.observe/metrics.json
node scripts/agent/observe-health-gate.mjs .observe/metrics.json >.observe/gate.json
for version in $(jq -r '.versions[]' .observe/gate.json); do
  "${eas_cli[@]}" observe:errors "${args[@]}" --app-version "$version" --limit 100 >".observe/errors-$version.json"
done
decision=$(jq -r .decision .observe/gate.json)
scripts/agent/run-agent.sh run --profile review --prompt-file .eas/observe-release-health.md
test -s .observe/health.md
gh issue create --repo "${GH_REPO:?}" --title "iOS release health $(date -u +%F): $decision" --body-file .observe/health.md
set-output decision "$decision"
