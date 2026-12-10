// Preserve the high-detail mesh; compress buffers and losslessly deduplicate data.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, flatten, join, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const file = 'public/assets/characters/benchmark/dora.glb';
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(file);
const before = fs.statSync(file).size;
await doc.transform(
  dedup(),
  prune(),
  flatten(),
  join(),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16 })
);
await io.write(file, doc);
const root = doc.getRoot();
const info = {
  purpose: 'Static single-villager art approval; not a live NPC replacement',
  rigged: false,
  triangles: root.listMeshes().reduce((total, m) => total + m.listPrimitives().reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0),
  materials: root.listMaterials().length,
  textures: root.listTextures().length,
  bytes: fs.statSync(file).size,
  sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex')
};
fs.writeFileSync(file.replace('.glb', '.json'), JSON.stringify(info, null, 2) + '\n');
console.log(JSON.stringify({ before, ...info }));
