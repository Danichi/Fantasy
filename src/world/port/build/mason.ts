import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics } from '../../../physics/physics';
import { heightAt } from '../../terrainHeight';
import { PORT_ORIGIN, type P2 } from '../../portCity';
import { Grove } from './grove';
import { Charts, GRAIN, texels } from './charts';
import { LAYER, PortLight, STREET, solidMaterial, underPortLight, type Solid } from './surface';
import { CLOTH, CLOTH_SIZE, FITTINGS, FITTINGS_SIZE, LEAVES, LEAVES_SIZE, Boards, clothMaterial, fittingsMaterial, foliageMaterial, type Cell, type Cloth, type Fitting, type Leaf } from './atlas';

// The builder's yard of Port Aurelle. Everything in the city is laid with these
// few courses: boxes, prisms, lathes, arches, roofs. Vertices go straight into
// one buffer per material and 128 m block, so a city of thousands of pieces
// builds quickly and draws in a few dozen calls. Everything solid is one
// material (surface.ts): the surface is a layer in it, colour a vertex tint.
//
// Coordinates are the city's own metres (portCity.ts): u east, v south, y up
// above datum. `at(u, v, y, yaw, fn)` opens a frame; inside it x, z, y are the
// building's: +x along its front, +z out of its front door (yaw as rotation.y:
// yaw 0 faces south, PI/2 east, PI north, -PI/2 west).

export type Mat =
  /** squared cream limestone blocks */ | 'ashlar'
  /** coursed rubble limestone */ | 'rubble'
  /** natural rock */ | 'rock'
  | 'slate' | 'plaster' | 'timber' | 'planks'
  /** worn slabs: squares, quays, floors */ | 'paving'
  /** cobbles */ | 'setts'
  /** cut and smoothed limestone: columns, steps, mouldings (thin 'ashlar' pieces become this by themselves) */ | 'dressed'
  /** rubble under limewash of the tint's colour */ | 'washed'
  /** colour comes from the tint: paint, carved stone, rope */ | 'plain'
  /** gilding, bronze, iron */ | 'metal'
  /** windows, doors (use decal) */ | 'fittings'
  /** awnings, banners, nets (two-sided) */ | 'cloth'
  /** leaf cards (two-sided) */ | 'foliage'
  /** painted boards */ | 'signs'
  /** lantern glass, brighter after dark */ | 'glow'
  /** pool and fountain water */ | 'water';

/** The city's colours (sRGB hex). Use these before inventing another. */
export const TINT = {
  white: 0xffffff,
  // limestone washes over the ashlar and rubble textures
  cream: 0xfff6e6, honey: 0xffe6bd, pale: 0xfffaf0, aged: 0xe2d3b6, shade: 0xc4b498, damp: 0x9aa08a, moss: 0x8c9a6c, lichen: 0xcbb27c,
  // slates
  slate: 0xffffff, slateDark: 0xc9ccd6, slateWarm: 0xe6ddd2, slateGreen: 0xd2dccd,
  // timber
  oak: 0xb09370, dark: 0x75604c, silver: 0xd8cfc0, tar: 0x4a4038,
  // plain & metal
  iron: 0x2c2d31, bronze: 0x8a6434, gold: 0xd9a53a, verdigris: 0x5f8f7c, rope: 0xb8965e, marble: 0xf2ece0, terracotta: 0xa06a48, navy: 0x1f2f58, glass: 0xffc873, water: 0x3f8c92,
  // leaves
  leaf: 0xffffff, leafDark: 0xb8c4a8, leafGold: 0xf4e6a0,
} as const;
export type Colour = number;

/** Metres one texture tile covers. */
const TILE: Partial<Record<Mat, number>> = { ashlar: 3.4, rubble: 3, rock: 7, slate: 3.2, plaster: 4, timber: 1.7, planks: 2.2, paving: 3.3, setts: 2.7, plain: 2.4, metal: 1.6, dressed: 2.8, washed: 3 };
const CHUNK = 128, FAR_CHUNK = 128, NEAR_CHUNK = 64;
/** What is few triangles is cut into far bigger blocks: windows, cloth, leaves, water, signs. */
const THIN_CHUNK = 512;

class Buffer {
  pos = new Float32Array(3 * 1024); nor = new Int8Array(3 * 1024); uv = new Float32Array(2 * 1024); col = new Uint8Array(4 * 1024); lm = new Uint16Array(2 * 1024); idx = new Uint32Array(6 * 1024);
  n = 0; k = 0;
  reserve(v: number, i: number) {
    if ((this.n + v) * 3 > this.pos.length) {
      const c = Math.max(this.n + v, (this.pos.length / 3) * 2), g = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T, size: number) => { const b = new (a.constructor as { new (n: number): T })(c * size); b.set(a); return b; };
      this.pos = g(this.pos, 3); this.nor = g(this.nor, 3); this.uv = g(this.uv, 2); this.col = g(this.col, 4); this.lm = g(this.lm, 2);
    }
    if (this.k + i > this.idx.length) { const b = new Uint32Array(Math.max(this.k + i, this.idx.length * 2)); b.set(this.idx); this.idx = b; }
  }
}
interface Frame { u: number; v: number; y: number; c: number; s: number; yaw: number }
export type V3 = readonly [number, number, number]; // x, y, z in the current frame

const rgbCache = new Map<number, [number, number, number]>();
const rgb = (hex: number) => {
  let c = rgbCache.get(hex);
  if (!c) { const k = new THREE.Color(hex); rgbCache.set(hex, (c = [Math.round(k.r * 255), Math.round(k.g * 255), Math.round(k.b * 255)])); }
  return c;
};
/** Scale a colour's brightness (for courses, weathering, fake occlusion). */
export const tone = (hex: number, k: number) => {
  const f = (s: number) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
export const mix = (a: number, b: number, t: number) => {
  const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

export interface BoxOpts {
  yaw?: number;
  tint?: Colour;
  /** colour at the foot (blends up to tint): damp quays, grounded walls */
  foot?: Colour;
  /** also a collider */
  solid?: boolean;
  /** leave out faces that can't be seen */
  skip?: string; // any of 'x' (+x) 'X' (-x) 'y' (top) 'Y' (bottom) 'z' (+z) 'Z' (-z)
  /** shrink the top (battered walls, plinth caps): metres in on each side */
  batter?: number;
}

/** A face with no baked light of its own. */
const UNLIT: readonly P2[] = Array.from({ length: 4 }, () => [4, 4] as P2);
/** Windows and shop fronts that are lit after dark, and how brightly. */
const PANES: Partial<Record<Fitting, number>> = { casementLit: 0.8, smallLit: 0.8, shopfront: 0.9, oriel: 0.9, lancetLit: 0.7, voidArch: 0.6 };
/** The nearest point of a convex outline to (s, t), if it lies outside. */
function into(poly: readonly P2[], s: number, t: number): P2 {
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }
  let best = Infinity, out: P2 = [s, t], inside = true;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ey = q[1] - p[1];
    if ((ex * (t - p[1]) - ey * (s - p[0])) * area < -1e-6) inside = false;
    const k = Math.max(0, Math.min(1, ((s - p[0]) * ex + (t - p[1]) * ey) / (ex * ex + ey * ey || 1))), x = p[0] + ex * k, y = p[1] + ey * k, d = (x - s) ** 2 + (y - t) ** 2;
    if (d < best) (best = d), (out = [x, y]);
  }
  return inside ? [s, t] : out;
}

