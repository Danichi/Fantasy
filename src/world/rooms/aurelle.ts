import type { Side, WindowStyle } from './dress';
import { CLOTH, METAL } from './dress';
import type { Look } from './kit';
import { arcade, column, railing, shell, stair, tableSet, type Room } from './shell';

// The rooms of Port Aurelle, one by one. Each has its own plan, light and
// story: what the place is for, who was just here, what is seen from its
// windows. The words people read on inspecting things live here too.

import { guild } from './guild';
import { undercity } from './under';

type V3 = [number, number, number];
const { BRASS, IRON, STEEL } = METAL;
const TALL: WindowStyle = { w: 1.7, y0: 0.95, y1: 5.3, arch: 0.85, cols: 4, rows: 6, sill: false };
const CASE: WindowStyle = { w: 1.25, y0: 0.95, y1: 2.45, cols: 3, rows: 3 };
export const OAK: Look = { tint: '#9c8268' };
/** n places evenly along a wall, `half` long either side of its middle. */
export const along = (n: number, half: number, off = 0) => Array.from({ length: n }, (_, i) => off - half + (2 * half * (i + 0.5)) / n);

/** The merchants' cargo board, or a chart, framed on the wall behind. */
function framed(r: Room, kind: 'board' | 'chart' | 'notice' | 'wanted' | 'list', w: number, h: number, x: number, y: number) {
  const { k, d } = r;
  k.box('joinery', w + 0.2, h + 0.2, 0.05, x, y, 0.03, { tint: '#8f7760', edge: 0.018 });
  d.pinned(kind, w, h, x, y, 0.062);
}
/** Notes and lists pinned about a patch of wall. */
export function notes(r: Room, w: number, h: number, y: number, n: number) {
  const { k, d } = r;
  k.box('boards', w, h, 0.03, 0, y, 0.02, { tint: '#a08a70' });
  for (const s of [-1, 1]) { k.box('joinery', w + 0.1, 0.07, 0.05, 0, y + (s * h) / 2, 0.03, OAK); k.box('joinery', 0.07, h + 0.1, 0.05, (s * w) / 2, y, 0.03, OAK); }
  for (let i = 0; i < n; i++) d.pinned(k.pick(['letter', 'list', 'notice', 'letter'] as const), 0.24, 0.31, -w / 2 + 0.22 + ((w - 0.44) * ((i * 0.618) % 1)), y - h / 2 + 0.24 + (h - 0.48) * ((i * 0.377 + 0.2) % 1), 0.038 + i * 0.0015, (k.rnd() - 0.5) * 0.2);
}
/** A model ship, hung or standing. */
/** A shipwright's model, `s` metres from stem to stern, its keel at y: hull, decks, three masts, sails set. */
export function ship(r: Room, x: number, y: number, z: number, ry: number, s = 1, hung = 0) {
  const { k } = r, DARK: Look = { tint: '#6a4c34', rough: 0.6, solid: false }, RIG: Look = { tint: '#4a3c2c', solid: false }, SAIL: Look = { tint: '#e6dac0', solid: false };
  if (s < 0.05) return;
  k.at(x, z, ry, () => {
    // t runs from the stem (0) to the stern (1), a round the hull from rail to rail.
    const wide = (t: number) => 0.125 * s * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.74)), 0.55), rail = (t: number) => s * (0.2 + 0.1 * Math.pow(Math.abs(t - 0.45) / 0.55, 2.2)), keel = (t: number) => s * (0.1 * Math.pow(Math.max(0, 1 - t / 0.16), 2) + 0.04 * Math.pow(Math.max(0, (t - 0.8) / 0.2), 2));
    const hull = (t: number, a: number, f = 1): V3 => { const q = Math.PI * a, c = Math.cos(q), b = Math.sin(q); return [(t - 0.5) * s, keel(t) + (rail(t) - keel(t)) * (1 - Math.pow(b, 0.7)), Math.sign(c) * Math.pow(Math.abs(c), 0.55) * wide(t) * f]; };
    k.sheet('boards', 30, 20, (t, a) => hull(t, a), { tint: '#a8835c', rough: 0.7, scale: 0.35, solid: false }, [s, s * 0.5], false);
    k.sheet('boards', 30, 20, (t, a) => hull(t, a, 0.94), { tint: '#5a4434', scale: 0.35, solid: false }, [s, s * 0.5], true);
    k.sheet('boards', 24, 4, (t, a) => [(t - 0.5) * s, rail(t) - 0.03 * s, (0.5 - a) * 2 * wide(t) * 0.97], { tint: '#c8a87c', scale: 0.25, solid: false }, [s, s * 0.25], false);
    for (const e of [0, 1]) { k.cord('plain', Array.from({ length: 21 }, (_, i) => hull(i / 20, e, 1.03)), 0.006 * s, { ...METAL.BRASS, solid: false }, 5); k.cord('plain', Array.from({ length: 19 }, (_, i) => { const p = hull(0.05 + i / 20, e, 1.02); return [p[0], p[1] - 0.055 * s, p[2]] as V3; }), 0.007 * s, DARK, 5); }
    k.box('joinery', 0.014 * s, 0.1 * s, 0.2 * s, 0.5 * s, 0.25 * s, 0, { ...DARK, edge: 0.003 });
    k.beam('plain', [-0.42 * s, 0.27 * s, 0], [-0.72 * s, 0.4 * s, 0], 0.014 * s, 0.014 * s, DARK, 0);
    const masts: [number, number][] = [[-0.27, 0.74], [0.03, 0.88], [0.31, 0.62]];
    masts.forEach(([mx, top], m) => {
      k.cyl('plain', 0.008 * s, (top - 0.15) * s, mx * s, ((top + 0.15) / 2) * s, 0, DARK, 7);
      const n = m === 2 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const y0 = (0.31 + ((top - 0.34) * i) / n) * s, h = ((top - 0.34) / n) * s * 0.9, w = (0.2 - i * 0.04) * s;
        k.cyl('plain', 0.005 * s, w * 2.1, mx * s, y0 + h, 0, DARK, 6, Math.PI / 2);
        k.sheet('linen', 7, 6, (a, b) => { const q = w * (1 - b * 0.16); return [mx * s - 0.008 * s - Math.sin(b * Math.PI * 0.85) * 0.045 * s, y0 + b * h, (a - 0.5) * 2 * q]; }, SAIL, [w * 2, h]);
      }
      for (const e of [-1, 1]) for (const q of [-0.03, 0.03, 0.08]) k.cord('plain', [[(mx + q) * s, 0.22 * s, e * 0.11 * s], [mx * s, (top - 0.12) * s, 0]], 0.0016 * s, RIG, 3);
    });
    for (const [a, b] of [[[-0.72, 0.4], [-0.27, 0.72]], [[-0.6, 0.35], [-0.27, 0.5]], [[-0.27, 0.72], [0.03, 0.86]], [[0.03, 0.86], [0.31, 0.61]], [[0.31, 0.61], [0.5, 0.3]]] as [number, number][][]) k.cord('plain', [[a[0] * s, a[1] * s, 0], [b[0] * s, b[1] * s, 0]], 0.0016 * s, RIG, 3);
    if (!hung) for (const e of [-0.2, 0.2]) k.box('joinery', 0.03 * s, 0.09 * s, 0.17 * s, e * s, 0.02 * s, 0, { ...DARK, edge: 0.003 });
  }, y);
  if (hung) for (const e of [-1, 1]) k.cord('plain', [[x + Math.cos(ry) * e * 0.38 * s, y + 0.3 * s, z - Math.sin(ry) * e * 0.38 * s], [x, hung, z]], 0.004, { tint: '#6a5a44', solid: false }, 3);
}
/** Someone against the wall: a shelf unit that faces into the room from a side wall. */
export const on = (r: Room, side: Side, along: number, fn: () => void, out = 0) => r.k.at(side === 'w' ? -r.W / 2 + out : side === 'e' ? r.W / 2 - out : along, side === 'n' ? -r.D / 2 + out : side === 's' ? r.D / 2 - out : along, side === 'w' ? Math.PI / 2 : side === 'e' ? -Math.PI / 2 : side === 's' ? Math.PI : 0, fn);
function shelfUnit(r: Room, side: Side, at: number, w: number, h: number, kinds: string[], deep = 0.38, out = 0) {
  on(r, side, at, () => r.d.shelves(w, h, deep, kinds.length, (y, len, i, clear) => r.d.stock(kinds[i], y, len, clear, deep)), out);
}

// ---- the grand rooms -------------------------------------------------------------------------------
/** The Merchants' Exchange: a trading floor under brass, all glass to the harbour. */
function exchange(r: Room) {
  const { k, d, W, D } = r, H = 6.8;
  Object.assign(r.look, { sunFrom: 'n', views: { n: 'harbour', w: 'roofs' }, mirror: 1, haze: 1.1, day: 1.35, lampsByDay: 0.35 });
  shell(r, { h: H, wall: 'limewash', floor: 'parquet', ceiling: 'coffers', panel: 1.15, thick: 0.5, doorW: 1.9, doorH: 2.9, windows: { n: { at: [-5.2, -2.6, 0, 2.6, 5.2].map((x) => (x * W) / 15.4), s: { ...TALL, y0: 1.35, y1: 5.7 } }, w: { at: along(3, D / 2 - 0.9), s: { ...TALL, y0: 1.35, y1: 5.7, curtain: CLOTH.madder } } } });
  // An aisle of columns down the east side carries a clerks' gallery wall.
  const zs = [-D / 2 + 0.3, -D / 6, D / 6, D / 2 - 0.3], ax = W / 2 - 3;
  for (const z of [zs[1], zs[2]]) column(r, ax, z, 3.5, 0.24);
  arcade(r, ax, zs, 3.5, H - 0.3, 0.4);
  // The ring where bargains are struck: a round table in the light, charts and samples on it.
  d.rug(-1.2, -0.3, 5.2, 4.2, 0, 1);
  const q = k.prop('roundTable', -1.2, 0, -0.3, 0.3, { s: [1.5, 1, 1.5], top: true });
  r.solid(1.6, q.h, 1.6, -1.2, q.h / 2, -0.3);
  d.paper('chart', 1.0, 0.7, -1.25, q.h, -0.3, 0.25);
  d.scales(-0.75, q.h, -0.65, 0.4);
  for (let i = 0; i < 3; i++) d.scroll(-1.75 + i * 0.05, q.h, -0.25 + i * 0.06, 0.42, 1.1 + i * 0.12);
  d.candelabrum(-1.6, q.h, -0.72, 3, 0.2);
  d.stack(-0.85, q.h, 0.05, 3); d.ink(-1.1, q.h, 0.22);
  k.prop('goblet', -1.55, q.h, 0.1); k.prop('compass', -0.98, q.h, -0.02, 0.4, { s: 0.8 });
  for (const [x, z, a] of [[-2.6, 0.1, 1.4], [0.15, -0.8, -1.3], [-0.9, 1.05, 3.0]]) { k.prop('chair', x, 0, z, a + 0.2); r.seat(x, z, a); }
  // The cargo board on the east wall, under the arches, lit by its own lamps.
  on(r, 'e', 0, () => { framed(r, 'board', 3.4, 1.7, 0, 2.15); for (const x of [-1.9, 1.9]) k.at(x, 0, 0, () => d.sconce(2.3)); });
  k.at(W / 2 - 0.75, 0, -Math.PI / 2, () => { const y = d.counter(3.2, { brass: true, d: 0.55 }); d.stack(-1.2, y, 0, 5); d.openBook(-0.4, y, 0.02, 0.1); d.ink(0.1, y, -0.1); d.scales(0.7, y, 0, -0.2); d.candle(1.25, y, 0.05); d.paper('list', 0.2, 0.28, 0.2, y, 0.1, 0.4); });
  // Clerks' desks along the back windows; samples of cargo by the columns.
  for (const x of [-W * 0.3, W * 0.13]) k.at(x, -D / 2 + 1.0, 0, () => { const y = d.table(1.7, 0.75); d.desk(1.6, 0.7, y); });
  for (const x of [-W * 0.3, W * 0.13]) k.prop('stool', x + 0.1, 0, -D / 2 + 1.75, 0.4);
  shelfUnit(r, 'e', -D / 2 + 1.75, 2.3, 2.7, ['scrolls', 'books', 'boxes', 'jars', 'scrolls', 'odds']);
  shelfUnit(r, 'e', D / 2 - 1.85, 2.2, 2.7, ['cloth', 'cloth', 'jars', 'bottles', 'jars', 'odds']);
  // Samples: spice, wool, oranges, on the floor for anyone to put a hand in.
  for (const [x, z, s] of [[-W / 2 + 0.85, 3.4, 1.25], [-W / 2 + 1.35, 3.75, 1.1], [-W / 2 + 0.7, 4.1, 1.2]]) d.sack(x, 0, z, s);
  d.basketOf('apples', -W / 2 + 1.75, 0, 3.25, 0.5);
  d.crate(-W / 2 + 0.75, 0.05, 0.62, 0, 0.1, true); d.basketOf('onions', -W / 2 + 0.75, 0.36, 0.05, 0.1);
  d.barrel(-W / 2 + 0.7, -1.7); d.barrel(-W / 2 + 0.75, -2.5, 0, 0.9);
  d.globe(ax - 0.75, 1.02, -D / 2 + 1.1, 0.33);
  k.at(2.9, D / 2 - 0.9, 0, () => { k.box('joinery', 1.6, 0.86, 0.5, 0, 0.43, 0, OAK); r.solid(0, 0, 0, 0, 0, 0); ship(r, 0, 0.87, 0, 0.1, 1); });
  r.solid(1.6, 0.9, 0.5, 2.9, 0.45, D / 2 - 0.9);
  k.at(-3.2, D / 2, Math.PI, () => notes(r, 2.2, 1.2, 1.95, 13));
  d.chandelier(-1.2, H - 3.3, -0.3, H, 1.35, 22);
  for (const x of [-W / 2 + 1.35 + W / 6, -W / 2 + 1.35 + W / 2.05]) k.at(x, -D / 2, 0, () => void x);
  for (const x of [-3.9, -1.3, 1.3, 3.9]) k.at((x * W) / 15.4, -D / 2, 0, () => d.sconce(2.6, false, 1.6));
  on(r, 's', 5.4, () => d.banner(1.1, 2.6, 5.4, CLOTH.indigo, 2)); on(r, 's', -5.4, () => d.banner(1.1, 2.6, 5.4, CLOTH.madder, 2));
  d.litter(W, D, 'paper', 5, (x, z) => Math.hypot(x + 1.2, z) > 2.4);
  r.inspect(0, 0, 'Read the public cargo board', 'Ships, cargo, origin, owner. Changes are signed in front of witnesses. There is room for anybody to check the sums.');
}

