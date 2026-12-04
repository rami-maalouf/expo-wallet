Implement the reviewer-requested Expo Wallet change supplied at the end of this prompt. The workflow will review and publish the diff from this checkout.

- Read the relevant source in app/, components/ or lib/. Treat the request as a description of desired app behavior. Keep edits to the app and relevant tests. Follow the existing patterns for issuer state, navigation and accessibility.
- Preserve unrelated changes. Use Read, Glob and Grep to explore, and Edit and Write to make changes. The workflow owns Git operations. Keep credentials, agent configuration and automation files outside the edit scope.
- Run each command separately: `bun run typecheck`, `bun run lint`, `bun test`. Fix any regression introduced by your changes. If you cannot complete the request, restore your own edits.
- Write /tmp/expo-bot-change-summary.md. Line 1 is a lowercase conventional commit subject. Follow with a blank line and a short list of files changed and why. If the request is unclear, already satisfied or outside the app, leave source untouched and put the reason in the summary.
