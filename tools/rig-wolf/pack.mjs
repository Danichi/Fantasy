// node pack.mjs <dir> <out.glb> <Name> <proxyTris>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const req = createRequire(new URL('../../package.json', import.meta.url)); const imp = async (m) => import(pathToFileURL(req.resolve(m)).href);
const { Document, NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = await imp('@gltf-transform/extensions'); const F = await imp('@gltf-transform/functions'); const { MeshoptEncoder: E, MeshoptSimplifier: S, MeshoptDecoder: D } = await imp('meshoptimizer'); await E.ready; await S.ready; await D.ready;
const [dir, out, name, lods, hidden = 'Seams', rough = '.85'] = process.argv.slice(2); const rd = (f, T) => { const b = fs.readFileSync(`${dir}/pack/${f}.bin`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const rig = JSON.parse(fs.readFileSync(`${dir}/pack/rig.json`)); const doc = new Document(); doc.createExtension(EXTTextureWebP).setRequired(true); const buf = doc.createBuffer();
const acc = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
const nodes = rig.names.map((n, i) => doc.createNode(n).setTranslation(rig.t[i]).setRotation(rig.r[i])); rig.parent.forEach((p, i) => p >= 0 && nodes[p].addChild(nodes[i]));
const skin = doc.createSkin(name).setInverseBindMatrices(acc(new Float32Array(rig.ib.flat()), 'MAT4')).setSkeleton(nodes[0]); nodes.forEach((n) => skin.addJoint(n));
const scene = doc.createScene(name); const arm = doc.createNode('Armature').addChild(nodes[0]); scene.addChild(arm);
const tex = (f) => doc.createTexture(f).setMimeType('image/webp').setImage(new Uint8Array(fs.readFileSync(`${dir}/${f}.webp`)));
const mat = doc.createMaterial(name).setBaseColorTexture(tex('albedo')).setMetallicRoughnessTexture(tex('metallic_roughness')).setMetallicFactor(1).setRoughnessFactor(1);
const add = (nm, m, a) => { const p = doc.createPrimitive().setMaterial(m).setIndices(acc(a.idx, 'SCALAR')); for (const [k, arr, t] of a.at) p.setAttribute(k, acc(arr, t)); arm.addChild(doc.createNode(nm).setMesh(doc.createMesh(nm).addPrimitive(p)).setSkin(skin)); };
const pos = rd('pos', Float32Array), idx = rd('idx', Uint32Array), jnt = rd('jnt', Uint8Array), wgt = rd('wgt', Float32Array);
add(name, mat, { idx, at: [['POSITION', pos, 'VEC3'], ['NORMAL', rd('nrm', Float32Array), 'VEC3'], ['TEXCOORD_0', rd('uv', Float32Array), 'VEC2'], ['JOINTS_0', jnt, 'VEC4'], ['WEIGHTS_0', wgt, 'VEC4']] });
let ppos = new Float32Array(0), pj = new Uint8Array(0), pw = new Float32Array(0), pi = new Uint32Array(0);
if (fs.existsSync(`${dir}/pack/ppos.bin`)) { ppos = rd('ppos', Float32Array); pj = rd('pjnt', Uint8Array); pw = rd('pwgt', Float32Array); pi = rd('pidx', Uint32Array);
  add(name + hidden, doc.createMaterial(name + hidden).setMetallicFactor(0).setRoughnessFactor(+rough).setDoubleSided(true), { idx: pi, at: [['POSITION', ppos, 'VEC3'], ['NORMAL', rd('pnrm', Float32Array), 'VEC3'], ['COLOR_0', rd('pcol', Float32Array), 'VEC3'], ['JOINTS_0', pj, 'VEC4'], ['WEIGHTS_0', pw, 'VEC4']] }); }
// lighter copies: the same surface and weights, thinned (for shadows, distance, and machines with no graphics card)
for (const [lod, tris] of lods.split(',').map((x) => x.split(':'))) { const nrm = rd('nrm', Float32Array), uv = rd('uv', Float32Array); const [si, err] = S.simplify(idx, pos, 3, +tris * 3, .05, +tris < 1e5 ? ['Permissive'] : []); const u = new Map(), o = [[], [], [], [], []]; const ni = new Uint32Array(si.length);
  si.forEach((v, i) => { if (!u.has(v)) { u.set(v, u.size); o[0].push(...pos.subarray(3 * v, 3 * v + 3)); o[1].push(...nrm.subarray(3 * v, 3 * v + 3)); o[2].push(...uv.subarray(2 * v, 2 * v + 2)); o[3].push(...jnt.subarray(4 * v, 4 * v + 4)); o[4].push(...wgt.subarray(4 * v, 4 * v + 4)); } ni[i] = u.get(v); });
  console.log(lod, ni.length / 3, 'tris', u.size, 'verts, off by', err.toFixed(5));
  add(name + lod, mat, { idx: ni, at: [['POSITION', new Float32Array(o[0]), 'VEC3'], ['NORMAL', new Float32Array(o[1]), 'VEC3'], ['TEXCOORD_0', new Float32Array(o[2]), 'VEC2'], ['JOINTS_0', new Uint8Array(o[3]), 'VEC4'], ['WEIGHTS_0', new Float32Array(o[4]), 'VEC4']] }); }
await doc.transform(F.meshopt({ encoder: E, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, quantizeWeight: 16, quantizeColor: 8, quantizationVolume: 'mesh' }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': E, 'meshopt.decoder': D }); await io.write(out, doc);
for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) console.log(me.getName(), 'tris', p.getIndices().getCount() / 3, 'verts', p.getAttribute('POSITION').getCount(), p.listSemantics().map((s) => s + ':' + p.getAttribute(s).getArray().constructor.name).join(' '));
console.log((fs.statSync(out).size / 1e6).toFixed(1), 'MB');
