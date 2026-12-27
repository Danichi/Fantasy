// Pack the furnishings and surfaces of Port Aurelle's rooms from Poly Haven (CC0).
//
//   node tools/pack-rooms.mjs [cache folder]
//
// Models: each is flattened, simplified to a few hundred or thousand triangles
// and its textures laid into one shared atlas, so a whole room's furniture is one
// draw. Writes public/assets/rooms/props.bin (positions, normals, uvs, metalness,
// indices), props_c.webp (colour) and props_n.webp (normal x, normal y, roughness),
// and src/world/rooms/props.json, which says where each one lies.
// Surfaces: floors, walls and cloth as two images each, <name>_c and <name>_n.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';

/** name -> [Poly Haven id, triangles to keep, atlas tile, part of a set (which piece, by place along x)] */
const PROPS = {
  barrel: ['wine_barrel_01', 760, 512],
  chest: ['wooden_crate_01', 700, 256],
  seaChest: ['wooden_crate_02', 700, 256],
  strongbox: ['treasure_chest', 2600, 256],
  chandelier: ['Chandelier_03', 7000, 256],
  lanternDrop: ['brass_diya_lantern', 1300, 256],
  lanternWood: ['wooden_lantern_01', 1100, 256],
  candle1: ['brass_candleholders', 500, 256, 0],
  candle3: ['brass_candleholders', 1100, 256, 1],
  candle5: ['brass_candleholders', 1900, 256, 2],
  candlestick: ['wooden_candlestick', 420, 128],
  cabinet: ['GothicCabinet_01', 2600, 512],
  commode: ['GothicCommode_01', 1300, 256],
  dresser: ['vintage_cabinet_01', 4200, 512],
  cards: ['vintage_wooden_drawer_01', 900, 256],
  bed: ['GothicBed_01', 4200, 256],
  tomes: ['book_encyclopedia_set_01', 1700, 256],
  throneChair: ['WoodenChair_01', 2600, 256],
  chair: ['GreenChair_01', 1700, 256],
  tubChair: ['ArmChair_01', 1700, 256],
  rocker: ['Rockingchair_01', 1700, 256],
  stool: ['wooden_stool_01', 640, 256],
  bench: ['wooden_stool_02', 520, 256],
  settle: ['painted_wooden_bench', 500, 256],
  longTable: ['WoodenTable_01', 700, 512],
  roundTable: ['round_wooden_table_01', 1100, 256],
  clothTable: ['dining_table', 900, 256],
  tabouret: ['WoodenTable_02', 700, 256],
  goblet: ['brass_goblets', 420, 128, 0],
  potLid: ['brass_pot_01', 620, 128],
  pot: ['brass_pot_02', 560, 128],
  pan: ['brass_pan_01', 520, 128],
  bowl: ['wooden_bowl_01', 380, 128],
  bowl2: ['wooden_bowl_02', 360, 128],
  board: ['wooden_cutting_board', 200, 128],
  spoon: ['wooden_spoon', 260, 128],
  platter: ['carved_wooden_plate', 300, 128],
  knife: ['fish_knife', 240, 128],
  delft: ['antique_ceramic_vase_01', 700, 256],
  crock: ['ceramic_vase_02', 380, 128],
  flask: ['ceramic_vase_04', 420, 128],
  stewpot: ['ceramic_pot', 520, 128],
  basket: ['wicker_basket_01', 1000, 256],
  creel: ['wicker_basket_02', 1200, 256],
  bucket: ['wooden_bucket_01', 620, 256],
  tub: ['wooden_bucket_02', 700, 256],
  broom: ['wooden_broom', 800, 128],
  ladder: ['wooden_ladder', 700, 256],
  apple: ['food_apple_01', 160, 128],
  onion: ['yellow_onion', 200, 128],
  loaf: ['croissant', 260, 128],
  pears: ['food_pears_asian_01', 560, 128],
  compass: ['seadogs_compass', 1100, 256],
  clock: ['vintage_grandfather_clock_01', 2400, 256],
  mantelClock: ['mantel_clock_01', 1100, 256],
  painting: ['fancy_picture_frame_01', 420, 512],
  portrait: ['fancy_picture_frame_02', 2600, 512],
  bust: ['marble_bust_01', 1700, 256],
  horse: ['horse_statue_01', 1700, 256],
  king: ['gothic_statue', 3000, 256],
  lion: ['lion_head', 2800, 256],
  bull: ['bull_head', 1700, 256],
  whale: ['bronze_whale_statue', 1100, 256],
  shell: ['lambis_shell', 700, 128],
  hammer: ['cross_pein_hammer', 260, 128],
  plane: ['hand_plane_no4', 620, 128],
  vice: ['bench_vice_01', 900, 256],
  axe: ['wooden_axe', 420, 128],
  shield: ['kite_shield', 700, 256],
  estoc: ['antique_estoc', 560, 128],
  mace: ['ornate_medieval_mace', 760, 128],
  warHammer: ['ornate_war_hammer', 520, 128],
  sabre: ['wooden_handle_saber', 460, 128],
  clayPot: ['planter_pot_clay', 320, 128],
  plant: ['potted_plant_01', 5200, 256],
  fern: ['fern_02', 1100, 256, 0],
  spinningWheel: ['spinning_wheel_01', 3600, 256],
  slate: ['standing_chalkboard_01', 500, 256],
  rat: ['street_rat', 900, 256],
  cupboard: ['painted_wooden_cabinet', 700, 256],
  vase: ['brass_vase_01', 620, 128],
  urn: ['brass_vase_03', 620, 128],
  chess: ['chess_set', 3600, 256],
  cannon: ['cannon_01', 3000, 256],
  ship: ['dutch_ship_medium', 9000, 512],
  door: ['large_castle_door', 2200, 512],
};
/** name -> [Poly Haven id, metres one tile covers (0: as measured), size in px] */
const SURFACES = {
  waxed: ['old_wooden_floor_02', 0, 1024],
  parquet: ['herringbone_parquet', 0, 1024],
  checker: ['floor_tiles_06', 0, 1024],
  flags: ['large_floor_tiles_02', 0, 1024],
  slate: ['slate_floor', 0, 1024],
  limewash: ['painted_plaster_wall', 0, 1024],
  worn: ['worn_plaster_wall', 0, 1024],
  joinery: ['wood_table_worn', 1.3, 1024],
  boards: ['wood_cabinet_worn_long', 1.6, 1024],
  brick: ['castle_brick_02_red', 0, 1024],
  damask: ['quatrefoil_jacquard_fabric', 0.9, 512],
  linen: ['rough_linen', 0.7, 512],
  leather: ['brown_leather', 0.8, 512],
};
// The colour each surface should come to (mean, linear light) and how much of its own saturation it keeps.
const GRADE = {
  boards: [[0.16, 0.103, 0.06], 0.75],
  joinery: [[0.145, 0.088, 0.049], 0.8],
  waxed: [[0.155, 0.092, 0.052], 0.8],
  leather: [[0.105, 0.058, 0.034], 0.85],
  slate: [[0.045, 0.055, 0.06], 0.5],
  linen: [[0.42, 0.4, 0.36], 0.2],
  damask: [[0.62, 0.62, 0.62], 0.0],
  worn: [[0.27, 0.23, 0.17], 0.8],
  brick: [[0.165, 0.112, 0.082], 0.75],
  flags: [[0.2, 0.19, 0.165], 0.8],
  checker: [[0.25, 0.215, 0.19], 1],
};
const ATLAS = [4096, 2048];
const OUT = 'public/assets/rooms', JSON_OUT = 'src/world/rooms/props.json';
const CACHE = process.argv[2] ?? path.join('node_modules', '.cache', 'rooms');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(CACHE, { recursive: true }); fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });

