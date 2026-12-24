// Saltreach, the halfway village on the coast road. Boats in, tables laid,
// lamps lit, nobody home. The houses are Port Aurelle's, whitewashed and
// smaller, stepping down one lane from the road to a timber jetty.
import { LANE } from '../figures';
import { mulberry32 } from '../../../core/math';
import { PLACES, coastShore } from '../land';
import { barrel, bench, bollard, chimney, crate, house, lampPost, ropeCoil, steps, table, wallLantern } from '../../port/build/parts';
import { boat, heap, netDrape, oar, post, pot } from '../../port/build/basin-craft';
import { BLEACHED, TIDE, TINT, ground, mix, on, tone, type CoastYard } from './yard';

/** x, z, facing, width, depth, floors, name. Facing 0 looks out to sea, +PI/2 east. */
type House = [number, number, number, number, number, number, string];
const E = Math.PI / 2;
export const HOUSES: House[] = [
  [2738, -700, E * 0.86, 13, 9, 2, 'The Slack Tide'],
  [2796, -704, -E * 1.06, 9, 7.5, 1, 'the Marlows’ house'],
  [2744, -672, E * 1.1, 8.5, 7, 2, 'the netmaker’s house'],
  [2806, -680, -E * 1.02, 9, 7.5, 2, 'the Pells’ house'],
  [2752, -646, E * 1.05, 9, 7, 1, 'the widow Orrin’s house'],
  [2816, -652, -E * 0.9, 8.5, 7, 1, 'the ferryman’s house'],
  [2735, -622, 0.5, 9.5, 7, 1, 'the smokehouse'],
  [2826, -626, -0.3, 10, 7.5, 2, 'the harbour house'],
];
/** The lane down from the coast road to the jetty. */
export { LANE };
/** Where the long tables stand, laid for a homecoming. */
export const FEAST = { x: 2779, z: -660 };
export const JETTY = { x: 2791, z: -602, len: 46 };

