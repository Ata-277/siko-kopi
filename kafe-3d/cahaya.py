# Gambar cahaya HDR -> WebP: akar pangkat tiga, supaya bagian gelap tetap halus di 8 bit.
import sys, os, numpy as np, cv2
from PIL import Image
P = 8.0
for w in sys.argv[1:]:
    for k in 'ABD':
        f = f'data/cahaya_{w}_{k}.npy'
        if not os.path.exists(f): print('belum ada', f); Image.fromarray(np.full((64,64,3),100,np.uint8)).save(f'publik/cahaya-{w}-{k}.webp'); continue
        a = np.load(f).astype(np.float32); a = np.nan_to_num(a, posinf=P)
        # Lampu 2950K dinetralkan sedikit, seperti mata yang menyesuaikan diri.
        y = (a@np.array([.2126,.7152,.0722],np.float32))[...,None]; a = a + (y-a)*(.30 if w=='malam' else .15)
        e = np.cbrt(np.clip(a, 0, P)/P)
        # Sisa bintik dirapikan tanpa mengaburkan tepi bayangan.
        m = cv2.medianBlur((e*255).astype(np.uint8), 3).astype(np.float32)/255
        e = np.where(np.abs(e-m) > .05, m, e).astype(np.float32)
        e = cv2.bilateralFilter(e, 5, .045, 1.4) if k != 'D' else e
        kosong = (a.sum(2) == 0); print(k, 'kosong', round(kosong.mean(),2), 'rata', e[~kosong].mean(0).round(3))
        Image.fromarray((np.clip(e,0,1)*255+.5).astype(np.uint8)).save(f'publik/cahaya-{w}-{k}.webp', quality=86, method=6)
        print(' ', os.path.getsize(f'publik/cahaya-{w}-{k}.webp')//1024, 'KB')