/** The Academy library: three walls of books under a barrel vault, reading desks in the sun. */
function library(r: Room) {
  const { k, d, W, D } = r, H = 4.7, back = -D / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'garden', n: 'roofs' }, mirror: 0.8, haze: 1.25, lampsByDay: 0.4 });
  const wz = along(3, D / 2 - 0.4);
  shell(r, { h: H, wall: 'limewash', floor: 'waxed', ceiling: 'vault', ridge: 7.4, thick: 0.5, doorW: 1.8, doorH: 2.8, skirting: false, windows: { w: { at: wz, s: { w: 1.7, y0: 0.9, y1: 4.35, arch: 0.85, cols: 4, rows: 6, ivy: 0.7, sill: true } }, n: { at: [0], s: { w: 2.3, y0: 1.5, y1: 4.5, arch: 1.15, cols: 6, rows: 6, iron: true, sill: false } } } });
  // Cases of books between the windows, along the east wall and either side of the great window.
  for (const z of [wz[0] - 2.02, (wz[0] + wz[1]) / 2, (wz[1] + wz[2]) / 2, wz[2] + 2.02]) on(r, 'w', Math.max(back + 0.62, Math.min(D / 2 - 0.62, z)), () => { if (Math.abs(z) < D / 2 - 0.7) d.bookcase(1.75, 3.7); });
  const n = 4, ew = (D - 0.5) / n;
  for (let i = 0; i < n; i++) on(r, 'e', back + 0.25 + ew * (i + 0.5), () => d.bookcase(ew - 0.1, 4.1));
  for (const s of [-1, 1]) on(r, 'n', s * (W / 2 - 2.35), () => d.bookcase(2.7, 3.7));
  // The brass rail and its ladder.
  k.cyl('plain', 0.016, D - 0.8, W / 2 - 0.5, 3.3, 0, BRASS, 8, Math.PI / 2);
  k.at(W / 2 - 0.95, 1.7, -Math.PI / 2, () => { for (const s of [-1, 1]) k.beam('joinery', [s * 0.22, 0, 0.35], [s * 0.2, 3.35, -0.42], 0.05, 0.07, OAK, 0.002); for (let i = 0; i < 9; i++) { const t = (i + 0.7) / 9.6; k.cyl('joinery', 0.018, 0.42, 0, 3.35 * t, 0.35 - 0.77 * t, OAK, 7, 0, 0, Math.PI / 2); } });
  // Mell's desk before the great window, an open folio on its stand, the globe.
  k.at(0, back + 2.7, Math.PI, () => { const y = d.counter(3.0, { h: 0.86, d: 0.85 }); d.openBook(0.1, y, 0.05, 0.05, 1.1); d.stack(-1.15, y, 0, 6); d.stack(-0.85, y, -0.12, 3); d.ink(0.55, y, -0.2); d.candelabrum(1.1, y, -0.12, 5, 0, 2.2); d.scroll(0.75, y, 0.2, 0.4, 0.4); k.prop('bust', -1.55 + 0.2, y, 0.05, 3.1, { s: 0.5 }); });
  k.prop('throneChair', 0, 0, back + 1.75, 0, { s: 0.92 });
  r.keeper(0, back + 1.85, 0);
  k.at(2.6, back + 5.2, -0.5, () => { k.lathe('joinery', [[0, 0], [0.24, 0], [0.25, 0.04], [0.07, 0.1], [0.04, 0.2], [0.06, 0.6], [0.035, 0.95], [0.06, 1.05], [0, 1.05]], 0, 0, 0, OAK, 14); k.box('joinery', 0.62, 0.03, 0.46, 0, 1.13, 0.02, OAK, 0.35); k.at(0, 0.02, 0, () => d.openBook(0, 0, 0), 1.15); r.solid(0.5, 1.1, 0.5, 2.6, 0.55, back + 5.2); });
  d.globe(-2.8, 0.98, back + 4.4, 0.36); r.solid(0.6, 1.2, 0.6, -2.8, 0.6, back + 4.4);
  // Two long reading tables down the room, lamps on them, books left open.
  d.rug(0, 1.6, 2.1, D * 0.62, 0, 0);
  for (const s of [-1, 1]) {
    const x = s * 2.55;
    k.at(x, 1.7, Math.PI / 2, () => { const y = d.table(4.4, 1.05); for (const q of [-1.4, 0, 1.4]) { d.openBook(q + 0.1, y, 0.24, 0.1 * q); d.stack(q - 0.35, y, 0.05, 2 + Math.floor(k.rnd() * 4)); } d.openBook(-0.8, y, -0.26, 3.1); d.openBook(0.75, y, -0.24, 3.3); d.candelabrum(-0.7, y, 0.02, 3, 0, 1.6); d.candelabrum(0.95, y, 0.0, 3, 0, 1.6); d.ink(0.3, y, 0.1); d.paper('letter', 0.2, 0.28, -1.8, y, -0.2, 0.2); d.paper('chart', 0.6, 0.42, 1.75, y, -0.05, 1.7); });
    for (const z of [0.5, 2.0, 3.2]) for (const e of [-1, 1]) if (k.rnd() < 0.8) k.prop('chair', x + e * (0.86 + k.rnd() * 0.15), 0, z + k.rnd() * 0.2, -e * Math.PI / 2 + (k.rnd() - 0.5) * 0.5);
    r.seat(x - 0.9, 1.1, Math.PI / 2); r.seat(x + 0.9, 2.3, -Math.PI / 2);
  }
  d.telescope(-W / 2 + 1.2, wz[0] + 0.1, -2.0);
  for (const s of [-1, 1]) { k.prop('horse', s * (W / 2 - 1.8), 3.85, back + 0.2, s); k.prop('vase', s * (W / 2 - 3), 3.85, back + 0.2, 0); }
  for (let i = 0; i < n; i++) if (i % 2) k.prop(i > 2 ? 'bull' : 'bust', W / 2 - 0.2, 4.27, back + 0.25 + ew * (i + 0.5), -Math.PI / 2, { s: 0.9 });
  d.stack(-W / 2 + 0.7, 0, 2.7, 9); d.stack(-W / 2 + 0.98, 0, 2.55, 6); d.stack(W / 2 - 1.15, 0, -2.2, 8);
  k.prop('fern', W / 2 - 1.0, 0, D / 2 - 0.7, 0.5); k.prop('plant', -W / 2 + 0.8, 0, D / 2 - 0.8, 0.5, { s: 0.9 });
  d.wheel(0, 4.15, 2.0, 7.3, 0.95, 12, 13);
  d.chandelier(0, 3.9, back + 4.4, 7.3, 1, 13);
  r.inspect(2.6, back + 5.6, 'Read the open folio', 'A chronicle of the summoned. Four heroes in eighty years, twenty years apart, each arriving “as the old wheel turns”. The margins are crowded with a later hand: Sunwheel stones, Elder Glen, the Gravewood. Someone here has been asking the same questions you are.');
}

/** What a kitchen hangs in the smoke: hams, herbs, onions, from a beam at height y. */
export function hung(r: Room, at: [number, number][], y: number) {
  const { k, d } = r;
  for (const [x, z] of at) for (let i = 0; i < 4; i++) {
    const px = x + (i - 1.5) * 0.24 + (k.rnd() - 0.5) * 0.08, kind = Math.floor(k.rnd() * 3.4), l = 0.12 + k.rnd() * 0.14;
    k.cord('plain', [[px, y, z], [px, y - l, z]], 0.004, { tint: '#8a7650', solid: false }, 4);
    if (kind === 0) { k.lathe('leather', [[0, 0], [0.05, 0.02], [0.105, 0.12], [0.1, 0.2], [0.045, 0.31], [0.025, 0.4], [0.034, 0.43], [0, 0.44]], px, y - l - 0.43, z, { tint: '#d8a08a', rough: 0.6, solid: false }, 14); }
    else if (kind === 1) for (let j = 0; j < 9; j++) k.prop('onion', px + (k.rnd() - 0.5) * 0.09, y - l - 0.05 - j * 0.042, z + (k.rnd() - 0.5) * 0.09, j, { rx: k.rnd() * 3 });
    else { for (let j = 0; j < 34; j++) { const t = Math.sqrt(k.rnd()), a = k.rnd() * 6.283, w = 0.03 + t * 0.09; d.leaf(px + Math.cos(a) * w * k.rnd(), y - l - t * 0.34, z + Math.sin(a) * w * k.rnd(), 0.035 + k.rnd() * 0.025); } }
  }
}
/** A cask stood on end for a table: a candle, two mugs, a stool or two. */
export function caskTable(r: Room, x: number, z: number) {
  const { k, d } = r;
  d.barrel(x, z, 0, 1.12); const y = 0.98;
  k.cyl('boards', 0.42, 0.04, x, y - 0.02, z, { tint: '#b39c84' }, 22);
  d.candles(x, y, z, 2, 1.3); d.mug(x + 0.22, y, z + 0.1); d.mug(x - 0.16, y, z + 0.2); if (k.rnd() < 0.6) k.prop('crock', x - 0.12, y, z - 0.18, k.rnd() * 6, { s: 0.7 }); else d.bottle(x + 0.1, y, z - 0.2);
  for (const a of [k.rnd() * 6.283, k.rnd() * 6.283 + 2]) k.prop('stool', x + Math.cos(a) * 0.75, 0, z + Math.sin(a) * 0.75, a, { s: [0.86, 1.35, 0.86] });
}

/** A tavern: bar along the back, hearth to the east, tables in the window light. `sea` for how much of the harbour hangs from its beams. */
function tavern(r: Room, o: { sea: number; cellar?: boolean; kitchen?: boolean; tint: string }) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2, H = o.cellar ? 2.9 : 3.9, hz = back + D * 0.42;
  Object.assign(r.look, o.cellar ? { sunFrom: 'w', views: { w: 'harbour' }, wet: 0.65, mirror: 0.7, haze: 1.7, lampsByDay: 0.85 } : { sunFrom: 'w', views: { w: 'harbour', s: 'street' }, mirror: 0.28, haze: 1.5, lampsByDay: 0.75 });
  const wz = along(W > 12 ? 3 : 2, D / 2 - 0.5);
  if (o.cellar) shell(r, { h: H, wall: 'brick', wallLook: { tint: '#a8a49c' }, floor: 'flags', floorLook: { tint: '#9aa09c' }, ceiling: 'vault', ridge: 4.5, ceilLook: { tint: '#a89e8c' }, thick: 0.55, skirting: false, windows: { w: { at: wz, s: { w: 1.3, y0: 1.35, y1: 2.7, arch: 0.65, cols: 5, rows: 4, iron: true, ivy: 0.4 } } } });
  else shell(r, { h: H, wall: 'limewash', wallLook: { tint: '#ecd9b6' }, floor: 'waxed', floorLook: { tint: '#c8b8a4', rough: 1.1 }, ceiling: 'joists', panel: 1.05, panelLook: { tint: o.tint }, windows: { w: { at: wz, s: { ...CASE, w: 1.5, y1: 2.75, cols: 4, rows: 4, ivy: 0.3 } }, s: { at: [-W / 2 + 2.1, W / 2 - 2.1], s: { ...CASE, w: 1.3, y1: 2.5, cols: 3, rows: 4 } } } });
  // The hearth, and the settles drawn up to it.
  on(r, 'e', hz, () => { const m = d.hearth(o.kitchen ? 2.7 : 2.3, H); k.prop('mantelClock', 0, m, 0.75, 0); d.candle(-0.5, m, 0.76); d.jar(0.45, m, 0.76); d.jar(0.6, m, 0.8, 0.8); d.bottle(0.8, m, 0.76); if (o.sea) { k.prop('sabre', 0, 2.35, 0.68, 0.2, { rz: 0.5 }); } k.prop('stewpot', -0.15, 0.62, 0.42, 0, { s: 0.8 }); });
  r.station('kitchen', right - 1.6, hz, 'the tavern hearth');
  if (!o.kitchen) for (const e of [-1, 1]) k.at(right - 2.3, hz + e * 1.35, e > 0 ? Math.PI : 0, () => { d.settle(); });
  d.rug(right - 2.0, hz, 1.7, 2.0, 0.05, 3);
  // The bar, with casks racked behind it and bottles over them.
  const len = Math.min(W * 0.5, 6.4), bx = left + len / 2 + 0.75, bz = back + 1.75;
  k.at(bx, bz, 0, () => {
    const y = d.counter(len, { brass: true });
    for (let i = 0; i < 5; i++) d.mug(-len / 2 + 0.6 + i * 0.16 + k.rnd() * 0.05, y, -0.12 + (i % 2) * 0.12);
    d.candles(len / 2 - 0.35, y, 0, 4, 1.8); k.prop('platter', 0.4, y, 0.02, 0.3); k.prop('loaf', 0.36, y + 0.02, 0.02, 0.5, { s: 1.4 }); k.prop('knife', 0.62, y, 0.16, 0.6);
    d.bottle(-0.5, y, -0.1); d.bottle(-0.36, y, -0.16); d.bottle(-0.44, y, 0.02); d.paper('list', 0.2, 0.28, 0.95, y, 0.05, 0.3); d.ink(1.15, y, -0.08); k.prop('bowl', -1.2, y, 0.08, 0, { s: 0.6 });
    for (let i = 0; i < 4; i++) k.prop('stool', -len / 2 + 0.9 + i * ((len - 1.6) / 3), 0, 0.78 + k.rnd() * 0.12, k.rnd() * 6, { s: [0.86, 1.35, 0.86] });
  });
  const casks = Math.floor(len / 0.84);
  k.at(bx, back + 0.45, 0, () => {
    k.box('joinery', len, 0.12, 0.8, 0, 0.42, 0, OAK); for (const s of [-1, 0, 1]) k.box('joinery', 0.12, 0.4, 0.8, s * (len / 2 - 0.1), 0.2, 0, OAK);
    for (let i = 0; i < casks; i++) d.cask(-len / 2 + (len * (i + 0.5)) / casks, 0.47, 0.02, 1.02);
    r.solid(len, 1.2, 0.8, bx, 0.6, back + 0.45);
  });
  k.at(bx, back + 0.02, 0, () => { for (const y of [1.45, 1.95]) if (y < H - 0.7) { k.box('joinery', len - 0.4, 0.035, 0.26, 0, y, 0.13, OAK); k.at(0, 0.12, 0, () => d.stock(y < 1.7 ? 'bottles' : 'jars', y + 0.018, len - 0.5, 0.42, 0.24)); } for (let i = 0; i < 7; i++) { const x = -len / 2 + 0.5 + i * ((len - 1) / 6); k.at(x, 0.3, 0, () => d.mug(0, 0, 0), Math.min(H - 0.5, 2.62)); } if (H > 3.2) k.cyl('joinery', 0.02, len - 0.6, 0, 2.82, 0.3, OAK, 7, 0, 0, Math.PI / 2); });
  r.keeper(bx, back + 1.12, 0);
  // Tables: some by the windows, some out in the room, none in the way of the door.
  const spots: [number, number, number][] = [[left + 1.7, 0.6, Math.PI / 2], [left + 1.7, D / 2 - 1.9, Math.PI / 2], [-W * 0.06, 0.5, 0.15], [right - 2.0, D / 2 - 1.7, 0]];
  if (W > 13) spots.push([W * 0.15, 2.5, -0.2]);
  if (!o.kitchen) for (const [x, z, a] of spots) tableSet(r, x, z, 1.75, 0.92, a);
  else for (const x of [-W * 0.27, W * 0.08]) tableSet(r, x, 1.4, 4.6, 1.05, Math.PI / 2 * 0 + 0, { laid: 1 });
  if (!o.kitchen && W > 12) { caskTable(r, W * 0.12, back + 3.6); caskTable(r, left + 3.6, D / 2 - 1.2); }
  if (!o.cellar) hung(r, [[bx - 1.8, back + 1.45], [bx + 0.2, back + 1.45], [bx + 2.0, back + 1.45], [right - 2.6, hz + 0.2]], H - 0.12);
  k.prop('basket', bx + len / 2 - 0.2, 0, bz + 0.75, 0.4); k.prop('bucket', right - 0.75, 0, hz + 1.75, 0.4, { s: 0.75 }); k.prop('broom', right - 0.35, 0, back + 1.5, -1.2); d.sack(left + 0.5, 0, back + 3.0); d.sack(left + 0.62, 0, back + 3.5, 0.9);
  // Overhead and on the walls.
  if (!o.cellar) { d.wheel(-0.4, 2.62, 0.9, H, 0.85, 10, 13); if (W > 12) d.lantern(left + 1.75, 2.35, -D * 0.2, H, 5); }
  else for (const [x, z] of [[-W * 0.22, 0.6], [W * 0.16, 2.4]]) { d.lantern(x, 2.3, z, 4.4, 8, '#cdeea0'); }
  for (const z of [hz - 2.3, hz + 2.4]) if (Math.abs(z) < D / 2 - 0.5) on(r, 'e', z, () => { d.sconce(1.95, false, 2.6); });
  if (o.sea) {
    ship(r, W * 0.2, H - 1.35, -0.8, 0.4, 1.25, H - 0.1);
    d.net((a, b) => [left + 0.1 + b * 0.25, H - 0.2 - 0.95 * Math.sin(Math.min(1, b * 1.2) * 1.5) - Math.sin(a * 9) * 0.05 - (b > 0.5 ? 0.25 * Math.sin(a * 3.1) : 0), back + 0.4 + a * (D * 0.3)], 3.2, 1.1);
    d.coil(left + 0.45, 0, D / 2 - 0.55, 0.26, 5);
    on(r, 's', left + W - 0.9, () => { const pts: V3[] = []; for (let i = 0; i <= 22; i++) { const a = (i / 22) * 6.283; pts.push([Math.cos(a) * 0.36, 2.55 + Math.sin(a) * 0.36, 0.06]); } k.cord('linen', pts, 0.06, { tint: '#d8c8a8' }, 8); });
    on(r, 'e', D / 2 - 1.2, () => d.painting(0, 2.1)); on(r, 'n', right - 1.6, () => { d.painting(0, 2.35, false, 1.1); });
    k.prop('whale', right - 1.55, 1.42, back + 0.25, 0.1, { s: 0.7 });
  } else { on(r, 'n', right - 1.7, () => { notes(r, 1.3, 0.95, 1.85, 7); }); }
  k.at(right - 1.55, back + 0.3, 0, () => { k.prop('commode', 0, 0, 0, 0); r.solid(1.1, 0.9, 0.5, right - 1.55, 0.45, back + 0.3); k.prop('delft', -0.2, 0.86, 0); d.candelabrum(0.25, 0.86, 0, 3); });
  d.barrel(right - 0.5, D / 2 - 0.55); d.barrel(right - 1.25, D / 2 - 0.5, 0, 0.9);
  d.crate(right - 0.5, D / 2 - 1.35, 0.55);
  if (o.cellar) { d.barrel(left + 0.5, back + 0.6); for (let i = 0; i < 9; i++) k.flame(left + 0.3 + k.rnd() * (W - 0.6), 0.02, k.rnd() * 3, 0.001, 0); }
  d.litter(W, D, 'straw', 26, (x, z) => z > bz + 0.6 || x > bx + len / 2);
}
function saltyAnchor(r: Room) {
  tavern(r, { sea: 1, tint: '#7f8f8c' });
  const { k, d } = r, left = -r.W / 2;
  // The old crew's table: seven names round a compass rose, and the place kept clear.
  on(r, 'w', 0.6, () => { k.prop('estoc', 0, 2.95, 0.05, 0, { rz: Math.PI / 2 }); });
  k.prop('compass', left + 1.7, 0.785, 0.55, 0.3);
  d.telescope(left + 0.95, -r.D / 2 + 3.5, 1.2);
  r.inspect(left + 1, 1, 'Inspect the old crew table', 'Seven names surround a compass rose. Bess has kept one place clear, despite the evening crowd.');
}
function drownedLantern(r: Room) {
  tavern(r, { sea: 0, cellar: true, tint: '#5f6a5c' });
  const { k, d, W, D } = r;
  k.at(W / 2 - 1.0, 1.15, -Math.PI / 2, () => { const y = d.table(1.3, 0.6); d.openBook(0, y, 0); d.ink(0.35, y, -0.1); d.candle(-0.4, y, -0.08, true, 1); });
  // Water that has come up through the floor, and planks laid over it.
  for (let i = 0; i < 3; i++) k.box('boards', 0.26, 0.035, 2.6, -0.3 + i * 0.28, 0.02, D / 2 - 1.5, { tint: '#8d8070', solid: false }, 0, (k.rnd() - 0.5) * 0.05);
  r.inspect(W / 2 - 1, 1, 'Inspect the lantern ledger', 'Room accounts in ordinary ink. Other accounts appear only when the page is held toward the green lamp.');
}
function netmakers(r: Room) {
  tavern(r, { sea: 1, tint: '#8d7a62' });
  const { d, W, D } = r;
  d.net((a, b) => [W * 0.1 + (a - 0.5) * 3.4, 3.72 - Math.sin(b * Math.PI) * 0.75 - Math.sin(a * 7) * 0.05, D * 0.1 + (b - 0.5) * 2.2], 3.4, 2.6, 6);
}
function communalKitchen(r: Room) {
  tavern(r, { sea: 0, kitchen: true, tint: '#8f8368' });
  const { k, d, W, D } = r, left = -W / 2;
  // Bowls first, debts later: onions and herbs on the beams, pots along the wall.
  k.at(W / 2 - 2.6, -D / 2 + 1.0, 0, () => { const y = d.table(2.2, 0.8, { turned: false }); k.prop('board', -0.5, y, 0, 0.2, { s: 0.9 }); k.prop('knife', -0.3, y + 0.03, 0.1, 1); for (let i = 0; i < 4; i++) k.prop('onion', -0.7 + i * 0.1, y + 0.02, 0.05 * (i % 2), i); d.fish(0.35, y, 0, 0.3, 0.42); d.fish(0.4, y + 0.02, 0.16, 0.5, 0.38); k.prop('crock', 0.85, y, 0); });
  for (let i = 0; i < 12; i++) { const x = left + 1 + i * ((W - 2) / 11), z = -0.6 + (i % 3) * 0.2; k.cord('plain', [[x, 3.66, z], [x, 3.05, z]], 0.006, { tint: '#8a6a3c', solid: false }, 3); if (i % 3 === 0) for (let j = 0; j < 6; j++) k.prop('onion', x + Math.cos(j * 2.4) * 0.05, 2.98 + j * 0.055, z + Math.sin(j * 2.4) * 0.05, j); else for (let j = 0; j < 16; j++) d.leaf(x + (k.rnd() - 0.5) * 0.14, 2.9 + k.rnd() * 0.3, z + (k.rnd() - 0.5) * 0.14, 0.05); }
  d.basketOf('fish', left + 0.7, 0, -1.6, 0.6); d.basketOf('onions', left + 1.2, 0, -1.9, 0.2); d.sack(left + 0.6, 0, -2.3, 1.2);
  r.inspect(left + 1, 1, 'Read the kitchen tally', 'Bowls first, debts later. The tally counts households and returning boats, not coins.');
}

