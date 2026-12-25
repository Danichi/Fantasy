import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics } from '../../../physics/physics';
import { heightAt } from '../../terrainHeight';
import { PORT_ORIGIN, type P2 } from '../../portCity';
import { CLOTH, CLOTH_SIZE, FITTINGS, FITTINGS_SIZE, LEAVES, LEAVES_SIZE, clothMaterial, fittingsMaterial, foliageMaterial, type Cell, type Cloth, type Fitting, type Leaf } from './atlas';

// The builder's yard of Port Aurelle. Everything in the city is laid with these
// few courses: boxes, prisms, lathes, arches, roofs. Vertices go straight into
// one buffer per material and 128 m block, so a city of thousands of pieces
// builds quickly and draws in a few hundred calls. All colour differences are
// vertex tints: there is one ashlar, one slate, one timber.
//
// Coordinates are the city's own metres (portCity.ts): u east, v south, y up
// above datum. `at(u, v, y, yaw, fn)` opens a frame; inside it x, z, y are the
// building's: +x along its front, +z out of its front door (yaw as rotation.y:
// yaw 0 faces south, PI/2 east, PI north, -PI/2 west).

export type Mat =
  /** squared cream limestone blocks */ | 'ashlar'
  /** coursed rubble limestone */ | 'rubble'
  /** natural rock */ | 'rock'
  | 'slate' | 'plaster' | 'timber' | 'planks' | 'paving'
  /** untextured: colour comes from the tint */ | 'plain'
  /** untextured metal: gilding, bronze, iron */ | 'metal'
  /** windows, doors (use decal) */ | 'fittings'
  /** awnings, banners, nets (two-sided) */ | 'cloth'
  /** leaf cards (two-sided) */ | 'foliage'
  /** lantern glass, brighter after dark */ | 'glow'
  /** pool and fountain water */ | 'water';

/** The city's colours (sRGB hex). Use these before inventing another. */
export const TINT = {
  white: 0xffffff,
  // limestone washes over the ashlar and rubble textures
  cream: 0xfff6e6, honey: 0xffe6bd, pale: 0xfffaf0, aged: 0xe2d3b6, shade: 0xc4b498, damp: 0x9aa08a, moss: 0x8c9a6c, lichen: 0xe9a24a,
  // slates
  slate: 0xffffff, slateDark: 0xc9ccd6, slateWarm: 0xe6ddd2, slateGreen: 0xd2dccd,
  // timber
  oak: 0xb09370, dark: 0x75604c, silver: 0xd8cfc0, tar: 0x4a4038,
  // plain & metal
  iron: 0x2c2d31, bronze: 0x8a6434, gold: 0xd9a53a, verdigris: 0x5f8f7c, rope: 0xb8965e, marble: 0xf2ece0, terracotta: 0xb9683f, navy: 0x1f2f58, glass: 0xffc873, water: 0x3f8c92,
  // leaves
  leaf: 0xffffff, leafDark: 0xb8c4a8, leafGold: 0xf4e6a0,
} as const;
export type Colour = number;

/** Metres one texture tile covers. */
const TILE: Partial<Record<Mat, number>> = { ashlar: 2.6, rubble: 2.4, rock: 7, slate: 3.4, plaster: 3, timber: 1.6, planks: 2.2, paving: 3.2 };
const CHUNK = 128;

