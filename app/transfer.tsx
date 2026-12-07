import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action, LoadState, Page } from '../components/UI';
import { usePalette } from '../components/theme';
import { money, names, other, parseAmount, statement } from '../lib/accounts';
import { postTransfer, readTransfers } from '../lib/ledger';

import { Observe, ObserveErrorBoundary } from 'expo-observe';
import { authorizeTransfer } from '../lib/rehearsal';
import { runTransfer } from '../lib/transfer-flow';

export default function TransferRoute() {
  return <ObserveErrorBoundary fallback={({ resetError }) => <Page><LoadState error="Your transfer screen could not be loaded." retry={resetError} /></Page>}>
    <TransferScreen />
  </ObserveErrorBoundary>;
}

function TransferScreen() {
  const palette = usePalette();
  const router = useRouter();
  const source = useLocalSearchParams().source === 'savings' ? 'savings' : 'spending';
  const [amount, setAmount] = useState('');
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const completed = useRef(false);
  const [id] = useState(() => 'FT-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase());
  const reload = useCallback(() => {
    try { setBalance(statement(source, readTransfers()).balance); setError(''); }
    catch { setBalance(null); setError('Your account could not be loaded.'); }
  }, [source]);
  useFocusEffect(reload);
  const cents = parseAmount(amount);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  async function submit() {
    Keyboard.dismiss();
    if (pending.current || completed.current || balance === null) return;
    if (cents <= 0) { setError('Enter an amount greater than zero with up to two decimal places.'); return; }
    if (cents > balance) { setError('This amount exceeds your available balance.'); return; }
    if (!review) { setReview(true); setError(''); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    Observe.logEvent('transfer.started');
    const outcome = await runTransfer({ authorize: authorizeTransfer, post: () => postTransfer(id, source, cents) });
    if (outcome.status === 'completed') {
      completed.current = true;
      Observe.logEvent('transfer.completed');
      router.dismissTo('/');
    } else if (outcome.status === 'unconfirmed') {
      Observe.logEvent('transfer.unconfirmed');
      setError('We could not confirm this transfer, and no money has moved yet. Tap Confirm to try again. It will not be sent twice.');
    } else {
      Observe.reportError(outcome.cause);
      setError('Transfer could not be completed. Check your balance and try again.');
    }
    pending.current = false;
    setBusy(false);
  }
  return <Page>
    <Stack.Screen options={{ title: review ? 'Review transfer' : 'Transfer money', headerBackButtonDisplayMode: 'minimal' }} />
    {balance === null ? <LoadState error={error || null} retry={reload} /> : <View style={{ gap: 19 }}>
      <Text style={{ color: palette.secondary }}>Transfer amount · CAD</Text>
      {review ? <Text style={[styles.amount, { color: palette.ink }]}>{money(cents)}</Text> :
        <TextInput accessibilityLabel="Transfer amount in Canadian dollars" keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={palette.secondary}
          style={[styles.amount, { color: palette.ink, borderBottomWidth: 1, borderColor: palette.line }]} value={amount} onChangeText={v => { setAmount(v); setError(''); }} />}
      <View style={{ backgroundColor: palette.surface, borderColor: palette.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 20, gap: 16 }}>
        {[[ 'From', names[source] ], [ 'To', names[other(source)] ], [review ? 'Remaining balance' : 'Available to transfer', money(balance - (review ? cents : 0))]].map(([label, value]) =>
          <View key={label} style={{ gap: 3 }}><Text style={{ color: palette.secondary }}>{label}</Text><Text style={{ fontSize: 18, color: palette.ink, fontWeight: '500' }}>{value}</Text></View>)}
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: palette.error }}>{error}</Text> : null}
      <Action busy={busy} label={busy ? 'Sending transfer…' : review ? 'Confirm transfer' : 'Review transfer'} onPress={submit} id="transfer-submit" />
      {review && !busy && <Text accessibilityRole="button" onPress={() => setReview(false)} style={{ color: palette.ink, alignSelf: 'center', padding: 10 }}>Edit amount</Text>}
    </View>}
  </Page>;
}
const styles = StyleSheet.create({ amount: { fontSize: 46, fontWeight: '500', fontVariant: ['tabular-nums'], paddingVertical: 6 } });
