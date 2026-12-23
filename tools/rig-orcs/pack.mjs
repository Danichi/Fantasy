// node pack.mjs <dir> <textures dir> <out.glb> <Name>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const req = createRequire(new URL(process.env.REPO ? `file://${process.env.REPO}/package.json` : '../../package.json', import.meta.url)); const imp = async (m) => import(pathToFileURL(req.resolve(m)).href);
const { Document, NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS, EXTTextureWebP } = await imp('@gltf-transform/extensions'); const F = await imp('@gltf-transform/functions'); const { MeshoptEncoder: E, MeshoptSimplifier: S, MeshoptDecoder: D } = await imp('meshoptimizer'); await E.ready; await S.ready; await D.ready;
const [dir, tx, out, name] = process.argv.slice(2); const rd = (f, T) => { const b = fs.readFileSync(`${dir}/pack/${f}.bin`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const rig = JSON.parse(fs.readFileSync(`${dir}/pack/rig.json`)); const doc = new Document(); doc.createExtension(EXTTextureWebP).setRequired(true); const buf = doc.createBuffer(); const acc = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
const nodes = rig.names.map((n, i) => doc.createNode(n).setTranslation(rig.t[i]).setRotation(rig.r[i])); rig.parent.forEach((p, i) => p >= 0 && nodes[p].addChild(nodes[i]));
const skin = doc.createSkin(name).setInverseBindMatrices(acc(new Float32Array(rig.ib.flat()), 'MAT4')).setSkeleton(nodes[0]); nodes.forEach((n) => skin.addJoint(n)); const scene = doc.createScene(name), arm = doc.createNode('Armature').addChild(nodes[0]); scene.addChild(arm); if (Object.keys(rig.info).length) arm.setExtras(rig.info);
const tex = (f) => doc.createTexture(f).setMimeType('image/webp').setImage(new Uint8Array(fs.readFileSync(`${tx}/${f}.webp`))); const mat = doc.createMaterial(name).setBaseColorTexture(tex('albedo')).setMetallicRoughnessTexture(tex('metallic_roughness')).setMetallicFactor(1).setRoughnessFactor(1);
const K = [['pos', 'POSITION', 'VEC3', 3, Float32Array], ['nrm', 'NORMAL', 'VEC3', 3, Float32Array], ['uv', 'TEXCOORD_0', 'VEC2', 2, Float32Array], ['jnt', 'JOINTS_0', 'VEC4', 4, Uint8Array], ['wgt', 'WEIGHTS_0', 'VEC4', 4, Float32Array]];
// lighter copies: the same surface and weights, thinned
// (a third number lets edges of the texture's islands merge, and says how dearly a slipped texture costs: without it the surface cannot be thinned that far)
const LODS = { Body: [['Near', 250000], ['Mid', name === 'Orc' ? 90000 : 125000], ['Light', 40000, 2], ['Far', 10000, 3]], BackBow: [['Light', 1500]], Sword: [['Light', 5000]], Bow: [['Light', 3000]] };
for (const part of rig.parts) {
  const skinned = part === 'Body' || part === 'BackBow', base = part === 'Body' ? name : name + part, ks = skinned ? K : K.slice(0, 3); const src = ks.map(([f, , , , T]) => rd(`${part}.${f}`, T)), idx = rd(`${part}.idx`, Uint32Array);
  const add = (nm, i, at) => { const p = doc.createPrimitive().setMaterial(mat).setIndices(acc(i, 'SCALAR')); ks.forEach(([, a, t], q) => p.setAttribute(a, acc(at[q], t))); const nd = doc.createNode(nm).setMesh(doc.createMesh(nm).addPrimitive(p)); if (skinned) nd.setSkin(skin); arm.addChild(nd); };
  add(base, idx, src);
  // which part of him a corner follows: his cloak, his legs, or neither
  const side = (v) => { let c = 0, l = 0; if (part === 'Body') for (let k = 0; k < 4; k++) { const n = rig.names[src[3][4 * v + k]], w = src[4][4 * v + k]; if (n.startsWith('cape')) c += w; else if (/^(thigh|calf|foot|ball|pelvis)/.test(n)) l += w; } return c > .5 ? 1 : l > .5 ? 2 : 0; };
  const nv = src[0].length / 3, look = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) look.set([src[2][i * 2], src[2][i * 2 + 1], src[1][i * 3], src[1][i * 3 + 1], src[1][i * 3 + 2]], i * 5);
  for (const [lod, tris, uv] of LODS[part]) { const [full, err] = uv ? S.simplifyWithAttributes(idx, src[0], 3, look, 5, [uv, uv, .1, .1, .1], null, tris * 3, .2, ['Permissive']) : S.simplify(idx, src[0], 3, tris * 3, .05, part === 'Body' ? [] : ['Permissive']);
    // thinning can sew the cloak to the legs behind it, which pulls out into strands when they part
    const si = full.filter((_, i) => { const t = i - (i % 3), q = [0, 1, 2].map((k) => side(full[t + k])); return !(q.includes(1) && q.includes(2)); }); if (si.length < full.length) console.log('cut free', (full.length - si.length) / 3);
    const u = new Map(), o = ks.map(() => []), ni = new Uint32Array(si.length);
    si.forEach((v, i) => { if (!u.has(v)) { u.set(v, u.size); ks.forEach(([, , , n], q) => { for (let c = 0; c < n; c++) o[q].push(src[q][n * v + c]); }); } ni[i] = u.get(v); }); console.log(base + lod, ni.length / 3, 'tris', u.size, 'verts, off by', err.toFixed(5)); add(base + lod, ni, o.map((a, q) => new ks[q][4](a))); }
}
await doc.transform(F.meshopt({ encoder: E, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, quantizeWeight: 16, quantizationVolume: 'mesh' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': E, 'meshopt.decoder': D }); await io.write(out, doc);
for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) console.log(me.getName(), 'tris', p.getIndices().getCount() / 3, 'verts', p.getAttribute('POSITION').getCount()); console.log((fs.statSync(out).size / 1e6).toFixed(1), 'MB');
