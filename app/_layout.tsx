import Constants from 'expo-constants';
import { Observe, ObserveRoot } from 'expo-observe';
import { UpdateMonitor } from '../components/UpdateMonitor';
import { Pressable, Text } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { serif, usePalette } from '../components/theme';
import { IssuerProvider } from '../lib/issuer';

Observe.configure({
  environment: Constants.expoConfig?.extra?.observeEnvironment,
  dispatchInDebug: Boolean(Constants.expoConfig?.extra?.eas?.observe?.endpointUrl),
  networkTraces: { filter: { hosts: ['query1.finance.yahoo.com'] } },
  errorSampleRate: 1,
  integrations: { 'expo-router': true },
});
Observe.setGlobalAttributes({ project: 'demo project, simulated users' });

function RootLayout() {
  const palette = usePalette();
  const dark = useColorScheme() === 'dark';
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.paper }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <IssuerProvider>
        <Stack screenOptions={{
          headerStyle: { backgroundColor: palette.paper },
          headerTintColor: palette.ink,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.paper },
        }}>
          <Stack.Screen name="index" options={{
            title: 'Folio',
            headerRight: () => <Pressable accessibilityRole="button" onPress={() => router.push('/markets')} style={{ padding: 8 }}><Text style={{ color: palette.ink }}>Markets</Text></Pressable>,
            headerTitleStyle: { fontFamily: serif, fontSize: 26, fontWeight: '400' },
          }} />
          <Stack.Screen name="card" options={{ title: 'Your card', headerBackButtonDisplayMode: 'minimal' }} />
          <Stack.Screen name="admin" options={{ title: 'Workflow settings', headerBackButtonDisplayMode: 'minimal' }} />
        </Stack>
        <UpdateMonitor />
      </IssuerProvider>
    </GestureHandlerRootView>
  );
}

export default ObserveRoot.wrap(RootLayout);
