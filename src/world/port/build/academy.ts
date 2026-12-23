import { ACADEMY_FRAME, BELVEDERE, LEVEL } from '../../portCity';
import { arcade, gothicDormer, gothicWindow, groinVault, pinnacle, blossoms, capital, urn } from './academy-kit';
import type { PortYard } from './context';
import type { Mason, V3 } from './mason';
import { TINT, balustrade, barrel, bench, bush, chimney, cypress, lantern, mix, planter, seeded, steps, sunwheel, tone, tree, wallLantern, window, wisteria } from './parts';

// Academy Heights. Frame: +x along the terrace (roughly north-east), +z out over
// the city; y = 0 is the court at 60 m, the parade ground lies at P below it.
//
//      z -30   garden court                         (Belfry Way enters at x 67)
//      z  12 ┌ chapel ┐┌──── the long range ───┐┌tower┐┌ range ┐┌ east wing ┐
//      z  32 └────────┘ loggia on columns ......  .......        └───────────┘
//      z  32-60       [the Lookout] high terrace, balustrade     stair
//      z  60          lower arcade on the training ground
const T = TINT.cream, FLOOR = 0.06, P = LEVEL.parade - LEVEL.academy + 0.06, LOW = -9;
const LOG_Z = 32, FRONT = 60;

/** Terrace paving over masonry, walkable. */
function deck(m: Mason, x0: number, x1: number, z0: number, z1: number, y: number, thick = 0.6) {
  m.box('ashlar', x1 - x0, thick, z1 - z0, (x0 + x1) / 2, y - thick, (z0 + z1) / 2, { tint: 0xf2dfbe, foot: 0xc9b894 });
  m.solid(x1 - x0, thick, z1 - z0, (x0 + x1) / 2, y - thick, (z0 + z1) / 2);
}
/** A retaining wall along x facing +z (turn with at): plinth, string course, optional blind arches. */
function retaining(m: Mason, x0: number, x1: number, z: number, top: number, bottom: number, arches = 0, h = 5) {
  const w = x1 - x0, x = (x0 + x1) / 2, H = top - bottom;
  m.box('ashlar', w, H, 1.6, x, bottom, z - 0.8, { tint: T, foot: tone(TINT.aged, 0.72), skip: 'yYZ' });
  m.box('ashlar', w, 1.4, 0.5, x, top - 1.5, z, { tint: TINT.pale, skip: 'Y' });
  m.box('plain', w, 0.24, 0.7, x, top - 0.24, z + 0.05, { tint: 0xf0e2c4 });
  for (let i = 0; i < arches; i++) { const px = x0 + ((i + 0.5) / arches) * w, aw = Math.min(3.8, (w / arches) * 0.66), base = top - 2.4 - h; blind(m, px, base, z + 0.03, aw, h - 0.4 - aw / 2); m.archTrim('ashlar', px, base, z, aw, h - 0.4 - aw / 2, 0.42, 1, 'round', TINT.pale, 12, 0.2); }
  m.solid(w, H, 1.6, x, bottom, z - 0.8);
}
/** The shaded recess of a blind arch. */
function blind(m: Mason, x: number, y: number, z: number, w: number, spring: number) {
  const pts = [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * Math.PI) * w * 0.5, spring + Math.sin((i / 10) * Math.PI) * w * 0.5])];
  m.face('ashlar', pts.map(([a, b]) => [x + a, y + b, z] as V3), pts.map(([a, b]) => mix(0xa39478, 0x6d6250, Math.max(0, Math.min(1, b / (spring + w * 0.5) - (a > 0 ? 0 : 0.3))))));
}
/** Climbers: a ragged curtain of small leaf sheets hanging from y down a wall face at z. */
function creeper(m: Mason, w: number, h: number, x: number, y: number, z: number, r: () => number) {
  for (let i = 0; i < Math.round(w * h * 1.1); i++) { const px = (r() - 0.5) * w, reach = h * (0.35 + 0.65 * Math.abs(Math.sin(px * 2.1 + x))) * r(), s = 0.8 + r() * 0.7; m.leaves(i % 5 ? 'ivy' : 'broad', s, s, x + px, y - reach - s * 0.5, z + 0.05 + r() * 0.35, (r() - 0.5) * 1.1, tone(0xffffff, 0.75 + r() * 0.35), 0.15); }
}
const rack = (m: Mason, x: number, z: number, yaw: number, y = FLOOR) => m.at(x, z, y, yaw, () => {
  for (const s of [-1, 1]) { m.beam('timber', [s * 0.85, 0, 0.35], [s * 0.85, 1.25, -0.1], 0.1, 0.1, TINT.oak); m.beam('timber', [s * 0.85, 0, -0.3], [s * 0.85, 1.1, -0.06], 0.09, 0.09, TINT.oak); }
  for (const [h, d] of [[0.28, 0.27], [1.08, 0]]) m.beam('timber', [-0.95, h, d], [0.95, h, d], 0.09, 0.07, TINT.oak);
  for (let i = 0; i < 8; i++) { const a = -0.72 + i * 0.2; m.beam('timber', [a, 0.1, 0.34], [a + 0.05, 1.65, -0.1], 0.06, 0.05, i % 3 ? 0xa97a4c : 0x7f5a38); m.beam('timber', [a - 0.1, 1.28, 0.02], [a + 0.18, 1.28, 0.02], 0.05, 0.04, TINT.dark); }
});
/** A banner swung out from a wall or column on a gilt-ended pole: root at x, y, z, reaching along +z. */
const poleBanner = (m: Mason, x: number, y: number, z: number, w: number, h: number, yaw = 0) => m.at(x, z, y, yaw, () => {
  m.beam('timber', [0, 0, 0], [0, 0.35, w + 0.7], 0.12, 0.12, TINT.oak, 7);
  m.lathe('metal', [[0.06, 0], [0.2, 0.12], [0.08, 0.3], [0, 0.5]], 0, 0.24, w + 0.72, 8, { tint: TINT.gold });
  m.at(0, w / 2 + 0.35, 0, Math.PI / 2, () => m.banner(w, h, 0, 0.1, 0, { bar: false }));
});