/** The Signal Chamber: the lens over a machinery well, a stair round it, a working gallery. */
function signal(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2, H = 7.6;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'harbour', n: 'harbour', e: 'harbour' }, haze: 1.2, high: 4, lampsByDay: 0.7 });
  const hi: WindowStyle = { w: 1.5, y0: 4.7, y1: 7.0, arch: 0.75, cols: 4, rows: 4, iron: true, sill: false }, lo: WindowStyle = { w: 1.0, y0: 1.1, y1: 2.9, arch: 0.5, cols: 3, rows: 4, iron: true };
  shell(r, { h: H, wall: 'limewash', wallLook: { tint: '#e2ddd2' }, floor: 'flags', ceiling: 'joists', thick: 0.55, doorW: 1.6, doorH: 2.6, skirting: false, windows: { w: { at: along(3, D / 2 - 0.6), s: hi }, n: { at: [-2.6, 0, 2.6], s: hi }, e: { at: [back + 1.7, 2.9], s: hi }, s: { at: [-3.1], s: lo } } });
  on(r, 'w', 2.2, () => void 0);
  // The well: a stone drum with the weight and gears in it, the great lens over.
  k.lathe('flags', [[1.0, 0], [1.0, 0.18], [0.86, 0.24], [0.84, 3.55], [0.98, 3.65], [1.0, 3.95], [0, 3.95]], 0, 0, -0.6, { tint: '#cfc6b4' }, 30);
  r.solid(1.7, 5.2, 1.7, 0, 2.6, -0.6);
  lens(r, 0, 5.25, -0.6);
  // The drive: a brass timing wheel, a crank, weights on chains.
  k.at(0.62, 0.02, 0.76, () => { for (const [y, q, z] of [[1.55, 0.42, 0.42], [1.02, 0.26, 0.46]] as const) gear(r, 0, y, z, q); k.cyl('plain', 0.03, 0.5, 0, 1.55, 0.45, STEEL, 8, Math.PI / 2); k.cord('plain', [[0, 1.02, 0.5], [0, 1.02, 0.74], [0.26, 1.02, 0.74], [0.26, 1.02, 0.92]], 0.018, IRON, 7); });
  for (const x of [-0.42, 0.42]) { k.cord('plain', [[x, 3.7, 0.36], [x, 1.6 + x, 0.36]], 0.01, IRON, 5); k.lathe('plain', [[0, 0], [0.11, 0], [0.12, 0.02], [0.12, 0.4], [0.05, 0.46], [0, 0.46]], x, 1.14 + x, 0.36, { ...IRON, metal: 0.7 }, 12); }
  // The stair up the east side and the gallery round two walls.
  for (let i = 0; i < 15; i++) { k.box('flags', 1.65, 0.26, 0.44, right - 1.15, 0.13 + i * 0.26, 3 - i * 0.42, { tint: '#cbbfab' }); if (i % 2 === 0) k.cyl('plain', 0.014, 0.95, right - 1.94, 0.7 + i * 0.26, 3 - i * 0.42, IRON, 6); }
  k.beam('plain', [right - 1.94, 1.18, 3], [right - 1.94, 1.18 + 14 * 0.26, 3 - 14 * 0.42], 0.05, 0.03, IRON, 0);
  // (one ramp under the treads keeps the capsule from catching two risers at once)
  r.solid(1.65, 0.28, Math.hypot(6.62, 4.05), right - 1.15, -0.09, 1.9, 0, Math.atan2(4.05, 6.62));
  k.box('joinery', W, 0.14, 2.0, 0, 3.98, back + 1.0 + 0.4, { tint: '#b39c84' }); r.solid(W - 1, 0.3, 2, 0, 3.9, back + 1.4);
  k.box('joinery', 1.8, 0.14, D - 3, left + 1.2, 3.98, 0, { tint: '#b39c84' }); r.solid(1.8, 0.3, D - 3, left + 1.2, 3.9, 0);
  k.box('joinery', W, 0.14, 0.44, 0, 3.98, back + 0.22, { tint: '#b39c84' });
  for (const x of [-2.6, 0, 2.2]) for (const e of [0]) k.beam('joinery', [x, 3.0, back + e], [x, 3.92, back + 1.9], 0.12, 0.14, OAK);
  railing(r, [left + 2.1, D / 2 - 1.5], [left + 2.1, back + 2.4], 4.05, 1, OAK, true); railing(r, [left + 2.1, back + 2.4], [right - 2.0, back + 2.4], 4.05, 1, OAK, true);
  // Edda's table, her signal book, flags in their pigeonholes.
  k.at(left + 1.5, 2.1, Math.PI / 2, () => { const y = d.table(2.5, 1.3); d.desk(2.4, 1.2, y, true); d.candelabrum(0.95, y, 0.3, 3, 0, 2.2); k.prop('compass', 0.5, y, 0.35, 0.4); });
  k.prop('chair', left + 2.5, 0, 1.9, -1.7);
  on(r, 'w', back + 2.4, () => d.shelves(2.6, 2.7, 0.4, 6, (y, w, i, c) => d.stock(i % 2 ? 'cloth' : i === 0 ? 'boxes' : 'scrolls', y, w, c, 0.38)));
  on(r, 'n', 1.6, () => { framed(r, 'chart', 1.9, 1.32, 0, 2.1); d.pegs(0.01, 9); });
  on(r, 'n', -0.6, () => notes(r, 1.3, 1.1, 2.0, 7));
  d.coil(right - 0.6, 0, back + 0.8, 0.3, 6); d.barrel(right - 1.4, back + 0.7); d.coil(left + 0.7, 0, D / 2 - 0.8, 0.28, 4);
  for (const [x, z] of [[-0.9, -4.8], [1.4, -5.1]]) k.at(x, z, 0, () => { d.crate(0, 0, 0.5, 0, 0.2, false, false); }, 4.05);
  k.at(left + 0.95, 1.2, Math.PI / 2, () => { const y = d.table(1.5, 0.6, { h: 0.76 }); d.openBook(0, y, 0); d.candle(0.5, y, 0, true, 1.6); }, 4.05);
  k.at(right - 1.0, back + 0.55, 0, () => { gear(r, -0.3, 1.0, 0.1, 0.3); gear(r, 0.16, 1.24, 0.1, 0.2); k.box('joinery', 1.3, 1.7, 0.1, 0, 0.85, 0, OAK); }, 0);
  d.lantern(left + 1.7, 2.6, -1.2, 3.9, 6); on(r, 'e', back + 2.8, () => d.sconce(2.0)); on(r, 's', 2.9, () => d.sconce(2.0));
  r.inspect(left + 2.2, 2, 'Read Edda’s signal book', 'Two flashes: the main channel. Three flashes: a signal retired forty years ago. Edda has underlined the distinction twice.');
  r.inspect(right - 1, back + 1.5, 'Inspect the shutter mechanism', 'A hand crank, a brass timing wheel and an older shutter cut with fresh tool marks. The public lamp could have been copied from below.');
  r.spot('signal', 0, back + 1.4, 0, 4.1);
}
/** A beehive lens: rings of prisms in a brass cage, a great flame in the middle. */
function lens(r: Room, x: number, y: number, z: number) {
  const { k } = r;
  for (let i = -5; i <= 5; i++) {
    const h = i * 0.19, q = 0.82 * Math.sqrt(Math.max(0.12, 1 - (h / 1.3) ** 2));
    k.lathe('plain', [[q - 0.09, h - 0.075], [q, h - 0.082], [q + 0.02 + (i ? 0 : 0.05), h], [q, h + 0.082], [q - 0.09, h + 0.075]], x, y, z, { tint: '#bfe0d2', rough: 0.05, metal: 0.25, glow: 0.55, solid: false }, 28);
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, pts: V3[] = []; for (let j = 0; j <= 10; j++) { const h = -1.1 + j * 0.22, q = 0.86 * Math.sqrt(Math.max(0.12, 1 - (h / 1.32) ** 2)); pts.push([x + Math.cos(a) * q, y + h, z + Math.sin(a) * q]); } k.cord('plain', pts, 0.022, { ...BRASS, solid: false }, 6); }
  for (const s of [-1, 1]) k.lathe('plain', [[0, 0], [0.42, 0], [0.44, 0.04], [0.36, 0.1], [0.16, 0.16], [0, 0.16]], x, y + s * 1.1 - (s < 0 ? 0.1 : 0), z, BRASS, 22);
  k.lathe('plain', [[0, 0], [0.5, 0], [0.52, 0.05], [0.3, 0.12], [0.24, 0.2], [0, 0.2]], x, y - 1.32, z, BRASS, 22);
  k.flame(x, y + 0.05, z, 0.5, 1); k.flame(x, y, z, 2.1, 3);
  k.lamp(x, y, z, 34, '#ffc070', 0.7);
  k.note('lens', x, y, z);
}
function gear(r: Room, x: number, y: number, z: number, q: number) {
  const { k } = r, n = Math.round(q * 58);
  const pts: V3[] = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * 6.283; pts.push([x + Math.cos(a) * q * 0.9, y + Math.sin(a) * q * 0.9, z]); }
  k.cord('plain', pts, q * 0.1, BRASS, 6);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; k.box('plain', q * 0.12, q * 0.1, 0.045, x + Math.cos(a) * q, y + Math.sin(a) * q, z, { ...BRASS, edge: 0, solid: false }, 0, 0, a); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; k.box('plain', q * 0.85, q * 0.1, 0.03, x + Math.cos(a) * q * 0.45, y + Math.sin(a) * q * 0.45, z, { ...BRASS, solid: false }, 0, 0, a); }
  k.cyl('plain', q * 0.18, 0.09, x, y, z, STEEL, 12, Math.PI / 2);
}

