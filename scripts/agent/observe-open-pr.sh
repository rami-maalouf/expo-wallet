#!/usr/bin/env bash
# turns the agent's patch into a fix pull request, then starts verification.
# the patch and the report come from an agent sandbox, so they are untrusted:
# this job applies the patch but never runs the code it changes.
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
: "${REPORT_PATH:?}" "${PATCH_PATH:?}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ && "${SOURCE_SHA:?}" =~ ^[a-f0-9]{40}$ ]]

if [[ "$(head -n 1 "$REPORT_PATH")" != 'VERDICT: FIXED' ]]; then
  cat "$REPORT_PATH"
  echo 'the agent did not propose a fix'
  exit 1
fi
test -s "$PATCH_PATH"

checkout=$PWD
workdir=$(mktemp -d)
gh repo clone "$GH_REPO" "$workdir/repo" -- --quiet
cd "$workdir/repo"
git checkout --quiet --detach "$SOURCE_SHA"
git apply --check "$PATCH_PATH"
git apply "$PATCH_PATH"

# the agent may change app code and tests only, never workflows or scripts.
changed=$(git status --porcelain --untracked-files=all | cut -c4-)
[[ -n "$changed" ]] || { echo 'the patch changes nothing'; exit 1; }
if grep -Ev '^(app|components|lib|tests)/' <<<"$changed"; then
  echo 'the patch touches files outside app, components, lib and tests'
  exit 1
fi

branch="observe/fix-$EVENT_ID"
tail -n +2 "$REPORT_PATH" >"$workdir/body.md"
gh auth setup-git
git switch --quiet -c "$branch"
git add -- app components lib tests
git -c user.name=expo-bot -c user.email=expo-bot@users.noreply.github.com \
  commit --quiet -m "fix: resolve observed expo wallet error"
git push --quiet origin "HEAD:refs/heads/$branch"
gh pr create --repo "$GH_REPO" --base main --head "$branch" \
  --title "Fix observed production error $EVENT_ID" --body-file "$workdir/body.md"
fix_sha=$(git rev-parse HEAD)

# dispatch from the trusted checkout of main, where the project config resolves.
cd "$checkout"
bun install --frozen-lockfile
bunx --package eas-cli@27.11.0 eas workflow:run observe-verify.yml \
  --ref "$fix_sha" -F "event_id=$EVENT_ID" --non-interactive