function chapel(m: Mason, y: PortYard) {
  // Three great windows to the city, a gabled west front, steep slate and pinnacles.
  const w = 36, d = 19, h = 17, ridge = 13;
  m.at(-62, 28.5, 0, 0, () => {
    m.box('ashlar', w + 1, 3, d + 1, 0, -2, 0, { tint: TINT.pale, foot: TINT.aged, batter: 0.3, skip: 'Y' });
    m.box('ashlar', w, h - 0.5, d, 0, 0.5, 0, { tint: T, foot: TINT.honey, skip: 'yY' });
    m.gable(w - 0.6, d, ridge, 0, h, 0, { wall: 'ashlar', wallTint: T, verge: 0, over: 0.35 });
    m.solid(w, h + 6, d, 0, 0, 0);
    for (const s of [0, Math.PI]) m.at(0, 0, 0, s, () => {
      for (let i = -1; i <= 1; i++) gothicWindow(m, i * 11, 2.6, d / 2, 5.6, 12.2);
      for (const px of [-17, -5.5, 5.5, 17]) {
        m.box('ashlar', 1.5, 11.5, 1.8, px, 0, d / 2 + 0.6, { tint: T, foot: TINT.honey }); m.box('ashlar', 1.2, 4, 1.1, px, 11.5, d / 2 + 0.3, { tint: T });
        m.face('ashlar', [[px - 0.75, 11.5, d / 2 + 1.5], [px + 0.75, 11.5, d / 2 + 1.5], [px + 0.6, 13, d / 2 + 0.8], [px - 0.6, 13, d / 2 + 0.8]], TINT.pale);
        pinnacle(m, px, h - 1.5, d / 2 + 0.25, Math.abs(px) > 10 ? 8.5 : 4.6, Math.abs(px) > 10 ? 1.5 : 0.8);
      }
      m.box('plain', w + 0.5, 0.35, 0.9, 0, h - 0.4, d / 2, { tint: 0xf0e2c4 }); m.box('ashlar', w, 0.8, 0.3, 0, h, d / 2 + 0.2, { tint: TINT.pale });
      for (let i = -1; i <= 1; i++) gothicDormer(m, i * 9, h + 2.8, d / 2 - 2, 2, 1.5);
    });
    for (const s of [-1, 1]) m.at(0, 0, 0, (s * Math.PI) / 2, () => {
      const f = w / 2;
      if (s < 0) { gothicWindow(m, 0, 3, f, 7, 13.5); m.decal('rose', 2.6, 2.6, 0, h + 4.4, f - 0.26); for (const px of [-7, 7]) gothicWindow(m, px, 6, f, 1.6, 6.5, 'lancet'); }
      else gothicWindow(m, 0, h + 2, f - 0.3, 3, 7);
      // raking copings with a cross-finial
      for (const e of [1, -1]) m.beam('ashlar', [e * (d / 2 + 0.5), h - 0.1, f - 0.2], [0, h + ridge + 0.55, f - 0.2], 0.9, 0.5, TINT.pale);
      pinnacle(m, 0, h + ridge - 0.2, f - 0.2, 3.6, 0.9);
      for (const e of [1, -1]) for (let i = 1; i < 6; i++) m.sphere('plain', 0.26, e * (d / 2) * (1 - i / 6), h + (ridge * i) / 6 + 0.75, f - 0.2, 0xe6d5b0, 5);
    });
    m.at(0, 0, 0, Math.PI, () => { m.decal('gate', 3.4, 5, 0, 0.1, d / 2 + 1.05); m.box('ashlar', 5, 6.6, 1, 0, 0, d / 2 + 0.5, { tint: T }); m.archTrim('ashlar', 0, 0.1, d / 2 + 1, 3.4, 3.3, 0.5, 1, 'pointed', TINT.pale); });
  });
  // The old infirmary wing, low, behind and west of the chapel.
  m.at(-71, 2, 0, 0, () => {
    m.box('ashlar', 18, 8.5, 30, 0, 0, 0, { tint: T, foot: TINT.honey }); m.hip(18, 30, 6.5, 0, 8.5, 0, {}); m.solid(18, 10, 30, 0, 0, 0);
    m.at(0, 0, 0, -Math.PI / 2, () => { for (let i = 0; i < 7; i++) window(m, -12.6 + i * 4.2, 4.4, 9, 1.1, 2); });
    m.at(0, 0, 0, Math.PI / 2, () => { for (let i = 0; i < 6; i++) { window(m, -12.6 + i * 4.2, 4.6, 9, 1.1, 2, { lit: i % 3 === 0 }); if (i % 2) window(m, -12.6 + i * 4.2, 1.2, 9, 1.1, 1.8); } });
    chimney(m, 3, 12, -6, 4.2, 3);
  });
  void y;
}

