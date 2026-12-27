// Bake Port Aurelle's still light into public/assets/port/light.bin.
//
//   node tools/bake-port.mjs [rays per texel, default 80]
//
// Run it after changing anything the city is built from (a quarter that no longer
// fits its page says so in the console and falls back to plain light). It raises
// the city here in Node, takes its triangles
// and the list of places on the light sheet (src/world/port/build/charts.ts), and
// for each of them works out, with rays: how much open sky it sees, the sunlight
// the walls around throw back in the morning and in the evening, and what the
// lamps and lit windows give it after dark. See surface.ts for how it is used.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';

const W = 2048, LEAF = 4;
if (!isMainThread) trace(workerData);
else if (process.argv[1]?.endsWith('bake-port.mjs')) await main();

// ---- raising the city --------------------------------------------------------------
/** The city is only geometry and drawn pictures, so it can be raised here in Node with a cardboard browser around it. */
export async function raise(search = '?bakeport', before = async () => {}) {
  const { createServer } = await import('vite'), { default: sharp } = await import('sharp');
  const nothing = () => {}, el = () => {
    const e = { set src(_) { for (const f of e.ready ?? []) setTimeout(() => f.call(e, {})); }, width: 1, height: 1, style: {}, dataset: {}, classList: { add: nothing, remove: nothing, toggle: nothing }, addEventListener: (k, f) => { if (k === 'load') (e.ready ??= []).push(f); }, removeEventListener: nothing, appendChild: nothing, append: nothing, setAttribute: nothing, remove: nothing, querySelector: () => el(), querySelectorAll: () => [] };
    let img = null;
    e.getContext = () => new Proxy({}, { set: () => true, get: (_, k) => k === 'canvas' ? e : k === 'drawImage' ? (i) => { img = i; } : k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: img?.data ?? new Uint8ClampedArray((w ?? x) * (h ?? y) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : String(k).startsWith('create') ? () => ({ addColorStop: nothing }) : nothing });
    return e;
  };
  const real = globalThis.fetch;
  Object.assign(globalThis, {
    window: globalThis, self: globalThis, addEventListener: nothing, removeEventListener: nothing, requestAnimationFrame: () => 0, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    location: { search, href: 'http://localhost/', hostname: 'localhost', pathname: '/' }, localStorage: { getItem: () => null, setItem: nothing, removeItem: nothing }, matchMedia: () => ({ matches: false, addEventListener: nothing }),
    document: { createElement: el, createElementNS: el, getElementById: el, querySelector: () => el(), querySelectorAll: () => [], addEventListener: nothing, body: el(), head: el(), documentElement: el() },
    fetch: (u, o) => (String(u).startsWith('/assets/') ? Promise.resolve(new Response(fs.readFileSync('public' + u))) : real(u, o)),
    createImageBitmap: async (blob) => { const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }; },
  });
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }), load = (p) => vite.ssrLoadModule(p);
  const step = (s) => process.env.BAKE_LOG && console.log(s, Math.round(performance.now()));
  const T = await load('three'), { physics } = await load('/src/physics/physics.ts'), { compressedGltf } = await load('/src/core/gltf.ts'), { loadWorldMap } = await load('/src/world/worldMap.ts'), { initTerrainData } = await load('/src/world/terrain.ts');
  compressedGltf.ktx2Loader.loadAsync = () => new Promise(nothing);
  step('modules'); await physics.init(); step('physics'); await loadWorldMap(); step('map');
  initTerrainData();step('terrain');
  await before(load);
  const { buildPortAurelle } = await load('/src/world/portAurelle.ts'), mats = new Proxy({}, { get: (o, k) => (typeof k === 'string' ? (o[k] ??= new T.MeshStandardMaterial()) : undefined) });
  return { T, load, port: buildPortAurelle(new T.Scene(), mats, null), close: () => vite.close() };
}
/** Everything the rays need to know. */
async function gather() {
  const { port, load, close } = await raise(), m = port.city, sink = m.charts.sink, { heightAt } = await load('/src/world/terrainHeight.ts'), { WorldTime } = await load('/src/world/worldTime.ts');
  // How bright each surface is, on average (tools/port-surfaces.mjs).
  const mean = [0.52, 0.47, 0.44, 0.18, 0.58, 0.3, 0.3, 0.35, 0.29, 0.8, 0.6, 0.58, 0.62], at = [], tone = [], kind = [];
  for (const mesh of m.root.children) {
    const [name, what] = (mesh.name ?? '').split(' '), g = mesh.geometry, mat = what?.split('|')[0];
    if (name !== 'port' || !['solid', 'cloth', 'foliage'].includes(mat)) continue;
    const p = g.attributes.position.array, c = g.attributes.color, x = g.index.array;
    for (let i = 0; i < x.length; i += 3) {
      for (let k = 0; k < 3; k++) at.push(p[x[i + k] * 3], p[x[i + k] * 3 + 1], p[x[i + k] * 3 + 2]);
      const j = x[i] * c.itemSize, lum = (c.array[j] * 0.3 + c.array[j + 1] * 0.59 + c.array[j + 2] * 0.11) / 255;
      tone.push(mat === 'solid' ? Math.min(0.85, lum * mean[c.array[j + 3] & 31]) : mat === 'cloth' ? 0.45 : 0.12);
      kind.push(mat === 'solid' ? 0 : mat === 'cloth' ? 1 : 2);
    }
  }
  // Crowns of trees: rough balls that let some of the light through.
  const crowns = m.grove.crowns, ball = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
  for (let i = 0; i < crowns.length; i += 5) for (let k = 0; k < 4; k++) for (const pole of [0, 5]) { for (const c of [ball[pole], ball[1 + k], ball[1 + ((k + 1) % 4)]]) at.push(crowns[i] - 4080 + c[0] * crowns[i + 3], crowns[i + 1] + c[1] * crowns[i + 4], crowns[i + 2] + 1200 + c[2] * crowns[i + 3]); tone.push(0.12); kind.push(2); }
  // The ground, on the terrain's own two-metre grid.
  const [ox, oz] = [4080, -1200];
  for (let v = -620; v < 340; v += 2) for (let u = -340; u < 520; u += 2) {
    const q = [[u, v], [u, v + 2], [u + 2, v], [u + 2, v + 2]].map(([a, b]) => [a, heightAt(ox + a, oz + b), b]);
    if (Math.max(...q.map((e) => e[1])) < -1.3) continue;
    at.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]); tone.push(0.3, 0.3); kind.push(3, 3);
  }
  const t = new WorldTime(), sun = [8.5, 17].map((h) => { t.skipTo(h); return t.state.sunDir.toArray(); });
  const got = { at: new Float32Array(at), tone: new Float32Array(tone), kind: new Uint8Array(kind), texels: sink.at.slice(0, sink.size * W * 6), lamps: new Float32Array(sink.lamps), panes: new Float32Array(sink.panes), sun, pages: m.charts.pages, rows: m.charts.rows };
  await close();
  return got;
}

