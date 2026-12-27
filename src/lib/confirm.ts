import { Alert, Platform } from 'react-native';

import { translate } from '@/lib/i18n';

// Dialog konfirmasi lintas platform. Di Android/iOS memakai Alert bawaan.
// Di web memakai dialog di dalam aplikasi (ConfirmHost), karena window.confirm bisa
// diblokir/otomatis dibatalkan oleh browser tertanam dan Alert.alert bertombol tidak jalan di web.

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmText: string;
  resolve: (ok: boolean) => void;
}

let showDialog: ((req: ConfirmRequest) => void) | null = null;

export function registerConfirmHost(fn: ((req: ConfirmRequest) => void) | null) {
  showDialog = fn;
}

export function confirmAction(title: string, message: string, confirmText = 'Ya'): Promise<boolean> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (showDialog) showDialog({ title, message, confirmText, resolve });
      else resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
    });
  }
  return new Promise((resolve) => {
    Alert.alert(translate(title), translate(message), [
      { text: translate('Batal'), style: 'cancel', onPress: () => resolve(false) },
      { text: translate(confirmText), style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

export function showMessage(title: string, message: string) {
  if (Platform.OS === 'web') {
    if (showDialog) showDialog({ title, message, confirmText: '', resolve: () => {} });
    return;
  }
  Alert.alert(translate(title), translate(message));
}