function range(m: Mason, y: PortYard) {
  const wallTop = 13.4, z0 = 12, z1 = 26, d = z1 - z0, zc = 19;
  // x0..x1 of the two stretches, either side of the belfry.
  for (const [a, b] of [[-44, 26.4], [37.6, 56]] as const) {
    const w = b - a, xc = (a + b) / 2, first = a < 0;
    // Solid body, with a vaulted passage through to the garden court in the long stretch.
    const pas = -1.5, pw = 5;
    const body = first ? [[a, pas - pw / 2], [pas + pw / 2, b]] : [[a, b]];
    for (const [p, q] of body) { m.box('ashlar', q - p, 7, d, (p + q) / 2, 0, zc, { tint: T, foot: TINT.honey, skip: 'yY' }); m.solid(q - p, 7, d, (p + q) / 2, 0, zc); }
    m.box('ashlar', w, wallTop - 7, d, xc, 7, zc, { tint: T, skip: 'y' }); m.solid(w, wallTop - 7 + 3, d, xc, 7, zc);
    if (first) { for (const z of [z0 + 0.5, z1 - 0.5]) m.wall('ashlar', pw, 7, 1.02, pas, 0, z, [{ x: 0, w: 4.2, spring: 3.4, trim: 0.4 }], { tint: T, ends: false, top: false }); groinVault(m, pas, zc, pw, d - 2, 3.6, 2.4, { n: 6 }); m.box('paving', pw, 0.08, d, pas, 0, zc, { tint: 0xf4ead4, skip: 'Y' }); lantern(m, pas, 5.4, zc, 1.1, 0.6); }
    m.gable(w, d, 9, xc, wallTop, zc, { wall: 'ashlar', wallTint: T, over: 0.5, verge: 0.05 });
    // Upper windows front and back, eaves course, dormers, ridge crest.
    for (const s of [0, 1]) m.at(xc, zc, 0, s * Math.PI, () => {
      const n = Math.round(w / 5), bay = w / n, f = d / 2;
      for (let i = 0; i < n; i++) { const px = -w / 2 + (i + 0.5) * bay; window(m, px, 9.4, f, 1.25, 2.2, { lit: (i * 7) % 5 === 0 }); if (s) window(m, px, 2, f, 1.35, 3); if ((i + (first ? 0 : 1)) % 2 === 1 || first) gothicDormer(m, px, wallTop + 1.7, f - 1.35, 1.8, 1.25); }
      m.box('plain', w, 0.3, 0.7, 0, wallTop - 0.45, f, { tint: 0xf0e2c4 });
      if (s) m.box('ashlar', w, 0.24, 0.3, 0, 7.2, f, { tint: TINT.pale });
    });
    for (let i = 0; i < w / 1.1; i++) m.box('plain', 0.16, 0.5, 0.16, a + 0.6 + i * 1.1, wallTop + 9, zc, { tint: 0x56637a });
    m.beam('plain', [a, wallTop + 9.45, zc], [b, wallTop + 9.45, zc], 0.12, 0.1, 0x56637a);
    for (const px of first ? [-36, -14, 10] : [46]) chimney(m, px, wallTop + 6.5, zc - 2, 4.6, 3, T);

    // The loggia: columns, round arches, ribbed vaults, a gallery on top.
    const L = arcade(m, a, b, FLOOR, LOG_Z, { bay: 5, ends: [true, true] });
    deck(m, a, b, z1, LOG_Z + 1, FLOOR, 0.4);
    for (let i = 0; i < L.n; i++) { const px = a + (i + 0.5) * L.bay; groinVault(m, px, (z1 + LOG_Z) / 2, L.bay, LOG_Z - z1, 4.2, 2.1, { n: 6, rib: 0.18 }); if (i % 2 === 0) lantern(m, px, 4.9, (z1 + LOG_Z) / 2, 1.15, 1.3); if (Math.abs(px - pas) > 3) { if (i % 3 === 1) gothicWindow(m, px, 1.4, z1, 1.7, 4, 'lancetLit'); else gothicWindow(m, px, 1.4, z1, 1.7, 4, 'lancet'); } }
    m.box('paving', w, 0.5, LOG_Z - z1 + 1.2, xc, L.top - 0.05, (z1 + LOG_Z) / 2 + 0.2, { tint: 0xf4ead4, foot: 0xeadbb8 });
    balustrade(m, [a, L.top + 0.45, LOG_Z + 0.5], [b, L.top + 0.45, LOG_Z + 0.5], { h: 1.1, posts: 5, solid: false });
  }
  // Doors into the range.
  m.at(-14, z1, 0, 0, () => { m.decal('panel', 1.9, 3.3, 0, 0.1, 0.42); m.box('ashlar', 3.6, 4.6, 0.4, 0, 0, 0.18, { tint: TINT.pale }); m.archTrim('ashlar', 0, 0.1, 0.38, 1.9, 3.3, 0.35, 1, 'flat', TINT.pale); wallLantern(m, -1.8, 3, 0.38, 0.9); y.sign('THE ACADEMY LIBRARY', '', 0, 4.15, 0.46, 3.2); y.door(0, FLOOR, 1.5, { kind: 'library', name: 'The Academy Library', keeper: 'mell', w: 16, d: 13 }); });
  m.at(16, z1, 0, 0, () => { m.decal('gate', 2.7, 3.6, 0, 0.1, 0.42); m.box('ashlar', 4.4, 4.6, 0.4, 0, 0, 0.18, { tint: TINT.pale }); wallLantern(m, 1.85, 3, 0.38, 0.9); y.sign('MESS & ASSEMBLY HALL', '', 0, 4.2, 0.46, 3.4); y.door(0, FLOOR, 1.5, { kind: 'hall', name: 'The Academy Mess & Assembly Hall', keeper: 'marrow', w: 18, d: 13 }); });
}

