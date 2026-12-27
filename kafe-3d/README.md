# Kafe 3D Siko Kopi

Halaman yang dibuka layar **Keliling kafe** di aplikasi. Yang di-upload ke Vercel hanya isi folder `hasil`.

## Upload

```
cd kafe-3d/hasil
npx vercel link --yes --project siko-kafe
npx vercel deploy --prod
```

`node rakit.mjs` mengosongkan folder `hasil`, jadi `link` perlu dijalankan lagi setelahnya.
Halamannya: https://siko-kafe.vercel.app

Alamatnya ditulis di `CAFE_3D_URL`, berkas `src/lib/cafe-map.ts`.

## Kalau bentuk kafenya berubah

Semua perintah dijalankan dari folder `blender`, tanpa membuka Blender. `siko-kafe.blend` tidak disentuh.

1. Ubah `siko_kafe.py`, lalu susun versi HP-nya:
   `blender -b --factory-startup -P siko_kafe_hp.py -- siap`
2. Panggang cahayanya, sekitar 4 menit per waktu di RTX 4050. Ulangi untuk `pagi`, `siang`, `sore`, `malam`:
   `blender -b siko-kafe-hp.blend -P siko_kafe_hp.py -- bake malam 256`
3. Salin `blender/hp` dan `blender/tekstur` yang sudah dikecilkan ke `kafe-3d/data`, lalu dari folder `kafe-3d`:
   `python susun.py`, `node glb.mjs`, `python cahaya.py pagi siang sore malam`, `node rakit.mjs`
4. Buat ulang gambar 2D-nya: `python gambar.py pagi siang sore malam`. Salin hasilnya ke `assets/images/kafe`,
   dan salin `gambar/letak.json` ke `PLAN_AT` di `src/lib/cafe-map.ts`.

## Yang tidak boleh berubah

Nama objek meja di Blender (`MEJA-M01`, `MEJA-OUT03`, `RUANG-MEETING`) dipakai juga oleh QR dan aplikasi.
Kalau diganti, ganti juga `TABLES` di `src/lib/cafe-map.ts`.
