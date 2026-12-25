import * as THREE from 'three';
import { rubble } from '../masonry/build';
import { Mason, noise3, type P3 } from '../masonry/mason';
import { darkHeightAt } from './index';
import { lands, STAIR_W, tierFoot, tierStair, tierTop, TIERS, FALL_U, pathOut, PATH_W } from './gravewoodLand';

// What was built on the Gravewood's own landforms, before the flowstone ran
// over it: retaining walls, two great buttresses with the wheel on them,
// stairs from terrace to terrace, and the aqueducts that fed the pool.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const E = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/** A frame on the terraces' line: +x along it (west to east), +z out of the hill toward the pool. */
function stand(u: number, d: number, y: number) {
  const s = lands().terraces, a = s.point(u - 0.5, d), b = s.point(u + 0.5, d), p = s.point(u, d), t = b.sub(a).setY(0).normalize();
  return { m: new THREE.Matrix4().makeBasis(t, V(0, 1, 0), V(-t.z, 0, t.x).negate()).setPosition(p.x, y, p.z), p, yaw: Math.atan2(-t.z, t.x) };
}

/** A sloping buttress against the hill with the sunwheel in a sunk panel, cornice on top, its foot stained black. */
function buttress(s: Mason, u: number, d: number, y: number, h: number) {
  const at = stand(u, d, y), w0 = 5.1, w1 = 3.9, D = 5, lean = h * 0.2, old = s.frame;
  s.frame = at.m;
  s.tide = y + h * 0.36;
  const half = (v: number) => w0 + (w1 - w0) * (v / h), front = (v: number) => D / 2 - lean * (v / h);
  const panel = { u0: 0.5 - 0.3, u1: 0.5 + 0.3, v0: h * 0.46, v1: h * 0.84 }, rows = Array.from({ length: 30 }, () => 0.72 * s.rnd(0.85, 1.15));
  s.courses({ F: (a, v) => V((a * 2 - 1) * half(v), v - 1.2, front(v)), inward: () => V(0, 0, -1), width: w0 * 2, height: h + 1.2, rows, len: 1.5, depth: 0.8, quoin: [0.8, 0.8, 0], cuts: [{ ...panel, v0: panel.v0 + 1.2, v1: panel.v1 + 1.2 }], near: 0.02, look: { tint: 1.06 } });
  for (const k of [-1, 1]) s.courses({ F: (a, v) => V(k * half(v), v - 1.2, front(v) - (k > 0 ? a : 1 - a) * (D + 1.5)), inward: () => V(-k, 0, 0), width: D + 1.5, height: h + 1.2, rows, len: 1.4, depth: 0.8, quoin: k > 0 ? [0.8, 0, 1] : [0, 0.8, 1], look: { tint: 0.98 } });
  // The sunk panel: a back wall, and the wheel standing off it.
  s.courses({ F: (a, v) => V((a * 2 - 1) * half(h * 0.65) * 0.66, h * 0.44 + v, front(h * 0.44 + v) - 0.42), inward: () => V(0, 0, -1), width: 6, height: h * 0.42, course: 0.8, len: 1.7, depth: 0.5, look: { tint: 0.86 } });
  const R = h * 0.145, tilt = Math.atan2(lean, h);
  s.sunwheel(new THREE.Matrix4().compose(V(0, h * 0.65, front(h * 0.65) - 0.32), new THREE.Quaternion().setFromEuler(E(Math.PI / 2 - tilt, 0, 0)), V(1, 1, 1)), R, 0.26, { tint: 1.16 });
  { const c: P3[] = []; for (let i = 0; i < 8; i++) { const v = i & 2 ? h - 0.6 : 0; c.push([(i & 1 ? 1 : -1) * (half(v) - 0.6), v, i & 4 ? front(v) - 0.9 : front(v) - D - 1]); } s.hexa(c, { tint: 0.4 }); }
  // Frieze and cornice, in two steps, stones missing.
  for (const [v, out, t, n] of [[h - 0.05, 0.22, 0.5, 7], [h + 0.45, 0.5, 0.62, 6], [h + 1.05, 0.12, 0.7, 7]] as const) for (let i = 0; i < n; i++) { if (s.r() < (v > h + 1 ? 0.35 : 0.06)) continue; const w = ((w1 + out) * 2) / n; s.stone([-(w1 + out) + (i + 0.5) * w, v + t / 2, front(h) + out - 0.8], [w - 0.02, t, 1.7], E(0, 0, 0), { rough: 0.06, bevel: 0.08, chip: 0.35, skew: 0.012, tint: 1.08 }); }
  s.frame = old;
  const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), at.yaw);
  for (let i = 0; i < 3; i++) { const v = (h * (i + 0.5)) / 3, c = V(0, v, front(v) - D / 2 - 0.4).applyMatrix4(at.m); s.solid([c.x, c.y, c.z], [half(v), h / 6 + 0.1, D / 2 + 0.4], q); }
}

