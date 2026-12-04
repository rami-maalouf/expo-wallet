# Rehearse workflows with Expo Wallet

Start with a review of the card-freeze fix. Use the other recipes when you have a concrete question about how a mobile team would use them. The local iOS rehearsal and its reset link are in [the app guide](README.md).

## First shared rehearsal

After the bridge is on the default branch and connected to EAS, open a draft PR on a disposable branch. Change the card detail so it displays Frozen when the issuer rejects the first freeze. Describe the expected behavior in the PR body: “When the issuer rejects a freeze, the card still shows Active. Retry freezes the card and the status survives relaunch.”

Comment `@expo-bot review` on the broken commit. Look for a failed verdict and a screenshot of the first mismatch. Restore the correct behavior, push the fix, and post the same comment again. A reviewer should be able to explain why the second commit can ship from the new screenshots and verdict. To hand over the running iOS app, comment `@expo-bot preview 15` for a 15-minute session.

| What to try | Entry points under `.eas/workflows/` |
| --- | --- |
| Review a PR, reproduce or fix an issue | `expo-bot-verify.yml`, `expo-bot-issue.yml` and the GitHub Actions bridges |
| Hand a teammate the running app | `pr-live-preview.yml`, `pr-preview.yml`, `pr-development-build.yml` |
| Explore independent paths on cloud simulators | `qa-swarm.yml` and the scenarios in `.eas/qa-flows/` |
| Retire temporary previews | `pr-cleanup.yml`, `preview-watchdog.yml` |
| Follow tester feedback or a crash into triage | `testflight-feedback.yml`, `testflight-crash.yml` |
| Build, gate an update, or release to testers | `build-preview.yml`, `build-production.yml`, `deploy-gated.yml`, `release-testflight.yml` |

## Connect your own project

1. Install dependencies with `bun install --frozen-lockfile`. Link this checkout to an Expo project in the account that will own its builds. Put its project UUID in `expo.extra.eas.projectId` in `app.json` so local dispatch, Actions, and EAS resolve the same project. Alternatively, supply `EAS_PROJECT_ID` to all three. Set `expo.owner` or `EXPO_ACCOUNT_OWNER` if needed. Check the resolved identity with `APP_VARIANT=preview bunx expo config --type public`.
2. Connect this GitHub repository in the Expo Wallet project’s Expo settings. Check simulator access with `eas simulator:availability` under the owning account. The first PR verification builds an iOS simulator binary with the `verification` profile. It runs the JavaScript embedded in the tested build. The separate `preview` profile receives updates and is used to test release candidates.
3. In the EAS production environment, configure the Claude runner credential (`CLAUDE_CODE_OAUTH_TOKEN`) and a fine-grained `GITHUB_TOKEN` scoped to this repository with contents, issues, and pull requests write access. In GitHub Actions, configure an `EXPO_TOKEN` repository secret and the agent credential for change commands. Set the repository variable `EXPO_WALLET_AGENT_WORKFLOWS_ENABLED` to `true` to enable the two Actions jobs. The EAS GitHub integration has its own event triggers.
4. Set the EAS environment variable `APP_VARIANT` to `develop` in development, `preview` in preview, and `production` in production. This lets fingerprint jobs resolve the same assets as their corresponding build. Use Expo Wallet’s own iOS bundle and App Store Connect identifiers and signing credentials before enabling TestFlight.
5. Validate each YAML with `eas workflow:validate .eas/workflows/<file>.yml --non-interactive` on the linked project. Start with iOS. Preview, evidence hosting and distribution operations can create shared URLs, consume service minutes or send builds to testers. Use the fictional fixture during rehearsals.

## Other rehearsals

Open `expowallet:///admin` on an installed iOS build to inspect the running update, runtime and launch channel. On a compatible updates-enabled build, enter the channel from the PR comment to try that revision. `bun run update:critical` and `bun run demo:reset --runtime-version <runtime>` exercise remote update delivery on the preview channel by default. Copy the runtime from the target installation before a rollback. To reset only the local fictional issuer between takes, open `expowallet:///rehearsal-reset`.

