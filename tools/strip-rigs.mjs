// Make the four character rigs the sculptor builds on (npc/charBuilder.ts,
// npc/sculpt.ts) from Quaternius' CC0 "Modular Character Outfits - Fantasy".
//
//   node tools/strip-rigs.mjs <folder of outfit .gltf/.glb files> [out folder]
//
// Bodies and clothes are sculpted in code, so all that is kept of an outfit is
// its 65-bone skeleton and rest pose, held by one triangle of its first mesh
// (a skeleton needs a skinned mesh to load). No textures survive.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';

const [SRC, OUT = 'public/assets/characters'] = process.argv.slice(2);
if (!SRC) throw new Error('usage: node tools/strip-rigs.mjs <outfits folder> [out folder]');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(OUT, { recursive: true });

for (const sex of ['male', 'female']) for (const outfit of ['peasant', 'ranger']) {
  const file = fs.readdirSync(SRC).find((f) => new RegExp(`^(outfit_)?${sex}_${outfit}\\.(gltf|glb)$`, 'i').test(f));
  if (!file) throw new Error(`no ${sex} ${outfit} outfit in ${SRC}`);
  const doc = await io.read(path.join(SRC, file));
  const holders = doc.getRoot().listNodes().filter((n) => n.getMesh() && n.getSkin());
  for (const n of holders.slice(1)) n.dispose();
  const mesh = holders[0].getMesh();
  for (const p of mesh.listPrimitives().slice(1)) mesh.removePrimitive(p);
  const prim = mesh.listPrimitives()[0];
  prim.setMaterial(null);
  for (const s of prim.listSemantics()) {
    if (!['POSITION', 'JOINTS_0', 'WEIGHTS_0'].includes(s)) { prim.setAttribute(s, null); continue; }
    const a = prim.getAttribute(s).clone();
    a.setArray(a.getArray().slice(0, 3 * a.getElementSize()));
    prim.setAttribute(s, a);
  }
  prim.setIndices(null);
  await doc.transform(prune({ keepLeaves: true }));
  const out = path.join(OUT, `rig_${sex}_${outfit}.glb`);
  await io.write(out, doc);
  console.log(out, fs.statSync(out).size, 'bytes,', doc.getRoot().listSkins()[0].listJoints().length, 'joints');
}