/** Coursed retaining wall over a stretch of one tier's face, pilasters along it, broken down toward its ends. */
function facing(s: Mason, i: number, u0: number, u1: number, keep: (t: number) => number) {
  const land = lands().terraces, len = land.length, W = u1 - u0, out = 1.05, p = V(0, 0, 0);
  const foot = (u: number) => tierFoot(u, i) - out, y0 = (u: number) => (i ? tierTop(u, i - 1, len) : land.point(u, foot(u), p).y) - 0.7, top = (u: number) => tierTop(u, i, len) + 0.5;
  let base = 1e9, high = -1e9;
  for (let k = 0; k <= 20; k++) { const u = u0 + (W * k) / 20; base = Math.min(base, y0(u)); high = Math.max(high, top(u)); }
  // (one straight-ish line of wall: the tier's own lobes smoothed away behind it)
  const line = (t: number) => { let d = 1e9; for (let k = -4; k <= 4; k++) d = Math.min(d, foot(u0 + W * Math.max(0, Math.min(1, t + k * 0.06)))); return d; }, L = Array.from({ length: 33 }, (_, k) => line(k / 32));
  const at = (t: number) => { const x = Math.max(0, Math.min(31.999, t * 32)), k = Math.floor(x); return L[k]! + (L[k + 1]! - L[k]!) * (x - k); };
  const F = (t: number, v: number) => { const q = land.point(u0 + W * t, at(t) + v * 0.07); return q.setY(base + v); }, n = (t: number) => { const a = land.point(u0 + W * t, at(t)), b = land.point(u0 + W * t, at(t) + 1); return b.sub(a).setY(0).normalize(); };
  const lost = (t: number) => Math.min(1, keep(t) + (noise3(t * 7, i * 3 + 1, 5) - 0.5) * 0.35), H = high - base;
  s.tide = base + H * 0.55;
  s.courses({ F, inward: (t) => n(t), width: W * 1.02, height: H, course: 0.78, len: 1.55, depth: 0.9, loose: 0.03, near: 0.02, top: (t) => (top(u0 + W * t) - base) * lost(t), look: { tint: 0.96 } });
  for (let k = 0; k < Math.floor(W / 6.5); k++) {
    const t = (k + 0.5) / Math.floor(W / 6.5), hgt = (top(u0 + W * t) - base) * Math.min(1, lost(t)) - 0.4;
    if (hgt < 2) continue;
    const a = n(t), side = V(-a.z, 0, a.x);
    s.courses({ F: (q, v) => F(t, v).addScaledVector(a, -0.45 + v * 0.02).addScaledVector(side, (0.5 - q) * 1.5), inward: () => a, width: 1.5, height: hgt, course: 0.78, len: 1.5, depth: 0.6, near: 0.03, look: { tint: 1.08 } });
  }
  for (let k = 0; k < W / 2.4; k++) { const t = (k + 0.5) / (W / 2.4), hgt = Math.max(0.6, (top(u0 + W * t) - base) * lost(t)), c = F(t, hgt / 2), a = n(t); s.solid([c.x + a.x * 0.3, c.y, c.z + a.z * 0.3], [1.35, hgt / 2, 0.55], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(a.x, a.z))); }
}

