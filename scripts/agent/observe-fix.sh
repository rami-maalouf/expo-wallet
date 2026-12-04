#!/usr/bin/env bash
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
: "${GH_TOKEN:?}" "${GH_REPO:?}" "${EVENT_ID:?}" "${ERROR_GROUP:?}"
[[ "$EVENT_ID" =~ ^[0-9a-fA-F-]{36}$ ]]
eas_cli=(bunx --package eas-cli@27.11.0 eas)
mkdir -p .observe
"${eas_cli[@]}" observe:event "$EVENT_ID" --json >.observe/event.json
"${eas_cli[@]}" observe:errors --environment production --platform ios --fingerprint "$ERROR_GROUP" --json >.observe/group.json
bash scripts/agent/observe-session.sh reproduce
branch="observe/fix-$EVENT_ID"
gh auth setup-git
git switch -c "$branch"
scripts/agent/run-agent.sh run --profile fix --prompt-file .eas/observe-fix.md
git add -- app lib components
if git diff --cached --quiet; then echo 'agent produced no source change'; exit 1; fi
bun run typecheck
bun run lint
bun test
git -c user.name=expo-bot -c user.email=expo-bot@users.noreply.github.com commit -m "fix: resolve observed expo wallet error"
git push origin "HEAD:refs/heads/$branch"
gh pr create --repo "$GH_REPO" --base main --head "$branch" --title "Fix observed production error $EVENT_ID" --body-file .observe/evidence.md
"${eas_cli[@]}" workflow:run observe-verify.yml --ref "$(git rev-parse HEAD)" -F "event_id=$EVENT_ID" --non-interactive
