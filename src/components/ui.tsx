import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, TextInputProps, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusLift } from '@/components/auth-form';
import { Text, TextInput } from '@/components/text';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import Staged from '@/components/staged';
import SunsetBackground from '@/components/sunset-background';
import { Motion } from '@/constants/motion';
import { Fixed, lit, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { useT } from '@/context/language';
import { useSeen } from '@/hooks/use-seen';
import { routes } from '@/lib/routes';

export type IconName = keyof typeof Ionicons.glyphMap;

interface ScreenProps {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  // Pesan untuk tamu; kalau diisi, isi layar hanya untuk yang sudah masuk.
  loginReason?: string;
  back?: boolean;
  loading?: boolean;
  onRefresh?: () => Promise<unknown>;
  // Bagian-bagiannya muncul bergiliran, dan isinya tahu kapan bagiannya terlihat (usePartSeen).
  staged?: boolean;
  // Di bawah judul, lalu bagian yang menempel di atas layar saat halamannya digulir.
  top?: React.ReactNode;
  // Isinya berganti (misalnya daftar ke formulir): halamannya mulai lagi dari atas.
  page?: string;
  sticky?: React.ReactNode;
}

export function Screen({ title, children, right, loginReason, back = true, loading, onRefresh, staged, top, page, sticky }: ScreenProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { user } = useAuth();
  const [refreshing, setRefreshing] = React.useState(false);
  const { seen, scroller, onSheet, onPart } = useSeen<string>();
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  React.useEffect(() => {
    if (page) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page]);
  const refresh = async () => {
    setRefreshing(true);
    await onRefresh?.();
    setRefreshing(false);
  };
  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={back ? ['top', 'bottom'] : ['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            ref={scroll}
            {...(staged && scroller)}
            stickyHeaderIndices={sticky ? [1] : undefined}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}>
            <View>
              <View style={styles.header}>
                {back && (
                  <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.home))}>
                    <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
                  </Brutal>
                )}
                <Text style={styles.headerTitle} accessibilityRole="header">{title}</Text>
                {right}
              </View>
              {top}
            </View>
            {sticky ? <View>{sticky}</View> : null}
            {loginReason && !user ? <LoginCard reason={loginReason} /> : loading ? <ActivityIndicator size="large" color={Senja.ink} style={{ marginTop: 40 }} /> : staged ? <View onLayout={onSheet}><Staged seen={seen} onPart={onPart}>{children}</Staged></View> : children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

export function LoginCard({ reason }: { reason: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  return (
    <Card bg={Senja.lilac}>
      <Text style={styles.strong}>{reason}</Text>
      <Btn title="Masuk atau daftar" icon="log-in-outline" onPress={() => router.push('/login')} style={{ marginTop: 14 }} />
    </Card>
  );
}

export function Section({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ marginTop: 24 }}>
      <View style={styles.sectionRow}>
        <Text style={styles.section} accessibilityRole="header">{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

// Judul bagian di halaman berlembar kertas (Hadiah).
export function SheetTitle({ children }: { children: string }) {
  const styles = useStyles(makeStyles);
  return <Text style={styles.sheetTitle} accessibilityRole="header">{children}</Text>;
}

export function Card({ children, bg, style, onPress, label }: { children: React.ReactNode; bg?: string; style?: object; onPress?: () => void; label?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <Brutal bg={bg} style={[{ marginBottom: 12 }, style]} innerStyle={styles.card} onPress={onPress} label={label}>
      {children}
    </Brutal>
  );
}

interface BtnProps {
  title: string;
  onPress: () => void;
  bg?: string;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  label?: string;
  style?: object;
}

export function Btn({ title, onPress, bg, icon, busy, disabled, small, label, style }: BtnProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const look = lit(bg ?? Senja.orange, Senja.ink);
  return (
    <Brutal bg={look.bg} radius={small ? 10 : undefined} offset={small ? 3 : undefined} style={style} innerStyle={[styles.btn, { height: small ? 44 : 52 }]} label={label ?? title} onPress={onPress} disabled={disabled || busy}>
      {busy ? (
        <ActivityIndicator color={look.ink} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={look.ink} />}
          <Text style={[styles.btnText, small && { fontSize: 14 }, { color: look.ink }]} numberOfLines={1}>{title}</Text>
        </>
      )}
    </Brutal>
  );
}

export function Field({ label, hint, style, onFocus, onBlur, ...props }: TextInputProps & { label: string; hint?: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        <FocusLift on={focused} />
        <TextInput
          placeholderTextColor={Senja.inkSoft}
          accessibilityLabel={label}
          {...props}
          style={[styles.input, props.multiline && styles.multiline, style]}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        />
      </View>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function Chip({ title, selected, onPress, icon, label }: { title: string; selected?: boolean; onPress: () => void; icon?: IconName; label?: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const ink = selected ? Fixed.ink : Senja.ink;
  return (
    <Brutal bg={selected ? Fixed.lilac : Senja.cream} radius={10} offset={3} innerStyle={styles.chip} label={`${label ?? title}${selected ? ', dipilih' : ''}`} onPress={onPress}>
      {selected ? <Bump on={!!selected}><Ionicons name="checkmark" size={16} color={ink} /></Bump> : icon ? <Ionicons name={icon} size={16} color={ink} /> : null}
      <Text style={[styles.chipText, { color: ink }]}>{title}</Text>
    </Brutal>
  );
}

export const Chips = ({ children, style }: { children: React.ReactNode; style?: object }) => {
  const styles = useStyles(makeStyles);
  return <View style={[styles.chips, style]}>{children}</View>;
};

// Baris nyala/mati. Seluruh baris bisa ditekan.
export function Toggle({ title, hint, value, onChange, icon }: { title: string; hint?: string; value: boolean; onChange: (v: boolean) => void; icon?: IconName }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const ink = value ? Fixed.ink : Senja.ink;
  return (
    <Brutal bg={value ? Fixed.lilac : Senja.cream} style={{ marginBottom: 10 }} innerStyle={styles.toggle} label={`${title}, ${value ? 'aktif' : 'mati'}`} hint={hint} onPress={() => onChange(!value)}>
      {icon && <Ionicons name={icon} size={20} color={ink} />}
      <View style={{ flex: 1 }}>
        <Text style={[styles.strong, { color: ink }]}>{title}</Text>
        {hint && <Text style={[styles.hint, value && { color: Fixed.inkSoft }]}>{hint}</Text>}
      </View>
      <Bump on={value}><Ionicons name={value ? 'checkbox' : 'square-outline'} size={26} color={ink} /></Bump>
    </Brutal>
  );
}

export function Stepper({ value, min, max, onChange, unit }: { value: number; min: number; max: number; onChange: (v: number) => void; unit: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.stepper}>
      <Brutal bg={Senja.cream} radius={10} offset={3} innerStyle={styles.step} label={`Kurangi ${unit}`} onPress={() => onChange(Math.max(min, value - 1))}>
        <Ionicons name="remove" size={20} color={Senja.ink} />
      </Brutal>
      <Bump on={value}><Text style={styles.stepValue}>{value} {unit}</Text></Bump>
      <Brutal bg={Fixed.orange} radius={10} offset={3} innerStyle={styles.step} label={`Tambah ${unit}`} onPress={() => onChange(Math.min(max, value + 1))}>
        <Ionicons name="add" size={20} color={Fixed.ink} />
      </Brutal>
    </View>
  );
}

// Berhasil = naik dan centangnya meletup. Gagal = menggeleng sebentar.
export function Notice({ text, ok }: { text: string; ok?: boolean }) {
  return text ? <NoticeBox key={text} text={text} ok={ok} /> : null;
}

function NoticeBox({ text, ok }: { text: string; ok?: boolean }) {
  const styles = useStyles(makeStyles);
  const up = useSharedValue(0);
  const shake = useSharedValue(0);
  const icon = useSharedValue(0);
  React.useEffect(() => {
    up.value = withTiming(1, { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    icon.value = withDelay(120, withSpring(1, Motion.springSoft), Motion.reduceMotion);
    if (ok) return;
    const leg = (to: number, duration: number) => withTiming(to, { duration, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    shake.value = withSequence(leg(6, 80), leg(-6, 80), leg(4, 60), leg(0, 60));
  }, [ok, up, shake, icon]);
  const box = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateX: shake.value }, { translateY: (1 - up.value) * 10 }] }));
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: 0.5 + icon.value * 0.5 }] }));
  return (
    <Animated.View style={[styles.notice, box, { backgroundColor: ok ? Fixed.lilac : Fixed.pink }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Animated.View style={pop}><Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={18} color={Fixed.ink} /></Animated.View>
      <Text style={styles.noticeText}>{text}</Text>
    </Animated.View>
  );
}

export function Stars({ value, onChange, size = 18 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  const Senja = usePalette();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', gap: onChange ? 8 : 2 }} accessible={!onChange} accessibilityLabel={onChange ? undefined : t(`${value} dari 5 bintang`)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          name={i <= Math.round(value) ? 'star' : 'star-outline'}
          size={size}
          color={Senja.ink}
          {...(onChange ? { onPress: () => onChange(i), accessibilityRole: 'button' as const, accessibilityLabel: t(`Beri ${i} bintang`), suppressHighlighting: true } : {})}
        />
      ))}
    </View>
  );
}

