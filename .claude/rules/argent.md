---
description: choose the iOS device and Argent workflow for Expo Wallet
paths:
  - 'app/**/*'
  - 'components/**/*'
  - '.eas/qa-flows/**/*'
---

Adapted for Expo Wallet from Software Mansion's Argent project guidance. The vendored skills and license are in `.agents/`.

For a local iOS simulator session with Argent installed, use `argent-device-interact` to inspect the accessible element tree, derive gestures from current element frames, and check the state after each interaction. Choose a booted iOS simulator. Physical-device access requires an explicitly selected device. For a cloud job, use the simulator ID and device commands in the job's prompt.

Use `argent-test-ui-flow` for a one-off interaction, `argent-qa-flows` for a repeatable acceptance check, and `argent-screen-recording` for footage. For frame timing or render cost, consult the profiler skills. The environment-inspector agent can locate existing device tooling when the checkout's setup is unclear.

When Argent is unavailable, the existing `scripts/check-card-ios.sh` accepts a device-bound iOS launcher. After a session, stop only the simulator servers that session started.
