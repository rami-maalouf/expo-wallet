import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  Canvas, Fill, Group, Image, LinearGradient, Path, RoundedRect,
  Shader, vec, type SkImage,
} from '@shopify/react-native-skia';
import {
  GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle, useDerivedValue, useReducedMotion,
  useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { frozenPatina } from './art/frost';
import { metal } from './art/metal';

const ratio = 1.586;
const serif = Platform.select({ ios: 'Georgia', android: 'serif' });
const mono = Platform.select({ ios: 'Menlo', android: 'monospace' });
const spring = { damping: 19, stiffness: 165, overshootClamping: true };
const chipEtching = 'M0 8 H10 L14 12 H24 L28 8 H39 M0 20 H10 L14 16 H24 L28 20 H39 M10 0 V7 M28 0 V7 M10 21 V28 M28 21 V28 M0 14 H11 M27 14 H39 M16 0 V7 Q19 10 22 7 V0 M16 28 V22 Q19 19 22 22 V28';
const contactless = 'M49 10 Q52 14 49 18 M52 7 Q58 14 52 21 M55 4 Q64 14 55 24';
const lock = 'M3 8 V5 A4 4 0 0 1 11 5 V8 M2 8 H12 V16 H2 Z';

type Props = { frozen: boolean; interactive?: boolean };

export default function PaymentCard({ frozen, interactive = true }: Props) {
  const [width, setWidth] = useState(0);
  const [back, setBack] = useState(false);
  const [patina, setPatina] = useState<SkImage | null>(null);
  const reduced = useReducedMotion();
  const height = width / ratio;
  const tilt = useSharedValue(0);
  const turn = useSharedValue(0);
  const frost = useSharedValue(frozen ? 1 : 0);

  useEffect(() => {
    frost.value = withTiming(frozen ? 1 : 0, { duration: reduced ? 0 : 380 });
    if (!frozen || patina) return;
    let mounted = true;
    void frozenPatina().then(image => { if (mounted) setPatina(image); });
    return () => { mounted = false; };
  }, [frozen, frost, patina, reduced]);

  const flip = useCallback(() => setBack(previous => !previous), []);
  useEffect(() => {
    turn.value = reduced ? Number(back) : withSpring(Number(back), spring);
  }, [back, reduced, turn]);

  const drag = usePanGesture({
    enabled: interactive && !reduced,
    activeOffsetX: [-10, 10],
    failOffsetY: [-12, 12],
    onUpdate: event => {
      'worklet';
      tilt.value = Math.max(-1, Math.min(1, event.translationX / 76));
    },
    onFinalize: () => {
      'worklet';
      tilt.value = withSpring(0, spring);
    },
  });
  const tap = useTapGesture({
    enabled: interactive,
    maxDistance: 10,
    onActivate: () => {
      'worklet';
      scheduleOnRN(flip);
    },
  });
  const gestures = useExclusiveGestures(drag, tap);
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 850 }, { rotateY: `${turn.value * 180 + tilt.value * 10}deg` }],
  }));
  const frontStyle = useAnimatedStyle(() => ({ opacity: turn.value < 0.5 ? 1 : 0 }));
  const backStyle = useAnimatedStyle(() => ({ opacity: turn.value < 0.5 ? 0 : 1 }));
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    tilt: tilt.value + Math.sin(turn.value * Math.PI),
    frost: frost.value,
  }));

  const card = (
    <View
      testID={frozen && patina ? "card-webgpu-frost" : "card-metal"}
      accessible={interactive}
      accessibilityRole={interactive ? 'button' : undefined}
      accessibilityLabel={`Expo Wallet debit card ending in 2048. ${frozen ? 'Frozen' : 'Active'}. ${back ? 'Back' : 'Front'} of card.`}
      accessibilityHint={interactive ? 'Double tap to turn the card over.' : undefined}
      accessibilityActions={interactive ? [{ name: 'activate', label: 'Turn card over' }] : undefined}
      onAccessibilityTap={interactive ? flip : undefined}
      onAccessibilityAction={event => { if (interactive && event.nativeEvent.actionName === 'activate') flip(); }}
      importantForAccessibility={interactive ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!interactive}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={styles.footprint}
    >
      <Animated.View pointerEvents="none" style={[styles.card, bodyStyle]}>
        {width > 0 && (
          <Canvas style={StyleSheet.absoluteFill} accessible={false}>
            <Fill color={frozen ? '#475A63' : '#172737'} />
            {metal && <Fill><Shader source={metal} uniforms={uniforms} /></Fill>}
            {patina && <Image image={patina} x={0} y={0} width={width} height={height} opacity={frost} fit="fill" />}
          </Canvas>
        )}
        <Animated.View style={[styles.print, frontStyle]}>
          <View style={styles.topLine}>
            <Text allowFontScaling={false} style={styles.brand}>Expo Wallet</Text>
            {frozen && <Canvas style={styles.lock}><Path path={lock} color="#EFF6F8" style="stroke" strokeWidth={1.4} /></Canvas>}
          </View>
          <Canvas style={styles.chip}>
            <Group>
              <RoundedRect x={0} y={0} width={39} height={28} r={6}>
                <LinearGradient start={vec(0, 0)} end={vec(36, 35)} colors={frozen ? ['#EDF2EC', '#99A8AE', '#E5EAE5'] : ['#F4DAB5', '#BE9476', '#EDD3AE']} />
              </RoundedRect>
              <Path path={chipEtching} color={frozen ? '#66767B' : '#8C6B54'} style="stroke" strokeWidth={0.9} />
              <Path path={contactless} color="#EBE8DF" style="stroke" strokeWidth={1.5} strokeCap="round" />
            </Group>
          </Canvas>
          <View style={styles.bottomLine}>
            <Text allowFontScaling={false} style={styles.number}>•••• 2048</Text>
            <Text allowFontScaling={false} style={styles.debit}>DEBIT</Text>
          </View>
        </Animated.View>
        {interactive && (
          <Animated.View style={[styles.reverse, backStyle]}>
            <View style={styles.stripe} />
            <View style={styles.reversePrint}>
              <Text allowFontScaling={false} style={styles.micro}>CARDHOLDER</Text>
              <Text allowFontScaling={false} style={styles.holder}>A. Morgan</Text>
              <Text allowFontScaling={false} style={styles.micro}>EXPO WALLET   /   2048</Text>
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
  return interactive ? <GestureDetector gesture={gestures}>{card}</GestureDetector> : card;
}

const styles = StyleSheet.create({
  footprint: { width: '100%', aspectRatio: ratio },
  card: {
    flex: 1, backgroundColor: '#192A38', borderRadius: 17, borderCurve: 'continuous',
    overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#7A8182',
  },
  print: { ...StyleSheet.absoluteFill, justifyContent: 'space-between', padding: '6.6%' },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontFamily: serif, color: '#FCF0D9', fontSize: 35, lineHeight: 43, letterSpacing: -2 },
  chip: { width: 64, height: 28 },
  lock: { width: 15, height: 18 },
  bottomLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  number: { color: '#F3EBDE', fontFamily: mono, fontSize: 18, letterSpacing: 1.8 },
  debit: { color: '#FFF4E5', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  reverse: { ...StyleSheet.absoluteFill, transform: [{ rotateY: '180deg' }], paddingVertical: '7%' },
  stripe: { width: '100%', height: '23%', backgroundColor: '#0D141B' },
  reversePrint: { flex: 1, paddingHorizontal: '7%', paddingTop: 14, justifyContent: 'space-between' },
  micro: { fontSize: 9, fontWeight: '600', color: '#D3D7D9', letterSpacing: 1.8 },
  holder: { fontFamily: serif, fontStyle: 'italic', fontSize: 25, color: '#FFF1DC' },
});