interface TextLineProps { children: React.ReactNode; style?: object; raw?: boolean }
export const Muted = ({ children, style, raw }: TextLineProps) => {
  const styles = useStyles(makeStyles);
  return <Text raw={raw} style={[styles.muted, style]}>{children}</Text>;
};
export const Strong = ({ children, style, raw }: TextLineProps) => {
  const styles = useStyles(makeStyles);
  return <Text raw={raw} style={[styles.strong, style]}>{children}</Text>;
};

const makeStyles = (Senja: Palette) => StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, marginBottom: 12 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 28, fontWeight: '900', color: Senja.title },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  section: { flex: 1, fontSize: 18, fontWeight: '900', color: Senja.title },
  sheetTitle: { marginTop: 28, marginBottom: 10, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  card: { padding: 14 },
  btn: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  label: { marginBottom: 6, fontSize: 14, fontWeight: '900', color: Senja.ink },
  inputWrap: { marginRight: 4 },
  input: {
    zIndex: 1, outlineWidth: 0, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink,
    backgroundColor: Senja.field, fontSize: 16, color: Senja.ink,
  },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  hint: { marginTop: 4, fontSize: 12, fontWeight: '600', color: Senja.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14 },
  chipText: { fontSize: 14, fontWeight: '800', color: Senja.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 80, textAlign: 'center', fontSize: 18, fontWeight: '900', color: Senja.ink },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, marginVertical: 10, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink },
  noticeText: { flex: 1, fontSize: 14, fontWeight: '800', color: Fixed.ink },
  muted: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: Senja.inkSoft },
  strong: { fontSize: 15, lineHeight: 21, fontWeight: '900', color: Senja.ink },
});
