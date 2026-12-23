import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import type { P2 } from '../../portCity';
import { Mason, TINT, mix, tone, type Colour, type Mat, type V3 } from './mason';

// Sea works: long walls that follow a curved shoreline, and the rocks at their feet.

/** A line shifted sideways: + is to the right of its direction (south of an eastbound line). */
export function shift(line: readonly P2[], d: number): P2[] {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    let u0 = p[0] - a[0], v0 = p[1] - a[1], u1 = b[0] - p[0], v1 = b[1] - p[1];
    const l0 = Math.hypot(u0, v0) || 1, l1 = Math.hypot(u1, v1) || 1; u0 /= l0; v0 /= l0; u1 /= l1; v1 /= l1;
    if (i === 0) (u0 = u1), (v0 = v1); if (i === line.length - 1) (u1 = u0), (v1 = v0);
    let nu = -(v0 + v1), nv = u0 + u1; const l = Math.hypot(nu, nv) || 1; nu /= l; nv /= l;
    const k = d / Math.max(0.5, nu * -v0 + nv * u0);
    return [p[0] + nu * k, p[1] + nv * k];
  });
}
/** Round a polyline off (Catmull-Rom) and cut it into even steps. */
export function smoothLine(line: readonly P2[], step: number): P2[] {
  const c = new THREE.CatmullRomCurve3(line.map(([u, v]) => new THREE.Vector3(u, 0, v)), false, 'centripetal');
  c.arcLengthDivisions = 600;
  return c.getSpacedPoints(Math.max(1, Math.round(c.getLength() / step))).map((p) => [p.x, p.z] as P2);
}
export interface Course { /** metres outward from the line */ off: number; y: number; tint?: Colour; mat?: Mat }
/**
 * Extrude a section along a line: courses run from the inner top edge outward
 * and down. `side` is which side of the line is outside (+1 right, -1 left).
 */
export function wallRun(m: Mason, line: readonly P2[], side: 1 | -1, courses: readonly Course[], o: { tile?: number; y?: (i: number) => number } = {}) {
  const rails = courses.map((c) => shift(line, c.off * side)), k = 1 / (o.tile ?? 2.6), run = [0], dy = o.y ?? (() => 0);
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  let down = 0;
  for (let j = 1; j < courses.length; j++) {
    const p = courses[j - 1], q = courses[j], len = Math.hypot(p.off - q.off, p.y - q.y), t0 = -down * k, t1 = -(down + len) * k, a = p.tint ?? TINT.cream, b = q.tint ?? TINT.cream;
    for (let i = 0; i < line.length - 1; i++) {
      const P = (r: P2[], c: Course, n: number): V3 => [r[n][0], c.y + dy(n), r[n][1]], s0 = run[i] * k, s1 = run[i + 1] * k;
      const pts: V3[] = [P(rails[j], q, i), P(rails[j], q, i + 1), P(rails[j - 1], p, i + 1), P(rails[j - 1], p, i)], st: P2[] = [[s0, t1], [s1, t1], [s1, t0], [s0, t0]], col = [b, b, a, a];
      if (side > 0) m.face(q.mat ?? 'ashlar', pts, col, st); else m.face(q.mat ?? 'ashlar', [pts[1], pts[0], pts[3], pts[2]], [b, b, a, a], [st[1], st[0], st[3], st[2]]);
    }
    down += len;
  }
}
/** Work along a line: a frame at each segment's middle, +x along it, +z to its right. */
export function eachBay(m: Mason, line: readonly P2[], fn: (len: number, i: number, n: number) => void, y = 0) {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], du = b[0] - a[0], dv = b[1] - a[1];
    m.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, y, Math.atan2(-dv, du), () => fn(Math.hypot(du, dv), i, line.length - 1));
  }
}
/** Points at a distance along a polyline (and `off` to its right), with the yaw that turns +z to its right. */
export function pointOn(line: readonly P2[], s: number, off = 0): { at: P2; yaw: number } {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= len || i === line.length - 1) { const du = (b[0] - a[0]) / len, dv = (b[1] - a[1]) / len; return { at: [a[0] + du * s - dv * off, a[1] + dv * s + du * off], yaw: Math.atan2(-dv, du) }; }
    s -= len;
  }
  return { at: [...line[0]] as P2, yaw: 0 };
}