/** A row of round arches on square piers, going along, one end snapped off in the air. */
function aqueduct(s: Mason, a: [number, number], b: [number, number], top: number, spans: number, snapped: 0 | 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), span = L / spans, pier = 1.25, r = span / 2 - pier, deep = 1.35, spring = top - r - 1.7, old = s.frame, q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw);
  s.frame = new THREE.Matrix4().compose(V(a[0], 0, a[1]), q, V(1, 1, 1));
  const ground = (x: number) => darkHeightAt(a[0] + ((b[0] - a[0]) * x) / L, a[1] + ((b[1] - a[1]) * x) / L), gone = snapped ? spans - 1 : 0;
  s.tide = -10;
  for (let i = 0; i <= spans; i++) {
    if (i === (snapped ? spans : 0)) continue; // (the arch that reached for it is still there, half of it)
    const x = i * span, y = ground(x) - 1.5, h = spring - y;
    if (h < 0.5) continue;
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const w = nx ? deep : pier, dd = nx ? pier : deep, k = (v: number) => 1 + 0.1 * (1 - v / h);
      s.courses({ F: (u, v) => V(x + nx * dd * k(v) - nz * (1 - u * 2) * -w * k(v), y + v, nz * dd * k(v) + nx * (1 - u * 2) * w * k(v)), inward: () => V(-nx, 0, -nz), width: w * 2, height: h, course: 0.8, len: 1.35, depth: 0.7, quoin: [0.35, 0.35, nx ? 1 : 0], look: { tint: 1.0 } });
    }
    for (const [o, t] of [[0.32, 0.4], [0.16, 0.35]] as const) s.stone([x, spring - (o > 0.2 ? 0.2 : 0.56), 0], [(pier + o) * 2, t, (deep + o) * 2], E(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.3, tint: 1.05 });
    const c = V(x, y + h / 2, 0).applyMatrix4(s.frame);
    s.solid([c.x, c.y, c.z], [pier * 1.05, h / 2, deep * 1.05], q);
  }
  for (let i = 0; i < spans; i++) {
    const cx = (i + 0.5) * span, broke = i === gone, n = 13;
    // The ring of the arch.
    for (let k = 0; k < n; k++) {
      const p = snapped ? k : n - 1 - k;
      if (broke && p < 4) continue; // (k runs from the +x springing round to the -x one)
      const a0 = (k / n) * Math.PI + 0.004, a1 = ((k + 1) / n) * Math.PI - 0.004, c: P3[] = [], R1 = r + 0.85 + s.rnd(-0.03, 0.05), jag = broke && p < 6 ? s.rnd(-0.25, 0.25) : 0;
      for (let e = 0; e < 8; e++) { const A = e & 1 ? a1 : a0, R = e & 2 ? R1 : r; c.push([cx + Math.cos(A) * R, spring + Math.sin(A) * R + jag * 0.4, (e & 4 ? 1 : -1) * (deep + 0.04) + jag]); }
      s.hexa(c, { rough: broke ? 0.06 : 0, bevel: 0.04, chip: 0.15, tint: 1.06 });
    }
    // Spandrels: courses up to the channel, cut round the arch.
    for (const nz of [1, -1]) {
      for (let v = 0; v < top - spring - 0.62; v += 0.62) for (let x = -span / 2; x < span / 2 - 0.05; ) {
        const w = Math.min(s.rnd(0.9, 1.6), span / 2 - x), m0 = x, m1 = x + w;
        x += w;
        const edge = Math.max(0, r + 0.8) ** 2 - (v + 0.3) ** 2, e = edge > 0 ? Math.sqrt(edge) : 0;
        for (const [l, h] of [[m0, Math.min(m1, -e)], [Math.max(m0, e), m1]] as const) {
          if (h - l < 0.12 || (e === 0 && l !== m0 && h !== m1)) continue;
          if (broke && (snapped ? l > -r * 0.2 + s.rnd(-1, 0.7) + v * 0.35 : h < r * 0.2 + s.rnd(-0.7, 1) - v * 0.35)) continue;
          const c: P3[] = [], z = deep - 0.02 + s.rnd(-0.02, 0.02);
          for (let q2 = 0; q2 < 8; q2++) c.push([cx + (q2 & 1 ? h - 0.005 : l + 0.005), spring + v + (q2 & 2 ? 0.612 : 0.005), nz * (q2 & 4 ? z : 0)]);
          s.hexa(c, { bevel: 0.03, chip: 0.12, tint: 0.98 });
        }
      }
    }
    // String course, the water channel, its broken lip.
    const from = broke && !snapped ? 0.52 : 0, to = broke && snapped ? 0.46 : 1, m = Math.max(1, Math.round((span * (to - from)) / 1.6));
    for (let k = 0; k < m; k++) {
      const x = cx - span / 2 + span * (from + ((to - from) * (k + 0.5)) / m), w = (span * (to - from)) / m, last = broke && (snapped ? k === m - 1 : k === 0), sag = last ? 0.22 : 0;
      s.stone([x, top - 0.25 - sag, 0], [w - 0.015, 0.45, deep * 2 + 0.7], E(0, 0, last ? (snapped ? -0.13 : 0.13) : 0), { rough: 0.05, bevel: 0.07, chip: 0.3, skew: 0.015, tint: 1.08 });
      for (const nz of [1, -1]) if (s.r() > 0.16) s.stone([x, top + 0.28 - sag, nz * (deep - 0.12)], [w - 0.03, 0.62 + s.rnd(-0.06, 0.05), 0.6], E(0, 0, last ? (snapped ? -0.13 : 0.13) : 0), { rough: 0.06, bevel: 0.08, chip: 0.4, skew: 0.03, tint: 1 });
    }
    const w = span * (to - from), c = V(cx - span / 2 + span * from + w / 2, top - 0.5, 0).applyMatrix4(s.frame);
    s.solid([c.x, c.y, c.z], [w / 2, 0.6, deep + 0.3], q);
  }
  s.frame = old;
}