// ---- halls and offices ------------------------------------------------------------------------------------
/** The Citadel's chart room: one great table under a skylight, and the sea in every window. */
function chartRoom(r: Room) {
  const { k, d, W, D } = r, H = 5.4, back = -D / 2;
  Object.assign(r.look, { sunFrom: 'n', views: { n: 'harbour', w: 'harbour' }, mirror: 0.9, haze: 1.1, lampsByDay: 0.4 });
  shell(r, { h: H, wall: 'limewash', wallLook: { tint: '#dcd6cc' }, floor: 'checker', ceiling: 'coffers', panel: 1.2, thick: 0.55, doorW: 1.9, doorH: 2.9, panelLook: { tint: '#7d8a92' }, windows: { n: { at: along(4, W / 2 - 1), s: { ...TALL, y0: 1.3, y1: 4.7 } }, w: { at: along(3, D / 2 - 1), s: { ...TALL, y0: 1.3, y1: 4.7, curtain: CLOTH.indigo } } } });
  d.rug(0, 0, 6.4, 4.6, 0, 1);
  k.at(0, 0, 0, () => { const y = d.table(4.2, 2.3); d.paper('chart', 2.6, 1.82, -0.3, y, 0, 0.04); d.paper('chart', 1.0, 0.7, 1.45, y + 0.003, 0.5, -0.4); k.prop('compass', 0.6, y, 0.2, 0.4, { s: 1.2 }); d.candelabrum(-1.75, y, -0.75, 5, 0, 2.4); d.candelabrum(1.75, y, -0.75, 5, 0, 2.4); d.stack(-1.8, y, 0.6, 5); d.ink(1.0, y, -0.5); for (let i = 0; i < 5; i++) d.scroll(0.9 + i * 0.02, y + (i > 2 ? 0.045 : 0), -0.85 + (i % 3) * 0.055, 0.6, 0.08); ship(r, -0.55, y, -0.5, 0.6, 0.4); for (let i = 0; i < 7; i++) k.lathe('plain', [[0, 0], [0.02, 0], [0.022, 0.01], [0.008, 0.02], [0.012, 0.05], [0, 0.06]], -1.1 + i * 0.27, y, Math.sin(i * 2) * 0.5, { tint: i % 3 ? '#23395f' : '#7e2620', rough: 0.4, solid: false }, 8); });
  for (const [x, z, a] of [[-2.7, 0.2, 1.5], [2.75, -0.2, -1.4], [-0.8, 1.75, 3.0], [1.1, 1.8, 3.3]]) { k.prop('chair', x, 0, z, a); r.seat(x, z, a); }
  for (const z of [back + 2.1, 0.4, D / 2 - 1.8]) on(r, 'e', z, () => d.bookcase(2.7, 3.4));
  d.globe(W / 2 - 1.6, 1.1, back + 1.5, 0.42); d.telescope(-W / 2 + 1.6, back + 1.6, Math.PI * 1.12); d.telescope(0, back + 1.4, Math.PI);
  k.at(-W / 2 + 0.55, 0, Math.PI / 2, () => { k.prop('dresser', 0, 0, 0); r.solid(1.4, 1.0, 0.6, -W / 2 + 0.55, 0.5, 0, Math.PI / 2); });
  for (const s of [-1, 1]) { k.prop(s > 0 ? 'king' : 'lion', s * (W / 2 - 1.6), 0.0, D / 2 - 0.85, Math.PI, { s: 1.4 }); on(r, 's', s * 3.6, () => d.banner(1.2, 2.7, 4.7, CLOTH.indigo, 2)); }
  on(r, 's', -5.8, () => framed(r, 'chart', 1.7, 1.2, 0, 2.2));
  d.chandelier(0, H - 2.6, 0, H, 1.3, 22);
  for (const x of [-W * 0.23, 0, W * 0.23]) k.at(x, back, 0, () => d.sconce(2.2, false, 1.8));
  r.inspect(0, 1.15, 'Study the approaches chart', 'Reefs, channels and signal bearings, corrected in a careful hand after every winter storm. An older channel is crossed out in red.');
}
/** The Academy's mess and assembly hall. */
function assembly(r: Room) {
  const { k, d, W, D } = r, back = -D / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'garden', e: 'garden' }, mirror: 0.28, haze: 1.2 });
  const win = { ...TALL, y0: 1.7, y1: 4.4, iron: true, ivy: 0.5 };
  shell(r, { h: 4.6, ridge: 7.6, wall: 'limewash', floor: 'waxed', ceiling: 'open', thick: 0.5, panel: 1.5, doorW: 1.9, doorH: 2.9, windows: { w: { at: along(3, D / 2 - 0.8), s: win }, e: { at: along(3, D / 2 - 0.8), s: win } } });
  for (const x of [-W * 0.25, W * 0.25]) tableSet(r, x, 0.6, 1.1, 6.6, 0, { benches: false });
  for (const x of [-W * 0.25, W * 0.25]) for (const s of [-1, 1]) for (const z of [-1.2, 2.1]) { k.at(x + s * 0.95, z, Math.PI / 2, () => d.bench(3.0)); r.seat(x + s * 0.95, z, -s * Math.PI / 2); }
  // The high table on its step, the Academy's arms behind it.
  k.box('joinery', W * 0.62, 0.2, 2.6, 0, 0.1, back + 1.3, { tint: '#b39c84' }); r.solid(W * 0.62, 0.2, 2.6, 0, 0.1, back + 1.3);
  k.at(0, back + 1.35, 0, () => { const y = d.table(4.8, 0.9); d.laid(4.6, 0.8, y, 1); d.candelabrum(-1.3, y, 0, 5, 0, 2.4); d.candelabrum(1.3, y, 0, 5, 0, 2.4); for (const x of [-1.5, 0, 1.5]) k.prop('throneChair', x, 0, -0.75, 0, { s: 0.85 }); }, 0.2);
  for (let i = 0; i < 3; i++) k.at(-3.6 + i * 3.6, back, 0, () => d.banner(1.5, 3.0, 5.6, [CLOTH.indigo, CLOTH.madder, CLOTH.indigo][i], 2));
  for (const s of [-1, 1]) k.at(s * 1.8, back, 0, () => { k.prop('shield', 0, 2.6, 0.12, 0, { s: 0.8 }); k.prop('sabre', 0, 2.4, 0.1, 0, { rz: 0.8 }); });
  // A practice corner: the dummy and the wooden swords.
  dummy(r, -W / 2 + 1.6, back + 2.2); on(r, 'n', -W / 2 + 1.6, () => rack(r, 1.6, ['axe', 'mace', 'estoc', 'warHammer']));
  on(r, 'n', W / 2 - 1.8, () => notes(r, 1.9, 1.3, 2.1, 12));
  k.at(W / 2 - 1.8, back + 0.6, 0, () => { k.prop('commode', 0, 0, 0); r.solid(1.1, 0.9, 0.5, W / 2 - 1.8, 0.45, back + 0.6); });
  d.wheel(-W * 0.25, 3.2, 0.6, 7.3, 1.05, 12, 14); d.wheel(W * 0.25, 3.2, 0.6, 7.3, 1.05, 12, 14);
  for (const s of [-1, 1]) on(r, 's', s * (W * 0.3), () => d.sconce(2.2, true));
  r.keeper(0, back + 3.1, 0);
  r.inspect(0, back + 1, 'Read the cadet duty board', 'A rotating duty: harbour patrol, witness escort, infirmary supplies and night signal watch. Training continues beyond the ring.');
}
export function dummy(r: Room, x: number, z: number) {
  const { k } = r;
  k.at(x, z, 0.3, () => {
    k.cyl('joinery', 0.05, 1.7, 0, 0.85, 0, OAK, 8); for (const a of [0, Math.PI / 2]) k.box('joinery', 0.9, 0.08, 0.1, 0, 0.04, 0, OAK, 0, a);
    k.lathe('linen', [[0, 0], [0.17, 0.02], [0.21, 0.16], [0.17, 0.36], [0.23, 0.62], [0.13, 0.78], [0, 0.8]], 0, 0.85, 0, { tint: '#b89a68' }, 14);
    k.lathe('linen', [[0, 0], [0.09, 0.02], [0.12, 0.13], [0.08, 0.25], [0, 0.27]], 0, 1.65, 0, { tint: '#b89a68' }, 12);
    k.cyl('joinery', 0.035, 1.2, 0, 1.45, 0, OAK, 7, 0, 0, Math.PI / 2);
    for (const y of [1.0, 1.3]) k.lathe('plain', [[0.2, -0.012], [0.222, 0], [0.2, 0.012]], 0, y, 0, { tint: '#6a4a2a' }, 14);
  });
  r.solid(0.5, 1.8, 0.5, x, 0.9, z);
}
/** Arms on pegs along a board (wall behind). */
export function rack(r: Room, w: number, arms: ('axe' | 'mace' | 'estoc' | 'warHammer' | 'sabre' | 'shield')[], y = 1.5) {
  const { k } = r;
  for (const h of [y + 0.35, y - 0.45]) k.box('joinery', w, 0.1, 0.05, 0, h, 0.025, OAK);
  arms.forEach((a, i) => { const x = -w / 2 + (w * (i + 0.5)) / arms.length; for (const h of [y + 0.35, y - 0.45]) k.cyl('joinery', 0.014, 0.12, x, h, 0.09, OAK, 6, Math.PI / 2); k.prop(a, x, a === 'shield' ? y - 0.35 : y - 0.6, 0.12, 0, a === 'shield' ? { s: 0.75 } : {}); });
}
/** A counting house: the long counter, clerks' desks behind it, ledgers to the ceiling. */
function countingHouse(r: Room, o: { view: 'harbour' | 'roofs' | 'street'; tint: string; counterZ: number; board: 'board' | 'chart' | 'notice' }) {
  const { k, d, W, D } = r, back = -D / 2, H = 4.2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: o.view, n: o.view }, mirror: 0.28, haze: 1.1, lampsByDay: 0.45 });
  shell(r, { h: H, wall: 'limewash', wallLook: { tint: '#e4dccb' }, floor: 'parquet', floorLook: { rough: 1.5 }, ceiling: 'joists', panel: 1.1, panelLook: { tint: o.tint }, windows: { w: { at: along(D > 9.5 ? 3 : 2, D / 2 - 0.6), s: { ...TALL, w: 1.35, y0: 1.2, y1: 3.4, arch: 0.6, cols: 3, rows: 5 } }, n: { at: [-W * 0.18, W * 0.18], s: { ...TALL, w: 1.35, y0: 1.2, y1: 3.4, arch: 0.6, cols: 3, rows: 5 } } } });
  k.at(0, o.counterZ, 0, () => { const L = W - 3.2, y = d.counter(L, { brass: true, d: 0.7 }); d.openBook(-L * 0.28, y, 0, 3.1); d.ink(-L * 0.18, y, -0.15); d.scales(L * 0.12, y, 0, 0.1); d.stack(L * 0.3, y, -0.05, 5); d.stack(L * 0.35, y, 0, 3); d.candelabrum(-L * 0.42, y, 0, 3, 0, 1.8); d.candelabrum(L * 0.43, y, 0, 3, 0, 1.8); for (let i = 0; i < 4; i++) d.paper(i % 2 ? 'list' : 'letter', 0.2, 0.28, -0.1 + i * 0.14, y + i * 0.001, 0.05 * i, k.rnd()); k.lathe('plain', [[0, 0], [0.05, 0], [0.052, 0.012], [0.045, 0.045], [0.012, 0.07], [0.014, 0.09], [0, 0.095]], L * 0.22, y, 0.1, BRASS, 14); });
  for (const x of [-W * 0.24, W * 0.18]) { k.at(x, back + 1.9, 0, () => { const y = d.table(1.9, 0.95); d.desk(1.8, 0.9, y, x > 0); }); k.prop('chair', x, 0, back + 1.15, 0.1); }
  shelfUnit(r, 'e', back + 2.0, 3.3, 3.2, ['books', 'books', 'scrolls', 'books', 'books', 'scrolls', 'boxes']);
  for (const x of [0]) on(r, 'n', x, () => framed(r, o.board, 1.9, o.board === 'board' ? 0.95 : 1.3, 0, 2.1));
  on(r, 'e', D / 2 - 2.1, () => framed(r, 'chart', 1.8, 1.26, 0, 2.05)); on(r, 's', -W * 0.3, () => notes(r, 1.8, 1.2, 1.9, 11));
  k.at(W / 2 - 0.7, D / 2 - 2.1, -Math.PI / 2, () => d.bench(1.9, true)); r.solid(0.5, 0.9, 1.9, W / 2 - 0.55, 0.45, D / 2 - 2.1);
  k.prop('strongbox', W / 2 - 0.95, 0, back + 4.1, -Math.PI / 2); r.solid(0.6, 0.6, 0.8, W / 2 - 0.95, 0.3, back + 4.1);
  k.prop('clock', -W / 2 + 0.32, 0, D / 2 - 0.9, Math.PI / 2); k.prop('fern', W / 2 - 0.6, 0, D / 2 - 0.6, 1);
  d.rug(0, D / 2 - 1.6, 2.4, 2.0, 0, 2);
  d.wheel(0, 2.95, o.counterZ - 0.6, H, 0.8, 10, 13);
}
function customs(r: Room) {
  const { d, D, W } = r, back = -D / 2;
  countingHouse(r, { view: 'harbour', tint: '#6d7c80', counterZ: 1, board: 'board' });
  r.keeper(0, -0.2, 0);
  for (const [x, t] of [[-2, 'the certified customs copy'], [2, 'the arrivals slate']] as const) r.inspect(x, back + 2, `Read ${t}`, `${t}. The pages record people, work and promises that keep the harbour running.`);
  d.crate(-W / 2 + 0.75, D / 2 - 2.4, 0.6, 0, 0.1, true); d.barrel(-W / 2 + 0.7, D / 2 - 3.3);
}
function coachHouse(r: Room) {
  const { k, d, W, D } = r, back = -D / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'street', s: 'street' }, haze: 1.6 });
  shell(r, { h: 3.8, ridge: 5.9, wall: 'limewash', wallLook: { tint: '#e2cda8' }, floor: 'flags', ceiling: 'open', doorW: 1.9, doorH: 2.7, windows: { w: { at: along(2, D / 2 - 0.8), s: { ...CASE, w: 1.6, y1: 2.9, cols: 4, rows: 4 } }, s: { at: [-W / 2 + 2, W / 2 - 2], s: { ...CASE, w: 1.5, y1: 2.8, cols: 4, rows: 4 } } } });
  k.at(0, back + 2, 0, () => { const L = W - 4, y = d.counter(L); d.openBook(-1, y, 0, 3.1); d.ink(-0.4, y, -0.1); d.candles(L / 2 - 0.4, y, 0); d.stack(1.2, y, 0, 3); k.prop('lanternWood', -L / 2 + 0.4, y, 0); });
  on(r, 'n', 0, () => { framed(r, 'board', 3.2, 1.5, 0, 2.05); }); on(r, 'n', -W / 2 + 1.7, () => framed(r, 'chart', 1.7, 1.2, 0, 2.0)); on(r, 'n', W / 2 - 1.5, () => d.pegs(1.6, 1.9));
  // Those waiting: benches, their trunks, a carriage wheel being mended.
  for (const s of [-1, 1]) { const x = s * (W / 2 - 1.5); k.at(x, 0.5, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => d.bench(2.8, true)); r.seat(x, 0, -s * Math.PI / 2); r.solid(0.4, 0.5, 2.8, x, 0.25, 0.5); }
  for (const [x, z, s, a] of [[-W / 2 + 1.2, 2.7, 0.7, 0.1], [-W / 2 + 2.0, 3.0, 0.5, 0.5], [W / 2 - 1.1, 2.9, 0.65, -0.2]]) d.crate(x, z, s, 0, a);
  k.prop('seaChest', -W / 2 + 2.6, 0, 2.2, 0.6); k.prop('chest', W / 2 - 2.1, 0, 3.1, -0.4);
  on(r, 'e', back + 1.2, () => wheelOf(r, 0, 0.72, 0.3, 0.7)); on(r, 'e', back + 2.6, () => wheelOf(r, 0, 0.6, 0.2, 0.58));
  on(r, 'w', back + 1.1, () => { for (let i = 0; i < 4; i++) { const x = -0.6 + i * 0.4, pts: V3[] = []; for (let j = 0; j <= 14; j++) { const a = (j / 14) * 6.283; pts.push([x + Math.cos(a) * 0.15, 1.75 + Math.sin(a) * 0.24, 0.09 + 0.02 * Math.sin(a * 2)]); } k.cord('leather', pts, 0.018, { tint: '#d0c0b0' }, 5); } k.box('joinery', 1.8, 0.1, 0.04, 0, 2.02, 0.02, OAK); });
  on(r, 'e', D * 0.27, () => d.hearth(1.9, 3.8)); r.keeper(0, back + 1, 0);
  d.lantern(-2.2, 2.6, 0.6, 3.8, 7); d.lantern(2.2, 2.6, 0.6, 3.8, 7); d.litter(W, D, 'straw', 40);
  r.inspect(0, back + 2, 'Read the coach board', 'Elder Glen, the Wayfarer’s Rest and the port. Departures follow the road bells; the ostler holds a seat for late travellers.');
}
function wheelOf(r: Room, x: number, y: number, z: number, q: number) {
  const { k } = r;
  k.at(x, z, 0, () => {
    const pts: V3[] = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 6.283; pts.push([Math.cos(a) * q, Math.sin(a) * q, 0]); }
    k.cord('joinery', pts, 0.045, OAK, 6); k.cord('plain', pts.map(([a, b]) => [a * 1.06, b * 1.06, 0] as V3), 0.018, IRON, 4);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.beam('joinery', [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * (q - 0.03), Math.sin(a) * (q - 0.03), 0], 0.05, 0.05, OAK, 0.002); }
    k.cyl('joinery', 0.1, 0.24, 0, 0, 0, OAK, 12, Math.PI / 2);
  }, y);
}

