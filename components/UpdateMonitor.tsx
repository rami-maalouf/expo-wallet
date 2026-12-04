import Constants from 'expo-constants';
import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from './theme';

export function criticalIndex(manifest: unknown): number {
  const value = (manifest as { extra?: { expoClient?: { extra?: { criticalIndex?: number } } } })
    ?.extra?.expoClient?.extra?.criticalIndex;
  return typeof value === 'number' ? value : 0;
}

export function UpdateMonitor() {
  const [installing, setInstalling] = useState(false);
  const path = usePathname();
  const palette = usePalette();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!Updates.isEnabled || path === '/admin') return;
    let active = true;
    let checking = false;
    async function check() {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!active || !result.isAvailable ||
          criticalIndex(result.manifest) <= (Constants.expoConfig?.extra?.criticalIndex ?? 0)) return;
        setInstalling(true);
        const fetched = await Updates.fetchUpdateAsync();
        if (active && fetched.isNew && criticalIndex(fetched.manifest) > (Constants.expoConfig?.extra?.criticalIndex ?? 0)) {
          await Updates.reloadAsync();
        }
      } catch {
        // a demo device can lose connectivity. retry when it comes back.
      } finally {
        checking = false;
        if (active) setInstalling(false);
      }
    }
    void check();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
    const timer = setInterval(check, 15_000);
    return () => {
      active = false;
      subscription.remove();
      clearInterval(timer);
      setInstalling(false);
    };
  }, [path]);

  if (!installing) return null;
  return (
    <View style={{ position: 'absolute', top: 0, right: 0, left: 0, paddingTop: insets.top,
      paddingBottom: 10, alignItems: 'center', backgroundColor: palette.button }}>
      <Text accessibilityRole="alert" style={{ color: palette.buttonText }}>Installing a required update…</Text>
    </View>
  );
}
