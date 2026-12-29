import { METAL, type Side } from '../../rooms/dress';
import type { Hole, Look, Surf } from '../../rooms/kit';
import { railing, stair, type Room } from '../../rooms/shell';
import type { Lot } from './sites';
import { DOOR, FLOOR, UNDER, UPPER, type Opening } from './plan';

// The bones of a village house seen from within: walls that open exactly where
// the ones outside do, the floor upstairs, the roof under the real roof, the
// hearth under the real chimney, and the stair.
//
// Room coordinates: x across, y up from the floor you walk on, z out to the front door.

type V3 = [number, number, number];
/** upstairs, in the room's own heights */
export const UP = UPPER - FLOOR, CEIL = UNDER - FLOOR;
/** What using a thing does (glen/homes/home.ts carries it out). */
export type Deed = ['trade', string, [string, number][]] | ['sleep' | 'rest', string] | ['read', string, string] | ['station', string, string] | ['guild', 'wall' | 'map' | 'ladder' | 'quartermaster'];
export interface House extends Room {
  lot: Lot;
  floors: 1 | 2;
  /** height of the top storey's walls, over the ground floor */
  eave: number;
  /** where the hearth stands: the wall, and its opening's width */
  hearth: Side;
  /** the side wall the stair goes up (or the one with room for tall things) */
  tall: 'w' | 'e';
  /** Is this patch of floor (at height y) clear of everything put down so far? */
  bare(x: number, z: number, w: number, d: number, y?: number): boolean;
  /** glazed openings, in the room's coordinates */
  lights: Light[];
  /** something you can do there: a label, and what happens */
  act(x: number, y: number, z: number, radius: number, label: string, deed: Deed): void;
}
export interface Light { side: Side; at: number; w: number; y0: number; y1: number; up: boolean; bay: boolean }

/** Sides are numbered outside (glen/homes/plan.ts); in the room they are the kit's. */
const SIDE: Side[] = ['s', 'e', 'n', 'w'];
export const lightsOf = (ways: Opening[]): Light[] => ways.map((q) => ({ side: SIDE[q.side], at: q.side === 1 || q.side === 2 ? -q.at : q.at, w: q.w, y0: q.y0 - FLOOR, y1: q.y1 - FLOOR, up: q.storey === 1, bay: !!q.bay }));

export interface Dress {
  wall: Surf; wallLook: Look;
  upWall?: Surf; upLook?: Look;
  floor: Surf; floorLook: Look;
  wood: Look;
  curtain?: string | false;
  upCurtain?: string | false;
  /** boards halfway up the walls */
  panel?: boolean;
  /** open to the rafters (the top storey) */
  open: boolean;
}
export const flat = (s: Side) => s === 'w' || s === 'e';
export const face = (s: Side) => (s === 'w' ? Math.PI / 2 : s === 'e' ? -Math.PI / 2 : s === 's' ? Math.PI : 0);
export const wallAt = (r: { W: number; D: number }, s: Side) => (s === 'w' ? -r.W / 2 : s === 'e' ? r.W / 2 : s === 'n' ? -r.D / 2 : r.D / 2);
/** Build against a wall: +z comes out of it, x runs along it. */
export function against(r: Room, s: Side, along: number, fn: () => void, y = 0, out = 0) {
  const p = wallAt(r, s) + (s === 'w' || s === 'n' ? out : -out);
  r.k.at(flat(s) ? p : along, flat(s) ? along : p, face(s), fn, y);
}

const T = 0.245; // (out to where the plaster outside begins)
export const STAIR = { w: 0.86, steps: 13, run: 0.225 };
/** Where the stair starts and arrives. */
export const stairFoot = (r: { D: number }) => r.D / 2 - 1.0;

