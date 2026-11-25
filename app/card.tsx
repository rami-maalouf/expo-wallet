import { useObserve } from 'expo-observe';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import PaymentCard from '../components/PaymentCard';
import { Action, LoadState, Page } from '../components/UI';
import { usePalette } from '../components/theme';
import { useIssuer } from '../lib/issuer';

export default function Card() {
  const palette = usePalette();
  const { frozen, ready, pending, error, change, reload, clearError } = useIssuer();
  const { markInteractive } = useObserve();
  useEffect(() => { if (ready) markInteractive(); }, [ready, markInteractive]);
  const [attempted, setAttempted] = useState(false);
  useFocusEffect(useCallback(() => {
    setAttempted(false);
    return clearError;
  }, [clearError]));

  const requestError = attempted ? error : null;
  const summary = requestError ?? (frozen ? 'New purchases are paused.' : 'Purchases are enabled.');
  useEffect(() => {
    if (requestError && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(requestError);
    }
  }, [requestError]);

  if (!ready) return <Page><LoadState error={error} retry={reload} /></Page>;

  const label = pending ? (frozen ? 'Unfreezing…' : 'Freezing…')
    : requestError ? 'Try again' : frozen ? 'Unfreeze card' : 'Freeze card';

  return (
    <Page>
      <PaymentCard frozen={frozen} interactive />
      <View style={styles.statusRow}>
        <View style={[styles.iconWell, { backgroundColor: frozen ? palette.frozenWash : palette.activeWash }]}>
          <Ionicons accessible={false} name={frozen ? 'lock-closed-outline' : 'checkmark-circle-outline'}
            size={25} color={frozen ? palette.frozen : palette.active} />
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[styles.kicker, { color: palette.secondary }]}>Card status</Text>
          <Text testID="card-status" style={[styles.status, { color: palette.ink }]}>{frozen ? 'Frozen' : 'Active'}</Text>
        </View>
      </View>
      <Text
        accessibilityLiveRegion={Platform.OS === 'android' && requestError ? 'polite' : 'none'}
        testID="card-message" style={[styles.message, { color: requestError ? palette.error : palette.secondary }]}
      >{summary}</Text>
      <View style={styles.action}>
        <Action id="card-action" label={label} busy={pending}
          icon={requestError ? 'refresh-outline' : frozen ? 'lock-open-outline' : 'snow-outline'}
          onPress={() => { setAttempted(true); void change(!frozen); }} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 24 },
  iconWell: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  kicker: { fontSize: 14, fontWeight: '500' },
  status: { fontSize: 29, fontWeight: '600', letterSpacing: -0.85 },
  message: { marginTop: 12, fontSize: 17, lineHeight: 25 },
  action: { marginTop: 25 },
});
