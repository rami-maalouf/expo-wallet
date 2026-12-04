import { Observe } from 'expo-observe';
import { scenario } from '../lib/rehearsal';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MarketPlot } from '../components/MarketPlot';
import { Page } from '../components/UI';
import { serif, usePalette } from '../components/theme';
import { featured, fetchSeries, searchSecurities, type Range, type Security, type Series } from '../lib/markets';

const recent = new Map<string, Series>();

function Quote({ security, range }: { security: Security; range: Range }) {
  const p = usePalette();
  const key = security.symbol + ':' + range;
  const [series, setSeries] = useState(() => recent.get(key));
  const [failed, fail] = useState(false);
  const retry = useRef<() => void>(() => {});
  const [selection, select] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    Observe.logEvent('markets.viewed');
    let pending: AbortController | undefined;
    async function refresh() {
      if (pending || AppState.currentState === 'background') return;
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const next = await fetchSeries(security.symbol, range, controller.signal, scenario() === 'markets');
        if (active) {
          if (recent.size >= 36 && !recent.has(key)) recent.delete(recent.keys().next().value!);
          recent.set(key, next); setSeries(next); fail(false);
        }
      } catch { if (active) fail(true); }
      finally { clearTimeout(timeout); pending = undefined; }
    }
    retry.current = refresh;
    void refresh();
    const interval = setInterval(refresh, 60000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; clearInterval(interval); pending?.abort(); subscription.remove(); };
  }, [key, range, security.symbol]));
  const error = failed && <Pressable accessibilityRole="button" onPress={() => { fail(false); retry.current(); }} style={{ paddingVertical: 12 }}>
    <Text style={{ color: p.error }}>{series ? 'Refresh failed. Showing saved prices.' : 'Price history unavailable.'}  Retry</Text></Pressable>;
  if (!series) return <View style={{ height: 300, justifyContent: 'center' }}>{error || <ActivityIndicator accessibilityLabel="Loading history" color={p.ink} />}</View>;
  const { bars, currency, baseline } = series;
  const index = Math.min(selection ?? bars.length - 1, bars.length - 1);
  const point = bars[index], delta = point.close - baseline;
  const date = (time: number, detailed = false) => new Date(time).toLocaleString('en-CA', {
    timeZone: series.zone, ...(range !== '1D' || detailed ? { month: 'short', day: 'numeric', year: 'numeric' } as const : {}),
    ...(range === '1D' ? { hour: 'numeric', minute: '2-digit' } as const : {}),
  });
  const change = (delta < 0 ? '−' : '+') + Math.abs(delta).toFixed(2) + ' (' + (delta / baseline * 100).toFixed(2) + '%)';
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
      <Text style={{ color: p.ink, fontSize: 49, letterSpacing: -2, fontVariant: ['tabular-nums'] }}>{point.close.toFixed(2)}</Text>
      <Text style={{ color: p.secondary }}>{currency}</Text>
    </View>
    <Text style={{ color: delta < 0 ? p.error : p.active, fontWeight: '600' }}>{change} · {series.previousClose ? 'vs previous close' : 'from first close'}</Text>
    <Text style={{ color: p.secondary }}>{date(point.time, true)} · {series.zone.replace('America/', '').replace(/_/g, ' ')}</Text>
    <MarketPlot series={series} index={index} select={select} label={security.symbol + ', ' + date(point.time, true) + ', ' + point.close.toFixed(2) + ' ' + currency} />
    <View style={styles.row}><Text style={{ color: p.secondary }}>{date(bars[0].time)}</Text><Text style={{ color: p.secondary }}>{date(bars[bars.length - 1].time)}</Text></View>
    <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: p.line, marginTop: 4, paddingTop: 14 }]}>
      <Text style={{ color: p.secondary }}>{range === '1D' ? '5-minute' : 'Daily'} volume</Text>
      <Text style={{ color: p.ink, fontWeight: '600' }}>{point.volume === null ? 'Unavailable' : point.volume.toLocaleString('en-CA') + ' shares'}</Text>
    </View>
    <Text style={{ color: p.secondary, fontSize: 12 }}>Yahoo Finance · Prices may be delayed</Text>
    {error}
  </View>;
}

export default function Markets() {
  const p = usePalette();
  const [security, choose] = useState(featured[0]);
  const [range, period] = useState<Range>('1M');
  const [query, search] = useState('');
  const [results, show] = useState<Security[]>([]);
  const [status, setStatus] = useState('');
  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const timer = setTimeout(async () => {
      try {
        const matches = await searchSecurities(term, controller.signal);
        if (active) { show(matches); setStatus(matches.length ? '' : 'No stocks or ETFs found.'); }
      } catch { if (active) setStatus('Search is unavailable. Try again shortly.'); }
      finally { clearTimeout(timeout); }
    }, 280);
    return () => { active = false; clearTimeout(timeout); clearTimeout(timer); controller.abort(); };
  }, [term]);
  function pick(item: Security) { choose(item); search(''); Keyboard.dismiss(); }
  return <Page><Stack.Screen options={{ title: 'Markets', headerBackButtonDisplayMode: 'minimal' }} />
    <View style={[styles.search, { backgroundColor: p.muted }]}>
      <Ionicons name="search-outline" size={19} color={p.secondary} />
      <TextInput accessibilityLabel="Search stocks and ETFs" placeholder="Search stocks and ETFs" placeholderTextColor={p.secondary}
        autoCorrect={false} value={query} onChangeText={v => {
          search(v);
          if (v.trim() !== term) { show([]); setStatus('Searching…'); }
        }} clearButtonMode="while-editing"
        style={{ flex: 1, color: p.ink, fontSize: 16 }} />
    </View>
    {term ? <View style={{ gap: 2 }}>
      {!!status && <Text style={{ color: p.secondary, marginVertical: 18 }}>{status}</Text>}
      {results.map(s => <Pressable key={s.symbol} accessibilityRole="button" onPress={() => pick(s)} style={[styles.row, styles.result, { borderColor: p.line }]}>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ color: p.ink, fontWeight: '700' }}>{s.symbol}</Text><Text style={{ color: p.secondary }}>{s.name}</Text></View>
        <Text style={{ color: p.secondary }}>{s.exchange}</Text>
      </Pressable>)}
    </View> : <>
      <View style={[styles.options, { marginVertical: 18 }]}>{featured.map(s => <Pressable key={s.symbol} accessibilityRole="button" accessibilityState={{ selected: s.symbol === security.symbol }}
        onPress={() => pick(s)} style={[styles.chip, { backgroundColor: s.symbol === security.symbol ? p.button : p.muted }]}>
        <Text style={{ color: s.symbol === security.symbol ? p.buttonText : p.ink }}>{s.symbol}</Text></Pressable>)}</View>
      <Text style={{ color: p.secondary }}>{security.symbol} · {security.exchange}</Text>
      <Text accessibilityRole="header" style={{ color: p.ink, fontFamily: serif, fontSize: 32, marginVertical: 4 }}>{security.name}</Text>
      <View style={[styles.options, { marginVertical: 12 }]}>{(['1D','1M','1Y'] as const).map(r => <Pressable key={r} onPress={() => period(r)} accessibilityRole="button"
        accessibilityState={{ selected: range === r }} style={[styles.chip, { borderColor: range === r ? p.ink : p.line, borderWidth: 1 }]}>
        <Text style={{ color: p.ink }}>{r}</Text></Pressable>)}</View>
      <Quote key={security.symbol + range} security={security} range={range} />
    </>}
  </Page>;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  options: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 22 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 15, borderRadius: 16, minHeight: 46 },
  result: { paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
});
