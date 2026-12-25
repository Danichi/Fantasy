import * as THREE from 'three';
import { mix, smooth } from '../landform/strip';
import { tower } from './build';
import { E, framed } from './city';
import { noise3, type Mason, type P3 } from './mason';

// What a harbour is made of, and what was left in one: hulls, the statues that
// lit the way in, cranes, chain, piers; and the bones of something the sea left.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export interface HullSpec {
  long: number;
  beam: number;
  high: number;
  seed: number;
  /** 0 every plank there .. 1 none, at u (-1 stern .. 1 bow), k (0 keel .. 1 gunwale), side (-1 | 1) */
  lost(u: number, k: number, side: number): number;
  /** only the part of her between these (she broke her back) */
  from?: number;
  to?: number;
  mast?: number;
}
/** A black ship of the first age, built plank over plank: +z is her bow, y 0 the underside of her keel. */
export function hull(m: Mason, h: HullSpec) {
  const L = h.long / 2, B = h.beam / 2, from = h.from ?? -1, to = h.to ?? 1, tide = m.tide, rgb = m.rgb;
  m.tide = 60;
  m.rgb = [1.25, 1.02, 0.86];
  const beam = (u: number) => B * Math.max(0.02, 1 - Math.abs(u) ** (u > 0 ? 2.5 : 3)) ** 0.8, keel = (u: number) => h.high * 0.62 * Math.abs(u) ** 4.5, rail = (u: number) => h.high * (1 + 0.62 * Math.abs(u) ** 3.4);
  const at = (u: number, k: number, side: number, inn = 0): THREE.Vector3 => {
    const t = (k * Math.PI) / 2, b = Math.max(0.01, beam(u) - inn), y0 = keel(u) + inn, y1 = rail(u);
    return V(side * b * Math.sin(t) ** 0.72, y0 + (y1 - y0) * (1 - Math.cos(t)) ** 0.86, u * L * (1 - 0.02 * k));
  };
  const rows = 11, n = Math.round(h.long / 3.6);
  for (const side of [-1, 1]) for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
    const shift = (k % 3) / 3, u0 = Math.max(from, -1 + (2 * (i + shift - 0.34)) / n), u1 = Math.min(to, -1 + (2 * (i + shift + 0.66)) / n);
    if (u1 - u0 < 0.015) continue;
    const mid = (u0 + u1) / 2, k0 = k / rows, k1 = (k + 1) / rows;
    if (h.lost(mid, (k0 + k1) / 2, side) > m.r()) continue;
    const c: P3[] = [], slip = m.rnd(-0.03, 0.05);
    for (let q = 0; q < 8; q++) { const lap = q & 2 ? 0.02 : -0.13; c.push(at(q & 1 ? u1 - 0.0015 : u0 + 0.0015, q & 2 ? k1 : k0, side, (q & 4 ? 0.3 : 0) + lap + slip).toArray() as P3); }
    m.hexa(c, { bevel: 0.05, chip: 0.25, rough: 0.05, tint: m.rnd(0.72, 1.2) });
  }
  // Her frames, standing where the planking has gone.
  const frames = Math.round(h.long / 2.3);
  for (let i = 1; i < frames; i++) {
    const u = -1 + (2 * i) / frames;
    if (u < from || u > to || Math.abs(u) > 0.94) continue;
    for (const side of [-1, 1]) {
      const top = 1.04 - 0.55 * smooth(0.55, 0.9, noise3(i * 0.7, side * 3, h.seed)), pts: [number, number, number, number, number][] = [];
      for (let q = 0; q <= 7; q++) { const p = at(u, (q / 7) * top, side, 0.52); if (q / 7 > 0.98) p.y += 0.7; pts.push([p.x, p.y, p.z, 0.17, 0.24]); }
      m.limb(pts, V(0, 0, 1), { tint: m.rnd(0.7, 1) });
    }
    if (i % 3 === 0 && noise3(i, 4, h.seed) > 0.35 && Math.abs(u) < 0.8) { const y = rail(u) * 0.74, b = beam(u) * 0.96; m.stone([m.rnd(-0.3, 0.3), y, u * L], [b * 1.9, 0.36, 0.42], E(0, m.rnd(-0.04, 0.04), m.rnd(-0.05, 0.05)), { rough: 0.05, bevel: 0.06, chip: 0.4 }); }
  }
  // Keel, and the two ends of it carried up over her: the bow turns back on itself round a wheel.
  const spine: [number, number, number, number, number][] = [];
  for (let i = 0; i <= 16; i++) { const u = mix(Math.max(from, -0.97), Math.min(to, 0.97), i / 16); spine.push([0, keel(u) - 0.05, u * L, 0.34, 0.5]); }
  m.limb(spine, V(1, 0, 0), { tint: 0.85 });
  for (const end of [-1, 1]) {
    if (end < 0 ? from > -0.95 : to < 0.95) continue;
    const y0 = keel(0.95), y1 = rail(1), tall = end > 0 ? h.high * 1.0 : h.high * 0.55, pts: [number, number, number, number, number][] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, y = mix(y0 - 0.4, y1 + tall, t), out = L * (0.955 + 0.05 * Math.sin(t * 2)) + h.high * 0.36 * Math.sin(t * 2.5) - h.high * 0.22 * t * t * t * 3; pts.push([0, y, end * out, mix(0.42, 0.22, t), mix(0.85, 0.38, t)]); }
    m.limb(pts, V(1, 0, 0), { tint: 1 });
    const p = pts[12]!;
    if (end > 0) {
      const f = new THREE.Matrix4().compose(V(0, p[1] + 1.2, p[2] - 0.5), new THREE.Quaternion().setFromEuler(E(0, 0, Math.PI / 2)), V(1, 1, 1));
      m.lathe([[1.75, -0.17], [1.75, 0.17], [1.35, 0.2], [1.35, -0.2], [1.75, -0.17]], 32, f);
      for (const a of [0, 1, 2, 3]) m.stone([0, p[1] + 1.2, p[2] - 0.5], [0.24, 0.28, 3], E((a * Math.PI) / 4, 0, 0), { bevel: 0.04 });
    }
  }
  if (h.mast) { const z = L * 0.06; m.limb([[0, 0.6, z, 0.52, 0.52], [0.2, h.mast * 0.5, z - 0.3, 0.44, 0.44], [0.5, h.mast, z - 0.9, 0.34, 0.34]], V(1, 0, 0)); m.solid([0.2, h.mast / 2, z], [0.45, h.mast / 2, 0.45]); }
  // Solid enough to climb over.
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) {
    const u0 = -1 + (2 * i) / 12, u1 = u0 + 1 / 6, u = (u0 + u1) / 2, kk = (k + 0.5) / 3;
    if (u < from || u > to || h.lost(u, kk, side) > 0.6) continue;
    const c = at(u, kk, side, 0.15), along = at(u1, kk, side).sub(at(u0, kk, side)), up = at(u, (k + 1) / 3, side).sub(at(u, k / 3, side)), n1 = along.clone().cross(up).normalize(), z = along.clone().normalize();
    m.solid(c.toArray() as P3, [0.2, up.length() / 2, along.length() / 2], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(n1, z.clone().cross(n1), z)));
  }
  m.tide = tide;
  m.rgb = rgb;
}

