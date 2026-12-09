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
  if (raw === null) return { cents: 1000000, due: dueIn(12) };
  return readTarget(JSON.parse(raw));
}

// version 1.0 saved only the amount in cents, as a bare number. It has no date, so it gets the default one.
function readTarget(saved: unknown): Target {
  if (typeof saved === 'number' && Number.isSafeInteger(saved) && saved > 0) return { cents: saved, due: dueIn(12) };
  const { cents, due } = (saved ?? {}) as Partial<Target>;
  if (Number.isSafeInteger(cents) && cents! > 0 && typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due)) return { cents: cents!, due };
  return { cents: 1000000, due: dueIn(12) };
}

export function saveTarget(cents: number, due: string) {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw Error('Enter a positive target.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) throw Error('Choose a target date.');
  Storage.setItemSync(key, JSON.stringify({ cents, due }));
}
