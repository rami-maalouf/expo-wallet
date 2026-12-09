# Expo Wallet

A native CAD banking demo with spending and savings accounts, transfers, savings targets, and debit card controls. All funds and issuer responses are fictional. The issuer keeps its confirmed status and rehearsal attempt count in a local SQLite record.

## Run on iOS

Install with `bun install --frozen-lockfile`. With Xcode and CocoaPods installed, run `bun run ios` to build and open the iOS simulator app. For a standalone simulator build with the JavaScript embedded, run `bun run ios --configuration Release`. Run `bun run typecheck` and `bun test` for the local checks.

Expo Go on SDK 58 can run the Skia version with `bun start --go`. The custom native build also links WebGPU. Skia draws the copper engraving, Reanimated drives horizontal tilt and flip, and the WebGPU compute pass generates the fine crystal texture when freezing succeeds. Tap the card on its detail screen to turn it over, or drag horizontally to move its reflection. Reduce Motion keeps the face switch immediate.

## Move money

Choose Spending or Savings, tap Transfer, enter a CAD amount, and review the remaining balance before confirming. A transfer posts to both accounts as one SQLite record. Tap either activity entry to see its receipt. On Savings, tap the target to set a new amount. The rehearsal reset below resets only the card issuer.

## Record a take

Open `expowallet:///rehearsal-reset` in the installed app to reset the issuer and return to the account. In Expo Go, append `/--/rehearsal-reset` to the running project's exp URL. The reset route is separate from the cardholder interface.

1. Open the debit card ending in 2048. Start the recording with the card active.
2. Tap **Freeze card**. The first request is rejected. Verify the screen still says **Active**, explains that purchases are still enabled, and offers **Try again**.
3. Tap **Try again**. Wait for **Frozen** and check that new purchases are paused. Return to the account and verify that its card row also says **Frozen**.
4. Relaunch, reopen the card, and check it is still frozen. Tap **Unfreeze card** and confirm **Active**. The reset link rearms the first rejection for the next take.

A passing reviewer verdict requires all four observations. Record what happened and the first mismatch on failure. The companion issuer tests exercise the same state transitions and simulate a failed storage write.

The card interaction takes inspiration from [React Native Motion Lab](https://github.com/hewad-mubariz/react-native-motion-lab/tree/main/src/screens/CardFlipScreen). The shaders and artwork are original to Expo Wallet.

With an installed iOS build and a device-bound agent-device launcher, `scripts/check-card-ios.sh /path/to/agent-device` resets the fixture and verifies the full flow through relaunch and unfreeze.

## Agentic workflows

See [Rehearse workflows with Expo Wallet](WORKFLOWS.md) for the PR verification, simulator previews, QA swarm, TestFlight and release recipes, plus the setup for a shared rehearsal.
## Explore markets

Open Markets from the account header. Search by ticker or company name, select a stock or ETF, then choose a day, month, or year. Drag across the price line to read the price and corresponding share volume. Observations are spaced by trading interval. The daily view compares against the previous close when available. Longer ranges compare with the first plotted close.

The demo requests Yahoo Finance chart and search data directly. While Markets is visible it refreshes prices every minute and displays the exchange-local observation timestamp. Feed availability and delays vary. A failed refresh retains the last successful series for that symbol and range during the app session.

The Skia rendering and linked price/volume cursor were informed by [Margelo’s React Native Graph](https://github.com/margelo/react-native-graph) and [CoinJar’s WAGMI Charts](https://github.com/coinjar/react-native-wagmi-charts).

## Rehearse an Expo Observe incident

Expo Wallet is a demo project, simulated users. On a local iOS build, run `bun scripts/observe-collector.ts` beside the simulator. The local variant sends Expo Observe records to the loopback collector on port 4321. Open one of these links before each take. Each link resets the issuer and returns you to Accounts.

| Open in Expo Wallet | What to do | What to watch |
| --- | --- | --- |
| `expowallet:///rehearsal-reset?fault=transfer` | Tap Transfer, enter 1, review and confirm. | Sending transfer spins for five seconds. Authorization times out before the ledger write. |
| `expowallet:///rehearsal-reset?fault=card` | Open the debit card and tap Freeze card. | The issuer rejects the first request. Expo Observe records a handled error. The card stays active until you retry. |
| `expowallet:///rehearsal-reset?fault=markets` | Open Markets. | The chart request uses a misspelled path. Look for the failed GET to Yahoo Finance and the retry action. |
| `expowallet:///rehearsal-reset?fault=upgrade` | Tap Savings. | The link writes the savings target that version 1.0 saved ($7,500.00). It gives a device the data of a person who installed 1.0 first. No link clears it: delete the app for a clean install. |
| `expowallet:///rehearsal-reset?fault=normal` | Repeat the transfer, freeze or refresh. | The transfer creates one receipt, the first freeze succeeds and Markets uses the current endpoint. |

The selected scenario persists across launches. A bare rehearsal reset restores the original card take. Background and reopen Expo Wallet to flush a completed session. See [the workflow guide](WORKFLOWS.md#follow-a-production-error) for the release flow and how to adapt it.
