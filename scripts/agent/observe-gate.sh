#!/usr/bin/env bash
# posts the verify agent's evidence on the fix pull request, then passes only on PASS.
# each simulator session of the agent also gets an evidence page (the recording, every
# tap, the screenshots), built by eas-simulator-evidence and deployed to EAS Hosting.
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
: "${EVIDENCE_PATH:?}" "${VERDICT_PATH:?}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ ]]
branch="observe/fix-$EVENT_ID"
verdict=FAIL
grep -qx PASS "$VERDICT_PATH" && verdict=PASS

# the same eas-cli version as the other observe scripts.
export EAS_CLI_VERSION="${EAS_CLI_VERSION:-27.11.0}"
sha="${CANDIDATE_SHA:-unknown}"
workdir=$(mktemp -d)
cp "$EVIDENCE_PATH" "$workdir/comment.md"

# the evidence file comes from an agent sandbox, so it is untrusted: only a session id
# with the exact uuid shape is taken from it. a page that cannot be built never blocks
# the comment or the verdict.
sessions=$(grep -oE '^Simulator session: [0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}[[:space:]]*$' "$EVIDENCE_PATH" \
  | grep -oE '[0-9a-fA-F-]{36}' | awk '!seen[$0]++' | head -n 4 || true)
n=0
pages=""
for id in $sessions; do
  n=$((n + 1))
  dir="$workdir/session-$n"
  mkdir -p "$dir"
  url=""
  if out=$(./node_modules/.bin/eas-simulator-evidence run "$dir" \
    --session "$id" --screenshots \
    --subject "Fix for Observe event ${EVENT_ID:0:8} at ${sha:0:7} · Expo Wallet" \
    --verdict "$verdict: check $n of the verify agent" --report-file "$EVIDENCE_PATH" \
    --agent "verify agent" --lane "check $n" \
    --deploy-alias "observe-${EVENT_ID:0:8}-${sha:0:7}-$n" --json); then
    url=$(node -e "
      const last = process.argv[1].trim().split('\n').pop();
      try { console.log(JSON.parse(last).url ?? ''); } catch { console.log(''); }
    " "$out")
  fi
  # a page without the session data shows nothing, so it gets no link.
  if [[ -s "$dir/session/session.json" && "$url" =~ ^https://[a-z0-9.-]+\.expo\.app/?$ ]]; then
    pages+="- [Check $n: the recording, every tap and the screenshots]($url)"$'\n'
    thumbs=$(./node_modules/.bin/eas-simulator-evidence thumbs "$dir" "$url" --max 4 || true)
    [[ -n "$thumbs" ]] && pages+=$'\n'"$thumbs"$'\n\n'
  else
    echo "no evidence page for session $id"
  fi
done
if [[ -n "$pages" ]]; then
  printf '\n\n## Evidence pages\n\n%s' "$pages" >>"$workdir/comment.md"
fi

gh pr comment "$branch" --repo "$GH_REPO" --body-file "$workdir/comment.md"
[[ "$verdict" == PASS ]] || { echo 'the verify agent did not pass the fix'; exit 1; }