export interface FigureSpec {
  h: number;
  /** how much of it still stands (m), going round it (0..1; 0.5 is its front) */
  top?(u: number): number;
  /** a bowl held out before it */
  bowl?: boolean;
  tide?: number;
}
/** One of the lamplighters: robed and hooded, cut from courses of stone, facing +z. Where the face was there is nothing. */
export function lamplighter(m: Mason, f: FigureSpec) {
  const H = f.h, k = H / 15, flat = 0.78, tide = f.tide ?? H * 0.3;
  const R = (y: number) => {
    const t = y / H, p: [number, number][] = [[0, 3.15], [0.06, 2.8], [0.3, 2.35], [0.52, 2.3], [0.68, 2.75], [0.755, 2.6], [0.8, 1.75], [0.84, 1.62], [0.91, 1.72], [0.96, 1.35], [0.99, 0.72], [1, 0.3]];
    for (let i = 1; i < p.length; i++) if (t <= p[i]![0]) return k * mix(p[i - 1]![1], p[i]![1], smooth(p[i - 1]![0], p[i]![0], t));
    return 0.3 * k;
  };
  const face = 0.045 / k + 0.045;
  const F = (u: number, v: number) => {
    const a = Math.PI / 2 + (u - 0.5) * Math.PI * 2, t = v / H, fold = 1 + 0.055 * Math.cos(a * 13 + noise3(t * 2, 3, H) * 5) * smooth(0.72, 0.45, t), r = R(v) * fold, hood = t > 0.8 ? 0.42 * k * smooth(0.8, 0.86, t) : 0;
    return V(Math.cos(a) * r, v, Math.sin(a) * r * flat + hood * Math.max(0, Math.sin(a)));
  };
  m.tide = tide;
  const lay = (from: number, to: number, course: number, len: number) => m.courses({
    F, inward: (u) => { const a = Math.PI / 2 + (u - 0.5) * Math.PI * 2; return V(-Math.cos(a), 0, -Math.sin(a)); }, width: Math.PI * 2 * 2.5 * k, height: to, from, course, len, depth: 0.55 * k, loose: 0.01, near: 0.035,
    cuts: [{ u0: 0.5 - face * 1.55, u1: 0.5 + face * 1.55, v0: H * 0.822, v1: H * 0.945 }], top: f.top,
  });
  lay(0, H * 0.79, 0.95 * k, 1.75 * k);
  lay(H * 0.79, H, 0.4 * k, 1.35 * k);
  // The dark inside the hood.
  const whole = !f.top || f.top(0.5) > H * 0.9;
  if (whole) { m.tide = 60; m.stone([0, H * 0.88, 0.1 * k], [2.2 * k, H * 0.13, 1.1 * k], E(0, 0, 0), { tint: 0.3 }); m.tide = tide; }
  { const c: P3[] = [], lim = f.top ? Math.min(f.top(0.25), f.top(0.75), f.top(0)) - k * 0.6 : H * 0.78; for (let i = 0; i < 8; i++) c.push([(i & 1 ? 1 : -1) * 1.5 * k, i & 2 ? lim : 0, (i & 4 ? 1 : -1) * 1.15 * k]); m.hexa(c, { tint: 0.5, rough: 0.12 }); }
  // Sleeves, meeting in front; and what they hold.
  if (!f.top || f.top(0.5) > H * 0.62) {
    for (const s of [-1, 1]) m.limb([[s * 2.35 * k, H * 0.7, 0.25 * k, 0.72 * k, 0.72 * k], [s * 2.5 * k, H * 0.58, 1.0 * k, 0.75 * k, 0.78 * k], [s * 1.75 * k, H * 0.515, 2.15 * k, 0.72 * k, 0.8 * k], [s * 0.75 * k, H * 0.53, 2.75 * k, 0.5 * k, 0.62 * k], [s * 0.42 * k, H * 0.545, 3.0 * k, 0.24 * k, 0.3 * k]], V(0, 0, 1).applyAxisAngle(UP, s * 0.7), { tint: 0.95 });
    if (f.bowl !== false) m.lathe([[0.35, 0], [0.3, 0.2], [0.95, 0.55], [1.12, 0.9], [1.0, 0.92], [0.75, 0.62], [0, 0.5]].map(([a, b]) => [a! * k, b! * k] as [number, number]), 26, new THREE.Matrix4().makeTranslation(0, H * 0.55, 2.9 * k), { wobble: 0.03 });
  }
  // What it stands on.
  for (const [w, y, h] of [[3.9, -0.2, 0.9], [3.5, 0.45, 0.55]] as const) for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.stone([x * w * k * 0.5, y * k, z * w * k * 0.44], [w * k - 0.02, h * k, w * k * 0.88 - 0.02], E(0, 0, 0), { rough: 0.05, bevel: 0.08, chip: 0.4, skew: 0.008 });
  for (let i = 0; i < 3; i++) { const lim = f.top ? Math.min(H, f.top(0.1), f.top(0.6)) : H, y = (i + 0.5) / 3; if (y * H > lim + H / 6) continue; const r = R(y * H); m.solid([0, y * H, 0], [r * 0.85, H / 6, r * flat * 0.85]); }
  m.solid([0, 0, 0], [3.9 * k, 0.65 * k, 3.4 * k]);
}

