import * as THREE from 'three';
import type { Lamp, Panel, Portal, RoomPlan } from './bake';
import { adopt, grainOf, meanOf, metresOf, surface } from './stuff';
import { propShape, propSize, propsReady, type PropName } from './props';

// The room builder. Everything a room is made of goes through here: walls with
// real openings, hewn beams, turned legs, furnishings from the prop file. It is
// gathered by material, so a whole room is a dozen draws, and the same calls
// tell the light solver (rooms/bake.ts) what stands where.
//
// Room coordinates: x across, y up, z from the back wall (-) to the front door (+).

type V3 = [number, number, number];
export type Surf = string | THREE.Material;
export interface Look {
  tint?: THREE.ColorRepresentation;
  /** 1 = as the surface is; lower is more polished */
  rough?: number;
  metal?: number;
  /** gives off its own light (coals, glass, flame) */
  glow?: number;
  /** textures this much larger */
  scale?: number;
  /** darker than its surroundings by nature (the inside of a shelf) */
  shade?: number;
  /** false: the light solver need not know about it */
  solid?: boolean;
  /** chamfer (m); 0 for a sharp box */
  edge?: number;
}
export interface Hole {
  /** along the wall (room x or z of its middle), width, bottom, top; `arch`: how much of the top is a round arch */
  at: number; w: number; y0: number; y1: number; arch?: number;
  /** no sky behind it (a door) */
  dark?: boolean;
  clear?: number;
}
export interface Flame { x: number; y: number; z: number; size: number; kind: number }
export interface Placed { name: PropName; m: THREE.Matrix4; tint: THREE.Color; rough: number; glow: number }

const TEXEL = 0.19;
const col = new THREE.Color();
/** Wood, stone and plaster have their own colour: a tint only leans on it. Paint and cloth are the tint. */
const tinted = (s: string) => s !== 'plain' && s !== 'water' && s !== 'cloth' && s !== 'linen' && s !== 'damask';
const fract = (v: number) => v - Math.floor(v);
const soften = (c: THREE.Color) => c.setRGB(Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b));


