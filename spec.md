# Card freeze

Draft for the agentic CI showcase. Build a fictional debit card in Expo with React Native, TypeScript, and Expo Router. Film the first walkthrough on iPhone in portrait. Keep the same card service and interaction on Android. The reviewer watches the recording on a desktop pull request.

## The moment worth filming

Someone leaves their card at a café and freezes it on the way back. The request fails. The question for the reviewer is simple. Could this person walk away believing their card is frozen while purchases can still go through?

The opening shot is the failed attempt. The word **Active** stays on screen beside the recovery action. The payoff is seeing **Frozen** after a successful retry, then leaving the screen and finding the card still frozen on return.

## Two screens

**Account.** Open on an everyday spending account with a seeded balance of $2,480.60. Use tabular numerals and a short list of three recent purchases with merchant, date, and amount. Between them, a single debit-card row shows the last four digits, the current status, and a disclosure indicator. Tapping the row opens the card. Give the screen enough ordinary detail to feel like someone's account.

**Card.** Use a native stack title, “Your card”. Beneath it, place a landscape card, a status row, and one full-width action. At rest the row reads “Active” and “Purchases are enabled.” On a failed freeze the supporting line becomes “We couldn’t freeze your card. Purchases are still enabled.” The button becomes “Try again”. Keep the error beside the status until the person retries or leaves. After success, show “Frozen”, “New purchases are paused”, and an “Unfreeze card” action that works.

## Art direction

Use Wealthsimple as a reference for the calm of the account view and Wise as a reference for how clearly a person can find the next action. Give the demo its own identity. Set the working wordmark “Expo Wallet” in a small serif on a midnight-blue card. Across its right half, print an original pattern of fine, offset copper arcs, like the engraved lines on a banknote. Keep the left half quiet for the chip and the digits ending in 2048. On freeze, desaturate the metal and add a lock mark. Keep the printed details in place so the viewer recognizes the same card.

In light appearance, use warm paper (#F7F4ED), ink (#192336), and a solid ink action with ivory text. In dark appearance, use a charcoal canvas, pale text, and a light action. Copper belongs to the artwork. Use system typography for amounts, controls, and messages. Put 24 points between the card and status, and leave room for the failure copy to wrap. On a 390-point-wide screen at default text size, the status and retry button should fit together in a single video frame. At large text sizes, let the content grow and scroll.

## State and rehearsal

The local simulated issuer owns the card’s confirmed status. Persist it on the device. Both screens read that value. The issuer accepts a desired state, making a repeated freeze safe. While a request is pending, keep the last confirmed status visible, label the action “Freezing…”, and disable repeat taps. Change the displayed status only after the issuer confirms the write.

The filming fixture starts with an active card. Its first freeze returns a definite rejection before changing the issuer record. Its second freeze succeeds. Keep this distinct from a timeout with an unknown outcome. Store the fixture attempt count across screen changes and app restarts. Give the test runner an explicit reset before each take and keep rehearsal controls outside the filmed UI.

## Proof on the pull request

1. Reset the fixture, open the card from the account, and tap “Freeze card”. Capture the failed request and the active status together.
2. Tap “Try again”. Capture the frozen status. Return to the account and confirm its card row also says “Frozen”.
3. Relaunch without resetting the fixture. Reopen the card and confirm “Frozen”. Unfreeze it and verify that the account row returns to “Active”.
4. Run the same interaction against the regression that displays “Frozen” after rejection. The agent should report a failure at step one. Attach the recording and a verdict naming the observed status and the expected status.

Before filming, inspect active, pending, failed, and frozen screens in light and dark appearances. Check a narrow phone and large system text. Labels and icons must communicate the result in grayscale, and a screen reader should announce the failure once and expose the retry action. Review the simulator recording at its actual size inside a desktop PR.

## References

- [React Native framework guidance](https://reactnative.dev/docs/environment-setup)
- [Wealthsimple](https://www.wealthsimple.com/en-ca)
- [Wise Design](https://wise.design/)
