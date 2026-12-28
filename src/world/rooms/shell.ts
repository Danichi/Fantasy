import type { Door } from '../doors';
import type * as THREE from 'three';
import { CLOTH, Dresser, METAL, type Side, type WindowStyle } from './dress';
import type { Look, RoomKit, Surf } from './kit';
import type { RoomLook } from './light';

// The bones of a room: floor, walls with real openings, ceilings of every
// sort, panelling, columns and stairs.

type V3 = [number, number, number];
/** What a room's builder is handed (world/interior.ts makes it). Room coordinates throughout. */
export interface Room {
  k: RoomKit;
  d: Dresser;
  W: number;
  D: number;
  door: Door;
  /** the guild's painted boards, when it is a guild hall */
  boards?: { wall: THREE.Texture; map: THREE.Texture; ladder: THREE.Texture };
  look: RoomLook;
  /** its walls, floor and roof are already up (glen/homes/): only furnish it */
  bones?: boolean;
  /** it stands in Port Aurelle */
  port?: boolean;
  /** something to bump into that is not drawn; rx tilts it (ramps) */
  solid(w: number, h: number, d: number, x: number, y: number, z: number, ry?: number, rx?: number): void;
  seat(x: number, z: number, yaw: number, seated?: boolean): void;
  keeper(x: number, z: number, yaw: number, y?: number, seated?: boolean): void;
  spot(name: string, x: number, z: number, yaw: number, y?: number, seated?: boolean): void;
  inspect(x: number, z: number, label: string, text: string): void;
  station(kind: string, x: number, z: number, where: string): void;
}
export interface Shell {
  h: number;
  wall?: Surf; wallLook?: Look; thick?: number;
  floor?: Surf; floorLook?: Look; across?: boolean;
  windows?: Partial<Record<Side, { at: number[]; s: WindowStyle }>>;
  /** 'joists' boards on beams; 'open' a trussed roof; 'vault' a barrel vault; 'coffers' framed panels; 'flat' plaster */
  ceiling?: 'joists' | 'open' | 'vault' | 'coffers' | 'flat';
  ridge?: number;
  beams?: number;
  ceilLook?: Look;
  /** panelled to this height */
  panel?: number; panelLook?: Look;
  doorW?: number; doorH?: number; doorLook?: Look;
  /** openings in the roof: x, z, width, depth */
  skylights?: [number, number, number, number][];
  skirting?: boolean;
}
export const SIDES: Side[] = ['w', 'e', 'n', 's'];

