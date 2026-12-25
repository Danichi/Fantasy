import * as THREE from 'three';
import { darkHeightAt as heightAt } from '../landform';
import { rubble, tower, wall } from './build';
import { Mason, noise3, type Cut, type P3 } from './mason';

// What a city is made of: ramparts that hold a terrace up, the stairs between
// them, round granaries, houses worn down to a few courses, paving.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const ONE = V(1, 1, 1);
export const E = (x: number, y: number, z: number, o: THREE.EulerOrder = 'XYZ') => new THREE.Euler(x, y, z, o);

/** Build in a frame of its own: the stones and what is solid of them are both carried through it.
 * (Tide lines stay world heights.) */
export function framed(m: Mason, at: P3, rot: THREE.Euler | number, build: () => void) {
  const f = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(typeof rot === 'number' ? E(0, rot, 0) : rot), ONE), old = m.frame, n = m.solids.length;
  m.frame = old ? old.clone().multiply(f) : f;
  build();
  m.frame = old;
  const q = new THREE.Quaternion().setFromRotationMatrix(f);
  for (const s of m.solids.slice(n)) { s.c.applyMatrix4(f); s.q.premultiply(q); }
}

/** A line across the plan: where it is `s` metres along, and which way is out. */
export interface Line { length: number; at(s: number): [x: number, z: number, outX: number, outZ: number] }
/** From a to b; out is to the right as you walk it, looking down (-1: to the left). */
export function straight(a: [number, number], b: [number, number], side = 1): Line {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  return { length: L, at: (s) => [a[0] + dx * s, a[1] + dz * s, -dz * side, dx * side] };
}
/** x given at each z, looking east. */
export function eastward(face: (z: number) => number, z0: number, z1: number): Line {
  return { length: z1 - z0, at: (s) => { const z = z0 + s, k = (face(z + 0.5) - face(z - 0.5)), l = Math.hypot(1, k); return [face(z), z, 1 / l, -k / l]; } };
}

