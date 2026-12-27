// The bodies people play and fight against, made light enough to draw in a crowd.
//
//   node tools/thin-bodies.mjs [hero wolf orc grukk]
//
// A sculpt of a million triangles is thinned to a tenth of that, and everything
// the thinning took away is painted into a normal map: each point of the picture
// remembers which way the sculpt faced there. Texture islands, skin weights and
// the hands and faces are kept (the face and hands get far more than their
// share). Textures go from 4K to 2K, which is still two texels to a pixel at the
// closest the camera comes.
//
// Reads the sculpts: for the hero the full model the character creator shows, and
// for the rest assets-src/bodies/, which is not in the repository. Get them back with
//   git show 9ef6b19c:public/assets/creatures/wolf.glb > assets-src/bodies/wolf.glb
// and the same for public/assets/characters/orc.glb and grukk.glb. The copies for further off are passed on as they are.
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder as D, MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
await Promise.all([D.ready, E.ready, S.ready]);

const SIZE = 2048;
// from, to: files. full: the sculpt's mesh. as: the mesh the result takes the place of.
// fine: joints whose skin is kept fine, and how many triangles that and the rest get.
const BODIES = {
  hero: { from: 'public/assets/characters/adventurer-full.glb', to: 'public/assets/characters/adventurer.glb', full: 'Adventurer', as: 'Adventurer', fine: /^(head|neck|hand|thumb|index|middle|ring|pinky)/i, tris: [55000, 95000] },
  wolf: { from: 'assets-src/bodies/wolf.glb', to: 'public/assets/creatures/wolf.glb', full: 'Wolf', as: 'WolfNear', fine: /head|jaw|ear|paw|toe/i, tris: [35000, 65000] },
  orc: { from: 'assets-src/bodies/orc.glb', to: 'public/assets/characters/orc.glb', full: 'Orc', as: 'OrcNear', fine: /^(head|neck|hand|thumb|index|middle|ring|pinky)/i, tris: [40000, 70000] },
  grukk: { from: 'assets-src/bodies/grukk.glb', to: 'public/assets/characters/grukk.glb', full: 'Grukk', as: 'GrukkNear', fine: /^(head|neck|hand|thumb|index|middle|ring|pinky)/i, tris: [45000, 165000] },
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': E, 'meshopt.decoder': D });
const floats = (a) => {
  const n = a.getElementSize(), out = new Float32Array(a.getCount() * n), e = [];
  for (let i = 0; i < a.getCount(); i++) out.set(a.getElement(i, e), i * n);
  return out;
};

for (const which of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BODIES)) {
  const b = BODIES[which], doc = await io.read(b.from), root = doc.getRoot();
  const meshOf = (name) => root.listMeshes().find((m) => m.getName() === name);
  const full = meshOf(b.full), prim = full.listPrimitives()[0], node = root.listNodes().find((n) => n.getMesh() === full);
  const at = Object.fromEntries(prim.listSemantics().map((s) => [s, prim.getAttribute(s)]));
  const P = floats(at.POSITION), N = floats(at.NORMAL), UV = floats(at.TEXCOORD_0), J = at.JOINTS_0.getArray(), W = floats(at.WEIGHTS_0);
  const I = new Uint32Array(prim.getIndices().getArray()), names = node.getSkin().listJoints().map((j) => j.getName());

  // Two surfaces, thinned apart and meeting at an edge neither may move.
  const isFine = names.map((n) => b.fine.test(n)), fineAt = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (isFine[J[4 * v + k]]) s += W[4 * v + k]; return s > 0.5; };
  const halves = [[], []];
  for (let i = 0; i < I.length; i += 3) halves[fineAt(I[i]) && fineAt(I[i + 1]) && fineAt(I[i + 2]) ? 0 : 1].push(I[i], I[i + 1], I[i + 2]);
  const kept = halves.flatMap((h, k) => {
    const [idx, err] = S.simplifyWithAttributes(new Uint32Array(h), P, 3, N, 3, [0.15, 0.15, 0.15], null, b.tris[k] * 3, 0.05, ['LockBorder']);
    console.log(which, k ? 'body' : 'face and hands', h.length / 3, '->', idx.length / 3, 'off by', err.toFixed(5));
    return Array.from(idx);
  });

  // ---- which way the sculpt faces, at every point of its texture ----
  const BIG = SIZE * 2, want = new Float32Array(BIG * BIG * 3), hit = new Uint8Array(BIG * BIG);
  /** Every texel centre inside a triangle (and a little past its edge), with its weights. */
  function fill(a, c, d, reach, put) {
    const x = [a, c, d].map((v) => UV[2 * v] * BIG - 0.5), y = [a, c, d].map((v) => UV[2 * v + 1] * BIG - 0.5);
    const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    if (Math.abs(area) < 1e-9) return;
    const slack = [0, 1, 2].map((k) => (reach * Math.hypot(x[(k + 2) % 3] - x[(k + 1) % 3], y[(k + 2) % 3] - y[(k + 1) % 3])) / Math.abs(area));
    for (let j = Math.max(0, Math.ceil(Math.min(...y) - reach)); j <= Math.min(BIG - 1, Math.max(...y) + reach); j++)
      for (let i = Math.max(0, Math.ceil(Math.min(...x) - reach)); i <= Math.min(BIG - 1, Math.max(...x) + reach); i++) {
        const w1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area, w2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area, w0 = 1 - w1 - w2;
        if (w0 >= -slack[0] && w1 >= -slack[1] && w2 >= -slack[2]) put(j * BIG + i, w0, w1, w2, w0 >= -1e-6 && w1 >= -1e-6 && w2 >= -1e-6);
      }
  }
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]];
    fill(...v, 0.75, (t, a, c, d, inside) => {
      if (hit[t] === 2 || (hit[t] && !inside)) return;
      hit[t] = inside ? 2 : 1;
      for (let k = 0; k < 3; k++) want[3 * t + k] = a * N[3 * v[0] + k] + c * N[3 * v[1] + k] + d * N[3 * v[2] + k];
    });
  }
  // The same, as seen from the thinned surface: three builds its frame from how
  // the texture lies on each triangle (getTangentFrame), so this does too.
  const map = new Float32Array(BIG * BIG * 3), done = new Uint8Array(BIG * BIG);
  let steep = 0, texels = 0;
  for (let i = 0; i < kept.length; i += 3) {
    const v = [kept[i], kept[i + 1], kept[i + 2]], p = v.map((q) => [P[3 * q], P[3 * q + 1], P[3 * q + 2]]), n = v.map((q) => [N[3 * q], N[3 * q + 1], N[3 * q + 2]]);
    const e1 = [0, 1, 2].map((k) => p[1][k] - p[0][k]), e2 = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
    const du1 = UV[2 * v[1]] - UV[2 * v[0]], dv1 = UV[2 * v[1] + 1] - UV[2 * v[0] + 1], du2 = UV[2 * v[2]] - UV[2 * v[0]], dv2 = UV[2 * v[2] + 1] - UV[2 * v[0] + 1];
    const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    fill(...v, 1.5, (t, a, c, d, inside) => {
      if (!hit[t] || done[t] === 2 || (done[t] && !inside)) return;
      let m = [0, 1, 2].map((k) => a * n[0][k] + c * n[1][k] + d * n[2][k]);
      const l = Math.hypot(...m) || 1;
      m = m.map((q) => q / l);
      const q1 = cross(e2, m), q0 = cross(m, e1); // (any two edges give the same frame as the screen's own steps, up to a factor)
      let T = [0, 1, 2].map((k) => q1[k] * du1 + q0[k] * du2), B = [0, 1, 2].map((k) => q1[k] * dv1 + q0[k] * dv2);
      // (its sign is the screen area's, always positive for a face turned to us)
      const face = dot(cross(e1, e2), m) < 0 ? -1 : 1, s = face / Math.sqrt(Math.max(dot(T, T), dot(B, B), 1e-30));
      T = T.map((q) => q * s); B = B.map((q) => q * s);
      const g = [want[3 * t], want[3 * t + 1], want[3 * t + 2]], TB = cross(T, B), det = dot(TB, m);
      let x = 0, y = 0, z = 1;
      if (Math.abs(det) > 1e-4) { x = dot(cross(g, B), m) / det; y = dot(cross(T, g), m) / det; z = dot(TB, g) / det; }
      const len = Math.hypot(x, y, z) || 1;
      x /= len; y /= len; z /= len;
      texels++;
      if (z < 0.08) { steep++; const r = Math.hypot(x, y) || 1, k = Math.sqrt(1 - 0.08 * 0.08) / r; x *= k; y *= k; z = 0.08; }
      done[t] = inside ? 2 : 1;
      map[3 * t] = x; map[3 * t + 1] = -y; map[3 * t + 2] = z; // (glTF counts up the picture)
    });
  }
  console.log(which, 'texels', texels, 'turned too far to paint', ((steep / texels) * 100).toFixed(2) + '%');
  // Halve it, and let the edges run on into the gaps so mipmaps do not bleed.
  let px = new Float32Array(SIZE * SIZE * 3), has = new Uint8Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const s = [0, 0, 0];
    let k = 0;
    for (const t of [2 * j * BIG + 2 * i, 2 * j * BIG + 2 * i + 1, (2 * j + 1) * BIG + 2 * i, (2 * j + 1) * BIG + 2 * i + 1]) if (done[t]) { k++; for (let q = 0; q < 3; q++) s[q] += map[3 * t + q]; }
    if (!k) continue;
    has[j * SIZE + i] = 1;
    px.set(s.map((q) => q / k), (j * SIZE + i) * 3);
  }
  for (let round = 0; round < 12; round++) {
    const next = has.slice(), was = px.slice();
    for (let j = 1; j < SIZE - 1; j++) for (let i = 1; i < SIZE - 1; i++) {
      const t = j * SIZE + i;
      if (has[t]) continue;
      let k = 0, s = [0, 0, 0];
      for (const o of [-1, 1, -SIZE, SIZE]) if (has[t + o]) { k++; for (let q = 0; q < 3; q++) s[q] += was[3 * (t + o) + q]; }
      if (k) { next[t] = 1; px.set(s.map((q) => q / k), t * 3); }
    }
    has = next;
  }
  const bytes = Buffer.alloc(SIZE * SIZE * 3);
  for (let t = 0; t < SIZE * SIZE; t++) {
    const x = has[t] ? px[3 * t] : 0, y = has[t] ? px[3 * t + 1] : 0, z = has[t] ? px[3 * t + 2] : 1, l = Math.hypot(x, y, z) || 1;
    bytes[3 * t] = Math.round((x / l) * 127.5 + 127.5); bytes[3 * t + 1] = Math.round((y / l) * 127.5 + 127.5); bytes[3 * t + 2] = Math.round((z / l) * 127.5 + 127.5);
  }
  const normal = await sharp(bytes, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 88, smartSubsample: true, effort: 6 }).toBuffer();

  // ---- put it together ----
  for (const t of root.listTextures()) {
    const { width } = await sharp(t.getImage()).metadata();
    if (width > SIZE) t.setImage(new Uint8Array(await sharp(t.getImage()).resize(SIZE, SIZE, { kernel: 'lanczos3' }).webp({ quality: 90, smartSubsample: true, effort: 6 }).toBuffer()));
  }
  const remap = new Map(), order = [], idx = new Uint32Array(kept.map((v) => { if (!remap.has(v)) { remap.set(v, order.length); order.push(v); } return remap.get(v); }));
  const thin = doc.createPrimitive().setMaterial(prim.getMaterial().clone().setName(b.full + 'Near').setNormalTexture(doc.createTexture('normal').setMimeType('image/webp').setImage(new Uint8Array(normal))));
  thin.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(root.listBuffers()[0]));
  for (const [s, a] of Object.entries(at)) {
    const src = a.getArray(), n = a.getElementSize(), arr = new src.constructor(order.length * n);
    order.forEach((v, i) => { for (let k = 0; k < n; k++) arr[i * n + k] = src[v * n + k]; });
    thin.setAttribute(s, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(arr).setBuffer(root.listBuffers()[0]));
  }
  const into = meshOf(b.as);
  for (const p of into.listPrimitives()) { into.removePrimitive(p); p.dispose(); }
  into.addPrimitive(thin);
  if (b.as !== b.full) { node.dispose(); full.dispose(); }
  await doc.transform(dedup(), reorder({ encoder: E, target: 'performance' }), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(b.to, doc);
  console.log(b.to, (fs.statSync(b.to).size / 1e6).toFixed(1), 'MB,', idx.length / 3, 'triangles,', order.length, 'points');
}
