import * as THREE from 'three';
import { DARK_U } from '../../../render/darkSky';
import { darkGL, darkTex, SCANS } from '../surfaces';
import { Mesher } from './mesh';
import { mix, n3, rng, smooth, type Rng } from './noise';

// Wood that turned to stone. Every trunk, limb, root and twig is a tube swept
// along a crooked path; the grain runs along it (`bark`: u round it, v along
// it), and where one is snapped the core shows, banded like an agate.
// Trees are grown leaning along +x; whoever plants them turns +x to leeward.

export interface Limb {
  pts: THREE.Vector3[];
  r: number[];
  /** 0 trunk, 1 bough, 2 branch, 3 twig, 4 sprig; roots are -1 (and their forks -2) */
  level: number;
  seed: number;
  /** ends snapped off, showing its core */
  snapped?: boolean;
  /** and so does its other end */
  both?: boolean;
  /** how deep the ridges run in it, as a share of its radius */
  flute: number;
  /** turns round itself, radians a metre */
  twist: number;
}
export interface Crystal {
  at: THREE.Vector3;
  up: THREE.Vector3;
  size: number;
}
export interface Skeleton {
  limbs: Limb[];
  crystals: Crystal[];
}
/** How finely a skeleton is made flesh. */
export interface Fine {
  /** sides of the tube, by level: roots, trunk, bough, branch, twig, sprig */
  sides: [number, number, number, number, number, number];
  /** share of a path's points kept */
  along: number;
  /** nothing is drawn thinner than this */
  least: number;
  /** share of each level left out altogether: branch, twig, sprig */
  drop: [number, number, number];
  /** root forks as well */
  forks: boolean;
  crystals: boolean;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const perp = (d: THREE.Vector3, r: Rng) => {
  const a = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d);
  return a.lengthSq() < 1e-6 ? V(0, 1, 0) : a.normalize();
};
const at = (l: Limb, t: number) => {
  const f = Math.min(l.pts.length - 1.0001, Math.max(0, t * (l.pts.length - 1))), i = Math.floor(f), u = f - i;
  return { p: l.pts[i]!.clone().lerp(l.pts[i + 1]!, u), d: l.pts[i + 1]!.clone().sub(l.pts[i]!).normalize(), r: mix(l.r[i]!, l.r[i + 1]!, u) };
};

const STEPS = [0, 13, 9, 6, 4], KINK = [0, 0.3, 0.42, 0.5, 0.5];
/** A crooked limb and everything that grows on it. */
function bough(out: Limb[], r: Rng, from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, level: number, lift: number, thin: number) {
  const n = STEPS[level]!, pts = [from.clone()], rs = [rad], d = dir.clone().normalize(), p = from.clone();
  const snapped = level <= 2 && r() < (level === 1 ? 0.2 : 0.12);
  const stop = snapped ? Math.max(3, Math.floor(n * (0.3 + r() * 0.3))) : n;
  let side = perp(d, r);
  for (let i = 1; i <= stop; i++) {
    // Straight a little way, then a hard turn: that is what makes old wood look old.
    if (r() < 0.45) side = perp(d, r);
    d.addScaledVector(side, KINK[level]! * (0.35 + r() * 0.9));
    d.x += [0, 0.2, 0.17, 0.1, 0.05][level]!;
    d.y += lift * (0.10 + 0.05 * i) - (level >= 3 ? 0.03 : 0);
    d.normalize();
    p.addScaledVector(d, (len / n) * (0.75 + r() * 0.5));
    pts.push(p.clone());
    rs.push(Math.max(0.007, rad * Math.pow(1 - (i / n) * 0.94, 0.85)));
  }
  const limb: Limb = { pts, r: rs, level, seed: r() * 1e4, snapped, flute: level === 1 ? 0.2 : 0.13, twist: (r() - 0.5) * 1.6 };
  out.push(limb);
  if (level >= 4) return;
  const kids = Math.round([0, 5.4, 4, 2.4][level]! * thin * (0.8 + r() * 0.4) * (snapped ? 0.5 : 1));
  let turn = r() * 6.28;
  for (let k = 0; k < kids; k++) {
    const t = mix(level === 1 ? 0.18 : 0.22, 0.98, (k + r() * 0.8) / kids), a = at(limb, t);
    turn += 2.4 + (r() - 0.5);
    const s = perp(a.d, r).applyAxisAngle(a.d, turn);
    const open = 0.55 + r() * 0.65;
    const nd = a.d.clone().multiplyScalar(Math.cos(open)).addScaledVector(s, Math.sin(open));
    const l = len * [0, 0.5, 0.5, 0.52][level]! * (1.12 - t * 0.55) * (0.65 + r() * 0.7);
    bough(out, r, a.p, nd, l, Math.max(0.011, a.r * (0.5 + r() * 0.22)), level + 1, lift * 0.75 + (r() - 0.45) * 0.35, thin);
  }
  // the leader forks at its tip
  if (!snapped && level <= 3) {
    const a = at(limb, 1);
    for (const s of [-1, 1]) bough(out, r, a.p, a.d.clone().addScaledVector(perp(a.d, r), 0.5 * s), len * 0.3, a.r * 0.95, Math.min(4, level + 2), lift, thin);
  }
}

