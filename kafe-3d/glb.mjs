import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, quantize, reorder, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready;
const b = fs.readFileSync('data/mentah.bin'), list = JSON.parse(fs.readFileSync('data/mentah.json'));
const f = (o, n) => new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4));
const d = new Document(), buf = d.createBuffer(), sc = d.createScene();
for (const e of list) {
  const acc = (o, w, t) => d.createAccessor().setType(t).setArray(f(o, e.n * w)).setBuffer(buf);
  const p = d.createPrimitive().setAttribute('POSITION', acc(e.pos, 3, 'VEC3')).setAttribute('TEXCOORD_0', acc(e.uv, 2, 'VEC2')).setAttribute('TEXCOORD_1', acc(e.uv2, 2, 'VEC2')).setAttribute('TEXCOORD_2', acc(e.lap, 2, 'VEC2')).setAttribute('COLOR_0', acc(e.col, 4, 'VEC4'));
  sc.addChild(d.createNode(e.nama).setMesh(d.createMesh(e.nama).addPrimitive(p)));
}
await d.transform(weld(), quantize({ quantizePosition: 14, quantizeTexcoord: 16, quantizeColor: 8, pattern: /^(POSITION|TEXCOORD_[012]|COLOR_0)$/, quantizationVolume: 'mesh', cleanup: false }), reorder({ encoder: MeshoptEncoder, target: 'size' }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
fs.writeFileSync('publik/siko-kafe.glb', await io.writeBinary(d));
let v = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) v += p.getAttribute('POSITION').getCount();
console.log('glb', (fs.statSync('publik/siko-kafe.glb').size / 1024) | 0, 'KB, titik', v);