/** A growing pile of vertices in one material. */
class Heap {
  n = 0;
  ni = 0;
  pos = new Float32Array(3 * 1024);
  nor = new Int8Array(4 * 1024);
  uv = new Float32Array(2 * 1024);
  tint = new Uint8Array(4 * 1024);
  look = new Uint8Array(4 * 1024);
  /** which lightmap panel (-1: none), and where on it */
  panel = new Int16Array(1024);
  on = new Float32Array(2 * 1024);
  idx = new Uint32Array(3 * 1024);
  r = 128; g = 128; b = 128; metal = 0; rough = 128; glow = 0; ao = 255;
  constructor(readonly mat: THREE.Material, readonly shadow: boolean) {}
  private grow() {
    const wide = <T extends Float32Array | Int8Array | Uint8Array | Int16Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a as never);
      return b;
    };
    this.pos = wide(this.pos); this.nor = wide(this.nor); this.uv = wide(this.uv); this.tint = wide(this.tint); this.look = wide(this.look); this.panel = wide(this.panel); this.on = wide(this.on);
  }
  soft = false;
  /** no two pieces of timber quite the same colour */
  wood = false;
  set(l: Look) {
    col.set(l.tint ?? 0xffffff);
    if (this.soft) { soften(col); if (this.wood) { const l = 0.78 + 0.44 * fract((this.n + 1) * 0.0137 + this.n * 0.618), w = 0.95 + 0.1 * fract(this.n * 0.377); col.setRGB(Math.min(1, col.r * l), Math.min(1, col.g * l * w), Math.min(1, col.b * l * w)); } }
    const c = (v: number) => Math.min(255, Math.max(0, Math.round(v * 127.5)));
    this.r = c(col.r); this.g = c(col.g); this.b = c(col.b);
    this.metal = Math.round((l.metal ?? 0) * 255);
    this.rough = c(l.rough ?? 1);
    this.glow = Math.min(255, Math.round(((l.glow ?? 0) / 24) * 255));
    this.ao = Math.min(255, Math.round((l.shade ?? 1) * 255));
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, panel = -1, a = 0, b = 0) {
    if ((this.n + 1) * 3 > this.pos.length) this.grow();
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nor[i * 4] = Math.round(nx * 127); this.nor[i * 4 + 1] = Math.round(ny * 127); this.nor[i * 4 + 2] = Math.round(nz * 127);
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.tint[i * 4] = this.r; this.tint[i * 4 + 1] = this.g; this.tint[i * 4 + 2] = this.b; this.tint[i * 4 + 3] = 255;
    this.look[i * 4] = this.metal; this.look[i * 4 + 1] = this.rough; this.look[i * 4 + 2] = this.glow; this.look[i * 4 + 3] = this.ao;
    this.panel[i] = panel;
    this.on[i * 2] = a; this.on[i * 2 + 1] = b;
    return i;
  }
  tri(a: number, b: number, c: number) {
    if (this.ni + 3 > this.idx.length) { const w = new Uint32Array(this.idx.length * 2); w.set(this.idx); this.idx = w; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), P = new THREE.Vector3();
const AXES: [number, number, number][] = [[2, 1, 0], [2, 1, 0], [0, 2, 1], [0, 2, 1], [0, 1, 2], [0, 1, 2]]; // u, v and normal axis of each face

export class RoomKit {
  readonly heaps = new Map<string, Heap>();
  readonly panels: (Panel & { hidden?: boolean })[] = [];
  readonly portals: (Portal & { arch: number; bars: V3; view: number })[] = [];
  readonly lamps: Lamp[] = [];
  readonly flames: Flame[] = [];
  readonly placed: Placed[] = [];
  private boxes: number[] = [];
  private boxFaces: number[] = [];
  private boxAlbedo: number[] = [];
  private frame = new THREE.Matrix4();
  private frames: THREE.Matrix4[] = [];
  private m = new THREE.Matrix4();
  private e = new THREE.Euler();

  private seed: number;
  /** what the light solver was told is in the room: its extent */
  readonly lo = new THREE.Vector3(1e9, 1e9, 1e9);
  readonly hi = new THREE.Vector3(-1e9, -1e9, -1e9);

  /** `mark` drops a named point in the room's group for each furnishing (merged geometry has no object of its own). */
  constructor(readonly name: string, seed: number, private mark: (name: string, at: THREE.Vector3) => void) {
    this.seed = (seed * 9301 + 49297) >>> 0;
  }
  rnd() {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let t = this.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  pick<T>(a: readonly T[]) { return a[Math.floor(this.rnd() * a.length)]; }

  // ---- frames: build a table once, place it anywhere -----------------------------------
  /** Everything built inside `fn` stands at x, z, turned by ry (and raised by y). */
  at(x: number, z: number, ry: number, fn: () => void, y = 0, tilt = 0) {
    this.frames.push(this.frame);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, tilt)).setPosition(x, y, z);
    this.frame = this.frame.clone().multiply(m);
    fn();
    this.frame = this.frames.pop()!;
  }
  /** Where a point of the current frame is in the room. */
  here(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.frame); }
  private place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.m.makeRotationFromEuler(this.e.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    return this.m.premultiply(this.frame);
  }
  note(name: string, x: number, y: number, z: number) { this.mark(name, this.here(x, y, z)); }

  heap(surf: Surf, look: Look = {}, still = true): Heap {
    let mat: THREE.Material, key: string;
    if (typeof surf === 'string') { mat = surface(surf); key = surf; } else {
      const s = surf as THREE.MeshStandardMaterial;
      if ((s as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        look = { ...look, tint: look.tint ?? s.color, glow: look.glow ?? 1 };
        mat = surface((key = 'plain'));
      } else if (s.customProgramCacheKey?.().includes('aLook') || s.name.startsWith('room ')) { mat = s; key = s.uuid; } else if (!s.map) {
        look = { ...look, tint: look.tint ?? (s.emissiveIntensity > 0 && s.emissive?.getHex() ? s.emissive : s.color), rough: look.rough ?? s.roughness, metal: look.metal ?? s.metalness, glow: look.glow ?? (s.emissive?.getHex() ? s.emissiveIntensity : 0) };
        mat = surface((key = 'plain'));
      } else {
        look = { ...look, tint: look.tint ?? s.color };
        mat = adopt(s);
        key = s.uuid;
      }
    }
    const k = still ? key : `${key} light`;
    let h = this.heaps.get(k);
    if (!h) { this.heaps.set(k, (h = new Heap(mat, still))); h.soft = typeof surf === 'string' && tinted(surf); h.wood = surf === 'joinery' || surf === 'boards'; }
    h.set(look);
    return h;
  }
  private albedo(surf: Surf, look: Look): V3 {
    let base = [0.45, 0.4, 0.34];
    if (typeof surf === 'string') base = surf === 'plain' || surf === 'cloth' ? [0.9, 0.9, 0.9] : meanOf(surf);
    else if (!(surf as THREE.MeshStandardMaterial).map) base = (surf as THREE.MeshStandardMaterial).color?.toArray() ?? base;
    col.set(look.tint ?? 0xffffff);
    if (typeof surf === 'string' && tinted(surf)) soften(col);
    if (typeof surf !== 'string' && (surf as THREE.MeshStandardMaterial).map && look.tint === undefined) col.copy((surf as THREE.MeshStandardMaterial).color);
    const c = (v: number) => Math.min(0.82, Math.max(0.02, v));
    return [c(base[0] * col.r), c(base[1] * col.g), c(base[2] * col.b)];
  }

  // ---- boxes ---------------------------------------------------------------------------
  /** Tell the light solver about a box without drawing one. */
  block(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, albedo: V3 = [0.25, 0.2, 0.15]) {
    this.blockAt(this.place(x, y, z, 0, ry, 0), w, h, d, albedo, [-1, -1, -1, -1, -1, -1]);
  }
  private blockAt(m: THREE.Matrix4, w: number, h: number, d: number, albedo: V3, faces: number[]) {
    m.extractBasis(X, Y, Z);
    O.setFromMatrixPosition(m);
    this.boxes.push(O.x, O.y, O.z, w / 2, h / 2, d / 2, X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z);
    this.boxFaces.push(...faces);
    this.boxAlbedo.push(...albedo);
  }
  /** A box: chamfered timber by default, with the grain along its length. */
  box(surf: Surf, w: number, h: number, d: number, x: number, y: number, z: number, look: Look = {}, rx = 0, ry = 0, rz = 0) {
    this.boxAt(surf, this.place(x, y, z, rx, ry, rz), w, h, d, look);
  }
  private boxAt(surf: Surf, m: THREE.Matrix4, w: number, h: number, d: number, look: Look, shared?: (number | null)[], faces = 63) {
    const S: V3 = [w, h, d], small = Math.min(w, h, d), name = typeof surf === 'string' ? surf : '';
    const edge = shared ? 0 : Math.min(look.edge ?? Math.min(0.012, small * 0.2), small * 0.45);
    const heap = this.heap(surf, look), metres = (name ? metresOf(name) : 1.5) * (look.scale ?? 1), grain = name ? grainOf(name) : undefined;
    const albedo = this.albedo(surf, look), loose = !!grain && !shared;
    const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const ou = loose ? this.rnd() : 0, ov = loose ? this.rnd() : 0;
    m.extractBasis(X, Y, Z);
    O.setFromMatrixPosition(m);
    const B = [X.clone(), Y.clone(), Z.clone()], C = O.clone(), panels: number[] = [], corners: number[][] = [];
    for (let f = 0; f < 6; f++) {
      const [ua, va, na] = AXES[f], s = f & 1 ? 1 : -1, area = S[ua] * S[va];
      let panel = -1, given = shared?.[f];
      if (given === undefined) given = null;
      if (given !== null) panel = given;
      else if ((faces >> f) & 1 && area > 0.45 && Math.min(S[ua], S[va]) > 0.28 && look.solid !== false) {
        const n = B[na].clone().multiplyScalar(s), o = C.clone().addScaledVector(n, S[na] / 2).addScaledVector(B[ua], -S[ua] / 2).addScaledVector(B[va], -S[va] / 2);
        // (what faces the floor from a hand's breadth is never seen)
        if (!(n.y < -0.9 && o.y < 0.2)) panel = this.panel(o, B[ua], B[va], n, S[ua], S[va], albedo);
      }
      panels.push(panel);
      if (!((faces >> f) & 1)) { corners.push([]); continue; }
      const ids: number[] = [], nx = B[na].x * s, ny = B[na].y * s, nz = B[na].z * s, pan = panel >= 0 ? this.panels[panel] : null;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const pu = a * (S[ua] / 2 - edge), pv = b * (S[va] / 2 - edge);
        P.copy(C).addScaledVector(B[ua], pu).addScaledVector(B[va], pv).addScaledVector(B[na], (s * S[na]) / 2);
        let u: number, v: number;
        if (loose) {
          // Grain runs the long way.
          const along = va === long ? pv : pu, across = va === long ? pu : pv;
          u = along / metres + ou; v = across / metres + ov + f * 0.37;
          if (grain === 'v') { const t = u; u = v; v = t; }
        } else {
          u = P.dot(B[ua]) / metres; v = P.dot(B[va]) / metres;
          if (grain === 'v' && long === ua) { const t = u; u = v; v = t; }
        }
        let la = 0, lb = 0;
        if (pan) { la = ((P.x - pan.o[0]) * pan.u[0] + (P.y - pan.o[1]) * pan.u[1] + (P.z - pan.o[2]) * pan.u[2]) / pan.w; lb = ((P.x - pan.o[0]) * pan.v[0] + (P.y - pan.o[1]) * pan.v[1] + (P.z - pan.o[2]) * pan.v[2]) / pan.h; }
        ids.push(heap.vert(P.x, P.y, P.z, nx, ny, nz, u, v, panel, la, lb));
      }
      // (u x v is the normal for some faces and against it for others)
      const flip = f === 1 || f === 3 || f === 4;
      if (flip) heap.quad(ids[0], ids[3], ids[2], ids[1]); else heap.quad(ids[0], ids[1], ids[2], ids[3]);
      corners.push(ids);
    }
    if (edge > 0.0005 && faces === 63) this.chamfer(heap, corners);
    if (look.solid !== false && small > 0.03 && w * h * d > 0.0015 && Math.max(w, h, d) > 0.3) this.blockAt(m, w, h, d, albedo, panels);
  }
  /** Join the six inset faces of a box: twelve edges and eight corners, sharing their corners so the light rolls over. */
  private chamfer(h: Heap, c: number[][]) {
    // face corner index for signs (a, b): (-,-)0 (+,-)1 (+,+)2 (-,+)3
    const at = (f: number, sx: number, sy: number, sz: number) => {
      const s = [sx, sy, sz], a = s[AXES[f][0]], b = s[AXES[f][1]];
      return c[f][a < 0 ? (b < 0 ? 0 : 3) : b < 0 ? 1 : 2];
    };
    const fx = (s: number) => (s < 0 ? 0 : 1), fy = (s: number) => (s < 0 ? 2 : 3), fz = (s: number) => (s < 0 ? 4 : 5);
    const face = (ids: number[], nx: number, ny: number, nz: number) => {
      const p = h.pos, a = ids[0] * 3, b = ids[1] * 3, d = ids[2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
      const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
      if (wx * nx + wy * ny + wz * nz < 0) ids.reverse();
      if (ids.length === 4) h.quad(ids[0], ids[1], ids[2], ids[3]); else h.tri(ids[0], ids[1], ids[2]);
    };
    const N = h.nor, sum = (a: number, b: number): V3 => [N[a * 4] + N[b * 4], N[a * 4 + 1] + N[b * 4 + 1], N[a * 4 + 2] + N[b * 4 + 2]];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      face([at(fx(a), a, b, -1), at(fy(b), a, b, -1), at(fy(b), a, b, 1), at(fx(a), a, b, 1)], ...sum(at(fx(a), a, b, 1), at(fy(b), a, b, 1)));
      face([at(fx(a), a, -1, b), at(fz(b), a, -1, b), at(fz(b), a, 1, b), at(fx(a), a, 1, b)], ...sum(at(fx(a), a, 1, b), at(fz(b), a, 1, b)));
      face([at(fy(a), -1, a, b), at(fz(b), -1, a, b), at(fz(b), 1, a, b), at(fy(a), 1, a, b)], ...sum(at(fy(a), 1, a, b), at(fz(b), 1, a, b)));
      for (const d of [-1, 1]) {
        const t = [at(fx(a), a, b, d), at(fy(b), a, b, d), at(fz(d), a, b, d)], s = sum(t[0], t[1]);
        face(t, s[0] + N[t[2] * 4], s[1] + N[t[2] * 4 + 1], s[2] + N[t[2] * 4 + 2]);
      }
    }
  }
  private panel(o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3, w: number, h: number, albedo: V3) {
    this.panels.push({ o: o.toArray() as V3, u: u.toArray() as V3, v: v.toArray() as V3, n: n.toArray() as V3, w, h, nu: 0, nv: 0, x: 0, y: 0, albedo });
    return this.panels.length - 1;
  }

  // ---- walls, floors and roofs: slabs with openings in them -------------------------------
  /**
   * A flat slab: `o` is a corner of its inner face, `u` and `v` its edges, the
   * room on the side u x v points to. Openings are given along u and v.
   */
  slab(surf: Surf, o: V3, u: V3, v: V3, w: number, h: number, thick: number, look: Look = {}, holes: { a0: number; a1: number; b0: number; b1: number }[] = []) {
    const U = new THREE.Vector3(...u), V = new THREE.Vector3(...v), N = new THREE.Vector3().crossVectors(U, V), C = new THREE.Vector3(...o);
    const panel = this.panel(C, U, V, N, w, h, this.albedo(surf, look));
    const piece = (a0: number, a1: number, b0: number, b1: number) => {
      if (a1 - a0 < 0.004 || b1 - b0 < 0.004) return;
      const c = C.clone().addScaledVector(U, (a0 + a1) / 2).addScaledVector(V, (b0 + b1) / 2).addScaledVector(N, -thick / 2);
      const m = new THREE.Matrix4().makeBasis(U, V, N).setPosition(c);
      this.boxAt(surf, m, a1 - a0, b1 - b0, thick, look, [-1, -1, -1, -1, -1, panel]);
      for (const p of [[a0, b0], [a1, b1]]) {
        P.copy(C).addScaledVector(U, p[0]).addScaledVector(V, p[1]);
        this.lo.min(P); this.hi.max(P);
      }
    };
    const cuts = [0, w, ...holes.flatMap((q) => [q.a0, q.a1])].map((q) => Math.min(w, Math.max(0, q))).sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a0 = cuts[i], a1 = cuts[i + 1], mid = (a0 + a1) / 2;
      if (a1 - a0 < 0.004) continue;
      let b = 0;
      for (const q of holes.filter((q) => q.a0 < mid && q.a1 > mid).sort((x, y) => x.b0 - y.b0)) { piece(a0, a1, b, q.b0); b = q.b1; }
      piece(a0, a1, b, h);
    }
  }
  /**
   * An upright wall. side: 'w' (-x), 'e' (+x), 'n' (back, -z) or 's' (front, +z);
   * `at` is where its inner face stands. Openings let the sky in.
   */
  wall(surf: Surf, side: 'w' | 'e' | 'n' | 's', at: number, from: number, to: number, y0: number, y1: number, thick: number, holes: Hole[] = [], look: Look = {}) {
    const len = to - from;
    const u: V3 = side === 'w' ? [0, 0, -1] : side === 'e' ? [0, 0, 1] : side === 'n' ? [1, 0, 0] : [-1, 0, 0];
    const back = side === 'w' || side === 's'; // u runs against the room's axis
    const o: V3 = side === 'w' || side === 'e' ? [at, y0, back ? to : from] : [back ? to : from, y0, at];
    const n: V3 = [side === 'w' ? 1 : side === 'e' ? -1 : 0, 0, side === 'n' ? 1 : side === 's' ? -1 : 0];
    this.slab(surf, o, u, [0, 1, 0], len, y1 - y0, thick, look, holes.map((q) => {
      const c = back ? to - q.at : q.at - from;
      return { a0: c - q.w / 2, a1: c + q.w / 2, b0: q.y0 - y0, b1: q.y1 - y0 };
    }));
    for (const q of holes) {
      const c: V3 = side === 'w' || side === 'e' ? [at - (n[0] * thick) / 2, (q.y0 + q.y1) / 2, q.at] : [q.at, (q.y0 + q.y1) / 2, at - (n[2] * thick) / 2];
      if (q.arch) this.spandrels(surf, look, side, at, q, thick, u, n);
      if (!q.dark) this.portals.push({ c, u, v: [0, 1, 0], n, hw: q.w / 2, hh: (q.y1 - q.y0) / 2, clear: (q.clear ?? 0.78) * (q.arch ? 1 - 0.215 * Math.min(1, q.arch / (q.y1 - q.y0)) : 1), arch: q.arch ?? 0, bars: [0, 0, 0], view: 0 });
    }
  }
  /** The two corners over a round-headed opening, and the curved underside. */
  private spandrels(surf: Surf, look: Look, side: string, at: number, q: Hole, thick: number, u: V3, n: V3) {
    const h = this.heap(surf, look), seg = 14, r = q.w / 2, rise = q.arch!, spring = q.y1 - rise, m = typeof surf === 'string' ? metresOf(surf) : 1.5;
    const X0 = side === 'w' || side === 'e' ? 0 : q.at, Z0 = side === 'w' || side === 'e' ? q.at : 0;
    const put = (a: number, y: number, deep: number, nn: V3) => {
      const px = (side === 'w' || side === 'e' ? at : 0) + X0 + u[0] * a - n[0] * deep, pz = (side === 'n' || side === 's' ? at : 0) + Z0 + u[2] * a - n[2] * deep;
      return h.vert(px, y, pz, nn[0], nn[1], nn[2], (px * u[0] + pz * u[2] + deep) / m, y / m);
    };
    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * Math.PI, t1 = ((i + 1) / seg) * Math.PI, a0 = -Math.cos(t0) * r, a1 = -Math.cos(t1) * r, y0 = spring + Math.sin(t0) * rise, y1 = spring + Math.sin(t1) * rise;
      const back: V3 = [-n[0], 0, -n[2]];
      h.quad(put(a0, y0, 0, n), put(a1, y1, 0, n), put(a1, q.y1, 0, n), put(a0, q.y1, 0, n));
      h.quad(put(a1, y1, thick, back), put(a0, y0, thick, back), put(a0, q.y1, thick, back), put(a1, q.y1, thick, back));
      const nn = (t: number): V3 => { const l = Math.hypot(Math.cos(t) * rise, Math.sin(t) * r), c = (Math.cos(t) * rise) / l; return [u[0] * c, (-Math.sin(t) * r) / l, u[2] * c]; };
      h.quad(put(a0, y0, thick, nn(t0)), put(a1, y1, thick, nn(t1)), put(a1, y1, 0, nn(t1)), put(a0, y0, 0, nn(t0)));
    }
  }

  // ---- round and shaped things --------------------------------------------------------------
  /** Something turned on a lathe: [radius, height] pairs from the bottom up. */
  lathe(surf: Surf, profile: [number, number][], x: number, y: number, z: number, look: Look = {}, seg = 14, rx = 0, ry = 0, rz = 0) {
    const h = this.heap(surf, look), m = this.place(x, y, z, rx, ry, rz).clone(), k = (typeof surf === 'string' ? metresOf(surf) : 1.5) * (look.scale ?? 1), grain = typeof surf === 'string' ? grainOf(surf) : undefined;
    const nm = new THREE.Matrix3().setFromMatrix4(m), o = this.rnd(), rows: number[][] = [];
    let run = 0;
    // Each ring twice where the profile turns sharply, so edges stay crisp.
    const segs = profile.slice(1).map((p, i) => { const q = profile[i], dr = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dr, dy) || 1; return { n: [dy / l, -dr / l] as [number, number], l }; });
    const ring = (r: number, yy: number, n: [number, number], v: number) => {
      const row: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        P.set(c * r, yy, s * r).applyMatrix4(m);
        O.set(c * n[0], n[1], s * n[0]).applyMatrix3(nm).normalize();
        const around = ((i / seg) * Math.PI * 2 * Math.max(r, 0.04)) / k + o, up = v / k + o;
        row.push(h.vert(P.x, P.y, P.z, O.x, O.y, O.z, grain === 'u' ? up : around, grain === 'u' ? around : up));
      }
      rows.push(row);
      return row;
    };
    for (let i = 0; i < segs.length; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], g = segs[i];
      const mix = (a: { n: [number, number] } | undefined): [number, number] => {
        if (!a || a.n[0] * g.n[0] + a.n[1] * g.n[1] < 0.6) return g.n;
        const x = a.n[0] + g.n[0], y2 = a.n[1] + g.n[1], l = Math.hypot(x, y2);
        return [x / l, y2 / l];
      };
      const A = ring(r0, y0, mix(segs[i - 1]), run), B = ring(r1, y1, mix(segs[i + 1]), run + g.l);
      run += g.l;
      for (let j = 0; j < seg; j++) {
        if (r1 > 1e-4) h.tri(A[j], B[j], B[j + 1]);
        if (r0 > 1e-4) h.tri(A[j], B[j + 1], A[j + 1]);
      }
    }
    const big = Math.max(...profile.map((p) => p[0])), top = profile[profile.length - 1][1], bot = profile[0][1];
    if (big > 0.14 && top - bot > 0.25 && look.solid !== false) this.blockAt(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, (top + bot) / 2, 0)), big * 1.6, top - bot, big * 1.6, this.albedo(surf, look), [-1, -1, -1, -1, -1, -1]);
  }
  cyl(surf: Surf, r: number, h: number, x: number, y: number, z: number, look: Look = {}, seg = 12, rx = 0, ry = 0, rz = 0) {
    const e = Math.min(0.01, r * 0.25);
    this.lathe(surf, [[0, -h / 2], [r - e, -h / 2], [r, -h / 2 + e], [r, h / 2 - e], [r - e, h / 2], [0, h / 2]], x, y, z, look, seg, rx, ry, rz);
  }
  /** A rope, chain or pipe through points. */
  cord(surf: Surf, pts: V3[], r: number, look: Look = {}, seg = 5) {
    const h = this.heap(surf, look), ps = pts.map((p) => new THREE.Vector3(...p).applyMatrix4(this.frame)), k = typeof surf === 'string' ? metresOf(surf) : 1.5;
    let prev: number[] | null = null, run = 0;
    const side = new THREE.Vector3(0.31, 0.7, 0.64);
    ps.forEach((p, i) => {
      const d = (ps[i + 1] ?? p).clone().sub(ps[i - 1] ?? p).normalize(), a = new THREE.Vector3().crossVectors(d, side).normalize(), b = new THREE.Vector3().crossVectors(d, a);
      if (i) run += p.distanceTo(ps[i - 1]);
      const row: number[] = [];
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s;
        row.push(h.vert(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz, run / k, (j / seg) * 0.2));
      }
      if (prev) for (let j = 0; j < seg; j++) h.quad(prev[j], prev[j + 1], row[j + 1], row[j]);
      prev = row;
    });
  }
  /** Two points with a rope hung between them. */
  swag(surf: Surf, a: V3, b: V3, sag: number, r: number, look: Look = {}) {
    const pts: V3[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    this.cord(surf, pts, r, look);
  }
  /** A hewn beam between two points: squared with an adze, so never quite straight or flat. */
  beam(surf: Surf, a: V3, b: V3, w: number, h: number, look: Look = {}, rough = 0.012) {
    const heap = this.heap(surf, look), A = new THREE.Vector3(...a).applyMatrix4(this.frame), B = new THREE.Vector3(...b).applyMatrix4(this.frame), d = B.clone().sub(A), len = d.length();
    d.normalize();
    const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), sx = new THREE.Vector3().crossVectors(d, up).normalize(), sy = new THREE.Vector3().crossVectors(sx, d);
    const n = Math.max(2, Math.round(len / 0.42)), k = typeof surf === 'string' ? metresOf(surf) : 1.5, grain = typeof surf === 'string' ? grainOf(surf) : 'u', off = this.rnd(), c = Math.min(w, h) * 0.14;
    // Eight points round it: a square with its corners taken off.
    const ring: [number, number][] = [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
    const faces: [number, number][] = [[0, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7]];
    const jig = Array.from({ length: n + 1 }, () => ring.map(() => (this.rnd() - 0.5) * 2 * rough)), girth = 2 * (w + h);
    for (let f = 0; f < 8; f++) {
      const g = (f + 1) % 8, [nx, ny] = faces[f];
      let p0 = 0, p1 = 0;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * len, tilt = (this.rnd() - 0.5) * rough * 9;
        const mk = (q: number, v: number) => {
          const [x, y] = ring[q], j = jig[i][q];
          P.copy(A).addScaledVector(d, t).addScaledVector(sx, x * (1 + j / w)).addScaledVector(sy, y * (1 + j / h) + j * 0.5);
          O.copy(sx).multiplyScalar(nx).addScaledVector(sy, ny).addScaledVector(d, tilt).normalize();
          const al = t / k + off, ac = (v * girth) / k + off;
          return heap.vert(P.x, P.y, P.z, O.x, O.y, O.z, grain === 'v' ? ac : al, grain === 'v' ? al : ac);
        };
        const q0 = mk(f, f / 8), q1 = mk(g, (f + 0.9) / 8);
        if (i) heap.quad(p0, q0, q1, p1);
        p0 = q0; p1 = q1;
      }
    }
    if (look.solid !== false && Math.min(w, h) > 0.09) {
      const m = new THREE.Matrix4().makeBasis(sx, sy, d.clone().negate()).setPosition(A.clone().add(B).multiplyScalar(0.5));
      this.blockAt(m, w, h, len, this.albedo(surf, look), [-1, -1, -1, -1, -1, -1]);
    }
  }
  /** A grid of points as a sheet (cloth, sails, vaults): `f(a, b)` with both from 0 to 1. */
  sheet(surf: Surf, na: number, nb: number, f: (a: number, b: number) => V3, look: Look = {}, size: [number, number] = [1, 1], flip = false, still = true) {
    const h = this.heap(surf, look, still), k = (typeof surf === 'string' ? metresOf(surf) : 1.5) * (look.scale ?? 1), ids: number[] = [], pts: THREE.Vector3[] = [];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) pts.push(new THREE.Vector3(...f(i / na, j / nb)).applyMatrix4(this.frame));
    const g = (i: number, j: number) => pts[Math.min(nb, Math.max(0, j)) * (na + 1) + Math.min(na, Math.max(0, i))];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      X.subVectors(g(i + 1, j), g(i - 1, j)); Y.subVectors(g(i, j + 1), g(i, j - 1));
      Z.crossVectors(X, Y).normalize();
      if (flip) Z.negate();
      const p = g(i, j);
      ids.push(h.vert(p.x, p.y, p.z, Z.x, Z.y, Z.z, ((i / na) * size[0]) / k, ((j / nb) * size[1]) / k));
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const a = j * (na + 1) + i, b = a + 1, c = b + na + 1, d = a + na + 1;
      if (flip) h.quad(ids[a], ids[d], ids[c], ids[b]); else h.quad(ids[a], ids[b], ids[c], ids[d]);
    }
  }
  /** A flat picture: `cell` is its place [u0, v0, u1, v1] on the picture. Lies on the floor or table, or hangs with rx. */
  picture(surf: Surf, cell: [number, number, number, number], w: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, look: Look = {}) {
    const heap = this.heap(surf, look, false), m = this.place(x, y, z, rx, ry, rz);
    m.extractBasis(X, Y, Z);
    const n = Z.clone(), ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      P.set((a * w) / 2, (b * h) / 2, 0).applyMatrix4(m);
      return heap.vert(P.x, P.y, P.z, n.x, n.y, n.z, a < 0 ? cell[0] : cell[2], b < 0 ? cell[1] : cell[3]);
    });
    heap.quad(ids[0], ids[1], ids[2], ids[3]);
  }

  // ---- furnishings from the prop file ----------------------------------------------------------
  /**
   * Stand a scanned object at x, y, z. `s` scales it (one number, or along each
   * axis); `full` tells the light solver it fills its box; `top` that it is a table.
   */
  prop(name: PropName, x: number, y: number, z: number, ry = 0, o: { s?: number | V3; tint?: THREE.ColorRepresentation; rough?: number; rx?: number; rz?: number; full?: boolean; top?: boolean } = {}) {
    const s: V3 = typeof o.s === 'number' ? [o.s, o.s, o.s] : (o.s ?? [1, 1, 1]), size = propSize(name);
    const m = this.place(x, y, z, o.rx ?? 0, ry, o.rz ?? 0).clone();
    m.scale(P.set(...s));
    this.placed.push({ name, m, tint: new THREE.Color(o.tint ?? 0xffffff), rough: o.rough ?? 1, glow: 0 });
    const w = size[0] * s[0], h = size[1] * s[1], d = size[2] * s[2];
    if (o.full) this.block(w * 0.92, h * 0.98, d * 0.92, x, y + h / 2, z, ry);
    if (o.top) this.block(w, h * 0.08, d, x, y + h * 0.95, z, ry);
    if (Math.max(w, h, d) > 0.3) this.note(name, x, y, z);
    return { w, h, d };
  }

  // ---- light ------------------------------------------------------------------------------------
  /** A lamp's light: power in the units of the sun (a candle about 1, a hearth 20 or more). */
  lamp(x: number, y: number, z: number, power: number, colour: THREE.ColorRepresentation = 0xffa552, size = 0.08) {
    const p = this.here(x, y, z);
    col.set(colour);
    const l = 0.3 * col.r + 0.55 * col.g + 0.15 * col.b;
    this.lamps.push({ p: p.toArray() as V3, color: [(col.r / l) * power, (col.g / l) * power, (col.b / l) * power], size });
  }
  /** A drawn flame: kind 0 a candle, 1 a torch, 2 a wood fire, 3 only a glow, 4 a cold blue-green flame. */
  flame(x: number, y: number, z: number, size: number, kind = 0) {
    const p = this.here(x, y, z);
    this.flames.push({ x: p.x, y: p.y, z: p.z, size, kind });
  }

  // ---- done -------------------------------------------------------------------------------------
  /** Fold the placed furnishings in (once the prop file is here). */
  async furnish() {
    await propsReady();
    const n = new THREE.Matrix3();
    for (const p of this.placed) {
      const s = propShape(p.name);
      if (!s) continue;
      const leafy = p.name === 'plant' || p.name === 'fern', h = this.heap(leafy ? 'leaves' : 'props', { tint: p.tint, rough: p.rough });
      n.getNormalMatrix(p.m);
      const base = h.n, count = s.pos.length / 3;
      for (let i = 0; i < count; i++) {
        P.set((s.pos[i * 3] / 65535 - 0.5) * s.size[0], (s.pos[i * 3 + 1] / 65535) * s.size[1], (s.pos[i * 3 + 2] / 65535 - 0.5) * s.size[2]).applyMatrix4(p.m);
        O.set(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).applyMatrix3(n).normalize();
        h.metal = s.met[i];
        h.vert(P.x, P.y, P.z, O.x, O.y, O.z, s.uv[i * 2] / 65535, s.uv[i * 2 + 1] / 65535);
      }
      for (let i = 0; i < s.idx.length; i += 3) h.tri(base + s.idx[i], base + s.idx[i + 1], base + s.idx[i + 2]);
    }
    this.placed.length = 0;
  }

  /** Lay out the lightmap and hand over what the solver needs. */
  plan(rays: number, texels: number): RoomPlan {
    let size = TEXEL, total = 0;
    const count = () => {
      total = 0;
      for (const p of this.panels) {
        p.nu = Math.max(2, Math.min(126, Math.round(p.w / size)));
        p.nv = Math.max(2, Math.min(126, Math.round(p.h / size)));
        total += p.nu * p.nv;
      }
    };
    count();
    while (total > texels) { size *= 1.06; count(); }
    // Rows of panels, tallest first.
    const mw = 256, order = this.panels.map((_, i) => i).sort((a, b) => this.panels[b].nv - this.panels[a].nv);
    let x = 0, y = 0, row = 0;
    for (const i of order) {
      const p = this.panels[i];
      if (x + p.nu + 2 > mw) { x = 0; y += row; row = 0; }
      p.x = x; p.y = y;
      x += p.nu + 2;
      row = Math.max(row, p.nv + 2);
    }
    const mh = Math.max(4, y + row);
    const lo = this.lo.clone().addScalar(0.12), span = this.hi.clone().subScalar(0.12).sub(lo), gap = [0, 1, 2].map((k) => 0) as V3, n = [0, 0, 0] as V3;
    const want = Math.max(0.62, Math.cbrt((span.x * span.y * span.z) / 5200));
    span.toArray().forEach((s, k) => { n[k] = Math.max(2, Math.min(64, Math.round(s / want) + 1)); gap[k] = s / (n[k] - 1); });
    return {
      key: this.name, boxes: new Float32Array(this.boxes), faces: new Int32Array(this.boxFaces), albedo: new Float32Array(this.boxAlbedo),
      panels: this.panels, portals: this.portals.map(({ c, u, v, n: nn, hw, hh, clear }) => ({ c, u, v, n: nn, hw, hh, clear })), lamps: this.lamps,
      mw, mh, lo: lo.toArray() as V3, gap, count: n, rays,
    };
  }
  /** One mesh for each material. */
  meshes(plan: RoomPlan) {
    const out: THREE.Mesh[] = [];
    for (const [key, h] of this.heaps) {
      if (!h.ni) continue;
      const g = new THREE.BufferGeometry(), n = h.n, map = new Uint16Array(n * 2);
      for (let i = 0; i < n; i++) {
        const p = h.panel[i];
        if (p < 0) continue;
        const q = this.panels[p];
        map[i * 2] = Math.round(((q.x + 1 + h.on[i * 2] * q.nu) / plan.mw) * 65535);
        map[i * 2 + 1] = Math.round(((q.y + 1 + h.on[i * 2 + 1] * q.nv) / plan.mh) * 65535);
      }
      g.setAttribute('position', new THREE.BufferAttribute(h.pos.slice(0, n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(h.nor.slice(0, n * 4), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(h.uv.slice(0, n * 2), 2));
      g.setAttribute('aTint', new THREE.BufferAttribute(h.tint.slice(0, n * 4), 4, true));
      g.setAttribute('aLook', new THREE.BufferAttribute(h.look.slice(0, n * 4), 4, true));
      g.setAttribute('aMap', new THREE.BufferAttribute(map, 2, true));
      g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(h.idx.subarray(0, h.ni)) : h.idx.slice(0, h.ni), 1));
      // (the CPU copies are not needed once the card has them)
      const mesh = new THREE.Mesh(g, h.mat);
      mesh.name = `room ${key}`;
      mesh.castShadow = h.shadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      out.push(mesh);
    }
    this.heaps.clear();
    return out;
  }
}
