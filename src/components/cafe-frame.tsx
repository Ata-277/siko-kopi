import React, { useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

import { CAFE_3D_URL } from '@/lib/cafe-map';

export interface CafeFrameHandle { tell: (message: object) => void }
export interface CafeFrameProps {
  ref: React.Ref<CafeFrameHandle>;
  uri: string;
  onText: (text: string) => void;
  onFail: () => void;
}

// Bingkai halaman 3D di HP. Versi browser-nya di cafe-frame.web.tsx.
export default function CafeFrame({ ref, uri, onText, onFail }: CafeFrameProps) {
  const web = useRef<WebView<object>>(null);
  useImperativeHandle(ref, () => ({
    tell: (message) => web.current?.injectJavaScript(`window.terimaPesan&&window.terimaPesan(${JSON.stringify(message)});true;`),
  }), []);
  return (
    <WebView<object>
      ref={web}
      source={{ uri }}
      style={styles.web}
      originWhitelist={[CAFE_3D_URL]}
      onShouldStartLoadWithRequest={(request) => request.url.startsWith(`${CAFE_3D_URL}/`)}
      onMessage={(e) => onText(e.nativeEvent.data)}
      onError={onFail}
      onHttpError={onFail}
      onRenderProcessGone={onFail}
      onContentProcessDidTerminate={onFail}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
    />
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