export interface RampartSpec {
  line: Line;
  /** the level it holds up */
  level: number;
  /** how wide its walk is */
  walk: number;
  /** how far (m) its top has come down, along it */
  lost?(s: number): number;
  tide?: number;
  course?: number;
  len?: number;
  /** a buttress every so many metres (0: none) */
  piers?: number;
  parapet?: number;
  /** stretches with no parapet (a stair comes up there): from, to */
  open?: [number, number][];
}
const BATTER = 0.13;
/** A battered wall with a terrace behind it: big courses, a paved walk along its head, buttresses, what is left of a parapet. */
export function rampart(m: Mason, w: RampartSpec) {
  const L = w.line.length, Y = w.level + 0.06, lost = (s: number) => ((w.open ?? []).some(([a, b]) => s > a - 1.5 && s < b + 1.5) ? 0 : w.lost?.(s) ?? 0); // (never where a stair comes up)
  let low = 1e9;
  for (let i = 0; i <= 12; i++) { const [x, z, nx, nz] = w.line.at((L * i) / 12); low = Math.min(low, heightAt(x + nx * 2.4, z + nz * 2.4)); }
  const y0 = low - 0.8, H = Y - y0, out = (v: number) => BATTER * (H - v);
  const tide = (m.tide = w.tide ?? y0 + 0.8 + H * 0.55);
  m.courses({
    F: (u, v) => { const [x, z, nx, nz] = w.line.at(u * L), o = out(v); return V(x + nx * o, y0 + v, z + nz * o); },
    inward: (u) => { const [, , nx, nz] = w.line.at(u * L); return V(-nx, 0, -nz); },
    width: L, height: H, course: w.course ?? 0.82, len: w.len ?? 1.75, depth: 0.95, loose: 0.022,
    top: (u) => { const l = lost(u * L); return l < 0.3 ? 1e9 : H - l; },
    skip: (u, v) => { const [x, z, nx, nz] = w.line.at(u * L); return y0 + v + 0.9 < heightAt(x + nx * (out(v) + 0.5), z + nz * (out(v) + 0.5)); },
  });
  // Its heart, and the walk.
  const n = Math.max(1, Math.round(L / 2.2));
  for (let i = 0; i < n; i++) {
    const s0 = (L * i) / n, s1 = (L * (i + 1)) / n, l = Math.max(lost(s0), lost(s1), lost((s0 + s1) / 2)), top = Y - 0.3 - (l < 0.3 ? 0 : l + m.rnd(0.1, 0.9));
    if (top < y0 + 0.6) continue;
    const c: P3[] = [];
    for (let k = 0; k < 8; k++) { const [x, z, nx, nz] = w.line.at(k & 1 ? s1 : s0), y = k & 2 ? top : y0, o = k & 4 ? BATTER * (Y - y) - 0.7 : -w.walk + 0.3; c.push([x + nx * o, y, z + nz * o]); }
    m.hexa(c, { rough: l < 0.3 ? 0 : 0.2, bevel: 0.12, tint: 0.55, chip: 0.5 });
    const [x, z, nx, nz] = w.line.at((s0 + s1) / 2), thick = w.walk + BATTER * H * 0.5;
    m.solid([x + nx * (BATTER * H * 0.25 - w.walk / 2), (top + 0.3 + y0) / 2, z + nz * (BATTER * H * 0.25 - w.walk / 2)], [(L / n) * 0.52, (top + 0.3 - y0) / 2, thick / 2], new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(nx, nz)));
  }
  m.tide = -10;
  for (let row = 0, o = 0.12; o < w.walk - 0.3; row++) {
    const d = Math.min(m.rnd(1.1, 1.7), w.walk - o);
    for (let s = row % 2 ? 0.8 : 0; s < L - 0.3; ) {
      const l = Math.min(m.rnd(1.2, 2.3), L - s), mid = s + l / 2;
      if (lost(mid) < 0.3 && m.r() > 0.05) {
        const c: P3[] = [], tilt = m.rnd(-0.03, 0.03);
        for (let k = 0; k < 8; k++) { const [x, z, nx, nz] = w.line.at(k & 1 ? s + l - 0.02 : s + 0.02), a = -(k & 4 ? o + 0.02 : o + d - 0.02) + 0.12; c.push([x + nx * a, k & 2 ? Y + (k & 1 ? tilt : 0) + 0.02 : Y - 0.4, z + nz * a]); }
        m.tide = m.r() < 0.2 ? 60 : -10;
        m.hexa(c, { bevel: 0.05, chip: 0.25, tint: m.tide > 0 ? 1.7 : m.rnd(0.78, 0.98) });
      }
      s += l;
    }
    o += d;
  }
  // The parapet, where it hasn't gone over.
  const par = w.parapet ?? 0.95;
  m.tide = tide;
  if (par > 0) for (let s = 0.2; s < L - 0.6; ) {
    const l = Math.min(m.rnd(1.2, 2), L - s), mid = s + l / 2, stands = noise3(mid * 0.17 + 7, w.level, y0) - Math.min(1, lost(mid));
    if (stands > 0.36 && !(w.open ?? []).some(([a, b]) => mid > a && mid < b)) {
      const [x, z, nx, nz] = w.line.at(mid), h = par * (stands > 0.55 ? 1 : 0.55), turn = Math.atan2(nx, nz);
      m.stone([x - nx * 0.32, Y + h / 2 - 0.02, z - nz * 0.32], [l - 0.03, h, 0.78], E(0, turn + m.rnd(-0.02, 0.02), 0), { rough: 0.05, bevel: 0.07, chip: 0.4, skew: 0.02 });
      m.solid([x - nx * 0.32, Y + h / 2, z - nz * 0.32], [l / 2, h / 2, 0.38], new THREE.Quaternion().setFromAxisAngle(UP, turn));
    }
    s += l;
  }
  if (w.piers) for (let s = w.piers * 0.5, i = 0; s < L - 1.5; s += w.piers * m.rnd(0.85, 1.15), i++) {
    const l = lost(s), h = H * m.rnd(0.86, 1.02) - l;
    if (h < 2 || (w.open ?? []).some(([a, b]) => s > a - 2 && s < b + 2)) continue;
    const [x, z, nx, nz] = w.line.at(s), seed = s * 1.7 + w.level;
    framed(m, [x + nx * 0.5, y0, z + nz * 0.5], Math.atan2(nx, nz), () => tower(m, { x: 0, z: 0, y: 0.5, foot: [1.75, 1.3 + H * BATTER], head: [1.25, 1.15], h, tide, course: 0.74, len: 1.3, top: (sd, u) => h * (0.9 + 0.22 * noise3(u * 2.4 + sd * 3, seed, 3)) }));
  }
}

