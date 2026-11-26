import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Page, Action } from '../components/UI';
import { usePalette } from '../components/theme';
import { parseAmount } from '../lib/accounts';
import { saveTarget } from '../lib/savings';

export default function Goal() {
  const palette = usePalette();
  const router = useRouter();
  const [value, change] = useState('');
  const [error, setError] = useState('');
  return <Page>
    <Stack.Screen options={{ title: 'Savings target' }} />
    <View style={{ gap: 18 }}>
      <Text style={{ color: palette.secondary }}>New target · CAD</Text>
      <TextInput autoFocus value={value} onChangeText={v => { change(v); setError(''); }} accessibilityLabel="New savings target"
        keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={palette.secondary} style={{ fontSize: 44, color: palette.ink }} />
      {error && <Text accessibilityRole="alert" style={{ color: palette.error }}>{error}</Text>}
      <Action id="save-target" label="Save target" onPress={() => {
        const cents = parseAmount(value);
        if (!cents) { setError('Enter a positive amount with up to two decimal places.'); return; }
        try { saveTarget(cents); router.dismissTo('/'); }
        catch { setError('Your target could not be saved. Try again.'); }
      }} />
    </View>
  </Page>;
}
