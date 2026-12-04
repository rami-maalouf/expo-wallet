#!/usr/bin/env bash
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ ]]
branch="observe/fix-$EVENT_ID"
mkdir -p .observe
gh pr view "$branch" --repo "$GH_REPO" --json body --jq .body >.observe/reproduction.md
bunx --package eas-cli@27.11.0 eas observe:event "$EVENT_ID" --json >.observe/event.json
bash scripts/agent/observe-session.sh verify
gh pr comment "$branch" --repo "$GH_REPO" --body-file .observe/evidence.md