// ---- the tree of boxes ---------------------------------------------------------------
function buildTree(at) {
  const n = at.length / 9, order = new Uint32Array(n), mid = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { order[i] = i; for (let a = 0; a < 3; a++) { const p = at[i * 9 + a], q = at[i * 9 + 3 + a], r = at[i * 9 + 6 + a]; lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r); mid[i * 3 + a] = (lo[i * 3 + a] + hi[i * 3 + a]) / 2; } }
  const box = new Float32Array(n * 2 * 6), meta = new Int32Array(n * 2 * 2); let nodes = 1; const todo = [[0, 0, n]];
  while (todo.length) {
    const [node, from, to] = todo.pop(), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let k = from; k < to; k++) { const i = order[k]; for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], lo[i * 3 + a]); b[a + 3] = Math.max(b[a + 3], hi[i * 3 + a]); c[a] = Math.min(c[a], mid[i * 3 + a]); c[a + 3] = Math.max(c[a + 3], mid[i * 3 + a]); } }
    box.set(b, node * 6);
    if (to - from <= LEAF) { meta[node * 2] = -(to - from); meta[node * 2 + 1] = from; continue; }
    // Twelve bins along the longest side, cheapest cut.
    let ax = 0; for (let a = 1; a < 3; a++) if (c[a + 3] - c[a] > c[ax + 3] - c[ax]) ax = a;
    const wide = c[ax + 3] - c[ax]; let cut = (from + to) >> 1;
    if (wide > 1e-6) {
      const B = 12, count = new Array(B).fill(0), bb = Array.from({ length: B }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]), bin = (i) => Math.min(B - 1, Math.floor(((mid[i * 3 + ax] - c[ax]) / wide) * B));
      for (let k = from; k < to; k++) { const i = order[k], q = bin(i), e = bb[q]; count[q]++; for (let a = 0; a < 3; a++) { e[a] = Math.min(e[a], lo[i * 3 + a]); e[a + 3] = Math.max(e[a + 3], hi[i * 3 + a]); } }
      const area = (e) => { const x = Math.max(0, e[3] - e[0]), y = Math.max(0, e[4] - e[1]), z = Math.max(0, e[5] - e[2]); return x * y + y * z + z * x; }, join = (p, q) => p.map((v, a) => (a < 3 ? Math.min(v, q[a]) : Math.max(v, q[a])));
      const right = []; let acc = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], m = 0; for (let q = B - 1; q > 0; q--) { acc = join(acc, bb[q]); m += count[q]; right[q] = [area(acc), m]; }
      let best = Infinity, split = -1; acc = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; m = 0;
      for (let q = 0; q < B - 1; q++) { acc = join(acc, bb[q]); m += count[q]; const cost = area(acc) * m + right[q + 1][0] * right[q + 1][1]; if (m && right[q + 1][1] && cost < best) (best = cost), (split = q); }
      if (split >= 0) { let i = from, j = to - 1; while (i <= j) { if (bin(order[i]) <= split) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } } cut = i; }
    }
    meta[node * 2] = nodes; meta[node * 2 + 1] = ax; todo.push([nodes, from, cut], [nodes + 1, cut, to]); nodes += 2;
  }
  return { order, box: box.slice(0, nodes * 6), meta: meta.slice(0, nodes * 2) };
}
function shared(a) { const b = new a.constructor(new SharedArrayBuffer(a.byteLength)); b.set(a); return b; }

