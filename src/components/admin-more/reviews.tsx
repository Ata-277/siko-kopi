import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import NumberWheels from '@/components/number-wheels';
import { Photo } from '@/components/photo-field';
import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Muted, Notice, Screen, Stars } from '@/components/ui';
import Waiting from '@/components/waiting';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useProducts } from '@/context/products-context';
import { ThemeScope, usePalette, useStyles } from '@/context/theme';
import { useFetched } from '@/hooks/use-fetched';
import { usePartSeen } from '@/hooks/use-seen';
import { ratingAverage, ratingCounts } from '@/lib/back-office';
import { AdminReview, cafeError, fetchAllReviews, removeReviewPhoto } from '@/lib/cafe-api';
import { clockWib, pastDay } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';
import { deletePhoto } from '@/lib/profile-api';

// Warna kertas per bintang: yang kecewa merah muda, yang puas hijau.
const PAPER = [Fixed.pink, Fixed.pink, Fixed.peach, Fixed.yellow, STAGE.ready];
const TILT = [-1.1, 0.8, 0.5, -0.7, 1];
// Lembar yang mengintip dari balik blok kertas yang paling tebal.
const SHEETS = 5;
// Lewat dari ini kertasnya langsung tertempel, tidak menunggu giliran.
const LAND = 6;

// Perkiraan tinggi kertas dalam baris, supaya kolom kiri dan kanan sama panjang.
const linesOf = (r: AdminReview) => 5 + Math.ceil((r.comment?.length ?? 0) / 19) + (r.tags.length && 1 + Math.floor(r.tags.join(', ').length / 24)) + (r.photo ? 7 : 0);
function columnsOf(list: AdminReview[], count: number) {
  const columns = Array.from({ length: count }, () => ({ lines: 0, notes: [] as { review: AdminReview; order: number }[] }));
  list.forEach((review, order) => {
    const shortest = columns.reduce((a, b) => (b.lines < a.lines ? b : a));
    shortest.notes.push({ review, order });
    shortest.lines += linesOf(review);
  });
  return columns;
}

