import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthInput, Reveal } from '@/components/auth-form';
import BrightWall from '@/components/bright-wall';
import Coupon from '@/components/coupon';
import { Birthday, CheckIn } from '@/components/daily-rewards';
import PopIn from '@/components/pop-in';
import { Mission, TierShelf } from '@/components/reward-goals';
import Rise from '@/components/rise';
import Skeleton from '@/components/skeleton';
import StampCard, { stampDelay } from '@/components/stamp-card';
import SunsetBackground from '@/components/sunset-background';
import { Text } from '@/components/text';
import { Btn, Notice, SheetTitle } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { useT } from '@/context/language';
import { ThemeScope, usePalette, useStyles, useThemeMode } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { useDaily } from '@/hooks/use-daily';
import { useSeen } from '@/hooks/use-seen';
import { useVouchers } from '@/hooks/use-vouchers';
import { cafeError } from '@/lib/cafe-api';
import { dateTimeWib } from '@/lib/cafe-time';
import { confirmAction, showMessage } from '@/lib/confirm';
import { translate } from '@/lib/i18n';
import { applyReferral, cardOf, claimVoucher, fetchLoyalty, freshStamps, giftVoucher, isUsable, Loyalty, STAMPS, Voucher } from '@/lib/rewards';
import { routes } from '@/lib/routes';

const share = (text: string) => {
  const message = translate(text);
  return Share.share({ message }).catch(() => {
    // Browser tanpa fitur berbagi: tampilkan teksnya supaya bisa disalin.
    showMessage('Kirim ini ke temanmu', message);
  });
};
const seenKey = (userId: string) => `siko_stamps_${userId}`;

// Ganti akun = halaman baru, supaya stempel dan isian akun lama tidak ikut terbawa.
export default function RewardsScreen() {
  const { user } = useAuth();
  return <Rewards key={user?.id ?? 'tamu'} userId={user?.id} />;
}

