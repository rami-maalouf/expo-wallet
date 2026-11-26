export type Account = 'spending' | 'savings';
export const names = { spending: 'Everyday spending', savings: 'Reserve savings' };
export const other = (account: Account): Account => account === 'spending' ? 'savings' : 'spending';
export const money = (cents: number) => (cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });

export function parseAmount(input: string) {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(input.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : 0;
}

export type Entry = { id: string; title: string; date: string; cents: number; kind: 'purchase' | 'deposit' | 'transfer' };

export const opening: Record<Account, Entry[]> = {
  spending: [
    { id: 'cafe', title: 'Little June Café', date: '2026-11-24T12:00:00', cents: -640, kind: 'purchase' },
    { id: 'books', title: 'Northline Books', date: '2026-11-23T12:00:00', cents: -2850, kind: 'purchase' },
    { id: 'market', title: 'Union Market', date: '2026-11-22T12:00:00', cents: -4782, kind: 'purchase' },
    { id: 'pay', title: 'Payroll deposit', date: '2026-11-20T12:00:00', cents: 256332, kind: 'deposit' },
  ],
  savings: [{ id: 'reserve', title: 'Opening deposit', date: '2026-11-20T12:00:00', cents: 560000, kind: 'deposit' }],
};

export type Transfer = { id: string; source: Account; cents: number; date: string };

export function statement(account: Account, transfers: Transfer[]) {
  const entries: Entry[] = transfers.map(t => ({
    id: t.id, date: t.date, kind: 'transfer',
    title: (t.source === account ? 'To ' : 'From ') + names[other(account)].toLowerCase(),
    cents: t.source === account ? -t.cents : t.cents,
  }));
  entries.push(...opening[account]);
  return { entries, balance: entries.reduce((sum, row) => sum + row.cents, 0) };
}
