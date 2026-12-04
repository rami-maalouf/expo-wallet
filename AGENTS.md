# Expo Wallet

Expo Wallet is a fictional debit card demo for reviewing native iOS changes with Expo Workflows. Use Bun and consult the [Expo SDK 58 documentation](https://docs.expo.dev/versions/v58.0.0/) for this project.

- The home screen lives in `app/index.tsx`, card detail in `app/card.tsx`, and Skia card artwork in `components/PaymentCard.tsx`. The issuer in `lib/` persists the confirmed card state. After a rehearsal reset, the issuer deliberately rejects the first freeze. The card stays active until a retry succeeds.
- Run `bun run typecheck`, `bun run lint`, and `bun test` before handing off a code change. Use an iOS simulator for on-device verification. Keep Android emulators, Metro Android sessions and Gradle daemons stopped.
- EAS jobs live in `.eas/workflows/`. Agent prompts in `.eas/*.md` and lane steps in `.eas/qa-flows/` must agree with the UI and the output contracts implemented in `scripts/agent/`. Use only the remote simulator assigned to the job.
- Optional local Expo and Argent MCP connections are defined in `.mcp.json`. Argent's checked-in skills are pinned by `skills-lock.json`. Claude's skill directory links to the same copies. Keep the vendor files intact when updating, including the license in `.agents/LICENSE`.