class Buffer {
  pos = new Float32Array(3 * 1024); nor = new Int8Array(3 * 1024); uv = new Float32Array(2 * 1024); col = new Uint8Array(3 * 1024); idx = new Uint32Array(6 * 1024);
  n = 0; k = 0;
  reserve(v: number, i: number) {
    if ((this.n + v) * 3 > this.pos.length) {
      const c = Math.max(this.n + v, (this.pos.length / 3) * 2), g = <T extends Float32Array | Int8Array | Uint8Array>(a: T, size: number) => { const b = new (a.constructor as { new (n: number): T })(c * size); b.set(a); return b; };
      this.pos = g(this.pos, 3); this.nor = g(this.nor, 3); this.uv = g(this.uv, 2); this.col = g(this.col, 3);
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

export class Mason {
  readonly root = new THREE.Group();
  readonly mats: Record<Mat, THREE.MeshStandardMaterial>;
  readonly colliders: RAPIER.Collider[] = [];
  readonly glows: THREE.MeshStandardMaterial[] = [];
  private buffers = new Map<string, Buffer>();
  private stack: Frame[] = [{ u: 0, v: 0, y: 0, c: 1, s: 0, yaw: 0 }];
  private f = this.stack[0];
  private owned: (THREE.Material | THREE.Texture)[] = [];

  constructor(aniso = 8) {
    this.root.name = 'Port Aurelle · city';
    this.root.position.set(PORT_ORIGIN[0], 0, PORT_ORIGIN[1]);
    this.root.updateMatrixWorld(true);
    const loader = new THREE.TextureLoader();
    const tex = (url: string, srgb: boolean) => {
      const t = loader.load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      this.owned.push(t);
      return t;
    };
    const surface = (albedo: string, normal: string, roughness: number, relief: number, roof = false, wash?: V3) => {
      const m = new THREE.MeshStandardMaterial({ map: tex(albedo, true), normalMap: tex(normal, false), roughness, metalness: 0, vertexColors: true });
      m.normalScale.setScalar(relief);
      if (wash) m.color.setRGB(...wash); // blue Aurelle slate catches the sky
      m.defines = { ...m.defines, STYLE_WEATHER: '', ...(roof ? { STYLE_ROOF: '' } : {}) };
      m.userData.styleSoftness = 0;
      return m;
    };
    const P = '/assets/port/', S = '/assets/textures/scan/';
    const flat = (roughness: number, metalness: number) => { const m = new THREE.MeshStandardMaterial({ roughness, metalness, vertexColors: true }); return m; };
    this.mats = {
      ashlar: surface(P + 'ashlar.webp', S + 'dungeon_wall_normal.webp', 0.94, 0.8),
      rubble: surface(P + 'rubble.webp', S + 'stone_normal.webp', 0.96, 0.9),
      rock: surface(P + 'limestone.webp', S + 'rock_normal.webp', 0.97, 1.3),
      slate: surface(P + 'slate.webp', S + 'roof_slate_normal.webp', 0.66, 1.1, true, [1.2, 1.29, 1.45]),
      plaster: surface(P + 'plaster.webp', S + 'plaster_normal.webp', 0.96, 0.5),
      timber: surface(P + 'timber.webp', S + 'timber_normal.webp', 0.9, 0.8),
      planks: surface(P + 'planks.webp', S + 'planks_normal.webp', 0.9, 0.8),
      paving: surface(P + 'paving.webp', S + 'cobbles_normal.webp', 0.94, 0.7),
      plain: flat(0.82, 0),
      metal: flat(0.38, 0.62),
      fittings: fittingsMaterial(),
      cloth: clothMaterial(),
      foliage: foliageMaterial(),
      glow: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffae4a, emissiveIntensity: 0.7, roughness: 0.4 }),
      water: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 }),
    };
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
    const [u, v] = this.uv(x, z), key = mat + '|' + Math.floor(u / CHUNK) + '|' + Math.floor(v / CHUNK);
    let b = this.buffers.get(key);
    if (!b) this.buffers.set(key, (b = new Buffer()));
    return b;
  }
  private put(b: Buffer, x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, t: number, col: number) {
    const p = this.f, i = b.n++, k = rgb(col);
    b.pos[i * 3] = p.u + x * p.c + z * p.s; b.pos[i * 3 + 1] = p.y + y; b.pos[i * 3 + 2] = p.v - x * p.s + z * p.c;
    b.nor[i * 3] = Math.round((nx * p.c + nz * p.s) * 127); b.nor[i * 3 + 1] = Math.round(ny * 127); b.nor[i * 3 + 2] = Math.round((-nx * p.s + nz * p.c) * 127);
    b.uv[i * 2] = s; b.uv[i * 2 + 1] = t;
    b.col[i * 3] = k[0]; b.col[i * 3 + 1] = k[1]; b.col[i * 3 + 2] = k[2];
    return i;
  }
  /** World-scale texture coordinates for a point on a face with this normal. */
  private st(mat: Mat, p: V3, n: V3): [number, number] {
    const k = 1 / (TILE[mat] ?? 1), f = this.f, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    // Roof planes run their courses along the eave; walls run along their length.
    if (ay > 0.9) return [(f.u + p[0] * f.c + p[2] * f.s) * k, (f.v - p[0] * f.s + p[2] * f.c) * k];
    const slope = 1 / Math.max(0.2, Math.sqrt(1 - ay * ay));
    return ax > az ? [(p[2] + f.v) * k, (p[1] + f.y) * slope * k] : [(p[0] + f.u) * k, (p[1] + f.y) * slope * k];
  }
  /** A flat polygon (3 or more corners, counter-clockwise seen from outside). `cols` tints each corner. */
  face(mat: Mat, pts: readonly V3[], tint: Colour | readonly Colour[] = TINT.white, st?: readonly (readonly [number, number])[], normal?: readonly V3[]) {
    const a = pts[0], b = pts[1], c = pts[pts.length - 1];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const buf = this.buffer(mat, a[0], a[2]);
    buf.reserve(pts.length, (pts.length - 2) * 3);
    const first = buf.n, n: V3 = [nx, ny, nz];
    for (let i = 0; i < pts.length; i++) {
      const [s, t] = st ? st[i] : this.st(mat, pts[i], n), m = normal ? normal[i] : n;
      this.put(buf, pts[i][0], pts[i][1], pts[i][2], m[0], m[1], m[2], s, t, typeof tint === 'number' ? tint : tint[i]);
    }
    for (let i = 1; i < pts.length - 1; i++) { buf.idx[buf.k++] = first; buf.idx[buf.k++] = first + i; buf.idx[buf.k++] = first + i + 1; }
  }
  /** Any three.js geometry (indexed or not), in the current frame. World-scale UVs unless keepUV. */
  mesh(mat: Mat, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, opts: { rx?: number; ry?: number; rz?: number; scale?: number | V3; tint?: Colour | ((y: number) => Colour); keepUV?: boolean } = {}) {
    const s = opts.scale ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    const g = geo.clone().applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, count = p.count, index = g.index;
    const b = this.buffer(mat, x, z);
    b.reserve(count, index ? index.count : count);
    const first = b.n, tint = opts.tint ?? TINT.white;
    for (let i = 0; i < count; i++) {
      const q: V3 = [p.getX(i), p.getY(i), p.getZ(i)], nn: V3 = [n.getX(i), n.getY(i), n.getZ(i)];
      const [a, c] = opts.keepUV && uv ? [uv.getX(i), uv.getY(i)] : this.st(mat, q, nn);
      this.put(b, q[0], q[1], q[2], nn[0], nn[1], nn[2], a, c, typeof tint === 'number' ? tint : tint(q[1]));
    }
    if (index) for (let i = 0; i < index.count; i++) b.idx[b.k++] = first + index.getX(i);
    else for (let i = 0; i < count; i++) b.idx[b.k++] = first + i;
    g.dispose();
    geo.dispose();
  }

  // ---- courses ---------------------------------------------------------------------
  /** A box standing on y (its base), centred on x, z. */
  box(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, o: BoxOpts = {}) {
    if (o.yaw) { this.at(x, z, 0, o.yaw, () => this.box(mat, w, h, d, 0, y, 0, { ...o, yaw: 0 })); return; }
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
    const from = o.from ?? 0, sweep = o.sweep ?? Math.PI * 2, sx = o.sx ?? 1, sz = o.sz ?? 1, k = 1 / (TILE[mat] ?? 1);
    let run = 0;
    for (let i = 1; i < profile.length; i++) {
      const [r0, h0] = profile[i - 1], [r1, h1] = profile[i], len = Math.hypot(r1 - r0, h1 - h0);
      const nr = len ? (h1 - h0) / len : 1, ny = len ? (r0 - r1) / len : 0, big = Math.max(...profile.map((p) => p[0]));
      const c0 = o.tint === undefined ? TINT.white : typeof o.tint === 'number' ? o.tint : o.tint[i - 1], c1 = o.tint === undefined ? TINT.white : typeof o.tint === 'number' ? o.tint : o.tint[i];
      for (let j = 0; j < seg; j++) {
        const a = from + (j / seg) * sweep, b = from + ((j + 1) / seg) * sweep, m = (a + b) / 2;
        const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const na: V3 = o.flat ? [Math.cos(m) * nr, ny, Math.sin(m) * nr] : [ca * nr, ny, sa * nr], nb: V3 = o.flat ? na : [cb * nr, ny, sb * nr];
        const P: V3[] = [], N: V3[] = [], S: P2[] = [], C: Colour[] = [];
        const add = (c: number, s: number, r: number, h: number, n: V3, ang: number, v: number, col: Colour) => { P.push([x + c * r * sx, y + h, z + s * r * sz]); N.push(n); S.push([ang * big * k, v * k]); C.push(col); };
        // angles grow from +x toward +z, which is clockwise seen from above
        if (r0 > 1e-4) add(cb, sb, r0, h0, nb, b, run, c0);
        add(ca, sa, r0, h0, na, a, run, c0);
        if (r1 > 1e-4) add(ca, sa, r1, h1, na, a, run + len, c1);
        add(cb, sb, r1, h1, nb, b, run + len, c1);
        if (P.length > 2) this.face(mat, P, C, S, N);
      }
      run += len;
    }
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
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n], s0 = o + (i * w * k) / 2, s1 = s0 + w * k;
      const nn = round ? [p, q].map((e) => { const l = Math.hypot(e[0], e[1]); return [(r[0] * e[0] + t[0] * e[1]) / l, (r[1] * e[0] + t[1] * e[1]) / l, (r[2] * e[0] + t[2] * e[1]) / l] as V3; }) : undefined;
      this.face(mat, [pt(b, p), pt(b, q), pt(a, q), pt(a, p)], tint, [[s0, 0], [s1, 0], [s1, len * k], [s0, len * k]], nn && [nn[0], nn[1], nn[1], nn[0]]);
    }
    this.face(mat, ring.map((q) => pt(b, q)).reverse(), tint); this.face(mat, ring.map((q) => pt(a, q)), tint);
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
      const first = b.n;
      for (const p of all) { const q: V3 = [x + p.x, y + p.y, zz], [s, tt] = this.st(mat, q, n); this.put(b, q[0], q[1], q[2], 0, 0, side, s, tt, col(p.y)); }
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
    this.card('fittings', FITTINGS[id], FITTINGS_SIZE, [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], o.tint ?? TINT.white);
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
  /** Turn every buffer into a mesh. Call once, after everything is laid. */
  finish() {
    for (const [key, b] of this.buffers) {
      if (!b.k) continue;
      const mat = key.slice(0, key.indexOf('|')) as Mat, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.n * 3), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(b.uv.slice(0, b.n * 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(b.col.slice(0, b.n * 3), 3, true));
      g.setIndex(new THREE.BufferAttribute(b.n < 65536 ? new Uint16Array(b.idx.subarray(0, b.k)) : b.idx.slice(0, b.k), 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.mats[mat]);
      mesh.name = 'port ' + key;
      mesh.castShadow = mat !== 'glow' && mat !== 'water' && mat !== 'fittings';
      mesh.receiveShadow = mat !== 'glow';
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      this.built.push(mesh);
    }
    this.buffers.clear();
    return this.built;
  }
  /** Another yard on the same ground, sharing this one's materials: a village down the coast. */
  static beside(from: Mason, name: string): Mason {
    const m = Object.create(Mason.prototype) as Mason, f: Frame = { u: 0, v: 0, y: 0, c: 1, s: 0, yaw: 0 };
    Object.assign(m, { root: new THREE.Group(), mats: from.mats, colliders: [], glows: [], buffers: new Map(), stack: [f], f, owned: [], built: [], models: [] });
    m.root.name = name;
    m.root.position.copy(from.root.position);
    m.root.updateMatrixWorld(true);
    return m;
  }
  /** Build something that moves (a ship, a cart) with this yard's materials, about its own origin: a free group of merged meshes. */
  static model(from: Mason, name: string, fn: (m: Mason) => void): THREE.Group {
    const m = Object.create(Mason.prototype) as Mason, half = CHUNK / 2, f: Frame = { u: half, v: half, y: 0, c: 1, s: 0, yaw: 0 };
    Object.assign(m, { root: new THREE.Group(), mats: from.mats, colliders: [], glows: [], buffers: new Map(), stack: [f], f, owned: [], built: [] });
    fn(m);
    for (const mesh of m.finish()) { mesh.geometry.translate(-half, 0, -half); from.models.push(mesh.geometry); }
    m.root.name = name;
    return m.root as THREE.Group;
  }
  private models: THREE.BufferGeometry[] = [];
  get triangles() { return this.built.reduce((n, m) => n + m.geometry.index!.count / 3, 0); }
  /** Lamps and windows warm up at dusk. */
  update(night: number) {
    this.mats.glow.emissiveIntensity = 0.7 + night * 3;
    this.mats.fittings.emissiveIntensity = 0.12 + night * 1.5;
  }
  dispose() {
    for (const c of this.colliders) if (physics.world.getCollider(c.handle)) physics.removeStatic(c);
    for (const m of this.built) m.geometry.dispose();
    for (const g of this.models) g.dispose();
    for (const o of this.owned) o.dispose();
    this.root.removeFromParent();
  }
}
