import Storage from 'expo-sqlite/kv-store';

const key = 'expowallet.savings-target.v1';

export function savingsTarget() {
  const raw = Storage.getItemSync(key);
  return raw === null ? 1000000 : Number(raw);
}

export function saveTarget(cents: number) {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw Error('Enter a positive target.');
  Storage.setItemSync(key, String(cents));
}
