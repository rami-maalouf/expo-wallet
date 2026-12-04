export type Range = '1D' | '1M' | '1Y';
export type Security = { symbol: string; name: string; exchange: string };
export type Bar = { time: number; close: number; volume: number | null };
export type Series = { bars: Bar[]; currency: string; zone: string; baseline: number; previousClose: boolean };
export const featured: Security[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'Nasdaq' },
  { symbol: 'SHOP.TO', name: 'Shopify Inc.', exchange: 'Toronto' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', exchange: 'Nasdaq' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', exchange: 'NYSE Arca' },
];
const periods = { '1D': 'range=1d&interval=5m', '1M': 'range=1mo&interval=1d', '1Y': 'range=1y&interval=1d' };
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

type RawSeries = {
  meta?: { currency?: string; exchangeTimezoneName?: string; previousClose?: number; chartPreviousClose?: number };
  timestamp?: number[];
  indicators?: { quote?: { close?: (number | null)[]; volume?: (number | null)[] }[] };
};

export function parseSeries(raw: RawSeries | undefined, range: Range): Series {
  const quote = raw?.indicators?.quote?.[0];
  const bars: Bar[] = [];
  raw?.timestamp?.forEach((time, i) => {
    const close = quote?.close?.[i];
    const volume = quote?.volume?.[i];
    if (finite(time) && finite(close) && close > 0 && (!bars.length || time * 1000 > bars[bars.length - 1].time)) {
      bars.push({ time: time * 1000, close, volume: finite(volume) && volume >= 0 ? volume : null });
    }
  });
  const meta = raw?.meta;
  if (!bars.length || !meta?.currency) throw Error('Price history is unavailable.');
  const prior = meta.previousClose ?? meta.chartPreviousClose;
  const previousClose = range === '1D' && finite(prior) && prior > 0;
  return { bars, currency: meta.currency, zone: meta.exchangeTimezoneName || 'UTC', baseline: previousClose ? prior : bars[0].close, previousClose };
}

async function request(path: string, signal: AbortSignal) {
  const response = await fetch('https://query1.finance.yahoo.com' + path, { signal, headers: { 'User-Agent': 'ExpoWallet/1.0', Accept: 'application/json' } });
  if (!response.ok) throw Error('Market data is unavailable.');
  return response.json();
}
export async function fetchSeries(symbol: string, range: Range, signal: AbortSignal, pluralChartPath = false) {
  const chartPath = pluralChartPath ? '/v8/finance/charts/' : '/v8/finance/chart/';
  const body = await request(chartPath + encodeURIComponent(symbol) + '?' + periods[range], signal);
  return parseSeries(body.chart?.result?.[0], range);
}
export async function searchSecurities(query: string, signal: AbortSignal): Promise<Security[]> {
  const body = await request('/v1/finance/search?newsCount=0&quotesCount=8&q=' + encodeURIComponent(query), signal);
  return (body.quotes || []).flatMap((q: { symbol?: string; quoteType?: string; longname?: string; shortname?: string; exchDisp?: string }) =>
    q.symbol && ['EQUITY', 'ETF'].includes(q.quoteType || '') ? [{ symbol: q.symbol, name: q.longname || q.shortname || q.symbol, exchange: q.exchDisp || '' }] : []);
}