function belfry(m: Mason) {
  // Square, plain and very tall; an open bell stage; the city's sunwheel over all.
  m.at(32, 23.5, 0, 0, () => {
    const w = 11.6, h = 25, bell = 10.5, f = w / 2;
    m.box('ashlar', w + 1.4, 2.4, w + 1.4, 0, -1, 0, { tint: TINT.pale, batter: 0.5, skip: 'Y' }); m.box('ashlar', w, h, w, 0, 0, 0, { tint: T, foot: TINT.honey, skip: 'yY' }); m.solid(w, h + bell + 2, w, 0, 0, 0);
    for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * Math.PI) / 2, () => {
      for (const s of [-1, 1]) m.box('ashlar', 1.7, h + bell, 0.7, s * (f - 0.8), 0, f + 0.1, { tint: TINT.pale, foot: T, skip: 'ZY' });
      for (const yy of [8.2, 16.5, h - 0.4]) { m.box('plain', w + 0.9, 0.4, 0.8, 0, yy, f + 0.1, { tint: 0xf0e2c4 }); }
      gothicWindow(m, 0, 10, f, 1.7, 4.4, 'lancet'); m.decal('slit', 0.5, 1.7, 0, 19.5, f + 0.03);
      if (k === 0) m.decal('stoneSun', 3.2, 3.2, 0, 3.4, f + 0.05);
      // bell stage
      m.wall('ashlar', w - 0.02, bell, 1.5, 0, h, f - 0.75, [{ x: 0, w: 4.8, spring: 5.2, sill: 1.2, trim: 0.5 }], { tint: T, ends: false, top: false, seg: 14 });
      balustrade(m, [-2.4, h + 1.2, f - 0.5], [2.4, h + 1.2, f - 0.5], { h: 0.9, posts: 4.8, solid: false });
      for (const s of [-1, 1]) m.lathe('plain', [[0.3, 0], [0.3, 5], [0.42, 5.4]], s * 2.75, h + 1.2, f + 0.08, 8, { tint: 0xf0e2c4 });
      // cornice, parapet with pierced lights, corner pinnacles
      m.box('plain', w + 1.6, 0.5, 1.1, 0, h + bell - 0.2, f + 0.2, { tint: 0xf0e2c4 });
      for (let i = 0; i < 11; i++) m.box('plain', 0.4, 0.8, 0.5, -f + 0.55 + i * 1.05, h + bell - 1, f + 0.2, { tint: 0xe6d6b2 });
      balustrade(m, [-f - 0.4, h + bell + 0.3, f + 0.4], [f + 0.4, h + bell + 0.3, f + 0.4], { h: 1.5, posts: 3.2, solid: false });
      pinnacle(m, f + 0.4, h + bell + 0.3, f + 0.4, 3.4, 0.95);
    });
    m.box('paving', w + 1.4, 0.4, w + 1.4, 0, h + bell - 0.1, 0, { tint: 0xe6dcc6 }); m.box('paving', w - 1, 0.3, w - 1, 0, h + 0.9, 0, { tint: 0xd8c8a4 });
    // The great bell on its yoke.
    m.beam('timber', [-4.6, h + 8, 0], [4.6, h + 8, 0], 0.5, 0.6, TINT.dark); for (const s of [-1, 1]) m.beam('timber', [s * 1.2, h + 8, 0], [s * 0.4, h + 7, 0], 0.2, 0.2, TINT.dark);
    m.lathe('metal', [[1.75, 0], [1.7, 0.2], [1.25, 1.1], [1.02, 2.4], [0.6, 2.95], [0, 3.05]], 0, h + 4.2, 0, 18, { tint: [0x6e5228, TINT.bronze, TINT.bronze, 0x9c7440, TINT.bronze, TINT.bronze] }); m.sphere('metal', 0.3, 0, h + 4, 0, TINT.iron, 8);
    // Stepped cap and sunwheel, turned to face both the hill road and the harbour.
    m.hip(6, 6, 2.2, 0, h + bell + 0.6, 0, { over: 0.3 }); m.lathe('ashlar', [[0.9, 0], [0.6, 0.7], [0.75, 0.9], [0.4, 1.2]], 0, h + bell + 2.4, 0, 10, { tint: TINT.pale });
    m.at(0, 0, h + bell + 3.4, 0.3, () => { m.lathe('metal', [[0.26, 0], [0.4, 0.3], [0.2, 0.6], [0.18, 1.8]], 0, 0, 0, 8, { tint: TINT.gold }); sunwheel(m, 0, 6.5, 0, 5); });
  });
}

function eastWing(m: Mason, y: PortYard) {
  const w = 27, d = 21, h = 12.5, ridge = 11;
  m.at(69.5, 27.5, 0, 0, () => {
    m.box('ashlar', w + 0.8, 2.6, d + 0.8, 0, -1.6, 0, { tint: TINT.pale, batter: 0.3, skip: 'Y' }); m.box('ashlar', w, h, d, 0, 0, 0, { tint: T, foot: TINT.honey, skip: 'yY' }); m.gable(w - 0.6, d, ridge, 0, h, 0, { wall: 'ashlar', wallTint: T, verge: 0, over: 0.35 }); m.solid(w, h + 5, d, 0, 0, 0);
    for (const s of [0, 1]) m.at(0, 0, 0, s * Math.PI, () => {
      for (let i = -1; i <= 1; i++) { if (s && i === 0) continue; gothicWindow(m, i * 7.4, 3, d / 2, 3.2, 8); }
      for (const px of [-12.6, -3.7, 3.7, 12.6]) { m.box('ashlar', 1.1, 9.5, 1.2, px, 0, d / 2 + 0.4, { tint: T, foot: TINT.honey }); m.face('ashlar', [[px - 0.55, 9.5, d / 2 + 1], [px + 0.55, 9.5, d / 2 + 1], [px + 0.5, 10.7, d / 2 + 0.1], [px - 0.5, 10.7, d / 2 + 0.1]], TINT.pale); }
      for (const px of [-12.6, 12.6]) pinnacle(m, px, h - 1.5, d / 2, 7, 1.15);
      m.box('plain', w + 0.4, 0.35, 0.8, 0, h - 0.4, d / 2, { tint: 0xf0e2c4 }); for (let i = -1; i <= 1; i++) gothicDormer(m, i * 7.4, h + 2.3, d / 2 - 1.8, 2, 1.3);
    });
    for (const s of [-1, 1]) m.at(0, 0, 0, (s * Math.PI) / 2, () => { const f = w / 2; gothicWindow(m, 0, s > 0 ? 3 : h + 1.6, f - (s > 0 ? 0 : 0.3), s > 0 ? 4.6 : 2.4, s > 0 ? 9 : 5); if (s > 0) for (const px of [-7, 7]) gothicWindow(m, px, 3, f, 2.4, 6.5, 'lancet'); for (const e of [1, -1]) m.beam('ashlar', [e * (d / 2 + 0.4), h, f - 0.2], [0, h + ridge + 0.5, f - 0.2], 0.8, 0.45, TINT.pale); pinnacle(m, 0, h + ridge - 0.2, f - 0.2, 3, 0.8); });
    chimney(m, -9, h + 7, -2, 6.4, 3, T); chimney(m, 5, h + 7.5, -3, 5.4, 2, T);
    // The dormitory door, on the Belfry Way side.
    m.at(0, 0, 0, Math.PI, () => { m.box('ashlar', 4, 5.2, 0.9, 0, 0, d / 2 + 0.3, { tint: TINT.pale }); m.decal('arched', 1.9, 3.5, 0, 0.1, d / 2 + 0.78); wallLantern(m, 1.6, 3.2, d / 2 + 0.75, 1); y.sign('CADETS’ DORMITORY', '', 0, 4.5, d / 2 + 0.82, 3.4); y.door(0, FLOOR, d / 2 + 2, { kind: 'home', name: 'The Cadets’ Dormitory', w: 14, d: 12 }); });
  });
}

