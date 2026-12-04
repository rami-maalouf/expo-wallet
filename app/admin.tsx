import Constants from 'expo-constants';
import { Observe } from 'expo-observe';
import * as Updates from 'expo-updates';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Page, Action } from '../components/UI';
import { serif, usePalette } from '../components/theme';

export default function WorkflowSettings() {
  const colors = usePalette();
  const [channel, setChannel] = useState('preview');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const inFlight = useRef(false);

  async function switchChannel(target: string | null) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const label = target ?? Updates.channel ?? 'build channel';
    try {
      Updates.setUpdateRequestHeadersOverride(target ? { 'expo-channel-name': target } : null);
      setStatus(`Checking ${label}…`);
      Observe.logEvent('admin.channel_selected', { attributes: { channel: label } });
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable || result.isRollBackToEmbedded) {
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew || fetched.isRollBackToEmbedded) {
          await Updates.reloadAsync();
          return;
        }
      }
      setStatus(`Selected ${label}. No newer compatible update is available for this build.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The update could not be loaded.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function confirm(target: string | null) {
    if (target === '') {
      setStatus('Enter a channel name.');
      return;
    }
    Alert.alert(target ? `Use ${target}?` : 'Restore the build channel?',
      'Expo Wallet checks for a compatible update and reloads if one is available.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue', onPress: () => { void switchChannel(target); } }]);
  }

  return <Page>
    <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>Installation</Text>
    <View style={[styles.details, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {[
        ['Channel at launch', Updates.channel || 'Local'],
        ['Runtime', Updates.runtimeVersion || 'Local'],
        ['Update source', Updates.isEmbeddedLaunch || !Updates.isEnabled ? 'Embedded bundle' : 'Downloaded update'],
        ['Running update', Updates.updateId || 'Embedded'],
        ['Critical index', String(Constants.expoConfig?.extra?.criticalIndex ?? 0)],
      ].map(([label, value]) => <View key={label}>
        <Text style={{ color: colors.secondary }}>{label}</Text>
        <Text selectable style={[styles.value, { color: colors.ink }]}>{value}</Text>
      </View>)}
    </View>
    <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>Update channel</Text>
    {Updates.isEnabled ? <View style={styles.controls}>
      <Text style={[styles.copy, { color: colors.secondary }]}>Enter a preview, production, or pull request channel.</Text>
      <TextInput value={channel} onChangeText={setChannel} editable={!busy} autoCapitalize="none"
        autoCorrect={false} accessibilityLabel="Update channel" placeholder="preview"
        placeholderTextColor={colors.secondary} style={[styles.input, { color: colors.ink, borderColor: colors.line }]} />
      <Action id="choose-channel" label="Use channel" busy={busy}
        onPress={() => confirm(channel.trim())} />
      <Action id="restore-channel" label="Restore build channel" busy={busy} onPress={() => confirm(null)} />
      {status ? <Text accessibilityLiveRegion="polite" style={[styles.copy, { color: colors.ink }]}>{status}</Text> : null}
    </View> : <Text style={[styles.copy, { color: colors.secondary }]}>
      Open an EAS preview or production build with updates enabled to change channels.
    </Text>}
  </Page>;
}

const styles = StyleSheet.create({
  title: { fontFamily: serif, fontSize: 29, marginTop: 10, marginBottom: 12 },
  details: { gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, marginBottom: 18 },
  controls: { gap: 12 },
  value: { fontSize: 17, marginTop: 3 },
  copy: { fontSize: 16, lineHeight: 23 },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
});
