import { Stack } from 'expo-router';
import React from 'react';

import { Motion } from '@/constants/motion';

export default function AuthLayout() {
  // Memudar, bukan bergeser: gelas di sambutan dan di layar masuk terasa gelas yang sama.
  return <Stack screenOptions={{ headerShown: false, animation: 'fade', animationDuration: Motion.duration.tab }} />;
}
