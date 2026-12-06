import { router } from 'expo-router';
import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import SunsetScene from '@/components/sunset-scene';
import SunsetBackground from '@/components/sunset-background';
import { Senja } from '@/constants/senja';

// Halaman pembuka, susunannya dari activity_intro Coffee-Shop
export default function IntroScreen() {
  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
          <Brutal bg={Senja.purple} radius={20} offset={6}>
            <SunsetScene height={300} />
          </Brutal>

          {/* Logo Siko Kopi */}
          <Image source={require('../../../assets/images/logo.png')} style={styles.logo} />

          <View style={styles.tag}>
            <Text style={styles.tagText}>Ayo mulai</Text>
          </View>
          <Text style={styles.big}>Cari kopi yang cocok buatmu</Text>

          <Brutal bg={Senja.orange} style={styles.button} innerStyle={styles.buttonInner} onPress={() => router.replace('/login')}>
            <Text style={styles.buttonText}>Mulai</Text>
          </Brutal>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: 20, justifyContent: 'center' },
  logo: { width: 110, height: 110, resizeMode: 'contain', alignSelf: 'center', marginTop: -70 },
  tag: {
    alignSelf: 'flex-start',
    marginTop: 28,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.pink,
    transform: [{ rotate: '-3deg' }],
  },
  tagText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  big: { marginTop: 12, fontSize: 34, lineHeight: 40, fontWeight: '900', color: Senja.ink },
  button: { alignSelf: 'flex-end', marginTop: 24 },
  buttonInner: { paddingVertical: 14, paddingHorizontal: 36 },
  buttonText: { color: Senja.ink, fontSize: 18, fontWeight: '900' },
});
