import Storage from 'expo-sqlite/kv-store';

export type Scenario = 'normal' | 'transfer' | 'markets' | 'card' | 'upgrade';

export function setScenario(value: unknown) {
  const scenario: Scenario =
    value === 'transfer' || value === 'markets' || value === 'normal' || value === 'upgrade'
      ? value
      : 'card';
  Storage.setItemSync('expowallet.rehearsal', scenario);
  // a device that set a savings target of $7,500 in version 1.0 and then installed this version.
  if (scenario === 'upgrade') Storage.setItemSync('expowallet.savings-target.v1', '750000');
}

export function scenario(): Scenario {
  return (Storage.getItemSync('expowallet.rehearsal') ?? 'card') as Scenario;
}

// a named error so Observe groups transfer timeouts on their own.
export class TransferTimeoutError extends Error {
  name = 'TransferTimeoutError';
}

export async function authorizeTransfer() {
  const latency = scenario() === 'transfer' ? 5200 : 120;
  const timeout = 5000;
  await new Promise((resolve) =>
    setTimeout(resolve, Math.min(latency, timeout)),
  );
  if (latency > timeout) throw new TransferTimeoutError('Transfer authorization timed out');
}