export function saltreach(c: CoastYard) {
  const { m, y } = c, r = mulberry32(4129);
  for (const [i, [x, z, yaw, w, d, floors, name]] of HOUSES.entries()) {
    const s = Math.sin(yaw), k = Math.cos(yaw), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ground(x + (a * w * k + b * d * s) / 2, z + (-a * w * s + b * d * k) / 2));
    const base = Math.max(ground(x + s * (d / 2 + 0.8), z + k * (d / 2 + 0.8)), Math.min(...corners) + 0.1);
    on(m, x, z, yaw, () => {
      const h = house(m, w, d, { n: 311 + i * 7, floors, roof: 'gable', wall: 'plaster', tint: [0xfff8ea, 0xf3ead6, 0xffefd6, 0xe9e4d8][i % 4], footing: base - Math.min(...corners) + 0.8, dormers: floors > 1 ? 1 : 0, chimneys: 1, oriel: false, timbered: i === 0, wisteria: false });
      y.door(h.door[0], 0, h.door[1], { kind: i === 0 ? 'tavern' : 'home', name, w: Math.min(12, w), d: Math.min(9, d), floors: floors as 1 | 2 });
      wallLantern(m, h.door[0] + 1.05, 2.9, d / 2, 0.85);
      if (i === 0) { // the inn's board
        m.beam('timber', [-w / 2 + 1, 3.6, d / 2], [-w / 2 + 1, 3.7, d / 2 + 1.5], 0.12, 0.12, TINT.dark);
        m.box('planks', 0.08, 0.8, 1.05, -w / 2 + 1, 2.7, d / 2 + 0.85, { tint: 0x3c6a72 });
      }
      // Nets to dry, pots by the wall, wood stacked, a bench in the sun.
      if (i % 2) { for (const a of [-1, 1]) post(m, (w / 2 + 1.6) * -1, 0, a * 2.2, 2.5, 0.1, 1.5, false); netDrape(m, [-w / 2 - 1.6, 2.35, -2.2], [-w / 2 - 1.6, 2.35, 2.2], 0.25, { nx: -1, nz: 0, belly: 0.3, floats: true }); }
      else for (let q = 0; q < 3; q++) pot(m, w / 2 - 0.8 - q * 0.9, 0.02, d / 2 + 0.7, 0.4, 0.5, q === 0);
      bench(m, h.door[0] - 2, 0, d / 2 + 0.75, 0, 1.6);
      if (i > 3) barrel(m, w / 2 - 0.5, 0, d / 2 + 0.7, 1);
    }, base);
  }
  // The lane: worn setts, laid in short flags that follow the ground.
  for (let i = 1; i < LANE.length; i++) {
    const [ax, az] = LANE[i - 1], [bx, bz] = LANE[i], l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    for (let t = 0.6; t < l; t += 1.25) for (let q = -2; q <= 2; q++) {
      if (r() < 0.06) continue;
      const u = q * 0.82 + 0.25 * (r() - 0.5), x = ax + ((bx - ax) * t) / l + u * Math.cos(yaw), z = az + ((bz - az) * t) / l - u * Math.sin(yaw);
      on(m, x, z, yaw + 0.16 * (r() - 0.5), () => m.box('paving', 0.76, 0.5, 1.16, 0, -0.455, 0, { tint: tone(TINT.aged, 0.8 + 0.25 * r()), skip: 'Y' }));
    }
  }
  // The green, and the long tables. Every place is laid.
  on(m, FEAST.x + 14, FEAST.z + 3, 0.2, () => {
    for (const [a, tx] of [[0, -3.4], [1, 3.4]] as const) {
      const at = (x: number, z: number) => m.ground(x, z);
      for (let q = -1; q <= 1; q++) {
        const z = q * 2.7, g = at(tx, z);
        table(m, tx, g, z, E); bench(m, tx - 1.15, at(tx - 1.15, z), z, E, 2.3); bench(m, tx + 1.15, at(tx + 1.15, z), z, E, 2.3);
        for (const [dx, dz] of [[-0.3, -0.6], [0.3, -0.6], [-0.3, 0.5], [0.3, 0.5]]) {
          m.lathe('plain', [[0.02, 0], [0.15, 0.015], [0.17, 0.04]], tx + dx, g + 0.79, z + dz, 10, { tint: 0xe8dcc0 });
          m.lathe('plain', [[0.05, 0], [0.055, 0.12], [0.03, 0.12]], tx + dx * 0.4, g + 0.79, z + dz + 0.2, 8, { tint: 0x7a5a3a });
        }
        m.sphere('plain', 0.17, tx, g + 0.86, z - 0.1, [0xc88a48, 0xb9683f, 0xd8a860][(q + 1 + a) % 3], 8, 0.7);
        m.cyl('plain', 0.035, 0.03, 0.2, tx, g + 0.79, z + 0.9, 6, { tint: 0xf4ecd4 }); m.sphere('glow', 0.045, tx, g + 1.04, z + 0.9, TINT.glass, 6, 1.6);
      }
    }
    // Bunting between four poles.
    const poles = [[-7, -5.5], [7, -5.5], [7, 6], [-7, 6]] as const;
    for (const [x, z] of poles) { const g = m.ground(x, z); m.beam('timber', [x, g - 0.8, z], [x, g + 4.2, z], 0.16, 0.16, TINT.oak, 6); }
    for (let i = 0; i < 4; i++) {
      const [ax, az] = poles[i], [bx, bz] = poles[(i + 1) % 4], ga = m.ground(ax, az) + 4, gb = m.ground(bx, bz) + 4;
      m.rope([ax, ga, az], [bx, gb, bz], 0.8, 0.035);
      for (let q = 1; q < 12; q++) { const t = q / 12, x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = ga + (gb - ga) * t - 3.2 * t * (1 - t), ux = (bx - ax) / Math.hypot(bx - ax, bz - az) * 0.17, uz = (bz - az) / Math.hypot(bx - ax, bz - az) * 0.17; m.cloth((['navy', 'gold', 'canvas', 'teal'] as const)[q % 4], [[x - ux * 0.1, h - 0.4, z - uz * 0.1], [x + ux * 0.1, h - 0.4, z + uz * 0.1], [x + ux, h, z + uz], [x - ux, h, z - uz]]); }
    }
  });
  for (const [x, z] of [[2761, -708], [2783, -684], [2771, -652], [2793, -632]]) on(m, x, z, 0, () => lampPost(m, 0, 0, 0, 3.4));
  // The well at the turn of the lane.
  on(m, 2759, -682, 0, () => { m.lathe('rubble', [[1.15, -0.5], [1.12, 0.85], [0.82, 0.85], [0.8, 0]], 0, 0, 0, 14, { tint: TINT.aged }); m.disc('water', 0.8, 0, 0.35, 0, 14, 0x23484a); for (const s of [-1, 1]) m.beam('timber', [s * 1, 0.6, 0], [s * 1, 2.5, 0], 0.15, 0.15, TINT.oak); m.at(0, 0, 0, 0, () => m.gable(2.6, 1.5, 0.6, 0, 2.45, 0, { over: 0.2, verge: 0.2, tint: TINT.slate })); m.solid(2.1, 1, 2.1, 0, 0, 0); });
  // The hard and the jetty.
  const deck = TIDE + 1.55;
  on(m, JETTY.x, JETTY.z, 0.06, () => {
    for (let z = -6; z < JETTY.len; z += 0.42) m.box('planks', 3.1 + 0.16 * r(), 0.09, 0.38, 0.05 * (r() - 0.5), 0, z, { tint: tone(BLEACHED, 0.78 + 0.26 * r()), yaw: 0.02 * (r() - 0.5) });
    for (const s of [-1.35, 1.35]) m.beam('timber', [s, -0.16, -6], [s, -0.16, JETTY.len], 0.22, 0.26, TINT.oak);
    for (let z = -2; z <= JETTY.len; z += 5.2) for (const s of [-1.55, 1.55]) post(m, s, -0.2, z, z % 3 < 1.5 ? 1.25 : 0.4, 0.17, 5.5, z > 6);
    m.solid(3.2, 0.5, JETTY.len + 6, 0, -0.45, JETTY.len / 2 - 3);
    // The head: a tee, with a lamp and the bell that calls the boats in.
    const e = JETTY.len - 2;
    for (let x = -5.4; x <= 5.4; x += 0.42) m.box('planks', 0.38, 0.09, 4.2, x, 0.012, e, { tint: tone(BLEACHED, 0.78 + 0.26 * r()) });
    m.solid(11.2, 0.5, 4.2, 0, -0.44, e);
    for (const x of [-5, 5]) for (const q of [-1.8, 1.8]) post(m, x, -0.2, e + q, 1.1, 0.18, 6, true);
    lampPost(m, 4.4, 0, e - 1.2, 3.2);
    for (const s of [-0.55, 0.55]) m.beam('timber', [-3.4 + s, 0, e], [-3.4 + s, 2.5, e], 0.16, 0.16, TINT.dark); m.beam('timber', [-4.2, 2.5, e], [-2.6, 2.5, e], 0.2, 0.2, TINT.dark);
    m.lathe('metal', [[0.34, 0], [0.3, 0.12], [0.2, 0.42], [0.08, 0.52], [0, 0.54]], -3.4, 1.85, e, 14, { tint: TINT.verdigris });
    crate(m, 1.1, 0, 9, 0.8, 0.3); crate(m, 1.05, 0.8, 9.05, 0.6, 0.9); barrel(m, -1.05, 0, 14, 1); ropeCoil(m, 1, 0, 20, 1.1); heap(m, -0.9, 0, 26, 0.7, 0.42, 0xa8603c, r, true);
    for (const s of [1, -1]) bollard(m, s * 1.25, 0.05, 32, 0.7, 0.14);
    // Three boats lie at it, oars shipped, dry as a bone inside.
    for (const [x, z, L, yaw, paint, sail] of [[3.9, 20, 7.6, 0.05, 0x3f7f86, 'furled'], [-3.9, 27, 6.4, 3.2, 0xb5533c, 'bare'], [3.6, 32.5, 5.6, 0.02, 0xe0c27a, 'bare']] as const) {
      const g = Mast(c, L, paint, sail, r);
      const p = m.world(x, 0, z);
      g.position.set(p.x, TIDE, p.z);
      g.rotation.y = 0.06 + yaw;
      c.root.add(g);
      const o = x * 1.7 + z;
      c.moving.push((t) => { g.position.y = TIDE + 0.07 * Math.sin(t * 0.9 + o); g.rotation.z = 0.03 * Math.sin(t * 0.7 + o); });
      m.rope([x - Math.sign(x) * 1.1, 0.35 + TIDE - deck + 1.2, z + L * 0.42], [Math.sign(x) * 1.5, 0.8, z + L * 0.55], 0.25, 0.045);
    }
  }, deck);
  // Boats hauled up on the sand, nets on their frames, pots in ranks.
  for (const [x, z, L, yaw, paint] of [[2762, -606, 7, 0.25, 0x5c7f4e], [2749, -603, 5.8, -0.15, 0x9c4a38], [2814, -607, 6.6, -0.35, 0x40627e], [2827, -610, 5.4, 0.1, 0xe8dcc0], [2772, -611, 4.6, 0.55, 0xc0893c]] as const)
    on(m, x, z, yaw, () => { boat(m, L, { paint, sail: 'bare', cargo: L > 6 ? 'nets' : 'pots', oars: true, n: Math.round(x) }); m.solid(L * 0.34, 1.1, L * 0.86, 0, -0.4, 0); for (const s of [-1, 1]) m.beam('timber', [s * L * 0.3, -0.7, 0], [s * L * 0.17, 0.35, 0], 0.13, 0.13, TINT.oak); }, ground(x, z) + 0.42);
  for (const [x, z, yaw] of [[2741, -611, 0.3], [2804, -613, -0.2], [2838, -616, 0.1]] as const) on(m, x, z, yaw, () => {
    for (const a of [-2.6, 0, 2.6]) { post(m, a, 0, 0, 2.5, 0.1, 1.4, false); }
    m.beam('timber', [-2.9, 2.45, 0], [2.9, 2.45, 0], 0.11, 0.11, TINT.oak, 6);
    netDrape(m, [-2.6, 2.4, 0], [0, 2.4, 0], 0.2, { floats: true, belly: 0.4 }); netDrape(m, [0, 2.4, 0], [2.6, 2.4, 0], 0.4, { belly: 0.3, tint: 0xe8c89a });
  });
  for (let i = 0; i < 9; i++) on(m, 2798 + (i % 3) * 1.1, -617 - Math.floor(i / 3) * 1.05, r(), () => pot(m, 0, 0, 0, 0.44, 0.55, i < 4));
  on(m, 2753, -611, 0.4, () => { oar(m, [0, 0.1, -1.6], [0.4, 0.25, 1.6]); oar(m, [0.5, 0.08, -1.5], [0.2, 0.2, 1.7]); });
  // A sea wall of rough stone, with steps through it at the lane's foot.
  for (let x = 2730; x < 2842; x += 2.2) {
    if (Math.abs(x - JETTY.x) < 4) continue;
    let z = -590;
    while (coastShore(x, z).d < 26 && z > -640) z -= 0.5;
    on(m, x, z, 0.03 * Math.sin(x), () => m.box('rubble', 2.3, 1.9, 0.8, 0, -1.15 + 0.08 * Math.sin(x * 1.3), 0, { tint: TINT.aged, foot: mix(TINT.aged, TINT.damp, 0.6), solid: true }));
  }
  on(m, JETTY.x, -611, 0, () => steps(m, 4, 0.9, 0, -0.7, 0, { tint: TINT.aged }));
  void chimney; void PLACES;
}
function Mast(c: CoastYard, L: number, paint: number, sail: 'furled' | 'bare', r: () => number) {
  return (c.m.constructor as typeof import('../../port/build/mason').Mason).model(c.m, 'Saltreach boat', (m) => { boat(m, L, { paint, sail, mast: sail === 'furled', cargo: 'nets', oars: true, fine: true, n: Math.round(r() * 99) }); });
}
