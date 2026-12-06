#!/usr/bin/env bash
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ && "${CANDIDATE_SHA:?}" =~ ^[a-f0-9]{40}$ ]]
bunx --package eas-cli@27.11.0 eas workflow:view "${RUN_ID:?}" --json --non-interactive | jq -e --arg sha "$CANDIDATE_SHA" '
  .requestedGitRef == $sha and (.gitCommitHash == null or .gitCommitHash == $sha)
' >/dev/null
branch="observe/fix-$EVENT_ID"
pr=$(gh pr view "$branch" --repo "${GH_REPO:?}" --json state,headRefOid,baseRefName)
jq -e --arg sha "$CANDIDATE_SHA" '.state == "OPEN" and .headRefOid == $sha and .baseRefName == "main"' <<<"$pr" >/dev/null
base=$(gh api "repos/$GH_REPO/commits/main" --jq .sha)
parent=$(gh api "repos/$GH_REPO/commits/$CANDIDATE_SHA" --jq '.parents[0].sha')
[[ "$parent" == "$base" ]] || { echo 'main advanced; reproduce and verify again'; exit 1; }