async function get(url, file) {
  const to = path.join(CACHE, file);
  if (fs.existsSync(to)) return fs.readFileSync(to);
  for (let i = 0; ; i++)
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      const b = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, b);
      return b;
    } catch (e) {
      if (i > 3) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
}
const list = async (id) => JSON.parse((await get(`https://api.polyhaven.com/files/${id}`, `${id}.json`)).toString());

// ---- surfaces ----------------------------------------------------------------------
const surfaces = {};
for (const [name, [id, metres, size]] of Object.entries(SURFACES)) {
  const files = await list(id), info = JSON.parse((await get(`https://api.polyhaven.com/info/${id}`, `${id}.info.json`)).toString());
  const pick = (k) => files[k]?.['2k']?.jpg?.url ?? files[k]?.['2k']?.png?.url;
  const img = {};
  for (const [k, key] of [['c', 'Diffuse'], ['n', 'nor_gl'], ['r', 'arm']]) img[k] = await get(pick(key) ?? pick('Rough'), `${id}_${k}.img`);
  const raw = (b) => sharp(b).resize(size, size, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const [c, n, r] = await Promise.all([raw(img.c), raw(img.n), raw(img.r)]);
  let sum = [0, 0, 0];
  for (let i = 0; i < c.length; i += 3) {
    const ao = 0.35 + 0.65 * (r[i] / 255); // hollows a little darker: there is no separate map for it
    for (let k = 0; k < 3; k++) { c[i + k] = Math.round(c[i + k] * ao); sum[k] += c[i + k]; }
    n[i + 2] = r[i + 1];
  }
  if (GRADE[name]) {
    const [aim, keep] = GRADE[name], f = new Float32Array(c.length), gain = [1, 1, 1];
    for (let i = 0; i < c.length; i += 3) {
      const [a, b, q] = [0, 1, 2].map((k) => (c[i + k] / 255) ** 2.2), l = a * 0.3 + b * 0.55 + q * 0.15;
      [a, b, q].forEach((v, k) => (f[i + k] = Math.max(0.0005, l + (v - l) * keep)));
    }
    for (let turn = 0; turn < 4; turn++) for (let k = 0; k < 3; k++) {
      let m = 0;
      for (let i = k; i < f.length; i += 3) m += Math.min(1, f[i] * gain[k]);
      gain[k] *= aim[k] / (m / (f.length / 3));
    }
    sum = [0, 0, 0];
    for (let i = 0; i < c.length; i++) { c[i] = Math.round(Math.min(1, f[i] * gain[i % 3]) ** (1 / 2.2) * 255); sum[i % 3] += c[i]; }
  }
  const o = { raw: { width: size, height: size, channels: 3 } };
  await sharp(c, o).webp({ quality: 82 }).toFile(`${OUT}/${name}_c.webp`);
  await sharp(n, o).webp({ quality: 88 }).toFile(`${OUT}/${name}_n.webp`);
  const dim = info.dimensions?.length >= 2 ? info.dimensions[0] / 1000 : 2;
  surfaces[name] = { source: `polyhaven:${id}`, metres: +(metres || dim).toFixed(2), mean: sum.map((v) => +(((v / (c.length / 3)) / 255) ** 2.2).toFixed(3)) };
  console.log(name, id, surfaces[name].metres);
}

// ---- models ------------------------------------------------------------------------
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const tiles = [], out = {}, POS = [], NOR = [], UV = [], MET = [], IDX = [];
let verts = 0, indices = 0;
for (const [name, [id, keep, tile, piece]] of Object.entries(PROPS)) {
  const files = await list(id), g = files.gltf['1k'].gltf;
  await get(g.url, `${id}/m.gltf`);
  for (const [rel, f] of Object.entries(g.include)) await get(f.url, `${id}/${rel}`);
  const doc = await io.read(path.join(CACHE, id, 'm.gltf'));
  // Every primitive in the scene's own space; a set is split by its nodes, in order along x.
  let prims = [];
  doc.getRoot().getDefaultScene()?.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) prims.push({ p, m, node: node.getName(), x: m[12] });
  });
  if (piece !== undefined) {
    const groups = [...new Set(prims.map((q) => q.node))].map((n) => prims.filter((q) => q.node === n)).sort((a, b) => a[0].x - b[0].x);
    if (groups.length > 1) prims = groups[Math.min(piece, groups.length - 1)];
    else console.log('  (one node only)', id);
  }
  const total = prims.reduce((s, q) => s + (q.p.getIndices()?.getCount() ?? q.p.getAttribute('POSITION').getCount()), 0) / 3;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], parts = [], mats = [...new Set(prims.map((q) => q.p.getMaterial()))];
  for (const { p, m } of prims) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), n = pos.getCount();
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), v = [0, 0, 0], t = [0, 0];
    for (let i = 0; i < n; i++) {
      pos.getElement(i, v);
      for (let k = 0; k < 3; k++) P[i * 3 + k] = m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k];
      nor.getElement(i, v);
      let l = 0;
      for (let k = 0; k < 3; k++) l += (N[i * 3 + k] = m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]) ** 2;
      l = Math.sqrt(l) || 1;
      for (let k = 0; k < 3; k++) N[i * 3 + k] /= l;
      uv?.getElement(i, t); U[i * 2] = t[0]; U[i * 2 + 1] = t[1];
    }
    let I = p.getIndices() ? new Uint32Array(p.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
    // Weld what stands in the same place with the same normal and uv.
    const seen = new Map(), map = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const key = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]].map((q) => Math.round(q * 20000)).join() + [U[i * 2], U[i * 2 + 1]].map((q) => Math.round(q * 8192)).join() + [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]].map((q) => Math.round(q * 12)).join();
      if (!seen.has(key)) seen.set(key, i);
      map[i] = seen.get(key);
    }
    I = I.map((i) => map[i]);
    const want = Math.max(12, Math.round((I.length / 3) * Math.min(1, keep / total))) * 3;
    if (want < I.length) {
      const attr = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) attr.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * 5);
      let [s, err] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, attr, 5, [0.4, 0.4, 0.4, 1.2, 1.2], null, want, 0.08, ['Prune']);
      if (s.length > want * 1.25) [s, err] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, attr, 5, [0.05, 0.05, 0.05, 0.3, 0.3], null, want, 0.3, ['Prune', 'Permissive']);
      if (s.length > want * 1.6) [s, err] = MeshoptSimplifier.simplifySloppy(I, P, 3, null, want, 0.2);
      I = s;
      void err;
    }
    for (const i of I) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
    parts.push({ P, N, U, I, mat: p.getMaterial() });
  }
  // Its textures: one atlas tile for each material (big ones first get the asked size).
  const where = new Map();
  for (const mat of mats) {
    const used = parts.filter((q) => q.mat === mat).reduce((s, q) => s + q.I.length, 0), all = parts.reduce((s, q) => s + q.I.length, 0);
    const size = mats.length > 1 && used < all * 0.3 ? tile / 2 : tile;
    const t = { size, name, c: mat?.getBaseColorTexture()?.getImage(), n: mat?.getNormalTexture()?.getImage(), r: mat?.getMetallicRoughnessTexture()?.getImage(), col: mat?.getBaseColorFactor() ?? [1, 1, 1, 1], met: mat?.getMetallicFactor() ?? 0, rough: mat?.getRoughnessFactor() ?? 0.8, alpha: mat?.getAlphaMode() !== 'OPAQUE' };
    tiles.push(t); where.set(mat, t);
  }
  out[name] = { parts, where, lo, hi, tris: parts.reduce((s, q) => s + q.I.length / 3, 0), source: id };
  console.log(name, id, Math.round(total), '->', Math.round(out[name].tris), mats.length > 1 ? mats.length + ' materials' : '');
}
// Lay the tiles out: squares, largest first, in a quadtree.
tiles.sort((a, b) => b.size - a.size);
const free = { 512: [] };
for (let y = 0; y < ATLAS[1]; y += 512) for (let x = 0; x < ATLAS[0]; x += 512) free[512].push([x, y]);
const take = (s) => {
  if (free[s]?.length) return free[s].shift();
  if (s >= 512) throw new Error('The atlas is full');
  const [x, y] = take(s * 2);
  (free[s] ??= []).push([x + s, y], [x, y + s], [x + s, y + s]);
  return [x, y];
};
const A = Buffer.alloc(ATLAS[0] * ATLAS[1] * 4, 0), B = Buffer.alloc(ATLAS[0] * ATLAS[1] * 3, 128);
for (const t of tiles) {
  [t.x, t.y] = take(t.size);
  const S = t.size, raw = (b, ch) => b ? sharp(Buffer.from(b)).resize(S, S, { fit: 'fill' }).ensureAlpha().raw().toBuffer() : null;
  const [c, n, r] = await Promise.all([raw(t.c), raw(t.n), raw(t.r)]);
  t.metal = r;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, a = ((t.y + y) * ATLAS[0] + t.x + x), ao = r ? 0.4 + 0.6 * (r[i] / 255) : 1;
    for (let k = 0; k < 3; k++) A[a * 4 + k] = c ? Math.round(c[i + k] * ao * Math.min(1, t.col[k]) ** 0.4545) : Math.round(255 * Math.min(1, t.col[k]) ** 0.4545);
    A[a * 4 + 3] = t.alpha && c ? c[i + 3] : 255;
    B[a * 3] = n ? n[i] : 128; B[a * 3 + 1] = n ? n[i + 1] : 128; B[a * 3 + 2] = r ? r[i + 1] : Math.round(t.rough * 255);
  }
}
await sharp(A, { raw: { width: ATLAS[0], height: ATLAS[1], channels: 4 } }).webp({ quality: 84, alphaQuality: 80 }).toFile(`${OUT}/props_c.webp`);
await sharp(B, { raw: { width: ATLAS[0], height: ATLAS[1], channels: 3 } }).resize(ATLAS[0] / 2, ATLAS[1] / 2).webp({ quality: 88 }).toFile(`${OUT}/props_n.webp`);

