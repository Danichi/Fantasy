import * as THREE from 'three';
import { darkHeightAt as heightAt } from '../landform';
import { Mason, noise3, type Cut, type P3 } from './mason';

// Whole pieces of building, made of the mason's blocks.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export interface WallSpec {
  a: [number, number];
  b: [number, number];
  h: number;
  /** thickness at the foot and the top */
  foot?: number;
  head?: number;
  /** how much of the full height still stands, 0..1, along the wall (0..1) */
  ruin(t: number): number;
  course?: number;
  len?: number;
  tide?: number;
  tint?: number;
  /** world height its courses start from (default: just under the lowest ground) */
  base?: number;
  solid?: boolean;
}
/** A battered wall: two faces of ashlar, dark hearting between, its top broken down in steps. */
export function wall(m: Mason, w: WallSpec) {
  const [ax, az] = w.a, [bx, bz] = w.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
  const foot = (w.foot ?? 2.2) / 2, head = (w.head ?? 1.5) / 2;
  let low = 1e9, high = -1e9;
  for (let i = 0; i <= 10; i++) { const y = heightAt(ax + dx * L * (i / 10), az + dz * L * (i / 10)); low = Math.min(low, y); high = Math.max(high, y); }
  const base = w.base ?? low - 0.45, H = high + w.h - base;
  m.tide = w.tide ?? high + w.h * 0.5;
  const ground = (u: number) => heightAt(ax + dx * L * u, az + dz * L * u);
  const top = (u: number) => { const g = ground(u) - base; return g + (H - g) * clamp01(w.ruin(clamp01(u))); };
  const rows = Array.from({ length: 24 }, () => (w.course ?? 0.55) * m.rnd(0.86, 1.16));
  for (const side of [1, -1]) {
    const F = (u: number, v: number) => { const o = side * (foot + (head - foot) * (v / H)); return V(ax + dx * L * u + nx * o, base + v, az + dz * L * u + nz * o); };
    m.courses({
      F, inward: () => V(-nx * side, 0, -nz * side), width: L, height: H, depth: Math.min(0.75, head * 0.98), rows, len: w.len, look: { tint: w.tint ?? 1 },
      top: (u) => top(u) - (side < 0 ? 0.35 * noise3(u * L * 0.7, 3, side) : 0), skip: (u, v) => base + v + 0.35 < ground(u) || noise3(u * L * 0.9 + 40, v * 1.3, side * 9) > 0.93,
    });
  }
  // Hearting.
  const n = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, t = Math.max(0.2, Math.min(top(u0), top((u0 + u1) / 2), top(u1)) - m.rnd(0.25, 0.7)), c: P3[] = [];
    for (let k = 0; k < 8; k++) {
      const u = k & 1 ? u1 : u0, v = k & 2 ? t : 0, o = (k & 4 ? 1 : -1) * (foot + (head - foot) * (v / H) - 0.42);
      c.push([ax + dx * L * u + nx * o, base + v, az + dz * L * u + nz * o]);
    }
    m.hexa(c, { rough: 0.16, bevel: 0.12, tint: 0.55, chip: 0.5 });
  }
  if (w.solid !== false) {
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-dz, dx)), k = Math.max(1, Math.round(L / 3));
    for (let i = 0; i < k; i++) {
      const u = (i + 0.5) / k, g = ground(u), t = Math.max(top((i + 0.15) / k), top(u), top((i + 0.85) / k)) + base;
      if (t - g < 0.2) continue;
      m.solid([ax + dx * L * u, (t + g - 1) / 2, az + dz * L * u], [L / k / 2, (t - g + 1) / 2, (foot + head) / 2], q);
    }
  }
}

