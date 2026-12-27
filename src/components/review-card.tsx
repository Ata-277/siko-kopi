import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import PhotoField from '@/components/photo-field';
import { Btn, Card, Chip, Chips, Field, Notice, Stars, Strong } from '@/components/ui';
import { usePalette } from '@/context/theme';
import { useProducts } from '@/context/products-context';
import { cafeError, fetchMyReviews, MyReview, submitReview } from '@/lib/cafe-api';
import type { Order, OrderItem } from '@/lib/orders-api';
import { deletePhoto } from '@/lib/profile-api';

const TAGS = ['Kopi pas', 'Terlalu manis', 'Es kebanyakan', 'Porsi pas', 'Barista ramah', 'Cepat jadi'];

function ReviewItem({ item, initial }: { item: OrderItem; initial?: MyReview }) {
  const Senja = usePalette();
  const { reload } = useProducts();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [photo, setPhoto] = useState(initial?.photo ?? null);
  const [savedPhoto, setSavedPhoto] = useState(photo);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await submitReview(item.id, rating, tags, comment, photo);
      if (savedPhoto && savedPhoto !== photo) deletePhoto('ulasan', savedPhoto);
      setSavedPhoto(photo);
      setSaved(true);
      setOpen(false);
      reload();
    } catch (e) {
      setError(cafeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card bg={saved ? Senja.lilac : Senja.cream}>
      <Strong style={{ marginBottom: 8 }}>{item.product_name}</Strong>
      <Stars value={rating} size={32} onChange={(v) => { setRating(v); setOpen(true); }} />
      {open && (
        <View style={{ marginTop: 12 }}>
          <Chips>
            {TAGS.map((t) => (
              <Chip key={t} title={t} selected={tags.includes(t)} onPress={() => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))} />
            ))}
          </Chips>
          <Field label="Cerita sedikit (opsional)" value={comment} onChangeText={setComment} multiline maxLength={200} placeholder="Apa yang kamu suka, atau yang kurang?" />
          <PhotoField bucket="ulasan" path={photo} saved={savedPhoto} onChange={setPhoto} hint="Opsional. Fotonya bisa dilihat semua orang." />
          <Btn title={saved ? 'Perbarui ulasan' : 'Kirim ulasan'} busy={busy} style={{ marginTop: 12 }} onPress={save} />
        </View>
      )}
      {saved && !open && <Strong style={{ marginTop: 8 }}>Makasih ulasannya!</Strong>}
      <Notice text={error} />
    </Card>
  );
}

// Ulasan per menu, hanya untuk pesanan yang sudah selesai.
export default function ReviewList({ order }: { order: Order }) {
  const items = (order.items ?? []).filter((i, n, all) => i.product_id && all.findIndex((x) => x.product_id === i.product_id) === n);
  const [mine, setMine] = useState<Map<number, MyReview> | null>(null);
  const key = items.map((i) => i.id).join(',');

  useEffect(() => {
    if (key) fetchMyReviews(key.split(',').map(Number)).then((list) => setMine(new Map(list.map((r) => [r.order_item_id, r]))));
  }, [key]);

  if (!mine) return null;
  return items.map((i) => <ReviewItem key={i.id} item={i} initial={mine.get(i.id)} />);
}
