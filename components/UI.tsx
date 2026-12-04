import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Page({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: palette.paper }}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ alignItems: 'center', paddingBottom: 32 + (Platform.OS === 'ios' ? 0 : insets.bottom) }}
    >
      <View style={{
        width: '100%', maxWidth: 580,
        paddingLeft: 22 + insets.left, paddingRight: 22 + insets.right, paddingTop: 18,
      }}>{children}</View>
    </ScrollView>
  );
}

export function Action({ label, icon, onPress, busy = false, id }: {
  label: string; icon?: IconName; onPress: () => void; busy?: boolean; id: string;
}) {
  const palette = usePalette();
  return (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      android_ripple={{ color: '#88888848' }}
      style={({ pressed }) => [
        styles.action, { backgroundColor: palette.button, opacity: pressed || busy ? 0.83 : 1 },
      ]}
    >
      {busy
        ? <ActivityIndicator size="small" color={palette.buttonText} />
        : icon && <Ionicons accessible={false} name={icon} size={19} color={palette.buttonText} />}
      <Text style={[styles.buttonText, { color: palette.buttonText }]}>{label}</Text>
    </Pressable>
  );
}

export function LoadState({ error, retry }: { error: string | null; retry: () => void }) {
  const palette = usePalette();
  return (
    <View style={{ paddingVertical: 40, gap: 20, alignItems: 'stretch' }}>
      {error ? <>
        <Text style={{ color: palette.ink, fontSize: 17 }}>{error}</Text>
        <Action label="Try again" onPress={retry} id="reload-issuer" />
      </> : <ActivityIndicator accessibilityLabel="Loading account" color={palette.ink} />}
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    minHeight: 54, borderRadius: 28, paddingHorizontal: 18, paddingVertical: 15, overflow: 'hidden',
    flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontWeight: '600', fontSize: 17, textAlign: 'center', flexShrink: 1 },
});
