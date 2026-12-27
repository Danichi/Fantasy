import { TINT, tone, type Mason, type V3 } from './mason';
import { MID, NEAR, barrel, basket, crate, pick, ropeCoil, sack, sunwheel, type Rnd } from './parts';
import { fish, fishBox, gull } from './wares';

// Each quarter's trade, left standing in its streets. Every piece is laid about
// its own middle on the ground, its back to -z, and says how much room it needs.

const TAU = Math.PI * 2;
type Piece = (m: Mason, r: Rnd) => void;
const board = (m: Mason, w: number, d: number, top: number, z = 0) => {
  m.box('planks', w, 0.07, d, 0, top - 0.07, z, { tint: TINT.oak });
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam('timber', [a * (w / 2 - 0.12), 0, z + b * (d / 2 - 0.05)], [a * (w / 2 - 0.2), top - 0.06, z - b * (d / 2 - 0.1)], 0.07, 0.07, TINT.dark);
};
const bale = (m: Mason, x: number, y: number, z: number, w: number, h: number, d: number, tint: number, cord: number) => {
  m.box('plain', w, h, d, x, y, z, { tint });
  for (const a of [-0.28, 0.28]) { m.box('plain', 0.045, h + 0.03, d + 0.03, x + a * w, y - 0.005, z, { tint: cord }); }
  m.box('plain', w + 0.03, 0.04, d + 0.03, x, y + h * 0.5, z, { tint: cord });
};
/** Coals alight in an iron basket. */
const brazier = (m: Mason, x: number, z: number, h = 0.95) => {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; m.beam('metal', [x + Math.cos(a) * 0.32, 0, z + Math.sin(a) * 0.32], [x + Math.cos(a + 3.1) * 0.14, h, z + Math.sin(a + 3.1) * 0.14], 0.035, 0.035, TINT.iron); }
  m.lathe('metal', [[0.16, h - 0.24], [0.3, h - 0.05], [0.34, h + 0.06], [0.3, h + 0.05]], x, 0, z, 10, { tint: TINT.iron });
  m.lathe('glow', [[0.29, h], [0.14, h + 0.07], [0, h + 0.09]], x, 0, z, 9, { tint: 0x9a2c08, flat: true }); m.lamp(x, h + 0.25, z, 1.2); m.flame(x, h + 0.2, z);
};