const rocksAt = new Map<number, THREE.BufferGeometry[]>();
/** Five weathered boulder shapes, one metre in radius, cut by flat joints like real limestone. */
function forms(detail: number) {
  const known = rocksAt.get(detail); if (known) return known;
  const rockForms: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 6; f++) {
    // Overlapping blocks (each a cluster of flat joints) split by dark clefts: limestone breaks in slabs.
    const r = mulberry32(91 + f * 17), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, blocks = Array.from({ length: 7 }, () => ({ c: new THREE.Vector3((r() - 0.5) * 1.05, (r() - 0.45) * 0.8, (r() - 0.5) * 1.05), cuts: Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(r() - 0.5, (r() - 0.4) * 0.8, r() - 0.5).normalize(), d: 0.36 + r() * 0.24 })) }));
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      // march in along the ray to the outermost block, remembering how close the runner-up is
      let best = 0.3, next = 0.3;
      for (const b of blocks) { let lo = 1.25; for (const c of b.cuts) { const den = v.dot(c.n), num = c.d + b.c.dot(c.n); if (den > 0.05) lo = Math.min(lo, num / den); } q.copy(v).multiplyScalar(Math.max(0, lo)); if (lo > best) (next = best), (best = lo); else if (lo > next) next = lo; }
      best = Math.min(best, 1.12);
      const cleft = Math.max(0, 1 - (best - Math.min(next, best)) / 0.05) * 0.05, w = best - cleft + 0.02 * Math.sin(v.x * 9 + f) * Math.sin(v.y * 11 + 2 * f) + 0.012 * Math.sin(v.z * 27 + v.y * 21 + f);
      p.setXYZ(i, v.x * w, v.y * w, v.z * w);
    }
    g.computeVertexNormals();
    // Icosahedra are unindexed: weld the normals of near-parallel facets so broad faces are smooth and joints stay crisp.
    const n = g.attributes.normal, at = new Map<string, number[]>();
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join(); (at.get(k) ?? at.set(k, []).get(k)!).push(i); }
    const out = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const list of at.values()) for (const i of list) { a.fromBufferAttribute(n, i); const sum = a.clone(); for (const j of list) if (j !== i) { b.fromBufferAttribute(n, j); if (a.dot(b) > 0.8) sum.add(b); } sum.normalize(); out.set([sum.x, sum.y, sum.z], i * 3); }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    rockForms.push(g);
  }
  rocksAt.set(detail, rockForms);
  return rockForms;
}
/** A boulder of radius r centred at y. Its foot is dark and weedy where the sea (y -1.2) wets it. */
export function boulder(m: Mason, x: number, y: number, z: number, r: number, n: number, o: { sx?: number; sy?: number; sz?: number; solid?: boolean; tint?: Colour } = {}) {
  const g = forms(r > 3 ? 5 : r > 1.7 ? 3 : 2)[Math.abs(n) % 6].clone(), sx = o.sx ?? 1, sy = o.sy ?? 0.85, sz = o.sz ?? 1, base = o.tint ?? mix(0xf4f1ea, 0xcfc9ba, (Math.abs(n * 37) % 10) / 10);
  // wet and weed-brown at the tide line, ochre lichen just above it, bare pale stone on top
  const tint = (h: number) => (h < -0.8 ? 0x625e50 : h < 0.1 ? mix(0x77705c, 0xc9bda2, (h + 0.8) / 0.9) : h < 1.1 ? mix(0xc9bda2, base, h - 0.1) : base);
  // texture at a constant scale whatever the boulder's size
  const p = g.attributes.position, q = g.attributes.normal, uv = new Float32Array(p.count * 2), k = r / 3.4;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(q.getX(i)), ay = Math.abs(q.getY(i)), az = Math.abs(q.getZ(i)), a = ax > ay && ax > az ? p.getZ(i) : p.getX(i), b = ay >= ax && ay >= az ? p.getZ(i) : p.getY(i); uv[i * 2] = a * k * sx + n * 0.37; uv[i * 2 + 1] = b * k + n * 0.61; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.mesh('rock', g, x, y, z, { ry: n * 1.7, rx: ((n * 13) % 7) * 0.05 - 0.15, rz: ((n * 5) % 7) * 0.05 - 0.15, scale: [r * sx, r * sy, r * sz], tint, keepUV: true });
  if (o.solid) m.solid(r * 1.3 * sx, r * 1.55 * sy, r * 1.3 * sz, x, y - r * 0.85 * sy, z, n * 1.7);
}
/** A standing stone turret, crenellated: radius r, height h. */
export function turret(m: Mason, x: number, y: number, z: number, r: number, h: number, o: { tint?: Colour; door?: number } = {}) {
  const t = o.tint ?? TINT.cream;
  m.lathe('ashlar', [[r * 1.16, -5], [r * 1.12, 0.4], [r, 0.8], [r * 0.96, h - 1], [r * 1.18, h - 0.3], [r * 1.18, h + 0.2]], x, y, z, 18, { tint: [TINT.damp, tone(t, 0.86), t, t, t, t] });
  m.disc('paving', r * 1.18, x, y + h + 0.2, z, 18, t);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; m.at(x + Math.cos(a) * r * 1.05, z + Math.sin(a) * r * 1.05, y + h + 0.2, -a - Math.PI / 2, () => m.box('ashlar', r * 0.46, 0.95, 0.42, 0, 0, 0, { tint: t })); }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; m.at(x + Math.cos(a) * r * 1.04, z + Math.sin(a) * r * 1.04, y + h - 1, -a - Math.PI / 2, () => m.box('ashlar', 0.3, 0.7, 0.5, 0, 0, 0, { tint: tone(t, 0.9) })); }
  if (o.door !== undefined) m.at(x, z, y, o.door, () => { m.decal('arched', 1.1, 2.1, 0, 0.05, r * 1.17); m.archTrim('ashlar', 0, 0.05, r * 1.12, 1.1, 1.55, 0.24, 1, 'round', TINT.pale); m.decal('slit', 0.3, 0.9, 0, 3.1, r * 1.03); });
  m.solid(r * 1.8, h + 1, r * 1.8, x, y, z);
}
/** A shallow arched niche on a wall face at z: shadowed stone inside raised voussoirs. */
export function niche(m: Mason, x: number, y: number, z: number, w: number, spring: number, band = 0.22, tint: Colour = 0x8d8268) {
  const line = Mason.archLine(w, spring, 'round', 10).map(([a, b]) => [x + a, y + b, z + 0.02] as V3).reverse(), dark = tone(tint, 0.55);
  m.face('ashlar', line, line.map((p) => mix(tint, dark, Math.min(1, (p[1] - y) / (spring + w / 2)))));
  m.archTrim('ashlar', x, y, z, w, spring, band, 1, 'round', TINT.pale, 10);
}