/** Chain through these points, each link `r` across, every other one on its edge. */
export function chain(m: Mason, pts: THREE.Vector3[], r: number) {
  const curve = new THREE.CatmullRomCurve3(pts), L = curve.getLength(), n = Math.round(L / (r * 2.55)), p = V(0, 0, 0), t = V(0, 0, 0), ring: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2; ring.push([r * (0.82 + 0.24 * Math.cos(a)), r * 0.24 * Math.sin(a)]); }
  for (let i = 0; i < n; i++) {
    curve.getPointAt((i + 0.5) / n, p);
    curve.getTangentAt((i + 0.5) / n, t);
    const side = V(0, 0, 0).crossVectors(t, UP).normalize(), up = side.clone().cross(t).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t.clone().normalize(), up, side)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (i % 2 ? Math.PI / 2 : 0) + 0.25 + m.rnd(-0.12, 0.12)));
    m.lathe(ring, 18, new THREE.Matrix4().compose(p, q, V(1.62, 1, 1)), { tint: m.rnd(0.85, 1.1) });
  }
}

/** An anchor, lying on its side: stock, shank, and two arms with their flukes. `h` from ring to crown. */
export function anchor(m: Mason, h: number) {
  const k = h / 9;
  m.limb([[0, 0, 0, 0.42 * k, 0.42 * k], [0, 0, h * 0.5, 0.48 * k, 0.48 * k], [0, 0, h, 0.6 * k, 0.6 * k]], V(1, 0, 0));
  m.limb([[-3.1 * k, 0, 1.1 * k, 0.28 * k, 0.34 * k], [0, 0, 1 * k, 0.42 * k, 0.5 * k], [3.1 * k, 0, 1.1 * k, 0.28 * k, 0.34 * k]], UP);
  for (const s of [-1, 1]) {
    m.limb([[0, 0, h, 0.6 * k, 0.6 * k], [s * 1.7 * k, 0, h - 0.35 * k, 0.5 * k, 0.55 * k], [s * 3.3 * k, 0, h - 1.7 * k, 0.4 * k, 0.45 * k], [s * 4.1 * k, 0, h - 3.3 * k, 0.16 * k, 0.2 * k]], UP);
    const c: P3[] = [];
    for (let i = 0; i < 8; i++) { const tip = i & 1; c.push([s * (tip ? 4.25 : 3.0) * k + (i & 4 ? 0.25 : -0.25) * k, (i & 2 ? 1 : -1) * (tip ? 0.12 : 1.05) * k, h - (tip ? 3.9 : 1.9) * k + (i & 4 ? 0.3 : -0.1) * k]); }
    m.hexa(c, { bevel: 0.06 });
  }
  m.lathe([[0.9, -0.16], [1.1, 0], [0.9, 0.16], [0.72, 0], [0.9, -0.16]].map(([a, b]) => [a! * k, b! * k] as [number, number]), 22, new THREE.Matrix4().makeTranslation(0, 0, -0.9 * k));
  m.solid([0, 0, h / 2], [0.5 * k, 0.5 * k, h / 2]);
}

