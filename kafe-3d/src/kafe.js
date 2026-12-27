import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Penampil kafe 3D. Dibuka di dalam aplikasi lewat WebView (HP) atau iframe (browser), atau langsung untuk dicoba.
// Pesan masuk : {type:'lantai', v:'luar'|1|2}, {type:'pilih', id|null}, {type:'status', meja:{'MEJA-M01':'dipakai'}}, {type:'waktu', v}, {type:'jeda', v}
// Pesan keluar: {type:'siap'}, {type:'meja', id}, {type:'lambat', fps}, {type:'gagal', pesan}, {type:'muat', v}
const INDUK = window.parent !== window ? window.parent : null;
const APP = window.ReactNativeWebView ?? (INDUK && { postMessage: (teks) => INDUK.postMessage(teks, '*') });
const kirim = (m) => (APP ? APP.postMessage(JSON.stringify(m)) : window.dispatchEvent(new CustomEvent('kafe', { detail: m })));
const q = new URLSearchParams(location.search);
const HEMAT = matchMedia('(prefers-reduced-motion: reduce)').matches || q.get('gerak') === '0';
const INFO = window.KAFE;

const LANGIT = {
  pagi: { paparan: 2.1, atas: '#7FB7E3', tengah: '#CFE3EC', bawah: '#FFD9B0', lampu: 0.25, bintang: 0, kaca: '#CFE6F2' },
  siang: { paparan: 1.85, atas: '#4F9BE0', tengah: '#9ED0F2', bawah: '#E3F1F5', lampu: 0.2, bintang: 0, kaca: '#BFE0F5' },
  sore: { paparan: 1.8, atas: '#5B5CA8', tengah: '#D9809A', bawah: '#FFB27A', lampu: 0.7, bintang: 0.12, kaca: '#E8A48E' },
  malam: { paparan: 1.12, atas: '#0B1430', tengah: '#24345F', bawah: '#6A5A78', lampu: 1, bintang: 1, kaca: '#2C4270' },
};
const STATUS = { kosong: null, ditahan: '#FFC247', dipakai: '#FF6B3D', bersih: '#58B7C9' };

const VERT = /* glsl */ `
in vec4 color; in vec2 uv1; in vec2 uv2;
out vec2 vUv; out vec2 vL; out vec4 vC; flat out float vLapis;
#ifdef KACA
out vec3 vP;
#endif
void main(){
  vUv = (uv - 0.5) * 64.0; vL = uv1; vC = vec4(color.rgb * color.rgb, color.a); vLapis = floor(uv2.x * 32.0 + 0.5);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  #ifdef KACA
  vP = p.xyz;
  #endif
  gl_Position = projectionMatrix * p;
}`;
// AgX seperti di Blender (rumus ringkas), dengan kontras sedang.
const AGX = /* glsl */ `
vec3 agx(vec3 c){
  c = mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 x2 = c*c, x4 = x2*x2;
  c = 15.5*x4*x2 - 40.14*x4*c + 31.96*x4 - 6.868*x2*c + 0.4298*x2 + 0.1191*c - 0.00232;
  c = pow(max(c, 0.0), vec3(KONTRAS));
  c = mix(vec3(dot(c, vec3(0.2126,0.7152,0.0722))), c, 1.12);
  return mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116) * c;
}`;
const FRAG = /* glsl */ `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray lapis; uniform sampler2D cahaya; uniform sampler2D cahaya2;
uniform float terang; uniform float lampu; uniform float nyalaWaktu; uniform float paparan; uniform float pudar; uniform vec4 tanda;
in vec2 vUv; in vec2 vL; in vec4 vC; flat in float vLapis;
out vec4 hasil;
${AGX}
vec3 buka(sampler2D t){ vec3 l = texture(t, vL).rgb; return l*l*l*${INFO.puncak.toFixed(2)}; }
void main(){
  vec4 a = texture(lapis, vec3(vUv, vLapis));
  #ifdef DAUN
  if (a.a < 0.45) discard;
  #endif
  vec3 l = buka(cahaya) + vec3(0.010, 0.014, 0.026);
  if (pudar > 0.0) l = mix(l, buka(cahaya2), pudar);
  vec3 dasar = a.rgb * vC.rgb;
  float nyala = 1.0 - vC.a;
  vec3 c = dasar * (l * terang * paparan * vC.a + nyala * lampu * (nyala > 0.75 ? 5.0 * nyalaWaktu : 2.2));
  c = mix(c, tanda.rgb * (0.25 + dot(c, vec3(0.6))), tanda.a);
  hasil = vec4(agx(c), 1.0);
}`;
const FRAG_KACA = /* glsl */ `
precision highp float;
uniform vec3 pantul; uniform float terang;
in vec4 vC; in vec3 vP; out vec4 hasil;
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  float f = pow(1.0 - abs(dot(n, normalize(vP))), 4.0);
  float a = vC.a > 0.3 ? 0.40 : 0.07 + 0.45 * f;
  vec3 c = vC.a > 0.3 ? mix(pantul, vec3(0.80,0.74,0.66), 0.7) * (0.35 + 0.65 * terang) : pantul * (0.6 + f);
  hasil = vec4(c, a);
}`;