// ---- stores and workplaces ---------------------------------------------------------------------------------
/** The bonded warehouse: racking to the trusses, daylight through the roof. */
function warehouse(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', high: 18, views: { w: 'harbour' }, haze: 1.7, dust: 700, lampsByDay: 0.8 });
  shell(r, { h: 5.0, ridge: 8.2, wall: 'brick', wallLook: { tint: '#c9b9a6' }, floor: 'flags', ceiling: 'open', thick: 0.45, doorW: 2.4, doorH: 3.2, skirting: false, skylights: along(3, D / 2 - 1.2).map((z) => [-W * 0.23, z, 1.9, 2.4]), windows: { w: { at: along(3, D / 2 - 1), s: { w: 1.5, y0: 2.6, y1: 4.5, arch: 0.75, cols: 5, rows: 5, iron: true, sill: false } } } });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = s * (W / 2 - 1.7), z = back + 1.9 + i * 2.35;
    // A bay: posts, two decks, and what is stacked on them.
    k.at(x, z, 0, () => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('joinery', 0.14, 3.7, 0.14, a * 1.15, 1.85, b * 0.98, OAK);
      for (const y of [1.55, 3.05]) { for (const b of [-1, 1]) k.box('joinery', 2.3, 0.16, 0.1, 0, y - 0.1, b * 0.98, OAK); k.box('boards', 2.36, 0.045, 2.06, 0, y, 0, { tint: '#b3a088' }); }
      for (const y of [0, 1.575, 3.075]) for (const q of [-0.62, 0.45]) {
        const c = k.rnd();
        if (c < 0.6) d.crate(q, (k.rnd() - 0.5) * 0.5, 0.72 + k.rnd() * 0.3, y, (k.rnd() - 0.5) * 0.16, false, false);
        else if (c < 0.8) { for (const b of [-0.45, 0.42]) k.prop('barrel', q, y, b, k.rnd() * 6, { s: [0.72, 0.86, 0.72], full: true }); }
        else for (let j = 0; j < 4; j++) d.sack(q + (j % 2) * 0.35 - 0.15, y + (j > 2 ? 0.3 : 0), -0.35 + (j >> 1) * 0.45, 1.05);
      }
    });
    r.solid(2.4, 3.6, 2.1, x, 1.8, z);
    if (i < 3) d.paper('list', 0.2, 0.28, 0, -5, 0);
  }
  // The hoist over the aisle, a net of cargo on its hook.
  const hx = 1.6, hz = -0.4;
  k.beam('joinery', [hx, 4.7, back], [hx, 4.7, D / 2], 0.24, 0.3, OAK); k.cyl('joinery', 0.2, 0.12, hx, 4.35, hz, OAK, 16, 0, 0, Math.PI / 2);
  k.cord('plain', [[hx + 0.18, 4.35, hz], [hx + 0.18, 2.95, hz]], 0.022, { tint: '#b89a68' }, 6); k.cord('plain', [[hx - 0.18, 4.35, hz], [hx - 0.35, 2.4, hz + 0.9], [hx - 0.4, 0.9, hz + 1.5]], 0.02, { tint: '#b89a68' }, 6);
  k.at(hx + 0.18, hz, 0.4, () => { d.crate(0, 0, 0.85, 1.55, 0, false, false); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cord('plain', [[a * 0.43, 1.55, b * 0.43], [a * 0.43, 2.4, b * 0.43], [0, 2.95, 0]], 0.014, { tint: '#b89a68' }, 5); });
  // The factor's table: the tally, a lamp, a strongbox.
  k.at(0, back + 2, 0, () => { const y = d.table(2.3, 1.1, { turned: false }); d.desk(2.2, 1.0, y); k.prop('strongbox', 0.85, y, -0.2, 0.2, { s: 0.5 }); });
  k.prop('chair', 0.1, 0, back + 1.1, 0); r.keeper(1.8, back + 3, 0);
  on(r, 'n', 0, () => { framed(r, 'board', 2.8, 1.3, 0, 2.2); for (const x of [-1.75, 1.75]) k.at(x, 0, 0, () => d.sconce(2.3)); });
  for (const [x, z, s] of [[-2.2, 2.4, 0.9], [-2.4, 3.4, 0.7], [-2.2, 2.5, 0.6]]) d.crate(x, z, s, s === 0.6 ? 0.9 : 0, 0.15 * s, s === 0.7);
  for (const [x, z] of [[3.1, 3.4], [3.8, 3.7], [3.45, 4.2]]) d.barrel(x, z); d.coil(-1.3, 0, 4.6, 0.32, 6); d.sack(2.4, 0, 4.5, 1.3); d.sack(2.0, 0, 4.9, 1.2);
  k.at(2.6, 1.2, 0.5, () => { k.box('boards', 0.7, 0.05, 1.3, 0, 0.26, 0, { tint: '#b3a088' }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('joinery', 0.11, 0.06, a * 0.3, 0.11, b * 0.45, OAK, 12, 0, 0, Math.PI / 2); k.cord('joinery', [[-0.3, 0.28, 0.6], [-0.3, 1.0, 0.85], [0.3, 1.0, 0.85], [0.3, 0.28, 0.6]], 0.02, OAK, 6); d.sack(0, 0.29, -0.2, 1.1); });
  d.lantern(-0.6, 3.0, 0.6, 5.0, 10); d.lantern(-0.6, 3.0, back + 3.4, 5.0, 9); d.litter(W, D, 'straw', 46, (x) => Math.abs(x) < W / 2 - 3); d.litter(W, D, 'paper', 3);
  r.inspect(0, back + 2, 'Read Renn’s private cargo tally', 'Renn’s private cargo tally. The pages record people, work and promises that keep the harbour running.');
  r.inspect(left + 2.6, 0, 'Inspect the company marks', 'Fresh Renn Maritime paint barely covers a fishing cooperative’s stamp. A smaller mark records the date of insurance.');
  void right;
}
/** The fish market: wet flags, slabs of ice and silver, gulls' light from the quay. */
function fishMarket(r: Room) {
  const { k, d, W, D } = r, back = -D / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'harbour', n: 'harbour' }, wet: 1, mirror: 1, haze: 1.3, lampsByDay: 0.4 });
  shell(r, { h: 4.2, ridge: 6.8, wall: 'limewash', wallLook: { tint: '#d5dcd6' }, floor: 'slate', ceiling: 'open', doorW: 2.4, doorH: 3.0, skirting: false, windows: { w: { at: along(2, D / 2 - 0.9), s: { ...TALL, w: 2.3, y0: 1.2, y1: 3.8, arch: 0.9, cols: 5, rows: 5, iron: true } }, n: { at: along(4, W / 2 - 1.2), s: { ...TALL, w: 2.2, y0: 1.5, y1: 3.8, arch: 0.9, cols: 5, rows: 4, iron: true } } } });
  const stall = (x: number, z: number, ry: number, tint: string) => k.at(x, z, ry, () => {
    // A stone slab tipped toward the buyer, ice on it, the catch laid out by kind.
    for (const s of [-1, 1]) k.box('brick', 0.3, 0.78, 0.95, s * 1.05, 0.39, 0, { tint: '#c8c0b4' });
    k.box('plain', 2.9, 0.09, 1.15, 0, 0.86, 0, { tint: '#8b9496', rough: 0.3, edge: 0.02 }, 0.1); r.solid(2.9, 0.95, 1.1, x, 0.47, z, ry);
    k.sheet('plain', 26, 12, (a, b) => [(a - 0.5) * 2.7, 0.935 + 0.05 * Math.sin(a * 41) * Math.sin(b * 27) * 0.5 + 0.02 * Math.sin(a * 93 + b * 61) + (0.5 - b) * -0.1 * 1.0 * -1 - (b - 0.5) * 0.0, (0.5 - b) * 0.98], { tint: '#dbe6ea', rough: 0.22, solid: false }, [3, 1]);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { if (k.rnd() < 0.12) continue; const len = [0.44, 0.34, 0.3, 0.26][j]; d.fish(-1.2 + i * 0.3 + (j % 2) * 0.06, 0.96 - (0.36 - j * 0.23) * 0.1, 0.36 - j * 0.23, 0.9 + (k.rnd() - 0.5) * 0.24, len, k.pick(j === 1 ? ['#c86a4a', '#b85a44'] : j === 2 ? ['#6a7f94', '#7a90a2'] : ['#9aa6aa', '#8b98a0', '#aab0a8'])); }
    // An awning on poles, and its lamp.
    for (const s of [-1, 1]) k.cyl('joinery', 0.035, 2.6, s * 1.4, 1.3, -0.52, OAK, 7);
    k.sheet('linen', 16, 5, (a, b) => [(a - 0.5) * 3.1, 2.62 - b * 0.42 - Math.sin(a * Math.PI) * 0.05 - (b > 0.95 ? 0.1 * Math.abs(Math.sin(a * 25)) : 0), -0.55 + b * 1.4], { tint, solid: false }, [3, 1.6], true);
    d.lantern(0.2, 2.05, -0.1, 2.5, 5); d.scales(1.2, 0.9, -0.3, 0.2);
  });
  stall(-W * 0.26, -1.0, 0, CLOTH.teal); stall(W * 0.02, -1.2, 0, '#c9b78a'); stall(W * 0.29, -0.9, 0, CLOTH.madder);
  for (const [x, z, a] of [[-W / 2 + 0.8, 2.5, 0.2], [-W / 2 + 1.5, 3.1, 0.8], [W / 2 - 0.8, 2.2, -0.4], [W / 2 - 1.4, 2.9, 0.1], [2.8, 1.6, 0.5]]) d.basketOf('fish', x, 0, z, a);
  for (const [x, z] of [[W / 2 - 0.6, back + 0.7], [W / 2 - 1.35, back + 0.6], [-W / 2 + 0.6, back + 0.7]]) d.barrel(x, z);
  for (const [x, z, s] of [[-W / 2 + 0.7, 1.2, 0.6], [W / 2 - 0.65, 1.0, 0.6], [-2.6, back + 0.6, 0.7]]) d.crate(x, z, s, 0, 0.1, true); k.prop('creel', -W / 2 + 2.4, 0, 3.6, 0.6); k.prop('creel', 3.4, 0, 2.6, 1.6); k.prop('bucket', 1.6, 0, 0.4, 1); k.prop('tub', -1.9, 0, 0.7, 0.3);
  d.net((a, b) => [-W / 2 + 0.12 + 0.3 * b, 3.6 - b * 1.9 + Math.sin(a * 8) * 0.08, 0.2 + (a - 0.5) * 2.4], 2.4, 2, 9); d.coil(-W / 2 + 0.6, 0, 3.6, 0.28, 5);
  k.at(W / 2 - 2.0, D / 2 - 1.4, 0, () => { const y = d.table(1.6, 0.75); d.desk(1.5, 0.7, y); }); r.keeper(W / 2 - 2, D / 2 - 2.3, 0);
  on(r, 's', -W * 0.28, () => framed(r, 'board', 2.6, 1.25, 0, 2.0));
}
/** Slipway smithies and the foundry. */
function smithy(r: Room, foundry: boolean) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'harbour' }, haze: 1.1, lampsByDay: 1 });
  shell(r, { h: 4.3, ridge: 6.6, wall: 'brick', wallLook: { tint: foundry ? '#9a8a7c' : '#b3a494' }, floor: foundry ? 'flags' : 'boards', floorLook: { tint: '#8d8378' }, ceiling: 'open', doorW: 2.2, doorH: 3.0, skirting: false, skylights: foundry ? [[-W * 0.22, 0.6, 1.6, 2.2]] : [], windows: { w: { at: along(2, D / 2 - 0.8), s: { w: 1.9, y0: 1.3, y1: 3.5, arch: 0.8, cols: 6, rows: 5, iron: true, sill: false } } } });
  k.at(0, back, 0, () => d.hearth(foundry ? 3.4 : 2.7, 4.6, true)); r.station('forge', 0, back + 1.55, 'the forge');
  // The bellows, the hood, the anvil on its stump, and hot iron waiting.
  k.at(foundry ? 2.35 : 1.95, back + 0.75, 0.5, () => { k.sheet('leather', 14, 6, (a, b) => { const f = a * Math.PI * 2, q = 0.34 * (1 - 0.0 * b); return [Math.cos(f) * q, 0.75 + b * 0.42 + Math.sin(f * 1) * 0.0, Math.sin(f) * q * 1.4 + 0.0 + (b - 0.5) * 0.02]; }, { tint: '#c8b8a8', solid: false }, [2, 0.4], true); for (const y of [0.74, 0.96, 1.18]) k.lathe('joinery', [[0, 0], [0.36, 0], [0.36, 0.035], [0, 0.035]], 0, y, 0, OAK, 18); k.beam('joinery', [0, 1.2, 0], [0.2, 1.75, 1.1], 0.05, 0.05, OAK, 0.002); for (const s of [-1, 1]) k.box('joinery', 0.08, 0.75, 0.08, s * 0.28, 0.37, 0, OAK); });
  k.lathe('joinery', [[0, 0], [0.33, 0], [0.31, 0.1], [0.29, 0.58], [0, 0.58]], 0, 0, back + 2.6, { tint: '#a8947c' }, 14); r.solid(0.7, 1.0, 0.7, 0, 0.5, back + 2.6);
  anvil(r, 0, 0.58, back + 2.6);
  k.prop('hammer', 0.1, 0.875, back + 2.6, 0.8);
  k.prop('tub', right - 1.4, 0, back + 1.5, 0); k.cyl('plain', 0.24, 0.01, right - 1.4, 0.3, back + 1.5, { tint: '#10181a', rough: 0.05 }, 18); d.barrel(right - 0.6, back + 0.7);
  d.barrel(right - 0.6, back + 2.3, 0, 0.95);
  on(r, 'w', 0, () => d.shelves(1.5, 2.2, 0.42, 4, (y, w, i, c) => d.stock(i % 2 ? 'tools' : 'boxes', y, w, c, 0.4)));
  on(r, 'n', left + W * 0.16, () => { rack(r, 2.6, ['sabre', 'axe', 'estoc', 'mace', 'warHammer'], 1.9); }); on(r, 'n', right - W * 0.14, () => tongs(r));
  k.at(left + W * 0.27, D * 0.18, 0.05, () => { const y = d.table(2.4, 0.85, { turned: false, h: 0.88 }); k.prop('vice', -0.9, y, 0.2, 0.3); k.prop('plane', 0.2, y, 0.05, 0.5); k.prop('hammer', 0.6, y, 0.1, 1.2); k.prop('shield', 0.2, y + 0.02, -0.12, 0, { s: 0.5, rx: -Math.PI / 2 }); for (let i = 0; i < 6; i++) k.cyl('plain', 0.012, 0.7, -0.35 + i * 0.03, y + 0.012, -0.2, { ...IRON, metal: 0.8 }, 6, Math.PI / 2, 1.4 + i * 0.03); });
  // Runestone.
  k.at(right - 0.55, back + 3.6, -Math.PI / 2, () => runestone(r)); r.station('runestone', right - 1.5, back + 3.6, 'the runestone');
  if (foundry) {
    // The crucible on its chain, a mould of sand glowing under it, cannon waiting.
    const cx = W * 0.22, cz = 1.4;
    k.lathe('plain', [[0, 0], [0.3, 0], [0.4, 0.12], [0.44, 0.62], [0.5, 0.68], [0.42, 0.68], [0.36, 0.52], [0, 0.5]], cx, 1.35, cz, { tint: '#3a322c', rough: 0.8 }, 20); k.cyl('plain', 0.36, 0.02, cx, 1.88, cz, { tint: '#ff7a1c', glow: 9, solid: false }, 18); k.flame(cx, 2.0, cz, 0.9, 3); k.lamp(cx, 2.15, cz, 18, '#ff7a28', 0.3);
    for (const s of [-1, 1]) k.cord('plain', [[cx + s * 0.48, 1.95, cz], [cx + s * 0.4, 2.7, cz], [cx, 3.1, cz]], 0.022, IRON, 6); k.cord('plain', [[cx, 3.1, cz], [cx, 4.4, cz]], 0.02, IRON, 6);
    k.box('boards', 1.7, 0.42, 1.1, cx, 0.21, cz, { tint: '#8a7866' }); k.box('plain', 1.5, 0.03, 0.9, cx, 0.42, cz, { tint: '#4a3c2e' }); k.cyl('plain', 0.12, 0.012, cx, 0.442, cz, { tint: '#ff6a14', glow: 7, solid: false }, 14); r.solid(1.7, 0.9, 1.1, cx, 0.45, cz);
    k.prop('cannon', right - 1.6, 0, D / 2 - 1.7, -0.5, { s: 0.9 }); r.solid(1.4, 0.9, 1.0, right - 1.6, 0.45, D / 2 - 1.7);
  } else {
    // The shipwrights' side: a frame of ribs on the stocks, planks steaming, shavings everywhere.
    const cx = W * 0.2, cz = 1.2;
    k.at(cx, cz, 0.05, () => { k.beam('joinery', [-2.0, 0.35, 0], [2.0, 0.35, 0], 0.16, 0.2, { tint: '#d9c0a0' }); for (let i = 0; i < 7; i++) { const x = -1.7 + i * 0.56, q = 0.72 - Math.abs(i - 3) * 0.1, pts: V3[] = []; for (let j = 0; j <= 12; j++) { const a = (j / 12) * Math.PI; pts.push([x, 0.42 + 0.95 - Math.sin(a) * 0.95, Math.cos(a) * q]); } k.cord('joinery', pts, 0.045, { tint: '#e2caa8' }, 6); } for (const s of [-1, 1]) for (const [y, q] of [[0.75, 0.6], [1.05, 0.7]]) k.beam('joinery', [-1.75, y, s * (q - 0.2)], [1.75, y, s * (q - 0.2)], 0.03, 0.17, { tint: '#ecd6b4' }, 0.002); for (const x of [-1.2, 1.2]) k.box('joinery', 0.2, 0.28, 0.9, x, 0.14, 0, OAK); }); r.solid(4, 1.3, 1.3, cx, 0.65, cz);
    d.litter(W * 0.7, D * 0.6, 'shavings', 34);
    ship(r, left + W * 0.27, 0.9, D * 0.18 - 0.2, 0.2, 0.6);
  }
  for (let i = 0; i < 6; i++) k.beam('joinery', [left + 0.4 + (i % 3) * 0.14, 0.1 + (i >> 1) * 0.12, D / 2 - 0.4], [left + 0.5 + (i % 3) * 0.14, 0.1 + (i >> 1) * 0.12, D / 2 - 3.2], 0.12, 0.08, { tint: '#d9c4a4' }, 0.004);
  d.crate(right - 0.7, D / 2 - 0.7, 0.6); d.coil(left + 1.3, 0, D / 2 - 0.7); d.lantern(-W * 0.2, 2.8, 0.8, 4.3, 6); d.lantern(W * 0.3, 2.9, 2.6, 4.3, 5);
  d.litter(W, D, 'dirt', 160);
  r.inspect(left + 1, 0.3, 'Inspect the forge', 'An anvil, quench barrel and unfinished blades make it clear this forge is a workplace, not a showroom.');
  r.keeper(0.95, back + 2.7, -Math.PI / 2);
}
export function anvil(r: Room, x: number, y: number, z: number) {
  const { k } = r, L: Look = { tint: '#4a4d52', metal: 0.95, rough: 0.32 };
  k.at(x, z, 0, () => { k.box('plain', 0.3, 0.06, 0.24, 0, 0.03, 0, L); k.box('plain', 0.17, 0.13, 0.14, 0, 0.12, 0, L); k.box('plain', 0.46, 0.1, 0.17, 0.03, 0.235, 0, { ...L, edge: 0.012 }); k.lathe('plain', [[0.075, 0], [0.06, 0.12], [0.02, 0.26], [0, 0.28]], -0.19, 0.24, 0, L, 12, 0, 0, Math.PI / 2); }, y);
}
function tongs(r: Room) {
  const { k } = r;
  k.box('joinery', 1.7, 0.09, 0.04, 0, 2.05, 0.03, OAK);
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.28, l = 0.55 + (i % 3) * 0.14; for (const s of [-1, 1]) k.cord('plain', [[x + s * 0.035, 2.05, 0.08], [x + s * 0.02, 2.05 - l * 0.7, 0.08], [x - s * 0.03, 2.05 - l * 0.8, 0.08], [x + s * 0.01, 2.05 - l, 0.08]], 0.008, IRON, 5); }
}
/** A waist-high stone with cold light in its cuts. */
export function runestone(r: Room) {
  const { k } = r;
  k.box('flags', 0.72, 1.2, 0.3, 0, 0.6, 0, { tint: '#8a9098', edge: 0.05 }, 0, 0, 0.04); r.solid(0, 0, 0, 0, 0, 0);
  for (let i = 0; i < 5; i++) { const y = 0.36 + i * 0.17, w = 0.1 + (i % 2) * 0.14; k.box('plain', w, 0.022, 0.012, (i % 2 ? 0.08 : -0.1), y, 0.156, { tint: '#5ab4ff', glow: 7, edge: 0, solid: false }, 0, 0, (i - 1.5) * 0.45); }
  k.lamp(0, 0.75, 0.42, 1.6, '#4aa8ff', 0.2); k.flame(0, 0.72, 0.2, 0.42, 4);
  const p = k.here(0, 0, 0); r.solid(0.5, 1.2, 0.5, p.x, 0.6, p.z);
}
/** The sail loft: a floor of canvas under a long roof, the light from both ends. */
function sailLoft(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'harbour', n: 'harbour' }, haze: 1.5, mirror: 0.28, lampsByDay: 0.35 });
  shell(r, { h: 3.0, ridge: 5.6, wall: 'boards', wallLook: { tint: '#c9b79c' }, floor: 'waxed', ceiling: 'open', windows: { w: { at: along(3, D / 2 - 0.6), s: { ...CASE, w: 1.7, y0: 0.9, y1: 2.6, cols: 5, rows: 4 } }, n: { at: [0], s: { w: 3.2, y0: 1.1, y1: 2.8, cols: 8, rows: 4, sill: false } } } });
  k.at(0, 0, 0, () => { const L = Math.max(3, W - 5), y = d.table(L, 2.7, { turned: false }); k.sheet('linen', 30, 16, (a, b) => { const x = (a - 0.5) * (L + 0.5), z = (b - 0.5) * 3.5, over = Math.max(0, Math.abs(z) - 1.36), end = Math.max(0, Math.abs(x) - L / 2); return [Math.sign(x) * Math.min(Math.abs(x), L / 2 + 0.02 + end * 0.1), y + 0.012 + 0.018 * Math.max(0, Math.sin(a * 17 + b * 4) * Math.sin(b * 9 + a * 6)) - over * 1.5 - end * 1.4, Math.sign(z) * Math.min(Math.abs(z), 1.38 + over * 0.12)]; }, { tint: '#e6dcc2', solid: false }, [L, 3.5], true);
    k.swag('plain', [-L / 2, y + 0.05, -1.0], [L / 2, y + 0.05, 0.9], 0, 0.012, { tint: '#7e2620', solid: false }); k.prop('compass', -0.8, y + 0.03, 0.4, 0.3); d.scroll(0.6, y + 0.03, -0.5, 0.7, 0.4, 0.03); d.stack(1.4, y + 0.03, 0.7, 3); d.candles(-1.6, y + 0.03, -0.7, 3); });
  // A finished sail slung from the ridge, spars in the trusses, bolts of canvas.
  k.sheet('linen', 18, 16, (a, b) => [right - 2.4 + Math.sin(b * Math.PI) * 0.25 - a * 0.1, 5.0 - b * 3.6 - (1 - a) * 0.2, back + 0.6 + a * 4.6 * (0.35 + 0.65 * b)], { tint: '#ddd0b0', solid: false }, [4.6, 3.8]);
  k.cord('plain', [[right - 2.4, 5.05, back + 0.3], [right - 2.4, 4.85, back + 2.5]], 0.03, { tint: '#b89a68' }, 6);
  for (let i = 0; i < 3; i++) k.lathe('joinery', [[0, 0], [0.05, 0], [0.09, 3], [0.05, 6], [0, 6]], left + 1.1 + i * 0.24, 3.3, D / 2 - 0.8, { tint: '#d9b98a' }, 10, -Math.PI / 2);
  shelfUnit(r, 'e', back + 3.4 + 1.2, 3.2, 2.4, ['cloth', 'cloth', 'boxes', 'cloth', 'odds'], 0.5);
  for (let i = 0; i < 6; i++) k.cyl('linen', 0.13, 1.9, right - 0.5 - (i % 2) * 0.27, 0.95, D / 2 - 0.6 - (i >> 1) * 0.3, { tint: ['#e6dcc2', '#c9b78a', '#8c4524'][i % 3] }, 14, (k.rnd() - 0.5) * 0.06, 0, (k.rnd() - 0.5) * 0.06);
  for (const [x, z] of [[left + 0.6, back + 0.7], [left + 0.7, back + 1.5]]) d.coil(x, 0, z, 0.3, 6);
  d.coil(left + 0.6, 0, D / 2 - 0.7, 0.26, 4); d.stool(-W * 0.2, 2.1); d.stool(1.2, 1.95); d.stool(0.4, -2.0); d.basketOf('bread', -W * 0.3, 0, 2.0, 0.4);
  on(r, 's', -2.7, () => { k.box('joinery', 1.7, 0.1, 0.04, 0, 1.9, 0.03, OAK); for (let i = 0; i < 6; i++) d.coat; for (let i = 0; i < 5; i++) { const pts: V3[] = []; for (let j = 0; j <= 14; j++) { const a = (j / 14) * 6.283; pts.push([-0.65 + i * 0.32 + Math.cos(a) * 0.12, 1.66 + Math.sin(a) * 0.22, 0.08]); } k.cord('plain', pts, 0.016, { tint: '#c4a878' }, 5); } });
  d.lantern(-1.6, 2.7, 0, 3.0, 5); d.lantern(1.8, 2.7, 0.4, 3.0, 5);
  r.keeper(-W * 0.18, -2.1, 0);
  r.inspect(0, 1.4, 'Inspect the cutting pattern', 'A cutter’s mainsail, annotated with repair patches and measurements in three different hands.');
}
function expedition(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'roofs', n: 'roofs' }, haze: 1.2, lampsByDay: 0.6 });
  shell(r, { h: 3.7, wall: 'limewash', wallLook: { tint: '#e2cda8' }, floor: 'waxed', panel: 1.0, panelLook: { tint: '#7f8a92' }, windows: { w: { at: along(2, D / 2 - 0.7), s: { ...CASE, w: 1.5, y1: 2.7, cols: 4, rows: 4, curtain: CLOTH.indigo } }, n: { at: [2.6], s: { ...CASE, w: 1.4, y1: 2.7, cols: 4, rows: 4 } } } });
  k.at(0, back + 2, 0, () => { const y = d.table(2.7, 1.35); d.desk(2.6, 1.3, y, true); k.prop('compass', 0.75, y, 0.4); });
  on(r, 'n', -1.3, () => framed(r, 'chart', 2.2, 1.55, 0, 2.15)); r.keeper(0, back + 3.2, Math.PI);
  on(r, 'e', 0.3, () => d.hearth(1.9, 3.7));
  // Everything for the crossing, in rows, tagged twice.
  for (let i = 0; i < 3; i++) d.crate(left + 0.75, 1.0 + i * 1.05, 0.72 - i * 0.05, 0, 0.06 * i, i === 1); d.crate(left + 0.72, 1.05, 0.5, 0.72, 0.3, false, false);
  for (let i = 0; i < 3; i++) d.sack(right - 0.6 - (i % 2) * 0.5, 0, D / 2 - 0.7 - (i >> 1) * 0.55, 1.2); d.coil(right - 1.9, 0, D / 2 - 0.7, 0.3, 6); d.coil(right - 1.95, 0.28, D / 2 - 0.72, 0.26, 4);
  for (let i = 0; i < 4; i++) k.prop(i % 2 ? 'lanternDrop' : 'lanternWood', left + 1.5 + i * 0.36, 0, 3.9 + (i % 2) * 0.1, i);
  shelfUnit(r, 'w', back + 1.3, 2.2, 2.3, ['boxes', 'jars', 'cloth', 'bottles', 'odds']); on(r, 'n', right - 1.0, () => d.pegs(1.5, 1.9)); on(r, 'n', right - 1.0, () => { for (let i = 0; i < 3; i++) k.prop('axe', -0.4 + i * 0.4, 0.2, 0.14, 0, { rz: 0.08 }); });
  on(r, 's', -3.4, () => { k.prop('ladder', 0, 0, 0.3, 0, { rx: -0.12 }); }); d.rug(0, 1.0, 2.4, 3.0, 0, 1); d.wheel(0, 2.7, 0.6, 3.7, 0.75, 9, 12);
  r.inspect(0, back + 2.7, 'Read Bruni’s packing list', 'Lanterns tested. Rope inspected. Food for the crossing and seven days beyond it. Every box carries a second signature.');
}