/** The vaulted Lookout along the terrace's western edge: four groined bays above the city (the view of the third painting). */
function lookout(m: Mason) {
  const x0 = -36, bay = 7, n = 4, x1 = x0 + n * bay, za = 52.4, zb = 59.4, ch = 4.6, r = 0.5, w = bay - r * 2.5, t = 0xfff3dc, xc = (x0 + x1) / 2, H = w / 2 + 0.9;
  for (let i = 0; i <= n; i++) for (const z of [za, zb]) column(m, x0 + i * bay, z, ch, r);
  for (const z of [za, zb]) { m.wall('ashlar', x1 - x0 + 1, H, 1, xc, FLOOR + ch, z, Array.from({ length: n }, (_, i) => ({ x: (i + 0.5 - n / 2) * bay, w, spring: 0.03, trim: 0.36 })), { tint: t, trimTint: TINT.pale, seg: 20 }); m.solid(x1 - x0, 1, 1, xc, FLOOR + ch + w / 2, z); }
  for (let i = 0; i <= n; i++) m.at(x0 + i * bay, (za + zb) / 2, FLOOR + ch, Math.PI / 2, () => m.wall('ashlar', bay - 1, i % n ? w / 2 + 0.25 : H, i % n ? 0.62 : 1, 0, 0, 0, [{ x: 0, w: bay - 1.02, spring: 0.03 }], { tint: t, seg: 20 }));
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * bay; groinVault(m, x, (za + zb) / 2, bay, bay, FLOOR + ch, w / 2 + 0.1, { n: 12, rib: 0.26, tint: 0xf8ebcf }); chandelier(m, x, FLOOR + ch + 0.5, (za + zb) / 2); if (i) balustrade(m, [x - bay / 2 + 0.5, FLOOR, zb + 0.1], [x + bay / 2 - 0.5, FLOOR, zb + 0.1], { posts: 6, h: 1.1 }); }
  balustrade(m, [x0 + 0.5, FLOOR, zb + 0.1], [x0 + bay - 0.5, FLOOR, zb + 0.1], { posts: 3, h: 1.1 });
  // Roof walk with its own balustrade.
  const top = FLOOR + ch + H; m.box('paving', x1 - x0 + 1.5, 0.35, bay + 1.5, xc, top - 0.03, (za + zb) / 2, { tint: 0xf4ead4 }); m.box('plain', x1 - x0 + 2, 0.3, bay + 2, xc, top - 0.34, (za + zb) / 2, { tint: 0xf0e2c4 });
  const A = x0 - 0.5, B = x1 + 0.5, C = za - 0.5, D = zb + 0.5, Y = top + 0.32; for (const [p, q] of [[[A, D], [B, D]], [[A, C], [B, C]], [[A, C], [A, D]], [[B, C], [B, D]]] as const) balustrade(m, [p[0], Y, p[1]], [q[0], Y, q[1]], { posts: 4.6, solid: false });
  function column(q: Mason, x: number, z: number, h: number, rr: number) {
    // A stout shaft on an octagonal base; two tiers of curling leaves under a square abacus.
    q.box('ashlar', rr * 2.7, 0.55, rr * 2.7, x, FLOOR, z, { tint: T, foot: TINT.aged }); q.lathe('ashlar', [[rr * 1.35, 0.55], [rr * 1.3, 0.95], [rr * 1.12, 1.05], [rr * 1.18, 1.2], [rr, 1.3], [rr * 0.95, h - 1.35]], x, FLOOR, z, 18, { tint: T });
    capital(q, x, FLOOR + h - 1.35, z, rr, 1.35); q.solid(rr * 2, h, rr * 2, x, FLOOR, z);
  }
}
/** A ring of candles on chains. */
function chandelier(m: Mason, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; m.beam('metal', [x, y + 1.3, z], [x + Math.cos(a) * 0.62, y - 0.6, z + Math.sin(a) * 0.62], 0.035, 0.035, TINT.iron); }
  m.beam('metal', [x, y + 1.3, z], [x, y + 3.6, z], 0.05, 0.05, TINT.iron); m.lathe('metal', [[0.1, 0], [0.16, 0.12], [0.05, 0.25]], x, y + 1.2, z, 8, { tint: TINT.iron });
  for (const [r, h] of [[0.66, -0.62], [0.5, -0.86]]) m.lathe('metal', [[r, 0], [r + 0.05, 0.03], [r + 0.03, 0.2], [r - 0.03, 0.2], [r, 0]], x, y + h, z, 16, { tint: TINT.iron });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, X = x + Math.cos(a) * 0.62, Z = z + Math.sin(a) * 0.62; m.cyl('plain', 0.055, 0.055, 0.22, X, y - 0.44, Z, 6, { tint: 0xf4e8c8 }); m.lathe('glow', [[0.03, 0], [0.055, 0.07], [0, 0.2]], X, y - 0.22, Z, 5, { tint: TINT.glass }); m.beam('metal', [X, y - 0.6, Z], [x + Math.cos(a) * 0.5, y - 0.8, z + Math.sin(a) * 0.5], 0.03, 0.03, TINT.iron); }
}

