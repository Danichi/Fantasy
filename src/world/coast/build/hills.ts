// The places up behind the shore: the wreckers' tower on its head, the barrow
// under the White Stag, and the farm in the Lavender Mile.
import { mulberry32 } from '../../../core/math';
import { barrel, battlements, bench, bush, crate, cypress, gardenWall, house, sack, steps, table, tree } from '../../port/build/parts';
import { heap } from '../../port/build/basin-craft';
import { PLACES } from '../land';
import { COAST_ROAD } from '../../port/coast';
import { lavenderRows } from '../figures';
import { BARROW, FARM, TUNNEL } from '../places';
import { TINT, ground, mix, on, stones, tone, type CoastYard } from './yard';

export const HEAD = PLACES.wreckers;
/** The false light's room, from the tower's foot. */
export const LAMP_Y = 9.6;
export const HEAD_TOWER = { x: 2238, z: -266, yaw: 1.35 };

export function wreckers(c: CoastYard) {
  const { m } = c, T = HEAD_TOWER;
  on(m, T.x, T.z, T.yaw, () => {
    // An old watchtower, broken off at the third floor; a timber lamp-loft built on the stump.
    m.lathe('rubble', [[3.9, -1.6], [3.5, 0.3], [3.2, 6.6], [3.35, 6.9]], 0, 0, 0, 20, { tint: [TINT.damp, TINT.shade, TINT.aged, TINT.aged] });
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, h = 0.4 + 1.2 * Math.abs(Math.sin(i * 1.9)); m.box('rubble', 1.6, h, 0.7, Math.cos(a) * 2.95, 6.8, Math.sin(a) * 2.95, { tint: TINT.aged, yaw: -a + Math.PI / 2 }); }
    m.solid(5.4, 6.8, 5.4, 0, 0, 0); m.solid(3.8, 6.8, 6.6, 0, 0, 0); m.solid(6.6, 6.8, 3.8, 0, 0, 0);
    m.decal('plank', 1.4, 2.5, 0, 0.1, 3.44);
    for (let x = -3.6; x <= 3.6; x += 0.45) m.box('planks', 0.42, 0.12, Math.sqrt(Math.max(1, 15.5 - x * x)) * 2, x, 6.9, 0, { tint: tone(TINT.oak, 0.75 + 0.3 * Math.abs(Math.sin(x * 7))) });
    m.solid(6.4, 0.2, 6.4, 0, 6.82, 0);
    // The ladder-stair wraps up the outside.
    const n = 26; for (let i = 0; i < n; i++) { const a = Math.PI / 2 + 0.5 + (i / n) * 3.6, y = 0.25 * i + 0.3, p = (R: number): [number, number, number] => [Math.cos(a) * R, y, Math.sin(a) * R]; m.beam('planks', p(3.1), p(4.6), 0.42, 0.09, tone(TINT.oak, 0.9)); if (i % 3 === 0) { m.beam('timber', p(4.45), [Math.cos(a) * 3.2, y - 1.3, Math.sin(a) * 3.2], 0.13, 0.13, TINT.dark); m.beam('timber', p(4.5), [Math.cos(a) * 4.5, y + 1, Math.sin(a) * 4.5], 0.08, 0.08, TINT.dark); } }
    for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + 0.44 + (i / 9) * 3.6, b = Math.PI / 2 + 0.52 + ((i + 1) / 9) * 3.6; m.ramp([Math.cos(a) * 3.95, 0.25 + (i / 9) * 6.6, Math.sin(a) * 3.95], [Math.cos(b) * 3.95, 0.28 + ((i + 1) / 9) * 6.6, Math.sin(b) * 3.95], 1.5, 0.25); }
    // The false light: a cage of mirrors and a slate hood, square to the shoals.
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) m.beam('timber', [x, 6.9, z], [x * 0.9, 11, z * 0.9], 0.22, 0.22, TINT.dark);
    m.box('timber', 2.4, 0.14, 2.4, 0, 8.6, 0, { tint: TINT.oak }); m.hip(3, 3, 1.5, 0, 11, 0, { tint: TINT.slateDark });
    m.lathe('glow', [[0.3, 0], [0.5, 0.35], [0.46, 0.85], [0.2, 1.15]], 0, 8.8, 0, 12, { tint: TINT.glass });
    m.at(0, 0, 0, Math.PI, () => { m.lathe('metal', [[1.1, 0], [1.1, 1.7]], 0, 8.75, 0.15, 8, { tint: 0xcfd6d8, from: 0.5, sweep: 2.2 }); });
  });
  // The yard round it: a palisade with one gate, tents of sailcloth, wreck goods in heaps.
  const cx = HEAD.x, cz = HEAD.z, R = 22;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
    if (Math.abs(((a - 0.55 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.16) continue; // the gate, landward
    on(m, x, z, -a, () => { const h = 2.3 + 0.5 * Math.abs(Math.sin(i * 2.7)); for (const q of [-0.72, 0, 0.72]) m.beam('timber', [0, -0.8, q], [0.06 * Math.sin(i + q), h + 0.25 * Math.sin(i * 1.7 + q * 5), q], 0.3, 0.3, mix(TINT.dark, 0xbfae92, 0.3 + 0.3 * Math.abs(Math.sin(i + q * 3))), 6); m.beam('timber', [-0.16, 1.5, -1.1], [-0.16, 1.5, 1.1], 0.12, 0.12, TINT.dark); m.solid(0.4, 3, 2.3, 0, -0.4, 0); });
  }
  for (const [x, z, yaw, cloth] of [[2212, -254, 0.6, 'canvas'], [2214, -275, 1.9, 'sack'], [2229, -247, -0.5, 'tan']] as const) on(m, x, z, yaw, () => {
    const w = 2.1, h = 2.3, L = 2.3;
    m.beam('timber', [0, h, -L - 0.4], [0, h, L + 0.4], 0.11, 0.11, TINT.oak, 6);
    for (const e of [-L, L]) for (const s of [-1, 1]) m.beam('timber', [s * 0.2, h + 0.35, e], [-s * w * 0.6, -0.3, e], 0.1, 0.1, TINT.oak, 6);
    for (const s of [1, -1]) m.cloth(cloth, s > 0 ? [[w, 0.05, L], [w, 0.05, -L], [0, h, -L], [0, h, L]] : [[-w, 0.05, -L], [-w, 0.05, L], [0, h, L], [0, h, -L]]);
    m.solid(1.6, 1.6, 4.4, 0, 0, 0);
    heap(m, 0.5, 0, 0, 1, 0.25, 0x7a6a52); sack(m, -0.6, 0, 1.7, 0.9);
  });
  on(m, 2222, -262, 0.3, () => { table(m, 5.5, 0, 6, 0.4); bench(m, -2.4, 0, 1.4, 1.2); bench(m, 1.8, 0, -2.4, 0.4); for (const [x, z, s] of [[-7, -7, 1], [-6.1, -7.4, 0.8], [-6.5, -6.2, 0.9], [9, 9, 1]]) crate(m, x, m.ground(x, z), z, s, x); for (const [x, z] of [[-8, -4], [-8.4, -5], [10.2, 8]]) barrel(m, x, m.ground(x, z), z); });
  // The smugglers' two holes: one in the cove's cliff, one under the tower.
  mouth(c, TUNNEL.foot, 1);
  mouth(c, TUNNEL.head, 0.62);
  void battlements; void ground;
}
function mouth(c: CoastYard, p: { x: number; z: number; yaw: number }, s: number) {
  const y = ground(p.x, p.z), at = (a: number, b: number): [number, number] => [p.x + a * Math.cos(p.yaw) + b * Math.sin(p.yaw), p.z - a * Math.sin(p.yaw) + b * Math.cos(p.yaw)];
  const L: [number, number, number, number, number, number, number][] = [];
  for (const [a, b, h, w, t, d] of [[-2.4, 0, -1, 2.6, 4.6, 3], [2.5, -0.2, -1, 2.8, 4.9, 3.2], [0, -0.4, 2.7, 6.6, 2.4, 3.4], [-1.2, -2.6, 0, 5, 5, 3], [1.8, -2.8, 0, 5, 5.4, 3.4], [-3.9, 0.9, -0.9, 1.8, 2.2, 1.9], [3.9, 1.1, -0.8, 1.7, 1.9, 1.7]]) { const [x, z] = at(a * s, b * s); L.push([x, z, y + h * s, w * s, t * s, d * s, p.yaw + a * 0.1]); }
  stones(c.m, L, 0xe8d3a8);
  on(c.m, p.x, p.z, p.yaw, () => { c.m.box('plain', 3.6 * s, 3.4 * s, 0.1, 0, -0.3, -0.35 * s, { tint: 0x060708 }); for (const q of [-1.3, 1.3]) c.m.beam('timber', [q * s, -0.2, 0.2], [q * 0.94 * s, 2.8 * s, 0.2], 0.24, 0.24, TINT.dark); c.m.beam('timber', [-1.6 * s, 2.8 * s, 0.2], [1.6 * s, 2.86 * s, 0.2], 0.28, 0.28, TINT.dark); });
}
export function barrow(c: CoastYard) {
  const { m } = c, { x, z, yaw } = BARROW, at = (a: number, b: number): [number, number] => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)], y = ground(x, z);
  const L: [number, number, number, number, number, number, number][] = [];
  // A trilithon door in the hill's foot, with a horned court of standing stones.
  for (const [a, b, h, w, t, d] of [[-1.9, 0, -1, 1.7, 4.7, 1.5], [1.9, 0, -1, 1.7, 4.8, 1.5], [0, 0, 3.3, 6.2, 1.5, 2], [-4.1, 0.7, -1, 2.2, 4.4, 1], [4.2, 0.6, -1, 2.3, 4, 1], [-6.4, 2.2, -1, 2.1, 3.7, 0.9], [6.5, 2.1, -1, 2, 3.5, 0.9], [-8.2, 4.4, -0.8, 1.7, 2.9, 0.8], [8.3, 4.4, -0.8, 1.8, 2.7, 0.8]]) { const [u, v] = at(a, b); L.push([u, v, y + h, w, t, d, yaw - Math.sign(a) * Math.max(0, b) * 0.2]); }
  stones(m, L, 0xefe6d2);
  on(m, x, z, yaw, () => { m.box('ashlar', 2.5, 4, 0.4, 0, -0.4, -0.6, { tint: 0xe9e2d0, solid: true }); m.decal('stoneSun', 1.7, 1.7, 0, 0.9, -0.37); });
}
/** Lavender by the thousand, vines on wires, and cypresses either side of the road to the brow. */
function plantMile(c: CoastYard) {
  const { m } = c;
  for (const p of lavenderRows()) on(m, p.x, p.z, p.yaw, () => {
    const s = 0.86 + 0.34 * p.r, t = tone(0xffffff, 0.8 + 0.3 * p.r);
    if (p.kind === 'lavender') {
      m.leaves('lavender', 1.5 * s, 1.02 * s, 0, -0.06, 0, Math.PI / 2 + 0.3 * (p.r - 0.5), t, 0.12);
      m.leaves('lavender', 1.35 * s, 0.95 * s, 0, -0.06, 0, 0.5 + p.r, t, -0.14);
      m.leaves('lavender', 1.35 * s, 0.9 * s, 0, -0.06, 0, -0.6 - p.r, t, 0.14);
      return;
    }
    if (p.r < 0.26) m.beam('timber', [0, -0.3, 0], [0, 1.75, 0], 0.09, 0.09, TINT.oak, 5);
    m.beam('timber', [0, 1.42, -0.55], [0, 1.42, 0.55], 0.03, 0.03, TINT.iron, 3);
    m.beam('timber', [0.05, -0.1, 0.1], [-0.04, 1.1, -0.06], 0.08, 0.07, TINT.dark, 5);
    m.leaves('ivy', 1.5 * s, 1.15 * s, 0.06, 0.62, 0, Math.PI / 2 + 0.4 * (p.r - 0.5), tone(0xe2f0a8, 0.85 + 0.3 * p.r), 0.16);
    m.leaves('ivy', 1.2 * s, 1.1 * s, -0.05, 0.75, 0, 0.7 + p.r, tone(0xd8e79a, 0.85 + 0.3 * p.r), -0.2);
  });
  let due = 0;
  for (let i = 1; i < COAST_ROAD.length; i++) {
    const [ax, az] = COAST_ROAD[i - 1], [bx, bz] = COAST_ROAD[i], l = Math.hypot(bx - ax, bz - az);
    if (bx < 3400 || ax > 3625) continue;
    for (due -= l; due < 0; due += 15) for (const s of [-1, 1]) {
      const t = 1 + due / l, x = ax + (bx - ax) * t - (s * 6.7 * (bz - az)) / l, z = az + (bz - az) * t + (s * 6.7 * (bx - ax)) / l;
      if (Math.hypot(x - 3462, z + 1098) < 6) continue;
      on(m, x, z, 0, () => { cypress(m, 0, 0, 0, 9 + 4 * Math.abs(Math.sin(x * 3.3 + z))); m.solid(0.6, 4, 0.6, 0, 0, 0); });
    }
  }
}
export function lavenderFarm(c: CoastYard) {
  plantMile(c);
  const { m, y } = c, r = mulberry32(90), base = ground(FARM.x + Math.sin(FARM.yaw) * 6, FARM.z + Math.cos(FARM.yaw) * 6);
  on(m, FARM.x, FARM.z, FARM.yaw, () => {
    const h = house(m, 14, 9, { n: 640, floors: 2, roof: 'gable', wall: 'plaster', tint: 0xffe9c4, footing: 2.4, chimneys: 2, shutters: 'shutter', wisteria: true, tiled: true } as Parameters<typeof house>[3]);
    y.door(h.door[0], 0, h.door[1], { kind: 'home', name: 'the lavender farm', w: 12, d: 9, floors: 2 });
    m.at(-12.5, -1.5, 0, 0.1, () => { m.box('rubble', 8, 4.4, 7, 0, -1.4, 0, { tint: TINT.honey, solid: true }); m.gable(8, 7, 2.3, 0, 3, 0, { tint: TINT.slateWarm, wall: 'rubble', wallTint: TINT.honey }); m.decal('arched', 2.4, 2.8, 0, 0, 3.55); });
    for (const x of [-4, -1.5, 3.8, 6]) bush(m, x, m.ground(x, 5.6), 5.6, 1, 'lavender');
    bench(m, 3.6, m.ground(3.6, 5.4) + 0.02, 5.4, 0, 2); table(m, 8, m.ground(8, 9), 9, 0.3); for (const [x, z] of [[9.5, 3], [10.2, 4], [9.2, 4.6]]) { sack(m, x, m.ground(x, z), z, 1); bush(m, x, m.ground(x, z) + 0.55, z, 0.5, 'lavender'); }
    tree(m, 11, m.ground(11, 9), 10, 7, 'olive', r); tree(m, -7, m.ground(-7, 9), 9, 6, 'olive', r);
    gardenWall(m, [-9, m.ground(-9, 13), 13], [-1.6, m.ground(-1.6, 13), 13], 1, { solid: true }); gardenWall(m, [1.6, m.ground(1.6, 13), 13], [13, m.ground(13, 13), 13], 1, { solid: true });
  }, base);
  void steps;
}
