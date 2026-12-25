import * as THREE from 'three';
import { darkHeightAt as heightAt } from '../landform';
import { marker, mound, rubble } from './build';
import type { Mason, P3 } from './mason';

// Things the people of the Wheel made more than once: the great stone wheels,
// the bronze of whoever carried shields that size, and the roads between.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const E = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);

/** A stone wheel of two rings, eight spokes and a carved hub. Its axle is the matrix's Y. */
export function greatWheel(s: Mason, f: THREE.Matrix4, R: number, o: { gone(i: number, outer: boolean, half: number): boolean; short?: (spoke: number) => boolean; ground: number }) {
  const n = 30, k0 = R / 11;
  s.frame = f;
  for (const [r0, r1, h, off] of [[R - 2.3 * k0, R - 1.05 * k0, 1.25 * k0, 0], [R - 1.03 * k0, R, 1.12 * k0, 0.5]] as const) for (let i = 0; i < n; i++) for (const half of [0, 1]) {
    if (o.gone(i, r1 === R, half)) continue;
    const a0 = ((i + off) / n) * Math.PI * 2 + 0.002, a1 = ((i + 1 + off) / n) * Math.PI * 2 - 0.002, c: P3[] = [], rr = r1 + s.rnd(-0.08, 0.08) * k0;
    for (let k = 0; k < 8; k++) { const a = k & 1 ? a1 : a0, r = k & 4 ? rr : r0; c.push([Math.cos(a) * r, (half ? 0.01 : -h) + (k & 2 ? h - 0.01 : 0), Math.sin(a) * r]); }
    s.hexa(c, { rough: 0.07, bevel: 0.07, chip: 0.28 });
  }
  for (let i = 0; i < 8; i++) {
    s.frame = f.clone().multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / 4 + 0.12));
    const cuts = o.short?.(i) ? [2.6 * k0, 4.7 * k0] : [2.6 * k0, 4.4 * k0, 6.5 * k0, R - 2.2 * k0];
    for (let k = 0; k + 1 < cuts.length; k++) s.stone([(cuts[k]! + cuts[k + 1]!) / 2, 0, 0], [cuts[k + 1]! - cuts[k]! - 0.015, 1.3 * k0, 1.35 * k0], E(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.25, skew: 0.012 });
  }
  s.frame = f;
  const hub = [[2.75, 0.95], [2.75, -0.85], [2.62, -0.98], [0, -0.98]].map(([r, h]) => [r! * k0, -h! * k0] as [number, number]);
  s.lathe(hub, 40, new THREE.Matrix4(), { wobble: 0.03 });
  s.lathe(hub, 40, new THREE.Matrix4().makeRotationX(Math.PI), { wobble: 0.03 });
  s.sunwheel(new THREE.Matrix4().makeTranslation(0, 0.98 * k0, 0), 2.25 * k0, 0.2 * k0);
  s.sunwheel(new THREE.Matrix4().compose(V(0, -0.98 * k0, 0), new THREE.Quaternion().setFromEuler(E(Math.PI, 0, 0)), V(1, 1, 1)), 2.25 * k0, 0.2 * k0);
  s.frame = null;
  const q = new THREE.Quaternion().setFromRotationMatrix(f), about = (a: number) => q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, p = V(Math.cos(a) * (R - 1.1 * k0), 0, Math.sin(a) * (R - 1.1 * k0)).applyMatrix4(f), j = Math.floor((i / 16) * n); if (p.y > o.ground - 2 && !(o.gone(j, true, 0) && o.gone(j, false, 0))) s.solid([p.x, p.y, p.z], [1.15 * k0, 1.2 * k0, 2.15 * k0], about(-a)); }
  { const p = V(0, 0, 0).applyMatrix4(f); s.solid([p.x, p.y, p.z], [2.4 * k0, k0, 2.4 * k0], q); }
  for (let i = 0; i < 8; i++) { if (o.short?.(i)) continue; const a = (i / 8) * Math.PI * 2 + 0.12, p = V(Math.cos(a) * 5.6 * k0, 0, -Math.sin(a) * 5.6 * k0).applyMatrix4(f); s.solid([p.x, p.y, p.z], [3 * k0, 0.65 * k0, 0.66 * k0], about(a)); }
}

