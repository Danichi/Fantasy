import { CASTLE_FRAME, LEVEL } from '../../portCity';
import { crenels, roundTower, squareTower } from './academy-kit';
import type { PortYard } from './context';
import type { Mason, V3 } from './mason';
import { TINT, bench, bush, chimney, cypress, lantern, steps, tone, tree, wallLantern, window } from './parts';

// Castle Aurelle on its green hill: a cream sea castle older than the city.
// Frame: +z is the city side (the gatehouse), +x the sea cliff.
const T = 0xfff0d6, W = 9.5; // wash of the old walls, height of the wall walk

/** A curtain wall from a to b (its outer face to the left of a→b... seen from outside, a is on the left). */
function curtain(m: Mason, a: [number, number], b: [number, number], h = W, sink = 9) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), th = 2.4;
  m.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, yaw, () => {
    m.box('ashlar', len, sink + 2, th + 1, 0, -sink, 0, { tint: tone(T, 0.92), foot: tone(T, 0.66), batter: 0.5, skip: 'Y' });
    m.box('ashlar', len, h - 2, th, 0, 2, 0, { tint: T, foot: tone(T, 0.9), skip: 'yY' });
    m.box('paving', len, 0.2, th + 0.3, 0, h - 0.1, 0, { tint: 0xe6dcc6 });
    m.box('plain', len, 0.22, th + 0.5, 0, h - 0.6, 0, { tint: 0xeedfc0 });
    crenels(m, len, th / 2 + 0.15, h, T);
    for (let i = 1; i < len / 7; i++) m.decal('slit', 0.42, 1.4, -len / 2 + i * 7, h * 0.45, th / 2 + 0.03);
    // weathered buttresses on the outer face
    for (let i = 1; i < len / 14; i++) m.box('ashlar', 1.6, h - 2.4 + sink, 1.1, -len / 2 + i * 14, -sink, th / 2 + 0.4, { tint: tone(T, 0.96), foot: tone(T, 0.7), batter: 0.12 });
    m.solid(len, h + sink, th, 0, -sink, 0);
    m.solid(len, 1.6, 0.5, 0, h, th / 2 - 0.1);
  });
}
/** A hall inside the walls: battlemented, or with a slate roof. */
function hall(m: Mason, x: number, z: number, w: number, d: number, h: number, roof: boolean) {
  m.at(x, z, 0, 0, () => {
    m.box('ashlar', w, h, d, 0, 0, 0, { tint: T, foot: tone(T, 0.84), skip: 'Y' });
    m.box('plain', w + 0.4, 0.28, d + 0.4, 0, h - 0.3, 0, { tint: 0xeedfc0 });
    for (const [len, off, yaw] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]] as const) m.at(0, 0, 0, yaw, () => {
      if (!roof) crenels(m, len + 0.4, off + 0.2, h - 0.1, T);
      const n = Math.max(1, Math.floor(len / 4.2));
      for (let i = 0; i < n; i++) { const px = -len / 2 + ((i + 0.5) / n) * len; m.decal(i % 3 === 1 ? 'lancetLit' : 'lancet', 1.05, 2.9, px, h - 4.4, off + 0.03); m.archTrim('ashlar', px, h - 4.4, off, 1.02, 2, 0.2, 1, 'pointed', TINT.pale); if (h > 9 && i % 2 === 0) window(m, px, 2.4, off, 0.95, 1.5); }
    });
    if (roof) m.hip(w, d, d * 0.46, 0, h, 0, { tint: TINT.slateWarm });
    m.solid(w, h + 2, d, 0, 0, 0);
  });
}
export function buildCastle(y: PortYard) {
  const { m } = y, F = CASTLE_FRAME, gx = -7.6;
  m.at(F.at[0], F.at[1], LEVEL.castle, F.yaw, () => {
    // The ring: west tower, city front broken by the gatehouse and a square bastion, sea front, north towers.
    curtain(m, [-49, 27], [gx - 9, 31]);
    curtain(m, [gx + 9, 31], [22, 30]);
    curtain(m, [22, 30], [26, 38], W - 1.5);
    curtain(m, [26, 38], [52, 36], W - 1.5);
    curtain(m, [52, 36], [53, 4], W - 1.5);
    curtain(m, [53, 4], [50, -30]);
    curtain(m, [50, -30], [6, -33]);
    curtain(m, [6, -33], [-48, -31]);
    curtain(m, [-48, -31], [-49, 27]);
    squareTower(m, -49, 0, 27, 7.4, 7.4, 17, { tint: T, sink: 10 });
    squareTower(m, 26, 0, 37, 6, 6, 11, { tint: T, sink: 10 });
    squareTower(m, 52, 0, 36, 7, 7, 10.5, { tint: T, sink: 14 });
    squareTower(m, 53, 0, 4, 5.4, 5.4, 15.5, { tint: T, sink: 14 });
    roundTower(m, 50, 0, -30, 5, 14, { tint: T, sink: 12 });
    roundTower(m, 5, 0, -33, 4, 12.5, { tint: T, sink: 10 });
    roundTower(m, -48, 0, -31, 5, 15, { tint: T, sink: 10 });

    // Gatehouse over the castle climb.
    m.at(gx, 31, 0, 0, () => {
      for (const s of [-1, 1]) { roundTower(m, s * 6.4, 0, 1.6, 3.7, 14, { tint: T, sink: 8 }); m.banner(1.7, 5.4, s * 6.4, 10.6, 5.75); }
      m.wall('ashlar', 9, 11.5, 6, 0, 0, 0, [{ x: 0, w: 4.8, spring: 3.4, trim: 0.5 }], { tint: T, solid: true });
      m.at(0, 0, 0, 0, () => { crenels(m, 9, 3.2, 11.4, T); m.box('plain', 9, 0.25, 6.6, 0, 11.1, 0, { tint: 0xeedfc0 }); });
      m.at(0, 0, 0, Math.PI, () => crenels(m, 9, 3.2, 11.4, T));
      m.decal('stoneSun', 2.2, 2.2, 0, 7.4, 3.04);
      // Portcullis drawn up into the arch.
      for (let i = -4; i <= 4; i++) m.beam('metal', [i * 0.52, 4.3, 1.4], [i * 0.52, 5.7, 1.4], 0.09, 0.09, TINT.iron);
      for (const h of [4.6, 5.2]) m.beam('metal', [-2.4, h, 1.4], [2.4, h, 1.4], 0.09, 0.09, TINT.iron);
      for (const s of [-1, 1]) { m.at(s * 2.35, -2.2, 0, (s * Math.PI) / 2, () => m.decal('plank', 2.6, 3.9, 0, 0.05, 0.05, {})); wallLantern(m, s * 3.4, 4.4, 3, 0.9); }
      m.box('paving', 5, 0.08, 9, 0, 0, 0, { tint: 0xe6dcc6, skip: 'Y' });
    });

    // The keep, its stair turret and the city's great flag.
    squareTower(m, -1, 0, -6, 17, 15, 23, { tint: T });
    squareTower(m, 6.4, 0, -11, 4.8, 4.8, 28.5, { tint: T, windows: false });
    m.at(-1, 2, 0, 0, () => { m.decal('gothic', 2.6, 5, 3.6, 13.6, -0.48 + 0.03); m.archTrim('ashlar', 3.6, 13.6, -0.5, 2.5, 2.7, 0.3, 1, 'pointed', TINT.pale); });
    m.beam('timber', [6.4, 28.5, -11], [6.4, 39, -11], 0.22, 0.22, TINT.dark, 8);
    m.sphere('metal', 0.3, 6.4, 39.1, -11, TINT.gold, 8);
    const n = 5, fw = 5.6, fh = 2.6;
    void n; m.at(6.4, -11, 0, -0.5, () => m.cloth('flag', [[0.1, 36.1, 0], [fw, 35.6, 0.5], [fw, 35.6 + fh, 0.5], [0.1, 36.1 + fh, 0]]));
    // West tower house and the halls round the inner ward.
    squareTower(m, -28, 0, -8, 8.5, 8.5, 20, { tint: T });
    hall(m, -18, -9, 13, 9, 12.5, false);
    hall(m, 20, -9, 25, 12, 15.5, false);
    hall(m, 39, -14, 14, 11, 10, true);
    hall(m, -36, -24, 18, 9, 7.5, true);
    chimney(m, -31, 11, -24, 3, 3); chimney(m, 43, 14, -14, 2.6, 2);
    // The chart room's door at the foot of the keep, above a flight of steps.
    steps(m, 6, 1.5, -1, 0, 7.2, { tint: T, cheeks: true });
    m.box('ashlar', 7, 1.5, 3, -1, 0, 2.9, { tint: T, solid: true });
    m.decal('gate', 3, 4.2, -1, 1.5, 1.56 + 0.45); m.archTrim('ashlar', -1, 1.5, 1.5, 3, 2.7, 0.45, 1, 'round', TINT.pale, 12, 0.55);
    y.door(-1, 1.55, 3.3, { kind: 'hall', name: 'Aurelle Citadel · Chart Room', w: 17, d: 14, floors: 2 });
    for (const s of [-1, 1]) { m.banner(1.8, 7, -1 + s * 5, 13.5, 1.95); wallLantern(m, -1 + s * 2.6, 5, 1.5, 1); }
    // Ward: a wall stair, well, trees and benches.
    m.at(-44.6, 8, 0, 0, () => steps(m, 2.6, W, 0, 0, 0, { tint: T }));
    m.box('ashlar', 2.6, 0.4, 3, -45.6, W - 0.4, -20.4, { tint: T, solid: true });
    m.lathe('ashlar', [[1.3, 0], [1.3, 0.9], [1, 0.9], [1, 0.2], [0, 0.2]], -24, 0, 12, 14, { tint: T }); m.solid(2.2, 0.9, 2.2, -24, 0, 12);
    for (const s of [-1, 1]) m.beam('timber', [-24 + s * 1.3, 0, 12], [-24 + s * 1.3, 2.6, 12], 0.16, 0.16, TINT.oak); m.gable(3.4, 2.2, 1.1, -24, 2.6, 12, { over: 0.25 });
    const spots: V3[] = [[-38, 14, 8], [-30, 20, 7], [16, 20, 7.5], [34, 24, 7], [44, 14, 8]];
    for (const [px, pz, h] of spots) { tree(m, px, 0, pz, h, 'broad'); bench(m, px + 2.4, 0, pz + 1, 0.4, 1.7, true); }
    for (const [px, pz] of [[-44, -14], [12, 4], [28, 4], [46, -4]]) cypress(m, px, 0, pz, 9);
    lantern(m, gx, 6, 31, 1.2, 0.4);
    // Scrub softens the foot of the walls on the city side.
    for (let i = 0; i < 16; i++) { const px = -44 + i * 5.8 + Math.sin(i * 7) * 1.5; if (Math.abs(px - gx) < 13) continue; const pz = (px > 24 ? 41.5 : 34.5) + Math.cos(i * 5) * 1.2; bush(m, px, m.ground(px, pz) - 0.1, pz, 1.8 + (i % 3) * 0.5); }
  });
}