function terraces(m: Mason, y: PortYard) {
  const back = 30.5, st0 = 36, st1 = 44; // the great stair down to the training ground
  // High terrace: chapel end, middle, east. The middle front is an arcade below; the ends are retaining walls.
  deck(m, -84, -36, back, 50, FLOOR); deck(m, -36.6, -20.5, back, 60.4, FLOOR); deck(m, -20.5, st0, LOG_Z + 0.9, FRONT, FLOOR); deck(m, st0, st1, LOG_Z + 0.9, 42.85, FLOOR); deck(m, st1, 86, back, FRONT, FLOOR);
  retaining(m, -84, -36, 50, -0.4, -10, 7, 4.2);
  m.at(-84, 0, 0, -Math.PI / 2, () => retaining(m, -50, 14, 0, -0.4, -12)); m.at(86, 0, 0, Math.PI / 2, () => retaining(m, -FRONT, -8, 0, -0.4, -22, 6, 6));
  // The prow under the Lookout, with the city's banner on it.
  retaining(m, -37, -20.5, 60.8, -0.4, P - 3); m.at(-37, 0, 0, -Math.PI / 2, () => retaining(m, 48, 60.8, 0, -0.4, P - 3)); m.at(-20.5, 0, 0, Math.PI / 2, () => retaining(m, -60.8, -54, 0, -0.4, P - 3));
  for (const s of [-1, 1]) m.box('ashlar', 1.5, -P + 2, 1, -28.2 + s * 6.9, P - 2.5, 61.1, { tint: TINT.pale, foot: TINT.aged }); m.banner(3.6, 9, -28.2, -2, 61.4);
  // East block: blind arches and a square angle turret over the slope.
  retaining(m, st1, 86, FRONT, -0.4, -21, 7, 6.4);
  m.box('ashlar', 5, 26, 5, 85, -22, 59, { tint: T, foot: tone(TINT.aged, 0.7) }); m.box('plain', 5.6, 0.4, 5.6, 85, 3.7, 59, { tint: 0xf0e2c4 }); m.hip(5, 5, 3, 85, 4.1, 59, {}); m.solid(5, 27, 5, 85, -22, 59); for (const yy of [-6, -1]) m.decal('lancet', 1, 2.4, 85, yy, 61.53); m.banner(2, 6, 80, -1.6, FRONT + 0.45);

  // Lower arcade, open to the training ground; the armoury lies behind it.
  const a0 = -20.5, a1 = st0, n = 10, bay = (a1 - a0) / n, zb = 56.4;
  deck(m, a0, st1, zb - 1.4, 63, LOW, 1); m.box('ashlar', st1 - a0, 5, 9, (a0 + st1) / 2, LOW - 5.8, 58.4, { tint: T, foot: TINT.shade });
  for (const [p, q, zz] of [[a0, a0 + 4 * bay, 58.3], [a0 + 4 * bay, a1, zb]] as const) { m.box('ashlar', q - p, 9, 1, (p + q) / 2, LOW, zz - 0.5, { tint: tone(T, 0.94) }); m.solid(q - p, 9, 1, (p + q) / 2, LOW, zz - 0.5); } // the hill comes further forward behind the western bays
  arcade(m, a0, a1, LOW, FRONT - 0.5, { bay, col: 4.1, r: 0.42, thick: 1, top: 8.45 - 4.1 - (bay - 1.05) / 2, ends: [false, true] });
  for (let i = 0; i < n; i++) { const px = a0 + (i + 0.5) * bay; groinVault(m, px, (zb + FRONT) / 2 - 0.2, bay, FRONT - zb - 0.6, LOW + 4.1, 2.3, { n: 6, rib: 0.2 }); if (i % 2) lantern(m, px, LOW + 4.8, 57.4, 1.1, 1.3); if (i !== 5) { const zz = i < 4 ? 58.3 : zb; if (i % 2) gothicWindow(m, px, LOW + 1.5, zz, 1.5, 3.4, 'lancetLit'); else m.decal('arched', 1.7, 3.1, px, LOW + 0.05, zz + 0.03); } }
  m.box('plain', a1 - a0, 0.3, 0.6, (a0 + a1) / 2, -0.75, FRONT + 0.1, { tint: 0xf0e2c4 });
  { const px = a0 + 5.5 * bay; m.box('ashlar', 4, 4.6, 0.3, px, LOW, zb + 0.15, { tint: TINT.pale }); m.decal('gate', 2.7, 3.6, px, LOW + 0.05, zb + 0.33); y.sign('THE ACADEMY ARMOURY', '', px, LOW + 4.2, zb + 0.4, 3.6); y.door(px, LOW + 0.05, zb + 1.7, { kind: 'shop', name: 'The Academy Armoury', keeper: 'garrot', w: 14, d: 12 }); }
  y.sign('KNIGHT’S ACADEMY', 'Gale · Boundary · Cross', a0 + 4.5 * bay, -1.55, FRONT + 0.14, 6);

  // Stairs: terrace to arcade, arcade to parade.
  steps(m, st1 - st0 - 1.2, FLOOR - LOW, (st0 + st1) / 2, LOW, 60, { going: 0.325, tint: 0xf8ecd2 });
  for (const x of [st0 + 0.3, st1 - 0.3]) { m.box('ashlar', 0.6, 10, 18.4, x, LOW - 1, 51, { tint: T }); m.solid(0.6, 10, 18.4, x, LOW - 1, 51); balustrade(m, [x, FLOOR, 42], [x, FLOOR, 60], { posts: 4.5 }); }
  steps(m, 34, LOW - P, 18, P, 63 + 8.7, { going: 0.3, tint: 0xf4e6c8, cheeks: true });
  for (const x of [0.4, 35.6]) { m.box('ashlar', 1.6, 1.6, 1.6, x, P + 0.2, 72.4, { tint: TINT.pale }); urn(m, x, P + 1.8, 72.4, 'white'); }
  // Fronts either side of the parade steps.
  retaining(m, a0, 0.6, 63, LOW, P - 4); retaining(m, 35.4, st1, 63, LOW, P - 4); m.at(st1, 0, 0, Math.PI / 2, () => retaining(m, -63, -59, 0, LOW, P - 4));
  balustrade(m, [a0, LOW, 62.6], [0.4, LOW, 62.6]); balustrade(m, [35.6, LOW, 62.6], [st1, LOW, 62.6]);

  // Terrace balustrades with urns and trailing flowers.
  const rail = (a: number, b: number, z: number) => { balustrade(m, [a, FLOOR, z], [b, FLOOR, z], { posts: 4.6 }); };
  rail(-84, -35.9, 49.5); rail(-7.4, st0, FRONT - 0.4); rail(st1, 82.4, FRONT - 0.4); balustrade(m, [-83.6, FLOOR, 14], [-83.6, FLOOR, 49.5], { posts: 4.6 }); balustrade(m, [85.6, FLOOR, 15], [85.6, FLOOR, 56.5], { posts: 4.6 });
  balustrade(m, [-36.4, FLOOR, 50.2], [-36.4, FLOOR, 59], { posts: 4.4 });
  const r = seeded(31);
  for (let i = 0; i < 10; i++) { const x = -4.5 + i * 5.4; if (x > st0 - 1) break; urn(m, x, FLOOR, 58.6, i % 2 ? 'lavender' : 'white'); if (i % 2 === 0) { blossoms(m, x + 2.2, FLOOR + 1.2, 59.7, 0.5, 'white', { sx: 2, trail: 9 }); creeper(m, 3, 3, x + 2, 0.3, FRONT + 0.2, r); } }
  for (let i = 0; i < 8; i++) urn(m, st1 + 3 + i * 5, FLOOR, 58.5, i % 2 ? 'white' : 'lavender');
  for (let i = 0; i < 9; i++) urn(m, -81 + i * 5.6, FLOOR, 48.2, i % 2 ? 'lavender' : 'white');
  for (const x of [6, 14, 25]) rack(m, x + 2, 57.9, Math.PI);
  for (const [x, z] of [[-12, 44], [4, 46], [18, 45], [52, 46], [66, 47], [78, 48]] as const) bench(m, x, FLOOR, z, 0, 2, true);

  // Chapel garden below the west terrace: a lower bastion with trees.
  const gy = -4.7; deck(m, -84, -36, 49, 63, gy, 0.8); retaining(m, -84, -36, 63.4, gy - 0.4, -22, 5, 4.5); m.at(-84, 0, 0, -Math.PI / 2, () => retaining(m, 49, 63.4, 0, gy - 0.4, -22)); balustrade(m, [-83.6, gy, 63], [-36.4, gy, 63], { posts: 4.6 });
  for (const [x, z, h, kind] of [[-79, 56, 7, 'broad'], [-66, 55, 6, 'olive'], [-52, 57, 6.5, 'olive'], [-40, 56, 7, 'broad']] as const) tree(m, x, gy, z, h, kind);
  for (const x of [-73, -59.5, -57, -46, -43.8, -36.5]) cypress(m, x, gy, 53, 11 + r() * 3); for (let i = 0; i < 9; i++) bush(m, -81 + i * 5.4, gy, 61.6, 1.6, i % 3 ? 'broad' : 'lavender'); creeper(m, 20, 7, -62, gy, 63.5, r); wisteria(m, 9, -78, gy - 0.6, 63.6, { fall: 2.2 });
  // Climbers on the arcades and cypresses against the long range, as painted.
  for (const px of [-17.7, 5, 21.9]) { creeper(m, 3.4, 5, px, LOW + 8, FRONT + 0.05, r); } wisteria(m, 7, 27.5, LOW + 7.6, FRONT + 0.1, { fall: 2.6 }); creeper(m, 5, 9, 58, -0.6, FRONT + 0.1, r); creeper(m, 5, 8, 72, -0.6, FRONT + 0.1, r);
  for (const [x, z] of [[-42.5, 36], [-39.5, 37.5], [-36.5, 36], [59, 42], [80, 42], [47, 35.4]]) { m.box('ashlar', 1.9, 0.7, 1.9, x, FLOOR, z, { tint: TINT.pale }); cypress(m, x, FLOOR + 0.6, z, 9 + r() * 2.5); }
  for (const [x, z] of [[-60, 44.5], [-74, 44.5]]) tree(m, x, FLOOR, z, 6, 'olive');
}

