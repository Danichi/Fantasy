import * as THREE from 'three';
import type { PortYard } from './context';
import { type Mason, TINT, tone, type V3 } from './mason';
import { barrel, crate, lantern, pick, ropeCoil, sack, seeded, wallLantern } from './parts';

// Buildings and engines of the working harbour: arcaded warehouses and the
// great treadwheel cranes. Each stands on y = 0 of the current frame.

export interface WarehouseOpts { n?: number; bays?: number; /** a great cart arch in the +x / -x gable */ gate?: '+' | '-' | 'both'; hoist?: boolean; tint?: number }
/** An arcaded stone warehouse: `len` along x, front arcade on +z, slate roof between coped gables. */
export function warehouse(m: Mason, len: number, dep: number, H: number, o: WarehouseOpts = {}) {
  const r = seeded(o.n ?? len), zf = dep / 2, walk = 3.6, arcade = 6.5, bays = o.bays ?? Math.round(len / 4.7), bay = len / bays, aw = bay * 0.72, t = o.tint ?? TINT.cream, sh = tone(t, 0.5), foot = tone(t, 0.72);
  // The open arcade.
  m.wall('ashlar', len, arcade, 0.8, 0, 0, zf - 0.4, Array.from({ length: bays }, (_, i) => ({ x: (i + 0.5) * bay - len / 2, w: aw, spring: 3.05, trim: 0.36 })), { tint: t, foot, trimTint: TINT.pale, solid: true, top: false, ends: false });
  for (let i = 0; i <= bays; i++) { const x = i * bay - len / 2; m.box('ashlar', 0.62, 3.05, 0.24, x, 0, zf + 0.1, { tint: t, foot, skip: 'Z' }); m.box('ashlar', 0.8, 0.22, 0.34, x, 2.95, zf + 0.12, { tint: TINT.pale, skip: 'Z' }); }
  m.box('ashlar', len + 0.2, 0.3, 0.3, 0, arcade, zf + 0.06, { tint: TINT.pale, skip: 'Z' });
  // Upper storey, body, and the shaded inner wall with its doors.
  m.box('ashlar', len, H - arcade, dep, 0, arcade, 0, { tint: t, skip: 'yY' }); m.box('timber', len, 0.24, walk + 0.8, 0, arcade - 0.24, zf - (walk + 0.8) / 2 - 0.02, { tint: 0x4a3a2c });
  for (let i = 0; i < len / 1.5; i++) m.box('ashlar', 0.34, 0.42, 0.42, -len / 2 + 0.7 + i * 1.5, H - 0.5, zf + 0.12, { tint: TINT.pale, skip: 'Z' });
  m.box('ashlar', len, arcade, dep - walk - 0.8, 0, 0, -(walk + 0.8) / 2, { tint: sh, foot, skip: 'yY' });
  m.solid(len, H, dep - walk - 0.8, 0, 0, -(walk + 0.8) / 2);
  const zi = zf - walk - 0.8;
  for (let i = 0; i < bays; i++) {
    const x = (i + 0.5) * bay - len / 2;
    if (i % 3 === 1) { m.decal('gate', 2.5, 2.9, x, 0.02, zi + 0.03); m.archTrim('ashlar', x, 0, zi, 2.5, 1.7, 0.24, 1, 'round', sh); }
    else if (i % 3 === 2) { m.decal('plank', 1.1, 2.2, x, 0.02, zi + 0.03); }
    else m.decal('smallLit', 0.9, 0.9, x, 1.9, zi + 0.03);
    if (i % 2 === 0) lantern(m, x, arcade - 0.5, zf - 1.9, 0.9, 0.5);
    const g = r(); if (g < 0.3) { crate(m, x - 0.9, 0, zi + 0.7, 0.9, r()); crate(m, x + 0.1, 0, zi + 0.6, 0.8, r()); crate(m, x - 0.6, 0.82, zi + 0.6, 0.7, r()); } else if (g < 0.55) { barrel(m, x + 1.2, 0, zi + 0.6); barrel(m, x + 1.9, 0, zi + 0.8, 0.95); } else if (g < 0.75) { sack(m, x - 1.2, 0, zi + 0.6, 1.1); sack(m, x - 0.6, 0, zi + 0.8); }
    // lights over the arcade
    m.decal(r() < 0.25 ? 'smallLit' : 'small', 0.8, 1, x, arcade + 0.95, zf + 0.03); m.box('ashlar', 1.2, 0.14, 0.22, x, arcade + 0.81, zf + 0.06, { tint: TINT.pale, skip: 'Z' }); m.box('ashlar', 1.2, 0.18, 0.18, x, arcade + 1.95, zf + 0.04, { tint: TINT.pale, skip: 'Z' });
    // the back: blind arches between buttresses
    m.decal('small', 0.8, 0.9, x, arcade + 0.95, -zf - 0.03, { yaw: Math.PI }); m.at(x, -zf, 0, Math.PI, () => { m.decal('voidArch', aw * 0.8, 3.6, 0, 0.1, 0.03); m.archTrim('ashlar', 0, 0.1, 0, aw * 0.8, 3.6 - aw * 0.4, 0.28, 1, 'round', TINT.pale); });
    m.box('ashlar', 0.7, H - 1.2, 0.7, i * bay - len / 2 + (i ? 0 : 0.35), 0, -zf - 0.3, { tint: t, foot, batter: 0.08 });
  }
  // Gables: arcade return, cart arch, loading door and hoist beam.
  const rise = dep * 0.46;
  for (const s of [1, -1] as const) m.at((s * len) / 2, 0, 0, (s * Math.PI) / 2, () => {
    m.wall('ashlar', walk + 0.8, arcade, 0.7, s * (dep / 2 - (walk + 0.8) / 2) * -1, 0, -0.35, [{ x: 0, w: 2.4, spring: 2.6, trim: 0.28 }], { tint: t, foot, trimTint: TINT.pale, solid: true, top: false });
    m.box('ashlar', dep - walk - 0.7, arcade + 0.1, 0.12, (s * (walk + 0.7)) / 2, 0, -0.05, { tint: t, foot });
    const big = o.gate === 'both' || o.gate === (s > 0 ? '+' : '-'), gx = s * walk * 0.5;
    if (big) { m.decal('voidArch', 4.4, 6.2, gx * 0.6, 0.05, 0.05); m.archTrim('ashlar', gx * 0.6, 0, 0.02, 4.4, 4, 0.55, 1, 'round', TINT.pale, 14, 0.16); }
    else { m.decal('gate', 2.6, 3, gx, 0.02, 0.03); m.archTrim('ashlar', gx, 0, 0, 2.6, 1.7, 0.3, 1, 'round', TINT.pale); }
    m.box('ashlar', dep + 0.2, 0.26, 0.24, 0, H - 0.1, 0.06, { tint: TINT.pale, skip: 'Z' });
    m.decal('plank', 1.5, 2.1, 0, H + 0.35, 0.04); m.box('ashlar', 2.1, 0.22, 0.24, 0, H + 2.45, 0.05, { tint: TINT.pale }); m.decal('rose', 1.1, 1.1, 0, H + rise * 0.62, 0.05);
    for (const x of [-dep * 0.3, dep * 0.3]) m.decal('small', 0.8, 1, x, H - 2.2, 0.03);
    if (o.hoist !== false) { m.beam('timber', [0, H + rise * 0.56, -0.5], [0, H + rise * 0.56, 1.9], 0.26, 0.3, TINT.oak); m.beam('plain', [0, H + rise * 0.55, 1.7], [0, H - 1.4, 1.7], 0.05, 0.05, TINT.rope, 4); m.lathe('metal', [[0.12, -0.2], [0.12, 0]], 0, H - 1.4, 1.7, 6, { tint: TINT.iron }); }
    for (const x of [-dep / 2, dep / 2]) m.box('ashlar', 0.9, H, 0.5, x, 0, 0, { tint: t, foot, batter: 0.06 });
  });
  m.gable(len, dep, rise, 0, H, 0, { wall: 'ashlar', wallTint: t, coping: true, over: 0.6, tint: pick(r, [TINT.slate, TINT.slateWarm, 0xe4e8f2]) });
  // Little roof lights.
  for (let i = 0; i < Math.floor(len / 9); i++) for (const s of [1, -1]) { const x = -len / 2 + 5 + i * 9 + r() * 2, k = 0.45, z = s * zf * (1 - k), h = H + rise * k; m.box('timber', 1, 0.75, 1.1, x, h - 0.2, z + s * 0.1, { tint: TINT.dark }); m.at(x, z + s * 0.66, h - 0.15, s > 0 ? 0 : Math.PI, () => m.decal('small', 0.8, 0.65, 0, 0, 0.01)); m.beam('slate', [x, h + 0.74, z - s * 0.9], [x, h + 0.52, z + s * 0.9], 1.4, 0.12, TINT.slate); }
}