/** Worn steps up one tier. */
function stair(s: Mason, i: number) {
  const land = lands().terraces, u = tierStair(i), d0 = tierFoot(u, i) - 0.2, end = lands().terraces.length;
  const y0 = land.point(u, d0 - 0.3).y, y1 = tierTop(u, i, end);
  let d = d0;
  s.tide = y0 - 10;
  // Step along the slope the land has there, a tread every time it has risen by one.
  for (let y = y0, k = 0; y < y1 - 0.12 && k < 60 && d < d0 + 30; k++) {
    while (d < d0 + 30 && land.point(u, d).y < y + 0.1) d += 0.06;
    const a = land.point(u - STAIR_W * 0.86, d), b = land.point(u + STAIR_W * 0.86, d), c = land.point(u, d + 1), mid = V((a.x + b.x) / 2, 0, (a.z + b.z) / 2), into = c.sub(land.point(u, d)).setY(0).normalize();
    y += 0.29;
    if (s.r() > 0.05) s.stone([mid.x + into.x * 0.12, y - 0.2, mid.z + into.z * 0.12], [Math.hypot(b.x - a.x, b.z - a.z) * s.rnd(0.94, 1.04), 0.52, 0.86], E(s.rnd(-0.015, 0.015), Math.atan2(into.x, into.z), s.rnd(-0.02, 0.02)), { rough: 0.05, bevel: 0.07, chip: 0.4, skew: 0.02, tint: 0.98 });
  }
}

