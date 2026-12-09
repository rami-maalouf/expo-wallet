import { ObserveErrorBoundary, useObserve } from 'expo-observe';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import PaymentCard from '../components/PaymentCard';
import { LoadState, Page } from '../components/UI';
import { usePalette } from '../components/theme';
import { useIssuer } from '../lib/issuer';

import { Balance } from '../components/Balance';
import { money, names, statement, type Account as AccountId, type Transfer } from '../lib/accounts';
import { dueLabel, savingsTarget, type Target } from '../lib/savings';
import { readTransfers } from '../lib/ledger';

export default function AccountRoute() {
  return <ObserveErrorBoundary fallback={({ resetError }) => <Page><LoadState error="Your accounts could not be loaded." retry={resetError} /></Page>}>
    <Account />
  </ObserveErrorBoundary>;
}

function Account() {
  const palette = usePalette();
  const router = useRouter();
  const issuer = useIssuer();
  const { markInteractive } = useObserve();
  const { width, fontScale } = useWindowDimensions();
  const status = issuer.frozen ? 'Frozen' : 'Active';
  const compactRows = width / fontScale < 285;

  const [account, select] = useState<AccountId>('spending');
  const [transfers, setTransfers] = useState<Transfer[] | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useCallback(() => {
    try { setTransfers(readTransfers()); setTarget(savingsTarget()); setLoadError(null); }
    catch { setTransfers(null); setLoadError('Your accounts could not be loaded.'); }
  }, []);
  useFocusEffect(reload);
  const ready = issuer.ready && transfers !== null;
  useEffect(() => { if (ready) markInteractive(); }, [ready, markInteractive]);
  if (!transfers || !target) return <Page><LoadState error={loadError} retry={reload} /></Page>;
  const { balance, entries } = statement(account, transfers);
  return (
    <Page>
      <View style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: palette.muted, padding: 3, borderRadius: 24, marginBottom: 20 }}>
        {(['spending', 'savings'] as const).map(key => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: account === key }}
          onPress={() => select(key)} style={{ borderRadius: 21, paddingHorizontal: 19, paddingVertical: 10, backgroundColor: account === key ? palette.button : 'transparent' }}>
          <Text style={{ fontWeight: '600', color: account === key ? palette.buttonText : palette.secondary }}>{key === 'spending' ? 'Spending' : 'Savings'}</Text>
        </Pressable>)}
      </View>
      <Text style={[styles.accountLabel, { color: palette.secondary }]}>{names[account]}</Text>
      <Balance cents={balance} />
      <Text style={[styles.caption, { color: palette.secondary }]}>Available balance · CAD</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Transfer money" onPress={() => router.push({ pathname: '/transfer', params: { source: account } })}
        style={({ pressed }) => ({ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingVertical: 11, paddingHorizontal: 17, borderRadius: 24, backgroundColor: palette.button, opacity: pressed ? 0.75 : 1 })}>
        <Ionicons name="swap-horizontal" size={18} color={palette.buttonText} /><Text style={{ color: palette.buttonText, fontWeight: '600' }}>Transfer</Text>
      </Pressable>

      {account === 'spending' && (issuer.ready ? (
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Expo Wallet debit card ending in 2048, ${status}`}
          accessibilityHint="Opens your card and its controls"
          testID="open-card"
          onPress={() => router.push('/card')}
          android_ripple={{ color: '#88888824' }}
          style={({ pressed }) => [styles.cardLink, { opacity: Platform.OS === 'ios' && pressed ? 0.75 : 1 }]}
        >
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <PaymentCard frozen={issuer.frozen} interactive={false} />
          </View>
          <View style={styles.cardFooter}>
            <Text style={[styles.cardName, { color: palette.ink }]}>Expo Wallet debit</Text>
            <View style={styles.inline}>
              <Ionicons accessible={false} name={issuer.frozen ? 'lock-closed-outline' : 'checkmark-circle-outline'}
                size={16} color={palette.secondary} />
              <Text testID="account-card-status" style={[styles.caption, { color: palette.secondary }]}>{status}</Text>
              <Ionicons accessible={false} name="chevron-forward" size={15} color={palette.secondary} />
            </View>
          </View>
        </Pressable>
      ) : <LoadState error={issuer.error} retry={issuer.reload} />)}

      {account === 'savings' && <Pressable accessibilityRole="button" accessibilityHint="Change savings target" onPress={() => router.push('/goal')}
        style={{ marginTop: 24, backgroundColor: palette.activeWash, borderRadius: 18, padding: 20, gap: 12 }}>
        <View style={styles.cardFooter}><Text style={[styles.cardName, { color: palette.active }]}>Savings target</Text>
          <Ionicons name="pencil-outline" size={17} color={palette.active} /></View>
        <Text style={{ fontSize: 30, fontWeight: '500', color: palette.ink }}>{money(target.cents)}</Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.surface, overflow: 'hidden' }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.active, width: `${Math.min(100, balance / target.cents * 100)}%` }} />
        </View>
        <Text testID="target-progress" style={{ color: palette.active }}>{balance >= target.cents ? 'Target reached' : money(target.cents - balance) + ' to go'} · by {dueLabel(target.due)}</Text>
      </Pressable>}
      <Text accessibilityRole="header" style={[styles.heading, { color: palette.ink }]}>Recent activity</Text>
      {entries.map(entry => {
        const amount = (entry.cents < 0 ? '−' : '+') + money(Math.abs(entry.cents));
        const when = new Date(entry.date);
        const date = when.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
        return <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`${entry.title}, ${date}, ${amount}, details`}
          onPress={() => router.push({ pathname: '/activity', params: { id: entry.id, account } })}
          style={({ pressed }) => [styles.transaction, { borderTopColor: palette.line, opacity: pressed ? 0.65 : 1 }]}>
          <View style={[styles.merchantIcon, { backgroundColor: entry.cents > 0 ? palette.activeWash : palette.muted }]}>
            <Ionicons name={entry.kind === 'transfer' ? 'swap-horizontal-outline' : entry.cents > 0 ? 'arrow-down-outline' : entry.id === 'cafe' ? 'cafe-outline' : entry.id === 'books' ? 'book-outline' : 'storefront-outline'} size={20} color={palette.ink} />
          </View>
          <View style={[styles.transactionBody, compactRows && styles.stacked]}>
            <View style={styles.transactionLabel}><Text style={[styles.merchant, { color: palette.ink }]}>{entry.title}</Text><Text style={[styles.caption, { color: palette.secondary }]}>{date}</Text></View>
            <Text style={[styles.amount, { color: entry.cents > 0 ? palette.active : palette.ink }]}>{amount}</Text>
          </View>
        </Pressable>;
      })}
    </Page>
  );
}

const styles = StyleSheet.create({
  accountLabel: { fontSize: 16, fontWeight: '500' },
  balance: { marginTop: 3, fontWeight: '500', letterSpacing: -2.8, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 14 },
  cardLink: { marginTop: 27, borderRadius: 16, overflow: 'hidden' },
  cardFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 12, paddingBottom: 6 },
  cardName: { fontSize: 16, fontWeight: '600' },
  inline: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  heading: { marginTop: 26, marginBottom: 12, fontSize: 23, fontWeight: '600', letterSpacing: -0.65 },
  transaction: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth },
  merchantIcon: { width: 42, height: 42, borderRadius: 21, justifyContent: 'center', alignItems: 'center' },
  transactionBody: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
  transactionLabel: { flexShrink: 1, gap: 3 },
  merchant: { fontSize: 16, fontWeight: '500' },
  amount: { fontSize: 15, fontWeight: '500', fontVariant: ['tabular-nums'] },
});