export function shell(r: Room, o: Shell) {
  const { k, d, W, D } = r, H = o.h, T = o.thick ?? 0.34, wall = o.wall ?? 'limewash', floor = o.floor ?? 'waxed', top = o.ceiling === 'open' ? (o.ridge ?? H + 2.4) : H;
  // Floor.
  if (o.across) k.slab(floor, [-W / 2, 0, D / 2], [1, 0, 0], [0, 0, -1], W, D, 0.12, { solid: true, ...o.floorLook });
  else k.slab(floor, [-W / 2, 0, -D / 2], [0, 0, 1], [1, 0, 0], D, W, 0.12, { solid: true, ...o.floorLook });
  r.solid(W + 1, 0.4, D + 1, 0, -0.2, 0);
  // Outside, along the top of the walls: keeps the low sun out of the seam under the ceiling.
  for (const s of [-1, 1]) { k.box('plain', 0.12, 0.7, D + 2.6, s * (W / 2 + T + 0.07), H, 0, { tint: '#000000', edge: 0 }); k.box('plain', W + 2.6, 0.7, 0.12, 0, H, s * (D / 2 + T + 0.07), { tint: '#000000', edge: 0 }); }
  // Walls. The front one has the door.
  const dw = o.doorW ?? 1.3, dh = o.doorH ?? 2.25;
  for (const s of SIDES) {
    const flat = s === 'w' || s === 'e', at = s === 'w' ? -W / 2 : s === 'e' ? W / 2 : s === 'n' ? -D / 2 : D / 2, half = flat ? D / 2 : W / 2, win = o.windows?.[s];
    const holes = win ? d.holes(win.at, win.s) : [];
    if (s === 's') holes.push({ at: 0, w: dw, y0: 0, y1: dh, dark: true });
    const h = o.ceiling === 'open' && !flat ? H : o.ceiling === 'vault' && !flat ? H : H;
    k.wall(wall, s, at, -half - (flat ? 0 : T), half + (flat ? 0 : T), 0, h, T, holes, o.wallLook);
    if (o.ceiling === 'open' && !flat) gable(r, s as 'n' | 's', at, H, top, T, wall, o.wallLook);
    if (win) d.windows(s, at, T, win.at, win.s);
    if (o.panel) panelling(r, s, at, half, o.panel, [...holes.map((q) => [q.at - q.w / 2 - 0.06, q.at + q.w / 2 + 0.06, q.y0] as V3)], o.panelLook);
    else if (o.skirting !== false) for (const [a, b] of spans(-half, half, s === 's' ? [[-dw / 2 - 0.2, dw / 2 + 0.2]] : [])) strip(r, s, at, a, b, 0.07, 0.14, 0.03, { tint: '#8a7764' });
    // One collider each: every opening is glazed or shut.
    r.solid(flat ? T : W + T * 2, top + 0.5, flat ? D : T, s === 'w' ? at - T / 2 : s === 'e' ? at + T / 2 : 0, (top + 0.5) / 2, s === 'n' ? at - T / 2 : s === 's' ? at + T / 2 : 0);
  }
  d.door(D / 2, dw, dh, T, o.doorLook);
  // Overhead.
  const C = o.ceiling ?? 'joists', cl = o.ceilLook;
  if (C === 'joists') {
    k.slab('boards', [-W / 2, H, -D / 2], [1, 0, 0], [0, 0, 1], W, D, 0.1, { tint: '#b7a28a', ...cl }, sky(r, o, H));
    const n = o.beams ?? Math.max(2, Math.round(D / 2.6));
    d.joists(W, D, H, 0.7);
    d.beams(W, D, H - 0.1, n, Math.min(0.32, 0.2 + W * 0.008));
  } else if (C === 'flat' || C === 'coffers') {
    k.slab(C === 'coffers' ? 'boards' : 'limewash', [-W / 2, H, -D / 2], [1, 0, 0], [0, 0, 1], W, D, 0.2, { tint: C === 'coffers' ? '#a38a70' : '#e8e0d2', ...cl }, sky(r, o, H));
    if (C === 'coffers') {
      const nx = Math.round(W / 2.6), nz = Math.round(D / 2.6);
      for (let i = 0; i <= nx; i++) k.box('joinery', 0.2, 0.26, D, -W / 2 + (W * i) / nx, H - 0.13, 0, { tint: '#a08a72', edge: 0.03 });
      for (let i = 0; i <= nz; i++) k.box('joinery', W, 0.22, 0.2, 0, H - 0.11, -D / 2 + (D * i) / nz, { tint: '#a08a72', edge: 0.03 });
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.lathe('plain', [[0, -0.05], [0.05, -0.045], [0.1, -0.02], [0.13, 0], [0, 0]], -W / 2 + (W * (i + 0.5)) / nx, H - 0.005, -D / 2 + (D * (j + 0.5)) / nz, { ...METAL.BRASS, solid: false }, 10);
    }
    for (const s of SIDES) { const flat = s === 'w' || s === 'e'; for (const [y, j] of [[H - 0.08, 0.16], [H - 0.24, 0.08]]) strip(r, s, s === 'w' ? -W / 2 : s === 'e' ? W / 2 : s === 'n' ? -D / 2 : D / 2, flat ? -D / 2 : -W / 2, flat ? D / 2 : W / 2, y, 0.16, j, C === 'flat' ? { tint: '#cfc2ac' } : { tint: '#a08a72' }, C === 'flat' ? 'plain' : 'joinery'); }
  } else if (C === 'open') {
    const slope = Math.hypot(W / 2, top - H), a = (top - H) / slope, b = W / 2 / slope;
    for (const s of [-1, 1]) {
      const u: V3 = [0, 0, -s], v: V3 = [-s * b, a, 0], origin: V3 = [s * W / 2, H, s * D / 2];
      k.slab('boards', origin, u, v, D, slope, 0.12, { tint: '#a8947c', ...cl }, (o.skylights ?? []).filter(([x]) => Math.sign(x) === s).map(([x, z, w, dep]) => {
        const along = (W / 2 - Math.abs(x)) / b, zz = s * D / 2 - s * z;
        portal(r, [x, H + along * a, z], u, v, dep / 2, w / 2, 3);
        return { a0: zz - dep / 2, a1: zz + dep / 2, b0: along - w / 2, b1: along + w / 2 };
      }));
    }
    d.trusses(W, D, H, top, o.beams ?? Math.max(2, Math.round(D / 3.2)));
  } else vault(r, H, o.ridge ?? H + 2, o.ceilLook);
}
export function portal(r: Room, c: V3, u: V3, v: V3, hw: number, hh: number, panes: number) {
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  r.k.portals.push({ c, u, v, n, hw, hh, clear: 0.8, arch: 0, bars: [(hw * 2) / panes, (hh * 2) / 3, 0], view: 0 });
  // Iron glazing bars across the hole.
  for (let i = 1; i < panes; i++) { const t = -hw + (hw * 2 * i) / panes; r.k.cord('plain', [[c[0] + u[0] * t - v[0] * hh, c[1] + u[1] * t - v[1] * hh, c[2] + u[2] * t - v[2] * hh], [c[0] + u[0] * t + v[0] * hh, c[1] + u[1] * t + v[1] * hh, c[2] + u[2] * t + v[2] * hh]], 0.018, METAL.IRON, 4); }
  for (let i = 1; i < 3; i++) { const t = -hh + (hh * 2 * i) / 3; r.k.cord('plain', [[c[0] + v[0] * t - u[0] * hw, c[1] + v[1] * t - u[1] * hw, c[2] + v[2] * t - u[2] * hw], [c[0] + v[0] * t + u[0] * hw, c[1] + v[1] * t + u[1] * hw, c[2] + v[2] * t + u[2] * hw]], 0.018, METAL.IRON, 4); }
}
function sky(r: Room, o: Shell, H: number) {
  return (o.skylights ?? []).map(([x, z, w, dep]) => {
    portal(r, [x, H + 0.05, z], [1, 0, 0], [0, 0, 1], w / 2, dep / 2, 4);
    return { a0: x - w / 2 + r.W / 2, a1: x + w / 2 + r.W / 2, b0: z - dep / 2 + r.D / 2, b1: z + dep / 2 + r.D / 2 };
  });
}
export function spans(a: number, b: number, cuts: [number, number][]) {
  const out: [number, number][] = [];
  let s = a;
  for (const [c0, c1] of [...cuts].sort((x, y) => x[0] - y[0])) { if (c0 > s + 0.05) out.push([s, Math.min(b, c0)]); s = Math.max(s, c1); }
  if (b > s + 0.05) out.push([s, b]);
  return out;
}
/** A moulding along a wall, `deep` out from it. */
function strip(r: Room, s: Side, at: number, a: number, b: number, y: number, h: number, deep: number, look: Look, surf: Surf = 'joinery') {
  const len = b - a, mid = (a + b) / 2, i = s === 'w' || s === 'n' ? 1 : -1;
  if (s === 'w' || s === 'e') r.k.box(surf, deep, h, len, at + (i * deep) / 2, y, mid, { solid: false, ...look });
  else r.k.box(surf, len, h, deep, mid, y, at + (i * deep) / 2, { solid: false, ...look });
}
/** Joiner's panelling: stiles, rails, raised fields and a cap. */
export function panelling(r: Room, s: Side, at: number, half: number, h: number, cuts: V3[], look: Look = {}) {
  const { k } = r, L: Look = { tint: '#9c8268', rough: 0.8, solid: false, ...look }, flat = s === 'w' || s === 'e', ry = s === 'w' ? Math.PI / 2 : s === 'e' ? -Math.PI / 2 : s === 's' ? Math.PI : 0;
  const lows = cuts.filter((c) => c[2] < h).map((c) => [c[0], c[1]] as [number, number]);
  for (const [a, b] of spans(-half, half, lows)) {
    const len = b - a, n = Math.max(1, Math.round(len / 0.72));
    k.at(flat ? at : (a + b) / 2, flat ? (a + b) / 2 : at, ry, () => {
      k.box('joinery', len, h, 0.03, 0, h / 2, 0.015, { ...L, solid: true, edge: 0, shade: 0.9 });
      k.box('joinery', len, 0.16, 0.055, 0, 0.08, 0.03, L); k.box('joinery', len, 0.09, 0.05, 0, h - 0.07, 0.03, L); k.box('joinery', len, 0.035, 0.09, 0, h, 0.045, L);
      for (let i = 0; i <= n; i++) k.box('joinery', 0.08, h - 0.2, 0.045, Math.min(len / 2 - 0.04, Math.max(-len / 2 + 0.04, -len / 2 + (len * i) / n)), h / 2 + 0.02, 0.028, L);
      for (let i = 0; i < n; i++) k.box('joinery', len / n - 0.2, h - 0.42, 0.03, -len / 2 + (len * (i + 0.5)) / n, h / 2 + 0.03, 0.032, { ...L, edge: 0.013 });
    });
  }
}
function gable(r: Room, s: 'n' | 's', at: number, eave: number, ridge: number, T: number, wall: Surf, look?: Look) {
  const { k, W } = r, i = s === 'n' ? 1 : -1, steps = 14;
  // (courses of masonry stepping up behind the slope)
  for (let j = 0; j < steps; j++) { const y0 = eave + ((ridge - eave) * j) / steps, h = (ridge - eave) / steps, w = W * (1 - j / steps) + 0.1; k.box(wall, w, h, T, 0, y0 + h / 2, at - (i * T) / 2, { ...look, edge: 0 }); }
}
/** A barrel vault from side wall to side wall, with stone ribs. */
export function vault(r: Room, spring: number, crown: number, look: Look = {}, ribs = Math.max(2, Math.round(r.D / 3)), surf: Surf = 'limewash') {
  const { k, W, D } = r, rise = crown - spring, arc = (a: number): [number, number] => [-Math.cos(a * Math.PI) * (W / 2), spring + Math.sin(a * Math.PI) * rise];
  k.sheet(surf, 28, Math.round(D / 0.8), (a, b) => { const [x, y] = arc(a); return [x, y, -D / 2 - 0.3 + (D + 0.6) * b]; }, { tint: '#d9cfbe', ...look, solid: false }, [W / 2 + rise * 2, D], false);
  // A roof a hand above it, never seen: it throws its shadow from far enough off to close the seam along the end walls.
  k.sheet(surf, 14, 1, (a, b) => { const [x, y] = arc(a), g = Math.PI * a; return [x - Math.cos(g) * 0.3, y + Math.sin(g) * 0.3, -D / 2 - 0.5 + (D + 1) * b]; }, { solid: false }, [1, 1], false);
  // The solver sees it as a dozen flat courses.
  for (let i = 0; i < 12; i++) { const [x0, y0] = arc(i / 12), [x1, y1] = arc((i + 1) / 12), l = Math.hypot(x1 - x0, y1 - y0); k.at((x0 + x1) / 2, 0, 0, () => k.block(l + 0.1, 0.2, D, 0, 0.12, 0, 0, [0.5, 0.46, 0.4]), (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0)); }
  for (const z of [-1, 1]) for (let i = 0; i < 28; i++) { const [x0, y0] = arc(i / 28), [x1, y1] = arc((i + 1) / 28), zz = z * D / 2; k.sheet(surf, 1, 1, (a, b) => { const x = x0 + (x1 - x0) * a, y = y0 + (y1 - y0) * a; return [x, spring + (y + 0.3 - spring) * b, zz]; }, { tint: '#d9cfbe', ...look, solid: false }, [Math.abs(x1 - x0), rise], z > 0); }
  for (let j = 0; j < ribs; j++) {
    const z = -D / 2 + (D * (j + 0.5)) / ribs, pts = Array.from({ length: 21 }, (_, i) => arc(i / 20));
    for (let i = 0; i < 20; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0); k.at((x0 + x1) / 2, z, 0, () => k.box('plain', l + 0.02, 0.24, 0.34, 0, -0.1, 0, { tint: '#b3a48c', edge: 0.03, solid: false }), (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0)); }
    for (const s of [-1, 1]) { k.box('plain', 0.3, spring, 0.42, s * (W / 2 - 0.1), spring / 2, z, { tint: '#b3a48c', edge: 0.03 }); k.box('plain', 0.44, 0.18, 0.56, s * (W / 2 - 0.14), spring - 0.05, z, { tint: '#b3a48c', edge: 0.04 }); k.box('plain', 0.42, 0.34, 0.54, s * (W / 2 - 0.14), 0.17, z, { tint: '#a39580', edge: 0.03 }); }
  }
}
/** A turned stone column with a moulded foot and head. */
export function column(r: Room, x: number, z: number, h: number, rad = 0.26, look: Look = { tint: '#bcae98' }) {
  const { k } = r;
  k.box('plain', rad * 3, 0.16, rad * 3, x, 0.08, z, { ...look, edge: 0.02 });
  k.lathe('plain', [[rad * 1.4, 0.16], [rad * 1.42, 0.22], [rad * 1.1, 0.3], [rad * 1.25, 0.36], [rad, 0.42], [rad * 1.02, h * 0.4], [rad * 0.88, h - 0.5], [rad * 1.02, h - 0.46], [rad * 0.94, h - 0.4], [rad * 1.35, h - 0.2], [rad * 1.4, h - 0.16]], x, 0, z, look, 22);
  k.box('plain', rad * 3, 0.16, rad * 3, x, h - 0.08, z, { ...look, edge: 0.02 });
  r.solid(rad * 2.2, h, rad * 2.2, x, h / 2, z);
}
/** Round arches carried from column to column along z (at x), their wall filled up to `top`. */
export function arcade(r: Room, x: number, zs: number[], spring: number, top: number, deep = 0.42, look: Look = { tint: '#cdbfa8' }) {
  const { k } = r;
  for (let i = 0; i + 1 < zs.length; i++) {
    const a = zs[i], b = zs[i + 1], m = (a + b) / 2, R = (b - a) / 2 - 0.2, n = 24;
    for (let j = 0; j < n; j++) {
      const t0 = (j / n) * Math.PI, t1 = ((j + 1) / n) * Math.PI, z0 = m - Math.cos(t0) * R, z1 = m - Math.cos(t1) * R, y = spring + Math.max(Math.sin(t0), Math.sin(t1)) * R;
      k.box('limewash', deep - 0.01, top - y, z1 - z0 + 0.002, x, (top + y) / 2, (z0 + z1) / 2, { ...look, edge: 0 });
    }
    for (const s of [-1, 1]) k.sheet('limewash', 24, 4, (u, v) => { const t = Math.PI * u, y = spring + Math.sin(t) * R; return [x + (s * deep) / 2, y + (top - y) * v, m - s * Math.cos(t) * -R]; }, { ...look, solid: false }, [R * 2, top - spring], false);
    const pts: V3[] = Array.from({ length: 17 }, (_, j) => { const t = (j / 16) * Math.PI; return [x, spring + Math.sin(t) * (R + 0.03), m - Math.cos(t) * (R + 0.03)]; });
    for (let j = 0; j < 16; j++) k.beam('plain', pts[j], pts[j + 1], deep + 0.1, 0.2, { tint: '#b3a48c', solid: false }, 0.002);
  }
  for (const z of zs) k.box('limewash', deep, top - spring, 0.42, x, (top + spring) / 2, z, { ...look, edge: 0 });
}
/** A straight stair: treads on strings with a turned rail. Runs toward -z as it climbs, from (x, z0). */
export function stair(r: Room, x: number, z0: number, w: number, steps: number, run: number, rise: number, rail: -1 | 0 | 1 = 0, look: Look = { tint: '#b39c84' }) {
  const { k } = r;
  for (let i = 0; i < steps; i++) {
    const y = (i + 1) * rise, z = z0 - i * run - run / 2;
    k.box('joinery', w, 0.05, run + 0.04, x, y - 0.025, z, { ...look, rough: 0.7 });
    k.box('joinery', w - 0.06, rise - 0.04, 0.024, x, y - rise / 2 - 0.03, z + run / 2 - 0.02, { ...look, shade: 0.8 });
    if (rail) k.lathe('joinery', [[0, 0], [0.022, 0], [0.03, 0.1], [0.018, 0.2], [0.028, 0.5], [0.016, 0.78], [0.022, 0.86], [0, 0.86]], x + rail * (w / 2 - 0.05), y, z, look, 7);
  }
  const top = steps * rise, z1 = z0 - steps * run;
  for (const s of [-1, 1]) k.beam('joinery', [x + s * (w / 2 + 0.02), 0, z0 - 0.02], [x + s * (w / 2 + 0.02), top - 0.12, z1], 0.06, 0.26, look, 0.003);
  if (rail) k.beam('joinery', [x + rail * (w / 2 - 0.05), rise + 0.88, z0 - run / 2], [x + rail * (w / 2 - 0.05), top + 0.88, z1 + run / 2], 0.075, 0.06, { ...look, rough: 0.6 }, 0.003);
}
/** A balustrade between two points at height y. */
export function railing(r: Room, a: [number, number], b: [number, number], y: number, h = 1, look: Look = { tint: '#b39c84' }, iron = false) {
  const { k } = r, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / (iron ? 0.16 : 0.22)));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
    if (iron) k.cyl('plain', 0.009, h, x, y + h / 2, z, METAL.IRON, 5); else k.lathe('joinery', [[0, 0], [0.022, 0], [0.03, 0.1], [0.018, 0.2], [0.03, h * 0.52], [0.016, h * 0.86], [0.022, h - 0.04], [0, h - 0.04]], x, y, z, look, 7);
  }
  k.beam(iron ? 'plain' : 'joinery', [a[0], y + h, a[1]], [b[0], y + h, b[1]], iron ? 0.05 : 0.08, iron ? 0.025 : 0.06, iron ? METAL.IRON : { ...look, rough: 0.6 }, 0.002);
  k.beam(iron ? 'plain' : 'joinery', [a[0], y + 0.05, a[1]], [b[0], y + 0.05, b[1]], 0.06, 0.05, iron ? METAL.IRON : look, 0.002);
}
/** Lay a table, stand benches at it, and tell the game where to sit. */
export function tableSet(r: Room, x: number, z: number, w: number, dep: number, ry = 0, o: { benches?: boolean; laid?: number; stools?: number; turned?: boolean } = {}) {
  const { k, d } = r, c = Math.cos(ry), s = Math.sin(ry);
  k.at(x, z, ry, () => {
    const y = d.table(w, dep, { turned: o.turned });
    d.laid(w, dep, y, o.laid ?? 1);
    if (o.benches !== false) for (const e of [-1, 1]) k.at((k.rnd() - 0.5) * 0.12, e * (dep / 2 + 0.3), (k.rnd() - 0.5) * 0.06, () => d.bench(w - 0.14));
    for (let i = 0; i < (o.stools ?? 0); i++) d.stool((i % 2 ? 1 : -1) * (w / 2 + 0.3), (k.rnd() - 0.5) * 0.4);
  });
  const e = dep / 2 + 0.3, q = Math.min(0.4, w / 4);
  if (o.benches !== false) { r.seat(x - q * c + e * s, z + q * s + e * c, Math.PI + ry); r.seat(x + q * c - e * s, z - q * s - e * c, ry); }
}
export { CLOTH };