export const PIECES: Record<string, [room: number, make: Piece]> = {
  // ---- Netters' Basin ----
  /** Split fish drying on a rack, more in the boxes under it. */
  dryingFish: [1.7, (m, r) => {
    m.small(MID, () => { for (const x of [-1.45, 1.45]) for (const s of [-1, 1]) m.beam('timber', [x, 0, s * 0.5], [x, 2.05, -s * 0.06], 0.08, 0.08, TINT.silver); for (const y of [1.9, 1.3]) m.beam('timber', [-1.6, y, 0], [1.6, y, 0], 0.05, 0.05, TINT.silver); });
    m.small(NEAR, () => {
      for (const y of [1.88, 1.28]) for (let i = 0; i < 9; i++) {
        const x = -1.3 + i * 0.325 + (r() - 0.5) * 0.06, h = 0.42 + r() * 0.12, w = 0.1, z = (r() - 0.5) * 0.05, c = pick(r, [0xc9b491, 0xb79c78, 0xd3c4a6]);
        for (const s of [-1, 1]) for (const f of [1, -1]) { const pts: V3[] = [[x, y, z], [x + s * w * 0.6, y - h * 0.3, z + 0.05], [x + s * w, y - h * 0.75, z + 0.03], [x + s * 0.02, y - h, z]]; m.face('plain', (s * f > 0 ? pts : pts.reverse()), tone(c, 0.9 + r() * 0.2)); }
      }
      fishBox(m, -0.7, 0, 0.1, 0.1); fishBox(m, 0.6, 0, 0.05, -0.06);
    });
  }],
  /** The gutting bench: a board, the catch, a knife left in it, a tub. A gull has seen it. */
  gutting: [1.5, (m, r) => {
    m.small(NEAR, () => {
      board(m, 2.1, 0.75, 0.85); for (let i = 0; i < 6; i++) fish(m, -0.8 + i * 0.27, 0.86, (r() - 0.5) * 0.25, 1.2 + r() * 0.7, 0.46, pick(r, [0x9db0b8, 0xb9c4c2, 0xc9917a]));
      m.box('metal', 0.03, 0.2, 0.012, 0.86, 0.86, 0.1, { tint: 0xb9b9b4 }); m.beam('timber', [0.86, 1.05, 0.1], [0.86, 1.17, 0.1], 0.035, 0.03, TINT.dark);
      m.lathe('planks', [[0.36, 0], [0.42, 0.42], [0.38, 0.42], [0.34, 0.1], [0, 0.1]], -1.5, 0, 0.2, 12, { tint: TINT.oak }); m.disc('metal', 0.38, -1.5, 0.34, 0.2, 12, 0x5f8790);
      if (r() < 0.7) gull(m, 0.45, 0.86, -0.2, r() * 6);
    });
  }],
  /** Oysters and mussels in low baskets, shells swept in a heap. */
  oysters: [1.2, (m, r) => {
    basket(m, -0.6, 0, 0, 1.1, 0x6f7478); basket(m, 0.25, 0, -0.1, 1, 0x3a4152); basket(m, 0.95, 0, 0.15, 0.9, 0x8d8a80);
    m.small(NEAR * 0.6, () => { for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.6, x = -0.1 + Math.cos(a) * d, z = 0.8 + Math.sin(a) * d * 0.6, y = 0.16 * (1 - d / 0.62), s = 0.05 + r() * 0.04, t = r() * TAU; m.face('plain', [[x + Math.cos(t) * s, y + 0.02, z + Math.sin(t) * s], [x, y + 0.055, z], [x + Math.cos(t + 1.6) * s * 1.2, y + 0.015, z + Math.sin(t + 1.6) * s * 1.2]], pick(r, [0xd9d4c8, 0xa8a49a, 0xc4b9b2])); } });
  }],
  // ---- the Bonded Pier and the Great Quay ----
  /** Cloth and wool under seal, on a low sledge. */
  bales: [1.7, (m, r) => {
    m.small(MID, () => {
      for (const z of [-0.45, 0.45]) m.box('timber', 2.6, 0.12, 0.14, 0, 0, z, { tint: TINT.dark });
      const c = pick(r, [0xc9b48a, 0xb8a583, 0x9a8f7c]); for (let i = 0; i < 3; i++) bale(m, -0.85 + i * 0.86, 0.12, 0, 0.8, 0.62, 1.1, tone(c, 0.9 + r() * 0.2), 0x4e4030); for (let i = 0; i < 2; i++) bale(m, -0.45 + i * 0.88, 0.74, 0.04, 0.8, 0.58, 1, tone(c, 0.9 + r() * 0.2), 0x4e4030);
    });
    m.solid(2.6, 1.2, 1.1, 0, 0, 0);
  }],
  /** The tallyman's desk: his ledger open, his scale, sealed casks. */
  tally: [1.5, (m) => {
    m.small(NEAR, () => {
      board(m, 1.3, 0.7, 1.02); m.box('plain', 0.52, 0.04, 0.36, -0.1, 1.02, 0.03, { tint: 0xeee4c8 }); m.box('plain', 0.56, 0.02, 0.4, -0.1, 1.01, 0.03, { tint: 0x5a2c22 }); m.beam('plain', [0.2, 1.06, 0.1], [0.32, 1.3, 0.02], 0.02, 0.02, 0xf4f0e6);
      m.lathe('metal', [[0.05, 0], [0.06, 0.06], [0.03, 0.09]], 0.32, 1.02, 0.12, 7, { tint: TINT.iron });
      // the beam scale
      m.beam('timber', [1.25, 0, 0], [1.25, 2.2, 0], 0.13, 0.13, TINT.dark); m.beam('metal', [0.75, 2.02, 0], [1.75, 2.1, 0], 0.06, 0.05, TINT.iron);
      for (const [x, y] of [[0.75, 2.02], [1.75, 2.1]]) { for (const [a, b] of [[-0.22, 0.12], [0.22, 0.12], [0, -0.22]]) m.beam('metal', [x, y, 0], [x + a, y - 0.95, b], 0.012, 0.012, TINT.iron); m.lathe('metal', [[0, y - 1], [0.24, y - 0.97], [0.27, y - 0.9]], x, 0, 0, 12, { tint: TINT.bronze }); }
      m.lathe('metal', [[0.09, 1.14], [0.09, 1.28], [0.03, 1.32], [0.04, 1.37]], 1.75, 0, 0, 8, { tint: TINT.iron });
    });
    m.solid(1.3, 1, 0.7, 0, 0, 0);
  }],
  /** Freight under a tarpaulin, roped down. */
  tarp: [1.9, (m, r) => {
    m.small(MID, () => {
      const w = 1.4, d = 0.85, h = 1.15 + r() * 0.3, c = pick(r, [0x5a5f4c, 0x6d6250, 0x4c5560]), n = 7, top = (i: number, j: number) => h * (0.86 + 0.14 * Math.sin(i * 1.7 + r() * 0.8) * Math.cos(j * 2.1)), g: V3[][] = [];
      for (let i = 0; i <= n; i++) { g.push([]); for (let j = 0; j <= 5; j++) { const a = (i / n) * 2 - 1, b = (j / 5) * 2 - 1, edge = Math.max(Math.abs(a), Math.abs(b)) > 0.99, fold = 1 + (edge ? 0.1 + 0.08 * Math.sin(i * 2.3 + j * 3.1) : 0); g[i].push([a * w * (edge ? fold : 0.93), edge ? 0.03 : top(i, j), b * d * (edge ? fold : 0.93)]); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) m.face('plain', [g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]], [0.8, 0.95, 1.05, 0.9].map((k, q) => tone(c, k * (0.92 + ((i * 3 + j + q) % 4) * 0.05))));
      for (const x of [-0.6, 0.5]) for (const s of [-1, 1]) m.beam('plain', [x, h * 0.98, 0], [x, 0.1, s * (d + 0.07)], 0.045, 0.045, TINT.rope);
    });
    m.solid(2.6, 1.1, 1.6, 0, 0, 0);
  }],
  // ---- Kingsgate ----
  /** Straw in tied bales, one broken open, a fork left in it. */
  straw: [1.5, (m, r) => {
    m.small(MID, () => { for (const [x, y, z, t] of [[-0.62, 0, 0, 0], [0.5, 0, 0.05, 0.08], [-0.05, 0.5, 0, 0.02]]) m.at(x, z, y, t, () => { m.box('plain', 1.05, 0.48, 0.56, 0, 0, 0, { tint: tone(0xc7a455, 0.92 + r() * 0.16) }); for (const q of [-0.26, 0.26]) m.box('plain', 0.03, 0.5, 0.58, q, -0.005, 0, { tint: 0x6b5226 }); }); });
    m.small(NEAR, () => { straws(m, r, 0.2, 0.85, 0.75, 46); m.beam('timber', [0.85, 0.05, 0.75], [0.72, 1.6, -0.2], 0.04, 0.04, TINT.oak); for (const q of [-0.1, 0, 0.1]) m.beam('metal', [0.86 + q, 0, 0.8], [0.85 + q * 0.6, 0.32, 0.68], 0.018, 0.018, TINT.iron); });
    m.solid(2.1, 0.9, 0.7, 0, 0, 0);
  }],
  /** A stone trough, wet about its foot, and a bucket. */
  trough: [1.4, (m) => {
    m.small(MID, () => { for (const s of [-1, 1]) { m.box('ashlar', 1.9, 0.6, 0.12, 0, 0, s * 0.32, { tint: TINT.damp }); m.box('ashlar', 0.12, 0.6, 0.52, s * 0.89, 0, 0, { tint: TINT.damp }); } m.box('ashlar', 1.7, 0.1, 0.52, 0, 0, 0, { tint: TINT.moss }); m.box('metal', 1.68, 0.02, 0.52, 0, 0.46, 0, { tint: 0x47666c, skip: 'y' }); });
    m.small(NEAR, () => { m.lathe('planks', [[0.14, 0], [0.18, 0.3], [0.16, 0.3], [0.13, 0.06], [0, 0.06]], 1.3, 0, 0.25, 10, { tint: TINT.oak }); m.rope([1.13, 0.3, 0.25], [1.47, 0.3, 0.25], -0.18, 0.02, TINT.iron, 6); });
    m.solid(1.9, 0.6, 0.76, 0, 0, 0);
  }],
  /** The gate guard's corner: pikes in a rack, two shields, coals to stand by. */
  guard: [1.5, (m) => {
    m.small(MID, () => {
      for (const x of [-1, 0.6]) m.beam('timber', [x, 0, -0.1], [x, 1.35, -0.25], 0.09, 0.09, TINT.dark); for (const y of [0.35, 1.2]) m.beam('timber', [-1.1, y, -0.16 - y * 0.05], [0.7, y, -0.16 - y * 0.05], 0.07, 0.07, TINT.oak);
      for (let i = 0; i < 4; i++) { const x = -0.8 + i * 0.4; m.beam('timber', [x, 0, 0.12], [x + 0.03, 2.35, -0.36], 0.04, 0.04, TINT.oak); m.lathe('metal', [[0.05, 0], [0.07, 0.1], [0, 0.42]], x + 0.03, 2.33, -0.36, 4, { tint: 0xa7a9ad, flat: true }); }
    });
    m.small(NEAR, () => { for (const x of [-0.75, 0.05]) m.at(x, 0.12, 0.05, 0, () => { const n = 9, e = Array.from({ length: n }, (_, i): V3 => { const k = i / (n - 1), a = k * 2 - 1; return [a * 0.3, 0.02 + Math.pow(Math.abs(a), 2.2) * 0.42, 0.02]; }); m.face('plain', [...e, [0.3, 0.78, -0.12], [-0.3, 0.78, -0.12]], TINT.navy); sunwheel(m, 0, 0.5, 0.03, 0.17); }); });
    brazier(m, 1.25, 0.25);
    m.solid(1.8, 1.3, 0.4, -0.2, 0, -0.1);
  }],
  // ---- Forgewater ----
  /** Coal tipped by the barrow, shovel in it, and coals alight. */
  coal: [1.6, (m, r) => {
    m.small(MID, () => { for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.05, y = 0.62 * (1 - d / 1.1); const s = 0.13 + r() * 0.12; m.box('plain', s * 1.4, s, s, Math.cos(a) * d, y - 0.02, Math.sin(a) * d * 0.7, { tint: tone(0x26262a, 0.75 + r() * 0.6), yaw: r() * 3 } as Parameters<Mason['box']>[7]); } m.lathe('plain', [[1, 0], [0.55, 0.36], [0, 0.6]], 0, 0, 0, 9, { tint: 0x1c1c1f, sz: 0.7 }); });
    m.small(NEAR, () => { m.beam('timber', [0.55, 0.35, 0.45], [1, 1.35, 0.8], 0.045, 0.045, TINT.oak); m.box('metal', 0.26, 0.3, 0.02, 0.5, 0.16, 0.42, { tint: TINT.iron }); });
    m.solid(1.6, 0.6, 1.1, 0, 0, 0);
  }],
  /** An anvil on its block, tongs and hammer, a slack tub, and shoes on a rail. */
  anvil: [1.5, (m) => {
    m.small(MID, () => { m.lathe('timber', [[0.36, 0], [0.33, 0.55], [0, 0.55]], 0, 0, 0, 10, { tint: TINT.dark }); m.box('metal', 0.36, 0.1, 0.26, 0, 0.55, 0, { tint: TINT.iron }); m.box('metal', 0.2, 0.12, 0.16, 0, 0.65, 0, { tint: TINT.iron }); m.box('metal', 0.56, 0.14, 0.2, -0.04, 0.77, 0, { tint: 0x55575c }); m.beam('metal', [0.22, 0.86, 0], [0.52, 0.89, 0], 0.13, 0.09, 0x55575c, 6); });
    m.small(NEAR, () => { m.beam('timber', [-0.2, 0.94, 0.05], [0.2, 0.94, -0.07], 0.035, 0.035, TINT.oak); m.box('metal', 0.09, 0.09, 0.18, -0.2, 0.91, 0.05, { tint: TINT.iron }); m.lathe('planks', [[0.34, 0], [0.38, 0.6], [0.34, 0.6], [0.32, 0.45], [0, 0.45]], -1, 0, 0.1, 12, { tint: TINT.dark }); m.disc('metal', 0.33, -1, 0.5, 0.1, 12, 0x32454a);
      for (const x of [0.75, 1.55]) m.beam('timber', [x, 0, -0.3], [x, 1.25, -0.35], 0.07, 0.07, TINT.dark); m.beam('metal', [0.7, 1.15, -0.34], [1.6, 1.15, -0.34], 0.03, 0.03, TINT.iron);
      for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) { const a = -0.5 + (k / 6) * 4.1, b = -0.5 + ((k + 1) / 6) * 4.1, x = 0.82 + i * 0.16; m.beam('metal', [x + Math.sin(a) * 0.05, 1.08 + Math.cos(a) * 0.075, -0.3], [x + Math.sin(b) * 0.05, 1.08 + Math.cos(b) * 0.075, -0.3], 0.025, 0.012, 0x6a4a38); } });
    m.solid(0.7, 0.9, 0.6, 0, 0, 0);
  }],
  /** Coals to work by, bars of iron laid ready. */
  coals: [1.3, (m, r) => { brazier(m, 0, 0, 0.85); m.small(NEAR, () => { for (let i = 0; i < 9; i++) m.beam('metal', [0.7 + (i % 5) * 0.09, 0.05 + Math.floor(i / 5) * 0.07, -0.8 + r() * 0.1], [0.72 + (i % 5) * 0.09, 0.05 + Math.floor(i / 5) * 0.07, 0.8 + r() * 0.1], 0.06, 0.05, pick(r, [0x6a4a38, 0x55423a, TINT.iron])); }); }],
  // ---- Academy Heights ----
  /** Books come up by the crate; somebody has stopped to read. */
  books: [1.2, (m, r) => {
    m.small(NEAR, () => {
      const pile = (x: number, y: number, z: number, n: number) => { for (let i = 0; i < n; i++) { const w = 0.3 + r() * 0.1, h = 0.05 + r() * 0.04, c = pick(r, [0x6b2a22, 0x23405c, 0x2f4a33, 0x7a5a24, 0x4a2c4a]); m.at(x, z, y, (r() - 0.5) * 0.6, () => { m.box('plain', w, h, 0.24, 0, 0, 0, { tint: c }); m.box('plain', w - 0.02, h * 0.7, 0.245, 0.015, h * 0.15, 0, { tint: 0xe6dcc0 }); }); y += h; } };
      crate(m, 0, 0, 0, 0.8, 0.1); pile(-0.12, 0.8, 0.05, 5); pile(0.25, 0.8, -0.1, 3); pile(0.85, 0, 0.2, 7); pile(-0.75, 0, 0.25, 4);
    });
    m.solid(0.8, 0.8, 0.8, 0, 0, 0);
  }],
  /** A brass glass on its legs, trained over the harbour. */
  glass: [1, (m) => {
    m.small(NEAR, () => { for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; m.beam('timber', [Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48], [0, 1.2, 0], 0.05, 0.05, TINT.oak); } m.lathe('metal', [[0.06, 1.15], [0.07, 1.3]], 0, 0, 0, 8, { tint: TINT.bronze }); m.beam('metal', [0, 1.3, -0.45], [0, 1.42, 0.15], 0.09, 0.09, TINT.gold, 9); m.beam('metal', [0, 1.4, 0.1], [0, 1.52, 0.72], 0.13, 0.13, TINT.bronze, 10); });
  }],
  // ---- Lantern Ward ----
  /** The lampmaker's pitch: glass in every colour on a frame, all of it lit after dark. */
  lamps: [1.6, (m, r) => {
    m.small(MID, () => { for (const x of [-1.2, 1.2]) for (const s of [-1, 1]) m.beam('timber', [x, 0, s * 0.42], [x, 2.15, 0], 0.07, 0.07, TINT.dark); m.beam('timber', [-1.35, 2.12, 0], [1.35, 2.12, 0], 0.08, 0.08, TINT.dark); board(m, 2, 0.55, 0.75); });
    const glassy = [0xffa030, 0xff5228, 0x38a8d8, 0x58c048, 0xc850b8, 0xffc040];
    m.small(MID, () => {
      for (let i = 0; i < 6; i++) { const x = -1.05 + i * 0.42, y = 1.55 + r() * 0.18, s = 0.8 + r() * 0.35; m.beam('metal', [x, 2.1, 0], [x, y + 0.18 * s, 0], 0.014, 0.014, TINT.iron); m.lathe('glow', [[0.05, -0.17], [0.13, -0.06], [0.14, 0.05], [0.06, 0.16]].map(([a, b]) => [a * s, b * s] as [number, number]), x, y, 0, 8, { tint: tone(glassy[i], 0.34) }); for (const [a, b] of [[0.17, 0.05], [-0.19, 0.06]]) m.lathe('metal', [[b * s, y + a * s], [0.02, y + (a + (a > 0 ? 0.07 : -0.03)) * s]], x, 0, 0, 8, { tint: TINT.bronze }); }
      for (let i = 0; i < 4; i++) { const x = -0.7 + i * 0.46; m.lathe('glow', [[0.07, 0], [0.12, 0.08], [0.1, 0.22], [0.05, 0.28]], x, 0.76, 0.02, 8, { tint: tone(glassy[(i * 2 + 1) % 6], 0.3) }); m.lathe('metal', [[0.06, 0.28], [0.03, 0.36], [0, 0.37]], x, 0.76, 0.02, 7, { tint: TINT.bronze }); }
    });
    m.lamp(0, 2.3, 0.9, 0.7); m.solid(2.2, 1, 0.6, 0, 0, 0);
  }],
  /** Tallow, wick and moulds: candles hung in pairs to set. */
  candles: [1.4, (m, r) => {
    m.small(NEAR, () => { for (const x of [-0.9, 0.9]) m.beam('timber', [x, 0, 0], [x, 1.55, 0], 0.07, 0.07, TINT.oak); for (const [y, z] of [[1.5, -0.12], [1.5, 0.12], [0.95, 0]]) { m.beam('timber', [-1, y, z], [1, y, z], 0.035, 0.035, TINT.oak); for (let i = 0; i < 13; i++) m.beam('plain', [-0.84 + i * 0.14, y - 0.06, z], [-0.84 + i * 0.14, y - 0.36 - r() * 0.05, z], 0.035, 0.035, 0xf0e6c8, 5); } });
    m.small(NEAR, () => { m.lathe('metal', [[0.2, 0], [0.32, 0.12], [0.34, 0.34], [0.3, 0.34], [0, 0.3]], 1.45, 0, 0.1, 10, { tint: TINT.iron }); m.disc('plain', 0.3, 1.45, 0.31, 0.1, 10, 0xe8dcb4); });
  }],
  // ---- the Light and the castle ----
  /** Oil for the great lamp, its jugs and funnel. */
  oil: [1.4, (m) => { barrel(m, -0.5, 0, 0, 1, 0x6f7f8a); barrel(m, 0.4, 0, -0.1, 1, 0x6f7f8a); m.small(NEAR, () => { for (const [x, z, s] of [[-0.05, 0.75, 1], [0.5, 0.65, 0.8]]) m.lathe('metal', [[0.14, 0], [0.2, 0.12], [0.18, 0.34], [0.06, 0.46], [0.08, 0.54]].map(([a, b]) => [a * s, b * s] as [number, number]), x, 0, z, 9, { tint: TINT.bronze }); ropeCoil(m, 1.15, 0, 0.3, 0.9); }); }],
  /** Coals on a tall iron stand, for the night watch. */
  watchfire: [1, (m) => brazier(m, 0, 0, 1.25)],
  /** Flour come up from the mill, and the baker's trays set out to cool. */
  loaves: [1.3, (m, r) => {
    sack(m, -1.05, 0, 0, 0.95); sack(m, -0.95, 0.5, 0.02, 0.8);
    m.small(NEAR, () => { board(m, 1.4, 0.7, 0.78, 0); for (let i = 0; i < 12; i++) { const x = -0.52 + (i % 6) * 0.21, z = i < 6 ? -0.16 : 0.16; m.sphere('plain', 0.1, x, 0.83, z, tone(0xb9793a, 0.85 + r() * 0.3), 7, 0.62); m.beam('plain', [x - 0.05, 0.893, z], [x + 0.05, 0.893, z + 0.02], 0.02, 0.012, 0xe2bd84); } });
    m.solid(1.4, 0.8, 0.7, 0, 0, 0);
  }],
};

