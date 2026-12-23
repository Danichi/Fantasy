import { createRequire } from 'node:module'; import fs from 'node:fs';
const req = createRequire(new URL('../../package.json', import.meta.url)); const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
import draco3d from 'draco3dgltf'; const sharp = req('sharp');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read('src.glb'); const p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const w = (n, a) => fs.writeFileSync(n, Buffer.from(a.buffer, a.byteOffset, a.byteLength));
w('pos.f32', new Float32Array(p.getAttribute('POSITION').getArray())); w('nrm.f32', new Float32Array(p.getAttribute('NORMAL').getArray())); w('uv.f32', new Float32Array(p.getAttribute('TEXCOORD_0').getArray())); w('idx.u32', new Uint32Array(p.getIndices().getArray()));
console.log(doc.getRoot().listNodes().map(n => [n.getTranslation(), n.getRotation(), n.getScale()]));
for (const t of doc.getRoot().listTextures()) { const b = t.getImage(); fs.writeFileSync(t.getName() + '.webp', b); console.log(t.getName(), await sharp(b).metadata().then(m => [m.width, m.height, m.size])); await sharp(b).resize(700).png().toFile(t.getName() + '_s.png'); }
