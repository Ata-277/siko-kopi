// Menyatukan halaman: node rakit.mjs -> folder hasil/ siap di-upload.
import { build } from 'esbuild';
import fs from 'fs';
import crypto from 'crypto';
const info = JSON.parse(fs.readFileSync('data/info.json')), kursi = { M: 2, K: 4, O: 2 };
const waktu = ['pagi', 'siang', 'sore', 'malam'].filter((w) => fs.existsSync(`publik/cahaya-${w}-A.webp`));
fs.rmSync('hasil', { recursive: true, force: true }); fs.mkdirSync('hasil');
// Nama berkas memakai sidik isinya, jadi boleh disimpan HP selamanya dan otomatis baru kalau isinya berubah.
const taruh = (f) => { const b = fs.readFileSync(`publik/${f}`), h = crypto.createHash('sha1').update(b).digest('hex').slice(0, 8), n = f.replace(/\.(\w+)$/, `.${h}.$1`); fs.writeFileSync(`hasil/${n}`, b); return `./${n}`; };
const meja = {};
for (const [id, [x, y, z]] of Object.entries(info.meja)) {
  const rapat = id === 'RUANG-MEETING', kode = id.replace('MEJA-', '');
  meja[id] = { label: rapat ? 'Meeting' : kode.replace('OUT', 'OUT-'), kursi: rapat ? 8 : kursi[kode[0]], lantai: z > 3 ? 2 : 1, pos: [x, rapat ? 3.85 : z, -y].map((v) => +v.toFixed(3)) };
}
const K = { puncak: 8, jumlahLapis: info.lapis.length, meja, berkas: { model: taruh('siko-kafe.glb'), lapis: taruh('lapis.webp'), cahaya: Object.fromEntries(waktu.map((w) => [w, Object.fromEntries(['A', 'B', 'D'].map((k) => [k, taruh(`cahaya-${w}-${k}.webp`)]))])) } };
const js = await build({ entryPoints: ['src/kafe.js'], bundle: true, minify: true, format: 'esm', target: 'chrome79', write: false, legalComments: 'none' });
fs.writeFileSync('publik/kafe.js', js.outputFiles[0].contents);
fs.writeFileSync('hasil/index.html', fs.readFileSync('src/index.html', 'utf8').replace('/*INFO*/null', JSON.stringify(K)).replace('./kafe.js', taruh('kafe.js')));
fs.writeFileSync('hasil/vercel.json', JSON.stringify({ headers: [{ source: '/(.*)\\.(glb|webp|js)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }] }, null, 1));
let t = 0; for (const f of fs.readdirSync('hasil')) { const s = fs.statSync(`hasil/${f}`).size; t += s; console.log(String((s / 1024) | 0).padStart(6), 'KB', f); }
console.log('total', (t / 1048576).toFixed(2), 'MB');
