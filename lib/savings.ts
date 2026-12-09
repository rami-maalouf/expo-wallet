import Storage from 'expo-sqlite/kv-store';

const key = 'expowallet.savings-target.v1';

// a target is an amount and the day to reach it, as YYYY-MM-DD.
export type Target = { cents: number; due: string };

export function dueIn(months: number, from = new Date()) {
  const day = new Date(from.getFullYear(), from.getMonth() + months, from.getDate());
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

// reads the day in local time: new Date('YYYY-MM-DD') is utc and can show the day before.
export function dueLabel(due: string) {
  const [year, month, day] = due.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function savingsTarget(): Target {
  const raw = Storage.getItemSync(key);
  return raw === null ? { cents: 1000000, due: dueIn(12) } : JSON.parse(raw);
}

export function saveTarget(cents: number, due: string) {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw Error('Enter a positive target.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) throw Error('Choose a target date.');
  Storage.setItemSync(key, JSON.stringify({ cents, due }));
}