export interface LandPart { name: string; far?: number; shadow?: boolean; lay(s: Mason, ash: Mason, bronze: Mason): void }
export const LAND_PARTS: LandPart[] = [
  {
    name: 'buttresses',
    lay(s) {
      const land = lands().terraces, p = V(0, 0, 0);
      for (const [k, h] of [[-1, 10.6], [1, 12.4]] as const) { const u = FALL_U + k * 33, d = 4.4, y = land.point(u, d - 3, p).y; buttress(s, u, d, y - 0.3, h); }
    },
  },
  {
    name: 'retaining',
    lay(s) {
      facing(s, 1, FALL_U - 58, FALL_U - 38.6, (t) => 0.45 + t * 0.6);
      facing(s, 1, FALL_U + 38.6, FALL_U + 60, (t) => 1.05 - t * 0.6);
      facing(s, 1, FALL_U - 27.6, FALL_U - 17, (t) => 1.05 - t * 0.75);
      facing(s, 3, FALL_U + 24, FALL_U + 46, (t) => 0.5 + Math.sin(t * Math.PI) * 0.5);
      facing(s, 4, FALL_U - 50, FALL_U - 30, (t) => 0.55 + Math.sin(t * Math.PI) * 0.4);
    },
  },
  { name: 'terrace-stairs', far: 260, lay(s) { for (let i = 0; i < TIERS; i++) stair(s, i); } },
  {
    name: 'aqueducts', far: 1200,
    lay(s) {
      const land = lands().terraces, at = (u: number, d: number): [number, number] => { const p = land.point(FALL_U + u, d); return [p.x, p.z]; };
      const w = at(-13, 59), w2 = at(-50, 78), e = at(9, 62), e2 = at(40, 74);
      aqueduct(s, w2, w, 40.5, 7, 1);
      aqueduct(s, e, e2, 52, 5, 0);
    },
  },
  {
    name: 'terrace-fallen', far: 200,
    lay(s) {
      const land = lands().terraces;
      for (const [u, d, r, n, big, heap] of [[-36, -1, 5, 44, 1.5, 0.5], [30, -1.5, 5, 40, 1.4, 0.5], [-15, 12, 4, 30, 1.3, 0.4], [20, 22, 4, 26, 1.4, 0.3], [-24, 30, 4, 26, 1.2, 0.3], [-14, 50, 5, 34, 1.6, 0.5], [11, 55, 5, 34, 1.6, 0.4], [48, 6, 5, 30, 1.2, 0.3], [-52, 5, 5, 30, 1.2, 0.3]] as const) { const p = land.point(FALL_U + u, d); rubble(s, p.x, p.z, r, n, big, heap, { solid: d > 0 }); }
    },
  },
  {
    // Somebody built up the outer edge of the canyon path once, and marked it with cairns.
    name: 'canyon-path', far: 160,
    lay(s) {
      const c = lands().canyon, p = V(0, 0, 0);
      s.rgb = [1.12, 0.82, 0.68];
      for (let u = c.length * 0.14; u < c.length * 0.72; u += 1.15) {
        if (noise3(u * 0.13, 4, 2) < 0.5) continue;
        c.point(u, pathOut(u) - PATH_W / 2 + 0.35, p);
        s.tide = -60;
        const k = s.rnd(0.5, 1);
        s.stone([p.x, p.y + 0.12 * k, p.z], [k * 1.2, k * 0.6, k * 0.85], E(s.rnd(-0.15, 0.15), s.r() * 6, s.rnd(-0.15, 0.15)), { rough: 0.09, bevel: 0.1, chip: 0.4, skew: 0.15 });
      }
      for (const t of [0.06, 0.2, 0.36, 0.5, 0.63, 0.78]) {
        const u = c.length * t;
        c.point(u, pathOut(u) + PATH_W / 2 - 0.5, p);
        for (let k = 0, y = p.y, w = 0.95; k < 7; k++, w *= 0.84) { const h = w * 0.36; s.stone([p.x + s.rnd(-0.05, 0.05), y + h / 2, p.z + s.rnd(-0.05, 0.05)], [w, h, w * 0.85], E(s.rnd(-0.06, 0.06), s.r() * 6, s.rnd(-0.06, 0.06)), { rough: 0.06, bevel: 0.1, chip: 0.3, skew: 0.12 }); y += h * 0.94; }
      }
      s.rgb = [1, 1, 1];
    },
  },
];