async function main() {
  const rays = Number(process.argv[2] ?? 80), t0 = Date.now(), say = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
  const got = await gather(), { at, rows } = got, info = got, texels = new Float32Array(rows * W * 6); texels.set(got.texels.subarray(0, texels.length));
  let used = 0; for (let i = 0; i < rows * W; i++) if (texels[i * 6 + 3] || texels[i * 6 + 4] || texels[i * 6 + 5]) used++;
  say(`${at.length / 9} triangles, sheet ${W} x ${rows}, ${used} spots (${((used / rows / W) * 100).toFixed(0)}% full), ${got.lamps.length / 4} lamps, ${got.panes.length / 9} windows; pages ${info.pages.map((p) => p.name + ' ' + p.rows).join(', ')}`);
  const tree = buildTree(at); say('tree', tree.meta.length / 2);
  const out = new Float32Array(new SharedArrayBuffer(rows * W * 4 * 4)), next = new Int32Array(new SharedArrayBuffer(4));
  const data = { rays, rows, out, next, at: shared(at), tone: shared(got.tone), kind: shared(got.kind), texels: shared(texels), lamps: shared(got.lamps), panes: shared(got.panes), order: shared(tree.order), box: shared(tree.box), meta: shared(tree.meta), sun: info.sun };
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length - 1) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: data }); w.on('message', (m) => say(m)); w.on('error', no); w.on('exit', ok); })));
  say('traced');
  // Places inside walls or under the ground take the light of the nearest good place on the same face; then all is smoothed a little.
  const like = (i, j) => { const a = i * 6, b = j * 6; return texels[a + 3] * texels[b + 3] + texels[a + 4] * texels[b + 4] + texels[a + 5] * texels[b + 5] > 0.85 && (texels[a] - texels[b]) ** 2 + (texels[a + 1] - texels[b + 1]) ** 2 + (texels[a + 2] - texels[b + 2]) ** 2 < 1.7; };
  const around = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1], N = rows * W; let work = out;
  for (let pass = 0; pass < 6; pass++) { const src = Float32Array.from(work); let left = 0; for (let i = 0; i < N; i++) if (src[i * 4] < 0) { let n = 0; const s = [0, 0, 0, 0]; for (const d of around) { const j = i + d; if (j >= 0 && j < N && src[j * 4] >= 0 && (texels[j * 6 + 3] || texels[j * 6 + 4] || texels[j * 6 + 5]) && like(i, j)) { n++; for (let c = 0; c < 4; c++) s[c] += src[j * 4 + c]; } } if (n) for (let c = 0; c < 4; c++) work[i * 4 + c] = s[c] / n; else left++; } say('hidden places left', left); }
  for (let i = 0; i < N; i++) if (work[i * 4] < 0) { work[i * 4] = 0.25; work[i * 4 + 1] = work[i * 4 + 2] = 0.03; work[i * 4 + 3] = 0; }
  // Two rounds of smoothing between like places; a place much unlike its neighbour (the edge of a shade) keeps its own.
  let soft = work;
  for (let pass = 0; pass < 2; pass++) {
    const src = soft; soft = Float32Array.from(src);
    for (let i = 0; i < N; i++) {
      if (!(texels[i * 6 + 3] || texels[i * 6 + 4] || texels[i * 6 + 5])) continue;
      let n = 1.5; const s = [0, 1, 2, 3].map((c) => src[i * 4 + c] * n);
      for (const [k, d] of around.entries()) { const j = i + d; if (j < 0 || j >= N || !like(i, j)) continue; const g = (k < 4 ? 1 : 0.6) / (1 + ((src[j * 4] - src[i * 4]) * 7) ** 2); n += g; for (let c = 0; c < 4; c++) s[c] += src[j * 4 + c] * g; }
      for (let c = 0; c < 4; c++) soft[i * 4 + c] = s[c] / n;
    }
  }
  // Four planes, each row as differences: small once packed.
  const planes = Buffer.alloc(N * 4);
  for (let c = 0; c < 4; c++) for (let y = 0; y < rows; y++) { let was = 0; for (let x = 0; x < W; x++) { const i = y * W + x, v = Math.max(0, Math.min(1, soft[i * 4 + c])), real = texels[i * 6 + 3] || texels[i * 6 + 4] || texels[i * 6 + 5]; let q = real ? Math.round((c ? Math.sqrt(v) : v) * 255) : was; q -= q % (c ? 3 : 2); if (Math.abs(q - was) <= (c ? 5 : 3)) q = was; if (i === 0) q = [205, 60, 60, 0][c]; planes[c * N + i] = (q - was) & 255; was = q; } }
  let head = Buffer.from(JSON.stringify({ width: W, rows, pages: info.pages })); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
  const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
  const file = zlib.deflateRawSync(Buffer.concat([size, head, planes]), { level: 9 });
  fs.writeFileSync('public/assets/port/light.bin', file);
  process.exitCode = 0;
  say(`public/assets/port/light.bin ${(file.length / 1e6).toFixed(2)} MB`);
}

