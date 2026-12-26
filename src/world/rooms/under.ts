import { CLOTH, METAL } from './dress';
import type { Look } from './kit';
import { portal, type Room } from './shell';

// Under Port Aurelle: the tunnel, the Quiet Hands' den and the old cistern.
// From the stairs at the front (+z) to the cistern at the back:
//   z 18..22   stairs up to the trapdoor
//   z  6..18   a vaulted tunnel, walkway on the left, the sewer channel on the right
//   z -10..6   the den: Sallow's table, Nix's stall, a gaming table, bedrolls,
//              and the canal landing on the right with a moored skiff
//   z -22..-10 the cistern behind an iron gate: a sunken pool, pillars, rats
// Street grates over the canal and the cistern let the day down in bars.

type V3 = [number, number, number];
const { IRON } = METAL;
const ROCK: Look = { tint: '#8f958f', edge: 0 }, OAK: Look = { tint: '#8a7660' };

export function undercity(r: Room) {
  const { k, d, W, D } = r, HT = 3.6, TOP = 5;
  Object.assign(r.look, { sunFrom: 'w', high: 30, wet: 1, mirror: 0.9, haze: 2.6, dust: 500, lampsByDay: 1 });
  k.lo.set(-W / 2, -0.6, -D / 2); k.hi.set(W / 2, TOP, D / 2);
  // Walls reach below the floor so the water's edges never show a gap.
  const wall = (x: number, z: number, w: number, dd: number, h = TOP) => { k.box('brick', w, h + 1, dd, x, (h - 1) / 2, z, ROCK); r.solid(w, h + 1, dd, x, (h - 1) / 2, z); };
  const slab = (w: number, dd: number, x: number, z: number) => { k.box('flags', w, 0.2, dd, x, -0.1, z, { tint: '#9aa09c', edge: 0 }); r.solid(w, 0.2, dd, x, -0.1, z); };
  const water = (x: number, z: number, w: number, dd: number) => {
    k.sheet('water', Math.round(w * 4), Math.round(dd * 4), (a, b) => [x + (a - 0.5) * w, -0.35 + 0.006 * Math.sin(a * w * 5 + b * 3) * Math.sin(b * dd * 4), z + (0.5 - b) * dd], { tint: '#14302c', rough: 0.04, solid: false }, [w, dd]);
    k.block(w, 0.1, dd, x, -0.42, z, 0, [0.03, 0.05, 0.05]);
    r.solid(w, 0.2, dd, x, -0.7, z); // the bed: shallow, you can climb out
    for (const s of [-1, 1]) { k.box('flags', w + 0.2, 0.75, 0.1, x, -0.42, z + s * (dd / 2 + 0.05), { tint: '#6d756c', edge: 0 }); k.box('flags', 0.1, 0.75, dd + 0.2, x + s * (w / 2 + 0.05), -0.42, z, { tint: '#6d756c', edge: 0 }); }
  };
  const curb = (w: number, h: number, dd: number, x: number, z: number) => { k.box('flags', w, h, dd, x, h / 2, z, { tint: '#a2a89f', edge: 0.03 }); r.solid(w, h, dd, x, h / 2, z); };
  slab(4.4, 16, -0.1, 12); slab(13.3, 16, -4.35, -2); slab(2.6, 14, 3.6, -3); slab(W, 3.3, 0, -11.65); slab(W, 2.3, 0, -20.85);
  for (const s of [-1, 1]) slab(6.85, 6.4, s * 7.575, -16.5);
  // Overhead: brick, with two street grates.
  const grates: [number, number, number, number][] = [[6.6, -1.2, 1.8, 3.2], [1.2, -16.2, 3.0, 2.4]];
  k.slab('brick', [-W / 2, TOP, -D / 2], [1, 0, 0], [0, 0, 1], W, D, 0.3, { tint: '#6f7672' }, grates.map(([x, z, w, dd]) => ({ a0: x - w / 2 + W / 2, a1: x + w / 2 + W / 2, b0: z - dd / 2 + D / 2, b1: z + dd / 2 + D / 2 })));
  for (const [x, z, w, dd] of grates) { portal(r, [x, TOP + 0.05, z], [1, 0, 0], [0, 0, 1], w / 2, dd / 2, 9); for (const s of [-1, 1]) { k.box('flags', w + 0.5, 0.3, 0.25, x, TOP - 0.1, z + s * (dd / 2 + 0.12), { tint: '#8a908a' }); k.box('flags', 0.25, 0.3, dd + 0.2, x + s * (w / 2 + 0.12), TOP - 0.1, z, { tint: '#8a908a' }); } }
  // A bay of brick vault along z between two springings, with stone ribs.
  const bay = (x0: number, x1: number, z0: number, z1: number, spring: number, crown: number, ribs: number) => {
    const c = (x0 + x1) / 2, h = (x1 - x0) / 2, arc = (a: number): [number, number] => [c - Math.cos(a * Math.PI) * h, spring + Math.sin(a * Math.PI) * (crown - spring)];
    k.sheet('brick', 18, Math.round((z1 - z0) / 0.7), (a, b) => { const [x, y] = arc(a); return [x, y, z0 + (z1 - z0) * b]; }, { tint: '#8d938c', solid: false }, [h * 2.6, z1 - z0]);
    for (let i = 0; i < 9; i++) { const [xa, ya] = arc(i / 9), [xb, yb] = arc((i + 1) / 9); k.at((xa + xb) / 2, 0, 0, () => k.block(Math.hypot(xb - xa, yb - ya) + 0.05, 0.15, z1 - z0, 0, 0.1, (z0 + z1) / 2, 0, [0.2, 0.2, 0.18]), (ya + yb) / 2, Math.atan2(yb - ya, xb - xa)); }
    for (let j = 0; j < ribs; j++) {
      const z = z0 + ((z1 - z0) * (j + 0.5)) / ribs;
      for (let i = 0; i < 14; i++) { const [xa, ya] = arc(i / 14), [xb, yb] = arc((i + 1) / 14); k.at((xa + xb) / 2, z, 0, () => k.box('flags', Math.hypot(xb - xa, yb - ya) + 0.02, 0.2, 0.36, 0, -0.06, 0, { tint: '#a2a89f', edge: 0.02, solid: false }), (ya + yb) / 2, Math.atan2(yb - ya, xb - xa)); }
      for (const x of [x0 + 0.08, x1 - 0.08]) k.box('flags', 0.26, spring + 0.4, 0.42, x, spring / 2 - 0.2, z, { tint: '#a2a89f', edge: 0.03 });
    }
  };
  // Stairs down from the trapdoor.
  for (let i = 0; i < 8; i++) { const h = 0.22 + i * 0.42; k.box('flags', 2.6, h, 0.5, 0, h / 2, D / 2 - 3.6 + i * 0.5, { tint: '#a8ada4', edge: 0.03 }); r.solid(2.6, h, 0.5, 0, h / 2, D / 2 - 3.6 + i * 0.5); }
  k.box('boards', 1.6, 0.1, 1.2, 0, HT - 0.1, D / 2 - 0.6, OAK); for (const x of [-0.5, 0.5]) k.box('plain', 0.08, 0.03, 1.2, x, HT - 0.165, D / 2 - 0.6, IRON);
  wall(-1.6, 20, 0.4, 4); wall(1.6, 20, 0.4, 4); wall(0, D / 2 + 0.2, 3.6, 0.4);
  k.box('brick', 3, 0.3, 4, 0, HT + 0.1, 20, ROCK);
  // The tunnel.
  wall(-2.4, 12, 0.4, 12); wall(4.6, 12, 0.4, 12); curb(0.35, 0.5, 12, 2.2, 12); water(3.4, 12, 2.1, 12);
  bay(-2.2, 4.4, 6, 18, 1.9, HT, 5);
  k.box('brick', 8, 1.6, 0.4, 1.1, TOP - 0.7, 6, ROCK); k.box('brick', 8, 1.6, 0.4, 1.1, TOP - 0.7, 18.1, ROCK); for (const s of [-1, 1]) k.box('brick', 2.2, 6, 0.4, s * 2.8 + 0.2, 2, 18.2, ROCK);
  const west = (x: number, z: number, fn: () => void) => k.at(x, z, Math.PI / 2, fn), east = (x: number, z: number, fn: () => void) => k.at(x, z, -Math.PI / 2, fn);
  west(-2.2, 14.5, () => d.sconce(1.9, true, 4)); west(-2.2, 8.8, () => d.sconce(1.9, true, 4));
  // The Quiet Hands' mark, where the tunnel opens: a hand in red paint.
  west(-2.19, 12, () => { const red: Look = { tint: '#a01a12', edge: 0, solid: false }; k.box('plain', 0.24, 0.26, 0.004, 0, 1.92, 0.004, red); for (let i = 0; i < 4; i++) k.box('plain', 0.045, 0.27 - Math.abs(i - 1.4) * 0.04, 0.004, -0.09 + i * 0.062, 2.18 - Math.abs(i - 1.4) * 0.015, 0.004, red, 0, 0, (1.5 - i) * 0.09); k.box('plain', 0.05, 0.2, 0.004, 0.17, 1.98, 0.004, red, 0, 0, -0.75); for (let i = 0; i < 4; i++) k.box('plain', 0.014, 0.1 + i * 0.05, 0.004, -0.08 + i * 0.05, 1.76 - i * 0.025, 0.004, red); });
  for (const [x, z] of [[-1.9, 17.3], [-1.85, 7.0]]) d.barrel(x, z, 0, 0.85); d.coil(-1.8, 0, 10.4, 0.24, 4);
  k.cord('plain', [[4.3, 2.35, 6], [4.3, 2.35, 18]], 0.07, { tint: '#5a6a60', metal: 0.5, rough: 0.5 }, 9); for (const z of [8, 11, 14, 17]) k.lathe('plain', [[0.07, -0.05], [0.1, -0.05], [0.1, 0.05], [0.07, 0.05]], 4.3, 2.35, z, { tint: '#4c5a52', metal: 0.5 }, 12, Math.PI / 2);
  // Planks where the channel runs out into the canal.
  for (let i = 0; i < 8; i++) k.box('boards', 2.6, 0.07, 0.25, 3.55, -0.02, 4.05 + i * 0.27, { ...OAK, solid: false }, 0, (k.rnd() - 0.5) * 0.04); r.solid(2.6, 0.12, 2.2, 3.55, -0.04, 5);

  // The den.
  wall(-6.2, 6, 7.6, 0.4); wall(7.8, 6, 6.4, 0.4); wall(-W / 2 - 0.2, -8, 0.4, 28); wall(W / 2 + 0.2, -8, 0.4, 28); wall(-9.3, -10, 2.6, 0.4); wall(2.2, -10, 16.4, 0.4); wall(0, -D / 2 - 0.2, W, 0.4);
  k.box('brick', 2, 2.6, 0.4, -7, TOP - 1.3, -10, ROCK);
  for (const [x, z] of [[-4, -1], [2.5, -1], [-4, -6.5], [2.5, -6.5]]) { k.box('flags', 0.7, 2.5, 0.7, x, 1.25, z, { tint: '#a2a89f', edge: 0.05 }); k.box('flags', 0.95, 0.24, 0.95, x, 0.12, z, { tint: '#969c94', edge: 0.04 }); k.box('flags', 0.95, 0.26, 0.95, x, 2.55, z, { tint: '#969c94', edge: 0.05 }); r.solid(0.7, HT, 0.7, x, HT / 2, z); }
  bay(-11, -4, -9.8, 5.8, 2.6, 4.7, 4); bay(-4, 2.5, -9.8, 5.8, 2.6, 4.7, 4);
  for (const x of [-4, 2.5]) for (const [z0, z1] of [[-9.8, -6.5], [-6.5, -1], [-1, 5.8]]) { const m = (z0 + z1) / 2, h = (z1 - z0) / 2; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI, b = ((i + 1) / 12) * Math.PI, y = 2.6 + Math.min(Math.sin(a), Math.sin(b)) * 1.7; k.box('brick', 0.5, TOP - y, h * (Math.cos(a) - Math.cos(b)) + 0.01, x, (TOP + y) / 2, m - (h * (Math.cos(a) + Math.cos(b))) / 2, ROCK); } }
  // The canal landing: water, a jetty, a moored skiff, stacked cargo, rings and rope.
  water(7.5, -2, 5, 16); water(3.4, 5, 2.1, 2); curb(0.35, 0.5, 14, 4.95, -3);
  for (let i = 0; i < 12; i++) k.box('boards', 1.6, 0.07, 0.86, 5.6, 0.02, -8 + i, { ...OAK, tint: k.pick(['#8a7660', '#7a6a58', '#988470']) }, 0, (k.rnd() - 0.5) * 0.04); r.solid(1.6, 0.1, 12, 5.6, 0.02, -2.6);
  for (let i = 0; i < 4; i++) { k.cyl('joinery', 0.11, 1.5, 6.35, 0.1, -7 + i * 3, { tint: '#6a5a48' }, 10); }
  skiff(r, 8, -3); k.swag('plain', [6.35, 0.75, -4], [7.7, 0.2, -4.9], 0.25, 0.018, { tint: '#b89a68' });
  r.spot('boat', 5.8, -3, -Math.PI / 2);
  for (const [x, z, s, y] of [[9.5, 4.6, 0.85, 0], [9.6, 3.6, 0.75, 0], [8.5, 4.7, 0.7, 0], [9.5, 4.5, 0.6, 0.85], [10, -9, 0.8, 0], [9.0, -9.2, 0.7, 0]]) d.crate(x, z, s, y, k.rnd() * 0.3, y > 0, y === 0);
  d.barrel(8.1, -9.2);
  east(W / 2, -5, () => d.sconce(1.9, true, 4)); east(W / 2, 2, () => d.sconce(1.9, true, 3));
  // Mother Sallow's table, her ledgers and the strongbox under a green lamp.
  k.at(-5.5, -8.4, 0, () => { const y = d.table(2.2, 1.0); d.openBook(0.3, y, 0.05, 0.2); d.stack(-0.75, y, -0.15, 5); d.stack(-0.5, y, -0.25, 3); d.ink(0.75, y, -0.2); d.candelabrum(-0.15, y, -0.3, 3, 0, 2.2); d.scales(0.85, y, 0.12, 0.4); for (let i = 0; i < 26; i++) k.cyl('plain', 0.017, 0.004, -0.35 + (i % 5) * 0.045 + k.rnd() * 0.02, y + 0.002 + (i / 5 | 0) * 0.004, 0.22 + k.rnd() * 0.05, METAL.BRASS, 9); });
  k.prop('strongbox', -7.8, 0, -9.35, 0); r.solid(0.8, 0.6, 0.6, -7.8, 0.3, -9.35); k.prop('throneChair', -5.5, 0, -9.35, 0, { s: 0.85 }); d.rug(-5.5, -8.2, 3.4, 2.4, 0, 2);
  west(-10.95, -6, () => d.shelves(2.4, 2.2, 0.4, 5, (y, w, i, c) => d.stock(['boxes', 'jars', 'bottles', 'books', 'odds'][i], y, w, c, 0.38)));
  r.keeper(-5.5, -9.0, 0); d.lantern(-5.5, 2.3, -7.6, 4.6, 7, '#8fe09a'); west(-W / 2, -8, () => d.sconce(1.9, true, 3.4));
  // Nix's stall: whatever fell off a wagon, under an awning of somebody's sail.
  k.at(-7.5, -1.5, Math.PI / 2, () => { const y = d.counter(2.6); d.jar(-0.9, y, 0); d.jar(-0.7, y, 0.1); k.prop('mantelClock', -0.35, y, -0.02, 0.2); k.prop('vase', 0.05, y, 0.05); k.prop('goblet', 0.28, y, -0.1); k.prop('goblet', 0.36, y, 0.08); d.candelabrum(0.75, y, 0, 3, 0, 2); k.prop('compass', 1.05, y, 0.1, 0.4); d.painting(0, 0.78, false, 0.7); });
  k.sheet('linen', 16, 6, (a, b) => [-10.9 + b * 3.6, 2.75 - Math.sin(b * Math.PI) * 0.18 - b * 0.25, -3.1 + a * 3.2 + Math.sin(b * 7) * 0.02], { tint: '#a08c68', solid: false }, [3.2, 3.6], true); for (const z of [-3.1, 0.1]) k.cyl('joinery', 0.035, 2.5, -7.3, 1.25, z, OAK, 7);
  west(-10.95, -1.5, () => d.shelves(2.6, 2.2, 0.42, 4, (y, w, i, c) => d.stock(i % 2 ? 'cloth' : i ? 'odds' : 'boxes', y, w, c, 0.4))); r.spot('nix', -8.6, -1.5, Math.PI / 2);
  // The gaming table, by the fire basket.
  k.at(-0.8, -3.8, 0, () => { const y = d.table(2.0, 1.1); d.cards(0.1, y, 0.1); d.mug(-0.6, y, 0.25); d.mug(0.65, y, -0.28); d.mug(-0.3, y, -0.33); d.candles(0, y, -0.12, 4, 1.6); d.bottle(0.4, y, 0.3); for (let i = 0; i < 3; i++) k.box('plain', 0.022, 0.022, 0.022, -0.1 + i * 0.06, y + 0.011, 0.28 - i * 0.03, { tint: '#e2d8c0', edge: 0.003, solid: false }, 0, i); for (let i = 0; i < 14; i++) k.cyl('plain', 0.016, 0.004, -0.5 + k.rnd() * 0.9, y + 0.003, k.rnd() * 0.5 - 0.25, METAL.BRASS, 8); });
  for (const [z, a] of [[-2.9, Math.PI], [-4.7, 0]] as const) { k.at(-0.8, z, a, () => d.bench(1.8)); for (const x of [-1.3, -0.3]) r.seat(x, z, a); }
  // Bedrolls along the wall, and what their owners keep by them.
  for (let i = 0; i < 3; i++) k.at(-9.7, 3.9 - i * 1.5, Math.PI / 2, () => { const t = [CLOTH.rust, CLOTH.olive, CLOTH.indigo][i]; k.box('linen', 0.75, 0.09, 1.9, 0, 0.05, 0, { tint: '#b7a37a', edge: 0.04 }); k.sheet('linen', 12, 10, (a, b) => [(a - 0.5) * 0.95, 0.12 + 0.05 * Math.sin(a * Math.PI) + Math.sin(a * 11 + b * 6) * 0.016, 0.9 - b * 1.25], { tint: t, solid: false }, [0.95, 1.3]); k.cyl('linen', 0.1, 0.55, 0, 0.17, -0.78, { tint: '#d8cba8' }, 10, 0, 0, Math.PI / 2); if (i !== 1) k.prop('bucket', 0.75, 0, -0.6, i, { s: 0.7 }); else d.candle(0.7, 0, -0.7, true, 0.9); });
  k.prop('seaChest', -10.2, 0, 5.2, 0.2);
  // The fire basket.
  brazier(r, 1, 1.8, 14);
  // Washing on a line, a net of onions, water coming through the vault.
  k.swag('plain', [-9.5, 2.5, 5.7], [-4.1, 2.6, 2.0], 0.25, 0.008, { tint: '#8a7a5a', solid: false });

  // The cistern: an iron gate, a sunken pool, pillars, a grate of day on the water.
  for (let i = 0; i < 7; i++) k.cyl('plain', 0.022, 2.4, -7.8 + i * 0.3, 1.2, -10, IRON, 7); for (const y of [0.5, 2.3]) k.box('plain', 2, 0.07, 0.05, -6.9, y, -10, IRON);
  water(0, -16.5, 8, 6); for (const [x, z, w, dd] of [[0, -13.3, 8.4, 0.35], [0, -19.7, 8.4, 0.35], [-4.15, -16.5, 0.35, 6.8], [4.15, -16.5, 0.35, 6.8]]) curb(w, 0.45, dd, x, z);
  for (const x of [-6.5, 6.5]) for (const z of [-13, -20]) { k.lathe('flags', [[0.62, 0], [0.62, 0.2], [0.46, 0.34], [0.42, 0.42], [0.4, 3.6], [0.5, 3.75], [0.66, 4.1], [0.66, 4.25]], x, 0, z, { tint: '#a2a89f' }, 20); r.solid(0.8, HT, 0.8, x, HT / 2, z); }
  for (const x of [-6.5, 6.5]) k.box('flags', 0.8, 0.8, 12, x, TOP - 0.38, -16, { tint: '#8d938c', edge: 0.04 }); for (const z of [-13, -20]) k.box('flags', W, 0.8, 0.8, 0, TOP - 0.38, z, { tint: '#8d938c', edge: 0.04 });
  for (let i = 0; i < 26; i++) { const x = 1.2 + (k.rnd() - 0.5) * 3.4, z = -16.2 + (k.rnd() < 0.5 ? -1 : 1) * (1.25 + k.rnd() * 0.15), l = 0.5 + k.rnd() * 1.6; k.cord('plain', [[x, TOP, z], [x + (k.rnd() - 0.5) * 0.2, TOP - l * 0.6, z + (k.rnd() - 0.5) * 0.1], [x + (k.rnd() - 0.5) * 0.3, TOP - l, z]], 0.007, { tint: '#3f4a22', solid: false }, 3); for (let j = 0; j < 7; j++) d.leaf(x + (k.rnd() - 0.5) * 0.24, TOP - l * k.rnd(), z + (k.rnd() - 0.5) * 0.12, 0.05 + k.rnd() * 0.03); }
  for (const [x, z, s] of [[9, -12, 0.65], [-9, -21, 0.7], [9.4, -20.6, 0.6]]) d.crate(x, z, s, 0, k.rnd(), k.rnd() < 0.5); k.prop('rat', 8.2, 0, -12.6, 0.6); k.prop('rat', -7.9, 0, -20.7, 2.2); d.barrel(9.9, -12.4);
  d.lantern(-3.0, 2.4, -13.0, TOP - 0.7, 9); d.lantern(6.5, 2.4, -16.5, TOP - 0.7, 7, '#8fe0c0');
  west(-W / 2, -15, () => d.sconce(1.9, true, 3.4)); east(W / 2, -18, () => d.sconce(1.9, true, 3.4, true)); r.spot('cistern', 0, -11.8, Math.PI);
  // Where a courier's satchel went into the water.
  r.spot('ledger', 8.8, -21, 0); k.at(8.8, -21.2, 0.4, () => { k.box('leather', 0.4, 0.25, 0.16, 0, 0.13, 0, { tint: '#b08a6a', edge: 0.03 }); d.paper('letter', 0.2, 0.28, 0.26, 0.004, 0.1, 0.5); });
  k.lathe('plain', [[0.62, 0], [0.7, 0], [0.7, 0.5], [0.62, 0.5], [0.62, 0]], W / 2 - 0.4, 1.5, -15.4, { tint: '#6a5a50', metal: 0.3 }, 20, 0, 0, Math.PI / 2); k.cyl('plain', 0.62, 0.05, W / 2 - 0.05, 1.5, -15.4, { tint: '#050707' }, 18, 0, 0, Math.PI / 2);
  d.litter(W * 0.8, 14, 'straw', 40, (x, z) => x < 1 && z < 6); d.litter(W, D * 0.9, 'dirt', 150, (x, z) => x < 2 && Math.abs(z + 16.5) > 3.6);
}
/** An iron fire basket on legs. */
export function brazier(r: Room, x: number, z: number, power = 12) {
  const { k } = r;
  for (let i = 0; i < 3; i++) { const a = i * 2.094; k.cord('plain', [[x + Math.cos(a) * 0.42, 0, z + Math.sin(a) * 0.42], [x + Math.cos(a) * 0.24, 0.6, z + Math.sin(a) * 0.24], [x + Math.cos(a) * 0.4, 1.2, z + Math.sin(a) * 0.4]], 0.02, IRON, 6); }
  for (const [y, q] of [[0.82, 0.29], [0.96, 0.34], [1.12, 0.39]]) k.cord('plain', Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 6.283; return [x + Math.cos(a) * q, y, z + Math.sin(a) * q] as V3; }), 0.016, IRON, 5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.box('plain', 0.03, 0.36, 0.012, x + Math.cos(a) * 0.34, 0.97, z + Math.sin(a) * 0.34, IRON, 0, -a + 1.57); }
  k.lathe('plain', [[0, 0], [0.26, 0], [0.3, 0.1], [0, 0.16]], x, 0.8, z, { tint: '#1a1412' }, 12);
  for (let i = 0; i < 40; i++) { const a = k.rnd() * 6.3, q = Math.sqrt(k.rnd()) * 0.28; k.box('plain', 0.06, 0.045, 0.06, x + Math.cos(a) * q, 0.98 + k.rnd() * 0.08, z + Math.sin(a) * q, { tint: '#ff5a14', glow: k.rnd() < 0.6 ? 3 + k.rnd() * 7 : 0.1, edge: 0, solid: false }, k.rnd() * 3, k.rnd() * 3); }
  for (let i = 0; i < 6; i++) k.flame(x + Math.cos(i * 1.05) * 0.13 * (i % 2 ? 1 : 0.3), 1.34 + (i % 3) * 0.05, z + Math.sin(i * 1.05) * 0.13, 0.34 + (i % 3) * 0.08, 2);
  k.lamp(x, 1.45, z, power, '#ff842e', 0.26); r.solid(0.8, 1.2, 0.8, x, 0.6, z); k.note('brazier', x, 1, z);
}
/** A clinker-built skiff, tied up. */
function skiff(r: Room, x: number, z: number) {
  const { k } = r;
  k.at(x, z, 0.06, () => {
    const L = 4.2, hull = (t: number, a: number): V3 => { const w = 0.72 * Math.sin(Math.PI * (0.12 + 0.76 * t)) ** 0.6, q = Math.PI * a; return [-Math.cos(q) * w, -0.26 * Math.sin(q) ** 0.5 + 0.34 + 0.16 * (2 * t - 1) ** 2, (t - 0.5) * L]; };
    k.sheet('boards', 14, 20, (a, b) => hull(b, a), { tint: '#8f7a62', solid: false }, [1.8, L], false); k.sheet('boards', 14, 20, (a, b) => { const p = hull(b, a); return [p[0] * 1.05, p[1] - 0.04, p[2] * 1.01]; }, { tint: '#6a7a78', solid: false }, [1.8, L], true);
    for (const a of [0, 1]) k.cord('joinery', Array.from({ length: 17 }, (_, i) => hull(i / 16, a)), 0.035, OAK, 6);
    for (const t of [0.25, 0.5, 0.75]) { const p = hull(t, 0); k.box('boards', Math.abs(p[0]) * 2, 0.04, 0.26, 0, 0.28, p[2], OAK); }
    for (const s of [-1, 1]) { k.cord('joinery', [[s * 0.25, 0.36, -1.4], [s * 0.3, 0.38, 1.3]], 0.022, OAK, 7); k.box('joinery', 0.14, 0.02, 0.5, s * 0.31, 0.385, 1.5, OAK); }
    k.block(1.3, 0.4, 3.8, 0, 0.1, 0); r.d.coil(0, 0.12, -1.0, 0.18, 3);
  }, -0.35);
}