export interface TowerSpec {
  x: number;
  z: number;
  y: number;
  /** half extents at the foot and the head */
  foot: [number, number];
  head: [number, number];
  h: number;
  /** what still stands (m above y) round the plan: side 0..3 (N E S W), along it 0..1 */
  top?(side: number, u: number): number;
  cuts?(side: number): Cut[];
  tide?: number;
  course?: number;
  len?: number;
  band?: number;
  crown?: boolean;
  near?: number;
  tint?: number;
}
/** A tapering tower of four battered faces, bonded at the corners. */
export function tower(m: Mason, t: TowerSpec) {
  m.tide = t.tide ?? t.y + t.h * 0.42;
  const below = 0.7, H = t.h + below;
  const half = (v: number): [number, number] => { const k = (v - below) / t.h; return [t.foot[0] + (t.head[0] - t.foot[0]) * k, t.foot[1] + (t.head[1] - t.foot[1]) * k]; };
  const face = (s: number) => {
    const F = (u: number, v: number) => {
      const [hx, hz] = half(v), a = u * 2 - 1;
      return s === 0 ? V(t.x + a * hx, t.y - below + v, t.z - hz) : s === 1 ? V(t.x + hx, t.y - below + v, t.z + a * hz) : s === 2 ? V(t.x - a * hx, t.y - below + v, t.z + hz) : V(t.x - hx, t.y - below + v, t.z - a * hz);
    };
    const n = [V(0, 0, 1), V(-1, 0, 0), V(0, 0, -1), V(1, 0, 0)][s]!;
    return { F, n };
  };
  const depth = 0.7, rows = Array.from({ length: 40 }, () => (t.course ?? 0.58) * m.rnd(0.84, 1.18));
  for (let s = 0; s < 4; s++) {
    const { F, n } = face(s), w = 2 * (s % 2 ? (t.foot[1] + t.head[1]) / 2 : (t.foot[0] + t.head[0]) / 2);
    const cuts = (t.cuts?.(s) ?? []).map((c) => ({ ...c, v0: c.v0 + below, v1: c.v1 + below }));
    m.courses({ F, inward: () => n, width: w, height: H, depth, rows, len: t.len ?? 1.15, quoin: [depth, depth, s % 2], top: t.top ? (u) => t.top!(s, u) + below : undefined, cuts, near: t.near, look: { tint: t.tint ?? 1 } });
  }
  // The dark inside of it, stepping down where the top has gone.
  const n = 3;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const u = (i + 0.5) / n, w = (j + 0.5) / n;
      const lim = t.top ? Math.min(t.h, Math.max(1, Math.min(...[0, 1, 2, 3].map((s) => { const a = s === 0 ? u : s === 1 ? w : s === 2 ? 1 - u : 1 - w, d = s === 0 ? w : s === 1 ? 1 - u : s === 2 ? 1 - w : u; return t.top!(s, a) + d * 2.5; })) - m.rnd(0.5, 1.3))) : t.h - 0.5, c: P3[] = [];
      for (let k = 0; k < 8; k++) {
        const v = k & 2 ? lim + below : 0, [hx, hz] = half(v), a = (i + (k & 1 ? 1 : 0)) / n * 2 - 1, b = (j + (k & 4 ? 1 : 0)) / n * 2 - 1;
        c.push([t.x + a * (hx - 0.6), t.y - below + v, t.z + b * (hz - 0.6)]);
      }
      m.hexa(c, { rough: 0.15, bevel: 0.1, tint: 0.45 });
    }
  // String course and cornice stand proud.
  const ring = (v: number, out: number, h: number, keep: number) => {
    for (let s = 0; s < 4; s++) {
      const { F, n } = face(s), len = 2 * half(v + below)[s % 2 ? 1 : 0] + out * 2, k = Math.round(len / 1.5);
      for (let i = 0; i < k; i++) {
        const u = (i + 0.5) / k;
        if ((t.top && t.top(s, u) < v + h) || m.r() > keep) continue;
        const p = F(u, v + below), along = s % 2 ? V(0, 0, 1) : V(1, 0, 0), ue = u * 2 - 1, sgn = s === 0 || s === 1 ? 1 : -1;
        p.addScaledVector(along, ue * out * sgn).addScaledVector(n, 0.35 - out);
        m.stone([p.x, p.y + h / 2, p.z], s % 2 ? [0.72, h, len / k - 0.015] : [len / k - 0.015, h, 0.72], new THREE.Euler(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.3, skew: 0.012, tint: 1.04 });
      }
    }
  };
  if (t.band) ring(t.band, 0.2, 0.42, 0.93);
  if (t.crown) { ring(t.h - 0.05, 0.3, 0.55, 0.9); ring(t.h + 0.5, 0.08, 0.5, 0.55); }
  // (three stacked boxes follow the batter closely enough to lean on)
  for (let i = 0; i < 3; i++) {
    const v = (t.h * (i + 0.5)) / 3 + below, [hx, hz] = half(v);
    m.solid([t.x, t.y + (t.h * (i + 0.5)) / 3 - (i ? 0 : 0.35), t.z], [hx, t.h / 6 + (i ? 0 : 0.35), hz]);
  }
}