/** A spoked treadwheel standing in the x-y plane, centre at (x, y, z), with its broad tread along z. */
function treadwheel(m: Mason, x: number, y: number, z: number, R: number, w: number) {
  const n = 20, T = Math.PI * 2, oak = 0xcdad84;
  for (const s of [-1, 1]) {
    const zz = z + (s * w) / 2;
    for (let i = 0; i < n; i++) { const a = (i / n) * T, b = ((i + 1) / n) * T; for (const [q, k] of [[R, 0.4], [R * 0.86, 0.2]] as const) m.beam('timber', [x + Math.cos(a) * q, y + Math.sin(a) * q, zz], [x + Math.cos(b) * q, y + Math.sin(b) * q, zz], 0.2, k, tone(oak, i % 2 ? 1 : 0.88)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * T + 0.2; m.beam('timber', [x, y, zz], [x + Math.cos(a) * R, y + Math.sin(a) * R, zz], 0.22, 0.26, oak); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * T + 0.6, c = Math.cos(a) * R * 0.55, d = Math.sin(a) * R * 0.55, l = R * 0.76; m.beam('timber', [x + c - Math.sin(a) * l, y + d + Math.cos(a) * l, zz], [x + c + Math.sin(a) * l, y + d - Math.cos(a) * l, zz], 0.16, 0.18, 0xb1926d); }
  }
  for (let i = 0; i < n * 2; i++) { const a = ((i + 0.5) / (n * 2)) * T, q = R * 0.97; m.at(x, z, y, 0, () => m.beam('planks', [Math.cos(a) * q, Math.sin(a) * q, -w / 2], [Math.cos(a) * q, Math.sin(a) * q, w / 2], 0.3, 0.12, tone(0xf5bf8b, 0.85 + (i % 3) * 0.08))); }
  m.beam('timber', [x, y, z - w * 0.95], [x, y, z + w * 0.95], 0.6, 0.6, 0x977c5e, 10); for (const s of [-1, 1]) m.lathe('metal', [[0.42, 0], [0.42, 0.12], [0, 0.12]], x, y - 0.06, z + s * w * 0.6, 8, { tint: TINT.iron });
}
/**
 * A great treadwheel crane, jib reaching out over +x. At scale 1 the wheel is
 * 8.4 m across and the jib head hangs 20 m up and 14 m out.
 */
export function treadCrane(y: PortYard, k = 1, load: 'sling' | 'barrels' = 'sling') {
  const { m } = y, oak = 0xd1b186, dk = 0xa68969, p = (x: number, h: number, z: number): V3 => [x * k, h * k, z * k], b = (a: V3, c: V3, w: number, h = w, t = oak) => m.beam('timber', p(...a), p(...c), w * k, h * k, t);
  // Sills and two braced trestles; the mast between them carries the jib.
  for (const z of [-2.6, 2.6]) { b([-6.4, 0.3, z], [4.4, 0.3, z], 0.6, 0.6, dk); b([-6, 0.4, z], [-3.2, 5.4, z], 0.5); b([-0.4, 0.4, z], [-3.2, 5.4, z], 0.5); b([-5, 2.4, z], [-1.5, 2.4, z], 0.34); b([0.4, 0.4, z], [1.1, 13.4, z * 0.42], 0.62, 0.7); b([4, 0.4, z], [1.2, 9.6, z * 0.58], 0.46); b([-0.2, 7, z * 0.75], [2.6, 5, z * 0.75], 0.3); b([-3.2, 5.4, z], [0.9, 9.4, z * 0.6], 0.4); }
  for (const x of [-6.2, -0.2, 4.2]) b([x, 0.32, -3.2], [x, 0.32, 3.2], 0.5, 0.5, dk);
  for (const h of [4, 7.4, 10.6, 13.2]) b([0.5 + h * 0.045, h, -2.6 + h * 0.11], [0.5 + h * 0.045, h, 2.6 - h * 0.11], 0.36);
  treadwheel(m, -3.2 * k, 4.75 * k, 0, 4.2 * k, 2.9 * k);
  // The jib: twin raking timbers drawing together to the sheave, strutted from below, tied back from the mast head.
  const head: V3 = [14.6, 20.4, 0];
  for (const s of [-1, 1]) { b([0.7, 3.4, s * 1.5], [14.6, 20.4, s * 0.32], 0.55, 0.75); b([1.1, 13.4, s * 1.05], [9.4, 15.4, s * 0.7], 0.34, 0.4); b([1.4, 9.2, s * 1.35], [6.6, 10.6, s * 0.95], 0.34, 0.42); b([1.1, 13.4, s * 0.9], [13.8, 20.2, s * 0.3], 0.3, 0.36); }
  for (const t of [0.2, 0.38, 0.56, 0.72, 0.86]) b([0.7 + 13.9 * t, 3.4 + 17 * t, -(1.5 - 1.2 * t)], [0.7 + 13.9 * t, 3.4 + 17 * t, 1.5 - 1.2 * t], 0.28);
  m.at(head[0] * k, 0, 0, 0, () => { for (const s of [-1, 1]) m.beam('metal', [0, (head[1] - 0.6) * k, s * 0.42 * k], [0, (head[1] + 0.5) * k, s * 0.42 * k], 0.5 * k, 0.12, TINT.iron); m.beam('timber', [0, head[1] * k, -0.36 * k], [0, head[1] * k, 0.36 * k], 0.95 * k, 0.95 * k, dk, 10); });
  // Hoisting rope from the drum, up the jib and over the sheave.
  m.beam('plain', p(-3.2, 5.3, 0), p(1.1, 13.9, 0), 0.09, 0.09, TINT.rope, 5); m.beam('plain', p(1.1, 13.9, 0), p(14.5, 20.95, 0), 0.09, 0.09, TINT.rope, 5);
  m.sphere('metal', 0.2 * k, 1.1 * k, 13.8 * k, 0, TINT.iron, 6);
  m.solid(11 * k, 1.2 * k, 6.4 * k, -1 * k, 0, 0); m.solid(9 * k, 9 * k, 3.4 * k, -3.2 * k, 0, 0); m.solid(1.4 * k, 9 * k, 5 * k, 0.8 * k, 0, 0);
  // The load, swinging gently on its fall.
  const drop = 11.5 * k, g = MasonModel(m, 'Crane load', (n) => {
    n.beam('plain', [0, 0, 0], [0, -drop, 0], 0.09, 0.09, TINT.rope, 5); n.lathe('metal', [[0.1, 0], [0.24, 0.1], [0.24, 0.5], [0.1, 0.6]], 0, -drop, 0, 7, { tint: TINT.iron });
    const s = 1.35; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) n.beam('plain', [0, -drop, 0], [a * s * 0.8, -drop - 1.9, c * s * 0.8], 0.06, 0.06, TINT.rope, 4);
    n.box('planks', s * 2, 0.14, s * 2, 0, -drop - 3.4, 0, { tint: 0xf5bf8b });
    if (load === 'sling') { crate(n, -0.55, -drop - 3.26, -0.5, 1.15, 0.1); crate(n, 0.6, -drop - 3.26, 0.35, 1.05, -0.2); sack(n, 0.6, -drop - 3.26, -0.75, 1.1); } else for (const [a, c] of [[-0.6, -0.6], [0.6, -0.6], [0, 0.6]]) barrel(n, a, -drop - 3.26, c, 1.25);
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) n.beam('plain', [a * s * 0.8, -drop - 1.9, c * s * 0.8], [a * s, -drop - 3.3, c * s], 0.06, 0.06, TINT.rope, 4);
  });
  y.place(g, head[0] * k + 0.45 * k, head[1] * k, 0);
  const phase = m.uv(0, 0)[0];
  y.moving.push((t) => { g.rotation.x = Math.sin(t * 0.7 + phase) * 0.02; g.rotation.z = Math.sin(t * 0.55 + phase * 2) * 0.025; });
}
const MasonModel = (m: Mason, name: string, fn: (n: Mason) => void): THREE.Group => (m.constructor as typeof Mason).model(m, name, fn);
export { ropeCoil, wallLantern };
