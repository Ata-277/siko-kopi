import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import { TextInput } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Img, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';

// Kolom cari di Beranda, Menu, dan daftar pesanan admin.
export default function SearchField({ value, onChange, placeholder, label = 'Cari menu' }: { value: string; onChange: (text: string) => void; placeholder: string; label?: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  // Kaca pembesarnya miring dan membesar selama kolomnya diisi.
  const [focused, setFocused] = useState(false);
  const look = useSharedValue(0);
  useEffect(() => {
    look.value = withSpring(focused ? 1 : 0, Motion.springSoft);
  }, [focused, look]);
  const lens = useAnimatedStyle(() => ({ transform: [{ scale: 1 + look.value * 0.16 }, { rotate: `${look.value * -14}deg` }] }));
  return (
    <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={styles.box}>
      <Animated.View style={lens}><Image source={Img.search} style={styles.icon} /></Animated.View>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={Senja.inkSoft}
        style={styles.input}
        accessibilityLabel={label}
        returnKeyType="search"
      />
      {value !== '' && (
        <Pressable onPress={() => onChange('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Hapus pencarian')}>
          <Ionicons name="close-circle" size={22} color={Senja.ink} />
        </Pressable>
      )}
    </Brutal>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', height: 50, paddingHorizontal: 12 },
  icon: { width: 22, height: 22, tintColor: Senja.ink },
  input: { flex: 1, minWidth: 0, height: '100%', marginLeft: 11, marginRight: 8, outlineStyle: 'solid', outlineWidth: 0, fontSize: 16, fontWeight: '600', color: Senja.ink },
});