/** A pier: stone legs out from a quay, and what is left of the deck they carried. y = its deck. */
export function pier(m: Mason, a: [number, number], b: [number, number], deck: number, floor: number, wide: number, there: (bay: number, n: number) => number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, turn = Math.atan2(dx, dz), n = Math.round(L / 9.5), bay = L / n, H = deck - floor;
  framed(m, [a[0], floor, a[1]], turn, () => {
    for (let i = 1; i <= n; i++) {
      const w = Math.min(there(i - 1, n), 1), whole = w > 0.5 || (i < n && there(i, n) > 0.5), h = whole ? H - 1.5 : Math.max(2.2, H * w * 1.2);
      tower(m, { x: 0, z: i * bay, y: 0, foot: [wide * 0.46, 1.75], head: [wide * 0.4, 1.25], h, tide: floor + H * 0.52, course: 0.92, len: 1.7, top: whole ? undefined : (s, u) => h * (0.6 + 0.5 * noise3(u * 2.2 + s, i, 5)) });
      if (whole) m.stone([0, H - 1.15, i * bay], [wide * 0.96, 0.75, 3.4], E(0, 0, 0), { rough: 0.06, bevel: 0.1, chip: 0.35, skew: 0.012 });
    }
    for (let i = 0; i < n; i++) {
      const w = there(i, n);
      if (w < 0.12) continue;
      const rows = 3;
      for (let k = 0; k < rows; k++) {
        const gone = w < 1 && m.r() > w, x = ((k + 0.5) / rows - 0.5) * wide;
        if (gone && w > 0.5 && k === 1) continue;
        if (gone) { m.tide = floor + H * 0.4; const drop = m.rnd(0.35, 0.8); m.stone([x + m.rnd(-0.6, 0.6), H * 0.42, (i + 0.42) * bay], [wide / rows - 0.05, 0.85, bay * 0.96], E(drop, m.rnd(-0.12, 0.12), m.rnd(-0.12, 0.12)), { rough: 0.07, bevel: 0.1, chip: 0.6, skew: 0.02 }); m.solid([x, H * 0.42, (i + 0.42) * bay], [wide / rows / 2, 0.4, bay * 0.47], new THREE.Quaternion().setFromEuler(E(drop, 0, 0))); continue; }
        m.tide = m.r() < 0.2 ? 60 : -10;
        m.stone([x, H - 0.38, (i + 0.5) * bay], [wide / rows - 0.03, 0.84, bay - 0.04], E(m.rnd(-0.008, 0.008), 0, m.rnd(-0.01, 0.01)), { rough: 0.05, bevel: 0.08, chip: 0.4, skew: 0.006 });
        m.solid([x, H - 0.4, (i + 0.5) * bay], [wide / rows / 2, 0.42, bay / 2]);
      }
    }
  });
}