export interface TreeKind {
  seed: number;
  /** radius at the foot, length of the trunk's own path */
  radius: number;
  length: number;
  /** degrees off upright: at the foot, and where it ends (90 is level) */
  lean: [number, number];
  boughs: number;
  roots: number;
  reach: number;
  crystals?: number;
  /** the trunk itself is snapped at this share of its length */
  snap?: number;
  /** fullness of the crown */
  thin?: number;
}

/** A tree that spent its life bending away from a light that never set. */
export function growTree(k: TreeKind): Skeleton {
  const r = rng(k.seed), limbs: Limb[] = [], crystals: Crystal[] = [], N = 44, R = k.radius;
  const pts: THREE.Vector3[] = [], rs: number[] = [], p = V(0, -0.5, 0), s1 = r() * 50, s2 = r() * 50;
  const last = Math.round(N * (k.snap ?? 1));
  for (let i = 0; i <= last; i++) {
    const t = i / N;
    pts.push(p.clone());
    const foot = 1 + 0.85 * Math.exp(-Math.max(0, p.y) / (R * 0.95));
    rs.push(Math.max(0.05, R * mix(1, 0.1, Math.pow(t, 0.8)) * foot));
    const a = (mix(k.lean[0], k.lean[1], smooth(0.08, 0.85, t)) + (n3(s1, t * 6, 0) - 0.5) * 38) * (Math.PI / 180);
    const b = (n3(s2, t * 5, 3) - 0.5) * 1.5;
    p.add(V(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b) + (n3(s2, t * 7, 9) - 0.5) * 0.35).normalize().multiplyScalar(k.length / N));
  }
  const trunk: Limb = { pts, r: rs, level: 0, seed: s1, flute: 0.3, twist: 0.32 * (r() < 0.5 ? -1 : 1), snapped: !!k.snap };
  limbs.push(trunk);

  // Boughs, mostly off the top of the arch and on toward the lee.
  for (let i = 0; i < k.boughs; i++) {
    const t = mix(0.3, 0.97, (i + r() * 0.7) / k.boughs), a = at(trunk, t);
    const s = V(0, 1, 0).addScaledVector(a.d, -a.d.y).normalize().applyAxisAngle(a.d, (i % 2 ? 1 : -1) * (0.25 + r() * 1.35));
    if (r() < 0.16) s.negate();
    const d = a.d.clone().multiplyScalar(0.75 + r() * 0.35).addScaledVector(s, 0.75);
    bough(limbs, r, a.p, d, k.length * (0.44 - t * 0.12) * (0.75 + r() * 0.5), a.r * (0.42 + r() * 0.2), 1, 0.35 * (r() - 0.35), k.thin ?? 1);
  }
  if (!k.snap) {
    const a = at(trunk, 1);
    for (let i = 0; i < 3; i++) bough(limbs, r, a.p, a.d.clone().addScaledVector(perp(a.d, r), 0.45), k.length * 0.24, a.r * 0.9, 2, (r() - 0.5) * 0.4, k.thin ?? 1);
  }

  // Roots: they start as ropes high in the trunk, wind down it, and snake off along the ground.
  const off = r() * 6.28;
  for (let i = 0; i < k.roots; i++) {
    const a0 = off + ((i + (r() - 0.5) * 0.55) / k.roots) * Math.PI * 2;
    const reach = k.reach * (0.5 + r() * 0.75) * (1 - 0.25 * Math.cos(a0)), thick = R * (0.25 + r() * 0.17);
    const top = 0.12 + r() * 0.3, q: THREE.Vector3[] = [], w: number[] = [], up = 13, sway = r() * 50, wind = trunk.twist * k.length;
    for (let j = 0; j < up; j++) {
      const t = mix(top * (k.snap ? Math.min(1, k.snap) : 1), 0.035, j / up), c = at(trunk, Math.min(1, t / (k.snap ?? 1)));
      const ang = a0 + wind * t * 0.8;
      const side = V(Math.cos(ang), 0, Math.sin(ang));
      side.addScaledVector(c.d, -side.dot(c.d)).normalize();
      q.push(c.p.addScaledVector(side, c.r * mix(0.72, 0.92, j / up)));
      w.push(thick * mix(0.16, 1, Math.pow(j / up, 0.7)));
    }
    const g = 19, foot = q[q.length - 1]!, r0 = Math.hypot(foot.x, foot.z);
    let head = a0;
    const pos = V(foot.x, 0, foot.z), hop = r() * 9;
    for (let j = 1; j <= g; j++) {
      const t = j / g;
      head += (n3(sway, t * 7, 1) - 0.5) * 1.15;
      head = mix(head, a0, 0.12);
      pos.x += Math.cos(head) * ((reach - r0) / g);
      pos.z += Math.sin(head) * ((reach - r0) / g);
      const rr = Math.max(0.02, thick * Math.pow(1 - t, 0.62));
      // it rides over the ground, dives, and comes up again
      const ride = foot.y * Math.pow(1 - t, 4.2) + rr * (0.35 + 0.95 * (n3(hop, t * 5.5, 2) - 0.36)) - 0.24 * smooth(0.72, 1, t);
      q.push(V(pos.x, ride, pos.z));
      w.push(rr);
    }
    const root: Limb = { pts: q, r: w, level: -1, seed: r() * 1e4, flute: 0.24, twist: (r() - 0.5) * 1.5 };
    limbs.push(root);
    for (let f = 0; f < 2; f++) {
      const t = 0.52 + r() * 0.3, c = at(root, t), h = Math.atan2(c.d.z, c.d.x) + (f ? 1 : -1) * (0.5 + r() * 0.5), fp: THREE.Vector3[] = [], fr: number[] = [], L = reach * (0.22 + r() * 0.2);
      for (let j = 0; j <= 8; j++) {
        const u = j / 8, bend = h + (n3(sway + f, u * 4, 5) - 0.5) * 1.8;
        const b: THREE.Vector3 = j ? fp[j - 1]!.clone().add(V((Math.cos(bend) * L) / 8, 0, (Math.sin(bend) * L) / 8)) : c.p.clone();
        const rr = Math.max(0.014, c.r * 0.6 * Math.pow(1 - u, 0.7));
        b.y = mix(c.p.y, rr * 0.3, Math.min(1, u * 2.5)) - 0.16 * smooth(0.6, 1, u);
        fp.push(b);
        fr.push(rr);
      }
      limbs.push({ pts: fp, r: fr, level: -2, seed: r() * 1e4, flute: 0.18, twist: 0 });
    }
  }
  for (let i = 0; i < (k.crystals ?? 0); i++) {
    const c = at(trunk, 0.06 + r() * 0.62), s = V(0, 1, 0).addScaledVector(c.d, -c.d.y * 0.98);
    if (s.lengthSq() < 0.05) s.set(-1, 0.3, r() - 0.5);
    s.normalize().applyAxisAngle(c.d, (r() - 0.5) * 2.1);
    crystals.push({ at: c.p.addScaledVector(s, c.r * 0.86), up: s.addScaledVector(c.d, (r() - 0.5) * 0.6).normalize(), size: 0.32 + r() * 0.5 });
  }
  return { limbs, crystals };
}

