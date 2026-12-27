import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import AdminEvents from '@/components/admin-more/events';
import AdminInfo from '@/components/admin-more/info';
import AdminMenuQr from '@/components/admin-more/menu-qr';
import AdminPromo from '@/components/admin-more/promo';
import AdminReviews from '@/components/admin-more/reviews';
import AdminTables from '@/components/admin-more/tables';
import { useAuth } from '@/context/auth-context';
import { AdminSetting, routes } from '@/lib/routes';

const SETTINGS: Record<AdminSetting, { view: React.ComponentType; ownerOnly?: boolean }> = {
  jam: { view: AdminInfo, ownerOnly: true },
  promo: { view: AdminPromo, ownerOnly: true },
  acara: { view: AdminEvents, ownerOnly: true },
  ulasan: { view: AdminReviews },
  meja: { view: AdminTables },
  menu: { view: AdminMenuQr },
};

export default function AdminSettingScreen() {
  const { bagian } = useLocalSearchParams<{ bagian: AdminSetting }>();
  const { isOwner } = useAuth();
  const setting = SETTINGS[bagian];
  if (!setting || (setting.ownerOnly && !isOwner)) return <Redirect href={routes.admin} />;
  const View = setting.view;
  return <View />;
}
