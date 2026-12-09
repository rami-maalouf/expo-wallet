import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Page, Action } from '../components/UI';
import { usePalette } from '../components/theme';
import { parseAmount } from '../lib/accounts';
import { dueIn, dueLabel, saveTarget } from '../lib/savings';

const terms = [[3, '3 months'], [6, '6 months'], [12, '1 year']] as const;

export default function Goal() {
  const palette = usePalette();
  const router = useRouter();
  const [value, change] = useState('');
  const [months, setMonths] = useState<number>(12);
  const [error, setError] = useState('');
  const due = dueIn(months);
  return <Page>
    <Stack.Screen options={{ title: 'Savings target' }} />
    <View style={{ gap: 18 }}>
      <Text style={{ color: palette.secondary }}>New target · CAD</Text>
      <TextInput autoFocus value={value} onChangeText={v => { change(v); setError(''); }} accessibilityLabel="New savings target"
        keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={palette.secondary} style={{ fontSize: 44, color: palette.ink }} />
      <Text style={{ color: palette.secondary }}>Reach it in</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {terms.map(([term, label]) => <Pressable key={term} testID={`target-term-${term}`} accessibilityRole="radio"
          accessibilityState={{ selected: months === term }} onPress={() => setMonths(term)}
          style={{ borderRadius: 21, paddingHorizontal: 17, paddingVertical: 10, backgroundColor: months === term ? palette.button : palette.muted }}>
          <Text style={{ fontWeight: '600', color: months === term ? palette.buttonText : palette.secondary }}>{label}</Text>
        </Pressable>)}
      </View>
      <Text testID="target-due" style={{ color: palette.secondary }}>Target date · {dueLabel(due)}</Text>
      {error && <Text accessibilityRole="alert" style={{ color: palette.error }}>{error}</Text>}
      <Action id="save-target" label="Save target" onPress={() => {
        const cents = parseAmount(value);
        if (!cents) { setError('Enter a positive amount with up to two decimal places.'); return; }
        try { saveTarget(cents, due); router.dismissTo('/'); }
        catch { setError('Your target could not be saved. Try again.'); }
      }} />
    </View>
  </Page>;
}