export interface StepsSpec {
  /** the middle of its lowest tread's front */
  x: number;
  z: number;
  /** which way it climbs (turn about Y: 0 = +z) */
  turn: number;
  wide: number;
  y0: number;
  y1: number;
  run: number;
  tide?: number;
  cheek?: number;
}
/** A straight stair between two cheek walls. */
export function steps(m: Mason, w: StepsSpec) {
  const H = w.y1 - w.y0, n = Math.max(2, Math.round(H / 0.33)), rise = H / n, tread = w.run / n, W = w.wide / 2, cheek = w.cheek ?? 1.1, tide = w.tide ?? w.y0 + H * 0.4;
  framed(m, [w.x, w.y0, w.z], w.turn, () => {
    for (let i = 0; i < n; i++) {
      const k = Math.max(2, Math.round(w.wide / m.rnd(1.7, 2.3))), y = (i + 1) * rise;
      m.tide = -10;
      for (let j = 0; j < k; j++) {
        const x0 = -W + (w.wide * j) / k, x1 = -W + (w.wide * (j + 1)) / k, sag = m.r() < 0.12 ? m.rnd(0.03, 0.12) : 0;
        if (m.r() < 0.025) continue;
        const c: P3[] = [];
        for (let q = 0; q < 8; q++) c.push([q & 1 ? x1 - 0.012 : x0 + 0.012, (q & 2 ? y : y - rise - 0.3) - sag, (q & 4 ? i * tread + tread * 1.7 : i * tread) + m.rnd(-0.012, 0.012)]);
        m.hexa(c, { bevel: 0.05, chip: 0.3, rough: w.wide < 7 ? 0.025 : 0, tint: m.rnd(0.8, 0.98) });
      }
    }
    { const c: P3[] = []; for (let q = 0; q < 8; q++) c.push([q & 1 ? W + 0.1 : -W - 0.1, q & 2 ? (q & 4 ? H - 0.5 : -0.35) : -1.6, q & 4 ? w.run + 0.4 : 0.3]); m.hexa(c, { tint: 0.5 }); }
    m.tide = tide;
    for (const s of [-1, 1]) {
      m.courses({ F: (u, v) => V(s * (W + cheek), v - 1.4, u * (w.run + 1.2) - 0.6), inward: () => V(-s, 0, 0), width: w.run + 1.2, height: H + 2.6, depth: cheek, course: 0.72, len: 1.5, top: (u) => 1.4 + 0.95 + Math.floor((u * H) / 1.44 + 0.5) * 1.44 + (noise3(u * 6, s, H) > 0.7 ? -0.8 : 0) });
      for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; m.solid([s * (W + cheek / 2), (t * H - 0.6) / 2, t * w.run], [cheek / 2, Math.max(0.5, (t * H + 2.4) / 2), w.run / 8]); }
    }
    const pitch = Math.atan2(H, w.run), l = Math.hypot(H, w.run), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -pitch);
    m.solid([0, H / 2 - 0.35 * Math.cos(pitch) + rise * 0.35, w.run / 2 + 0.35 * Math.sin(pitch)], [W, 0.35, l / 2 + 0.1], q);
  });
}