/** A round shield half sunk in the ash. */
export function shield(bronze: Mason, ash: Mason, s: Mason, px: number, pz: number, r: number, tilt: number, dir: number, sink: number) {
  const m = new THREE.Matrix4().compose(V(px, heightAt(px, pz) - sink, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, dir, 0, 'YXZ')), V(1, 1, 1)), prof: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const u = 1 - i / 8; prof.push([r * u, r * 0.27 * (1 - u ** 3.2)]); }
  bronze.lathe(prof, 48, m, { wobble: 0.015 });
  bronze.lathe([[r * 1.05, -0.03], [r * 1.06, 0.05], [r * 0.99, 0.09], [r * 0.93, 0.06], [r * 0.93, 0.0]], 48, m);
  bronze.sunwheel(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, r * 0.262, 0)), r * 0.46, 0.05, { tint: 1.1 });
  mound(ash, px + Math.cos(dir) * r * 0.4, pz + r * 0.7, r * 1.2, r * 0.6, 0.35, dir);
  s.solid([px, heightAt(px, pz) + 0.1, pz], [r * 0.6, r * 0.24, r * 0.6]);
}
export function spear(m: Mason, at: THREE.Vector3, rot: THREE.Euler, len: number, k = 1) {
  const f = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rot), V(1, 1, 1));
  m.lathe([[0.022 * k, 0], [0.028 * k, len * 0.2], [0.046 * k, len * 0.205], [0.046 * k, len * 0.225], [0.026 * k, len * 0.23], [0.024 * k, len * 0.8], [0.045 * k, len * 0.81], [0.05 * k, len * 0.83], [0.02 * k, len * 0.85]], 10, f);
  m.lathe([[0.02 * k, len * 0.84], [0.075 * k, len * 0.885], [0.0, len]], 6, f.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 0.35)));
}

/** A road of worn slabs through these points, with marker stones first on one hand, then on the other. */
export function pilgrimRoad(s: Mason, ash: Mason, line: [number, number][], every = 15.5) {
  const G = heightAt, curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => V(x, 0, z))), L = curve.getLength(), t = V(0, 0, 0), p = V(0, 0, 0);
  for (let d = 0; d < L; d += s.rnd(1.35, 1.75)) {
    const u = d / L;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    const wide = 1.9 * (1 - u * 0.35), n = s.r() < 0.55 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      if (s.r() < 0.08 + u * 0.2) continue;
      const o = (n === 2 ? (k ? 0.5 : -0.5) * wide * 1.02 : 0) + s.rnd(-0.22, 0.22), x = p.x - t.z * o, z = p.z + t.x * o;
      s.tide = s.r() < 0.12 ? 60 : -10;
      s.slab([x, G(x, z) + s.rnd(0.07, 0.13), z], (n === 2 ? 0.58 : 1.02) * wide * s.rnd(0.85, 1.05), s.rnd(0.66, 0.9), Math.atan2(t.x, t.z) + s.rnd(-0.18, 0.18), 0.42, { tint: s.tide > 0 ? 1.7 : s.rnd(0.7, 0.92), tilt: 0.03, lie: [(G(x + 0.8, z) - G(x - 0.8, z)) / 1.6, (G(x, z + 0.8) - G(x, z - 0.8)) / 1.6] });
    }
    if (s.r() < 0.75) { const side = s.r() < 0.5 ? -1 : 1, o = side * s.rnd(1.9, 3.1), x = p.x - t.z * o, z = p.z + t.x * o; rubble(s, x, z, 0.9, 5, 0.42, 0, { solid: false }); }
  }
  // The markers are turned to the path, and the sun behind you.
  let i = 0;
  for (let d = 7; d < L; d += every, i++) {
    curve.getPointAt(d / L, p);
    curve.getTangentAt(d / L, t);
    const side = i % 2 ? -1 : 1, x = p.x - t.z * side * 3.5, z = p.z + t.x * side * 3.5;
    // (its face looks back down the road at whoever is walking it)
    marker(s, x, z, Math.atan2(-t.x, -t.z) + side * -0.45 + Math.PI * (i % 3 === 2 ? 1 : 0), s.rnd(2.1, 2.7), s.rnd(1.35, 1.6), { lean: i === 3 ? 0.22 : undefined });
    rubble(s, x + 0.8, z + 0.5, 1.6, 12, 0.55, 0.1, { solid: false });
    mound(ash, x, z, 1.9, 1.3, 0.3, s.r() * 3);
  }
}
