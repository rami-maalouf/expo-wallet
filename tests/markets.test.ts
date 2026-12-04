import { expect, test } from 'bun:test';
import { parseSeries } from '../lib/markets';

const sample = {
  meta: { currency: 'CAD', previousClose: 79, exchangeTimezoneName: 'America/Toronto' },
  timestamp: [1, 2, 3, 3, 4],
  indicators: { quote: [{ close: [80, null, 82, 83, 81], volume: [9, 5, null, 7, 0] }] },
};

test('keeps prices and volumes paired when observations are missing or duplicated', () => {
  const day = parseSeries(sample, '1D');
  expect(day.bars.map(b => [b.time, b.close, b.volume])).toEqual([[1000, 80, 9], [3000, 82, null], [4000, 81, 0]]);
  expect(day.baseline).toBe(79);
  expect(parseSeries(sample, '1M').baseline).toBe(80);
});

test('one point can be displayed and missing history is never invented', () => {
  expect(parseSeries({ ...sample, timestamp: [1] }, '1Y').bars).toHaveLength(1);
  expect(() => parseSeries(undefined, '1D')).toThrow();
});