The QA swarm runs the iOS freeze, persistence and card-motion scenarios by default. The manual `include_android` input adds freeze and persistence on Expo-hosted Android emulators. For a deterministic check in an Expo-hosted iOS Appium session, run `eas simulator:exec bun run smoke:appium`. The script writes screenshots and its step report under `appium-artifacts/`.

## Upstream

Adapted from [Jacob Hammerle’s Expo agentic workflow demo](https://github.com/jacobhammerle/todo-app/tree/bfddaf6fd671f8b3eacfe8491caa87e2bcbd8978). The [upstream license](licenses/jacobhammerle-todo-app.txt) applies to the imported material.

## Follow a production error

Expo Wallet uses the Expo project `@app-demos/expo-wallet` (demo project, simulated users). The trigger supplies an event ID and fingerprint. The agent reads the stack and related occurrences with `eas observe:event` and `eas observe:errors --fingerprint`, both with `--json`.

```mermaid
flowchart TD
  A[New production iOS error] --> B[Read event and reproduce on Expo Simulators]
  B --> C[Open fix PR and dispatch its commit]
  C --> D[Verify embedded candidate on a fresh simulator]
  D --> E[Person reviews evidence and approves]
  E --> F[Check PR revision and production fingerprint]
  F -->|Matching store build| G[Expo Update]
  F -->|New native runtime| H[Expo Build]
```

| Expo Workflows recipe | What it does |
| --- | --- |
| `observe-self-heal.yml` | Builds a baseline, reproduces a new production iOS error, and opens a fix PR with evidence. |
| `observe-verify.yml` | Builds the exact candidate, repeats the failure on fresh Expo Simulators, and waits for approval. Checks the PR head and base again before selecting Expo Update or Expo Build. |
| `observe-release-health.yml` | Compares median startup TTI for two production iOS versions over seven days. Each needs 30 events. A rise above 20% flags a regression. The job files a report. |
| `observe-daily.yml` | Generates the previous UTC day's simulated sessions at 01:30 UTC. Set the preview variable `EXPO_WALLET_SEND_SIMULATED=1` to enable delivery. |

### Set up the shared rehearsal

Connect the private repository for Expo Wallet to the existing Expo project. Install the workflows on the default branch before exercising Observe triggers. Use the credentials from “Connect your own project” above. Give the production jobs an Expo token with access to Expo Observe, Expo Simulators and workflow dispatch. Set `APP_VARIANT=production` for production updates. Confirm the store credentials and channel belong to Expo Wallet before approving a release. Expo Build creates a binary. App Store submission and merging the fix PR are separate actions.

For the historical dashboard, select the **simulated** environment. From `scripts/generator`, run `bun src/backfill.ts` for a dry run. November 8, 2026 is the earliest accepted date. The default end is yesterday in UTC. Use `--from=YYYY-MM-DD --through=YYYY-MM-DD` for an explicit range. Build 11 introduces transfer timeouts and native card crashes. The Markets outage falls on November 23. Build 12 fixes the transfer and native regressions on November 27.

After approving the dry run, set `EXPO_WALLET_PROJECT_ID` to the linked project UUID and add `--send`. Keep the local `out/` directory for acknowledged request and completed-day checkpoints. Start daily delivery on the day after the backfill ends, accounting for the job generating yesterday. Each hosted run has a fresh checkout. Avoid replaying a date already delivered from another checkout. The production error trigger and health report use the **production** environment. Follow the transfer rehearsal in the app guide to generate the real event for the walkthrough.

### Copy into your app

Wrap your root in `ObserveRoot`, mark your first usable screen interactive and configure the environment and host filter. Report handled errors where your service knows the outcome. Copy the four workflow files, their prompts and the Observe scripts alongside the existing agent runner. Adapt the bundle ID, deep links, expected outcomes and fixable directories to your app. Set your repository and Expo project identity, simulator build profile and production channel. Keep the verification build on its embedded JavaScript and dispatch by full commit SHA. Use the generator only in a dedicated demo project.
