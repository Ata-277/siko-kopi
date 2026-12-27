import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { createBreadcrumbLog } from '@/lib/breadcrumbs';
import { supabase } from '@/lib/supabase';

export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

const log = createBreadcrumbLog(30);
let lastSignature = '';

export function logEvent(type: string, detail = '') {
  log.add(type, detail);
}

export function getBreadcrumbs() {
  return log.list();
}

export async function reportError(error: unknown, context: { fatal?: boolean; screen?: string } = {}) {
  const err = error instanceof Error ? error : new Error(String(error));
  const signature = `${err.message}|${context.screen ?? ''}`;
  if (signature === lastSignature) return;
  lastSignature = signature;

  console.error('[Siko Kopi] error:', err.message);
  const { error: insertError } = await supabase.from('app_errors').insert({
    message: err.message.slice(0, 500),
    stack: (err.stack ?? '').slice(0, 4000),
    fatal: !!context.fatal,
    screen: context.screen ?? null,
    app_version: APP_VERSION,
    platform: `${Platform.OS} ${Platform.Version}`,
    breadcrumbs: log.list(),
  });
  if (insertError) console.warn('Laporan error belum terkirim:', insertError.message);
}

let installed = false;

export function installGlobalErrorHandler() {
  const errorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: Error, fatal?: boolean) => void; setGlobalHandler: (h: (e: Error, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (installed || !errorUtils) return;
  installed = true;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    reportError(error, { fatal: isFatal }).catch(() => {});
    previous(error, isFatal);
  });
}