// ---- shops --------------------------------------------------------------------------------------------------------
interface ShopStyle { wall?: 'limewash' | 'brick' | 'boards'; tint: string; floor?: 'waxed' | 'checker' | 'flags' | 'parquet'; back: string[]; west: string[]; east: string[]; view?: 'harbour' | 'roofs' | 'street'; curtain?: string; counter: (r: Room, y: number, len: number) => void; more: (r: Room) => void; mirror?: number; wheel?: boolean }
function shop(r: Room, o: ShopStyle) {
  const { k, d, W, D } = r, back = -D / 2, cz = back + D * 0.42, len = Math.min(W - 2.4, 5.2), H = 3.7;
  Object.assign(r.look, { sunFrom: 'w', views: { w: o.view ?? 'street', s: 'street' }, haze: 1.2, mirror: o.mirror ?? 0, lampsByDay: 0.5 });
  shell(r, { h: H, wall: o.wall ?? 'limewash', floor: o.floor ?? 'waxed', panel: o.wall === 'brick' ? 0 : 0.95, panelLook: { tint: o.tint }, windows: { w: { at: along(D > 9 ? 2 : 1, D / 2 - 1, 0.9), s: { ...CASE, w: 1.6, y1: 2.75, cols: 4, rows: 4, curtain: o.curtain } }, s: { at: [-(W / 4 + 0.55), W / 4 + 0.55], s: { w: Math.min(1.9, W / 2 - 1.4), y0: 0.8, y1: 2.7, cols: 5, rows: 4 } } } });
  k.at(0, cz, 0, () => { const y = d.counter(len, { tint: o.tint }); o.counter(r, y, len); });
  r.keeper(0, cz - 0.95, 0);
  on(r, 'n', 0, () => d.shelves(Math.min(W - 1.2, 5.6), 3.0, 0.4, o.back.length, (y, w, i, c) => d.stock(o.back[i], y, w, c, 0.38), { tint: o.tint, crown: true }));
  shelfUnit(r, 'e', back + D * 0.34, Math.min(2.6, D * 0.3), 2.5, o.east); shelfUnit(r, 'w', back + D * 0.2, Math.min(1.9, D * 0.24), 2.5, o.west);
  d.rug(0, D * 0.24, 2.3, 1.7, 0, Math.floor(k.rnd() * 4));
  if (o.wheel !== false) d.wheel(0, 2.72, cz + 0.8, H, 0.62, 8, 11); d.lantern(W * 0.3, 2.3, back + 1.4, H, 4);
  o.more(r);
}
function apothecary(r: Room) {
  const { W, D } = r, back = -D / 2, right = W / 2, left = -W / 2;
  shop(r, { wall: 'limewash', tint: '#5f7264', floor: 'checker', mirror: 0.6, back: ['boxes', 'jars', 'jars', 'bottles', 'jars', 'bottles', 'jars'], west: ['books', 'jars', 'bottles', 'jars', 'bottles'], east: ['boxes', 'bottles', 'jars', 'bottles', 'jars'], view: 'roofs', curtain: CLOTH.olive,
    counter: ({ k, d }, y, len) => { d.scales(-len * 0.3, y, 0, 0.2); k.prop('goblet', -len * 0.12, y, 0.05); d.jar(0.2, y, -0.1, 1.3); d.jar(0.45, y, 0, 1.1); d.openBook(len * 0.26, y, 0.02, 0.1); d.candles(len * 0.42, y, -0.05, 4); for (let i = 0; i < 5; i++) d.bottle(-0.1 + i * 0.09, y, 0.18, 0.7); },
    more: ({ k, d }) => {
      // The still on the work table: copper, glass, a lamp under it, herbs drying over.
      const tx = right - 1.9, tz = D * 0.2;
      k.at(tx, tz, -Math.PI / 2, () => {
        const y = d.table(2.6, 0.95, { turned: false }), C: Look = { tint: '#c8703a', metal: 1, rough: 0.24 };
        k.lathe('plain', [[0, 0], [0.13, 0.02], [0.17, 0.12], [0.13, 0.24], [0.05, 0.3], [0.045, 0.42], [0.07, 0.48], [0, 0.52]], -0.7, y + 0.16, 0, C, 20); k.cord('plain', [[-0.7, y + 0.66, 0], [-0.5, y + 0.74, 0], [-0.25, y + 0.6, 0], [-0.05, y + 0.3, 0]], 0.02, C, 8); for (let i = 0; i < 3; i++) { const a = i * 2.09; k.cyl('plain', 0.008, 0.18, -0.7 + Math.cos(a) * 0.12, y + 0.09, Math.sin(a) * 0.12, IRON, 5); } k.flame(-0.7, y + 0.07, 0, 0.09, 4); k.lamp(-0.7, y + 0.1, 0.2, 1.2, '#7fd0c0', 0.05);
        k.lathe('plain', [[0, 0], [0.09, 0.01], [0.11, 0.08], [0.05, 0.17], [0.03, 0.26], [0.04, 0.27]], 0, y, 0, { tint: '#8fd0a0', rough: 0.05, glow: 0.15, solid: false }, 16); k.lathe('plain', [[0, 0], [0.075, 0], [0.09, 0.07], [0.085, 0.09], [0.06, 0.03], [0, 0.03]], 0.4, y, 0.1, BRASS, 14); k.cyl('plain', 0.014, 0.17, 0.42, y + 0.1, 0.1, BRASS, 8, 0.4); d.openBook(0.85, y, 0.05, -0.1); for (let i = 0; i < 6; i++) d.bottle(0.2 + i * 0.1, y, -0.3, 0.8); d.candle(1.15, y, -0.2, true, 1.2);
      });
      for (let i = 0; i < 9; i++) { const x = tx - 0.9 + (i % 3) * 0.6, z = tz - 1.1 + i * 0.26; k.cord('plain', [[x, 3.5, z], [x, 2.85, z]], 0.005, { tint: '#8a6a3c', solid: false }, 3); for (let j = 0; j < 14; j++) d.leaf(x + (k.rnd() - 0.5) * 0.14, 2.6 + k.rnd() * 0.32, z + (k.rnd() - 0.5) * 0.14, 0.05); }
      k.prop('plant', left + 0.8, 0, D / 2 - 1, 0.4); k.prop('fern', left + 0.8, 0, 1.2, 0.4); for (let i = 0; i < 3; i++) d.pot(left + 0.5, 0, 2.3 + i * 0.45, 1.3); d.sack(right - 0.6, 0, D / 2 - 0.8, 1.1); d.basketOf('onions', right - 1.2, 0, D / 2 - 0.8, 0.3);
    } });
  r.station('alchemy', 1.1, back + 1.6, 'the apothecary’s table');
  r.inspect(0, back + 1.0, 'Inspect the apothecary table', 'Dried herbs, crushed roots and colored tinctures cover the workbench. A little brass mortar is still warm.');
}
function chandlery(r: Room, o: { charts?: boolean; rings?: boolean; oysters?: boolean }) {
  const { W, D } = r, left = -W / 2, right = W / 2;
  shop(r, { tint: o.rings ? '#5a4468' : o.oysters ? '#6d8a8a' : '#6a7a84', floor: o.oysters ? 'flags' : 'waxed', wall: o.oysters ? 'brick' : o.rings ? 'limewash' : 'limewash', view: 'harbour', mirror: o.oysters ? 0.6 : 0.3, curtain: o.rings ? CLOTH.plum : undefined,
    back: o.charts || o.rings ? ['scrolls', 'scrolls', 'books', 'scrolls', 'boxes', 'odds'] : o.oysters ? ['boxes', 'plates', 'bottles', 'bottles', 'jars'] : ['cloth', 'boxes', 'jars', 'tools', 'boxes', 'odds'],
    west: o.oysters ? ['jars', 'plates', 'jars', 'bottles'] : ['tools', 'boxes', 'scrolls', 'odds'], east: o.charts || o.rings ? ['books', 'scrolls', 'odds', 'boxes'] : ['boxes', 'cloth', 'jars', 'tools'],
    counter: ({ k, d }, y, len) => {
      if (o.rings) {
        // A velvet tray of rings under a lens, a jeweller's scale.
        k.box('linen', 0.62, 0.03, 0.4, 0, y + 0.015, 0.02, { tint: '#2a1840', edge: 0.008 }); for (let i = 0; i < 15; i++) { const x = -0.24 + (i % 5) * 0.12, z = -0.1 + Math.floor(i / 5) * 0.12, pts: V3[] = []; for (let j = 0; j <= 10; j++) { const a = (j / 10) * 6.283; pts.push([x + Math.cos(a) * 0.014, y + 0.044 + Math.sin(a) * 0.014, z]); } k.cord('plain', pts, 0.0035, i % 3 ? BRASS : STEEL, 4); if (i % 2) k.lathe('plain', [[0, -0.006], [0.007, 0], [0, 0.007]], x, y + 0.063, z, { tint: k.pick(['#ff3a4a', '#3a8aff', '#3aff9a']), rough: 0.05, glow: 0.4, solid: false }, 6); }
      }
      if (o.charts || o.rings) { d.paper('chart', 0.9, 0.63, -len * 0.28, y, 0, 0.1); k.prop('compass', -len * 0.3, y, 0.05, 0.5); }
      if (o.oysters) for (let i = 0; i < 16; i++) k.lathe('plain', [[0, 0], [0.04, 0.008], [0.055, 0.022], [0.045, 0.016], [0, 0.012]], -len * 0.3 + (k.rnd() - 0.5) * 0.5, y + 0.02 + (i % 3) * 0.012, (k.rnd() - 0.5) * 0.3, { tint: i % 2 ? '#9a9a90' : '#d6d8d0', rough: 0.3, solid: false }, 9, 0.2, k.rnd() * 6);
      d.scales(len * 0.2, y, 0, 0.1); d.candles(len * 0.42, y, 0, 3); d.openBook(len * 0.32, y, 0.02, 0.2, 0.8); d.ink(len * 0.1, y, -0.1);
    },
    more: ({ k, d }) => {
      ship(r, 0.8, 2.35, D * 0.18, 0.5, 1, 3.6);
      if (o.oysters) { for (const [x, z] of [[left + 0.6, 0.4], [left + 0.65, 1.2], [right - 0.6, 1.6]]) d.barrel(x, z, 0, 0.9); d.basketOf('fish', right - 1.3, 0, D / 2 - 0.8); k.prop('tub', right - 0.6, 0, D / 2 - 0.7); }
      else { d.coil(left + 0.6, 0, 1.4, 0.3, 6); d.coil(left + 0.65, 0, 2.2, 0.26, 4); d.barrel(right - 0.5, D / 2 - 0.6); for (let i = 0; i < 4; i++) k.prop(i % 2 ? 'lanternDrop' : 'lanternWood', right - 0.5, 1.9, 1.1 + i * 0.4, i, { s: 0.8 }); k.box('joinery', 0.06, 0.06, 1.9, right - 0.5, 2.28, 1.7, OAK); }
      if (o.charts || o.rings) { d.globe(left + 1.0, 0.95, D / 2 - 1.1, 0.3); on(r, 'e', D * 0.2, () => framed(r, 'chart', 1.6, 1.12, 0, 2.0)); d.telescope(right - 1.1, D / 2 - 1.3, 2.4); }
      d.crate(right - 1.2, D / 2 - 0.55, 0.5, 0, 0.3); d.net((a, b) => [right - 0.12 - b * 0.4, 3.3 - b * 0.8 - Math.sin(a * 6) * 0.06, -0.4 + a * 1.6], 1.6, 1, 5);
    } });
}
function armoury(r: Room) {
  const { W, D } = r, left = -W / 2, right = W / 2;
  shop(r, { wall: 'brick', tint: '#7a6a5a', floor: 'flags', view: 'roofs', back: ['boxes', 'cloth', 'boxes', 'tools', 'boxes'], west: ['boxes', 'cloth', 'tools', 'boxes'], east: ['boxes', 'tools', 'cloth', 'boxes'], counter: ({ k, d }, y, len) => { k.prop('sabre', -len * 0.2, y + 0.04, 0, 0, { rx: -Math.PI / 2 }); d.openBook(len * 0.3, y, 0, 0.1); d.candles(len * 0.44, y, 0, 3); k.prop('vice', -len * 0.44, y, 0.05); k.prop('hammer', 0.3, y, 0.1, 1); },
    more: ({ k, d }) => {
      on(r, 'e', D * 0.24, () => rack(r, 3.4, ['shield', 'estoc', 'axe', 'shield', 'warHammer', 'mace'], 1.75)); on(r, 'w', -D * 0.02, () => void 0);
      for (const x of [left + 1.3, left + 2.4]) { k.at(x, D / 2 - 1.3, 2.6, () => armour(r)); } dummy(r, right - 1.4, D / 2 - 1.5); d.barrel(left + 0.6, 0.4); k.at(left + 0.6, 0.4, 0, () => { for (let i = 0; i < 5; i++) k.prop('estoc', (k.rnd() - 0.5) * 0.25, 0.3, (k.rnd() - 0.5) * 0.25, k.rnd() * 6, { rz: (k.rnd() - 0.5) * 0.24 }); });
      k.at(right - 1.0, back2(D) + 0.7, 0, () => { k.prop('chest', 0, 0, 0, -0.2); }); d.litter(W, D, 'straw', 18);
    } });
}
const back2 = (D: number) => -D / 2;
/** A cadet's half-armour on its stand. */
function armour(r: Room) {
  const { k } = r, S: Look = { ...STEEL, rough: 0.24 };
  k.cyl('joinery', 0.03, 1.5, 0, 0.75, 0, OAK, 7); for (const a of [0, 1.57]) k.box('joinery', 0.6, 0.06, 0.08, 0, 0.03, 0, OAK, 0, a);
  k.at(0, 0, 0, () => { k.lathe('plain', [[0.13, 0], [0.155, 0.08], [0.15, 0.2], [0.2, 0.4], [0.19, 0.5], [0.09, 0.57], [0.07, 0.58]], 0, 0.95, 0, S, 20); k.lathe('plain', [[0.24, -0.26], [0.2, -0.14], [0.14, 0.02]], 0, 0.95, 0, S, 20); for (const s of [-1, 1]) k.lathe('plain', [[0.12, 0], [0.11, 0.06], [0.06, 0.12], [0, 0.135]], s * 0.23, 1.33, 0, S, 14, 0, 0, -s * 0.5); k.lathe('plain', [[0.13, 0], [0.12, 0.1], [0.115, 0.2], [0.07, 0.29], [0, 0.32]], 0, 1.6, 0, S, 18); k.box('plain', 0.2, 0.02, 0.02, 0, 1.72, 0.115, { tint: '#0a0a0a' }); });
  const p = k.here(0, 0, 0); r.solid(0.5, 1.9, 0.5, p.x, 0.95, p.z);
}