/** A treadwheel crane, its timbers turned to stone: post, leaning jib, the wheel men walked in. Its hook hangs on +z's side. */
export function crane(m: Mason, bronze: Mason, h: number, fallen = 0) {
  const old = [m.tide, m.rgb] as const, k = h / 14;
  m.tide = 60;
  m.rgb = [1.35, 1.08, 0.9];
  for (const s of [-1, 1]) {
    m.limb([[s * 1.7 * k, -0.4, -1.6 * k, 0.3 * k, 0.3 * k], [s * 0.9 * k, h * 0.42, -0.5 * k, 0.27 * k, 0.27 * k], [s * 0.3 * k, h * 0.8, 0, 0.23 * k, 0.23 * k]], V(1, 0, 0));
    m.limb([[s * 1.7 * k, -0.4, 2 * k, 0.28 * k, 0.28 * k], [s * 0.35 * k, h * 0.76, 0.1 * k, 0.22 * k, 0.22 * k]], V(1, 0, 0));
  }
  m.stone([0, h * 0.3, 0.1 * k], [3.4 * k, 0.4 * k, 0.4 * k], E(0, 0, 0.03), { rough: 0.05, bevel: 0.06 });
  if (!fallen) {
    m.limb([[0, h * 0.18, -2.6 * k, 0.3 * k, 0.36 * k], [0, h * 0.72, 1.4 * k, 0.28 * k, 0.34 * k], [0, h * 1.08, 5.6 * k, 0.2 * k, 0.26 * k]], V(1, 0, 0));
    m.limb([[0, h * 0.8, 0, 0.07 * k, 0.07 * k], [0, h * 0.95, 2.8 * k, 0.07 * k, 0.07 * k], [0, h * 1.08, 5.6 * k, 0.07 * k, 0.07 * k]], V(1, 0, 0));
    chain(bronze, [V(0, h * 1.06, 5.6 * k), V(0, h * 0.72, 5.62 * k), V(0, h * 0.36, 5.6 * k)], 0.27 * k);
  } else m.limb([[0.6 * k, h * 0.5, 0.6 * k, 0.28 * k, 0.34 * k], [1.2 * k, h * 0.2, 5 * k, 0.26 * k, 0.32 * k], [1.6 * k, 0.1, 8.4 * k, 0.2 * k, 0.26 * k]], V(1, 0, 0));
  const w = new THREE.Matrix4().compose(V(0, 2.55 * k, -2.2 * k), new THREE.Quaternion().setFromEuler(E(0, 0, Math.PI / 2)), V(1, 1, 1));
  for (const s of [-1, 1]) m.lathe([[2.5, s * 0.75 - 0.1], [2.5, s * 0.75 + 0.1], [2.15, s * 0.75 + 0.1], [2.15, s * 0.75 - 0.1], [2.5, s * 0.75 - 0.1]].map(([a, b]) => [a! * k, b! * k] as [number, number]), 30, w);
  for (let i = 0; i < 18; i++) { if (noise3(i * 3.1, h, 2) > 0.72) continue; const a = (i / 18) * Math.PI * 2; m.stone([0, 2.55 * k + Math.sin(a) * 2.3 * k, -2.2 * k + Math.cos(a) * 2.3 * k], [1.6 * k, 0.09 * k, 0.5 * k], E(-a + Math.PI / 2, 0, 0), { bevel: 0.02 }); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.stone([s * 0.75 * k, 2.55 * k, -2.2 * k], [0.12 * k, 0.17 * k, 4.4 * k], E((i * Math.PI) / 4, 0, 0), { bevel: 0.02 });
  m.solid([0, h * 0.35, 0], [1.1 * k, h * 0.35, 1.2 * k]);
  m.solid([0, 2.5 * k, -2.2 * k], [0.9 * k, 2.3 * k, 2.2 * k]);
  m.tide = old[0];
  m.rgb = old[1];
}

/** Something the sea left when it went: a spine laid along these points, ribs standing off it, a skull. The ground's height at each. */
export function leviathan(m: Mason, line: THREE.Vector3[], tall: number, ground: (x: number, z: number) => number) {
  const curve = new THREE.CatmullRomCurve3(line), L = curve.getLength(), n = Math.round(L / 1.9), p = V(0, 0, 0), t = V(0, 0, 0), old = [m.tide, m.rgb] as const;
  m.tide = -10;
  m.rgb = [1.32, 1.2, 1.02];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    const body = smooth(0, 0.16, u) * smooth(1, 0.34, u), r = mix(0.28, 1.05, body) * (tall / 9), side = V(t.z, 0, -t.x).normalize(), y = ground(p.x, p.z), q = new THREE.Quaternion().setFromUnitVectors(UP, t.clone().setY(0).normalize());
    if (u > 0.05) m.lathe([[0, -r * 0.62], [r * 0.96, -r * 0.6], [r * 0.72, -r * 0.2], [r * 0.74, r * 0.2], [r * 0.98, r * 0.58], [0, r * 0.62]], 14, new THREE.Matrix4().compose(V(p.x, y + r * 0.42, p.z), q, V(1, 1, 1)), { wobble: 0.12 });
    if (body > 0.12) { const h = r * mix(1.6, 2.7, body); m.limb([[p.x, y + r, p.z, 0.16 * r, 0.42 * r], [p.x + t.x * -0.4 * r, y + r + h * 0.6, p.z - t.z * 0.4 * r, 0.12 * r, 0.32 * r], [p.x - t.x * 1.1 * r, y + r + h, p.z - t.z * 1.1 * r, 0.06 * r, 0.16 * r]], side); }
    // Ribs, every second bone: up, over, and in again, like the frames of a hull upside down.
    if (i % 2 || u < 0.12 || u > 0.68) continue;
    const big = tall * mix(0.35, 1, Math.sin(smooth(0.1, 0.7, u) * Math.PI) ** 0.7);
    for (const s of [-1, 1]) {
      const v = noise3(i * 1.7, s * 4, 8), pts: [number, number, number, number, number][] = [], k = v > 0.78 ? 0.42 : v > 0.7 ? 0.7 : 1, lean = m.rnd(-0.12, 0.12);
      for (let j = 0; j <= 10; j++) {
        const a = (j / 10) * k, h = Math.sin(a * 2.6) * big, o = (1 - Math.cos(a * 2.05)) * big * 0.62 * (1 - 0.32 * smooth(0.6, 1, a)) + r * 0.7, th = mix(0.36, 0.13, a) * (tall / 9);
        pts.push([p.x + side.x * s * o + t.x * (h * (0.16 + lean)), y + r * 0.5 + h, p.z + side.z * s * o + t.z * (h * (0.16 + lean)), th * 1.5, th]);
      }
      m.limb(pts, V(t.x, 0, t.z).normalize(), { tint: m.rnd(0.86, 1.08) });
      const f = pts[4]!;
      m.solid([f[0], f[1] - big * 0.3, f[2]], [0.35, big * 0.45, 0.35]);
      // (or it lies where it fell)
      if (k < 1) { const x = p.x + side.x * s * big * 0.95, z = p.z + side.z * s * big * 0.95, y1 = ground(x, z); m.limb([[x, y1 + 0.1, z, 0.3, 0.2], [x + side.x * s * 1.6 + t.x, y1 + 0.55, z + side.z * s * 1.6 + t.z, 0.26, 0.18], [x + side.x * s * 3.1 + t.x * 1.4, y1 + 0.1, z + side.z * s * 3.1 + t.z * 1.4, 0.12, 0.1]], UP); }
    }
  }
  // The skull, at the head of the line: a long low wedge, its jaws a little open.
  curve.getPointAt(0, p);
  curve.getTangentAt(0, t);
  const k = tall / 9;
  framed(m, [p.x, ground(p.x, p.z), p.z], E(0, Math.atan2(-t.x, -t.z), 0.1), () => {
    m.limb([[0, 1.5 * k, -1.2 * k, 1.5 * k, 1.35 * k], [0, 1.95 * k, 0.8 * k, 2.35 * k, 1.75 * k], [0, 1.95 * k, 2.8 * k, 2.1 * k, 1.4 * k], [0, 1.7 * k, 5 * k, 1.35 * k, 0.95 * k], [0, 1.45 * k, 7.6 * k, 0.95 * k, 0.62 * k], [0, 1.2 * k, 10 * k, 0.6 * k, 0.34 * k]], V(1, 0, 0));
    for (const s of [-1, 1]) {
      m.limb([[s * 1.9 * k, 0.55 * k, 0.2 * k, 0.22 * k, 0.7 * k], [s * 1.75 * k, 0.2 * k, 3.4 * k, 0.24 * k, 0.46 * k], [s * 1.15 * k, 0.15 * k, 7 * k, 0.24 * k, 0.34 * k], [s * 0.4 * k, 0.2 * k, 9.7 * k, 0.24 * k, 0.26 * k]], V(1, 0, 0));
      m.tide = 60;
      m.lathe([[0.62, 0.0], [0.5, 0.14], [0, 0.2]].map(([a, b]) => [a! * k, b! * k] as [number, number]), 16, new THREE.Matrix4().compose(V(s * 1.98 * k, 2.5 * k, 2.5 * k), new THREE.Quaternion().setFromEuler(E(0, 0, -s * 1.15)), V(1, 1, 1.5)), { tint: 0.25 });
      m.tide = -10;
      for (let i = 0; i < 13; i++) { const z = (3.6 + i * 0.5) * k, x = s * mix(1.55, 0.55, i / 12) * k, h = m.rnd(0.35, 0.62) * k; if (m.r() < 0.12) continue; m.lathe([[0.11 * k, 0], [0.075 * k, h * 0.55], [0, h]], 7, new THREE.Matrix4().compose(V(x, mix(1.25, 1.0, i / 12) * k, z), new THREE.Quaternion().setFromEuler(E(Math.PI, 0, s * 0.12)), V(1, 1, 1))); }
    }
    m.solid([0, 1.7 * k, 2.5 * k], [1.9 * k, 1.4 * k, 4 * k]);
  });
  m.tide = old[0];
  m.rgb = old[1];
}
