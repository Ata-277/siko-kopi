import React from 'react';
import { StyleSheet, View } from 'react-native';

import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Accent, Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { ThemeScope, useStyles, useThemeMode } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';
import { calendarPage, clockWib } from '@/lib/cafe-time';

// Mode terang: posternya selalu ungu. Mode gelap: tiap poster punya warnanya sendiri.
const POSTER: Accent[] = ['lilac', 'yellow', 'pink', 'peach'];
export const posterColor = (index: number, dark: boolean) => Fixed[POSTER[dark ? index % POSTER.length : 0]];

// Poster acara di dinding: tanggalnya paling besar, karena itu yang dicari orang. children = tombol di bawahnya.
export default function EventPoster({ title, description, at, index, children }: { title: string; description?: string | null; at: number; index: number; children?: React.ReactNode }) {
  const seen = usePartSeen();
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  const t = useT();
  const p = calendarPage(at);
  return (
    <PopIn on={seen}>
      <View style={[styles.poster, { transform: [{ rotate: `${index % 2 ? 1.2 : -1.2}deg` }], backgroundColor: posterColor(index, dark) }]}>
        <View style={styles.top}>
          <Text raw style={styles.date}>{p.date}</Text>
          <Text raw style={styles.day}>{`${t(p.month)}\n${t(p.day)}, ${clockWib(at)}`}</Text>
        </View>
        <Text raw style={styles.title}>{title}</Text>
        {!!description && <Text raw style={styles.text}>{description}</Text>}
        {children && <ThemeScope mode="light">{children}</ThemeScope>}
      </View>
    </PopIn>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  poster: { marginTop: 4, marginBottom: 18, marginHorizontal: 4, padding: 16, borderRadius: 6, borderWidth: 3, borderColor: Senja.ink },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { fontSize: 60, lineHeight: 66, fontWeight: '900', letterSpacing: -2.4, color: Fixed.ink },
  day: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '800', color: Fixed.ink },
  title: { marginTop: 2, fontSize: 21, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  text: { marginTop: 2, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Fixed.ink },
});