export interface DrumSpec {
  x: number;
  z: number;
  y: number;
  r: number;
  h: number;
  dome?: number;
  /** which way its door looks (atan2(z, x)); none if left out */
  door?: number;
  /** what still stands (m) round it, at an angle */
  top?(a: number): number;
  tide?: number;
}
/** A round granary: battered drum, corbelled dome, one low door. Hollow. */
export function drum(m: Mason, d: DrumSpec) {
  const dome = d.dome ?? d.r * 0.92, below = 0.8, R0 = d.r, from = (d.door ?? 0) - Math.PI, H = d.h + dome * 0.97 + below;
  const radius = (v: number) => { const y = v - below; return y < d.h ? R0 * (1 - (0.07 * y) / d.h) : R0 * 0.93 * Math.sqrt(Math.max(0.02, 1 - ((y - d.h) / dome) ** 2)) + 0.12; };
  const cuts: Cut[] = d.door === undefined ? [] : [{ u0: 0.5 - 0.95 / (Math.PI * 2 * R0), u1: 0.5 + 0.95 / (Math.PI * 2 * R0), v0: 0, v1: 2.5 + below }];
  m.tide = d.tide ?? d.y + d.h * 0.45;
  const lay = (v0: number, v1: number, len: number) => m.courses({
    F: (u, v) => { const a = from + u * Math.PI * 2, r = radius(v); return V(d.x + Math.cos(a) * r, d.y - below + v, d.z + Math.sin(a) * r); },
    inward: (u, v) => { const a = from + u * Math.PI * 2, t = Math.max(0, (v - below - d.h) / dome); return V(-Math.cos(a) * (1 - t * 0.5), -t * 0.5, -Math.sin(a) * (1 - t * 0.5)); },
    width: Math.PI * 2 * R0, height: v1, from: v0, course: 0.56, len, depth: 0.72, cuts, top: d.top ? (u) => d.top!(from + u * Math.PI * 2) + below : undefined,
  });
  lay(0, d.h + below, 1.15);
  // (as the dome closes in there is less and less way round: fewer stones to a ring)
  for (let v = d.h + below, k = 0; v < H - 0.3; k++) { const hh = Math.min(1.12, H - v); lay(v, v + hh, (1.1 * R0) / Math.max(0.9, radius(v + hh / 2))); v += hh; }
  if (d.door !== undefined) {
    const c = Math.cos(d.door), s = Math.sin(d.door), q = E(0, -d.door + Math.PI / 2, 0), at = (o: number, a: number, y: number): P3 => [d.x + c * o - s * a, d.y + y, d.z + s * o + c * a];
    for (const k of [-1, 1]) m.stone(at(R0 - 0.1, k * 1.2, 1.15), [0.55, 2.7, 1.1], q, { rough: 0.04, bevel: 0.06, chip: 0.3 });
    m.stone(at(R0 - 0.1, 0, 2.72), [3.1, 0.62, 1.15], q, { rough: 0.05, bevel: 0.07, chip: 0.35 });
  }
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = from + ((i + 0.5) / n) * Math.PI * 2;
    if (d.door !== undefined && i >= n / 2 - 1 && i <= n / 2 && R0 < 7) {
      // (two half boxes either side of the door)
      const k = i < n / 2 ? -1 : 1, half = (Math.PI * R0) / n, w = half - 0.5;
      m.solid([d.x + Math.cos(d.door) * (R0 - 0.36) - Math.sin(d.door) * k * (0.98 + w), d.y + d.h / 2, d.z + Math.sin(d.door) * (R0 - 0.36) + Math.cos(d.door) * k * (0.98 + w)], [0.36, d.h / 2 + 0.5, w], new THREE.Quaternion().setFromAxisAngle(UP, -d.door));
      continue;
    }
    const top = d.top ? Math.min(d.h, d.top(a)) : d.h;
    m.solid([d.x + Math.cos(a) * (R0 - 0.4), d.y + top / 2, d.z + Math.sin(a) * (R0 - 0.4)], [0.38, top / 2 + 0.5, (Math.PI * R0) / n + 0.08], new THREE.Quaternion().setFromAxisAngle(UP, -a));
  }
}

