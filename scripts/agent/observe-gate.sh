#!/usr/bin/env bash
# builds the proof page for a fix, puts its summary into the pull request description,
# then passes only when the fix passed and the page exists.
# the page is built by observe-proof.mjs: before and after, every step, what expo observe
# says about the fixed build, the diff, and what nobody checked.
set -euo pipefail
export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:?}}"
: "${EVIDENCE_PATH:?}" "${VERDICT_PATH:?}"
[[ "${EVENT_ID:?}" =~ ^[0-9a-fA-F-]{36}$ ]]
branch="observe/fix-$EVENT_ID"
stated=FAIL
grep -qx PASS "$VERDICT_PATH" && stated=PASS

# the same eas-cli version as the other observe scripts.
export EAS_CLI_VERSION="${EAS_CLI_VERSION:-27.11.0}"
sha="${CANDIDATE_SHA:-unknown}"
workdir=$(mktemp -d)

# ffmpeg cuts the frames and the clips out of the session recordings.
command -v ffmpeg >/dev/null || sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1 || true

# the evidence comes from an agent sandbox, so it is untrusted: observe-proof.mjs checks
# every field and escapes every text. the recorded facts can make the verdict worse,
# never better.
verdict=FAIL
site=""
if node scripts/agent/observe-proof.mjs gather "$workdir" >"$workdir/verdict" &&
  node scripts/agent/observe-proof.mjs build "$workdir" >/dev/null; then
  grep -qx PASS "$workdir/verdict" && verdict=PASS
  # the address comes from the deploy itself: the host name is not the project slug.
  out=$(./node_modules/.bin/eas-simulator-evidence deploy "$workdir" --alias "observe-${EVENT_ID:0:8}-${sha:0:7}" --json) || out=""
  site=$(node -e "
    const last = process.argv[1].trim().split('\\n').pop();
    try { const d = JSON.parse(last); console.log(d.aliasUrl ?? d.url ?? ''); } catch { console.log(''); }
  " "$out")
  site=${site%/}
  [[ "$site" =~ ^https://[a-z0-9.-]+\.expo\.app$ ]] || site=""
fi

# a pass that nobody can inspect is not a pass.
if [[ -z "$site" ]]; then
  echo 'the proof page was not built or not deployed'
  verdict=FAIL
fi

# the proof goes into the pull request description, above the first agent's report. the
# markers make a second run replace the block, not add another one.
{
  echo '<!-- observe-verify:start -->'
  if [[ -n "$site" ]]; then
    node scripts/agent/observe-proof.mjs describe "$workdir" "$site"
  else
    echo '## Proof from the simulator: FAIL'
    echo
    echo "The proof page could not be built, so this fix has no proof. The second agent's own verdict was $stated."
  fi
  echo
  echo '<!-- observe-verify:end -->'
  echo
} >"$workdir/proof.md"
gh pr view "$branch" --repo "$GH_REPO" --json body --jq .body >"$workdir/old-body.md"
node -e "
  const fs = require('fs');
  const [proof, old, out] = process.argv.slice(1);
  const rest = fs.readFileSync(old, 'utf8')
    .replace(/<!-- observe-verify:start -->[\s\S]*?<!-- observe-verify:end -->\s*/g, '');
  fs.writeFileSync(out, fs.readFileSync(proof, 'utf8') + rest);
" "$workdir/proof.md" "$workdir/old-body.md" "$workdir/body.md"
gh pr edit "$branch" --repo "$GH_REPO" --body-file "$workdir/body.md"
echo "proof page: ${site:-none}"
[[ "$verdict" == PASS ]] || { echo 'the fix did not pass'; exit 1; }