const index = {};
for (const [name, o] of Object.entries(out)) {
  const { lo, hi } = o, size = [0, 1, 2].map((k) => Math.max(1e-4, hi[k] - lo[k])), v0 = verts, i0 = indices;
  let wild = 0;
  for (const { P, N, U, I, mat } of o.parts) {
    const t = o.where.get(mat), map = new Map(), S = t.size, pad = 1.5 / S;
    for (let f = 0; f < I.length; f += 3) {
      // A repeating texture has only one tile here: slide each triangle onto it, and shrink what is larger than it.
      const tri = [I[f], I[f + 1], I[f + 2]], put = [0, 1].map((k) => {
        const q = tri.map((i) => U[i * 2 + k]), a = Math.min(...q), b = Math.max(...q);
        if (a >= -0.01 && b <= 1.01) return [0, 1];
        wild++;
        return [Math.floor(a), Math.max(1, b - Math.floor(a))];
      });
      for (const i of tri) {
        const key = `${i},${put}`;
        if (!map.has(key)) {
          map.set(key, verts++);
          // Stand it on the floor, centred.
          for (let k = 0; k < 3; k++) POS.push(Math.round(((P[i * 3 + k] - lo[k]) / size[k]) * 65535));
          for (let k = 0; k < 3; k++) NOR.push(Math.max(-127, Math.min(127, Math.round(N[i * 3 + k] * 127))));
          const [u, v] = put.map(([from, by], k) => Math.max(pad, Math.min(1 - pad, (U[i * 2 + k] - from) / by)));
          UV.push(Math.round(((t.x + u * S) / ATLAS[0]) * 65535), Math.round(((t.y + v * S) / ATLAS[1]) * 65535));
          const px = (Math.min(S - 1, Math.floor(v * S)) * S + Math.min(S - 1, Math.floor(u * S))) * 4;
          MET.push(t.metal ? Math.round(t.metal[px + 2] * Math.min(1, t.met)) : Math.round(t.met * 255));
        }
        IDX.push(map.get(key) - v0); indices++;
      }
    }
  }
  if (verts - v0 > 65535) throw new Error(name);
  if (wild) console.log('  uv outside its tile:', name, wild, 'of', (indices - i0) / 3);
  index[name] = { v: v0, n: verts - v0, i: i0, c: indices - i0, size: size.map((s) => +s.toFixed(4)), source: `polyhaven:${o.source}` };
}
const chunks = [new Uint16Array(POS), new Uint16Array(UV), new Uint16Array(IDX), new Int8Array(NOR), new Uint8Array(MET)];
const bytes = chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength));
fs.writeFileSync(`${OUT}/props.bin`, Buffer.concat(bytes));
fs.writeFileSync(JSON_OUT, JSON.stringify({ license: 'CC0, polyhaven.com', verts, indices, props: index, surfaces }) + '\n');
console.log(verts, 'vertices', indices / 3, 'triangles', fs.readdirSync(OUT).map((f) => `${f} ${(fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0)}k`).join(', '));
