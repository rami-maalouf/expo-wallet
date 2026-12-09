import { beforeEach, expect, mock, test } from 'bun:test';

const records = new Map<string, string>();
mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => records.get(key) ?? null,
    setItemSync: (key: string, value: string) => { records.set(key, value); },
    removeItemSync: (key: string) => { records.delete(key); },
  },
}));

const { dueIn, dueLabel, saveTarget, savingsTarget } = await import('../lib/savings');

beforeEach(() => records.clear());

test('a new install has the default target with a date one year away', () => {
  const target = savingsTarget();
  expect(target.cents).toBe(1000000);
  expect(target.due).toBe(dueIn(12));
});

test('a saved target keeps its amount and its date', () => {
  saveTarget(250000, '2027-06-30');
  expect(savingsTarget()).toEqual({ cents: 250000, due: '2027-06-30' });
});

test('the date is counted and shown in local time', () => {
  expect(dueIn(3, new Date(2026, 10, 15))).toBe('2027-02-15');
  expect(dueLabel('2027-02-15')).toContain('2027');
  expect(dueLabel('2027-02-15')).toContain('15');
});

test('a target needs a positive amount and a date', () => {
  expect(() => saveTarget(0, '2027-06-30')).toThrow();
  expect(() => saveTarget(100, 'soon')).toThrow();
});

test('a target saved by version 1.0 as a bare amount keeps its amount and gets a date', () => {
  records.set('expowallet.savings-target.v1', '750000');
  const target = savingsTarget();
  expect(target.cents).toBe(750000);
  expect(target.due).toBe(dueIn(12));
  expect(() => dueLabel(target.due)).not.toThrow();
  expect(records.get('expowallet.savings-target.v1')).toBe('750000');
});