/** A trunk that came down: lies along x, both ends snapped, half sunk. */
export function growLog(seed: number, len: number, rad: number, crystals = 0): Skeleton {
  const r = rng(seed), limbs: Limb[] = [], out: Crystal[] = [], N = 22, pts: THREE.Vector3[] = [], rs: number[] = [], s = r() * 50;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push(V((t - 0.5) * len, rad * 0.62 + (n3(s, t * 3, 0) - 0.5) * rad * 0.9 - rad * 0.2 * t, (n3(s, t * 3, 7) - 0.5) * rad * 2.4));
    rs.push(rad * mix(1.12, 0.62, t) * (0.92 + 0.2 * n3(s, t * 6, 4)));
  }
  const log: Limb = { pts, r: rs, level: 0, seed: s, flute: 0.26, twist: 0.12, snapped: true, both: true };
  limbs.push(log);
  for (let i = 0; i < 6; i++) {
    const c = at(log, 0.2 + (i + r() * 0.8) * 0.12), a = (i % 2 ? 1 : -1) * (0.3 + r() * 1.35), side = V(0.5, Math.cos(a), Math.sin(a)).normalize();
    const L = rad * (0.6 + r() * r() * 3.2), q = [c.p.clone()], w = [c.r * 0.38], d = side.clone();
    for (let j = 1; j <= 5; j++) {
      d.addScaledVector(perp(d, r), 0.42).normalize();
      q.push(q[j - 1]!.clone().addScaledVector(d, L / 5));
      w.push(c.r * 0.38 * (1 - j * 0.13));
    }
    limbs.push({ pts: q, r: w, level: 1, seed: r() * 1e4, flute: 0.2, twist: 0.4, snapped: true });
  }
  for (let i = 0; i < crystals; i++) {
    const c = at(log, 0.1 + r() * 0.8), a = (r() - 0.5) * 1.9, u = V((r() - 0.5) * 0.7, Math.cos(a), Math.sin(a)).normalize();
    out.push({ at: c.p.addScaledVector(u, c.r * 0.85), up: u, size: 0.25 + r() * 0.45 });
  }
  return { limbs, crystals: out };
}

