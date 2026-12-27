import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, TextInput as RNTextInput, TextInputProps, TextStyle, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import Bump from '@/components/bump';
import { Text, TextInput } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';

const swap = { duration: Motion.duration.swap, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion };
const slide = { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion };

// Kalimat berganti di tempat: yang lama naik sedikit dan hilang, yang baru menyusul dari bawah.
export function SwapText({ text, style, heading, lines }: { text: string; style: StyleProp<TextStyle>; heading?: boolean; lines?: number }) {
  const [shown, setShown] = useState(text);
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (text === shown) return;
    opacity.value = withTiming(0, swap);
    y.value = withTiming(-4, swap, () => scheduleOnRN(setShown, text));
  }, [text, shown, opacity, y]);
  useEffect(() => {
    y.value = 4;
    y.value = withTiming(0, swap);
    opacity.value = withTiming(1, swap);
  }, [shown, opacity, y]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={animated}>
      <Text style={style} numberOfLines={lines} accessibilityRole={heading ? 'header' : undefined}>{shown}</Text>
    </Animated.View>
  );
}

// Kolom yang sedang diisi terangkat: bayangannya keluar dari bawah kolom.
export function FocusLift({ on }: { on: boolean }) {
  const styles = useStyles(makeStyles);
  const out = useSharedValue(0);
  useEffect(() => {
    out.value = withTiming(on ? 1 : 0, { duration: Motion.duration.fast, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [on, out]);
  const style = useAnimatedStyle(() => ({ opacity: out.value > 0 ? 1 : 0, transform: [{ translateX: out.value * 4 }, { translateY: out.value * 4 }] }));
  return <Animated.View style={[styles.lift, style]} pointerEvents="none" />;
}

// Isi yang terbuka dan tertutup dengan tingginya. Setelah tertutup dilepas, supaya tidak bisa difokus.
export function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [height, setHeight] = useState(0);
  if (open && !mounted) setMounted(true);
  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, slide, (finished) => {
      'worklet';
      if (finished && !open) scheduleOnRN(setMounted, false);
    });
  }, [open, progress]);
  const animated = useAnimatedStyle(() => ({ height: progress.value * height, opacity: progress.value }), [height]);
  if (!mounted) return null;
  return (
    <Animated.View style={[{ overflow: 'hidden' }, animated]}>
      <View style={{ position: 'absolute', left: 0, right: 0 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

// Dua pilihan dengan penanda yang bergeser: Masuk / Daftar, Hari ini / 7 hari.
export function AuthTabs({ labels, index, onChange, disabled, small }: { labels: string[]; index: number; onChange: (i: number) => void; disabled?: boolean; small?: boolean }) {
  const styles = useStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const tab = width / labels.length;
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = withTiming(index, slide);
  }, [index, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * tab }] }), [tab]);
  return (
    <View style={[styles.tabs, small && styles.tabsSmall]} accessibilityRole="tablist">
      <View style={styles.tabsInner} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && <Animated.View style={[styles.pill, { width: tab }, pill]} />}
        {labels.map((label, i) => (
          <Pressable key={label} style={styles.tab} disabled={disabled} onPress={() => onChange(i)} accessibilityRole="tab" accessibilityState={{ selected: i === index }}>
            <Text style={[styles.tabText, small && styles.tabTextSmall, i === index && { color: Fixed.ink }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Tanda benar atau salah yang meletup saat muncul.
function PopMark({ children }: { children: React.ReactNode }) {
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.value = withSpring(1, Motion.springSoft);
  }, [pop]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

interface AuthInputProps extends TextInputProps {
  label: string;
  error?: string | null;
  // Bertambah setiap kali kolom ini membuat pengiriman gagal.
  shake?: number;
  helper?: string;
  helperDone?: boolean;
  labelRight?: React.ReactNode;
  trailing?: React.ReactNode;
  ref?: React.Ref<React.ComponentRef<typeof RNTextInput>>;
}

export function AuthInput({ label, error, shake = 0, helper, helperDone, labelRight, trailing, onFocus, onBlur, ...props }: AuthInputProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const [focused, setFocused] = useState(false);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shake) return;
    const leg = (to: number, duration: number) => withTiming(to, { duration, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    x.value = withSequence(leg(6, 80), leg(-6, 80), leg(4, 60), leg(0, 60));
  }, [shake, x]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const note = error ?? helper;
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {labelRight}
      </View>
      <Animated.View style={[styles.inputWrap, animated]}>
        <FocusLift on={focused} />
        <TextInput
          placeholderTextColor={Senja.inkSoft}
          {...props}
          style={[styles.input, !!trailing && styles.inputTrailing, !!error && { borderColor: Senja.danger }]}
          accessibilityLabel={`${t(label)}${error ? `. ${t(error)}` : ''}`}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        />
        {trailing && <Bump on={!!props.secureTextEntry} style={styles.trailing}>{trailing}</Bump>}
      </Animated.View>
      {note && (
        <View style={styles.note} accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined}>
          {(error || helperDone) && <PopMark key={error ? 'salah' : 'benar'}><Ionicons name={error ? 'alert-circle' : 'checkmark-circle'} size={16} color={error ? Senja.danger : Senja.title} /></PopMark>}
          <Text style={[styles.noteText, !!error && { color: Senja.danger }, helperDone && !error && { color: Senja.title }]}>{note}</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  tabs: { height: 56, padding: 3, borderRadius: 12, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.field },
  tabsSmall: { height: 48, borderRadius: 10 },
  tabsInner: { flex: 1, flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 7, backgroundColor: Fixed.lilac },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  tabTextSmall: { fontSize: 14 },
  field: { paddingTop: 16 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '900', color: Senja.ink },
  // Ruang kanan dan bawah untuk bayangan saat kolomnya aktif.
  inputWrap: { marginRight: 4, marginBottom: 4 },
  lift: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 10, backgroundColor: Senja.shade },
  // zIndex: di web, bayangan yang absolut menutupi kolom kalau urutannya tidak ditulis.
  input: { zIndex: 1, outlineWidth: 0, height: 52, paddingHorizontal: 14, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.field, fontSize: 16, color: Senja.ink },
  inputTrailing: { paddingRight: 54 },
  trailing: { zIndex: 2, position: 'absolute', right: 2, top: 2, bottom: 2, width: 48 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.inkSoft },
});