function parade(m: Mason) {
  // Raked sand, a stone kerb, a retaining wall and all the gear of a sword school.
  m.box('plaster', 58, 0.14, 19, 9, P - 0.05, 81.3, { tint: 0xf0d6a0, skip: 'Y' }); m.solid(58, 0.5, 19, 9, P - 0.42, 81.3);
  m.at(17, 91.4, 0, 0, () => { retaining(m, -43, 43, 0, P, P - 16, 0); balustrade(m, [-42.6, P, -0.4], [42.6, P, -0.4], { posts: 5 }); });
  for (const s of [-1, 1]) m.at(17 + s * 43, 0, 0, (s * Math.PI) / 2, () => retaining(m, s < 0 ? 84.5 : -91.4, s < 0 ? 91.4 : -78, 0, P, P - 14));
  const post = (x: number, z: number) => { m.beam('timber', [x, P, z], [x, P + 2.1, z], 0.22, 0.22, TINT.oak, 7); m.beam('timber', [x - 0.7, P + 1.55, z], [x + 0.7, P + 1.55, z], 0.12, 0.12, TINT.oak); m.lathe('plain', [[0.24, 0], [0.34, 0.3], [0.3, 0.8], [0.16, 0.95]], x, P + 0.75, z, 9, { tint: 0xc3a468 }); m.sphere('plain', 0.2, x, P + 2.05, z, 0xb8965e, 8); };
  for (const [x, z] of [[-14, 77], [-9, 79], [-4, 77], [10, 78], [15, 77]]) post(x, z);
  const frame = (x: number, z: number, banner: boolean) => { for (const s of [-1, 1]) { m.beam('timber', [x + s * 1.9, P, z], [x + s * 1.9, P + 5, z], 0.26, 0.26, TINT.oak); for (const e of [-1, 1]) m.beam('timber', [x + s * 1.9, P + 1.6, z], [x + s * 1.9, P, z + e * 1.2], 0.14, 0.14, TINT.oak); } m.beam('timber', [x - 2.4, P + 4.7, z], [x + 2.4, P + 4.7, z], 0.24, 0.24, TINT.oak); if (banner) m.cloth('flag', [[x - 1.6, P + 2.9, z], [x + 1.6, P + 2.9, z], [x + 1.6, P + 4.6, z], [x - 1.6, P + 4.6, z]]); else for (const s of [-1, 0, 1]) { m.rope([x + s, P + 4.7, z], [x + s, P + 2.4, z], 0, 0.05); m.lathe('plain', [[0.1, 0], [0.26, 0.15], [0.26, 1], [0.1, 1.15]], x + s, P + 1.25, z, 8, { tint: 0xb39866 }); } };
  frame(-15, 86, false); frame(27, 86.5, true); frame(33, 80, false);
  for (const [x, z, yaw] of [[-18, 73.6, 0], [-12, 73.6, 0], [2, 88.6, Math.PI], [8, 88.6, Math.PI]] as const) rack(m, x, z, yaw, P);
  // The duelling ring.
  m.lathe('plain', [[8.2, 0], [8.2, 0.12], [7.8, 0.12]], 17.2, P + 0.02, 82, 40, { tint: 0xcdb98e }); for (let i = 0; i < 3; i++) barrel(m, 38 + i * 0.9, P, 88.6, 1); bench(m, 24, P, 89.6, Math.PI, 2.4); bench(m, 13, P, 89.6, Math.PI, 2.4);
}