/** Walls, floors, ceilings, stair and hearth. */
export function bones(h: House, o: Dress) {
  const { k, W, D } = h, two = h.floors > 1, H = h.eave;
  // The ground floor, and the threshold through the thickness of the wall.
  if (o.floor === 'waxed') k.slab(o.floor, [-W / 2, 0, D / 2], [1, 0, 0], [0, 0, -1], W, D, 0.12, o.floorLook);
  else k.slab(o.floor, [-W / 2, 0, -D / 2], [0, 0, 1], [1, 0, 0], D, W, 0.12, o.floorLook);
  k.box('flags', DOOR.w + 0.1, 0.12, 0.5, 0, -0.045, D / 2 + 0.25, { tint: '#b7ab98', solid: false });
  if (two) { // (what you stand on upstairs, round the well of the stair)
    const e = h.tall === 'e' ? 1 : -1, q = stairWell(h), front = D / 2 - q.z1;
    const ow = q.w + 0.16; // (the way is a little wider than it looks)
    h.solid(W - ow, 0.22, D, -e * (ow / 2), UP - 0.11, 0); h.solid(ow, 0.22, q.z0 + D / 2, e * (W / 2 - ow / 2), UP - 0.11, (q.z0 - D / 2) / 2); h.solid(ow, 0.22, front, e * (W / 2 - ow / 2), UP - 0.11, D / 2 - front / 2);
  }
  for (const s of ['w', 'e', 'n', 's'] as Side[]) {
    const at = wallAt(h, s), half = (flat(s) ? D : W) / 2 + (flat(s) ? 0 : T);
    const holes = (up: boolean): Hole[] => h.lights.filter((q) => q.side === s && q.up === up).map((q) => ({ at: q.at, w: q.w, y0: q.y0, y1: q.y1, clear: q.bay ? 0.55 : 0.72 }));
    const low = holes(false), split = two ? (CEIL + UP) / 2 : H;
    if (s === 's') low.push({ at: 0, w: DOOR.w, y0: -0.12, y1: DOOR.h - FLOOR, dark: true });
    k.wall(o.wall, s, at, -half, half, -0.12, split, T, low, o.wallLook);
    if (two) k.wall(o.upWall ?? o.wall, s, at, -half, half, split, H, T, holes(true), o.upLook ?? o.wallLook);
    casements(h, s, at, o);
    skirting(h, s, at, o.wood);
  }
  doorway(h, D / 2, DOOR.w, DOOR.h - FLOOR, o.wood);
  if (o.panel) for (const s of ['w', 'e', 'n', 's'] as Side[]) wainscot(h, s, o.wood);
  // Overhead, and the floor upstairs with the well of the stair in it.
  if (two) {
    const e = h.tall === 'e' ? 1 : -1, well = stairWell(h), a0 = (e > 0 ? W / 2 - well.w : -W / 2) + W / 2, hole = [{ a0, a1: a0 + well.w, b0: well.z0 + D / 2, b1: well.z1 + D / 2 }];
    k.slab('boards', [-W / 2, CEIL, -D / 2], [1, 0, 0], [0, 0, 1], W, D, 0.08, { tint: '#c2bcae', rough: 1.25 }, hole);
    k.slab('waxed', [-W / 2, UP, D / 2], [1, 0, 0], [0, 0, -1], W, D, 0.1, { tint: '#b39c84' }, hole.map((q) => ({ a0: q.a0, a1: q.a1, b0: D - q.b1, b1: D - q.b0 })));
    const from = e > 0 ? -W / 2 : -W / 2 + well.w, to = e > 0 ? W / 2 - well.w : W / 2, n = Math.max(2, Math.round(W / 2.9));
    // (the great beams run front to back, the joists across them, short by the stair)
    for (let i = 1; i < n; i++) { const x = from + ((to - from) * i) / n; k.beam('joinery', [x, CEIL - 0.13, -D / 2 - 0.02], [x, CEIL - 0.13, D / 2 + 0.02], 0.2, 0.22, o.wood, 0.014); }
    for (let z = -D / 2 + 0.3; z < D / 2; z += 0.62) k.beam('joinery', [z > well.z0 && z < well.z1 ? from : -W / 2, CEIL - 0.04, z], [z > well.z0 && z < well.z1 ? to : W / 2, CEIL - 0.04, z], 0.09, 0.09, { ...o.wood, solid: false }, 0.005);
    // Its edges, trimmed; the rail round it upstairs.
    const wx = e * (W / 2 - well.w);
    k.beam('joinery', [wx, UP - 0.12, well.z0], [wx, UP - 0.12, well.z1], 0.09, 0.26, o.wood, 0.004);
    for (const z of [well.z0, well.z1]) k.beam('joinery', [wx, UP - 0.12, z], [e * W / 2, UP - 0.12, z], 0.09, 0.26, o.wood, 0.004);
    railing(h, [wx, well.z0 + 0.03], [wx, well.z1], UP, 0.94, o.wood); railing(h, [wx, well.z1], [e * W / 2, well.z1], UP, 0.94, o.wood);
    // (what stops you stands a little outside the rail, so the way down is wider than you are)
    h.solid(0.08, 1.0, well.z1 - well.z0 - 0.26, wx - e * 0.17, UP + 0.5, (well.z0 + well.z1) / 2 + 0.15); h.solid(well.w, 1.0, 0.08, e * (W / 2 - well.w / 2), UP + 0.5, well.z1);
    const { w, steps, run } = STAIR, sx = e * (W / 2 - w / 2 - 0.05), z0 = stairFoot(h);
    stair(h, sx, z0, w, steps, run, UP / steps, (-e) as 1 | -1, o.wood);
    // (a slope to walk on, not steps; and nothing to walk into under it)
    const len = Math.hypot(steps * run, UP), a = Math.atan2(UP, steps * run), mz = z0 - (steps * run) / 2;
    h.solid(w + 0.26, 0.2, len, sx - e * 0.1, UP / 2 - 0.1 / Math.cos(a) - 0.008, mz, 0, a); // (no lip at the top: it would stop you coming down)
    h.solid(0.07, 1.9, steps * run * 0.62, sx - e * (w / 2 + 0.12), 1.6, z0 - steps * run * 0.66);
    h.solid(0.07, 1.1, steps * run * 0.28, sx - e * (w / 2 + 0.12), 0.85, z0 - steps * run * 0.24);
  }
  if (o.open) roofing(h, o); else {
    k.slab('limewash', [-W / 2, H, -D / 2], [1, 0, 0], [0, 0, 1], W, D, 0.12, { tint: '#e6dcc8' });
    const n = Math.max(2, Math.round(W / 2.6));
    for (let i = 1; i < n; i++) { const x = -W / 2 + (W * i) / n; k.beam('joinery', [x, H - 0.09, -D / 2], [x, H - 0.09, D / 2], 0.18, 0.2, o.wood, 0.012); }
  }
}
export const stairWell = (r: { D: number }) => { const z0 = stairFoot(r) - STAIR.steps * STAIR.run; return { w: STAIR.w + 0.1, z0, z1: z0 + STAIR.steps * STAIR.run - 0.28 }; };