// ---- rays ------------------------------------------------------------------------------
function trace({ rays, rows, out, next, at, tone, kind, texels, lamps, panes, order, box, meta, sun }) {
  let seed = 1; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const stack = new Int32Array(96); let hitT = 0, hitI = -1, hitBack = false;
  /** any: stop at the first thing in the way */
  const cast = (ox, oy, oz, dx, dy, dz, far, any) => {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0; stack[sp++] = 0; hitT = far; hitI = -1;
    while (sp) {
      const n = stack[--sp], b = n * 6;
      let a0 = (box[b] - ox) * ix, a1 = (box[b + 3] - ox) * ix, t0 = Math.min(a0, a1), t1 = Math.max(a0, a1);
      a0 = (box[b + 1] - oy) * iy; a1 = (box[b + 4] - oy) * iy; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      a0 = (box[b + 2] - oz) * iz; a1 = (box[b + 5] - oz) * iz; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
      if (t1 < Math.max(0, t0) || t0 > hitT) continue;
      const k = meta[n * 2];
      if (k > 0) { const ax = meta[n * 2 + 1], d = ax === 0 ? dx : ax === 1 ? dy : dz; if (d > 0) { stack[sp++] = k + 1; stack[sp++] = k; } else { stack[sp++] = k; stack[sp++] = k + 1; } continue; }
      const from = meta[n * 2 + 1];
      for (let q = from; q < from - k; q++) {
        const i = order[q], p = i * 9, ax = at[p], ay = at[p + 1], az = at[p + 2], e1x = at[p + 3] - ax, e1y = at[p + 4] - ay, e1z = at[p + 5] - az, e2x = at[p + 6] - ax, e2y = at[p + 7] - ay, e2z = at[p + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t < 1e-3 || t >= hitT) continue;
        if (kind[i] === 2 && rnd() < 0.5) continue; // leaves let half through
        hitT = t; hitI = i; hitBack = det < 0;
        if (any) return true;
      }
    }
    return hitI >= 0;
  };
  // Lamps and windows, by 16 m squares.
  const near = new Map(), put = (u, v, r, item) => { for (let a = Math.floor((u - r) / 16); a <= Math.floor((u + r) / 16); a++) for (let b = Math.floor((v - r) / 16); b <= Math.floor((v + r) / 16); b++) { const k = a * 4096 + b; if (!near.has(k)) near.set(k, []); near.get(k).push(item); } };
  for (let i = 0; i < lamps.length; i += 4) { const r = 13 * Math.sqrt(lamps[i + 3]); put(lamps[i], lamps[i + 2], r, [0, i, r]); }
  for (let i = 0; i < panes.length; i += 9) put(panes[i], panes[i + 2], 11, [1, i, 11]);
  const phi = 0.7548776662466927, psi = 0.5698402909980532;
  for (;;) {
    const row = Atomics.add(next, 0, 1); if (row >= rows) break;
    if (row % 256 === 0) parentPort.postMessage(`row ${row} of ${rows}`);
    seed = row * 7919 + 13;
    for (let x = 0; x < W; x++) {
      const i = row * W + x, s = i * 6, nx = texels[s + 3], ny = texels[s + 4], nz = texels[s + 5]; if (!nx && !ny && !nz) continue;
      const l = Math.hypot(nx, ny, nz), Nx = nx / l, Ny = ny / l, Nz = nz / l, ox = texels[s] + Nx * 0.03, oy = texels[s + 1] + Ny * 0.03, oz = texels[s + 2] + Nz * 0.03;
      let tx = Math.abs(Ny) > 0.9 ? 1 : -Nz, ty = 0, tz = Math.abs(Ny) > 0.9 ? 0 : Nx; { const d = tx * Nx + ty * Ny + tz * Nz; tx -= d * Nx; ty -= d * Ny; tz -= d * Nz; const q = Math.hypot(tx, ty, tz); tx /= q; ty /= q; tz /= q; }
      const bx = Ny * tz - Nz * ty, by = Nz * tx - Nx * tz, bz = Nx * ty - Ny * tx;
      let sky = 0, back = 0, am = 0, pm = 0; const r0 = rnd(), r1 = rnd();
      for (let k = 0; k < rays; k++) {
        const a = (r0 + k * phi) % 1, b = ((r1 + k * psi) % 1) * Math.PI * 2, r = Math.sqrt(a), h = Math.sqrt(1 - a), c = Math.cos(b) * r, d = Math.sin(b) * r;
        const dx = tx * c + bx * d + Nx * h, dy = ty * c + by * d + Ny * h, dz = tz * c + bz * d + Nz * h;
        if (!cast(ox, oy, oz, dx, dy, dz, 160, false)) { sky += dy > -0.02 ? 1 : 0.35; continue; }
        const j = hitI, p = j * 9, t = hitT; if (hitBack && (kind[j] === 0 || kind[j] === 3)) { back++; continue; }
        if (kind[j] === 1) sky += 0.25; // cloth glows with the day behind it
        let hx = (at[p + 4] - at[p + 1]) * (at[p + 8] - at[p + 2]) - (at[p + 5] - at[p + 2]) * (at[p + 7] - at[p + 1]), hy = (at[p + 5] - at[p + 2]) * (at[p + 6] - at[p]) - (at[p + 3] - at[p]) * (at[p + 8] - at[p + 2]), hz = (at[p + 3] - at[p]) * (at[p + 7] - at[p + 1]) - (at[p + 4] - at[p + 1]) * (at[p + 6] - at[p]);
        const hl = (Math.hypot(hx, hy, hz) || 1) * (hitBack ? -1 : 1); hx /= hl; hy /= hl; hz /= hl;
        const qx = ox + dx * t + hx * 0.02, qy = oy + dy * t + hy * 0.02, qz = oz + dz * t + hz * 0.02;
        for (let e = 0; e < 2; e++) { const S = sun[e], f = hx * S[0] + hy * S[1] + hz * S[2]; if (f > 0.02 && !cast(qx, qy, qz, S[0], S[1], S[2], 150, true)) { if (e) pm += tone[j] * f; else am += tone[j] * f; } }
      }
      if (back > rays * 0.3) { out[i * 4] = -1; continue; }
      const seen = rays - back; let lamp = 0;
      for (const [what, j, reach] of near.get(Math.floor(ox / 16) * 4096 + Math.floor(oz / 16)) ?? []) {
        const src = what ? panes : lamps, tries = what ? 3 : 1;
        for (let e = 0; e < tries; e++) {
          let lx = src[j], ly = src[j + 1], lz = src[j + 2], power, facing = 1;
          if (what) { const ax = (rnd() - 0.5) * panes[j + 6] * 0.9, ay = (rnd() - 0.5) * panes[j + 7] * 0.9; lx += panes[j + 5] * ax + panes[j + 3] * 0.06; lz -= panes[j + 3] * ax - panes[j + 5] * 0.06; ly += ay; }
          let dx = lx - ox, dy = ly - oy, dz = lz - oz; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); if (d > reach) continue; dx /= d; dy /= d; dz /= d;
          const c = dx * Nx + dy * Ny + dz * Nz; if (c <= 0) continue;
          if (what) { facing = -(dx * panes[j + 3] + dz * panes[j + 5]); if (facing <= 0) continue; const area = panes[j + 6] * panes[j + 7]; power = (panes[j + 8] * area * 0.42 * facing) / (Math.PI * d2 + area) / tries; } else power = lamps[j + 3] / (d2 + 0.45);
          power *= c * (1 - (d / reach) ** 2) ** 2; if (power < 0.0015) continue;
          const stop = what ? d - 0.1 : d - 0.42; if (stop > 0.05 && cast(ox, oy, oz, dx, dy, dz, stop, true)) continue;
          lamp += power;
        }
      }
      out[i * 4] = sky / seen; out[i * 4 + 1] = am / seen; out[i * 4 + 2] = pm / seen; out[i * 4 + 3] = lamp;
    }
  }
}