const kanvas = document.getElementById('kanvas');
const pin = document.getElementById('pin');
let gl;
try {
  gl = new THREE.WebGLRenderer({ canvas: kanvas, antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('foto'), alpha: q.has('polos') });
} catch (e) {
  kirim({ type: 'gagal', pesan: 'WebGL' });
  throw e;
}
gl.outputColorSpace = THREE.LinearSRGBColorSpace; // shader sudah mengeluarkan warna layar
gl.info.autoReset = true;
const adegan = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(30, 1, 1, 300);
const putar = new OrbitControls(kamera, kanvas);
Object.assign(putar, { enableDamping: !HEMAT, dampingFactor: 0.07, rotateSpeed: 0.55, zoomSpeed: 0.9, minPolarAngle: 0.25, maxPolarAngle: 1.42, minDistance: 8, maxDistance: 110, enablePan: true, panSpeed: 0.7 });
putar.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

// ---- ukuran layar dan ketajaman yang menyesuaikan HP
let tajam = Math.min(devicePixelRatio, 2);
let perlu = 3; // jumlah frame yang masih harus digambar; 0 = diam, baterai hemat
const gambar = (n = 2) => { perlu = Math.max(perlu, n); };
function ukur() {
  const w = innerWidth, h = innerHeight;
  gl.setPixelRatio(tajam);
  gl.setSize(w, h, false);
  kamera.aspect = w / h;
  // Layar tegak: kamera mundur supaya lebar kafe tetap masuk.
  kamera.fov = w < h ? 34 : 26;
  kamera.updateProjectionMatrix();
  gambar();
}
addEventListener('resize', ukur);

