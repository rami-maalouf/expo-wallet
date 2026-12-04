import { useEffect } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { money } from '../lib/accounts';
import { usePalette } from './theme';

function Digit({ digit, size, color }: { digit: number; size: number; color: string }) {
  const position = useSharedValue(digit);
  const reduced = useReducedMotion();
  const height = Math.ceil(size * 1.22);
  useEffect(() => {
    position.value = reduced ? digit : withTiming(digit, { duration: 510, easing: Easing.out(Easing.cubic) });
  }, [digit, reduced, position]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: -position.value * height }] }));
  return <View style={{ height, overflow: 'hidden' }}><Animated.View style={motion}>
    {'0123456789'.split('').map(n => <Text key={n} allowFontScaling={false} style={{
      color, fontSize: size, lineHeight: height, height, fontWeight: '500', fontVariant: ['tabular-nums'],
    }}>{n}</Text>)}
  </Animated.View></View>;
}

export function Balance({ cents }: { cents: number }) {
  const { width, fontScale } = useWindowDimensions();
  const color = usePalette().ink;
  const value = money(cents);
  const size = Math.min(54 * fontScale, (Math.min(width, 580) - 52) / (value.length * 0.64));
  return <View accessible accessibilityLabel={`Available balance: ${value} Canadian`}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center' }}>
      {value.split('').map((ch, i) => /\d/.test(ch)
        ? <Digit key={value.length - i} digit={Number(ch)} size={size} color={color} />
        : <Text key={value.length - i} allowFontScaling={false} style={{ color, fontSize: size, lineHeight: Math.ceil(size * 1.22), fontWeight: '500' }}>{ch}</Text>)}
    </View>
  </View>;
}