export class Mason {
  readonly root = new THREE.Group();
  readonly mats: Record<Mat, THREE.MeshStandardMaterial>;
  readonly colliders: RAPIER.Collider[] = [];
  readonly glows: THREE.MeshStandardMaterial[] = [];
  private buffers = new Map<string, Buffer>();
  private stack: Frame[] = [{ u: 0, v: 0, y: 0, c: 1, s: 0, yaw: 0 }];
  private f = this.stack[0];
  private owned: (THREE.Material | THREE.Texture)[] = [];
  /** the city's painted boards share one sheet */
  readonly boards = new Boards();
  /** the city's baked light, and where each face finds it (only the city itself has any) */
  light = new PortLight();
  charts: Charts | null = new Charts();
  /** metres between two spots of baked light */
  grain = 0.6;
  /** How much smaller than usual the stones of the walls being laid are (each house has its own mason). */
  coarse = 1;
  /** where flowers hang over the ground, and shed: [u, v, width] */
  readonly blossom: [number, number, number][] = [];
  /** what stands solid in the city: [u, v, half width, half depth, yaw, foot, top] */
  readonly stands: [number, number, number, number, number, number, number][] = [];
  /** the city's trees */
  grove: Grove | null = new Grove();
  /** pieces laid now are small things, not drawn from further than this many metres (0: always) */
  private reach = 0;
  /** keep what can be walked on apart from the rest (hulls whose collision is their own shape) */
  private walks = false;

