import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import Rise from '@/components/rise';
import { Muted, Notice, Section } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { colorAt, Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useWanted } from '@/hooks/use-wanted';
import { AdminOption, setOptionActive } from '@/lib/admin-api';

// Bahan dan pilihan racikan. Penuh warna = ada, kosong = habis.
export default function RacikanBoard({ options, onChanged }: { options: AdminOption[]; onChanged: () => void }) {
  const styles = useStyles(makeStyles);
  const groups = [...new Map(options.map((o) => [o.group_key, o.group_label]))];
  return (
    <View>
      <Muted>Ketuk yang habis. Pilihannya langsung hilang dari semua minuman.</Muted>
      {groups.map(([key, label], i) => (
        <Rise key={key} index={i}>
          <Section title={label}>
            <View style={styles.jars}>
              {options.filter((o) => o.group_key === key).map((o) => <Jar key={o.key} option={o} color={colorAt(i, Fixed)} onChanged={onChanged} />)}
            </View>
          </Section>
        </Rise>
      ))}
    </View>
  );
}

// Isinya surut saat ditandai habis, dan naik lagi saat sudah ada.
function Jar({ option: o, color, onChanged }: { option: AdminOption; color: string; onChanged: () => void }) {
  const styles = useStyles(makeStyles);
  const { shown: on, busy, error, run } = useWanted(o.is_active, o);
  const [height, setHeight] = useState(0);
  const level = useSharedValue(on ? 1 : 0);
  const press = useSharedValue(0);
  useEffect(() => {
    level.value = withTiming(on ? 1 : 0, { duration: 380, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
  }, [on, level]);
  const fill = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - level.value) * height }] }), [height]);
  const box = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.05 }] }));
  const { inkSoft } = usePalette();
  const text = useAnimatedStyle(() => ({ color: interpolateColor(level.value, [0.3, 0.7], [inkSoft, Fixed.ink]) }), [inkSoft]);
  const gone = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - level.value * 2) }));
  const toggle = async () => {
    if (await run(() => setOptionActive(o.key, !on), !on)) onChanged();
  };
  return (
    <View style={error ? styles.failed : undefined}>
      <Pressable
        onPress={toggle}
        disabled={busy}
        onPressIn={() => { press.value = withSpring(1, Motion.springPress); }}
        onPressOut={() => { press.value = withSpring(0, Motion.springPress); }}
        accessibilityRole="switch"
        accessibilityLabel={`${o.group_label} ${o.label}, ${on ? 'tersedia' : 'habis'}`}
        aria-checked={on}
        aria-busy={busy}>
        <Animated.View style={[styles.jar, box]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
          <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
          <Animated.Text style={[styles.label, !on && styles.crossed, text]}>{o.label}</Animated.Text>
          {!on && <Animated.Text style={[styles.out, gone]}>Habis</Animated.Text>}
        </Animated.View>
      </Pressable>
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  jars: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 },
  jar: { minHeight: 50, minWidth: 74, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 15, overflow: 'hidden', borderRadius: 10, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.field },
  fill: { ...StyleSheet.absoluteFill },
  label: { fontSize: 16, lineHeight: 21, fontWeight: '900' },
  crossed: { textDecorationLine: 'line-through' },
  out: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Senja.title },
  failed: { width: '100%', alignItems: 'flex-start' },
});
