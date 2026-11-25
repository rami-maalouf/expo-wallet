# Rehearse workflows with Folio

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

1. Install dependencies with `bun install --frozen-lockfile`. Link this checkout to a Folio EAS project in the account that will own its builds. Put its project UUID in `expo.extra.eas.projectId` in `app.json` so local dispatch, Actions, and EAS resolve the same project. Alternatively, supply `EAS_PROJECT_ID` to all three. Set `expo.owner` or `EXPO_ACCOUNT_OWNER` if needed. Check the resolved identity with `APP_VARIANT=develop bunx expo config --type public`.
2. Connect this GitHub repository in the Folio project’s Expo settings. Check simulator access with `eas simulator:availability` under the owning account. Build the iOS simulator preview profile for the first rehearsal.
3. In the EAS production environment, configure the Claude runner credential (`CLAUDE_CODE_OAUTH_TOKEN`) and a fine-grained `GITHUB_TOKEN` scoped to this repository with contents, issues, and pull requests write access. In GitHub Actions, configure an `EXPO_TOKEN` repository secret and the agent credential for change commands. Set the repository variable `FOLIO_AGENT_WORKFLOWS_ENABLED` to `true` to enable the two Actions jobs. The EAS GitHub integration has its own event triggers.
4. Set the EAS environment variable `APP_VARIANT` to `develop` in development and preview and to `production` in production. This lets fingerprint jobs resolve the same assets as their corresponding build. Use Folio’s own iOS bundle and App Store Connect identifiers and signing credentials before enabling TestFlight.
5. Validate each YAML with `eas workflow:validate .eas/workflows/<file>.yml --non-interactive` on the linked project. Start with iOS. Preview, evidence hosting and distribution operations can create shared URLs, consume service minutes or send builds to testers. Use the fictional fixture during rehearsals.

## Upstream

Adapted from [Jacob Hammerle’s Expo agentic workflow demo](https://github.com/jacobhammerle/todo-app/tree/bfddaf6fd671f8b3eacfe8491caa87e2bcbd8978). The [upstream license](licenses/jacobhammerle-todo-app.txt) applies to the imported material.
