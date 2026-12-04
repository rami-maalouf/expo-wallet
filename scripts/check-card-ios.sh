#!/usr/bin/env bash
set -euo pipefail

# use the device-bound launcher for the simulator selected by the caller.
driver="${1:?pass the path to an iOS agent-device launcher}"
app=dev.expo.demos.wallet
"$driver" open "$app"
"$driver" open "$app" expowallet:///rehearsal-reset
# ios may ask for confirmation on the first custom-scheme link.
if ! "$driver" wait 'id="open-card"' 2000; then
  "$driver" wait 'label="Open in “Expo Wallet”?"' 8000
  "$driver" alert accept
  "$driver" wait 'id="open-card"' 15000
fi
"$driver" press 'id="open-card"'
"$driver" wait text 'Purchases are enabled.' 8000
"$driver" press 'id="card-action"'
"$driver" wait text 'We couldn’t freeze your card. Purchases are still enabled.' 8000
"$driver" wait 'label="Active"' 8000
"$driver" press 'id="card-action"'
"$driver" wait text 'New purchases are paused.' 8000
"$driver" wait 'label="Frozen"' 8000
"$driver" open "$app" --relaunch
"$driver" wait 'label="Expo Wallet debit card ending in 2048, Frozen"' 15000
"$driver" press 'id="open-card"'
"$driver" wait text 'New purchases are paused.' 8000
"$driver" press 'id="card-action"'
"$driver" wait text 'Purchases are enabled.' 8000
"$driver" wait 'label="Active"' 8000
echo 'PASS: the rejected freeze stayed active, retry persisted across relaunch, and unfreezing restored purchases.'
