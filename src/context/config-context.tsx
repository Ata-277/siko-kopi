import { useNetworkState } from 'expo-network';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { AppConfig, DEFAULT_CONFIG, FeatureFlags } from '@/lib/flags';
import { fetchRemoteConfig, loadCachedConfig } from '@/lib/remote-config';
import { APP_VERSION, logEvent } from '@/lib/telemetry';
import { isUpdateAvailable, isUpdateRequired } from '@/lib/version';

interface ConfigContextType {
  config: AppConfig;
  isOnline: boolean;
  feature: (name: keyof FeatureFlags) => boolean;
  mustUpdate: boolean;
  canUpdate: boolean;
  refresh: () => void;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

export function ConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const network = useNetworkState();
  const isOnline = network.isConnected !== false && network.isInternetReachable !== false;

  const refresh = useCallback(() => {
    fetchRemoteConfig()
      .then((remote) => {
        setConfig(remote);
        logEvent('config', 'remote config dimuat');
      })
      .catch((e: Error) => logEvent('config', `pakai cache: ${e.message}`));
  }, []);

  useEffect(() => {
    loadCachedConfig().then(setConfig);
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      logEvent('lifecycle', state);
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    logEvent('network', isOnline ? 'online' : 'offline');
    if (isOnline) refresh();
  }, [isOnline, refresh]);

  const value: ConfigContextType = {
    config,
    isOnline,
    feature: (name) => config.features[name],
    mustUpdate: isUpdateRequired(APP_VERSION, config.minVersion),
    canUpdate: isUpdateAvailable(APP_VERSION, config.latestVersion),
    refresh,
  };

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfig(): ConfigContextType {
  const context = useContext(ConfigContext);
  if (!context) throw new Error('useConfig harus dipakai di dalam ConfigProvider');
  return context;
}