/** A square pillar of stacked stones, with bracket blocks under its beam. */
export function pillar(m: Mason, x: number, z: number, y: number, w: number, h: number, whole: boolean, tint = 1, turn = 0) {
  let v = -0.5;
  while (v < h - 0.1) {
    const c = Math.min(m.rnd(0.62, 0.88), h - v), ww = w * (1 - 0.07 * (v / 6.5)), last = !whole && v + c > h - 0.75, q = new THREE.Euler(last ? m.rnd(-0.06, 0.06) : 0, turn + m.rnd(-0.012, 0.012), 0);
    if (m.r() < 0.5) {
      const s = m.r() < 0.5, d = ww / 4, ox = s ? Math.cos(turn) : Math.sin(turn), oz = s ? -Math.sin(turn) : Math.cos(turn);
      for (const k of [-1, 1]) if (!(last && k > 0)) m.stone([x + ox * k * d, y + v + c / 2, z + oz * k * d], s ? [ww / 2 - 0.012, c - 0.016, ww] : [ww, c - 0.016, ww / 2 - 0.012], q, { rough: 0.045, bevel: 0.05, chip: last ? 0.6 : 0.2, skew: 0.012, tint });
    } else m.stone([x + m.rnd(-0.012, 0.012), y + v + c / 2, z + m.rnd(-0.012, 0.012)], [ww, c - 0.016, ww], q, { rough: 0.05, bevel: 0.055, chip: last ? 0.7 : 0.22, skew: 0.012, tint });
    v += c;
  }
  m.solid([x, y + h / 2 - 0.25, z], [w / 2, h / 2 + 0.25, w / 2], new THREE.Quaternion().setFromAxisAngle(UP, turn));
}

/** Broken stones in a heap (or a scatter, with height 0): big ones low and few, small ones everywhere. */
export function rubble(m: Mason, x: number, z: number, r: number, n: number, big: number, heap = 0, o: { tint?: number; dir?: number; solid?: boolean; stretch?: number } = {}) {
  const c = Math.cos(o.dir ?? 0), s = Math.sin(o.dir ?? 0), ground = heightAt(x, z);
  for (let i = 0; i < n; i++) {
    const a = m.r() * Math.PI * 2, d = Math.pow(m.r(), heap ? 0.75 : 0.55) * r, lx = Math.cos(a) * d * (o.stretch ?? 1), lz = Math.sin(a) * d, px = x + lx * c - lz * s, pz = z + lx * s + lz * c;
    if (m.keepOff && Math.hypot(px - m.keepOff[0], pz - m.keepOff[1]) < m.keepOff[2]) continue;
    const size = big * (i < n * 0.16 ? m.rnd(0.65, 1) : i < n * 0.5 ? m.rnd(0.3, 0.6) : m.rnd(0.1, 0.27)), y = heightAt(px, pz);
    const up = heap * Math.pow(Math.max(0, 1 - d / r), 1.3) * m.rnd(0.45, 1), k: P3 = [size * m.rnd(0.85, 1.5), size * m.rnd(0.5, 0.85), size * m.rnd(0.65, 1.05)];
    m.tide = m.r() < 0.42 ? y + 40 : y - 8;
    m.stone([px, y + up + k[1] * 0.24, pz], k, new THREE.Euler(m.rnd(-0.5, 0.5), m.r() * 6.3, m.rnd(-0.5, 0.5)), size > Math.max(0.17, big * 0.28) ? { rough: size * 0.09, bevel: size * 0.09, chip: 0.4, skew: 0.17, tint: o.tint ?? 0.92 } : { bevel: size * 0.12, chip: 0.4, skew: 0.2, tint: o.tint ?? 0.85 });
    if (o.solid !== false && size > 0.75) m.solid([px, y + up + k[1] * 0.2, pz], [k[0] * 0.42, k[1] * 0.42, k[2] * 0.42], new THREE.Quaternion().setFromAxisAngle(UP, m.r() * 3));
  }
  if (heap > 0.8 && o.solid !== false) m.solid([x, ground + heap * 0.22, z], [r * 0.42 * (o.stretch ?? 1), heap * 0.22, r * 0.42], new THREE.Quaternion().setFromAxisAngle(UP, -(o.dir ?? 0)));
}

