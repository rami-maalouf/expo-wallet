import { useEffect } from 'react';
import { useObserve } from 'expo-observe';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import PaymentCard from '../components/PaymentCard';
import { type IconName, LoadState, Page } from '../components/UI';
import { usePalette } from '../components/theme';
import { useIssuer } from '../lib/issuer';

const purchases: { merchant: string; date: string; amount: string; icon: IconName }[] = [
  { merchant: 'Little June Café', date: 'November 24', amount: '−$6.40', icon: 'cafe-outline' },
  { merchant: 'Northline Books', date: 'November 23', amount: '−$28.50', icon: 'book-outline' },
  { merchant: 'Union Market', date: 'November 22', amount: '−$47.82', icon: 'storefront-outline' },
];

export default function Account() {
  const palette = usePalette();
  const router = useRouter();
  const issuer = useIssuer();
  const { markInteractive } = useObserve();
  useEffect(() => { if (issuer.ready) markInteractive(); }, [issuer.ready, markInteractive]);
  const { width, fontScale } = useWindowDimensions();
  const status = issuer.frozen ? 'Frozen' : 'Active';
  const compactRows = width / fontScale < 285;

  return (
    <Page>
      <Text style={[styles.accountLabel, { color: palette.secondary }]}>Everyday spending</Text>
      <Text
        accessibilityLabel="Balance: 2,480 dollars and 60 cents Canadian"
        style={[styles.balance, { color: palette.ink, fontSize: Math.min(58, (width - 44) / (5 * Math.max(1, fontScale / 1.3))) }]}
      >$2,480.60</Text>
      <Text style={[styles.caption, { color: palette.secondary }]}>Available balance · CAD</Text>

      {issuer.ready ? (
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Folio debit card ending in 2048, ${status}`}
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
            <Text style={[styles.cardName, { color: palette.ink }]}>Folio debit</Text>
            <View style={styles.inline}>
              <Ionicons accessible={false} name={issuer.frozen ? 'lock-closed-outline' : 'checkmark-circle-outline'}
                size={16} color={palette.secondary} />
              <Text testID="account-card-status" style={[styles.caption, { color: palette.secondary }]}>{status}</Text>
              <Ionicons accessible={false} name="chevron-forward" size={15} color={palette.secondary} />
            </View>
          </View>
        </Pressable>
      ) : <LoadState error={issuer.error} retry={issuer.reload} />}

      <Text accessibilityRole="header" style={[styles.heading, { color: palette.ink }]}>Recent activity</Text>
      {purchases.map((purchase) => (
        <View key={purchase.merchant} accessible accessibilityLabel={`${purchase.merchant}, ${purchase.date}, ${purchase.amount}`} style={[styles.transaction, { borderTopColor: palette.line }]}>
          <View style={[styles.merchantIcon, { backgroundColor: palette.muted }]}>
            <Ionicons accessible={false} name={purchase.icon} size={21} color={palette.ink} />
          </View>
          <View style={[styles.transactionBody, compactRows && styles.stacked]}>
            <View style={styles.transactionLabel}>
              <Text style={[styles.merchant, { color: palette.ink }]}>{purchase.merchant}</Text>
              <Text style={[styles.caption, { color: palette.secondary }]}>{purchase.date}</Text>
            </View>
            <Text style={[styles.amount, { color: palette.ink }]}>{purchase.amount}</Text>
          </View>
        </View>
      ))}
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