/** What is left of a house: one corner of it nearly to the eaves, the rest down to a few courses, rooms inside, its door frame. */
export function house(m: Mason, x: number, z: number, w: number, d: number, turn: number, h: number, seed: number) {
  const c = Math.cos(turn), s = Math.sin(turn), P = (a: number, b: number): [number, number] => [x + a * c - b * s, z + a * s + b * c], y = heightAt(x, z), side = seed % 4;
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as const, kept = corners[(side + 2 + (seed & 1)) % 4]!, big = Math.max(w, d), H = h * 1.75;
  // how much stands, at a place in it
  const left = (a: number, b: number) => { const k = 1 - Math.hypot(a - kept[0], b - kept[1]) / (big * 0.72); return Math.max(0.1 + 0.4 * noise3(a * 0.5 + seed * 3.1, seed, b * 0.5), k > 0 ? Math.min(1, k * 1.7) - 0.24 * noise3(a * 0.9, seed + 5, b * 0.9) : 0); };
  const side4 = (a: readonly [number, number], b: readonly [number, number], hole: number | null, thin = 1) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    wall(m, { a: P(...a), b: P(...b), h: H * thin, foot: 1.0 * (thin < 1 ? 0.8 : 1), head: 0.84 * (thin < 1 ? 0.85 : 1), course: 0.5, len: 1.05, tide: y + h * 0.5, ruin: (t) => (hole !== null && Math.abs(t - hole) * L < 0.95 ? 0.02 : left(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) });
  };
  for (let i = 0; i < 4; i++) side4(corners[i]!, corners[(i + 1) % 4]!, i === side ? 0.5 : null);
  // A wall across, and in the bigger ones another off that.
  const p = 0.1 + 0.16 * ((seed * 0.37) % 1);
  if (w > d) side4([w * p, -d / 2 + 0.5], [w * p, d / 2 - 0.5], 0.3, 0.8); else side4([-w / 2 + 0.5, d * p], [w / 2 - 0.5, d * p], 0.7, 0.8);
  if (big > 9.5) { if (w > d) side4([-w / 2 + 0.5, -d * 0.08], [w * p - 0.5, -d * 0.08], 0.5, 0.7); else side4([-w * 0.08, -d / 2 + 0.5], [-w * 0.08, d * p - 0.5], 0.5, 0.7); }
  // The door: two posts and what they carried.
  const a = corners[side]!, b = corners[(side + 1) % 4]!, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, face = turn + (side % 2 ? Math.PI / 2 : 0), whole = seed % 3 !== 1;
  for (const k of [-1, 1]) {
    const [px, pz] = P(mx + ux * k * 1.18, mz + uz * k * 1.18), t = whole || k > 0 ? 2.5 : 1.1;
    m.stone([px, y + t / 2 - 0.15, pz], [0.62, t + 0.3, 1.12], E(0, -face, 0), { rough: 0.05, bevel: 0.07, chip: 0.35, skew: 0.015 });
    m.solid([px, y + t / 2, pz], [0.31, t / 2, 0.55], new THREE.Quaternion().setFromAxisAngle(UP, -face));
  }
  if (whole) { const [px, pz] = P(mx, mz); m.stone([px, y + 2.77, pz], [3.3, 0.56, 1.16], E(0, -face, m.rnd(-0.02, 0.02)), { rough: 0.06, bevel: 0.08, chip: 0.4, skew: 0.02 }); }
  rubble(m, ...P(-kept[0] * 0.45, -kept[1] * 0.45), Math.min(w, d) * 0.3, 16, 0.85, 0.5);
  if (seed % 3 === 0) rubble(m, ...P(-kept[0] * 1.35, -kept[1] * 1.2), 2.2, 16, 0.8, 0.3);
}

/** Paving over a stretch of ground: rows of worn slabs, `keep` (0..1) how much of it is left. */
export function paving(m: Mason, x0: number, x1: number, z0: number, z1: number, keep: (x: number, z: number) => number) {
  for (let z = z0; z < z1 - 0.3; ) {
    const d = m.rnd(1.15, 1.85);
    for (let x = x0 + m.r() * 0.9; x < x1; ) {
      const w = m.rnd(1.2, 2.6), cx = x + w / 2, cz = z + d / 2;
      x += w;
      if (noise3(cx * 0.15 + 9, 2, cz * 0.15) + (m.r() - 0.5) * 0.25 > keep(cx, cz)) continue;
      m.tide = m.r() < 0.2 ? 60 : -10;
      const c: P3[] = [];
      for (let k = 0; k < 8; k++) { const px = cx + (k & 1 ? 1 : -1) * (w / 2 - 0.02) + m.rnd(-0.05, 0.03), pz = cz + (k & 4 ? 1 : -1) * (d / 2 - 0.02) + m.rnd(-0.05, 0.03), g = heightAt(px, pz); c.push([px, k & 2 ? g + 0.06 : g - 0.3, pz]); }
      m.hexa(c, { bevel: 0.045, chip: 0.3, tint: m.tide > 0 ? 1.7 : m.rnd(0.68, 0.86) });
    }
    z += d;
  }
}
/** A length of wall come away whole, and leaning. */
export function fallenSlab(m: Mason, x: number, z: number, y: number, turn: number, lean: number, w: number, h: number, thick = 1.05, tide = y + h * 0.5) {
  framed(m, [x, y, z], E(lean, turn, 0, 'YXZ'), () => tower(m, { x: 0, z: 0, y: 0, foot: [w / 2, thick], head: [w / 2 - 0.15, thick * 0.8], h, tide, course: 0.78, len: 1.6, top: (sd, u) => h * (0.78 + 0.34 * noise3(u * 3 + sd, x, z)) }));
}
