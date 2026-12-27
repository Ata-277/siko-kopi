import { Stack } from 'expo-router';
import React from 'react';

import AdminGuard from '@/components/admin-guard';

// Aplikasi admin terpisah. Tab (Ringkasan, Pesanan, Menu, Kafe, Lainnya) di bawah; detail pesanan tampil di atasnya.
export default function AdminLayout() {
  return (
    <AdminGuard>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="[id]" />
        <Stack.Screen name="pindai" />
        <Stack.Screen name="atur/[bagian]" />
        <Stack.Screen name="shift" />
        <Stack.Screen name="harian" />
        <Stack.Screen name="rekap" />
        <Stack.Screen name="meja" />
        <Stack.Screen name="audit" />
        <Stack.Screen name="staf" />
      </Stack>
    </AdminGuard>
  );
}
