import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LoadState, Page } from '../components/UI';
import { usePalette } from '../components/theme';
import { money, names, other, statement, type Entry } from '../lib/accounts';
import { readTransfers } from '../lib/ledger';

export default function Receipt() {
  const { id, account } = useLocalSearchParams();
  const selected = account === 'savings' ? 'savings' : 'spending';
  const p = usePalette();
  const [entry, setEntry] = useState<Entry>();
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    try {
      const found = statement(selected, readTransfers()).entries.find(row => row.id === id);
      setEntry(found);
      setError(found ? null : 'This transaction could not be found.');
    } catch { setError('Your transaction could not be loaded.'); }
  }, [id, selected]);
  useFocusEffect(load);
  return <Page>
    <Stack.Screen options={{ title: 'Transaction details', headerBackButtonDisplayMode: 'minimal' }} />
    {entry ? <View style={{ gap: 12 }}>
      <View style={{ alignSelf: 'flex-start', padding: 15, borderRadius: 30, backgroundColor: p.activeWash }}>
        <Ionicons size={25} color={p.active} name={entry.kind === 'transfer' ? 'swap-horizontal' : entry.kind === 'deposit' ? 'arrow-down' : 'bag-outline'} />
      </View>
      <Text style={{ fontSize: 21, color: p.ink }}>{entry.title}</Text>
      <Text style={{ fontSize: 44, fontWeight: '500', color: p.ink }}>{entry.cents < 0 ? '−' : '+'}{money(Math.abs(entry.cents))}</Text>
      <View style={{ marginTop: 14, borderRadius: 18, backgroundColor: p.surface, paddingHorizontal: 18 }}>
        {[
          ['Status', 'Posted'], ['Account', names[selected]],
          ...(entry.kind === 'transfer' ? [[entry.cents > 0 ? 'From' : 'To', names[other(selected)]]] : []),
          ['Date', new Date(entry.date).toLocaleDateString('en-CA', { dateStyle: 'long' })], ['Reference', entry.id],
        ].map(([label, value]) => <View key={label} style={{ borderBottomColor: p.line, borderBottomWidth: 0.5, paddingVertical: 13, gap: 3 }}>
          <Text style={{ color: p.secondary }}>{label}</Text><Text selectable style={{ fontSize: 17, color: p.ink }}>{value}</Text>
        </View>)}
      </View>
    </View> : <LoadState error={error} retry={load} />}
  </Page>;
}
