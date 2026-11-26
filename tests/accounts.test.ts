import { expect, mock, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { parseAmount, statement } from '../lib/accounts';

const db = new Database(':memory:');
mock.module('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: (sql: string) => db.exec(sql),
    runSync: (sql: string, ...args: (number | string)[]) => db.query(sql).run(...args),
    getFirstSync: (sql: string, ...args: string[]) => db.query(sql).get(...args),
    getAllSync: (sql: string) => db.query(sql).all(),
    withTransactionSync: (write: () => void) => db.transaction(write)(),
  }),
}));

test('transfers post once to both statements and cannot overdraw either account', async () => {
  const { readTransfers, postTransfer } = await import('../lib/ledger');
  expect(statement('spending', readTransfers()).balance).toBe(248060);
  postTransfer('first', 'spending', 12525);
  postTransfer('first', 'spending', 12525);
  expect(() => postTransfer('first', 'savings', 12525)).toThrow();
  expect(() => postTransfer('invalid', 'savings', 600000)).toThrow();
  expect(() => postTransfer('negative', 'spending', -50)).toThrow();
  const rows = readTransfers();
  expect(rows).toHaveLength(1);
  expect(statement('spending', rows).balance).toBe(235535);
  expect(statement('savings', rows).balance).toBe(572525);
  postTransfer('return', 'savings', 12525);
  expect(statement('spending', readTransfers()).balance).toBe(248060);
});

test('currency input preserves exact cents and rejects ambiguous values', () => {
  expect(parseAmount('0.01')).toBe(1);
  expect(parseAmount('125,2')).toBe(12520);
  for (const input of ['-5', '0.001', '1e3', '', '1,000.00']) expect(parseAmount(input)).toBe(0);
});
