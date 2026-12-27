import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppConfig, DEFAULT_CONFIG, parseConfig } from '@/lib/flags';
import { supabase } from '@/lib/supabase';

const CACHE_KEY = 'siko_remote_config_v1';

export async function loadCachedConfig(): Promise<AppConfig> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const cached = JSON.parse(raw) as Partial<AppConfig>;
    return { ...DEFAULT_CONFIG, ...cached, features: { ...DEFAULT_CONFIG.features, ...cached.features } };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function fetchRemoteConfig(): Promise<AppConfig> {
  const { data, error } = await supabase.from('app_config').select('key, value');
  if (error) throw new Error(error.message);
  const config = parseConfig(data);
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(config)).catch(() => {});
  return config;
}
