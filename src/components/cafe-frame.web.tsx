import React, { useEffect, useImperativeHandle, useRef } from 'react';

import type { CafeFrameProps } from '@/components/cafe-frame';
import { CAFE_3D_URL } from '@/lib/cafe-map';

// Bingkai halaman 3D di browser. Iframe tidak memberi tahu kalau gagal memuat; itu ditangkap batas tunggu di CafeScene.
export default function CafeFrame({ ref, uri, onText }: CafeFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  useImperativeHandle(ref, () => ({ tell: (message) => frame.current?.contentWindow?.postMessage(message, CAFE_3D_URL) }), []);
  useEffect(() => {
    const read = (e: MessageEvent) => {
      if (e.origin === CAFE_3D_URL && e.source === frame.current?.contentWindow && typeof e.data === 'string') onText(e.data);
    };
    window.addEventListener('message', read);
    return () => window.removeEventListener('message', read);
  }, [onText]);
  return <iframe ref={frame} src={uri} title="Kafe 3D Siko Kopi" style={{ width: '100%', height: '100%', border: 0 }} />;
}
