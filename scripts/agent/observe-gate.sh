#!/usr/bin/env bash
# posts the verify agent's evidence on the fix pull request, then passes only on PASS.
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
: "${EVIDENCE_PATH:?}" "${VERDICT_PATH:?}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ ]]
branch="observe/fix-$EVENT_ID"
gh pr comment "$branch" --repo "$GH_REPO" --body-file "$EVIDENCE_PATH"
grep -qx PASS "$VERDICT_PATH" || { echo 'the verify agent did not pass the fix'; exit 1; }