// Dinding kertas tempel: tiap ulasan satu lembar, warnanya mengikuti bintangnya.
export default function AdminReviews() {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const { data: list, setData, error, load } = useFetched(fetchAllReviews);
  const [only, setOnly] = useState<number | null>(null);
  const [failed, setFailed] = useState('');
  const removePhoto = async (r: AdminReview) => {
    if (!r.photo || !(await confirmAction('Hapus foto ini?', 'Fotonya hilang untuk semua orang. Teks ulasannya tetap ada.', 'Hapus foto'))) return;
    setFailed('');
    try {
      await removeReviewPhoto(r.order_item_id);
      await deletePhoto('ulasan', r.photo);
      setData((prev) => prev?.map((x) => (x.order_item_id === r.order_item_id ? { ...x, photo: null } : x)));
    } catch (e) {
      setFailed(cafeError(e));
    }
  };
  const shown = (list ?? []).filter((r) => !only || r.rating === only);
  return (
    <Screen staged title="Ulasan" onRefresh={load}>
      <Waiting ready={!!list} error={error} onRetry={load} what="Ulasan" heights={[64, 90, 220]} />
      {!!list?.length && <Summary list={list} only={only} onOnly={setOnly} />}
      {list?.length === 0 && <Brutal bg={STAGE.ready} innerStyle={{ padding: 16 }}><Text style={styles.empty}>Dindingnya masih kosong</Text><Text style={styles.comment}>Pelanggan bisa memberi ulasan setelah pesanannya selesai. Kertasnya tertempel di sini.</Text></Brutal>}
      <Notice text={failed} />
      {shown.length > 0 && (
        // HP sempit: satu kolom, supaya kalimatnya tidak terpotong tiap dua kata.
        <View style={styles.board}>
          {columnsOf(shown, width < 350 ? 1 : 2).map((column, c) => (
            <View key={c} style={styles.column}>
              {column.notes.map(({ review, order }) => <Note key={review.order_item_id} review={review} order={order} onRemovePhoto={() => removePhoto(review)} />)}
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

function Summary({ list, only, onOnly }: { list: AdminReview[]; only: number | null; onOnly: (n: number | null) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const counts = ratingCounts(list);
  const most = Math.max(...counts);
  const average = ratingAverage(list);
  return (
    <View>
      <View style={styles.score}>
        <NumberWheels text={average} size={58} color={Senja.title} label={`Rata-rata ${average} dari 5 bintang`} />
        <View style={{ flex: 1 }}>
          <Stars value={Number(average.replace(',', '.'))} size={20} />
          <Muted style={styles.from}>{`Dari ${list.length} ulasan terakhir`}</Muted>
        </View>
      </View>
      <View style={styles.pads}>
        {[5, 4, 3, 2, 1].map((n) => <Pad key={n} stars={n} count={counts[n - 1]} thick={Math.ceil((counts[n - 1] / most) * SHEETS)} picked={only === n} dim={only !== null && only !== n} onPress={() => onOnly(only === n ? null : n)} />)}
      </View>
    </View>
  );
}

// Blok kertas tempel: makin banyak ulasannya makin tebal. Diketuk = hanya bintang itu yang tampil di dinding.
function Pad({ stars, count, thick, picked, dim, onPress }: { stars: number; count: number; thick: number; picked: boolean; dim: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  const lift = useSharedValue(0);
  const press = useSharedValue(0);
  useEffect(() => {
    lift.value = withSpring(picked ? 1 : 0, Motion.springSoft);
  }, [picked, lift]);
  const top = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value * -6 + press.value * 3 }, { rotate: `${lift.value * -5}deg` }] }));
  const paper = { backgroundColor: PAPER[stars - 1] };
  return (
    <Pressable
      disabled={count === 0}
      onPress={onPress}
      onPressIn={() => { press.value = withSpring(1, Motion.springPress); }}
      onPressOut={() => { press.value = withSpring(0, Motion.springPress); }}
      accessibilityRole="button"
      accessibilityLabel={`Bintang ${stars}, ${count} ulasan`}
      accessibilityHint={picked ? 'Tampilkan semua ulasan' : 'Tampilkan bintang ini saja'}
      accessibilityState={{ selected: picked, disabled: count === 0 }}
      style={[styles.pad, (dim || count === 0) && { opacity: 0.45 }]}>
      <View style={styles.block}>
        {Array.from({ length: thick }, (_, i) => thick - i).map((i) => <View key={i} style={[styles.sheet, paper, { top: i * 2.5, left: i * 1.2 }]} />)}
        <Animated.View style={[styles.sheet, styles.face, paper, top]}>
          <Text raw style={styles.stars} maxFontSizeMultiplier={1}>{stars}</Text>
          <Ionicons name="star" size={15} color={Fixed.ink} />
        </Animated.View>
      </View>
      <Text raw style={[styles.count, picked && styles.countPicked]} maxFontSizeMultiplier={1.1}>{count}</Text>
    </Pressable>
  );
}

function Note({ review: r, order, onRemovePhoto }: { review: AdminReview; order: number; onRemovePhoto: () => void }) {
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  const { allProducts } = useProducts();
  const at = new Date(r.created_at).getTime();
  return (
    <PopIn on={seen} order={order < LAND ? order / 1.6 : 0}>
      <View style={[styles.note, { backgroundColor: PAPER[r.rating - 1] ?? Fixed.yellow, transform: [{ rotate: `${TILT[order % TILT.length]}deg` }] }]}>
        <View style={styles.glue} />
        <ThemeScope mode="light"><Stars value={r.rating} size={15} /></ThemeScope>
        <Text raw style={styles.product}>{allProducts.find((p) => p.id === r.product_id)?.name ?? 'Menu lama'}</Text>
        {r.comment && <Text raw style={styles.comment}>{r.comment}</Text>}
        {r.tags.length > 0 && <Text raw style={styles.tags}>{r.tags.join(', ')}</Text>}
        {r.photo && (
          <ThemeScope mode="light">
            <Photo bucket="ulasan" path={r.photo} style={styles.photo} />
            <Pressable onPress={onRemovePhoto} hitSlop={8} accessibilityRole="button" accessibilityLabel="Hapus foto ini" style={({ pressed }) => [styles.remove, pressed && { opacity: 0.6 }]}>
              <Ionicons name="trash" size={15} color={Fixed.ink} />
              <Text style={styles.removeText}>Hapus foto</Text>
            </Pressable>
          </ThemeScope>
        )}
        <Text raw style={styles.when}>{`${pastDay(at, Date.now())}, ${clockWib(at)}`}</Text>
      </View>
    </PopIn>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  from: { marginTop: 4, fontSize: 14, color: Senja.ink },
  pads: { flexDirection: 'row', gap: 6, marginTop: 14 },
  pad: { flex: 1, alignItems: 'center' },
  block: { width: 48, height: 62 },
  sheet: { position: 'absolute', left: 0, top: 0, width: 46, height: 46, borderRadius: 3, borderWidth: 2, borderColor: Senja.ink },
  face: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 3, borderColor: Fixed.ink },
  stars: { fontSize: 20, lineHeight: 26, fontWeight: '900', color: Fixed.ink },
  count: { fontSize: 15, lineHeight: 20, fontWeight: '900', fontVariant: ['tabular-nums'], color: Senja.ink },
  countPicked: { color: Senja.title },
  board: { flexDirection: 'row', gap: 12, marginTop: 20 },
  column: { flex: 1, gap: 14 },
  note: { paddingHorizontal: 12, paddingTop: 22, paddingBottom: 10, borderRadius: 3, borderWidth: 3, borderColor: Fixed.ink },
  // Bagian berperekat di atas kertas.
  glue: { position: 'absolute', left: 0, right: 0, top: 0, height: 14, backgroundColor: 'rgba(30, 16, 36, 0.13)' },
  product: { marginTop: 5, fontSize: 15, lineHeight: 20, fontWeight: '900', color: Fixed.ink },
  comment: { marginTop: 4, fontSize: 15, lineHeight: 21, fontWeight: '700', color: Fixed.ink },
  tags: { marginTop: 5, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
  photo: { height: 104, marginTop: 8, borderRadius: 3 },
  remove: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34 },
  removeText: { fontSize: 13, lineHeight: 18, fontWeight: '900', textDecorationLine: 'underline', color: Fixed.ink },
  when: { marginTop: 7, fontSize: 12, lineHeight: 16, fontWeight: '700', color: Fixed.ink },
  empty: { fontSize: 19, lineHeight: 25, fontWeight: '900', color: Fixed.ink },
});