/** Loose straw on the stones. */
export function straws(m: Mason, r: Rnd, x: number, z: number, wide: number, n: number) {
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * wide, t = r() * TAU, l = 0.1 + r() * 0.14, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, y = 0.015 + r() * 0.05, c = Math.cos(t), s = Math.sin(t); m.face('plain', [[X - c * l, y, Z - s * l], [X - s * 0.012, y + 0.004, Z + c * 0.012], [X + c * l, y + 0.02, Z + s * l], [X + s * 0.012, y + 0.004, Z - c * 0.012]], tone(0xcaa552, 0.8 + r() * 0.4)); }
}
/** Petals and leaves let fall, blown together. `lie` gives the ground there. */
export function fallen(m: Mason, r: Rnd, u: number, v: number, wide: number, n: number, colours: readonly number[], lie: (u: number, v: number) => number) {
  m.small(NEAR * 0.6, () => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * wide, U = u + Math.cos(a) * d, V = v + Math.sin(a) * d * 0.7, y = lie(U, V) + 0.012 + r() * 0.012, s = 0.022 + r() * 0.03, t = r() * TAU, c = Math.cos(t) * s, q = Math.sin(t) * s; m.face('plain', [[U - c, y, V - q], [U - q * 0.6, y + 0.012, V + c * 0.6], [U + c, y + 0.004, V + q], [U + q * 0.6, y, V - c * 0.6]], tone(pick(r, colours), 0.85 + r() * 0.3)); } });
}
