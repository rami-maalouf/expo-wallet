import { Canvas, Circle, Path, Rect, Skia } from '@shopify/react-native-skia';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import type { Series } from '../lib/markets';
import { usePalette } from './theme';

const top = 12, bottom = 151, volumeTop = 174, height = 213;
export function MarketPlot({ series, index, select, label }: {
  series: Series; index: number; select: (i: number | null) => void; label: string;
}) {
  const p = usePalette();
  const [width, measure] = useState(300);
  const { bars } = series;
  const plot = useMemo(() => {
    const prices = bars.map(b => b.close);
    const low = Math.min(...prices), high = Math.max(...prices);
    const maxVolume = Math.max(1, ...bars.map(b => b.volume ?? 0));
    const step = (width - 12) / Math.max(1, bars.length - 1);
    const x = (i: number) => 6 + i * step;
    const y = (v: number) => high === low ? (top + bottom) / 2 : bottom - (v - low) * (bottom - top) / (high - low);
    const path = Skia.PathBuilder.Make(), volumes = Skia.PathBuilder.Make();
    const barWidth = Math.min(10, step * 0.72);
    bars.forEach((b, i) => {
      if (i) path.lineTo(x(i), y(b.close)); else path.moveTo(x(i), y(b.close));
      const h = (b.volume ?? 0) / maxVolume * (height - volumeTop);
      volumes.addRect(Skia.XYWHRect(x(i) - barWidth / 2, height - h, barWidth, h));
    });
    return { x, y, step, path: path.detach(), volumes: volumes.detach(), low, high };
  }, [bars, width]);
  const color = bars[bars.length - 1].close >= series.baseline ? p.active : p.error;
  const point = bars[index];
  const inspect = (x: number) => select(Math.max(0, Math.min(bars.length - 1, Math.round((x - 6) / plot.step))));
  return <View style={{ gap: 4 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ color: p.secondary }}>Price · {series.currency}</Text>
      <Text style={{ color: p.secondary }}>{plot.low.toFixed(2)} – {plot.high.toFixed(2)}</Text>
    </View>
    <View onLayout={e => measure(Math.max(20, e.nativeEvent.layout.width))} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityHint="Swipe up or down to inspect a trading interval" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => select(Math.min(bars.length - 1, Math.max(0, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      onStartShouldSetResponder={() => true} onResponderGrant={e => inspect(e.nativeEvent.locationX)}
      onResponderMove={e => inspect(e.nativeEvent.locationX)} onResponderRelease={() => select(null)} onResponderTerminate={() => select(null)}>
      <Canvas pointerEvents="none" style={{ width: '100%', height }}>
        {[top, (top + bottom) / 2, bottom].map(y => <Rect key={y} x={0} y={y} width={width} height={0.6} color={p.line} />)}
        <Path path={plot.path} color={color} style="stroke" strokeWidth={2.6} strokeJoin="round" strokeCap="round" />
        <Path path={plot.volumes} color={p.secondary} opacity={0.48} />
        <Rect x={plot.x(index)} y={top} width={1} height={height - top} color={color} opacity={0.4} />
        <Circle cx={plot.x(index)} cy={plot.y(point.close)} r={4.5} color={color} />
      </Canvas>
    </View>
  </View>;
}