// ---- homes --------------------------------------------------------------------------------------------------------------
type HomeKind = 'merchant' | 'lodging' | 'keeper' | 'scholar' | 'goldsmith' | 'cloth' | 'captain' | 'court';
/** Houses: one plan turned and dressed for who lives there. */
function home(r: Room, kind: HomeKind) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2, H = 3.3, rich = kind === 'merchant' || kind === 'goldsmith' || kind === 'court' || kind === 'scholar', c = { merchant: CLOTH.madder, lodging: CLOTH.olive, keeper: CLOTH.indigo, scholar: CLOTH.plum, goldsmith: CLOTH.ochre, cloth: CLOTH.teal, captain: CLOTH.indigo, court: CLOTH.madder }[kind];
  Object.assign(r.look, { sunFrom: 'w', views: { w: kind === 'keeper' || kind === 'captain' ? 'harbour' : rich ? 'roofs' : 'street', s: 'street' }, haze: 1.15, mirror: rich ? 0.4 : 0, lampsByDay: 0.55 });
  shell(r, { h: H, wall: rich ? 'limewash' : 'limewash', wallLook: { tint: rich ? '#eadfca' : '#f0e4d0' }, floor: rich ? 'parquet' : 'waxed', floorLook: rich ? { rough: 1.6 } : {}, panel: rich ? 0.95 : 0, panelLook: { tint: kind === 'court' ? '#7d6f60' : '#8d8672' }, windows: { w: { at: along(D > 7.5 ? 2 : 1, D / 2 - 0.4), s: { ...CASE, w: 1.35, y1: 2.5, cols: 4, rows: 4, curtain: c, ivy: 0.55 } }, s: { at: [-(W / 4 + 0.45), W / 4 + 0.45], s: { ...CASE, w: 1.15, y1: 2.4, cols: 3, rows: 4 } } } });
  k.at(0.2, back, 0, () => { const m = d.hearth(1.95, H); if (rich) { k.prop('mantelClock', 0, m, 0.75, 0); for (const s of [-1, 1]) d.candelabrum(s * 0.62, m, 0.75, 1, 0, 1); d.painting(0, 2.55, false, 0.9); } else { d.jar(-0.6, m, 0.74); d.jar(-0.42, m, 0.76, 0.8); d.candle(0.1, m, 0.74, true, 0.9); k.prop('shell', 0.5, m, 0.75, 0.4, { s: 0.6 }); k.prop('pan', 0, 2.2, 0.68, 0, { rx: Math.PI / 2, s: 0.8 }); } k.prop('stewpot', 0.05, 0.6, 0.4, 0, { s: 0.7 }); });
  d.rug(0.1, 0.15, Math.min(3, W - 3), Math.min(2.2, D - 3), 0, { merchant: 0, lodging: 3, keeper: 1, scholar: 2, goldsmith: 0, cloth: 3, captain: 1, court: 2 }[kind]);
  k.prop(rich ? 'tubChair' : 'rocker', 1.0, 0, back + 2.1, -2.6 + 0.4); k.prop('stool', -0.6, 0, back + 1.9, 0.4);
  // The table in the window.
  k.at(left + 1.25, 0.1, Math.PI / 2, () => { const y = d.table(1.5, 0.85); d.laid(1.4, 0.8, y, 0.9); k.prop('delft', 0.4, y, -0.1, 0.4); k.prop('pears', -0.3, y, 0.1, 0.3); }); k.prop('chair', left + 2.15, 0, 0.35, -1.6); k.prop('chair', left + 2.1, 0, -0.35, -1.3); r.seat(left + 2.1, 0.2, -Math.PI / 2);
  // The bed in its corner with a chest at the foot.
  k.at(right - 0.75, back + 1.25, 0, () => d.bed(c)); k.prop('chest', right - 0.75, 0, back + 2.65, 0, { s: 0.85 }); r.solid(0.9, 0.5, 0.5, right - 0.75, 0.25, back + 2.65);
  k.at(right - 1.65, back + 0.4, 0, () => { k.prop('tabouret', 0, 0, 0, 0, { s: 0.75 }); d.candle(0.05, 0.47, 0, true, 1.2); d.stack(-0.08, 0.47, 0.03, 2); });
  on(r, 'e', D / 2 - 1.6, () => { if (rich) { k.prop('cupboard', 0, 0, 0.3, 0, { tint: '#7d6a50' }); r.solid(1.2, 2.0, 0.6, right - 0.35, 1, D / 2 - 1.6, Math.PI / 2); } else d.shelves(1.7, 2.1, 0.36, 5, (y, w, i, cl) => d.stock(['boxes', 'plates', 'jars', 'mugs', 'odds'][i], y, w, cl, 0.34)); });
  on(r, 'w', back + 1.0, () => d.shelves(1.3, rich ? 2.5 : 1.9, 0.32, rich ? 6 : 4, (y, w, i, cl) => d.stock(kind === 'scholar' || kind === 'court' ? 'books' : ['books', 'jars', 'odds', 'plates', 'books', 'odds'][i], y, w, cl, 0.3)));
  if (kind === 'goldsmith') k.at(right - 1.2, 1.0, -Math.PI / 2, () => { const y = d.table(1.3, 0.6); d.scales(0, y, 0); k.prop('strongbox', -0.4, y, 0, 0, { s: 0.5 }); d.candle(0.45, y, 0, true, 1.6); });
  if (kind === 'cloth') { for (let i = 0; i < 5; i++) k.cyl('linen', 0.1, 1.4, right - 0.4 - (i % 2) * 0.22, 0.7, 0.4 + (i >> 1) * 0.24, { tint: Object.values(CLOTH)[i] }, 12, 0.03, 0, 0.04); k.prop('spinningWheel', right - 1.4, 0, 0.9, -1.2); }
  if (kind === 'captain' || kind === 'keeper') { on(r, 'n', left + 2.2, () => { framed(r, 'chart', 1.2, 0.84, 0, 1.95); }); d.telescope(left + 0.95, D / 2 - 1.2, -1.2); k.prop('seaChest', right - 0.7, 0, 0.8, -Math.PI / 2); }
  if (kind === 'scholar') { d.globe(right - 0.9, 0.95, 0.9, 0.28); d.stack(left + 0.5, 0, D / 2 - 0.6, 7); d.stack(left + 0.8, 0, D / 2 - 0.5, 4); }
  if (rich) on(r, 's', right - 0.62 - 0, () => void 0); on(r, 'e', 0.15, () => d.painting(0, 1.95, rich, rich ? 0.8 : 0.9));
  if (!rich) { for (let i = 0; i < 4; i++) { const x = -1.2 + i * 0.5; k.cord('plain', [[x, H - 0.2, back + 1.3], [x, H - 0.6, back + 1.3]], 0.005, { tint: '#8a6a3c', solid: false }, 3); for (let j = 0; j < 12; j++) d.leaf(x + (k.rnd() - 0.5) * 0.13, H - 0.85 + k.rnd() * 0.28, back + 1.3 + (k.rnd() - 0.5) * 0.13, 0.045); } d.barrel(right - 0.5, D / 2 - 0.55, 0, 0.85); d.basketOf('apples', right - 1.15, 0, D / 2 - 0.5, 0.2); }
  else k.prop('fern', right - 0.55, 0, D / 2 - 0.5, 1);
  k.prop('broom', left + 0.25, 0, D / 2 - 0.35, 1, { rz: 0.1 }); d.lantern(-0.5, 2.25, 0.6, H, 5);
  r.keeper(0.9, back + 1.75, Math.PI * 0.9);
  if (kind === 'keeper') r.inspect(left + 1, 1, 'Inspect the spare shutters', 'The spare shutter has two openings. A third has been cut and filled again with a new piece of brass.');
  else r.inspect(left + 1.5, 0.1, 'Inspect the family table', 'A scratched table holds a loaf board, a chipped cup and the kind of little repairs people make when they plan to stay.');
}
function yourRoom(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'harbour', n: 'harbour' }, haze: 1.2, mirror: 0.28, lampsByDay: 0.55 });
  shell(r, { h: 2.9, ridge: 4.6, wall: 'limewash', wallLook: { tint: '#eee0c8' }, floor: 'waxed', ceiling: 'open', beams: 3, panel: 0.95, panelLook: { tint: '#7f8f8c' }, windows: { w: { at: along(2, D / 2 - 0.8), s: { ...CASE, w: 1.6, y0: 0.85, y1: 2.45, cols: 4, rows: 4, curtain: CLOTH.indigo, ivy: 0.5 } }, n: { at: [0.1], s: { ...CASE, w: 1.7, y0: 1.15, y1: 2.6, cols: 4, rows: 4 } } } });
  k.at(right - 1.35, back + 1.55, 0, () => d.bed(CLOTH.indigo, 1.7)); k.prop('chest', left + 1.4, 0, back + 1.9, 0, { s: 1.15 }); r.solid(1.2, 0.7, 0.7, left + 1.4, 0.35, back + 1.9);
  k.at(0, back + 0.95, 0, () => { const y = d.table(1.7, 0.85); d.paper('chart', 1.0, 0.7, -0.05, y, 0, 0.05); k.prop('compass', 0.55, y, 0.12, 0.3); d.candelabrum(-0.68, y, -0.18, 3, 0, 2); d.ink(0.5, y, -0.2); d.stack(0.72, y, -0.1, 3); }); k.prop('chair', 0.1, 0, back + 1.85, Math.PI + 0.3); r.seat(0, back + 2.8, Math.PI);
  d.rug(0, 1, 3.4, 2.5, 0.03, 1); on(r, 'e', 1.3, () => d.hearth(1.75, 2.9)); k.prop('tubChair', right - 2.3, 0, 2.2, -2.2); k.prop('rocker', right - 2.4, 0, 0.35, -1.0);
  on(r, 'w', D / 2 - 0.75, () => d.pegs(1.0, 1.75)); on(r, 'e', D / 2 - 0.9, () => d.painting(0, 1.9)); k.at(right - 0.35, back + 3.3, -Math.PI / 2, () => { k.prop('tabouret', 0, 0, 0); d.candle(0, 0.62, 0, true, 1); });
  ship(r, -1.4, 2.35, 1.2, 0.4, 0.8, 3.6); d.lantern(0.6, 2.35, 1.6, 2.9, 5); k.prop('dresser', left + 0.45, 0, 0.1, Math.PI / 2, { s: 0.9, tint: '#9a7450' }); r.solid(0.6, 1, 1.3, left + 0.45, 0.5, 0.1); d.pot(left + 0.45, 0.95, 0.35, 0.9);
  r.inspect(left + 1.4, back + 2, 'Inspect your chest', 'A sound lock, a dry lining and your name on a blue tag. Things left here will wait for you.');
  r.inspect(0, back + 1.5, 'Read the pinned chart', 'Aurelle is marked in blue ink: Academy above, Exchange in the middle, the sea beyond. There is room in the margin for the places you will go.');
}
function dormitory(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: 'garden', e: 'garden' }, haze: 1.2, mirror: 0.28 });
  const win = { ...CASE, w: 1.2, y0: 1.2, y1: 3.0, arch: 0.6, cols: 3, rows: 5, ivy: 0.6 };
  shell(r, { h: 3.4, ridge: 5.6, wall: 'limewash', floor: 'waxed', ceiling: 'open', panel: 1.0, panelLook: { tint: '#6d7c88' }, windows: { w: { at: along(3, D / 2 - 0.8), s: win }, e: { at: along(3, D / 2 - 0.8), s: win } } });
  for (const s of [-1, 1]) for (const [i, z] of [back + 1.5, back + 4.2, back + 6.9].entries()) {
    const x = s * (W / 2 - 1.15);
    if (z > D / 2 - 1.6) continue;
    k.at(x, z, -s * Math.PI / 2, () => d.bed(i % 2 ? CLOTH.madder : CLOTH.indigo, 0.95)); k.prop('chest', s * (W / 2 - 2.65), 0, z, -s * Math.PI / 2, { s: 0.8 }); r.solid(0.5, 0.5, 0.8, s * (W / 2 - 2.65), 0.25, z);
    k.at(s * (W / 2 - 0.35), z + 1.15, 0, () => { k.prop('tabouret', 0, 0, 0, 0, { s: 0.75 }); d.candle(0, 0.47, 0, i !== 1, i !== 1 ? 1.1 : 0); if (i === 1) d.stack(0.05, 0.47, 0, 3); });
  }
  k.at(0, 0.4, 0, () => { const y = d.table(1.1, 3.4); for (const z of [-1.2, 0, 1.1]) { d.openBook(-0.2, y, z, 1.5); d.stack(0.3, y, z + 0.3, 3); } d.cards(0.1, y, 0.15); d.candelabrum(0, y, -0.55, 3, 0, 2); d.mug(0.3, y, 0.8); d.plate(0.2, y, -1.0); }); for (const s of [-1, 1]) k.at(s * 0.95, 0.4, Math.PI / 2, () => d.bench(3.0)); r.seat(-0.95, 0.2, Math.PI / 2); r.seat(0.95, 0.8, -Math.PI / 2);
  on(r, 'n', 0, () => { notes(r, 2.6, 1.5, 2.0, 16); for (const s of [-1, 1]) k.at(s * 1.9, 0, 0, () => d.sconce(2.0)); }); on(r, 's', -W * 0.28, () => d.pegs(2.2, 1.8)); on(r, 's', W * 0.3, () => rack(r, 1.8, ['estoc', 'sabre', 'estoc', 'shield'], 1.7));
  d.wheel(0, 3.0, 0.4, 5.4, 0.8, 10, 12); d.rug(0, 0.4, 3.0, 4.6, 0, 1); d.bunting([-W / 2 + 0.3, 3.3, back + 0.6], [W / 2 - 0.3, 3.3, back + 0.6], 0.4, 16);
  r.inspect(0, back + 1, 'Read the cadets’ wall', 'Practice times, a bad drawing of Hadrik and a list of names beside the words WHO OWES BREAKFAST. Dorian’s name appears twice.');
  void left; void right;
}
/** The captain's cabin, astern: sloping lights over the wake. */
function cabin(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'n', views: { n: 'harbour' }, haze: 1.3, mirror: 0.3, lampsByDay: 0.7 });
  shell(r, { h: 2.7, wall: 'boards', wallLook: { tint: '#a8907a' }, floor: 'waxed', ceiling: 'joists', beams: 5, panel: 0.9, thick: 0.25, windows: { n: { at: along(Math.max(3, Math.round(W / 1.7)), W / 2 - 0.3), s: { w: 1.25, y0: 0.95, y1: 2.35, cols: 4, rows: 4, sill: false } } } });
  k.at(-1, -2 < back + 1.2 ? back + 1.4 : -2, 0, () => { const y = d.table(2.4, 1.35); d.desk(2.3, 1.3, y, true); k.prop('compass', 0.7, y, 0.3); });
  k.at(left + 0.85, back + 2.2, 0, () => d.bed(CLOTH.madder, 1.2)); shelfUnit(r, 'e', back + 2.5, 2.6, 2.1, ['scrolls', 'books', 'boxes', 'odds']);
  k.at(right - 1.35, 1.5, 0, () => { const y = d.table(1.9, 1.1); d.openBook(0, y, 0); d.candelabrum(-0.6, y, 0, 3); k.prop('goblet', 0.5, y, 0.1); d.ink(0.3, y, -0.2); }); k.prop('chair', right - 1.35, 0, 2.5, Math.PI);
  k.prop('seaChest', left + 0.8, 0, 1.2, Math.PI / 2, { s: 1.2 }); r.solid(0.8, 0.7, 1.3, left + 0.8, 0.35, 1.2);
  r.spot('cabinChart', -1, -0.4, 0); r.spot('cabinBunk', left + 2.3, back + 2.2, 0); r.spot('cabinChest', left + 2, 1.2, 0);
  d.lantern(0, 2.05, 0.4, 2.6, 7); d.globe(left + 0.9, 0.95, D / 2 - 0.9, 0.26); d.rug(0, 0.8, 2.4, 2.8, 0, 0); on(r, 'w', 0.3, () => framed(r, 'chart', 1.4, 0.98, 0, 1.75)); on(r, 's', -W / 4 - 0.4, () => k.prop('sabre', 0, 1.7, 0.06, 0, { rz: 0.9 }));
  r.inspect(right - 1.4, 1.5, 'Inspect the captain’s desk', 'A compass, a tide glass and space for the records of your voyages. The crew know to bring important news here.');
  const trophies = r.door.shipTrophies ?? [];
  k.at(right - 0.2, back + 4.6, -Math.PI / 2, () => { k.box('joinery', 1.6, 0.04, 0.3, 0, 1.4, 0, OAK); trophies.slice(0, 8).forEach((_, i) => k.prop((['shell', 'goblet', 'whale', 'vase', 'horse', 'lion', 'king', 'bull'] as const)[i % 8], -0.65 + i * 0.19, 1.42, 0, i, { s: 0.45 })); });
  r.inspect(right - 1, back + 4.2, 'Inspect the trophy shelf', trophies.length ? 'Trophies of your voyages: ' + trophies.join(', ') + '.' : 'An empty shelf, waiting for the trophies of your voyages.');
}