/** Ash banked against a wall's foot: a long soft wedge from the face out to nothing. */
export function drift(m: Mason, a: [number, number], b: [number, number], side: number, wide: number, high: number, off = 0) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = -dz * side, nz = dx * side, n = Math.max(2, Math.ceil(L / 1.1)), K = 5, pos: number[] = [], idx: number[] = [];
  const seed = m.r() * 90;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + dx * L * t, z = a[1] + dz * L * t, end = Math.min(1, Math.min(t, 1 - t) * 6 + 0.02), k = end * (0.25 + 1.3 * noise3(x * 0.23 + seed, 0, z * 0.23));
    for (let j = 0; j < K; j++) {
      const u = j / (K - 1), o = off + u * wide * (0.5 + 0.7 * k), px = x + nx * o, pz = z + nz * o, f = 1 - u;
      pos.push(px, heightAt(px, pz) + high * k * f * f * (3 - 2 * f) * 0.95 - (j === K - 1 ? 0.12 : 0) - 0.01, pz);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < K - 1; j++) { const p = i * K + j; if (side > 0) idx.push(p, p + K, p + 1, p + 1, p + K, p + K + 1); else idx.push(p, p + 1, p + K, p + 1, p + K + 1, p + K); }
  mesh(m, pos, idx);
}
/** A low mound of ash. */
export function mound(m: Mason, x: number, z: number, rx: number, rz: number, h: number, turn = 0) {
  const R = 7, S = 22, pos: number[] = [x, heightAt(x, z) + h, z], idx: number[] = [], c = Math.cos(turn), s = Math.sin(turn), seed = m.r() * 90;
  for (let j = 1; j <= R; j++)
    for (let i = 0; i < S; i++) {
      const a = (i / S) * Math.PI * 2, u = j / R, w = 0.75 + 0.5 * noise3(Math.cos(a) * 1.5 + seed, seed, Math.sin(a) * 1.5), lx = Math.cos(a) * rx * u * w, lz = Math.sin(a) * rz * u * w, px = x + lx * c - lz * s, pz = z + lx * s + lz * c, f = 1 - u;
      pos.push(px, heightAt(px, pz) + h * f * f * (3 - 2 * f) * (0.8 + 0.4 * noise3(px * 0.6, seed, pz * 0.6)) - (j === R ? 0.15 : 0), pz);
    }
  for (let i = 0; i < S; i++) {
    idx.push(0, 1 + ((i + 1) % S), 1 + i);
    for (let j = 0; j < R - 1; j++) { const p = 1 + j * S + i, q = 1 + j * S + ((i + 1) % S); idx.push(p, q, p + S, q, q + S, p + S); }
  }
  mesh(m, pos, idx);
}
function mesh(m: Mason, pos: number[], idx: number[]) {
  const b = m.buf, n = pos.length / 3, nor = new Float64Array(n * 3), base = b.nv;
  b.room(n, idx.length);
  for (let i = 0; i < idx.length; i += 3) {
    const p = idx[i]! * 3, q = idx[i + 1]! * 3, r = idx[i + 2]! * 3, ux = pos[q]! - pos[p]!, uy = pos[q + 1]! - pos[p + 1]!, uz = pos[q + 2]! - pos[p + 2]!, vx = pos[r]! - pos[p]!, vy = pos[r + 1]! - pos[p + 1]!, vz = pos[r + 2]! - pos[p + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [p, q, r]) { nor[k]! += nx; nor[k + 1]! += ny; nor[k + 2]! += nz; }
    b.idx[b.ni++] = base + idx[i]!; b.idx[b.ni++] = base + idx[i + 1]!; b.idx[b.ni++] = base + idx[i + 2]!;
  }
  for (let i = 0; i < n; i++) {
    const l = 127 / (Math.hypot(nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!) + 1e-9);
    b.pos.set([pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!], (base + i) * 3);
    b.nor.set([nor[i * 3]! * l, nor[i * 3 + 1]! * l, nor[i * 3 + 2]! * l, 0], (base + i) * 4);
    b.col.set([255, 255, 255, 255], (base + i) * 4);
  }
  b.nv += n;
}

/** A marker stone: a leaning wedge, pale above, black below, the sunwheel cut on the side that faces the path. */
export function marker(m: Mason, x: number, z: number, turn: number, h: number, w = 1.5, look: { lean?: number; sink?: number; wheel?: boolean } = {}) {
  const y = heightAt(x, z) - (look.sink ?? 0.35), old = m.frame, d = w * 0.62;
  const f = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(look.lean ?? m.rnd(-0.05, 0.02), turn, m.rnd(-0.05, 0.05), 'YXZ')), V(1, 1, 1));
  m.frame = old ? old.clone().multiply(f) : f;
  m.tide = y + h * 0.40;
  const front = (v: number) => d * (0.5 - 0.11 * (v / h)), c: P3[] = [];
  {
    for (let i = 0; i < 8; i++) {
      const v = i & 2 ? h : 0, hw = (w / 2) * (1 - 0.24 * (v / h)), slope = i & 2 ? (i & 1 ? -0.10 : 0.02) * h * 0.6 : 0;
      c.push([(i & 1 ? 1 : -1) * hw, v + slope, i & 4 ? front(v) : -d * (0.5 - 0.07 * (v / h))]);
    }
    m.hexa(c, { rough: 0.022, bevel: 0.055, chip: 0.22 });
  }
  if (look.wheel !== false) {
    const v = h * 0.66, R = w * 0.31, tilt = Math.atan((0.11 * d) / h);
    m.sunwheel(new THREE.Matrix4().compose(V(0.01, v, front(v) + 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - tilt, 0, 0)), V(1, 1, 1)), R, 0.065, { tint: 1.12, field: true });
  }
  m.frame = old;
  m.solid([x, y + h / 2, z], [w * 0.45, h / 2, d * 0.45], new THREE.Quaternion().setFromAxisAngle(UP, turn));
}
