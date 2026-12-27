export interface FeatureFlags {
  checkout: boolean;
  orderTracking: boolean;
  promoPush: boolean;
  dailyReminder: boolean;
}

export interface AppConfig {
  minVersion: string;
  latestVersion: string;
  updateUrl: string;
  maintenanceMessage: string;
  features: FeatureFlags;
}

export const DEFAULT_CONFIG: AppConfig = {
  minVersion: '1.0.0',
  latestVersion: '1.0.0',
  updateUrl: '',
  maintenanceMessage: '',
  features: {
    checkout: true,
    orderTracking: true,
    promoPush: true,
    dailyReminder: true,
  },
};

const FEATURE_KEYS: Record<string, keyof FeatureFlags> = {
  feature_checkout: 'checkout',
  feature_order_tracking: 'orderTracking',
  feature_promo_push: 'promoPush',
  feature_daily_reminder: 'dailyReminder',
};

const VERSION_PATTERN = /^\d+(\.\d+){0,2}$/;

export function parseConfig(rows: unknown, base: AppConfig = DEFAULT_CONFIG): AppConfig {
  const config: AppConfig = { ...base, features: { ...base.features } };
  if (!Array.isArray(rows)) return config;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const { key, value } = row as { key?: unknown; value?: unknown };
    if (typeof key !== 'string') continue;

    if (key in FEATURE_KEYS) {
      if (typeof value === 'boolean') config.features[FEATURE_KEYS[key]] = value;
      continue;
    }
    if ((key === 'min_version' || key === 'latest_version') && typeof value === 'string' && VERSION_PATTERN.test(value)) {
      config[key === 'min_version' ? 'minVersion' : 'latestVersion'] = value;
      continue;
    }
    if (key === 'update_url' && typeof value === 'string' && /^https:\/\//.test(value)) {
      config.updateUrl = value;
      continue;
    }
    if (key === 'maintenance_message' && typeof value === 'string') {
      config.maintenanceMessage = value.slice(0, 200);
    }
  }
  return config;
}
