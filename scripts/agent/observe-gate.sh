#!/usr/bin/env bash
# puts the verify agent's evidence into the description of the fix pull request, then passes only on PASS.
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

# the evidence file comes from an agent sandbox, so it is untrusted: only a session id
# with the exact uuid shape is taken from it. a page that cannot be built never blocks
# the description or the verdict.
sessions=$(grep -oE '^Simulator session: [0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}[[:space:]]*$' "$EVIDENCE_PATH" \
  | grep -oE '[0-9a-fA-F-]{36}' | awk '!seen[$0]++' | head -n 4 || true)
# ffmpeg makes the short clip for the description. without it, the description has the link only.
command -v ffmpeg >/dev/null || sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1 || true
evidence_tool() { ./node_modules/.bin/eas-simulator-evidence "$@"; }
n=0
pages=""
for id in $sessions; do
  n=$((n + 1))
  dir="$workdir/session-$n"
  mkdir -p "$dir"
  alias="observe-${EVENT_ID:0:8}-${sha:0:7}-$n"
  evidence_tool collect "$dir" --session "$id" --screenshots || true
  # a page without the session data shows nothing, so it gets no link.
  [[ -s "$dir/session/session.json" ]] || { echo "no session data for $id"; continue; }
  evidence_tool build "$dir" \
    --subject "Fix for Observe event ${EVENT_ID:0:8} at ${sha:0:7} · Expo Wallet" \
    --verdict "$verdict: the whole verify run. this page is simulator session $n" --report-file "$EVIDENCE_PATH" \
    --agent "verify agent" --lane "session $n" || { echo "no evidence page for $id"; continue; }

  # the whole session as a small clip, six times faster, served by the page's own site.
  # github plays a gif from an address inside a description. it does not play an mp4 from one.
  clip=""
  rec=$(node -p "require('$dir/session/session.json').recording?.url ?? ''")
  if [[ "$rec" =~ ^https://expo\.dev/device-run-sessions/artifacts/[A-Za-z0-9_-]+$ ]] && command -v ffmpeg >/dev/null; then
    if curl -fsSL --max-time 300 -o "$dir/recording.mp4" "$rec" &&
      ffmpeg -v error -y -i "$dir/recording.mp4" -an \
        -vf "setpts=PTS/6,fps=6,scale=260:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
        "$dir/site/session.gif"; then
      clip="session.gif"
    fi
    rm -f "$dir/recording.mp4"
  fi

  # the address comes from the deploy itself: the host name is not the project slug.
  out=$(evidence_tool deploy "$dir" --alias "$alias" --json) || { echo "the evidence page for $id did not deploy"; continue; }
  site=$(node -e "
    const last = process.argv[1].trim().split('\\n').pop();
    try { const d = JSON.parse(last); console.log(d.aliasUrl ?? d.url ?? ''); } catch { console.log(''); }
  " "$out")
  site=${site%/}
  [[ "$site" =~ ^https://[a-z0-9.-]+\.expo\.app$ ]] || { echo "no address for the evidence page of $id"; continue; }
  pages+="### Simulator session $n"$'\n\n'
  [[ -n "$clip" ]] && pages+="[![Simulator session $n, six times faster]($site/$clip)]($site)"$'\n\n'
  pages+="[Open the evidence page: the full recording, every tap and the screenshots]($site)"$'\n\n'
done
# the proof goes into the pull request description, above the first agent's report. the
# markers make a second run replace the block, not add another one.
{
  echo '<!-- observe-verify:start -->'
  echo "## Proof from the simulator: $verdict"
  echo
  echo "A second agent ran this fix on a fresh Expo Simulators session. It did not see the first agent's conclusion."
  echo
  [[ -n "$pages" ]] && printf '%s' "$pages"
  echo '<details>'
  echo "<summary>The second agent's report</summary>"
  echo
  cat "$EVIDENCE_PATH"
  echo
  echo '</details>'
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
[[ "$verdict" == PASS ]] || { echo 'the verify agent did not pass the fix'; exit 1; }