/** Rafters, purlins and collars under boards, with the gables closed: the real roof is a hand above. */
function roofing(h: House, o: Dress) {
  const { k, W, D, lot } = h, turned = !lot.reverse, span = turned ? D : W, len = turned ? W : D, eave = h.eave, ridge = ridgeOf(h);
  // u runs along the ridge, v across it: in the room's axes.
  const p = (u: number, y: number, v: number): V3 => (turned ? [u, y, v] : [v, y, u]);
  const slope = Math.hypot(span / 2, ridge - eave), a = (ridge - eave) / slope, b = span / 2 / slope;
  for (const s of [-1, 1]) {
    const flip = turned ? s < 0 : s > 0, u = p(flip ? 1 : -1, 0, 0), v = p(0, a, -s * b), org = p((flip ? -1 : 1) * len / 2, eave, (s * span) / 2);
    k.slab('boards', org, u, v, len, slope, 0.09, { tint: '#bdb6a6', rough: 1.25 });
    for (const f of [0.36, 0.72]) k.beam('joinery', p(-len / 2, eave + (ridge - eave) * f - 0.05, s * (span / 2) * (1 - f)), p(len / 2, eave + (ridge - eave) * f - 0.05, s * (span / 2) * (1 - f)), 0.12, 0.14, o.wood);
  }
  const n = Math.max(2, Math.round(len / 1.5));
  for (let i = 0; i <= n; i++) {
    const u = -len / 2 + 0.06 + ((len - 0.12) * i) / n;
    for (const s of [-1, 1]) k.beam('joinery', p(u, eave - 0.06, s * (span / 2 - 0.02)), p(u, ridge - 0.08, 0), 0.1, 0.13, o.wood, 0.008);
    if (i % 2) {
      // A tie across every other pair, with its braces.
      k.beam('joinery', p(u, eave - 0.02, -span / 2), p(u, eave - 0.02, span / 2), 0.17, 0.2, o.wood, 0.016);
      k.beam('joinery', p(u, eave + 0.06, 0), p(u, ridge - 0.1, 0), 0.14, 0.14, o.wood);
      for (const s of [-1, 1]) k.beam('joinery', p(u, eave + 0.12, s * 0.06), p(u, (eave + ridge) / 2, s * span * 0.22), 0.09, 0.1, o.wood);
    }
  }
  k.beam('joinery', p(-len / 2, ridge - 0.07, 0), p(len / 2, ridge - 0.07, 0), 0.12, 0.17, o.wood);
  const steps = 12, wall = o.upWall ?? o.wall, look = { ...(o.upLook ?? o.wallLook), edge: 0 };
  for (const s of [-1, 1]) for (let j = 0; j < steps; j++) {
    const g = (ridge - eave) / steps, w = span * (1 - j / steps) + 0.04, c = p(s * (len / 2 + 0.1), eave + g * (j + 0.5), 0);
    k.box(wall, turned ? 0.2 : w, g, turned ? w : 0.2, ...c, look);
  }
}
export const ridgeOf = (h: { lot: Lot; eave: number }) => h.eave + (h.lot.rise ?? 2.4) - 0.58;