function Rewards({ userId }: { userId?: string }) {
  const styles = useStyles(makeStyles);
  const { vouchers, loaded: walletLoaded, failed: walletFailed, reload } = useVouchers();
  const { daily, loaded: dailyLoaded, reload: reloadDaily } = useDaily();
  const refreshDaily = () => reloadDaily().then(reload);
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null);
  const [fresh, setFresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const next = await fetchLoyalty();
      if (next) {
        // Pertama kali dibuka di HP ini: belum ada pembanding, jadi tidak ada yang dianggap baru.
        const seen = await AsyncStorage.getItem(seenKey(userId)).catch(() => null);
        const added = seen === null ? 0 : freshStamps(next.cups, Number(seen));
        setFresh(added);
        if (added > 0) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}), stampDelay(0));
        AsyncStorage.setItem(seenKey(userId), String(next.cups)).catch(() => {});
      }
      setLoyalty(next);
      setError('');
    } catch (e) {
      setError(cafeError(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), refreshDaily()]);
    setRefreshing(false);
  };

  const { seen, scroller, onSheet, onPart } = useSeen<'mission' | 'tier' | 'invite'>();
  const card = cardOf(loyalty?.cups ?? 0);
  const waiting = loading || !dailyLoaded;

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            {...scroller}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1 }}
            refreshControl={userId ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}>
            <Text style={styles.page} accessibilityRole="header">Hadiah</Text>

            <BrightWall style={styles.wall}>
              <Rise index={0}>
                {!userId ? (
                  <StampCard stamps={0} title={`${STAMPS} gelas, gratis 1`} note="Tiap gelas dapat satu stempel. Masuk dulu supaya tersimpan.">
                    <Btn title="Masuk atau daftar" style={{ marginTop: 16, marginRight: 4 }} onPress={() => router.push('/login')} />
                  </StampCard>
                ) : waiting && !loyalty ? (
                  <StampCard loading stamps={0} title="" note="" />
                ) : loyalty ? (
                  <StampCard
                    key={card.no}
                    stamps={card.stamps}
                    fresh={fresh}
                    title={card.full ? 'Kartu penuh, gratis 1!' : `${STAMPS - card.stamps} gelas lagi, gratis 1`}
                    note={card.full ? 'Vouchernya masuk dompet. Gelas berikutnya mulai kartu baru.' : fresh > 0 ? `${fresh} stempel baru dari pesananmu.` : 'Stempelnya masuk begitu pesananmu selesai.'}
                  />
                ) : (
                  <View style={styles.failed}>
                    <Text style={styles.failedTitle}>Stempelmu belum bisa dimuat</Text>
                    <Text style={styles.failedText}>{error || 'Coba lagi sebentar.'}</Text>
                    <Btn title="Coba lagi" busy={refreshing} style={{ marginTop: 14, marginRight: 4 }} onPress={refresh} />
                  </View>
                )}
              </Rise>
              {daily && loyalty && <Rise index={2}><CheckIn daily={daily} onDone={refreshDaily} /></Rise>}
            </BrightWall>

            <View style={styles.sheet} onLayout={onSheet}>
              {!userId ? (
                <WaysToEarn />
              ) : loyalty ? (
                <>
                  <Wallet vouchers={vouchers} loaded={walletLoaded} failed={walletFailed} onChange={reload} onReferral={load} />
                  <View onLayout={onPart('mission')}><Mission orders={loyalty.week_orders} seen={!!seen.mission} /></View>
                  <View onLayout={onPart('tier')}><TierShelf cups={loyalty.cups} seen={!!seen.tier} /></View>
                  <View style={styles.invite} onLayout={onPart('invite')}>
                    <Text style={styles.inviteTitle} accessibilityRole="header">{`Ajak teman, sama-sama dapat ${formatRupiah(10000)}`}</Text>
                    <PopIn on={!!seen.invite}><Text style={styles.code} selectable raw numberOfLines={1} adjustsFontSizeToFit>{loyalty.referral_code}</Text></PopIn>
                    <Text style={[styles.text, styles.onPink]}>Vouchernya masuk setelah pesanan pertama temanmu selesai.</Text>
                    <ThemeScope mode="light"><InviteButton code={loyalty.referral_code} /></ThemeScope>
                  </View>
                  {daily && <Birthday daily={daily} onDone={refreshDaily} />}
                </>
              ) : waiting ? (
                <>
                  <SheetTitle>Dompet voucher</SheetTitle>
                  <CouponSkeletons />
                </>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

function InviteButton({ code }: { code: string }) {
  const Senja = usePalette();
  return (
    <Btn title="Bagikan kode" icon="share-social-outline" bg={Senja.field} style={{ marginTop: 14, marginRight: 4 }} onPress={() => share(`Ngopi di Siko Kopi yuk! Daftar di aplikasinya, buka Hadiah, lalu pakai kodeku ${code}. Kita sama-sama dapat voucher ${formatRupiah(10000)}.`)} />
  );
}

// Seukuran kupon, jadi halaman tidak melompat saat isinya datang.
const CouponSkeletons = () => [0, 1].map((i) => <Skeleton key={i} style={{ height: 87, marginBottom: 12 }} />);

function Wallet({ vouchers, loaded, failed, onChange, onReferral }: { vouchers: Voucher[]; loaded: boolean; failed: boolean; onChange: () => Promise<unknown>; onReferral: () => Promise<unknown> }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { totalItems } = useCart();
  const { products } = useProducts();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const now = Date.now();
  // Urutannya tetap (yang paling cepat habis dulu), supaya kupon yang baru dikadokan tidak melompat.
  const shown = vouchers.filter((v) => !v.used_at && new Date(v.expires_at).getTime() > now);
  const count = shown.filter((v) => isUsable(v, now)).length;

  const gift = async (v: Voucher) => {
    setBusyId(v.id);
    try {
      const giftCode = await giftVoucher(v.id);
      await onChange();
      await share(`Aku traktir kamu "${v.title}" di Siko Kopi! Buka aplikasinya, masuk ke Hadiah, lalu pakai kode ${giftCode}. Berlaku sampai ${dateTimeWib(v.expires_at)}.`);
    } catch (e) {
      showMessage('Kadonya belum terkirim', cafeError(e));
    } finally {
      setBusyId(null);
    }
  };
  const cancelGift = async (v: Voucher) => {
    if (!(await confirmAction('Batalkan kado?', `Kode ${v.gift_code} tidak bisa dipakai temanmu lagi. Vouchernya kembali ke dompetmu.`, 'Ya, batalkan'))) return;
    setBusyId(v.id);
    try {
      await giftVoucher(v.id, true);
      await onChange();
    } catch (e) {
      showMessage('Kadonya belum dibatalkan', cafeError(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View>
      <SheetTitle>{`Dompet voucher${count ? ` (${count})` : ''}`}</SheetTitle>
      {!loaded ? (
        <CouponSkeletons />
      ) : vouchers.length === 0 && failed ? (
        <View style={styles.row}>
          <Text style={[styles.text, { flex: 1 }]}>Vouchermu belum bisa dimuat.</Text>
          <Btn title="Coba lagi" small bg={Senja.field} onPress={onChange} />
        </View>
      ) : shown.length === 0 ? (
        <Text style={[styles.text, { marginBottom: 14 }]}>Masih kosong. Voucher dari stempel, check-in, dan misi terkumpul di sini.</Text>
      ) : null}
      {shown.map((v, i) => (
        <Rise key={v.id} index={i}>
          <Coupon voucher={v} open={openId === v.id} onToggle={() => setOpenId((id) => (id === v.id ? null : v.id))}>
            {!v.gift_code && !!v.product_ids && (
              <>
                <Text style={styles.pickTitle}>Pilih salah satu</Text>
                <View style={styles.actions}>
                  {products.filter((p) => v.product_ids?.includes(p.id)).map((p) => (
                    <Btn key={p.id} title={p.name} small style={styles.grow} bg={Fixed.field} disabled={p.available === false} onPress={() => router.push(routes.product(p.id))} />
                  ))}
                </View>
              </>
            )}
            <View style={styles.actions}>
              {v.gift_code ? (
                <>
                  <Btn title="Kirim lagi" small style={styles.grow} bg={Fixed.yellow} busy={busyId === v.id} onPress={() => gift(v)} />
                  <Btn title="Batalkan kado" small style={styles.grow} bg={Fixed.field} disabled={busyId === v.id} onPress={() => cancelGift(v)} />
                </>
              ) : (
                <>
                  {(totalItems > 0 || !v.product_ids) && <Btn title={totalItems > 0 ? 'Pakai di keranjang' : 'Pilih menu dulu'} small style={styles.grow} bg={Fixed.orange} onPress={() => router.push(totalItems > 0 ? routes.cartWith(v.id) : routes.menu)} />}
                  <Btn title="Traktir teman" icon="gift-outline" small style={styles.grow} bg={Fixed.field} busy={busyId === v.id} onPress={() => gift(v)} />
                </>
              )}
            </View>
          </Coupon>
        </Rise>
      ))}
      <CodeSlot
        onVoucher={async (v) => {
          await onChange();
          setOpenId(v.id);
        }}
        onReferral={onReferral}
      />
    </View>
  );
}

// Tempat kupon berikutnya. Satu kolom untuk dua jenis kode: SIKO... = ajakan teman, KADO... = voucher kiriman.
function CodeSlot({ onVoucher, onReferral }: { onVoucher: (v: Voucher) => Promise<unknown>; onReferral: () => Promise<unknown> }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [done, setDone] = useState('');

  // Tanda + berputar jadi x.
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withSpring(open ? 1 : 0, Motion.springSoft);
  }, [open, turn]);
  const cross = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 135}deg` }] }));

  const redeem = async () => {
    const value = code.trim().toUpperCase();
    setBusy(true);
    setError(null);
    try {
      if (value.startsWith('KADO')) {
        const v = await claimVoucher(value);
        setDone(`Kamu dapat: ${v.title}`);
        await onVoucher(v);
      } else {
        await applyReferral(value);
        setDone('Kode ajakan terpasang. Bonusnya masuk setelah pesanan pertamamu selesai.');
        await onReferral();
      }
      setCode('');
      setOpen(false);
    } catch (e) {
      setError(cafeError(e));
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View style={styles.slot}>
        <Pressable onPress={() => { setOpen(!open); setDone(''); }} accessibilityRole="button" accessibilityLabel={t('Punya kode dari teman?')} aria-expanded={open} style={({ pressed }) => [styles.slotHead, pressed && { opacity: 0.7 }]}>
          <Animated.View style={cross}><Ionicons name="add" size={24} color={Senja.title} /></Animated.View>
          <Text style={styles.slotText}>Punya kode dari teman?</Text>
        </Pressable>
        <Reveal open={open}>
          <View style={styles.slotBody}>
            <AuthInput label="Kode ajakan atau kode kado" value={code} onChangeText={(text) => { setCode(text.toUpperCase()); setError(null); }} placeholder="SIKO... atau KADO..." autoCapitalize="characters" autoCorrect={false} maxLength={16} error={error} shake={shake} onSubmitEditing={() => { if (code.trim().length >= 5 && !busy) redeem(); }} />
            <Btn title="Pakai kode" style={{ marginTop: 12, marginRight: 4 }} busy={busy} disabled={code.trim().length < 5} onPress={redeem} />
          </View>
        </Reveal>
      </View>
      <Notice text={done} ok />
    </View>
  );
}

const WAYS = [
  ['10 gelas', 'Gratis 1 minuman pilihan'],
  ['3 pesanan seminggu', formatRupiah(15000)],
  ['Ajak 1 teman', formatRupiah(10000)],
  ['Check-in 7 hari', formatRupiah(5000)],
  ['Ulang tahun', 'Gratis 1 minuman'],
];
const WAY_COLORS = [Fixed.orange, Fixed.yellow, Fixed.pink, Fixed.lilac, Fixed.peach];
// Untuk tamu: apa saja yang menunggu setelah masuk, ditulis seperti daftar harga.
function WaysToEarn() {
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  return (
    <View>
      <SheetTitle>Cara dapat voucher</SheetTitle>
      {WAYS.map(([how, what], i) => (
        <Rise key={how} index={i + 2}>
          <View style={styles.way} accessible>
            <Text style={styles.how}>{how}</Text>
            <Text raw style={[styles.dots, dark && { color: WAY_COLORS[i] }]} numberOfLines={1} ellipsizeMode="clip" aria-hidden>{'.'.repeat(80)}</Text>
            <Text style={styles.what}>{what}</Text>
          </View>
        </Rise>
      ))}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  page: { minHeight: 75, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18, fontSize: 32, lineHeight: 40, fontWeight: '900', letterSpacing: -0.6, color: Senja.title },
  wall: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 22, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink },
  failed: { padding: 16, borderRadius: 14, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  failedTitle: { fontSize: 21, lineHeight: 26, fontWeight: '900', color: Fixed.ink },
  failedText: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Fixed.ink },
  sheet: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 32, backgroundColor: Senja.cream },
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16, marginRight: 4 },
  pickTitle: { marginTop: 8, fontSize: 14, fontWeight: '900', color: Fixed.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10, marginBottom: 2 },
  grow: { flexGrow: 1 },
  slot: { borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: Senja.title },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14 },
  slotText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '900', color: Senja.title },
  slotBody: { paddingHorizontal: 14, paddingBottom: 16, marginTop: -10 },
  invite: { marginTop: 30, marginHorizontal: -16, padding: 16, paddingBottom: 22, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.pink },
  onPink: { color: Fixed.ink },
  inviteTitle: { fontSize: 22, lineHeight: 27, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  code: { marginTop: 8, fontSize: 48, lineHeight: 58, fontWeight: '900', letterSpacing: 1, color: Fixed.ink },
  way: { flexDirection: 'row', alignItems: 'baseline', minHeight: 34 },
  how: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: Senja.ink },
  dots: { flex: 1, minWidth: 0, marginHorizontal: 4, fontSize: 14, lineHeight: 21, letterSpacing: 2, color: Senja.inkSoft },
  what: { fontSize: 15, lineHeight: 21, fontWeight: '900', color: Senja.title },
});
