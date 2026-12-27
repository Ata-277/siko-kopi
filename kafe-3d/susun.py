# Dari hasil Blender ke bahan halaman 3D: lembar tekstur dan data model mentah.
import json, sys, os, numpy as np, cv2
src = 'data'
info = json.load(open(f'{src}/info.json')); foto = json.load(open(f'{src}/kecil/info.json'))
S = 512
lin = lambda h: np.array([(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (1,3,5))])
tolin = lambda a: np.where(a <= .04045, a/12.92, ((a+.055)/1.055)**2.4)
tos = lambda a: np.where(a <= .0031308, a*12.92, 1.055*np.power(np.clip(a,0,None),1/2.4)-.055)
hexa = {'plester':'#E5DFD5','beton':'#97948E','jati':'#966740','andesit':'#6F6E6C','kerikil':'#84827D','aspal':'#2D2F34','teraso':'#C9C1B5','bata':'#9E4F3B','kain':'#6E675E','kulit':'#5B4A3C'}
relief = {'plester':.18,'beton':.8,'jati':.5,'andesit':1,'kerikil':1.1,'aspal':1,'teraso':.2,'bata':1,'kain':.7,'kulit':1.2}
alas = {'fern_02':'fern_02','anthurium_botany_01':'anthurium_botany_01','calathea_orbifolia_01':'calathea_orbifolia_01','potted_plant_02_leaves':'potted_plant_02_leaves','potted_plant_02_pot':'potted_plant_02_pot'}
rd = lambda p: cv2.cvtColor(cv2.imread(p, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
lembar = np.zeros((S*len(info['lapis']), S, 4), np.uint8)
for i, k in enumerate(info['lapis']):
    a = np.full((S,S), 255, np.uint8)
    if k == 'putih': rgb = np.full((S,S,3), 255, np.uint8)
    elif k in hexa:
        c = tolin(rd(f'{src}/kecil/{k}_warna.png')/255.) * (lin(hexa[k])/np.array(foto[k]['warna']))**(.55 if k=='bata' else 1)
        n = rd(f'{src}/kecil/{k}_normal.png')/127.5-1
        l = np.array([-.45,.55,.70]); l /= np.linalg.norm(l)
        # Relief dari peta normal dititipkan ke warnanya, jadi HP tidak perlu menghitungnya.
        sh = np.clip((n@l)/l[2], .3, 1.7); c = c*(1+(sh/sh.mean()-1)*relief[k])[...,None]
        rgb = (np.clip(tos(c),0,1)*255+.5).astype(np.uint8)
    elif k in alas:
        rgb = cv2.resize(rd(f'{src}/{k}__{k}_diff.png'), (S,S), interpolation=cv2.INTER_AREA)
        p = f'{src}/{k}__{k}_alpha.png'
        if os.path.exists(p):
            a = cv2.resize(cv2.imread(p, 0), (S,S), interpolation=cv2.INTER_AREA)
            # Warna daun dilebarkan ke luar tepinya supaya tidak ada garis hitam.
            m = (a>200).astype(np.float32); f = rgb*m[...,None]
            for r in (5,15,41,121):
                w = cv2.blur(m,(r,r)); b = cv2.blur(f,(r,r))/np.maximum(w,1e-4)[...,None]; ok = (m==0)&(w>1e-3); f[ok]=b[ok]; m[ok]=1
            rgb = np.clip(f,0,255).astype(np.uint8)
    elif k == 'qr': rgb = rd(f'{src}/qr.png')
    else: rgb = cv2.resize(rd(f'{src}/{k.replace(" ","_")}__{k.replace(" ","_")}.png'), (S,S), interpolation=cv2.INTER_AREA)
    lembar[i*S:(i+1)*S] = np.dstack([rgb,a])
from PIL import Image
Image.fromarray(lembar).save('publik/lapis.webp', quality=80, method=6, alpha_quality=70, exact=True)
print('lapis', os.path.getsize('publik/lapis.webp')//1024, 'KB')
z = np.load(f'{src}/bentuk.npz'); out = []; blob = bytearray()
for k in 'ABDK':
    pos = z[f'{k}_pos']; s = z[f'{k}_simpul']
    pos = np.stack([pos[:,0], pos[:,2], -pos[:,1]],1)
    uv = z[f'{k}_uv'].copy(); uv[:,1] *= -1
    # Geser tiap segitiga ke dekat nol supaya presisinya terjaga.
    t = uv.reshape(-1,3,2); t -= np.floor(t.mean(1,keepdims=True)); assert np.abs(t).max() < 31.9, np.abs(t).max()
    uv = t.reshape(-1,2)/64+.5
    uv2 = z[f'{k}_uv2'].copy(); uv2[:,1] = 1-uv2[:,1]
    warna = z[f'{k}_warna'].copy(); putih = z[f'{k}_lapis'][:,0] == 0; nyala = warna[:,3] < .01
    atap = np.repeat(np.array([info['simpul'][i] == 'ATAP' for i in s]), 3)
    warna[atap & putih & (warna[:,:3].max(1) < .2), :3] = np.sqrt(lin('#454B5A'))
    # LED di balik papan nama dibuat jingga redup supaya hurufnya terbaca.
    tanda = nyala & (np.abs(pos[:,2]+4.572) < .02) & (pos[:,1] > 3.4) & (pos[:,1] < 4) & (np.abs(pos[:,0]+.15) < 1.1)
    warna[tanda, :3] = np.sqrt(lin('#FF7A2A')*.16)
    lap = np.stack([z[f'{k}_lapis'][:,0]/32, np.zeros(len(uv))],1)
    for i in np.unique(s):
        at = np.repeat(s==i,3); e = {'nama': f"{info['simpul'][i]}__{k}", 'n': int(at.sum())}
        for nm, a in (('pos',pos),('uv',uv),('uv2',uv2),('lap',lap),('col',np.clip(warna,0,1))):
            e[nm] = len(blob); blob += np.ascontiguousarray(a[at], np.float32).tobytes()
        out.append(e)
open('data/mentah.bin','wb').write(blob); json.dump(out, open('data/mentah.json','w'))
print(len(out), 'bagian', sum(e['n'] for e in out)//3, 'segitiga')
