# Gambar 2D untuk aplikasi dan letak mejanya: python3 gambar.py pagi siang sore malam
from foto import *
import json, os
import numpy as np
from PIL import Image
W, H = 840, 1120
p,b,g = halaman(W, H, 1, '?foto=1&gerak=0&polos=1&app=1&waktu='+sys.argv[1])
os.makedirs('gambar', exist_ok=True)
JS = """([v]) => { const K = window.kafe; K.terima({type:'lantai', v}); 
  const s = v==='luar' ? {t:[0.2,2.4,-6.0], r:72, phi:1.06, th:0.62} : v===1 ? {t:[0.05,0.4,-7.7], r:39.5, phi:0.30, th:0} : {t:[-1.6,3.9,-9.3], r:33, phi:0.30, th:0};
  K.putar.minPolarAngle = 0; K.kamera.fov = 30; K.kamera.updateProjectionMatrix();
  K.putar.target.set(...s.t); K.kamera.position.setFromSpherical(new K.THREE.Spherical(s.r, s.phi, s.th)).add(K.putar.target); K.gambar(6);
  document.getElementById('pin').style.display='none'; }"""
def halus(im):
    # Tepi yang terpotong memudar ke langit, jadi tidak ada garis potong di layar.
    a = np.asarray(im).copy(); s = lambda n, r: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / r, 0, 1)
    x = s(W, 34); y = np.clip(np.arange(H)[::-1] / 110, 0, 1); f = np.outer(y*y*(3-2*y), x*x*(3-2*x))
    a[..., 3] = (a[..., 3] * f).astype(np.uint8); return Image.fromarray(a)
letak = {}
for w in sys.argv[1:]:
    g.evaluate("w=>window.terimaPesan({type:'waktu',v:w})", w); g.wait_for_timeout(3500)
    for v in ('luar',1,2):
        g.evaluate(JS, [v]); g.wait_for_timeout(1200); g.evaluate(JS, [v]); g.wait_for_timeout(700)
        g.screenshot(path='gambar/t.png', omit_background=True)
        im = halus(Image.open('gambar/t.png').convert('RGBA')); im.save(f'gambar/{w}-{v}.webp', quality=78, alpha_quality=80, method=6)
        print(w, v, os.path.getsize(f'gambar/{w}-{v}.webp')//1024, 'KB', im.getbbox())
        if v != 'luar':
            letak.update(g.evaluate("v => Object.fromEntries(Object.values(window.kafe.meja).filter(m => m.lantai===v).map(m => { const p = new window.kafe.THREE.Vector3(m.pos[0], m.pos[1]+0.75, m.pos[2]).project(window.kafe.kamera); return [m.id, [+((p.x+1)*50).toFixed(1), +((1-p.y)*50).toFixed(1)]]; }))", v))
for k,(x,y) in {'MEJA-M01':(-9,1.6),'MEJA-M02':(5.5,0),'MEJA-M03':(-9,-1.6)}.items(): letak[k]=[round(letak[k][0]+x,1),round(letak[k][1]+y,1)]  # tiga meja ini rapat, nomornya diselang-seling
json.dump(letak, open('gambar/letak.json','w')); print(letak); b.close(); p.stop()