/** What is left standing after the burning: a tall splintered spire with a few stubs. */
export function growSpire(seed: number, tall: number, rad: number, lean = 0.05): Skeleton {
  const r = rng(seed), limbs: Limb[] = [], N = 20, pts: THREE.Vector3[] = [], rs: number[] = [], s = r() * 50;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = t * tall;
    pts.push(V(y * lean + (n3(s, t * 5, 0) - 0.5) * 0.5 * t, y - 0.35, (n3(s, t * 5, 5) - 0.5) * 0.5 * t));
    rs.push(Math.max(0.012, rad * Math.pow(1 - t, 0.72) * (1 + 0.9 * Math.exp(-y / (rad * 1.4)))));
  }
  const pole: Limb = { pts, r: rs, level: 0, seed: s, flute: 0.3, twist: 0.25 };
  limbs.push(pole);
  const n = 7 + Math.floor(r() * 7);
  for (let i = 0; i < n; i++) {
    const c = at(pole, 0.25 + 0.7 * r()), a = r() * 6.28, q = [c.p.clone()], w = [Math.max(0.014, c.r * 0.34)], d = V(Math.cos(a), 0.25 - r() * 0.5, Math.sin(a)).normalize(), L = 0.25 + r() * 1.15 * Math.min(1.3, tall / 9);
    for (let j = 1; j <= 4; j++) {
      d.addScaledVector(perp(d, r), 0.32).normalize();
      q.push(q[j - 1]!.clone().addScaledVector(d, L / 4));
      w.push(Math.max(0.006, w[0]! * (1 - j * 0.24)));
    }
    limbs.push({ pts: q, r: w, level: 2, seed: r() * 1e4, flute: 0.1, twist: 0 });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6 + r() * 0.1) * 6.28, L = rad * (3 + r() * 3.5), q: THREE.Vector3[] = [], w: number[] = [];
    for (let j = 0; j <= 7; j++) {
      const t = j / 7, d = rad * 0.75 + L * t, b = a + (n3(s + i, t * 3, 0) - 0.5) * 1.1;
      q.push(V(Math.cos(b) * d, rad * 2.1 * Math.pow(1 - t, 3) + 0.05 - 0.2 * t, Math.sin(b) * d));
      w.push(Math.max(0.015, rad * 0.36 * Math.pow(1 - t, 0.7)));
    }
    limbs.push({ pts: q, r: w, level: -1, seed: r() * 1e4, flute: 0.2, twist: 0 });
  }
  return { limbs, crystals: [] };
}

/** Thorn: a knee-high to head-high tangle of bare twigs. */
export function growThorn(seed: number, tall: number): Skeleton {
  const r = rng(seed), limbs: Limb[] = [];
  const stems = 3 + Math.floor(r() * 3);
  for (let i = 0; i < stems; i++) {
    const a = r() * 6.28;
    bough(limbs, r, V(Math.cos(a) * 0.05, -0.08, Math.sin(a) * 0.05), V(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55), tall * (0.7 + r() * 0.5), 0.022 + r() * 0.02, 2, 0.12, 1);
  }
  return { limbs, crystals: [] };
}
/** A few dropped sticks. */
export function growSticks(seed: number): Skeleton {
  const r = rng(seed), limbs: Limb[] = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, L = 0.25 + r() * 0.9, c = V((r() - 0.5) * 2.4, 0.015, (r() - 0.5) * 2.4), q: THREE.Vector3[] = [], w: number[] = [], b = 0.008 + r() * 0.018;
    for (let j = 0; j <= 4; j++) {
      q.push(c.clone().add(V(Math.cos(a) * L * (j / 4 - 0.5) + (r() - 0.5) * 0.07, 0.012 + r() * 0.04, Math.sin(a) * L * (j / 4 - 0.5) + (r() - 0.5) * 0.07)));
      w.push(b * (1 - j * 0.17));
    }
    limbs.push({ pts: q, r: w, level: 3, seed: r() * 1e4, flute: 0.1, twist: 0 });
  }
  return { limbs, crystals: [] };
}

// ---- flesh ----

