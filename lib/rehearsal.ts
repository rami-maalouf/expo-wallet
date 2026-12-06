import Storage from 'expo-sqlite/kv-store';

export type Scenario = 'normal' | 'transfer' | 'markets' | 'card';

export function setScenario(value: unknown) {
  const scenario: Scenario =
    value === 'transfer' || value === 'markets' || value === 'normal'
      ? value
      : 'card';
  Storage.setItemSync('expowallet.rehearsal', scenario);
}

export function scenario(): Scenario {
  return (Storage.getItemSync('expowallet.rehearsal') ?? 'card') as Scenario;
}

export async function authorizeTransfer() {
  // A slow issuer is not a failure. Wait for the real response so the
  // caller posts the transfer exactly once.
  const latency = scenario() === 'transfer' ? 5200 : 120;
  await new Promise((resolve) => setTimeout(resolve, latency));
}
