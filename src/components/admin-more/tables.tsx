import React, { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import StickerWall from '@/components/admin-more/sticker-wall';
import PopIn from '@/components/pop-in';
import QrCode from '@/components/qr-code';
import { Text } from '@/components/text';
import { Screen } from '@/components/ui';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { TABLE_IDS, tableCode, tableName, tableWord } from '@/lib/cafe-map';
import { TABLE_PREFIX } from '@/lib/qr';

// Meja yang ada di denah. Meeting room hanya lewat reservasi, jadi tidak punya stiker.
const CODES = TABLE_IDS.filter((id) => id !== 'RUANG-MEETING').map(tableCode);
const labelOf = (code: string) => tableName(code).replace('Meja ', '');

// Stiker meja: yang besar untuk di-screenshot dan dicetak, bentuknya sama dengan yang dicari pelanggan di Scan meja.
// Lembar di bawahnya untuk pindah meja; menyentuh satu stiker = mengelupasnya ke atas meja.
export default function AdminTables() {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const code = CODES[at];
  // Dua stiker per baris di HP; dipotong tepi halaman, tepi lembar, jarak, dan tepi stikernya.
  const small = Math.min(130, Math.floor((width - 76) / 2) - 16);
  return (
    <Screen staged title="QR meja" page={code}>
      <StickerWall
        value={`${TABLE_PREFIX}${code}`}
        color={Fixed.lilac}
        what="Meja"
        place={`Meja ${at + 1} dari ${CODES.length}`}
        onPrev={at > 0 ? () => setAt(at - 1) : undefined}
        onNext={at < CODES.length - 1 ? () => setAt(at + 1) : undefined}>
        <View style={styles.plate}>
          <Text style={styles.word} maxFontSizeMultiplier={1}>Meja</Text>
          <View style={styles.slot}><Text raw style={[styles.number, labelOf(code).length > 3 && { fontSize: 28 }]} maxFontSizeMultiplier={1}>{labelOf(code)}</Text></View>
        </View>
      </StickerWall>
      <Text style={styles.how}>Screenshot stikernya, cetak, lalu tempel di meja yang nomornya sama. Pelanggan scan dari aplikasi, dan mejanya langsung terkunci untuk dia.</Text>
      <View style={styles.sheet}>
        {CODES.map((c, i) => (
          <PopIn key={c} on order={Math.min(i, 5) / 2}>
            <Pressable onPress={() => setAt(i)} accessibilityRole="button" accessibilityLabel={`Tampilkan stiker ${tableWord(c)}`} accessibilityState={{ selected: i === at }} style={({ pressed }) => [styles.mini, i === at && styles.miniOn, pressed && { opacity: 0.7 }]}>
              <QrCode value={`${TABLE_PREFIX}${c}`} size={small} />
              <Text style={styles.miniText}>{tableName(c)}</Text>
            </Pressable>
          </PopIn>
        ))}
      </View>
    </Screen>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  plate: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10 },
  word: { fontSize: 28, lineHeight: 40, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  slot: { minWidth: 88, height: 44, alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 3, borderColor: Fixed.ink },
  number: { fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  how: { marginTop: 14, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  // Lembar bekas stiker: kertas licin yang lebih pucat dari dindingnya.
  sheet: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 16, padding: 14, borderRadius: 12, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  mini: { alignItems: 'center', padding: 5, paddingBottom: 4, borderRadius: 10, backgroundColor: Fixed.field, ...outline },
  miniOn: { backgroundColor: STAGE.ready },
  miniText: { marginTop: 2, fontSize: 14, lineHeight: 19, fontWeight: '900', color: Fixed.ink },
});
