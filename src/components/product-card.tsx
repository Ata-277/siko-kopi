import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatRupiah, Product } from '@/data/products';

interface ProductCardProps {
  product: Product;
  featured?: boolean;
  onAdd: (product: Product) => void; // callback tombol tambah
  onPress?: () => void; // callback saat kartu ditekan (buka detail)
}

export default function ProductCard({ product, featured = false, onAdd, onPress }: ProductCardProps) {
  if (featured) {
    return (
      <Pressable style={styles.featuredCard} onPress={onPress}>
        <Image source={{ uri: product.image }} style={styles.featuredImage} />
        <View style={styles.featuredBody}>
          <View style={styles.badgeRow}>
            <Ionicons name="star" size={12} color="#FF6B6B" />
            <Text style={styles.badge}>Produk unggulan</Text>
          </View>
          <Text style={styles.featuredName}>{product.name}</Text>
          <Text style={styles.desc}>{product.description}</Text>
          <View style={styles.row}>
            <Text style={styles.price}>{formatRupiah(product.price)}</Text>
            <Pressable
              style={({ pressed }) => [styles.addButton, { opacity: pressed ? 0.7 : 1 }]}
              onPress={() => onAdd(product)}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.addText}>Tambah</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Image source={{ uri: product.image }} style={styles.image} />
      <View style={styles.info}>
        <Text style={styles.name}>{product.name}</Text>
        <Text style={styles.desc} numberOfLines={2}>
          {product.description}
        </Text>
        <Text style={styles.price}>{formatRupiah(product.price)}</Text>
      </View>
      <Pressable
        style={({ pressed }) => [styles.roundButton, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => onAdd(product)}>
        <Ionicons name="add" size={22} color="#fff" />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  featuredCard: {
    backgroundColor: '#FFFBF2',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(74, 44, 26, 0.06)',
    shadowColor: '#B5651D',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  featuredImage: { width: '100%', height: 200 },
  featuredBody: { padding: 16 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badge: { color: '#FF6B6B', fontSize: 12, fontWeight: '700' },
  featuredName: { fontSize: 24, fontWeight: '800', color: '#4A2C1A', marginTop: 4 },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBF2',
    borderRadius: 18,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(74, 44, 26, 0.06)',
    shadowColor: '#B5651D',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  image: { width: 80, height: 80, borderRadius: 14 },
  info: { flex: 1, marginHorizontal: 12 },
  name: { fontSize: 16, fontWeight: '700', color: '#4A2C1A' },

  desc: { fontSize: 13, color: '#8C6A55', marginTop: 2 },
  price: { fontSize: 16, fontWeight: '800', color: '#FF8A3D', marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF8A3D',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  addText: { color: '#fff', fontWeight: '700', marginLeft: 4 },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FF6B6B',
    alignItems: 'center',
    justifyContent: 'center',
  },
});