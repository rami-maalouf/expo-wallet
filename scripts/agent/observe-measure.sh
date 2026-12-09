#!/usr/bin/env bash
# measures launch performance before and after a fix, with no agent.
# both builds run on one expo simulator, because two simulator machines give different
# launch times for the same app. the builds take turns (before, after, before, after), so a
# machine that gets faster or slower during the session changes both sides the same way.
# expo observe gets the launch metrics of each launch (first render, time to interactive,
# bundle load). the proof page reads them back by the launch times that this script records.
# the script never fails the job: with no data the page says "not compared". errors of the
# commands go to the job log, so a run with no data shows its cause.
# it prints one json line and gives it to the next job as the step output "data" (base64).
set -uo pipefail
export EAS_CLI_VERSION="${EAS_CLI_VERSION:-27.11.0}"
rounds=${MEASURE_ROUNDS:-2}
launches=${MEASURE_LAUNCHES:-3}
# a verification build sends its data to expo observe every 5 seconds.
settle=${MEASURE_SETTLE_SECONDS:-9}
work=$(mktemp -d)
eas() { bunx --package "eas-cli@${EAS_CLI_VERSION}" eas "$@" </dev/null; }
# simulator sessions can use their own token, like the other workflows of this project.
sim() { if [ -n "${EXPO_TOKEN_SIMULATOR:-}" ]; then EXPO_TOKEN="$EXPO_TOKEN_SIMULATOR" eas "$@"; else eas "$@"; fi; }
control() { sim simulator:control "$@" --id "$session" --non-interactive >/dev/null; }
field() { node -e "
  let s = ''; process.stdin.on('data', d => s += d).on('end', () => {
    try { const d = JSON.parse(s.slice(s.search(/[\[{]/))); console.log(String(process.argv[1].split('.').reduce((v, k) => v?.[k], Array.isArray(d) ? d[0] : d) ?? '')); } catch { console.log(''); }
  });" "$1"; }
now() { date -u +%Y-%m-%dT%H:%M:%S.000Z; }
json_list() { local IFS=,; echo "[$*]"; }

# app_of <build id> -> the path of the .app of that build, or nothing.
app_of() {
  local url
  url=$(eas build:view "$1" --json | field artifacts.applicationArchiveUrl)
  [[ "$url" == https://* ]] || return 1
  mkdir -p "$work/$1"
  curl -fsSL --max-time 300 "$url" -o "$work/$1.tar.gz" && tar -xzf "$work/$1.tar.gz" -C "$work/$1" || return 1
  find "$work/$1" -maxdepth 3 -name '*.app' -type d -print -quit
}

bundle=$(node -e "console.log(require('./app.json').expo.ios.bundleIdentifier)")
after_build=${CANDIDATE_BUILD_ID:-}
# a local run can name the build of "before" itself.
before_build=${BEFORE_BUILD_ID:-}
parent=""
if [[ "${CANDIDATE_SHA:-}" =~ ^[0-9a-f]{40}$ ]]; then
  export GH_REPO="${GH_REPO:-$(node scripts/agent/gh.mjs repo)}"
  export GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
  parent=$(gh api "repos/$GH_REPO/commits/$CANDIDATE_SHA" --jq '.parents[0].sha' || true)
fi
# the first agent's run built the parent commit to reproduce the error. that build is "before".
[[ "$parent" =~ ^[0-9a-f]{40}$ ]] || parent=""
if [ -n "$parent" ] && [ -z "$before_build" ]; then
  before_build=$(eas build:list --platform ios --build-profile verification --git-commit-hash "$parent" \
    --status finished --limit 1 --json --non-interactive | field id)
fi
[[ "$before_build" =~ ^[0-9a-f-]{36}$ ]] || before_build=""
[[ "$after_build" =~ ^[0-9a-f-]{36}$ ]] || after_build=""

session=""
before_times=()
after_times=()
skipped=()
finish() {
  [ -n "$session" ] && sim simulator:stop --id "$session" --non-interactive >/dev/null 2>&1
  rm -rf "$work"
  local before=null after=null data
  [ -n "$before_build" ] && before=$(printf '{"build":"%s","launches":%s}' "$before_build" "$(json_list "${before_times[@]:-}")")
  [ -n "$after_build" ] && after=$(printf '{"build":"%s","launches":%s}' "$after_build" "$(json_list "${after_times[@]:-}")")
  data=$(printf '{"base":"%s","session":"%s","before":%s,"after":%s,"skipped":%s}' "$parent" "$session" "$before" "$after" "$(json_list "${skipped[@]:-}")")
  echo "$data"
  if command -v set-output >/dev/null 2>&1; then set-output data "$(printf '%s' "$data" | base64 | tr -d '\n')"; fi
  exit 0
}

[ -n "$after_build" ] || finish
# with no build of the parent commit, only the fixed build is measured.
sides=(after)
[ -n "$before_build" ] && sides=(before after)
before_app=""
after_app=$(app_of "$after_build") || finish
if [ -n "$before_build" ]; then before_app=$(app_of "$before_build") || finish; fi

# the session installs and opens the first build one time before it is ready.
first=${sides[0]}_build
session=$(sim simulator:start --platform ios --build-id "${!first}" --name "Launch timing, before and after the fix" \
  --max-duration-minutes 20 --out-config-type env --json --non-interactive | field id)
[[ "$session" =~ ^[0-9a-f-]{36}$ ]] || { session=""; finish; }
sleep "$settle"

turn=0
for _ in $(seq 1 "$rounds"); do
  for side in "${sides[@]}"; do
    turn=$((turn + 1))
    if [ "$turn" -gt 1 ] && [ "${#sides[@]}" -gt 1 ]; then
      # a failed install would give the launches of the wrong build, so the measurement stops.
      app=${side}_app
      control app.stop "$bundle"
      control app.install "${!app}" || finish
      # the first launch after an install is slower, so it is not counted.
      skipped+=("\"$(now)\"")
      control app.launch "$bundle" || finish
      sleep "$settle"
    fi
    for _ in $(seq 1 "$launches"); do
      control app.stop "$bundle"
      sleep 1
      at=$(now)
      if control app.launch "$bundle"; then
        if [ "$side" = before ]; then before_times+=("\"$at\""); else after_times+=("\"$at\""); fi
      else
        skipped+=("\"$at\"")
      fi
      sleep "$settle"
    done
  done
done
control app.stop "$bundle"
finish