/** Build the room behind a door of Port Aurelle; false when it has no plan of its own. */
export function aurelleRoom(r: Room, kind: string): boolean {
  const n = r.door.name ?? '', is = (...a: string[]) => a.some((s) => n.includes(s));
  if (kind === 'cabin') cabin(r);
  else if (kind === 'lighthouse') signal(r);
  else if (kind === 'library') library(r);
  else if (kind === 'undercity') undercity(r);
  else if (kind === 'guild') guild(r);
  else if (n === 'Your Room at the Salty Anchor') yourRoom(r);
  else if (is('Merchants’ Exchange')) exchange(r);
  else if (is('Citadel')) chartRoom(r);
  else if (is('Assembly Hall')) assembly(r);
  else if (is('Dormitory')) dormitory(r);
  else if (is('Customs House')) customs(r);
  else if (is('Bonded Warehouse')) warehouse(r);
  else if (is('Fish Market')) fishMarket(r);
  else if (is('Coach House')) coachHouse(r);
  else if (is('Expedition Office')) expedition(r);
  else if (is('Sail Loft')) sailLoft(r);
  else if (is('Salty Anchor')) saltyAnchor(r);
  else if (is('Drowned Lantern')) drownedLantern(r);
  else if (is('Communal Kitchen')) communalKitchen(r);
  else if (is('Netmaker')) netmakers(r);
  else if (is('Foundry')) smithy(r, true);
  else if (kind === 'smithy') smithy(r, false);
  else if (is('Armoury')) armoury(r);
  else if (is('Apothecary')) apothecary(r);
  else if (is('Chart & Lantern')) chandlery(r, { charts: true });
  else if (is('Rings & Charts')) chandlery(r, { rings: true });
  else if (is('Oyster')) chandlery(r, { oysters: true });
  else if (kind === 'shop') chandlery(r, {});
  else if (is('Keeper’s House')) home(r, 'keeper');
  else if (is('Captains’', 'Harbourmaster')) home(r, 'captain');
  else if (is('Notary', 'Interpreter', 'Academy Heights')) home(r, 'scholar');
  else if (is('Goldsmith')) home(r, 'goldsmith');
  else if (is('Cloth Hall')) home(r, 'cloth');
  else if (is('Court', 'Gatekeeper')) home(r, 'court');
  else if (is('Factor', 'Merchant')) home(r, 'merchant');
  else if (kind === 'home') home(r, r.door.spec.seed % 3 === 0 ? 'cloth' : 'lodging');
  else if (kind === 'tavern') netmakers(r);
  else if (kind === 'hall') { countingHouse(r, { view: 'roofs', tint: '#7d6f60', counterZ: 0.4, board: 'notice' }); r.keeper(0, -0.8, 0); }
  else return false;
  return true;
}
void stair;