// ---- langit: satu segitiga besar bergradasi, tanpa foto
const langit = new THREE.Mesh(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { atas: { value: new THREE.Color() }, tengah: { value: new THREE.Color() }, bawah: { value: new THREE.Color() }, bintang: { value: 1 }, rasio: { value: 1 } },
    vertexShader: 'out vec2 p; void main(){ p = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `precision highp float; in vec2 p; out vec4 hasil; uniform vec3 atas, tengah, bawah; uniform float bintang, rasio;
      float acak(vec2 v){ return fract(sin(dot(v, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec3 c = mix(bawah, tengah, smoothstep(0.0, 0.42, p.y)); c = mix(c, atas, smoothstep(0.35, 1.0, p.y));
        vec2 g = vec2(p.x*rasio, p.y)*26.0; vec2 k = floor(g); float r = acak(k);
        vec2 o = vec2(acak(k+3.1), acak(k+7.7))*0.8+0.1;
        c += bintang * step(0.86, r) * smoothstep(0.045, 0.0, length(fract(g)-o)) * smoothstep(0.5, 0.95, p.y) * 0.55;
        c += (acak(gl_FragCoord.xy)-0.5)/255.0;
        hasil = vec4(c, 1.0); }`,
  }),
);
langit.frustumCulled = false;
langit.renderOrder = -10;
if (!q.has('polos')) adegan.add(langit); else document.documentElement.style.setProperty('--dasar', 'transparent');
gl.setClearColor(0x000000, q.has('polos') ? 0 : 1);

// ---- bahan: satu shader untuk semua benda padat
const kosong = new THREE.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1);
kosong.needsUpdate = true;
const bersama = { lapis: { value: null }, terang: { value: HEMAT ? 1 : 0.12 }, lampu: { value: HEMAT ? 1 : 0 }, nyalaWaktu: { value: 1 }, paparan: { value: 1 }, pudar: { value: 0 } };
const petaCahaya = { A: { a: { value: kosong }, b: { value: kosong } }, B: { a: { value: kosong }, b: { value: kosong } }, D: { a: { value: kosong }, b: { value: kosong } } };
function bahan(k, daun) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines: { KONTRAS: '1.18', ...(daun ? { DAUN: 1 } : {}) },
    uniforms: { ...bersama, cahaya: petaCahaya[k].a, cahaya2: petaCahaya[k].b, tanda: { value: new THREE.Vector4(0, 0, 0, 0) } },
    side: daun ? THREE.DoubleSide : THREE.FrontSide,
  });
}
const kaca = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG_KACA, defines: { KACA: 1 }, transparent: true, depthWrite: false, uniforms: { pantul: { value: new THREE.Color() }, terang: bersama.terang } });

// ---- muat berkas
const jumlah = 2 + 3;
let sudah = 0;
const maju = (x) => { sudah++; const v = sudah / jumlah; document.getElementById('isi').style.transform = `scaleX(${v})`; kirim({ type: 'muat', v }); return x; };
async function gambarDari(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
async function muatLapis() {
  const g = await gambarDari(INFO.berkas.lapis), S = g.width, N = INFO.jumlahLapis;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(S * S * 4 * N);
  for (let i = 0; i < N; i++) {
    x.clearRect(0, 0, S, S);
    x.drawImage(g, 0, i * S, S, S, 0, 0, S, S);
    data.set(x.getImageData(0, 0, S, S).data, i * S * S * 4);
  }
  g.close();
  const t = new THREE.DataArrayTexture(data, S, S, N);
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(4, gl.capabilities.getMaxAnisotropy()), needsUpdate: true });
  t.onUpdate = () => { t.image.data = null; }; // salinannya sudah ada di GPU
  bersama.lapis.value = t;
}
async function muatCahaya(k, waktu) {
  const g = await gambarDari(INFO.berkas.cahaya[waktu][k]);
  const t = new THREE.Texture(g);
  Object.assign(t, { colorSpace: THREE.NoColorSpace, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  t.onUpdate = () => g.close();
  return t;
}
const muatModel = () => new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(INFO.berkas.model, ok, undefined, no));

// ---- susunan: tiap lantai satu kelompok, tiap meja objek sendiri
const lantai = { LANTAI1: new THREE.Group(), LANTAI2: new THREE.Group(), ATAP: new THREE.Group() };
const pohon = new THREE.Group();
adegan.add(...Object.values(lantai), pohon);
// Dinding tiap sisi: yang menghadap kamera turun sendiri supaya isi ruangan kelihatan.
const ARAH = { depan: [0, 1], belakang: [0, -1], kanan: [1, 0], kiri: [-1, 0] };
const dinding = [];
function sisiDinding(nama, sisi) {
  let d = dinding.find((x) => x.nama === nama && x.sisi === sisi);
  if (!d) {
    const grup = new THREE.Group(), y = nama === 'LANTAI2' ? 3.85 : 0.25;
    grup.position.y = y;
    lantai[nama].add(grup);
    dinding.push((d = { nama, sisi, grup, y, turun: false, v: 1 }));
  }
  return d;
}
const meja = {};
function susun(gltf) {
  const bh = { A: bahan('A'), B: bahan('B'), D: bahan('D', true) };
  gltf.scene.updateMatrixWorld(true);
  const semua = [];
  gltf.scene.traverse((o) => o.isMesh && semua.push(o));
  for (const o of semua) {
    const [simpul, jenis] = o.name.split('__'), [nama, sisi] = simpul.split('@');
    const d = INFO.meja[nama];
    o.material = jenis === 'K' ? kaca : d ? bh[jenis].clone() : bh[jenis];
    if (d) { // clone memutus uniform bersama, jadi disambung lagi
      Object.assign(o.material.uniforms, bersama, { cahaya: petaCahaya[jenis].a, cahaya2: petaCahaya[jenis].b, tanda: { value: new THREE.Vector4(0, 0, 0, 0) } });
    }
    o.renderOrder = jenis === 'K' ? 5 : 0;
    const induk = d ? lantai[d.lantai === 2 ? 'LANTAI2' : 'LANTAI1'] : lantai[nama];
    if (d) {
      const g = new THREE.Group();
      g.position.set(...d.pos);
      o.position.sub(g.position);
      g.add(o);
      induk.add(g);
      meja[nama] = { ...d, id: nama, grup: g, mesh: o, pin: buatPin(nama, d) };
    } else if (sisi) {
      const w = sisiDinding(nama, sisi);
      o.position.y -= w.y;
      w.grup.add(o);
    } else (nama === 'POHON' ? pohon : induk).add(o);
  }
}
function buatPin(id, d) {
  const b = document.createElement('button');
  b.className = 'pin';
  b.innerHTML = `<span>${d.label}</span>`;
  b.setAttribute('aria-label', d.kursi ? `Meja ${d.label}, ${d.kursi} kursi` : d.label);
  b.onclick = () => { pilih(id); kirim({ type: 'meja', id }); };
  pin.append(b);
  return b;
}

// ---- gerak: pegas kecil tanpa pustaka
const gerak = new Set();
function animasi(ms, tiap, selesai, tunda = 0) {
  if (HEMAT) { tiap(1); selesai?.(); gambar(); return; }
  const a = { t0: performance.now() + tunda, ms, tiap, selesai };
  gerak.add(a);
  gambar();
  return a;
}
const halus = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const masuk = (t) => 1 - (1 - t) ** 4;
const lenting = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

let tampil = 'luar', terpilih = null;
const naik = { LANTAI2: 0, ATAP: 0 };
// Lebar dan tinggi yang harus muat di layar, dalam meter.
const PANDANG = {
  luar: { sasaran: [0.4, 2.6, -6.4], muat: [20.5, 17], pol: 1.12, az: 0.62 },
  1: { sasaran: [-0.6, 0.4, -7.4], muat: [16.5, 15], pol: 0.78, az: 0.5 },
  2: { sasaran: [-1.7, 3.9, -9.0], muat: [13.5, 13], pol: 0.78, az: 0.5 },
};
const jarakMuat = ([l, t]) => { const h = 2 * Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)); return Math.max(l / (h * kamera.aspect), t / h); };
function terbang(ke, ms = 900) {
  const s0 = putar.target.clone(), sp0 = new THREE.Spherical().setFromVector3(kamera.position.clone().sub(putar.target));
  const s1 = new THREE.Vector3(...ke.sasaran), r1 = jarakMuat(ke.muat);
  const az = ke.az ?? sp0.theta, dz = Math.atan2(Math.sin(az - sp0.theta), Math.cos(az - sp0.theta));
  for (const a of gerak) if (a.kamera) gerak.delete(a);
  const a = animasi(ms, (t) => {
    const e = halus(t);
    putar.target.lerpVectors(s0, s1, e);
    kamera.position.setFromSpherical(new THREE.Spherical(THREE.MathUtils.lerp(sp0.radius, r1, e), THREE.MathUtils.lerp(sp0.phi, ke.pol ?? sp0.phi, e), sp0.theta + dz * e)).add(putar.target);
  });
  if (a) a.kamera = true;
}
function aturDinding() {
  // Dinding turun kalau sisi luarnya menghadap kamera. Ada jarak antara batas turun dan naik supaya tidak bolak-balik.
  const x = kamera.position.x - putar.target.x, z = kamera.position.z - putar.target.z, r = Math.hypot(x, z) || 1;
  for (const d of dinding) {
    const aktif = tampil !== 'luar' && d.nama === `LANTAI${tampil}`, hadap = (ARAH[d.sisi][0] * x + ARAH[d.sisi][1] * z) / r;
    const mau = aktif && hadap > (d.turun ? 0.2 : 0.32);
    if (mau === d.turun) continue;
    d.turun = mau;
    const dari = d.v, ke = mau ? 0.035 : 1;
    if (d.a) gerak.delete(d.a);
    d.a = animasi(mau ? 420 : 520, (t) => { d.v = dari + (ke - dari) * (mau ? halus(t) : lenting(t)); d.grup.scale.y = d.v; });
  }
}
function angkat(nama, ke, tunda) {
  // Atap dan lantai 2 terangkat lepas, lalu hilang; kembali turun dan mendarat dengan sedikit pantulan.
  const g = lantai[nama], dari = naik[nama];
  if (dari === ke) return;
  naik[nama] = ke;
  g.visible = true;
  animasi(ke ? 620 : 760, (t) => {
    const e = ke ? t * t * t : lenting(t);
    const v = ke ? e : 1 - e;
    g.position.y = v * 26;
    g.scale.setScalar(1 - 0.12 * Math.max(0, v));
  }, () => { g.visible = !ke; g.position.y = ke ? 26 : 0; g.scale.setScalar(ke ? 0.88 : 1); }, HEMAT ? 0 : tunda);
}
function keLantai(v, diam) {
  tampil = v;
  if (v !== 'luar' && terpilih && meja[terpilih].lantai !== v) pilih(null);
  angkat('ATAP', v === 'luar' ? 0 : 1, v === 'luar' && naik.LANTAI2 ? 220 : 0);
  angkat('LANTAI2', v === 1 ? 1 : 0, v === 1 && !naik.ATAP ? 120 : 0);
  if (!diam) terbang({ ...PANDANG[v], az: undefined });
  document.body.dataset.lantai = v;
  for (const m of Object.values(meja)) m.pin.classList.toggle('ada', v !== 'luar' && m.lantai === v);
  // Pohon di trotoar menyingkir saat masuk ke dalam, lalu tumbuh lagi.
  const p0 = pohon.scale.x, p1 = v === 'luar' ? 1 : 0;
  if (p0 !== p1) {
    pohon.visible = true;
    animasi(p1 ? 700 : 320, (t) => { const e = p0 + (p1 - p0) * (p1 ? lenting(t) : t * t); pohon.scale.setScalar(Math.max(0.001, e)); }, () => { pohon.visible = !!p1; pohon.scale.setScalar(p1 || 0.001); }, p1 ? 350 : 0);
  }
  gambar(4);
}
function warnai(m) {
  const s = STATUS[m.status], u = m.mesh.material.uniforms.tanda.value, w = new THREE.Color(m.id === terpilih ? '#FFD23F' : s ?? '#000');
  const ke = m.id === terpilih ? 0.42 : s ? 0.55 : 0, dari = u.w;
  if (ke) u.set(w.r, w.g, w.b, u.w);
  animasi(220, (t) => { u.w = dari + (ke - dari) * t; });
  m.pin.dataset.status = m.status ?? 'kosong';
  m.pin.classList.toggle('pilih', m.id === terpilih);
}
function pilih(id) {
  if (id === terpilih || (id && !meja[id])) return; // aplikasi memantulkan pilihan yang sama
  const lama = terpilih;
  terpilih = id;
  if (lama) warnai(meja[lama]);
  if (!id) { terbang({ ...PANDANG[tampil], az: undefined }, 720); return; }
  const m = meja[id];
  if (tampil !== m.lantai) keLantai(m.lantai, true);
  warnai(m);
  terbang({ sasaran: [m.pos[0], m.pos[1] + 0.3, m.pos[2]], muat: m.kursi === 8 ? [8.5, 8.5] : [6.2, 6.8], pol: 0.84 }, 720);
  animasi(520, (t) => { m.grup.position.y = m.pos[1] + Math.sin(Math.PI * masuk(t)) * 0.22; }, () => { m.grup.position.y = m.pos[1]; }, 160);
}

// ---- ketuk meja langsung di model
const sinar = new THREE.Raycaster(), jari = new THREE.Vector2();
let mulai = null;
kanvas.addEventListener('pointerdown', (e) => { mulai = [e.clientX, e.clientY, performance.now()]; });
kanvas.addEventListener('pointerup', (e) => {
  if (!mulai || Math.hypot(e.clientX - mulai[0], e.clientY - mulai[1]) > 9 || performance.now() - mulai[2] > 450) return;
  if (tampil === 'luar') return;
  jari.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  sinar.setFromCamera(jari, kamera);
  const kena = sinar.intersectObjects(Object.values(meja).filter((m) => m.lantai === tampil).map((m) => m.mesh))[0];
  const id = kena ? Object.keys(meja).find((k) => meja[k].mesh === kena.object) : null;
  if (id || terpilih) { pilih(id); kirim({ type: 'meja', id }); }
});
putar.addEventListener('change', () => gambar(2));
putar.addEventListener('start', () => gerak.forEach((a) => a.kamera && gerak.delete(a)));

// ---- putaran utama: hanya menggambar kalau ada yang berubah
const v3 = new THREE.Vector3();
let jeda = false, lalu = 0, contoh = [], turun = 0;
function letakPin() {
  // Dari yang paling depan. Yang bertabrakan digeser ke atas, jadi semua nomornya tetap terbaca.
  const w = innerWidth, h = innerHeight, taruh = [];
  for (const m of Object.values(meja)) {
    if (!m.pin.classList.contains('ada')) continue;
    v3.set(m.pos[0], m.pos[1] + (m.kursi === 8 ? 1.5 : 1.25), m.pos[2]).project(kamera);
    taruh.push({ m, x: ((v3.x + 1) / 2) * w, y: ((1 - v3.y) / 2) * h, l: 12 + m.label.length * 8 });
  }
  taruh.sort((a, b) => b.y - a.y);
  taruh.forEach((a, i) => {
    for (let k = 0; k < i; k++) { const b = taruh[k]; if (Math.abs(a.x - b.x) < (a.l + b.l) / 2 + 3 && a.y > b.y - 31) a.y = b.y - 31; }
    a.m.pin.style.transform = `translate3d(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px,0) translate(-50%,-100%)`;
    a.m.pin.style.zIndex = a.m.id === terpilih ? 99 : 40 - i;
  });
}
function pantauFps(dt) {
  if (dt > 250) return;
  contoh.push(dt);
  if (contoh.length < 40) return;
  contoh.sort((a, b) => a - b);
  const ms = contoh[24];
  contoh = [];
  if (ms > 30 && tajam > 1) { tajam = Math.max(1, tajam - 0.35); ukur(); } else if (ms > 48 && ++turun >= 3) { turun = -99; kirim({ type: 'lambat', fps: Math.round(1000 / ms) }); }
}
function bingkai(now) {
  requestAnimationFrame(bingkai);
  if (jeda) { lalu = 0; return; }
  for (const a of [...gerak]) {
    const t = Math.min(1, (now - a.t0) / a.ms);
    if (t < 0) { gambar(2); continue; }
    a.tiap(t);
    gambar(2);
    if (t >= 1) { gerak.delete(a); a.selesai?.(); }
  }
  putar.update();
  aturDinding();
  if (perlu <= 0) { lalu = 0; return; }
  perlu--;
  if (lalu) pantauFps(now - lalu);
  lalu = now;
  langit.material.uniforms.rasio.value = innerWidth / innerHeight;
  gl.render(adegan, kamera);
  letakPin();
}

// ---- waktu: ganti gambar cahaya, yang lama dibuang
let waktuKini = null;
function warnaLangit(w, seketika) {
  const l = LANGIT[w], u = langit.material.uniforms, dari = { atas: u.atas.value.clone(), tengah: u.tengah.value.clone(), bawah: u.bawah.value.clone(), b: u.bintang.value, n: bersama.nyalaWaktu.value, p: bersama.paparan.value, k: kaca.uniforms.pantul.value.clone() };
  const warna = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
  const jalan = (t) => {
    for (const k of ['atas', 'tengah', 'bawah']) u[k].value.lerpColors(dari[k], warna(l[k]), t);
    u.bintang.value = dari.b + (l.bintang - dari.b) * t;
    bersama.nyalaWaktu.value = dari.n + (l.lampu - dari.n) * t;
    bersama.paparan.value = dari.p + (l.paparan - dari.p) * t;
    kaca.uniforms.pantul.value.lerpColors(dari.k, warna(l.kaca), t);
  };
  if (seketika) jalan(1); else animasi(1000, jalan);
}
async function keWaktu(w) {
  if (!INFO.berkas.cahaya[w]) w = 'malam';
  if (w === waktuKini) return;
  const pertama = !waktuKini;
  waktuKini = w;
  const baru = await Promise.all(['A', 'B', 'D'].map((k) => muatCahaya(k, w).then((t) => (pertama ? maju(t) : t))));
  const pasang = () => ['A', 'B', 'D'].forEach((k, i) => { const l = petaCahaya[k].a.value; petaCahaya[k].a.value = baru[i]; if (l !== kosong) l.dispose(); });
  if (pertama) { pasang(); warnaLangit(w, true); return; }
  ['A', 'B', 'D'].forEach((k, i) => { petaCahaya[k].b.value = baru[i]; });
  warnaLangit(w);
  animasi(1000, (t) => { bersama.pudar.value = t; }, () => { pasang(); bersama.pudar.value = 0; ['A', 'B', 'D'].forEach((k) => { petaCahaya[k].b.value = kosong; }); });
}

function terima(m) {
  if (m.type === 'lantai' && (!APP || m.v !== tampil)) { pilih(null); keLantai(m.v); }
  if (m.type === 'pilih') pilih(m.id);
  if (m.type === 'waktu') keWaktu(m.v);
  if (m.type === 'jeda') { jeda = m.v; gambar(3); }
  if (m.type === 'status') for (const [k, v] of Object.entries(m.meja)) if (meja[k]) { meja[k].status = v; warnai(meja[k]); }
}
window.terimaPesan = terima;
if (INDUK) addEventListener('message', (e) => { if (e.source === INDUK && e.data?.type) terima(e.data); });
document.addEventListener('visibilitychange', () => gambar(3));
kanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); kirim({ type: 'gagal', pesan: 'konteks hilang' }); });

(async () => {
  try {
    ukur();
    const [gltf] = await Promise.all([muatModel().then(maju), muatLapis().then(maju), keWaktu(q.get('waktu') ?? 'malam')]);
    susun(gltf);
    pohon.children.forEach((o) => { o.position.x -= 9.1; o.position.z -= 1.7; });
    pohon.position.set(9.1, 0, 1.7);
    const p = PANDANG.luar;
    putar.target.set(...p.sasaran);
    kamera.position.setFromSpherical(new THREE.Spherical(jarakMuat(p.muat) * (HEMAT ? 1 : 1.25), p.pol - (HEMAT ? 0 : 0.18), p.az + (HEMAT ? 0 : 0.9))).add(putar.target);
    putar.update();
    const awal = q.get('lantai');
    keLantai(awal ? Number(awal) || 'luar' : 'luar', true);
    if (!HEMAT) {
      terbang(p, 2200);
      // Kafe "bangun": gelap dulu, lampu berkedip dua kali, lalu menyala penuh.
      animasi(1500, (t) => {
        const kedip = t < 0.18 ? 0.25 : t < 0.24 ? 0.05 : t < 0.34 ? 0.5 : t < 0.38 ? 0.2 : 1;
        bersama.lampu.value = kedip * masuk(Math.min(1, t * 1.4));
        bersama.terang.value = 0.12 + 0.88 * (t < 0.38 ? kedip * 0.35 : masuk((t - 0.38) / 0.62) * 0.65 + 0.35);
      }, () => { bersama.terang.value = 1; bersama.lampu.value = 1; }, 350);
    }
    document.body.classList.add('siap');
    requestAnimationFrame(bingkai);
    kirim({ type: 'siap' });
  } catch (e) {
    console.error(e);
    kirim({ type: 'gagal', pesan: String(e.message ?? e) });
    document.body.classList.add('gagal');
  }
})();
window.kafe = { THREE: { Vector3: THREE.Vector3, Spherical: THREE.Spherical }, terima, kamera, putar, meja, lantai, gl, adegan, bersama, gambar, info: () => ({ ...gl.info.render, tajam }) };