  constructor(aniso = 8) {
    this.root.name = 'Port Aurelle · city';
    this.root.position.set(PORT_ORIGIN[0], 0, PORT_ORIGIN[1]);
    this.root.updateMatrixWorld(true);
    const solid = solidMaterial(this.light, aniso, (t) => this.owned.push(t)), solids = Object.fromEntries(Object.keys(LAYER).map((k) => [k, solid])) as Record<Solid, THREE.MeshStandardMaterial>;
    this.mats = {
      ...solids,
      fittings: underPortLight(fittingsMaterial(), this.light),
      cloth: underPortLight(clothMaterial(), this.light, 0.6),
      foliage: underPortLight(foliageMaterial(), this.light, 0.5),
      signs: underPortLight(this.boards.material, this.light),
      glow: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffae4a, emissiveIntensity: 0.7, roughness: 0.4 }),
      water: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 }),
    };
    // Coloured glass and dull embers shine in their own colour, the rest like any lamp.
    this.mats.glow.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `{
      float top = max(vColor.r, max(vColor.g, vColor.b)), own = smoothstep(.72, .86, 1. - min(vColor.r, min(vColor.g, vColor.b)) / max(top, .001));
      totalEmissiveRadiance = mix(totalEmissiveRadiance, vColor.rgb * totalEmissiveRadiance.r, own);
    }`); };
    this.mats.glow.customProgramCacheKey = () => 'aurelle-glow';
    this.owned.push(...Object.values(this.mats));
  }

  // ---- frames ----------------------------------------------------------------------
  /** Work in a frame at (x, z, y) of the current one, turned by yaw. */
  at(x: number, z: number, y: number, yaw: number, fn: () => void) {
    const p = this.f, c = Math.cos(yaw), s = Math.sin(yaw);
    this.stack.push((this.f = { u: p.u + x * p.c + z * p.s, v: p.v - x * p.s + z * p.c, y: p.y + y, c: p.c * c - p.s * s, s: p.s * c + p.c * s, yaw: p.yaw + yaw }));
    try { fn(); } finally { this.stack.pop(); this.f = this.stack[this.stack.length - 1]; }
  }
  /** City (u, v) of a frame point. */
  uv(x: number, z: number): P2 { const p = this.f; return [p.u + x * p.c + z * p.s, p.v - x * p.s + z * p.c]; }
  /** World position of a frame point. */
  world(x: number, y: number, z: number) { const [u, v] = this.uv(x, z); return new THREE.Vector3(u + PORT_ORIGIN[0], y + this.f.y, v + PORT_ORIGIN[1]); }
  get yaw() { return this.f.yaw; }
  /** Height of the ground under a frame point, in the frame's own y. */
  ground(x: number, z: number) { const [u, v] = this.uv(x, z); return heightAt(u + PORT_ORIGIN[0], v + PORT_ORIGIN[1]) - this.f.y; }

  // ---- raw faces -------------------------------------------------------------------
  private buffer(mat: Mat, x: number, z: number) {
    const kind = mat in LAYER ? (this.walks && (mat === 'planks' || mat === 'timber' || mat === 'ashlar' || mat === 'rubble') ? 'walked' : 'solid') : mat, far = this.reach, size = far && far < 200 ? (kind === 'solid' ? NEAR_CHUNK : FAR_CHUNK) : far ? FAR_CHUNK : kind === 'solid' || kind === 'walked' ? CHUNK : THIN_CHUNK;
    const [u, v] = this.uv(x, z), key = kind + '|' + Math.floor(u / size) + '|' + Math.floor(v / size) + (far ? '|' + far : '');
    let b = this.buffers.get(key);
    if (!b) this.buffers.set(key, (b = new Buffer()));
    return b;
  }
  private put(b: Buffer, x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, t: number, col: number, layer: number, lx = 4, ly = 4) {
    const p = this.f, i = b.n++, k = rgb(col);
    b.pos[i * 3] = p.u + x * p.c + z * p.s; b.pos[i * 3 + 1] = p.y + y; b.pos[i * 3 + 2] = p.v - x * p.s + z * p.c;
    b.nor[i * 3] = Math.round((nx * p.c + nz * p.s) * 127); b.nor[i * 3 + 1] = Math.round(ny * 127); b.nor[i * 3 + 2] = Math.round((-nx * p.s + nz * p.c) * 127);
    b.uv[i * 2] = s; b.uv[i * 2 + 1] = t;
    b.col[i * 4] = k[0]; b.col[i * 4 + 1] = k[1]; b.col[i * 4 + 2] = k[2]; b.col[i * 4 + 3] = layer;
    b.lm[i * 2] = lx; b.lm[i * 2 + 1] = ly;
    return i;
  }
  /** World-scale texture coordinates for a point on a face with this normal. */
  private st(mat: Mat, p: V3, n: V3): [number, number] {
    const k = (mat === 'ashlar' || mat === 'rubble' || mat === 'washed' ? this.coarse : 1) / (TILE[mat] ?? 1), f = this.f, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    // Roof planes run their courses along the eave; walls run along their length.
    if (ay > 0.9) return [(f.u + p[0] * f.c + p[2] * f.s) * k, (f.v - p[0] * f.s + p[2] * f.c) * k];
    const slope = 1 / Math.max(0.2, Math.sqrt(1 - ay * ay));
    return ax > az ? [(p[2] + f.v) * k, (p[1] + f.y) * slope * k] : [(p[0] + f.u) * k, (p[1] + f.y) * slope * k];
  }
  /** A flat polygon (3 or more corners, counter-clockwise seen from outside). `cols` tints each corner. */
  face(mat: Mat, pts: readonly V3[], tint: Colour | readonly Colour[] = TINT.white, st?: readonly (readonly [number, number])[], normal?: readonly V3[], lm?: readonly P2[]) {
    const a = pts[0], b = pts[1], c = pts[pts.length - 1];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const buf = this.buffer(mat, a[0], a[2]);
    buf.reserve(pts.length, (pts.length - 2) * 3);
    const first = buf.n, n: V3 = [nx, ny, nz], layer = LAYER[mat as Solid] ?? 255, light = lm ?? (this.charts && this.chart(mat, pts, n));
    for (let i = 0; i < pts.length; i++) {
      const [s, t] = st ? st[i] : this.st(mat, pts[i], n), m = normal ? normal[i] : n;
      this.put(buf, pts[i][0], pts[i][1], pts[i][2], m[0], m[1], m[2], s, t, typeof tint === 'number' ? tint : tint[i], layer, light ? light[i][0] : 4, light ? light[i][1] : 4);
    }
    for (let i = 1; i < pts.length - 1; i++) { buf.idx[buf.k++] = first; buf.idx[buf.k++] = first + i; buf.idx[buf.k++] = first + i + 1; }
  }
  // ---- baked light ------------------------------------------------------------------
  /** A flat rectangle's chart: from `o`, `a` metres along e and `b` along f. Gives the sheet place of a point (s, t) metres along them. */
  private plane(o: V3, e: V3, f: V3, n: V3, a: number, b: number, inside?: readonly P2[], w = texels(a, this.grain), h = texels(b, this.grain)) {
    if (h > w) { const at = this.plane(o, f, e, n, b, a, inside?.map(([s, t]): P2 => [t, s]), h, w); return (s: number, t: number): P2 => at(t, s); } // (long side along the rows: they pack better)
    const c = this.charts!, p = this.f, [x, y] = c.take(w, h, (p.u + o[0]) * 1.3 + (p.v + o[2]) * 1.7 + (p.y + o[1]) * 2.3);
    if (c.sink) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = w === 1 ? a / 2 : (i / (w - 1)) * a, t = h === 1 ? b / 2 : (j / (h - 1)) * b;
      if (inside) [s, t] = into(inside, s, t);
      this.texel(x + i, y + j, [o[0] + e[0] * s + f[0] * t, o[1] + e[1] * s + f[1] * t, o[2] + e[2] * s + f[2] * t], n);
    }
    return (s: number, t: number): P2 => [Charts.unit(x + (w === 1 ? 0 : (s / a) * (w - 1))), Charts.unit(y + (h === 1 ? 0 : (t / b) * (h - 1)))];
  }
  private texel(x: number, y: number, q: V3, n: V3) {
    const p = this.f;
    this.charts!.mark(x, y, p.u + q[0] * p.c + q[2] * p.s, p.y + q[1], p.v - q[0] * p.s + q[2] * p.c, n[0] * p.c + n[2] * p.s, n[1], -n[0] * p.s + n[2] * p.c);
  }
  private chart(mat: Mat, pts: readonly V3[], n: V3): P2[] | null {
    if (mat === 'glow' || mat === 'water') return null;
    if (mat === 'foliage') { // one spot of light for a whole spray of leaves
      const k = 1 / pts.length, mid = pts.reduce((m, q) => [m[0] + q[0] * k, m[1] + q[1] * k, m[2] + q[2] * k], [0, 0, 0]) as unknown as V3, at = this.plane(mid, [1, 0, 0], [0, 0, 1], [0, 1, 0], 0, 0, undefined, 1, 1)(0, 0);
      return pts.map(() => at);
    }
    let e: V3 = [1, 0, 0], long = 0;
    for (let i = 1; i < pts.length; i++) { const d: V3 = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]], l = Math.hypot(...d); if (l > long + 1e-6 && (i === 1 || pts.length !== 4 || !long)) (long = l), (e = [d[0] / l, d[1] / l, d[2] / l]); }
    if (!long) return null;
    const f: V3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], o = pts[0];
    const st = pts.map((q): P2 => { const d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; return [d[0] * e[0] + d[1] * e[1] + d[2] * e[2], d[0] * f[0] + d[1] * f[1] + d[2] * f[2]]; });
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [a, b] of st) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const at = this.plane([o[0] + e[0] * a0 + f[0] * b0, o[1] + e[1] * a0 + f[1] * b0, o[2] + e[2] * a0 + f[2] * b0], e, f, n, a1 - a0, b1 - b0, this.charts!.sink ? st.map(([a, b]): P2 => [a - a0, b - b0]) : undefined);
    return st.map(([a, b]) => at(a - a0, b - b0));
  }
  /**
   * Paving over a square of the ground, `n` cells of `step` metres a side from
   * city corner (u, v): it follows the ground's own triangles, a finger above.
   * `h` gives heights at the grid's corners, `cell` how a cell is paved (null: not).
   */
  pave(u: number, v: number, n: number, step: number, h: (i: number, j: number) => number, normal: (i: number, j: number) => V3, cell: (i: number, j: number) => { mat: Solid; tint: Colour; ways: readonly P2[] } | null) {
    const c = this.charts!, k = Math.round(step / GRAIN), size = n * k + 1, lift = 0.025;
    let sum = 0; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) sum += h(i, j);
    const [X, Y] = c.take(size, size, sum + u * 1.3 + v * 1.7);
    if (c.sink) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const I = Math.min(n - 1, Math.floor(i / k)), J = Math.min(n - 1, Math.floor(j / k)), a = i / k - I, b = j / k - J, p = h(I, J), q = h(I + 1, J), r = h(I, J + 1), s = h(I + 1, J + 1), nn = normal(I + Math.round(a), J + Math.round(b));
      // (sampled a hand above, so an apron or a mat laid over it does not stain the flags beside it)
      c.mark(X + i, Y + j, u + (i / k) * step, lift + 0.12 + (a + b <= 1 ? p + (q - p) * a + (r - p) * b : s + (r - s) * (1 - a) + (q - s) * (1 - b)), v + (j / k) * step, ...nn);
    }
    const buf = this.buffer('paving', u + (n * step) / 2 - this.f.u, v + (n * step) / 2 - this.f.v);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const way = cell(i, j); if (!way) continue;
      buf.reserve(4, 6);
      const first = buf.n;
      for (let e = 0; e < 4; e++) { const a = i + (e & 1), b = j + (e >> 1), nn = normal(a, b); this.put(buf, u + a * step, h(a, b) + lift, v + b * step, nn[0], nn[1], nn[2], way.ways[e][0], way.ways[e][1], way.tint, LAYER[way.mat] + STREET, Charts.unit(X + a * k), Charts.unit(Y + b * k)); }
      buf.idx.set([first, first + 2, first + 1, first + 1, first + 2, first + 3], buf.k); buf.k += 6;
    }
  }
  /** A lamp, for the bake: where its flame is and how strong (1: a street lantern). */
  lamp(x: number, y: number, z: number, power = 1) { const s = this.charts?.sink; if (s) { const [u, v] = this.uv(x, z); s.lamps.push(u, y + this.f.y, v, power); } }
  /** The same without being asked: a piece `wide` metres across the thin way is left out once it is thinner than a pixel or so. */
  private fine(wide: number, long: number, fn: () => void) {
    if (!this.charts || this.reach || wide > 0.62) return false;
    this.small(wide < 0.12 && long < 1.6 ? 90 : wide < 0.27 ? 170 : 340, fn);
    return true;
  }
  /** Small things laid in `fn` are only drawn from within `reach` metres (one inside another: the lesser). */
  small(reach: number, fn: () => void) { const was = this.reach; this.reach = !this.charts ? 0 : reach < 75 ? 55 : reach < 130 ? 90 : reach < 250 ? 170 : 340; if (was) this.reach = Math.min(was, this.reach); try { fn(); } finally { this.reach = was; } }

  /** Any three.js geometry (indexed or not), in the current frame. World-scale UVs unless keepUV. */
  mesh(mat: Mat, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, opts: { rx?: number; ry?: number; rz?: number; scale?: number | V3; tint?: Colour | ((y: number) => Colour); keepUV?: boolean } = {}) {
    const s = opts.scale ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    const g = geo.clone().applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, count = p.count, index = g.index, was = this.reach;
    g.computeBoundingSphere();
    if (this.charts && !was) { const R = g.boundingSphere!.radius; this.reach = R < 0.7 ? 170 : R < 1.8 ? 340 : 0; }
    const b = this.buffer(mat, x, z);
    this.reach = was;
    const tint = opts.tint ?? TINT.white, layer = LAYER[mat as Solid] ?? 255;
    const at = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)], facing = (i: number): V3 => [n.getX(i), n.getY(i), n.getZ(i)];
    const lay = (i: number, l: P2, face?: V3) => { const q = at(i), nn = facing(i), [a, c] = face ? this.st(mat, q, face) : opts.keepUV && uv ? [uv.getX(i), uv.getY(i)] : this.st(mat, q, nn); return this.put(b, q[0], q[1], q[2], nn[0], nn[1], nn[2], a, c, typeof tint === 'number' ? tint : tint(q[1]), layer, l[0], l[1]); };
    const ball = g.boundingSphere!, tris = (index ? index.count : count) / 3;
    if (this.charts && ball.radius > 0.7) {
      // Curved and rough shapes: each triangle keeps the light of its own three corners.
      b.reserve(tris * 3, tris * 3);
      for (let t = 0; t < tris; t++) {
        const three = [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k)), mid = at(three[0]), [x, y] = this.charts.take(2, 2, mid[0] * 1.3 + mid[1] * 2.3 + mid[2] * 1.7);
        // (rock takes its picture from the way each triangle faces, so none is ever stretched)
        const f = mat === 'rock' ? three.map(facing).reduce((p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]] as V3) : undefined;
        three.forEach((i, k) => { const X = x + (k === 1 ? 1 : 0), Y = y + (k === 2 ? 1 : 0); this.texel(X, Y, at(i), facing(i)); b.idx[b.k++] = lay(i, [Charts.unit(X), Charts.unit(Y)], f); });
      }
    } else {
      b.reserve(count, index ? index.count : count);
      const first = b.n, one: P2 = this.charts ? this.plane([ball.center.x, ball.center.y + ball.radius, ball.center.z], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0, 0, undefined, 1, 1)(0, 0) : [4, 4];
      for (let i = 0; i < count; i++) lay(i, one);
      if (index) for (let i = 0; i < index.count; i++) b.idx[b.k++] = first + index.getX(i);
      else for (let i = 0; i < count; i++) b.idx[b.k++] = first + i;
    }
    g.dispose();
    geo.dispose();
  }

  // ---- courses ---------------------------------------------------------------------
  /** A box standing on y (its base), centred on x, z. */
  box(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, o: BoxOpts = {}) {
    { const long = Math.max(w, h, d), thin = Math.min(w, h, d); if (this.fine(w + h + d - long - thin, long, () => this.box(mat, w, h, d, x, y, z, o))) return; }
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.box(mat, w, h, d, 0, y, 0, { ...o, yaw: 0 })); return; }
    if (mat === 'ashlar' && Math.min(w, h, d) < 0.56) mat = 'dressed';
    const a = w / 2, b = d / 2, i = o.batter ?? 0, t = o.tint ?? TINT.white, f = o.foot ?? t, skip = o.skip ?? '';
    const x0 = x - a, x1 = x + a, z0 = z - b, z1 = z + b, y1 = y + h, X0 = x0 + i, X1 = x1 - i, Z0 = z0 + i, Z1 = z1 - i, c = [f, f, t, t];
    if (!skip.includes('z')) this.face(mat, [[x0, y, z1], [x1, y, z1], [X1, y1, Z1], [X0, y1, Z1]], c);
    if (!skip.includes('Z')) this.face(mat, [[x1, y, z0], [x0, y, z0], [X0, y1, Z0], [X1, y1, Z0]], c);
    if (!skip.includes('x')) this.face(mat, [[x1, y, z1], [x1, y, z0], [X1, y1, Z0], [X1, y1, Z1]], c);
    if (!skip.includes('X')) this.face(mat, [[x0, y, z0], [x0, y, z1], [X0, y1, Z1], [X0, y1, Z0]], c);
    if (!skip.includes('y')) this.face(mat, [[X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0]], t);
    if (!skip.includes('Y')) this.face(mat, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], f);
    if (o.solid) this.solid(w, h, d, x, y, z);
  }
  /** An upright extrusion of a closed outline [x, z][] (either winding). */
  prism(mat: Mat, outline: readonly P2[], y0: number, y1: number, o: { tint?: Colour; foot?: Colour; top?: boolean; bottom?: boolean; topMat?: Mat; topTint?: Colour } = {}) {
    let area = 0;
    for (let i = 0; i < outline.length; i++) { const p = outline[i], q = outline[(i + 1) % outline.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const line = area > 0 ? [...outline].reverse() : [...outline]; // now counter-clockwise from above
    const t = o.tint ?? TINT.white, f = o.foot ?? t;
    for (let i = 0; i < line.length; i++) { const p = line[i], q = line[(i + 1) % line.length]; this.face(mat, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], [f, f, t, t]); }
    if (o.top === false && !o.bottom) return;
    const tri = THREE.ShapeUtils.triangulateShape(line.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const [a, b, c] of tri) {
      // triangulateShape keeps the outline's sense in x,z: turn each triangle to face up.
      const A = line[a], B = line[b], C = line[c], up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0, T = up ? [A, B, C] : [A, C, B];
      if (o.top !== false) this.face(o.topMat ?? mat, T.map((p) => [p[0], y1, p[1]] as V3), o.topTint ?? t);
      if (o.bottom) this.face(mat, [T[0], T[2], T[1]].map((p) => [p[0], y0, p[1]] as V3), f);
    }
  }
  /** A round, smooth-sided solid from a profile of [radius, y] pairs, bottom to top. */
  lathe(mat: Mat, profile: readonly P2[], x: number, y: number, z: number, seg = 16, o: { tint?: Colour | readonly Colour[]; from?: number; sweep?: number; flat?: boolean; sx?: number; sz?: number } = {}) {
    { const wide = Math.max(...profile.map((q) => q[0])) * 2, tall = Math.max(...profile.map((q) => q[1])) - Math.min(...profile.map((q) => q[1])); if (this.fine(Math.min(wide, tall * 1.5), Math.max(wide, tall), () => this.lathe(mat, profile, x, y, z, seg, o))) return; }
    if (mat === 'ashlar' && Math.max(...profile.map((q) => q[0])) < 1.4) mat = 'dressed';
    const from = o.from ?? 0, sweep = o.sweep ?? Math.PI * 2, sx = o.sx ?? 1, sz = o.sz ?? 1, k = 1 / (TILE[mat] ?? 1);
    let run = 0;
    const widest = Math.max(...profile.map((p) => p[0])), glows = mat === 'glow' || mat === 'water';
    const lm = this.charts && !glows ? this.turned(profile, x, y, z, from, sweep, sx, sz, widest) : null;
    for (let i = 1; i < profile.length; i++) {
      const [r0, h0] = profile[i - 1], [r1, h1] = profile[i], len = Math.hypot(r1 - r0, h1 - h0);
      const nr = len ? (h1 - h0) / len : 1, ny = len ? (r0 - r1) / len : 0, big = widest;
      const c0 = o.tint === undefined ? TINT.white : typeof o.tint === 'number' ? o.tint : o.tint[i - 1], c1 = o.tint === undefined ? TINT.white : typeof o.tint === 'number' ? o.tint : o.tint[i];
      for (let j = 0; j < seg; j++) {
        const a = from + (j / seg) * sweep, b = from + ((j + 1) / seg) * sweep, m = (a + b) / 2;
        const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const na: V3 = o.flat ? [Math.cos(m) * nr, ny, Math.sin(m) * nr] : [ca * nr, ny, sa * nr], nb: V3 = o.flat ? na : [cb * nr, ny, sb * nr];
        const P: V3[] = [], N: V3[] = [], S: P2[] = [], C: Colour[] = [], M: P2[] = [];
        const add = (c: number, s: number, r: number, h: number, n: V3, ang: number, v: number, col: Colour) => { P.push([x + c * r * sx, y + h, z + s * r * sz]); N.push(n); S.push([ang * big * k, v * k]); C.push(col); if (lm) M.push(lm(ang, v)); };
        // angles grow from +x toward +z, which is clockwise seen from above
        if (r0 > 1e-4) add(cb, sb, r0, h0, nb, b, run, c0);
        add(ca, sa, r0, h0, na, a, run, c0);
        if (r1 > 1e-4) add(ca, sa, r1, h1, na, a, run + len, c1);
        add(cb, sb, r1, h1, nb, b, run + len, c1);
        if (P.length > 2) this.face(mat, P, C, S, N, lm ? M : UNLIT);
      }
      run += len;
    }
  }
  /** A turned shape's chart: along its profile one way, round it the other. */
  private turned(profile: readonly P2[], x: number, y: number, z: number, from: number, sweep: number, sx: number, sz: number, widest: number) {
    const runs = [0]; for (let i = 1; i < profile.length; i++) runs.push(runs[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
    const total = runs[runs.length - 1] || 1e-6, girth = sweep * widest * Math.max(sx, sz), w = widest < 0.14 ? 1 : Math.max(5, Math.min(25, Math.ceil(girth / 0.7) + 1)), h = texels(total, this.grain), c = this.charts!, f = this.f;
    const [X, Y] = c.take(h, w, (f.u + x) * 1.3 + (f.v + z) * 1.7 + (f.y + y) * 2.3);
    if (c.sink) for (let j = 0; j < h; j++) {
      const at = h === 1 ? total / 2 : (j / (h - 1)) * total; let i = 1; while (i < runs.length - 1 && runs[i] < at) i++;
      const len = runs[i] - runs[i - 1] || 1e-6, t = Math.min(1, (at - runs[i - 1]) / len), [r0, h0] = profile[i - 1], [r1, h1] = profile[i], r = r0 + (r1 - r0) * t, nr = (h1 - h0) / len, ny = (r0 - r1) / len;
      for (let k = 0; k < w; k++) { const a = w === 1 ? from + 0.8 : from + (k / (w - 1)) * sweep, C = Math.cos(a), S = Math.sin(a); this.texel(X + j, Y + k, w === 1 ? [x, y + h0 + (h1 - h0) * t + 0.05, z] : [x + C * r * sx, y + h0 + (h1 - h0) * t, z + S * r * sz], w === 1 ? [0, 1, 0] : [C * nr, ny, S * nr]); }
    }
    return (ang: number, run: number): P2 => [Charts.unit(X + (h === 1 ? 0 : (run / total) * (h - 1))), Charts.unit(Y + (w === 1 ? 0 : ((ang - from) / sweep) * (w - 1)))];
  }
  cyl(mat: Mat, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 12, o: { tint?: Colour; foot?: Colour; cap?: boolean; flat?: boolean } = {}) {
    const t = o.tint ?? TINT.white;
    this.lathe(mat, [[r0, 0], [r1, h]], x, y, z, seg, { tint: [o.foot ?? t, t], flat: o.flat });
    if (o.cap !== false && r1 > 0) this.disc(mat, r1, x, y + h, z, seg, t);
  }
  /** A flat round top. */
  disc(mat: Mat, r: number, x: number, y: number, z: number, seg = 16, tint: Colour = TINT.white) {
    this.face(mat, Array.from({ length: seg }, (_, i) => { const a = -(i / seg) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] as V3; }), tint);
  }
  sphere(mat: Mat, r: number, x: number, y: number, z: number, tint: Colour = TINT.white, seg = 10, sy = 1) {
    this.lathe(mat, Array.from({ length: Math.max(4, seg >> 1) + 1 }, (_, i, a = Math.max(4, seg >> 1)) => { const t = (i / a) * Math.PI - Math.PI / 2; return [Math.cos(t) * r, Math.sin(t) * r * sy] as P2; }), x, y, z, seg, { tint });
  }
  /** A straight member between two points: square (posts, braces, yards) or round. */
  beam(mat: Mat, a: V3, b: V3, w = 0.2, h = w, tint: Colour = TINT.white, round = 0) {
    if (this.fine(Math.max(w, h), Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), () => this.beam(mat, a, b, w, h, tint, round))) return;
    if (mat === 'ashlar' && w < 0.56) mat = 'dressed';
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]);
    if (len < 1e-4) return;
    const f = d.map((q) => q / len), up = Math.abs(f[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
    const rl = Math.hypot(r[0], r[1], r[2]); r = r.map((q) => q / rl);
    const t = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const k = 1 / (TILE[mat] ?? 1), n = round || 4, ring: [number, number][] = [];
    for (let i = 0; i < n; i++) { const q = round ? (i / n) * Math.PI * 2 : (i * Math.PI) / 2 + Math.PI / 4, m = round ? 0.5 : Math.SQRT1_2; ring.push([Math.cos(q) * w * m, Math.sin(q) * h * m]); }
    const pt = (e: V3, q: [number, number]): V3 => [e[0] + r[0] * q[0] + t[0] * q[1], e[1] + r[1] * q[0] + t[1] * q[1], e[2] + r[2] * q[0] + t[2] * q[1]];
    const o = (a[0] * 0.37 + a[2] * 0.61) % 1;
    // Ropes, rails and irons are too thin to have a lit and a dark side of their own: one strip of light serves all round.
    const strip = this.charts && Math.max(w, h) < 0.17 && mat !== 'glow' ? this.plane([a[0], a[1] + h / 2, a[2]], f as unknown as V3, [0, 0, 0], [0, 1, 0], len, 0, undefined, texels(len, 1), 1) : null, ends = strip && { a: strip(0, 0), b: strip(len, 0) };
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n], s0 = o + (i * w * k) / 2, s1 = s0 + w * k;
      const nn = round ? [p, q].map((e) => { const l = Math.hypot(e[0], e[1]); return [(r[0] * e[0] + t[0] * e[1]) / l, (r[1] * e[0] + t[1] * e[1]) / l, (r[2] * e[0] + t[2] * e[1]) / l] as V3; }) : undefined;
      this.face(mat, [pt(b, p), pt(b, q), pt(a, q), pt(a, p)], tint, [[s0, 0], [s1, 0], [s1, len * k], [s0, len * k]], nn && [nn[0], nn[1], nn[1], nn[0]], ends ? [ends.b, ends.b, ends.a, ends.a] : undefined);
    }
    this.face(mat, ring.map((q) => pt(b, q)).reverse(), tint, undefined, undefined, ends ? ring.map(() => ends.b) : undefined); this.face(mat, ring.map((q) => pt(a, q)), tint, undefined, undefined, ends ? ring.map(() => ends.a) : undefined);
  }
  /** A sagging rope or chain. */
  rope(a: V3, b: V3, sag = 0.4, w = 0.07, tint: Colour = TINT.rope, n = 6) {
    let p = a;
    for (let i = 1; i <= n; i++) { const t = i / n, q: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; this.beam('plain', p, q, w, w, tint, 5); p = q; }
  }

  // ---- arches ------------------------------------------------------------------------
  /** Half-outline of an opening: points up its left side and over to the right, from the sill. */
  static archLine(w: number, spring: number, kind: 'round' | 'pointed' | 'segment' | 'flat' = 'round', seg = 12): P2[] {
    const r = w / 2, out: P2[] = [[-r, 0]];
    if (kind === 'flat') return [[-r, 0], [-r, spring], [r, spring], [r, 0]];
    if (kind === 'round') for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; out.push([Math.cos(a) * r, spring + Math.sin(a) * r]); }
    else if (kind === 'segment') for (let i = 0; i <= seg; i++) { const t = (i / seg) * 2 - 1; out.push([t * r, spring + (1 - t * t) * r * 0.42]); }
    else { const h = seg >> 1, top = Math.PI / 3; for (let i = 0; i <= h; i++) { const a = Math.PI - (i / h) * top; out.push([r + Math.cos(a) * w, spring + Math.sin(a) * w]); } for (let i = h - 1; i >= 0; i--) { const a = Math.PI - (i / h) * top; out.push([-r - Math.cos(a) * w, spring + Math.sin(a) * w]); } }
    out.push([r, 0]);
    return out;
  }
  /**
   * A wall along x with openings cut right through it: w long, h high, d thick,
   * centred on x, z, standing on y. Each opening: centre x, sill height, width,
   * springing height above the sill. Reveals and (optionally) raised voussoirs are built.
   */
  wall(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, openings: { x: number; w: number; spring: number; sill?: number; kind?: 'round' | 'pointed' | 'segment' | 'flat'; trim?: number }[], o: { yaw?: number; tint?: Colour; foot?: Colour; trimTint?: Colour; seg?: number; back?: boolean; ends?: boolean; solid?: boolean; top?: boolean } = {}) {
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.wall(mat, w, h, d, 0, y, 0, openings, { ...o, yaw: 0 })); return; }
    const t = o.tint ?? TINT.white, f = o.foot ?? t, col = (yy: number) => (f === t ? t : mix(f, t, Math.min(1, yy / Math.min(h, 3))));
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
    const sorted = [...openings].sort((a, b) => a.x - b.x);
    // Doorways (sill at the ground) are bites out of the outline; windows are holes.
    const outline: P2[] = [[-w / 2, 0]], holes: P2[][] = [], lines: P2[][] = [];
    for (const q of sorted) {
      const sill = q.sill ?? 0, line = Mason.archLine(q.w, q.spring, q.kind, o.seg ?? 12).map(([a, b]) => [a + q.x, Math.min(b + sill, h - 0.02)] as P2);
      lines.push(line);
      if (sill <= 0.01) outline.push(...line); else holes.push(line);
    }
    outline.push([w / 2, 0], [w / 2, h], [-w / 2, h]);
    void shape;
    const V = (l: P2[]) => l.map((p) => new THREE.Vector2(p[0], p[1]));
    const clean = outline.filter((p, i) => i === 0 || Math.hypot(p[0] - outline[i - 1][0], p[1] - outline[i - 1][1]) > 1e-5);
    const O = V(clean), H = holes.map((l) => { const v = V(l); return THREE.ShapeUtils.isClockWise(v) ? v : v.reverse(); });
    if (THREE.ShapeUtils.isClockWise(O)) O.reverse();
    const all = [...O, ...H.flat()], tris = THREE.ShapeUtils.triangulateShape(O, H);
    for (const side of o.back === false ? [1] : [1, -1]) {
      const b = this.buffer(mat, x, z), zz = z + (side * d) / 2, n: V3 = [0, 0, side];
      b.reserve(all.length, tris.length * 3);
      const first = b.n, lm = this.charts && this.plane([x - w / 2, y, zz], [1, 0, 0], [0, 1, 0], n, w, h), layer = LAYER[mat as Solid] ?? 255;
      for (const p of all) { const q: V3 = [x + p.x, y + p.y, zz], [s, tt] = this.st(mat, q, n), l = lm ? lm(p.x + w / 2, p.y) : UNLIT[0]; this.put(b, q[0], q[1], q[2], 0, 0, side, s, tt, col(p.y), layer, l[0], l[1]); }
      for (const [i, j, k] of tris) { const A = all[i], B = all[j], C = all[k], ccw = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0; b.idx[b.k++] = first + i; b.idx[b.k++] = first + (ccw === side > 0 ? j : k); b.idx[b.k++] = first + (ccw === side > 0 ? k : j); }
    }
    const z0 = z - d / 2, z1 = z + d / 2;
    if (o.ends !== false) { this.face(mat, [[x + w / 2, y, z1], [x + w / 2, y, z0], [x + w / 2, y + h, z0], [x + w / 2, y + h, z1]], [f, f, t, t]); this.face(mat, [[x - w / 2, y, z0], [x - w / 2, y, z1], [x - w / 2, y + h, z1], [x - w / 2, y + h, z0]], [f, f, t, t]); }
    if (o.top !== false) this.face(mat, [[x - w / 2, y + h, z1], [x + w / 2, y + h, z1], [x + w / 2, y + h, z0], [x - w / 2, y + h, z0]], t);
    const inner = tone(t, 0.86);
    sorted.forEach((q, i) => {
      const line = lines[i];
      for (let k = 1; k < line.length; k++) { const a = line[k - 1], b = line[k]; this.face(mat, [[x + a[0], y + a[1], z1], [x + b[0], y + b[1], z1], [x + b[0], y + b[1], z0], [x + a[0], y + a[1], z0]].reverse() as unknown as V3[], inner); }
      const sill = q.sill ?? 0;
      if (sill > 0.01) { this.face(mat, [[x + q.x - q.w / 2, y + sill, z1], [x + q.x + q.w / 2, y + sill, z1], [x + q.x + q.w / 2, y + sill, z0], [x + q.x - q.w / 2, y + sill, z0]], t); }
      if (q.trim) for (const s of o.back === false ? [1] : [1, -1]) this.archTrim(mat, x + q.x, y + sill, z + s * (d / 2), q.w, q.spring, q.trim, s, q.kind, o.trimTint ?? tone(t, 1.0), o.seg ?? 12);
    });
    if (o.solid) {
      // Piers between the openings that reach the ground; the lintel over them.
      let from = -w / 2;
      const doors = sorted.filter((q) => (q.sill ?? 0) < 1);
      for (const q of [...doors, null]) { const to = q ? q.x - q.w / 2 : w / 2; if (to - from > 0.05) this.solid(to - from, h, d, x + (from + to) / 2, y, z); if (q) { from = q.x + q.w / 2; const top = q.spring + (q.kind === 'flat' ? 0 : q.w * 0.4) + (q.sill ?? 0); if (h - top > 0.3) this.solid(q.w, h - top, d, x + q.x, y + top, z); } }
    }
  }
  /** Raised voussoirs round an opening, on the face at z looking along `side`. */
  archTrim(mat: Mat, x: number, y: number, z: number, w: number, spring: number, band: number, side = 1, kind: 'round' | 'pointed' | 'segment' | 'flat' = 'round', tint: Colour = TINT.white, seg = 12, proud = 0.09) {
    if (this.fine(band, spring, () => this.archTrim(mat, x, y, z, w, spring, band, side, kind, tint, seg, proud))) return;
    if (mat === 'ashlar' && band < 0.5) mat = 'dressed';
    const inner = Mason.archLine(w, spring, kind, seg), k = (w + band * 2) / w, outer: P2[] = inner.map(([a, b], i) => [i === 0 || i === inner.length - 1 ? a + Math.sign(a) * band : a * k, b <= spring ? (kind === 'flat' && b > 0 ? b + band : b) : spring + (b - spring) * k + 0]);
    const zf = z + side * proud;
    for (let i = 1; i < inner.length; i++) {
      const a = inner[i - 1], b = inner[i], c = outer[i], d = outer[i - 1], shade = tone(tint, i % 2 ? 1 : 0.93);
      const q: V3[] = [[x + a[0], y + a[1], zf], [x + d[0], y + d[1], zf], [x + c[0], y + c[1], zf], [x + b[0], y + b[1], zf]];
      this.face(mat, side > 0 ? q : [...q].reverse(), shade);
      const e: V3[] = [[x + d[0], y + d[1], zf], [x + d[0], y + d[1], z], [x + c[0], y + c[1], z], [x + c[0], y + c[1], zf]];
      this.face(mat, side > 0 ? e : [...e].reverse(), tone(shade, 0.9));
    }
  }

  // ---- roofs -------------------------------------------------------------------------
  /** A hipped roof over w x d with its eaves at y. `ridge` is its height; ridge runs along the longer side. */
  hip(w: number, d: number, ridge: number, x: number, y: number, z: number, o: { over?: number; tint?: Colour; mat?: Mat; kick?: number; ridgeTiles?: boolean } = {}) {
    const over = o.over ?? 0.55, W = w / 2 + over, D = d / 2 + over, m = o.mat ?? 'slate', t = o.tint ?? TINT.slate, along = w >= d, L = Math.max(0, along ? W - D : D - W) * 1.0;
    const drop = (ridge / Math.min(w, d)) * 2 * over, e = y - drop, top = y + ridge;
    const R: V3[] = along ? [[x - L, top, z], [x + L, top, z]] : [[x, top, z - L], [x, top, z + L]];
    const c: V3[] = [[x - W, e, z + D], [x + W, e, z + D], [x + W, e, z - D], [x - W, e, z - D]];
    const eave = tone(t, 0.88), q = (p: V3[]) => this.face(m, p, p.map((v) => (v[1] > e + 0.01 ? t : eave)));
    if (along) { q([c[0], c[1], R[1], R[0]]); q([c[2], c[3], R[0], R[1]]); q([c[1], c[2], R[1]]); q([c[3], c[0], R[0]]); }
    else { q([c[1], c[2], R[0], R[1]]); q([c[3], c[0], R[1], R[0]]); q([c[0], c[1], R[1]]); q([c[2], c[3], R[0]]); }
    this.eaves(W, D, x, e, z);
    if (o.ridgeTiles !== false) {
      const lead = tone(t, 0.8);
      if (L > 0.05) this.beam('plain', [R[0][0], top + 0.03, R[0][2]], [R[1][0], top + 0.03, R[1][2]], 0.26, 0.16, mix(lead, 0x5d6a80, 0.7));
      for (let i = 0; i < 4; i++) { const near = R[along ? (i === 1 || i === 2 ? 1 : 0) : i < 2 ? 1 : 0]; this.beam('plain', [c[i][0], c[i][1] + 0.05, c[i][2]], [near[0], top + 0.02, near[2]], 0.22, 0.1, mix(lead, 0x5d6a80, 0.7)); }
    }
  }
  /** A gabled roof over w x d, ridge along x; gable walls of `wall` close the ends. */
  gable(w: number, d: number, ridge: number, x: number, y: number, z: number, o: { over?: number; verge?: number; tint?: Colour; wall?: Mat; wallTint?: Colour; coping?: boolean; mat?: Mat } = {}) {
    const over = o.over ?? 0.5, verge = o.verge ?? 0.35, D = d / 2 + over, W = w / 2 + verge, t = o.tint ?? TINT.slate, m = o.mat ?? 'slate', slope = ridge / (d / 2), e = y - over * slope, top = y + ridge, th = 0.16, eave = tone(t, 0.88);
    this.face(m, [[x - W, e, z + D], [x + W, e, z + D], [x + W, top, z], [x - W, top, z]], [eave, eave, t, t]);
    this.face(m, [[x + W, e, z - D], [x - W, e, z - D], [x - W, top, z], [x + W, top, z]], [eave, eave, t, t]);
    // Undersides and verges.
    for (const s of [1, -1]) {
      const p: V3[] = [[x - W, e - th, z + s * D], [x + W, e - th, z + s * D], [x + W, top - th, z], [x - W, top - th, z]];
      this.face('timber', s > 0 ? [...p].reverse() : p, TINT.dark);
      this.face('timber', s > 0 ? [[x - W, e - th, z + D], [x + W, e - th, z + D], [x + W, e, z + D], [x - W, e, z + D]] : [[x + W, e - th, z - D], [x - W, e - th, z - D], [x - W, e, z - D], [x + W, e, z - D]], TINT.dark);
      for (const g of [1, -1]) { const X = x + g * W, v: V3[] = [[X, e - th, z + s * D], [X, e, z + s * D], [X, top, z], [X, top - th, z]]; this.face('timber', s * g > 0 ? [...v].reverse() : v, TINT.dark); }
    }
    if (o.wall) for (const g of [1, -1]) { const X = x + (g * w) / 2, v: V3[] = [[X, y, z + d / 2], [X, y, z - d / 2], [X, top - 0.05, z]]; this.face(o.wall, g > 0 ? v : [v[1], v[0], v[2]], o.wallTint ?? TINT.white); }
    if (o.coping) for (const g of [1, -1]) for (const s of [1, -1]) this.beam('ashlar', [x + g * (w / 2 + 0.05), e + 0.12, z + s * D], [x + g * (w / 2 + 0.05), top + 0.24, z], 0.5, 0.26, o.wallTint ?? TINT.cream);
    this.beam('plain', [x - W, top + 0.02, z], [x + W, top + 0.02, z], 0.26, 0.16, 0x56637a);
  }
  private eaves(W: number, D: number, x: number, e: number, z: number) {
    this.box('timber', W * 2, 0.16, D * 2, x, e - 0.16, z, { tint: TINT.dark, skip: 'y' });
  }

  // ---- pictures: windows, doors, cloth, leaves ------------------------------------------
  private card(mat: Mat, cell: Cell, size: number, pts: readonly V3[], tint: Colour | readonly Colour[], flip = false, tile = 1) {
    const e = 1.5, [x, y, w, h] = cell, u0 = (x + e) / size, u1 = (x + w - e) / size, v1 = 1 - (y + e) / size, v0 = 1 - (y + h - e) / size;
    const st: P2[] = [[u0, v0], [u0 + (u1 - u0) * tile, v0], [u0 + (u1 - u0) * tile, v1], [u0, v1]];
    this.face(mat, pts, tint, flip ? [st[1], st[0], st[3], st[2]] : st);
  }
  /** A window, door or gilded emblem lying on a wall face: centred on x, its foot at y, just proud of z, facing +z (or yaw). */
  decal(id: Fitting, w: number, h: number, x: number, y: number, z: number, o: { yaw?: number; tint?: Colour } = {}) {
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.decal(id, w, h, 0, y, 0, { tint: o.tint })); return; }
    if (this.charts?.sink && PANES[id]) { const [u, v] = this.uv(x, z + 0.1), [a, b] = this.uv(x, z + 1.1); this.charts.sink.panes.push(u, y + h / 2 + this.f.y, v, a - u, 0, b - v, w, h, PANES[id]!); }
    this.card('fittings', FITTINGS[id], FITTINGS_SIZE, [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], o.tint ?? TINT.white);
  }
  /** A painted, gilt-lettered board: centred on x and y, just proud of z. */
  board(title: string, sub: string, w: number, x: number, y: number, z: number) {
    const h = (w * 232) / 1024;
    this.card('signs', this.boards.write(title, sub), Boards.SIZE, [[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], TINT.white);
  }
  /** A mark on a flat face at z: centred on x and y. */
  stencil(text: string, w: number, x: number, y: number, z: number) {
    const h = w / 2;
    this.card('signs', this.boards.stencil(text), Boards.SIZE, [[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], TINT.white);
  }
  /** Cloth stretched over four corners (bottom-left, bottom-right, top-right, top-left). */
  cloth(id: Cloth, pts: readonly [V3, V3, V3, V3], tint: Colour | readonly Colour[] = TINT.white) { this.card('cloth', CLOTH[id], CLOTH_SIZE, pts, tint); }
  /** The city's navy banner with the gold sun, hung from a bar: top centre at x, y. Slightly bellied. */
  banner(w: number, h: number, x: number, y: number, z: number, o: { yaw?: number; bar?: boolean } = {}) {
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.banner(w, h, 0, y, 0, { bar: o.bar })); return; }
    const [cx, cy, cw, ch] = CLOTH.banner, n = 4;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, za = z + Math.sin(a * Math.PI * 1.5) * h * 0.018, zb = z + Math.sin(b * Math.PI * 1.5) * h * 0.018;
      this.card('cloth', [cx, cy + ch * a - (i ? 1.5 : 0), cw, ch / n + 3], CLOTH_SIZE, [[x - w / 2, y - h * b, zb], [x + w / 2, y - h * b, zb], [x + w / 2, y - h * a, za], [x - w / 2, y - h * a, za]], TINT.white);
    }
    if (o.bar !== false) { this.beam('timber', [x - w * 0.62, y + 0.06, z], [x + w * 0.62, y + 0.06, z], 0.11, 0.11, TINT.dark, 6); for (const s of [-1, 1]) this.sphere('metal', 0.1, x + s * w * 0.64, y + 0.06, z, TINT.gold, 6); }
  }
  /** A sloping awning on a wall face at z: top at y, falling `drop` over `reach`, with a scalloped valance and two poles or stays. */
  awning(id: Cloth, w: number, reach: number, x: number, y: number, z: number, o: { yaw?: number; drop?: number; posts?: boolean; ground?: number } = {}) {
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.awning(id, w, reach, 0, y, 0, { ...o, yaw: 0 })); return; }
    const drop = o.drop ?? reach * 0.36, a = x - w / 2, n = Math.max(1, Math.round(w / 2.4)), s = w / n, z1 = z + reach, y1 = y - drop, sag = 0.1;
    for (let i = 0; i < n; i++) {
      const p = a + i * s, zm = z + reach * 0.55, ym = y - drop * 0.55 - sag;
      this.cloth(id, [[p, ym, zm], [p + s, ym, zm], [p + s, y, z], [p, y, z]]);
      this.cloth(id, [[p, y1, z1], [p + s, y1, z1], [p + s, ym, zm], [p, ym, zm]]);
      this.cloth(id, [[p, y1 - 0.34, z1 + 0.02], [p + s, y1 - 0.34, z1 + 0.02], [p + s, y1, z1], [p, y1, z1]], 0xe8e0d0);
    }
    this.beam('timber', [a, y1 - 0.04, z1 - 0.04], [a + w, y1 - 0.04, z1 - 0.04], 0.09, 0.09, TINT.oak);
    for (const e of [a + 0.08, a + w - 0.08]) {
      if (o.posts) { const g = o.ground ?? this.ground(e, z1 - 0.1); this.beam('timber', [e, g, z1 - 0.1], [e, y1, z1 - 0.1], 0.13, 0.13, TINT.oak); }
      else this.beam('metal', [e, y1 - 0.03, z1], [e, y1 - 0.1 - drop * 0.4, z], 0.05, 0.05, TINT.iron);
    }
  }
  /** One leaf card standing on y. */
  leaves(id: Leaf, w: number, h: number, x: number, y: number, z: number, yaw = 0, tint: Colour = TINT.leaf, tilt = 0) {
    const c = Math.cos(yaw) * w * 0.5, s = -Math.sin(yaw) * w * 0.5, tx = Math.sin(yaw) * tilt, tz = Math.cos(yaw) * tilt, d = tone(tint, 0.62);
    this.card('foliage', LEAVES[id], LEAVES_SIZE, [[x - c, y, z - s], [x + c, y, z + s], [x + c + tx, y + h, z + s + tz], [x - c + tx, y + h, z - s + tz]], [d, d, tint, tint]);
  }

  // ---- solidity, lights, finish ------------------------------------------------------------
  /** A box collider standing on y (no mesh). */
  solid(w: number, h: number, d: number, x: number, y: number, z: number, yaw = 0) {
    if (this.charts) { const [u, v] = this.uv(x, z); this.stands.push([u, v, w / 2, d / 2, this.f.yaw + yaw, y + this.f.y, y + this.f.y + h]); }
    const c = physics.addBox(this.world(x, y + h / 2, z), new THREE.Vector3(w / 2, h / 2, d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.f.yaw + yaw, 0)));
    this.colliders.push(c);
    return c;
  }
  /** A lamp's flame is here: after dark it glows in the air and lights what is near (render/glow.ts). Not for things that move. */
  flame(x: number, y: number, z: number) {
    if (this.root.position.x === PORT_ORIGIN[0]) ((this.root.userData.lampSites ??= []) as THREE.Vector3[]).push(this.world(x, y, z));
  }
  /** A sloped walkable plank between two edges' centres (stairs, ramps, bridge decks): no mesh. */
  ramp(a: V3, b: V3, width: number, thick = 0.4) {
    const A = this.world(...a), B = this.world(...b), d = B.clone().sub(A), len = d.length(), yaw = Math.atan2(d.x, d.z), pitch = -Math.asin(d.y / len), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const mid = A.add(B).multiplyScalar(0.5).add(new THREE.Vector3(0, -thick / 2, 0).applyQuaternion(q));
    this.colliders.push(physics.addBox(mid, new THREE.Vector3(width / 2, thick / 2, len / 2), q));
  }
  private built: THREE.Mesh[] = [];
  private near: { mesh: THREE.Mesh; reach: number }[] = [];
  /** Turn every buffer into a mesh. Call once, after everything is laid. */
  finish() {
    this.grove?.crowd.build(this.root.name || 'port');
    for (const [key, b] of this.buffers) {
      if (!b.k) continue;
      const [kind, , , far] = key.split('|'), solid = kind === 'solid' || kind === 'walked', mat = (solid ? 'plain' : kind) as Mat, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.n * 3), 3, true));
      g.setAttribute(solid ? 'tile' : 'uv', new THREE.BufferAttribute(b.uv.slice(0, b.n * 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(solid ? b.col.slice(0, b.n * 4) : b.col.slice(0, b.n * 4).filter((_, i) => i % 4 < 3), solid ? 4 : 3, true));
      if (mat !== 'glow' && mat !== 'water') g.setAttribute('lm', new THREE.BufferAttribute(b.lm.slice(0, b.n * 2), 2));
      g.setIndex(new THREE.BufferAttribute(b.n < 65536 ? new Uint16Array(b.idx.subarray(0, b.k)) : b.idx.slice(0, b.k), 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.mats[mat]);
      mesh.name = 'port ' + key;
      mesh.userData.walked = kind === 'walked';
      mesh.castShadow = mat !== 'glow' && mat !== 'water' && mat !== 'fittings' && mat !== 'signs';
      mesh.receiveShadow = mat !== 'glow';
      mesh.matrixAutoUpdate = false;
      if (solid) mesh.renderOrder = -1; // (walls and streets first: the ground and sea behind them are dear)
      this.root.add(mesh);
      this.built.push(mesh);
      if (far) this.near.push({ mesh, reach: Number(far) * (far === '170' ? 0.74 : far === '90' ? 0.8 : 1) + g.boundingSphere!.radius * 0.5 });
    }
    this.buffers.clear();
    return this.built;
  }
  /** Another yard on the same ground, sharing this one's materials: a village down the coast. */
  static beside(from: Mason, name: string): Mason {
    const m = Object.create(Mason.prototype) as Mason, f: Frame = { u: 0, v: 0, y: 0, c: 1, s: 0, yaw: 0 };
    Object.assign(m, { root: new THREE.Group(), mats: from.mats, grain: 1, coarse: 1, boards: from.boards, colliders: [], glows: [], buffers: new Map(), stack: [f], f, owned: [], built: [], near: [], models: [], light: from.light, charts: null, grove: from.grove, reach: 0, walks: true });
    m.root.name = name;
    m.root.position.copy(from.root.position);
    m.root.updateMatrixWorld(true);
    return m;
  }
  /** Build something that moves (a ship, a cart) with this yard's materials, about its own origin: a free group of merged meshes. */
  static model(from: Mason, name: string, fn: (m: Mason) => void): THREE.Group {
    const m = Object.create(Mason.prototype) as Mason, half = CHUNK / 2, f: Frame = { u: half, v: half, y: 0, c: 1, s: 0, yaw: 0 };
    Object.assign(m, { root: new THREE.Group(), mats: from.mats, grain: 1, coarse: 1, boards: from.boards, colliders: [], glows: [], buffers: new Map(), stack: [f], f, owned: [], built: [], near: [], light: from.light, charts: null, grove: null, reach: 0, walks: from.walks });
    fn(m);
    for (const mesh of m.finish()) { mesh.geometry.translate(-half, 0, -half); from.models.push(mesh.geometry); }
    m.root.name = name;
    return m.root as THREE.Group;
  }
  private models: THREE.BufferGeometry[] = [];
  get triangles() { return this.built.reduce((n, m) => n + m.geometry.index!.count / 3, 0); }
  /** Before each frame: leave out small things too far off to make out. */
  look(eye: THREE.Vector3) {
    for (const { mesh, reach } of this.near) { const c = mesh.geometry.boundingSphere!.center, x = c.x + PORT_ORIGIN[0] - eye.x, y = c.y - eye.y, z = c.z + PORT_ORIGIN[1] - eye.z; mesh.visible = x * x + y * y + z * z < reach * reach; }
  }
  /** Lamps and windows warm up at dusk. */
  update(night: number) {
    this.light.update(night);
    this.mats.glow.emissiveIntensity = 0.7 + night * 3;
    this.mats.fittings.emissiveIntensity = 0.02 + night * 1.6;
  }
  dispose() {
    for (const c of this.colliders) if (physics.world.getCollider(c.handle)) physics.removeStatic(c);
    for (const m of this.built) m.geometry.dispose();
    for (const g of this.models) g.dispose();
    for (const o of this.owned) o.dispose();
    if (this.charts) { this.light.dispose(); this.grove?.crowd.group.removeFromParent(); this.grove?.crowd.dispose(); }
    this.root.removeFromParent();
  }
}
