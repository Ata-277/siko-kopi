import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';

import Brutal from '@/components/brutal';
import { Fixed } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { routes } from '@/lib/routes';

export default function BellButton() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} label="Notifikasi pesanan" onPress={() => router.push(routes.notifications)}>
      <Ionicons name="notifications-outline" size={22} color={Fixed.ink} />
    </Brutal>
  );
}