function skirting(h: House, s: Side, at: number, wood: Look) {
  const { k } = h, half = (flat(s) ? h.D : h.W) / 2, i = s === 'w' || s === 'n' ? 1 : -1;
  for (const [a, b] of s === 's' ? [[-half, -DOOR.w / 2 - 0.2], [DOOR.w / 2 + 0.2, half]] : [[-half, half]]) {
    const len = b - a, mid = (a + b) / 2, L = { ...wood, solid: false, shade: 0.9 };
    if (flat(s)) k.box('joinery', 0.028, 0.13, len, at + i * 0.014, 0.065, mid, L); else k.box('joinery', len, 0.13, 0.028, mid, 0.065, at + i * 0.014, L);
    if (h.floors > 1) { if (flat(s)) k.box('joinery', 0.028, 0.11, half * 2, at + i * 0.014, UP + 0.055, 0, L); else k.box('joinery', half * 2, 0.11, 0.028, 0, UP + 0.055, at + i * 0.014, L); }
  }
}
/** Boards up to the sills. */
function wainscot(h: House, s: Side, wood: Look) {
  const { k } = h, half = (flat(s) ? h.D : h.W) / 2, top = 1.02;
  for (const [a, b] of s === 's' ? [[-half, -DOOR.w / 2 - 0.2], [DOOR.w / 2 + 0.2, half]] : [[-half, half]]) {
    const len = b - a, n = Math.max(1, Math.round(len / 0.19));
    against(h, s, (a + b) / 2, () => {
      for (let i = 0; i < n; i++) k.box('joinery', len / n - 0.006, top, 0.022, -len / 2 + (len * (i + 0.5)) / n, top / 2, 0.012, { ...wood, solid: false, shade: 0.86 + k.rnd() * 0.14, edge: 0.004 });
      k.box('joinery', len, 0.05, 0.06, 0, top, 0.03, { ...wood, solid: false });
    });
  }
}
/** What a window is from inside: the splay's sill, a frame, and what someone has stood there. The panes and lead are the real ones. */
function casements(h: House, s: Side, at: number, o: Dress) {
  const { k, d } = h;
  for (const up of [false, true]) {
    const mine = h.lights.filter((q) => q.side === s && q.up === up);
    if (!mine.length) continue;
    for (const q of k.portals) if (mine.some((m) => Math.abs((flat(s) ? q.c[2] : q.c[0]) - m.at) < 0.01 && Math.abs((flat(s) ? q.c[0] : q.c[2]) - at) < T + 0.01 && Math.abs(q.c[1] - (m.y0 + m.y1) / 2) < 0.02)) q.bars = [m0(mine), (mine[0].y1 - mine[0].y0) / 2, 0];
    for (const m of mine) against(h, s, m.at, () => {
      const L: Look = { ...o.wood, solid: false }, hgt = m.y1 - m.y0;
      if (!m.bay) {
        for (const e of [-1, 1]) k.box('joinery', 0.05, hgt, 0.07, e * (m.w / 2 - 0.02), m.y0 + hgt / 2, -T + 0.06, L);
        for (const y of [m.y0 + 0.025, m.y1 - 0.025]) k.box('joinery', m.w, 0.05, 0.07, 0, y, -T + 0.06, L);
        k.box('joinery', 0.036, hgt, 0.045, 0, m.y0 + hgt / 2, -T + 0.06, L);
      } else {
        // The bay: its floor is a seat with cushions.
        k.box('joinery', m.w - 0.02, 0.05, 0.62, 0, m.y0 - 0.02, -T - 0.18, L);
        k.box('linen', m.w - 0.12, 0.07, 0.46, 0, m.y0 + 0.035, -T - 0.12, { tint: o.upCurtain || '#8a5a48', edge: 0.03, solid: false });
      }
      k.box('joinery', m.w + 0.2, 0.05, T * 0.55 + 0.1, 0, m.y0 - 0.025, 0.0, { tint: '#b7a894', solid: false });
      k.beam('joinery', [-m.w / 2 - 0.16, m.y1 + 0.09, -0.03], [m.w / 2 + 0.16, m.y1 + 0.09, -0.03], 0.15, 0.17, { ...o.wood, solid: false }, 0.008);
      if (k.rnd() < 0.7 && !m.bay) sill(h, m.w, m.y0, -0.03);
      const cloth = up ? o.upCurtain ?? o.curtain : o.curtain;
      if (cloth) d.curtains(m.w, m.y0 - 0.12, m.y1 + 0.07, 0.09, cloth);
    });
  }
}
const m0 = (l: Light[]) => l[0].w / 2;
function sill(h: House, w: number, y: number, z: number) {
  const { k, d } = h, x = (k.rnd() - 0.5) * (w - 0.35), q = k.rnd();
  if (q < 0.45) d.pot(x, y, z, 0.62); else if (q < 0.65) d.jar(x, y, z, 0.9); else if (q < 0.82) { d.bottle(x, y, z); d.bottle(x + 0.1, y, z + 0.03); } else k.prop('candle1', x, y, z, 0, { s: 0.8 });
}
/** Posts and head of the front door, from inside (the leaf hangs apart: homes/doors.ts). */
function doorway(h: Room, z: number, w: number, hgt: number, wood: Look) {
  const { k } = h;
  for (const s of [-1, 1]) k.beam('joinery', [s * (w / 2 + 0.08), 0, z - 0.03], [s * (w / 2 + 0.08), hgt + 0.06, z - 0.03], 0.16, 0.14, wood, 0.008);
  k.beam('joinery', [-w / 2 - 0.24, hgt + 0.1, z - 0.03], [w / 2 + 0.24, hgt + 0.1, z - 0.03], 0.2, 0.18, wood, 0.012);
  k.block(w, hgt, 0.05, 0, hgt / 2, z + 0.22);
  k.box('plain', w * 0.7, 0.014, 0.5, 0, 0.008, z - 0.42, { tint: '#8a7348', rough: 1, solid: false, edge: 0.004 }); // (a rush mat)
}
/** Iron things on a beam: hooks with pans, herbs and hams. */
export function hooks(h: Room, x0: number, x1: number, y: number, z: number, what: ('herbs' | 'pans' | 'ham' | 'onions' | 'yarn')[], gap = 0.24) {
  const { k, d } = h, n = Math.max(1, Math.floor((x1 - x0) / gap));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n, it = k.pick(what), q = 0.06 + k.rnd() * 0.07;
    k.cord('plain', [[x, y, z], [x, y - q, z]], 0.004, { ...METAL.IRON, solid: false }, 3);
    if (it === 'herbs') { const tint = k.pick(['#5d6a34', '#7a7a3a', '#6a5a74', '#8a7a44']); for (let j = 0; j < 15; j++) { const a = k.rnd() * 6.3, r0 = 0.015, r1 = 0.03 + k.rnd() * 0.045, l = 0.2 + k.rnd() * 0.14; k.cord('cloth', [[x + Math.cos(a) * r0 * 0.3, y - q, z + Math.sin(a) * r0 * 0.3], [x + Math.cos(a) * r0, y - q - 0.08, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y - q - l, z + Math.sin(a) * r1]], 0.006 + k.rnd() * 0.006, { tint, solid: false }, 3); } }
    else if (it === 'pans') { k.prop('pan', x, y - q - 0.5, z, Math.PI / 2, { rx: Math.PI / 2, s: 0.9 }); }
    else if (it === 'ham') k.lathe('plain', [[0, -0.42], [0.06, -0.4], [0.1, -0.3], [0.085, -0.17], [0.035, -0.06], [0.02, 0], [0, 0]], x, y - q, z, { tint: k.pick(['#7a3a24', '#8a4a2c', '#5f2c1c']), rough: 0.55, solid: false }, 9, 0.08);
    else if (it === 'onions') { k.cord('plain', [[x, y - q, z], [x, y - q - 0.42, z]], 0.008, { tint: '#b99a5c', solid: false }, 4); for (let j = 0; j < 6; j++) k.prop('onion', x + Math.cos(j * 2.4) * 0.035, y - q - 0.13 - j * 0.055, z + Math.sin(j * 2.4) * 0.035, j); }
    else { const tint = k.pick(['#7e2620', '#23395f', '#4c5a2a', '#a9742a', '#4e2744', '#d8c9a4', '#1f5a5c', '#8c4524']); k.cord('linen', Array.from({ length: 13 }, (_, j) => { const t = (j / 12) * Math.PI * 2; return [x + Math.sin(t) * 0.07, y - q - 0.2 + Math.cos(t) * 0.18, z] as V3; }), 0.028, { tint, solid: false }, 6); }
  }
  void d;
}