const P = V(), Q = V(), T = V(), A = V(), B = V();
function sweep(m: Mesher, l: Limb, f: Fine) {
  const kind = l.level === -2 ? 0 : l.level + 1, sides = f.sides[kind]!;
  if (!sides) return;
  // Resample the path.
  const src = l.pts.length - 1, n = Math.max(l.level > 2 || f.along < 0.2 ? 1 : 2, Math.round(src * f.along * (f.along < 1 ? 1 : l.level === 0 ? 1.6 : l.level === 4 ? 0.5 : l.level === 3 ? 0.7 : 1)));
  const pts: THREE.Vector3[] = [], rad: number[] = [], len = [0];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * src, k = Math.min(src - 1, Math.floor(x)), t = x - k;
    const a = l.pts[Math.max(0, k - 1)]!, b = l.pts[k]!, c = l.pts[k + 1]!, d = l.pts[Math.min(src, k + 2)]!, t2 = t * t, t3 = t2 * t;
    // (Catmull-Rom, so the bends are bends)
    const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
    pts.push(V(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3));
    rad.push(Math.max(f.least * (l.level > 1 ? 1 - (0.6 * i) / n : 1), mix(l.r[k]!, l.r[k + 1]!, t)));
    if (i) len.push(len[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  }
  const mean = rad.reduce((a, b) => a + b, 0) / rad.length, round = 2 * Math.PI * mean;
  const uk = Math.max(1, Math.round(round / 1.05)), vk = 1 / (uk > 1 ? 1.05 : Math.min(1.05, Math.max(0.2, round)));
  // Rings, carried along without twisting on themselves.
  const rows = n + 1, w = sides + 1, start = m.count, grid = new Float32Array(rows * w * 3), cav = new Float32Array(rows * w);
  T.copy(pts[1]!).sub(pts[0]!).normalize();
  A.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize();
  const jag = l.snapped && kind >= 1 ? 1 : 0;
  for (let i = 0; i < rows; i++) {
    T.copy(pts[Math.min(n, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).normalize();
    A.addScaledVector(T, -A.dot(T)).normalize();
    B.crossVectors(T, A);
    const s = len[i]!, R = rad[i]!, end = i === n;
    for (let j = 0; j < w; j++) {
      const a = ((j % sides) / sides) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), tw = l.twist * s, ct = Math.cos(a + tw), st = Math.sin(a + tw);
      let k = 1, cv = 0;
      if (sides > 5) {
        // Ropes of grain with furrows between them, finer ropes laid over, all running with the limb.
        const g = Math.abs(2 * n3(ct * 2.7 + l.seed, st * 2.7, s * 0.16) - 1), h = Math.abs(2 * n3(ct * 6.4 + l.seed, st * 6.4 + 9, s * 0.42) - 1);
        const furrow = 1 - smooth(0, 0.42, g), fine = 1 - smooth(0, 0.5, h);
        const lump = n3(ct * 2 + 3, st * 2, s / (R * 1.5) + l.seed) - 0.5;
        // (a break goes through sound wood: the furrows close up toward it)
        const sound = jag && !l.level ? 1 - 0.62 * Math.max(smooth(3.2 * R, 0, len[n]! - s), l.both ? smooth(3.2 * R, 0, s) : 0) : 1;
        k += l.flute * sound * (0.42 + g * 0.55 - furrow * 1.35 - fine * 0.5) + lump * 0.26;
        if (sides > 30) k += (n3(ct * 14, st * 14 + l.seed, s * 1.3) - 0.5) * l.flute * sound * 0.6;
        cv = Math.max(0, 1 - furrow * 0.85 - fine * 0.4);
      } else cv = [0.7, 0.7, 0.6, 0.45, 0.32, 0.26][kind]!;
      P.copy(pts[i]!).addScaledVector(A, c * R * k).addScaledVector(B, q * R * k);
      if (jag && (end || (l.both && !i))) P.addScaledVector(T, (end ? R : -R) * (l.level ? [1, 1.8][l.level] ?? 2 : 0.8) * (n3(ct * 2.6, st * 2.6 + l.seed, 3 + i) * 1.3 + n3(ct * 8, st * 8 + l.seed, 5) * 0.35 - 0.68));
      const o = (i * w + j) * 3;
      grid[o] = P.x; grid[o + 1] = P.y; grid[o + 2] = P.z;
      cav[i * w + j] = cv;
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < w; j++) {
      const jj = j % sides, l1 = (i * w + ((jj + sides - 1) % sides)) * 3, r1 = (i * w + ((jj + 1) % sides)) * 3, u1 = (Math.max(0, i - 1) * w + j) * 3, d1 = (Math.min(n, i + 1) * w + j) * 3;
      P.set(grid[r1]! - grid[l1]!, grid[r1 + 1]! - grid[l1 + 1]!, grid[r1 + 2]! - grid[l1 + 2]!);
      Q.set(grid[d1]! - grid[u1]!, grid[d1 + 1]! - grid[u1 + 1]!, grid[d1 + 2]! - grid[u1 + 2]!);
      P.cross(Q).normalize();
      const o = (i * w + j) * 3;
      if (!(P.lengthSq() > 0.5)) P.set(grid[o]! - pts[i]!.x, grid[o + 1]! - pts[i]!.y, grid[o + 2]! - pts[i]!.z).normalize();
      m.vert(grid[o]!, grid[o + 1]!, grid[o + 2]!, P.x, P.y, P.z, (j / sides) * uk, len[i]! * vk + l.seed, cav[i * w + j]!, 0);
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < sides; j++) {
      const a = start + i * w + j, b = a + 1, c = a + w, d = c + 1;
      m.tri(a, b, c);
      m.tri(b, d, c);
    }
  if (jag) for (const e of l.both ? [n, 0] : [n]) {
  // The break: a splintered shell standing proud of a banded core.
  const R = rad[e]!, c0 = pts[e]!, rings = sides > 24 ? 8 : sides > 10 ? 4 : 2;
  T.copy(pts[e]!).sub(pts[e ? n - 1 : 1]!).normalize();
  let prev = m.count;
  const spot = (k: number, j: number) => {
    const o = (e * w + (j % sides)) * 3, u = k / rings, keep = 1 - u;
    P.set(grid[o]! - c0.x, grid[o + 1]! - c0.y, grid[o + 2]! - c0.z);
    const proud = P.dot(T);
    P.addScaledVector(T, -proud);
    const a = ((j % sides) / sides) * Math.PI * 2, x = Math.cos(a) * keep, y = Math.sin(a) * keep;
    const deep = k ? (n3(x * 2.7 + l.seed, y * 2.7, 1) - 0.62) * 0.95 + (n3(x * 7 + l.seed, y * 7, 2) - 0.5) * 0.24 : 0;
    P.multiplyScalar(keep * (k === 1 ? 0.97 : 1)).addScaledVector(T, k ? proud * Math.pow(keep, 2.5) * 0.45 + deep * R : proud).add(c0);
    return P;
  };
  const cap = new Float32Array((rings + 1) * w * 3);
  for (let k = 0; k <= rings; k++) for (let j = 0; j < w; j++) spot(k, j).toArray(cap, (k * w + j) * 3);
  const get = (v: THREE.Vector3, k: number, j: number) => v.fromArray(cap, (Math.min(rings, Math.max(0, k)) * w + ((j + sides) % sides)) * 3);
  const C = V(), D = V();
  for (let k = 0; k <= rings; k++)
    for (let j = 0; j < w; j++) {
      get(C, k, j + 1).sub(get(Q, k, j - 1));
      get(D, k + 1, j).sub(get(Q, k - 1, j));
      C.cross(D).normalize();
      if (!e) C.negate();
      if (C.dot(T) < 0.15 || !(C.lengthSq() > 0.5)) C.addScaledVector(T, 0.9).normalize();
      const a = (j / sides) * Math.PI * 2, keep = 1 - k / rings;
      get(P, k, j);
      m.vert(P.x, P.y, P.z, C.x, C.y, C.z, Math.cos(a) * keep, Math.sin(a) * keep, 1, 1);
    }
  for (let k = 0; k < rings; k++)
    for (let j = 0; j < sides; j++) {
      const a = prev + k * w + j, b = a + 1, c = a + w, d = c + 1;
      e ? m.tri(a, b, c) : m.tri(a, c, b);
      if (k < rings - 1) e ? m.tri(b, d, c) : m.tri(b, c, d);
    }
  }
}

/** One six-sided quartz point, flat-faced. */
function quartz(m: Mesher, at: THREE.Vector3, up: THREE.Vector3, h: number, r: number, seed: number) {
  const x = V(up.y, -up.x, 0.3).cross(up).normalize(), y = V().crossVectors(up, x), ring = (i: number, k: number, hh: number) => {
    const a = (i / 6) * Math.PI * 2 + seed;
    return at.clone().addScaledVector(x, Math.cos(a) * r * k).addScaledVector(y, Math.sin(a) * r * k).addScaledVector(up, hh);
  };
  const face = (...q: [THREE.Vector3, number, number][]) => {
    const n = V().crossVectors(q[1]![0].clone().sub(q[0]![0]), q[2]![0].clone().sub(q[0]![0])).normalize();
    const s = q.map(([p, t, across]) => m.vert(p.x, p.y, p.z, n.x, n.y, n.z, t, seed, across, 2));
    for (let i = 2; i < s.length; i++) m.tri(s[0]!, s[i - 1]!, s[i]!);
  };
  const tip = at.clone().addScaledVector(up, h).addScaledVector(x, r * 0.25 * Math.sin(seed * 7));
  for (let i = 0; i < 6; i++) {
    const s = h * (0.70 + 0.09 * Math.sin(seed * 3 + i * 2.1)), s2 = h * (0.70 + 0.09 * Math.sin(seed * 3 + ((i + 1) % 6) * 2.1));
    const a = ring(i, 1, -h * 0.15), b = ring(i + 1, 1, -h * 0.15), c = ring(i + 1, 0.86, s2), d = ring(i, 0.86, s);
    face([a, 0, 0], [b, 0, 1], [c, 0.8, 1], [d, 0.8, 0]);
    face([d, 0.8, 0], [c, 0.8, 1], [tip, 1, 0.5]);
  }
}
export function cluster(m: Mesher, c: Crystal, seed: number, many = 9) {
  const r = rng(seed);
  for (let i = 0; i < many; i++) {
    const s = c.size * (i ? 0.25 + r() * 0.6 : 1), side = perp(c.up, r), off = i ? c.size * (0.15 + r() * 0.42) : 0;
    quartz(m, c.at.clone().addScaledVector(side, off), c.up.clone().addScaledVector(side, i ? 0.25 + r() * 0.55 : 0.05).normalize(), s, s * (0.13 + r() * 0.07), r() * 6);
  }
}

export function flesh(s: Skeleton, f: Fine, seed = 1) {
  const m = new Mesher(), r = rng(seed);
  for (const l of s.limbs) {
    const keep = r();
    if (l.level >= 2 && keep < f.drop[Math.min(2, l.level - 2)]!) continue;
    if (l.level === -2 && !f.forks) continue;
    sweep(m, l, f);
  }
  if (f.crystals) s.crystals.forEach((c, i) => cluster(m, c, seed * 31 + i));
  return m.build();
}

/** Petrified bark, agate where it is broken, quartz where it has grown: one material for all of it. */
export function woodMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.name = 'dark-wood';
  m.userData.styleSoftness = 0;
  const uniforms = { ...DARK_U, dMap: { value: darkTex(SCANS.bark[0]) }, dNor: { value: darkTex(SCANS.bark[1], true) }, dMap2: { value: darkTex(SCANS.slate[0]) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 bark; varying vec4 vBk; varying vec3 vDW, vDN, vOb;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
        #ifdef USE_INSTANCING
          mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); w=instanceMatrix*w;
        #endif
        vDW=(modelMatrix*w).xyz; vDN=mat3(modelMatrix)*n; vBk=bark; vOb=position; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec4 vBk; varying vec3 vDW, vDN, vOb;
      uniform sampler2D dMap, dNor, dMap2;
      ${darkGL}
      float dRough=.9; vec3 dn, dGlow=vec3(0.);
      vec3 agate(vec2 q,vec3 o,out float gloss){
        float d=length(q);
        float w=d+.20*(dN(vec3(q*2.1,o.x*.7+3.))-.5)+.08*(dN(vec3(q*6.,o.y))-.5)+.02*(dN(vec3(q*23.,2.))-.5);
        float broad=dN(vec3(w*8.5,o.y*.3,1.)), fine=dN(vec3(w*31.,3.,o.x*.2)), hair=dN(vec3(w*92.,7.,7.));
        vec3 c=mix(vec3(.235,.175,.21),vec3(.62,.49,.37),smoothstep(.28,.6,broad));
        c=mix(c,vec3(.42,.165,.06),smoothstep(.55,.78,fine)*.8);
        c=mix(c,vec3(.64,.55,.46),smoothstep(.70,.86,broad*.6+fine*.4)*.8);
        c*=.72+.5*hair;
        c=mix(c,vec3(.55,.50,.50),(1.-smoothstep(.10,.24,w))*.7*smoothstep(.3,.7,dN(o*23.)));
        c=mix(c,vec3(.050,.030,.022),smoothstep(.93,1.02,w));
        gloss=mix(.20,.9,smoothstep(.93,1.,w));
        return c;
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 N=normalize(vDN)*(gl_FrontFacing?1.:-1.), col; dn=N;
      float dDist=length(vViewPosition);
      if(vBk.w>1.5){
        // Quartz: you see through it. The sight line bends going in, meets a far
        // facet, and comes out (or is thrown back) toward sky, sun or ground.
        vec3 eye=normalize(vDW-cameraPosition), sun=mix(vec3(1.7,.95,.62),vec3(2.6,.80,.22),dkNight);
        // (the facet's own frame: T across it, U up the crystal)
        vec3 px=dFdx(vDW), py=dFdy(vDW), p1=cross(py,N), p2=cross(N,px), T=normalize(p1*dFdx(vBk.z)+p2*dFdy(vBk.z)+1e-7), U=cross(N,T);
        U*=sign(dot(U,p1*dFdx(vBk.x)+p2*dFdy(vBk.x))+1e-9);
        vec3 seen=vec3(0.); float veil=smoothstep(.42,.05,vBk.x), edge=0.;
        for(int i=0;i<2;i++){
          vec3 r=refract(eye,N,i==0?.655:.635); float deep=max(.22,-dot(r,N));
          float across=vBk.z+dot(r,T)/deep*1.55, along=vBk.x+dot(r,U)/deep*.32, f=clamp(floor(across),-2.,2.), w=fwidth(across)*.9+.004;
          float turn=f*1.0472; vec3 far=-N*cos(turn)+T*sin(turn); far=normalize(far+U*(along>.80?.75:0.));
          vec3 o=refract(r,-far,1.54); if(dot(o,o)<.01){ o=reflect(r,-far); vec3 o2=refract(o,N,1.54); if(dot(o2,o2)>.01) o=o2; }
          float near=min(fract(across),1.-fract(across)); edge+=.5*(smoothstep(w*1.6,0.,near)+.6*smoothstep(fwidth(along)*1.4+.003,.0,abs(along-.80))+.30*smoothstep(.22,0.,near));
          vec3 sky=mix(mix(vec3(.36,.085,.075),vec3(.085,.014,.02),smoothstep(-.02,.5,o.y)),vec3(.026,.006,.004),dkNight);
          vec3 low=mix(vec3(.085,.050,.044),vec3(.070,.024,.012),dkNight);
          float s=max(0.,dot(o,dkSun));
          seen+=.5*(mix(low,sky,smoothstep(-.12,.10,o.y))*(.8+.4*dN(vec3(o.xy*7.,o.z*7.)))+sun*(pow(s,8.)*.055+pow(s,70.)*.9));
        }
        seen+=edge*mix(vec3(.20,.13,.12),vec3(.30,.115,.05),dkNight)*.75*smoothstep(.25,.75,dN(vOb*5.+eye*2.));
        // (what lies behind it, broken up by the bending)
        seen*=.45+1.1*smoothstep(.25,.8,dN(vec3(vOb.xz*3.+eye.xz*4.,vOb.y*1.3+N.x*5.)));
        // Wisps and a healed crack or two inside it, thick at the root.
        float wisp=smoothstep(.60,.82,dN(vOb*11.+eye*1.5)*.65+dN(vOb*29.+eye*4.)*.35), crack=smoothstep(.05,.0,abs(dN(vOb*3.7+vBk.y)-.5))*smoothstep(.45,.6,dN(vOb*7.));
        float milk=clamp(veil*.75+wisp*.35+crack*.4,0.,1.), rim=pow(1.-abs(dot(eye,N)),3.);
        col=mix(vec3(.018,.016,.017),vec3(.36,.32,.31),milk);
        float through=pow(max(0.,dot(eye,dkSun)),2.);
        dGlow=seen*mix(vec3(1.),vec3(.90,.86,.88),veil)*(1.-milk*.75)*(1.-rim*.6)+sun*milk*(.02+through*.09);
        dRough=.045+.30*milk;
        dn=N;
      } else if(vBk.w>.5){
        float gl; col=agate(vBk.xy,vOb,gl); dRough=gl;
        dn=normalize(N+(vec3(dF(vOb*3.1),dF(vOb*3.1+9.),dF(vOb*3.1+18.))-.5)*.55);
        col*=.75+.25*smoothstep(-.2,.5,N.y+.4);
      } else {
        vec2 uv=vBk.xy;
        vec3 px=dFdx(vDW), py=dFdy(vDW); vec2 ux=dFdx(uv), uy=dFdy(uv);
        vec3 p1=cross(py,N), p2=cross(N,px), Tn=p1*ux.x+p2*uy.x, Bn=p1*ux.y+p2*uy.y;
        float inv=inversesqrt(max(max(dot(Tn,Tn),dot(Bn,Bn)),1e-20)); Tn*=inv; Bn*=inv;
        float close=1.-smoothstep(30.,110.,dDist);
        vec3 a=texture2D(dMap,uv).rgb, b=texture2D(dMap,uv*vec2(1.,.43)+vec2(.37,.11)).rgb;
        float la=dot(a,vec3(.2126,.7152,.0722))/.09, lb=dot(b,vec3(.2126,.7152,.0722))/.09;
        vec3 na=texture2D(dNor,uv).xyz*2.-1., nb=texture2D(dNor,uv*vec2(1.,.43)+vec2(.37,.11)).xyz*2.-1.;
        vec3 nc=texture2D(dNor,uv*vec2(3.,2.2)+vec2(.13,.71)).xyz*2.-1.;
        vec2 t=(na.xy*1.7+nb.xy*1.3+nc.xy*.8*close)*mix(.45,1.,close);
        dn=normalize(N+(Tn*t.x+Bn*t.y)*1.05);
        float ridge=clamp(la*.62+lb*.38,0.,2.4);
        // Stone, not wood: near-black in the furrows, ashen on the ridges.
        float drift=dF(vDW*.55+3.);
        vec3 pale=mix(vec3(.112,.094,.084),vec3(.170,.150,.138),smoothstep(.35,.65,drift));
        col=mix(vec3(.020,.0165,.0155),pale,clamp(pow(ridge,1.8)*.74,0.,1.35));
        col=mix(col,col*vec3(1.45,.93,.66),smoothstep(.55,.75,dF(vDW*.9+21.))*.3);
        col*=mix(.30,1.12,vBk.z);
        dRough=mix(.92,.70,smoothstep(.6,1.4,ridge));
        if(dDist<70.){
          vec2 li=dLichen(vDW*2.1)*smoothstep(-.35,.6,N.y+.3*(ridge-1.))*smoothstep(.25,1.05,ridge+.35*dN(vDW*19.)-.15)*(1.-smoothstep(45.,70.,dDist));
          col=mix(col,vec3(.33,.345,.30)*(.45+.55*ridge),li.x*.72);
          col=mix(col,vec3(.36,.165,.045)*(.4+.5*ridge),li.y*.42);
          dRough=mix(dRough,1.,max(li.x,li.y));
        }
        // The sun behind it runs like a wire along its edges.
        vec3 eye=normalize(vDW-cameraPosition);
        dGlow+=mix(vec3(.42,.12,.085),vec3(1.,.17,.035),dkNight)*pow(1.-abs(dot(eye,dn)),3.)*pow(max(0.,dot(eye,dkSun)),2.)*max(0.,.35+dot(dn,dkSun))*vBk.z*mix(.10,.34,dkNight);
        // the foot is stained by the ash it stands in
        col*=mix(.62,1.,smoothstep(-.1,1.1,vOb.y));
      }
      diffuseColor.rgb*=col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=dRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(dn,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => 'dark-wood';
  return m;
}