function garden(m: Mason) {
  // The court behind: lawn walks, a well-head, limes, and a wall on the north.
  const r = seeded(9);
  for (const [a, b] of [[-79, -4], [4, 52]] as const) { m.at((a + b) / 2, -36, 0, Math.PI, () => { m.box('rubble', b - a, 9.5, 0.9, 0, -6, 0, { tint: T, foot: tone(TINT.aged, 0.7) }); m.box('ashlar', b - a, 0.3, 1.3, 0, 3.5, 0, { tint: TINT.pale }); m.solid(b - a, 9.5, 0.9, 0, -6, 0); }); }
  m.lathe('ashlar', [[2.6, 0], [2.6, 0.7], [2.2, 0.75], [2.2, 0.3], [0, 0.3]], -20, 0, -12, 20, { tint: T }); m.disc('water', 2.2, -20, 0.55, -12, 20, TINT.water); m.lathe('ashlar', [[0.4, 0.3], [0.25, 1.4], [1, 1.8], [1.1, 1.95], [0, 1.8]], -20, 0, -12, 14, { tint: TINT.pale }); m.solid(5, 0.8, 5, -20, 0, -12);
  for (const x of [-44, -32, -8, 8, 40]) for (const z of [-26, -2]) { if (x === 40 && z === -2) continue; tree(m, x, 0, z, 6.5 + r() * 2, 'broad'); bench(m, x + 2.6, 0, z, 0, 1.8, true); }
  for (let i = 0; i < 12; i++) cypress(m, -56 + i * 9, 0, -31, 9 + r() * 4);
  for (let i = 0; i < 8; i++) planter(m, -40 + i * 7, 0, 9.6, i % 2 ? 'trough' : 'urn', i % 3 ? 'lavender' : 'white', 2);
}

export function buildAcademy(y: PortYard) {
  const { m } = y, F = ACADEMY_FRAME;
  belvedere(y);
  m.at(F.at[0], F.at[1], LEVEL.academy, F.yaw, () => {
    chapel(m, y); range(m, y); belfry(m); eastWing(m, y); lookout(m); terraces(m, y); parade(m); garden(m);
    // Navy banners swung out over the terrace from the loggia, and the Lookout's own.
    for (const x of [-9, 1, 11.2, 21.3]) poleBanner(m, x, 5.6, LOG_Z + 0.45, 1.3, 3.6);
    dressLookout(m);
  });
}
function dressLookout(m: Mason) {
    for (const x of [-29, -22, -15, -8]) poleBanner(m, x, 5, 59.9, 1.9, 5, 0.18);
    for (const x of [-26.6, -19.4, -12.4]) { rack(m, x, 58.6, Math.PI); urn(m, x + 1.9, FLOOR, 58.5, 'lavender'); }
    for (const x of [-34.4, -31.6]) { blossoms(m, x, FLOOR + 1.1, 59.7, 0.24, 'white', { sx: 1.8, trail: 10 }); creeper(m, 2.4, 2.6, x, 1.2, 60.75, seeded(x)); } urn(m, -33, FLOOR, 53, 'lavender');
    wisteria(m, 6, -25.5, 6, 52, { fall: 2.6 }); wisteria(m, 6, -11.5, 6, 52, { fall: 2.6 });
}

/**
 * The Belvedere: the Academy's western fencing terrace, a second vaulted walk on
 * its own spur above the gate. This is where the third painting stands: plaza,
 * gate, bridge, basin, pier and light in one sweep.
 */
function belvedere(y: PortYard) {
  const { m } = y, B = BELVEDERE;
  m.at(B.at[0], B.at[1], LEVEL.belvedere, B.yaw, () => {
    m.at(22, -53, 0, 0, () => { lookout(m); dressLookout(m); });
    const f = 7.6;
    retaining(m, -B.hu, B.hu, f, -0.4, -22, 8, 5); m.at(-B.hu, 0, 0, -Math.PI / 2, () => retaining(m, -9, f, 0, -0.4, -20)); m.at(B.hu, 0, 0, Math.PI / 2, () => retaining(m, -f, -1, 0, -0.4, -20));
    deck(m, -B.hu, B.hu, -8.5, f, FLOOR);
    balustrade(m, [14.6, FLOOR, f - 0.8], [B.hu - 0.3, FLOOR, f - 0.8], { posts: 4 }); balustrade(m, [B.hu - 0.3, FLOOR, f - 0.8], [B.hu - 0.3, FLOOR, 1.5], { posts: 4 });
    balustrade(m, [-B.hu + 0.3, FLOOR, f - 0.8], [-14.6, FLOOR, f - 0.8], { posts: 4 }); balustrade(m, [-B.hu + 0.3, FLOOR, f - 0.8], [-B.hu + 0.3, FLOOR, -8], { posts: 4 });
    balustrade(m, [-B.hu + 0.3, FLOOR, -8.2], [14, FLOOR, -8.2], { posts: 5 });
    for (const x of [-23, -18.5, 18.5, 23]) { urn(m, x, FLOOR, 5.4, x % 2 ? 'lavender' : 'white'); }
    for (const x of [-20, 20]) bench(m, x, FLOOR, -6.8, 0, 2.2, true);
  });
}
