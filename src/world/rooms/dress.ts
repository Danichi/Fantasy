import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import type { Hole, Look, RoomKit } from './kit';
import type { PropName } from './props';
import { pictured } from './stuff';

// The things rooms are dressed with, a size up from the kit's boxes and turned
// legs: windows, hearths, laid tables, stocked shelves, ropes and rugs. Every
// room of Port Aurelle is put together from these (rooms/aurelle.ts), and the
// other towns' furniture uses them too.

type V3 = [number, number, number];
export type Side = 'w' | 'e' | 'n' | 's';
/** Colours of dyed cloth, book leather, glass and glaze. */
export const CLOTH = { madder: '#7e2620', indigo: '#23395f', olive: '#4c5a2a', ochre: '#a9742a', plum: '#4e2744', cream: '#d8c9a4', teal: '#1f5a5c', rust: '#8c4524' };
const LEATHER = ['#5e3324', '#3a4250', '#434a36', '#6e5234', '#4a3a3e', '#80684a', '#3a4a48', '#57302a', '#96806a', '#33291f', '#705a40', '#4d3a2a'];
const GLASS = ['#1d3a22', '#2c4a2a', '#5a3312', '#1c2f3c', '#6a4a16', '#3b1a18', '#8aa39a'];
const GLAZE = ['#c9b793', '#8a5a34', '#b7a98c', '#56707a', '#7a3f2a', '#d9d2c0', '#4c5e4a'];
const IRON: Look = { tint: '#24262a', metal: 0.85, rough: 0.46 }, BRASS: Look = { tint: '#c79a4a', metal: 1, rough: 0.26 }, STEEL: Look = { tint: '#9a9ea4', metal: 1, rough: 0.3 };
export const METAL = { IRON, BRASS, STEEL };
export interface WindowStyle {
  w: number; y0: number; y1: number;
  /** how much of the top is a round arch */
  arch?: number;
  /** panes across and up */
  cols?: number; rows?: number;
  /** iron or lead bars instead of timber */
  iron?: boolean;
  curtain?: string | false;
  /** ivy reaching in over the sill, 0..1 */
  ivy?: number;
  /** things on the sill */
  sill?: boolean;
  frame?: Look;
  clear?: number;
}
/** How a thing in the way of people is told to the physics (interior.ts). */
export type Solid = (w: number, h: number, d: number, x: number, y: number, z: number, ry?: number) => void;

export class Dresser {
  constructor(readonly k: RoomKit, private readonly solidAt: Solid) {}
  /** A solid in the frame being built. */
  solid(w: number, h: number, d: number, x = 0, y = h / 2, z = 0, ry = 0) {
    const p = this.k.here(x, y, z), q = this.k.here(x + 1, y, z), a = Math.atan2(-(q.z - p.z), q.x - p.x);
    this.solidAt(w, h, d, p.x, p.y, p.z, a + ry);
  }

  // ---- walls and windows ------------------------------------------------------------------
  holes(at: number[], s: WindowStyle): Hole[] {
    return at.map((a) => ({ at: a, w: s.w, y0: s.y0, y1: s.y1, arch: s.arch, clear: s.clear }));
  }
  /** Frames, bars, sills and curtains for windows already cut in a wall (inner face at `at`, `thick` deep). */
  windows(side: Side, at: number, thick: number, places: number[], s: WindowStyle) {
    const { k } = this, flat = side === 'w' || side === 'e', ry = side === 'w' ? Math.PI / 2 : side === 'e' ? -Math.PI / 2 : side === 's' ? Math.PI : 0;
    const cols = s.cols ?? 2, rows = s.rows ?? 3, h = s.y1 - s.y0, arch = s.arch ?? 0, bar = s.iron ? 0.026 : 0.045, frame: Look = s.frame ?? (s.iron ? IRON : { tint: '#8a7a68' }), surf = s.iron ? 'plain' : 'joinery';
    for (const p of k.portals) {
      const along = flat ? p.c[2] : p.c[0], mine = flat ? Math.abs(p.c[0] - at) < thick + 0.01 : Math.abs(p.c[2] - at) < thick + 0.01;
      if (mine && places.some((q) => Math.abs(q - along) < 0.01)) p.bars = [s.w / cols, h / rows, 0];
    }
    // In each window's own frame: x across, z into the room.
    for (const a of places) k.at(flat ? at : a, flat ? a : at, ry, () => {
      const deep = -thick * 0.62, spring = s.y1 - arch, r = s.w / 2, L: Look = { ...frame, solid: false };
      const top = (x: number) => (arch ? spring + arch * Math.sqrt(Math.max(0, 1 - (x / r) ** 2)) : s.y1);
      for (const sx of [-1, 1]) k.box(surf, 0.07, spring - s.y0, 0.09, sx * (r - 0.03), (s.y0 + spring) / 2, deep, L);
      k.box(surf, s.w, 0.08, 0.1, 0, s.y0 + 0.04, deep, L);
      if (!arch) k.box(surf, s.w, 0.07, 0.09, 0, s.y1 - 0.035, deep, L);
      else {
        const pts: V3[] = [];
        for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI; pts.push([-Math.cos(t) * (r - 0.03), spring + Math.sin(t) * (arch - 0.03), deep]); }
        k.cord(surf, pts, 0.045, L, 4);
      }
      for (let i = 1; i < cols; i++) { const x = -r + (s.w * i) / cols, y = arch && !s.iron ? Math.min(top(x), spring) : top(x); k.box(surf, bar, y - s.y0, bar, x, (y + s.y0) / 2, deep, L); }
      for (let j = 1; j < rows; j++) {
        const y = s.y0 + (h * j) / rows, half = arch && y > spring ? r * Math.sqrt(Math.max(0, 1 - ((y - spring) / arch) ** 2)) : r;
        if (half > 0.1) k.box(surf, half * 2, bar, bar, 0, y, deep, L);
      }
      if (arch && !s.iron) {
        // A fan of glazing bars in the round head.
        k.box(surf, s.w, bar * 1.4, bar * 1.4, 0, spring, deep, L);
        for (let i = 1; i < 6; i++) { const t = (i / 6) * Math.PI; k.cord(surf, [[-Math.cos(t) * r * 0.26, spring + Math.sin(t) * arch * 0.26, deep], [-Math.cos(t) * r * 0.97, spring + Math.sin(t) * arch * 0.97, deep]], bar / 2, L, 4); }
        const pts: V3[] = [];
        for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; pts.push([-Math.cos(t) * r * 0.27, spring + Math.sin(t) * arch * 0.27, deep]); }
        k.cord(surf, pts, bar / 2, L, 4);
      }
      // A sill of worn stone or board, and what gathers on it.
      k.box('joinery', s.w + 0.24, 0.06, thick * 0.5 + 0.16, 0, s.y0 - 0.03, -thick * 0.2 + 0.08, { tint: '#b7a894' });
      if (s.sill !== false && k.rnd() < 0.85) this.sillThings(s.w, s.y0, 0.02);
      if (s.ivy) this.ivy(-r, s.y0, deep, s.w, h, s.ivy);
      if (s.curtain) this.curtains(s.w, s.y0 - 0.15, s.y1 + 0.12, 0.1, s.curtain);
    });
  }
  private sillThings(w: number, y: number, z: number) {
    const { k } = this, n = 1 + Math.floor(k.rnd() * 2);
    for (let i = 0; i < n; i++) {
      const x = (k.rnd() - 0.5) * (w - 0.35), r = k.rnd();
      if (r < 0.3) this.bottle(x, y, z);
      else if (r < 0.5) this.pot(x, y, z, 0.8);
      else if (r < 0.7) this.candle(x, y, z, false);
      else this.stack(x, y, z, 2 + Math.floor(k.rnd() * 3));
    }
  }
  /** Leaves that came in over the frame and stayed. */
  ivy(x0: number, y0: number, z: number, w: number, h: number, much: number) {
    const { k } = this, side = k.rnd() < 0.5 ? 0 : 1;
    for (let v = 0; v < 2 + much * 3; v++) {
      let x = x0 + (side ? w - 0.05 : 0.05) + (k.rnd() - 0.5) * 0.12, y = y0 + h * (0.5 + 0.5 * k.rnd()), zz = z + 0.05;
      const pts: V3[] = [[x, y, zz]];
      for (let i = 0; i < 9 + much * 8; i++) {
        x += (k.rnd() - 0.5) * 0.13 + (side ? -0.012 : 0.012); y -= 0.05 + k.rnd() * 0.07; zz = Math.min(z + 0.42, zz + 0.02 * k.rnd() + 0.006);
        if (y < y0 - 0.5) break;
        pts.push([x, y, zz]);
        for (let l = 0; l < 3; l++) this.leaf(x + (k.rnd() - 0.5) * 0.12, y + (k.rnd() - 0.5) * 0.08, zz + k.rnd() * 0.07, 0.045 + k.rnd() * 0.045);
      }
      if (pts.length > 1) k.cord('plain', pts, 0.006, { tint: '#4a3a22', solid: false }, 3);
    }
  }
  leaf(x: number, y: number, z: number, s: number) {
    const { k } = this, a = k.rnd() * 6.28, b = (k.rnd() - 0.5) * 1.6, tint = k.pick(['#3f5a22', '#53702c', '#2f4a1e', '#6d7f34', '#7d7a30']);
    const c = Math.cos(a), t = Math.sin(a), n = Math.sin(b), m = Math.cos(b);
    k.sheet('cloth', 2, 2, (u, v) => {
      const p = (u - 0.5) * 2 * s * (1 - Math.abs(v - 0.4) * 1.1), q = (v - 0.5) * 2 * s, f = Math.abs(u - 0.5) * s * 0.7;
      return [x + p * c - q * t * m, y + p * t + q * c * m, z + f + q * n];
    }, { tint, rough: 0.55, solid: false }, [s, s]);
  }
  curtains(w: number, y0: number, y1: number, z: number, colour: string) {
    const { k } = this;
    k.cyl('plain', 0.018, w + 0.5, 0, y1 + 0.03, z, { ...BRASS, solid: false }, 8, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      const wide = 0.3 + k.rnd() * 0.12, x0 = s * (w / 2 + 0.16), tie = y0 + (y1 - y0) * 0.38, ph = k.rnd() * 6;
      k.sheet('linen', 22, 10, (a, b) => {
        const y = y1 - (y1 - y0) * b, pinch = 1 - 0.55 * Math.exp(-(((y - tie) / 0.35) ** 2));
        const x = x0 - s * (a * wide * pinch + 0.12 * (1 - pinch) * -1);
        return [x, y, z + Math.sin(a * 21 + ph) * 0.028 * pinch + Math.sin(b * 5 + a * 4) * 0.012];
      }, { tint: colour, solid: false }, [wide * 2, y1 - y0], s > 0);
      k.lathe('plain', [[0.05, -0.02], [0.06, 0], [0.05, 0.02]], x0 - s * wide * 0.27, tie, z, { ...BRASS, solid: false }, 8);
    }
  }

  /** The front door from inside: planks, straps, a latch, daylight under it. */
  door(z: number, w: number, h: number, wall: number, look: Look = {}) {
    const { k } = this, zz = z + wall * 0.55;
    const n = Math.max(3, Math.round(w / 0.2));
    for (let i = 0; i < n; i++) k.box('boards', w / n - 0.006, h - 0.03, 0.05, -w / 2 + (w * (i + 0.5)) / n, h / 2 + 0.015, zz, { tint: '#8d7a66', ...look, solid: i === 0 ? undefined : false });
    k.block(w, h, 0.05, 0, h / 2, zz);
    for (const y of [h * 0.2, h * 0.8]) k.box('plain', w * 0.86, 0.07, 0.014, -0.04, y, zz - 0.032, IRON);
    k.lathe('plain', [[0.0, 0], [0.05, 0.004], [0.05, 0.012], [0.018, 0.02], [0.016, 0.045], [0.034, 0.06], [0.03, 0.08], [0, 0.084]], w * 0.36, h * 0.46, zz - 0.026, BRASS, 12, -Math.PI / 2);
    for (const s of [-1, 1]) k.beam('joinery', [s * (w / 2 + 0.08), 0, z - 0.02], [s * (w / 2 + 0.08), h + 0.08, z - 0.02], 0.17, 0.2, { tint: '#9b8a76' });
    k.beam('joinery', [-w / 2 - 0.22, h + 0.1, z - 0.02], [w / 2 + 0.22, h + 0.1, z - 0.02], 0.2, 0.22, { tint: '#9b8a76' });
    // Pegs with coats by the door.
    k.at(w / 2 + 0.75, z, Math.PI, () => this.pegs(0.9, 1.72));
  }
  pegs(w: number, y: number) {
    const { k } = this;
    k.box('joinery', w, 0.1, 0.03, 0, y, 0.015, {});
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / 4;
      k.cyl('joinery', 0.012, 0.1, x, y, 0.07, {}, 6, Math.PI / 2);
      if (k.rnd() < 0.6) this.coat(x, y - 0.02, 0.09, k.pick(Object.values(CLOTH)));
    }
  }
  /** A coat on its peg: hung by the collar, shoulders fallen in, sleeves down the sides, the skirts in folds. */
  coat(x: number, y: number, z: number, tint: string) {
    const { k } = this, len = 0.85 + k.rnd() * 0.3, ph = k.rnd() * 6, look: Look = { tint, solid: false, rough: 1 };
    const body = (a: number, b: number): V3 => {
      const q = (a - 0.5) * Math.PI * 1.1, w = 0.045 + 0.125 * Math.min(1, b * 3.2) ** 0.7 + 0.055 * b, deep = 0.035 + 0.06 * Math.min(1, b * 4) + 0.03 * b, fold = Math.sin(a * 21 + ph) * 0.017 * Math.min(1, b * 1.6) + Math.sin(a * 9 + b * 5 + ph) * 0.012;
      return [x + Math.sin(q) * (w + fold * 0.5), y - b * len - Math.sin(a * 12 + ph) * 0.012 * b, z - 0.07 + Math.max(0, Math.cos(q)) * (deep + fold) + 0.012];
    };
    k.sheet('linen', 44, 16, body, look, [0.62, len]);
    // The edge of the front, a collar, the sleeves.
    k.cord('linen', Array.from({ length: 13 }, (_, i) => { const p = body(0.56, 0.02 + (i / 12) * 0.96); return [p[0], p[1], p[2] + 0.002] as V3; }), 0.007, look, 5);
    k.sheet('linen', 14, 3, (a, b) => { const q = (a - 0.5) * 4.4, w = 0.052 + b * 0.028; return [x + Math.sin(q) * w, y + 0.012 - b * 0.055, z - 0.045 + Math.cos(q) * w * 0.75]; }, { ...look, shade: 0.85 }, [0.3, 0.07]);
    for (const s of [-1, 1]) k.cord('linen', [[x + s * 0.085, y - 0.08, z - 0.03], [x + s * 0.165, y - 0.2, z - 0.025], [x + s * 0.19, y - 0.4, z - 0.01 + 0.02 * k.rnd()], [x + s * (0.18 + 0.02 * k.rnd()), y - 0.62, z + 0.012]], 0.043, { ...look, shade: 0.92 }, 10);
    for (let i = 0; i < 5; i++) { const p = body(0.535, 0.16 + i * 0.13); k.cyl('plain', 0.009, 0.006, p[0], p[1], p[2] + 0.006, METAL.BRASS, 8, Math.PI / 2); }
  }

  // ---- overhead --------------------------------------------------------------------------------
  /** Beams across a ceiling, on corbels, with rafters over them if there is height. */
  beams(W: number, D: number, y: number, n: number, size = 0.24, look: Look = { tint: '#a8967f' }) {
    const { k } = this;
    for (let i = 0; i < n; i++) {
      const z = -D / 2 + (D * (i + 0.5)) / n;
      k.beam('joinery', [-W / 2 - 0.05, y - size / 2, z], [W / 2 + 0.05, y - size / 2, z], size, size, look, 0.016);
      for (const s of [-1, 1]) k.at(s * W / 2, z, 0, () => {
        k.box('joinery', 0.24, 0.12, size * 0.8, -s * 0.12, y - size - 0.05, 0, look);
        k.beam('joinery', [-s * 0.02, y - size - 0.62, 0], [-s * 0.56, y - size - 0.02, 0], 0.11, 0.13, look);
      });
    }
  }
  joists(W: number, D: number, y: number, gap = 0.62, look: Look = { tint: '#97846e' }) {
    const n = Math.round(W / gap);
    for (let i = 0; i <= n; i++) this.k.beam('joinery', [-W / 2 + (W * i) / n, y - 0.05, -D / 2], [-W / 2 + (W * i) / n, y - 0.05, D / 2], 0.09, 0.1, { ...look, solid: false }, 0.006);
  }
  /** An open roof: king-post trusses under two slopes. */
  trusses(W: number, D: number, eave: number, ridge: number, n: number, look: Look = { tint: '#9f8c74' }) {
    const { k } = this;
    for (let i = 0; i < n; i++) {
      const z = -D / 2 + (D * (i + 0.5)) / n;
      k.beam('joinery', [-W / 2, eave, z], [W / 2, eave, z], 0.26, 0.3, look, 0.018);
      k.beam('joinery', [0, eave, z], [0, ridge - 0.1, z], 0.2, 0.2, look);
      for (const s of [-1, 1]) {
        k.beam('joinery', [s * W / 2, eave + 0.05, z], [0, ridge - 0.12, z], 0.18, 0.22, look);
        k.beam('joinery', [s * 0.1, eave + 0.25, z], [s * W * 0.25, (eave + ridge) / 2 - 0.1, z], 0.13, 0.13, look);
        k.beam('joinery', [s * (W / 2 - 0.05), eave - 0.9, z], [s * (W / 2 - 0.95), eave - 0.1, z], 0.13, 0.15, look);
      }
    }
    for (const s of [-1, 1]) for (const f of [0.33, 0.68]) k.beam('joinery', [s * (W / 2) * (1 - f), eave + (ridge - eave) * f - 0.02, -D / 2], [s * (W / 2) * (1 - f), eave + (ridge - eave) * f - 0.02, D / 2], 0.13, 0.14, look);
    k.beam('joinery', [0, ridge - 0.1, -D / 2], [0, ridge - 0.1, D / 2], 0.16, 0.2, look);
  }

  // ---- fire and candlelight ----------------------------------------------------------------------
  /** A candle; lit ones burn (and light the room if `bright`). */
  candle(x: number, y: number, z: number, lit = true, bright = 0) {
    const { k } = this, h = 0.06 + k.rnd() * 0.1;
    k.lathe('plain', [[0, 0], [0.038, 0], [0.046, 0.012], [0.03, 0.01], [0.021, 0.014], [0.02, h], [0.012, h + 0.004], [0, h + 0.001]], x, y, z, { tint: '#e2d3ac', rough: 0.5, glow: lit ? 0.12 : 0, solid: false }, 8);
    if (lit) k.flame(x, y + h + 0.033, z, 0.07, 0);
    if (bright) k.lamp(x, y + h + 0.05, z, bright, '#ffc48c', 0.04);
  }
  /** Three to seven candles run together in their own wax. */
  candles(x: number, y: number, z: number, n = 4, bright = 1.2) {
    const { k } = this;
    for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.05 * Math.sqrt(i); this.candle(x + Math.cos(a) * r, y, z + Math.sin(a) * r, true); }
    k.lathe('plain', [[0, 0], [0.1, 0], [0.11, 0.006], [0.05, 0.016], [0, 0.016]], x, y, z, { tint: '#d9c89c', rough: 0.5, solid: false }, 9);
    k.lamp(x, y + 0.2, z, bright, '#ffc48c', 0.08);
  }
  /** A branched brass candlestick from the prop file, its candles lit. */
  candelabrum(x: number, y: number, z: number, arms: 1 | 3 | 5, ry = 0, bright = 1.6) {
    const { k } = this, name = `candle${arms}` as PropName, s = k.prop(name, x, y, z, ry);
    k.at(x, z, ry, () => {
      if (arms === 1) k.flame(0, y + s.h + 0.02, 0, 0.07, 0);
      else for (const i of arms === 3 ? [-1, 0, 1] : [-1, -0.5, 0, 0.5, 1]) k.flame(i * (s.w / 2 - 0.02), y + s.h - (i ? 0.02 : -0.01), arms === 5 && Math.abs(i) === 0.5 ? s.d * 0.3 : 0, 0.07, 0);
    });
    k.lamp(x, y + s.h + 0.05, z, bright, '#ffc48c', 0.1);
  }
  /** An iron bracket on the wall (built facing +z), with a candle or a torch. */
  sconce(y: number, torch = false, bright = 2.4, cold = false) {
    const { k } = this;
    k.lathe('plain', [[0, 0], [0.07, 0], [0.075, 0.01], [0.05, 0.02], [0, 0.02]], 0, y, 0, IRON, 10, Math.PI / 2);
    k.cord('plain', [[0, y, 0.01], [0, y - 0.05, 0.09], [0, y - 0.03, 0.18], [0, y + 0.03, 0.2]], 0.012, IRON, 6);
    k.lathe('plain', [[0, 0], [0.035, 0], [0.07, 0.035], [0.074, 0.045], [0.03, 0.03], [0, 0.03]], 0, y + 0.02, 0.2, IRON, 10);
    if (torch) {
      k.cyl('joinery', 0.028, 0.34, 0, y + 0.1, 0.2, { tint: '#6a5644' }, 7, 0.12);
      k.flame(0, y + 0.42, 0.22, 0.3, cold ? 4 : 1);
      k.lamp(0, y + 0.42, 0.26, bright * 1.6, cold ? '#4fe0b4' : '#ffa055', 0.12);
    } else {
      this.candle(0, y + 0.045, 0.2);
      k.lamp(0, y + 0.2, 0.24, bright, '#ffc48c', 0.06);
    }
  }
  /** A lantern hung on a chain from the ceiling at `top`. */
  lantern(x: number, y: number, z: number, top: number, bright = 5, colour = '#ffb066') {
    const { k } = this, pts: V3[] = [];
    k.prop('lanternWood', x, y - 0.3, z, k.rnd() * 3, { s: 0.9 });
    for (let i = 0; i <= 5; i++) pts.push([x, y + 0.12 + ((top - y - 0.12) * i) / 5, z]);
    k.cord('plain', pts, 0.008, { ...IRON, solid: false }, 4);
    k.flame(x, y - 0.12, z, 0.09, 0);
    k.flame(x, y - 0.1, z, 0.34, 3);
    k.lamp(x, y - 0.12, z, bright, colour, 0.14);
  }
  /** A cartwheel of candles on chains: the light of a tavern or hall. */
  wheel(x: number, y: number, z: number, top: number, r = 0.75, n = 10, bright = 11) {
    const { k } = this, ring: V3[] = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; ring.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); }
    k.cord('joinery', ring, 0.05, { tint: '#8d7a66' }, 6);
    k.cord('plain', ring.map(([a, b, c]) => [a, b + 0.045, c] as V3), 0.02, IRON, 4);
    for (const a of [0, Math.PI / 2]) k.box('joinery', r * 2, 0.05, 0.07, x, y, z, { tint: '#8d7a66', solid: false }, 0, a);
    k.lathe('joinery', [[0, -0.1], [0.05, -0.09], [0.09, 0], [0.05, 0.1], [0.03, 0.2], [0, 0.2]], x, y, z, { solid: false }, 10);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; k.cord('plain', [[x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r], [x, Math.min(top, y + 1.1), z]], 0.009, IRON, 4); }
    k.cord('plain', [[x, Math.min(top, y + 1.1), z], [x, top, z]], 0.014, IRON, 5);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.candle(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); }
    k.note('candle wheel', x, y, z);
    for (const s of [-1, 1]) k.lamp(x + s * r * 0.6, y + 0.18, z, bright / 2, '#ffc48c', 0.4);
  }
  /** The great brass chandelier. */
  chandelier(x: number, y: number, z: number, top: number, s = 1, bright = 16) {
    const { k } = this, q = k.prop('chandelier', x, y, z, 0, { s });
    k.cord('plain', [[x, y + q.h - 0.05, z], [x, top, z]], 0.014, BRASS, 5);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = q.w * (i % 2 ? 0.46 : 0.3); k.flame(x + Math.cos(a) * r, y + q.h * (i % 2 ? 0.3 : 0.4), z + Math.sin(a) * r, 0.055 * s, 0); }
    for (let i = 0; i < 3; i++) { const a = i * 2.1; k.lamp(x + Math.cos(a) * q.w * 0.35, y + q.h * 0.42, z + Math.sin(a) * q.w * 0.35, bright / 3, '#ffa452', 0.3); }
  }
  /** A hearth standing against the wall behind it (built facing +z): brick mouth, hewn mantel, a fire. */
  hearth(w = 2.1, top = 3.4, forge = false) {
    const { k } = this, d = 0.78, open = w - 0.86, H = 1.18, stone: Look = { tint: '#c8b9a2' };
    this.solid(w, 2.4, d + 0.1, 0, 1.2, d / 2);
    k.box('flags', w + 0.5, 0.1, d + 0.62, 0, 0.05, d / 2 + 0.24, { tint: '#9a8e7e' });
    for (const s of [-1, 1]) {
      k.box('brick', 0.42, H + 0.1, d, s * (w / 2 - 0.21), 0.1 + (H + 0.1) / 2, d / 2, stone);
      k.box('flags', 0.5, 0.14, d + 0.08, s * (w / 2 - 0.21), 0.17, d / 2, { tint: '#a99c8a' });
    }
    k.box('brick', w, top - H - 0.55, d * 0.82, 0, (top + H + 0.55) / 2, d * 0.41, stone);
    k.box('brick', open, 0.36, d * 0.8, 0, H + 0.38, d * 0.4, stone);
    k.beam('joinery', [-w / 2 - 0.1, H + 0.3, d - 0.02], [w / 2 + 0.1, H + 0.3, d - 0.02], 0.2, 0.28, { tint: '#8f7a62' }, 0.02);
    k.box('joinery', w + 0.36, 0.07, 0.34, 0, H + 0.58, d + 0.02, { tint: '#a08a70' });
    // The fire back, black with years.
    k.box('brick', open, H, 0.12, 0, 0.1 + H / 2, 0.07, { tint: '#2a2320' });
    k.box('plain', open, 0.05, d * 0.7, 0, 0.13, d * 0.45, { tint: '#1a1412' });
    const lift = forge ? 0.6 : 0;
    if (forge) k.box('brick', open, 0.6, d * 0.9, 0, 0.4, d * 0.45, { tint: '#7a6a5c' });
    for (const s of [-1, 1]) { k.cyl('plain', 0.022, 0.3, s * open * 0.3, 0.26 + lift, d * 0.72, IRON, 7); k.box('plain', 0.03, 0.03, d * 0.6, s * open * 0.3, 0.24 + lift, d * 0.45, IRON); }
    for (let i = 0; i < 6; i++) k.lathe('joinery', [[0, -0.3], [0.05, -0.3], [0.058, 0], [0.048, 0.3], [0, 0.3]], (k.rnd() - 0.5) * open * 0.3, 0.24 + lift + i * 0.045, d * (0.4 + k.rnd() * 0.18), { tint: i < 3 ? '#4a3a2e' : '#2a201a', glow: i < 3 ? 0.25 : 0.05, solid: false }, 7, 0, (k.rnd() - 0.5) * 0.7, Math.PI / 2 + (k.rnd() - 0.5) * 0.3);
    for (let i = 0; i < 46; i++) { const a = k.rnd() * 6.3, r = Math.sqrt(k.rnd()); k.box('plain', 0.05, 0.035, 0.05, Math.cos(a) * r * open * 0.36, 0.17 + lift + k.rnd() * 0.04, d * 0.45 + Math.sin(a) * r * 0.2, { tint: '#ff5a14', glow: k.rnd() < 0.6 ? 3 + k.rnd() * 7 : 0.1, edge: 0, solid: false }, k.rnd() * 3, k.rnd() * 3); }
    for (let i = 0; i < 7; i++) k.flame((i - 3) * open * 0.085, 0.5 + lift + (i % 3) * 0.06 - Math.abs(i - 3) * 0.03, d * 0.45 + (i % 2) * 0.08, 0.34 + (i % 3) * 0.09, 2);
    k.lamp(0, 0.62 + lift, d * 0.72, forge ? 30 : 20, '#ff9650', 0.32);
    k.note(forge ? 'forge' : 'hearth', 0, 1, d);
    // Irons, a basket of logs, things along the mantel.
    k.at(w / 2 + 0.28, d * 0.7, 0, () => { for (let i = 0; i < 3; i++) k.cyl('plain', 0.009, 0.72, (i - 1) * 0.05, 0.37, 0, IRON, 6, 0.12, 0, (i - 1) * 0.06); });
    if (!forge) k.at(-w / 2 - 0.36, d * 0.75, 0.2, () => this.logs(0.5, 0.42));
    return H + 0.615;
  }
  logs(w: number, h: number) {
    const { k } = this, r = 0.055;
    k.prop('basket', 0, 0, 0, 0, { s: [w / 0.42, 0.9, 1] });
    for (let j = 0; j < Math.floor(h / (r * 1.8)); j++) for (let i = 0; i < Math.floor(w / (r * 2.1)); i++) k.cyl('joinery', r * (0.7 + k.rnd() * 0.35), 0.44, -w / 2 + r * 1.3 + i * r * 2 + (j % 2) * r, 0.08 + j * r * 1.75, (k.rnd() - 0.5) * 0.05, { tint: '#b39b7c', solid: false }, 7, Math.PI / 2, (k.rnd() - 0.5) * 0.12);
  }

  // ---- small things ------------------------------------------------------------------------------
  bottle(x: number, y: number, z: number, s = 1, tint = this.k.pick(GLASS)) {
    const { k } = this, r = 0.036 * s, h = (0.13 + k.rnd() * 0.06) * s, n = k.rnd() < 0.3 ? 1.35 : 1;
    k.lathe('plain', [[0, 0], [r * n * 0.9, 0], [r * n, 0.01], [r * n, h * 0.72], [r * 0.7, h], [r * 0.36, h * 1.12], [r * 0.34, h * 1.5], [r * 0.46, h * 1.51], [r * 0.46, h * 1.58], [0, h * 1.58]], x, y, z, { tint, rough: 0.07, glow: 0.012, solid: false }, 9);
    if (k.rnd() < 0.5) k.cyl('plain', r * n * 1.02, h * 0.3, x, y + h * 0.36, z, { tint: '#cdbd94', solid: false }, 9);
  }
  jar(x: number, y: number, z: number, s = 1) {
    const { k } = this, r = (0.05 + k.rnd() * 0.03) * s, h = (0.12 + k.rnd() * 0.12) * s, tint = k.pick(GLAZE);
    k.lathe('plain', [[0, 0], [r * 0.7, 0], [r, h * 0.35], [r * 0.95, h * 0.7], [r * 0.62, h * 0.92], [r * 0.7, h], [r * 0.5, h], [0, h * 0.99]], x, y, z, { tint, rough: 0.28, solid: false }, 10);
    if (k.rnd() < 0.5) k.lathe('linen', [[0, h * 1.05], [r * 0.6, h * 1.03], [r * 0.82, h * 0.9]].reverse() as [number, number][], x, y, z, { tint: '#d9c9a0', solid: false }, 10);
    else k.cyl('joinery', r * 0.66, 0.02, x, y + h + 0.01, z, { solid: false }, 10);
  }
  mug(x: number, y: number, z: number) {
    const { k } = this, pewter = k.rnd() < 0.5, look: Look = pewter ? { tint: '#8d8c88', metal: 0.9, rough: 0.36, solid: false } : { tint: k.pick(['#8a5a34', '#6a3c24', '#b7a98c']), rough: 0.3, solid: false }, h = 0.12;
    k.lathe('plain', [[0, 0], [0.045, 0], [0.047, 0.01], [0.04, 0.03], [0.038, h], [0.033, h], [0.033, 0.075], [0, 0.074]], x, y, z, look, 11);
    const a = k.rnd() * 6.3;
    k.at(x, z, a, () => k.cord('plain', [[0.036, 0.1, 0], [0.066, 0.095, 0], [0.072, 0.06, 0], [0.06, 0.035, 0], [0.038, 0.03, 0]], 0.0065, look, 5), y);
    k.cyl('plain', 0.032, 0.004, x, y + 0.077, z, { tint: k.rnd() < 0.5 ? '#6a3a10' : '#d9c79a', rough: 0.2, solid: false }, 9);
  }
  plate(x: number, y: number, z: number, food = true) {
    const { k } = this, look: Look = k.rnd() < 0.5 ? { tint: '#8d8c88', metal: 0.9, rough: 0.4, solid: false } : { tint: '#d6cbb0', rough: 0.3, solid: false };
    k.lathe('plain', [[0, 0], [0.07, 0], [0.12, 0.016], [0.122, 0.02], [0.07, 0.008], [0, 0.008]], x, y, z, look, 14);
    if (!food) return;
    const r = k.rnd();
    if (r < 0.35) k.prop('loaf', x, y + 0.01, z, k.rnd() * 6, { s: 0.8 });
    else if (r < 0.6) this.fish(x, y + 0.012, z, k.rnd() * 6, 0.2);
    else for (let i = 0; i < 3; i++) k.lathe('plain', [[0, 0], [0.022, 0.006], [0.026, 0.02], [0.018, 0.034], [0, 0.038]], x + Math.cos(i * 2.1) * 0.035, y + 0.008, z + Math.sin(i * 2.1) * 0.035, { tint: k.pick(['#8a6a34', '#b98a44', '#7a3a20']), rough: 0.6, solid: false }, 7);
  }
  fish(x: number, y: number, z: number, ry: number, len: number, tint = '#8b98a0') {
    this.k.at(x, z, ry, () => {
      const n = 10;
      this.k.sheet('cloth', 6, n, (a, b) => {
        const t = b, girth = len * 0.13 * (t < 0.82 ? Math.sin(Math.PI * Math.min(1, (t + 0.06) / 0.94)) ** 0.7 : 0.18 + (t - 0.82) * 4.2), f = a * Math.PI * 2, flat = t < 0.82 ? 0.55 : 0.1;
        return [(t - 0.5) * len, y + len * 0.07 * flat + Math.sin(f) * girth * flat, Math.cos(f) * girth];
      }, { tint, metal: 0.35, rough: 0.28, solid: false }, [len, len]);
    });
  }
  book(x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rz = 0, tint = this.k.pick(LEATHER)) {
    const { k } = this, t = 0.004;
    // Boards and spine, and the block of pages set back between them.
    k.at(x, z, ry, () => {
      k.box('leather', t, h, d, -w / 2 + t / 2, h / 2, 0, { tint: bright(tint), edge: 0, solid: false });
      k.box('leather', t, h, d, w / 2 - t / 2, h / 2, 0, { tint: bright(tint), edge: 0, solid: false });
      k.box('leather', w, h, t * 1.5, 0, h / 2, d / 2, { tint: bright(tint), edge: 0.003, solid: false });
      k.box('plain', w - t * 2, h - 0.012, d - 0.012, 0, h / 2, -0.002, { tint: '#cdbb92', edge: 0, solid: false });
    }, y, rz);
  }
  /** Books lying one on another. */
  stack(x: number, y: number, z: number, n = 3) {
    const { k } = this;
    for (let i = 0; i < n; i++) { const t = 0.025 + k.rnd() * 0.03, w = 0.15 + k.rnd() * 0.05, h = 0.2 + k.rnd() * 0.07, a = k.rnd() * 0.7 - 0.35;
      k.box('leather', w, t, h, x, y + t / 2, z, { tint: bright(k.pick(LEATHER)), edge: 0.004, solid: false }, 0, a);
      k.box('plain', w - 0.006, t * 0.7, h - 0.01, x + Math.cos(a) * 0.005, y + t / 2, z - Math.sin(a) * 0.005, { tint: '#cdbb92', edge: 0, solid: false }, 0, a);
      y += t;
    }
    return y;
  }
  /** A row of books on a shelf (spines toward +z), `len` along x from the middle. */
  row(len: number, y: number, depth: number, max: number, full = 0.94) {
    const { k } = this, book = spines();
    let x = -len / 2 + 0.01;
    while (x < len / 2 - 0.02) {
      if (k.rnd() > full) { x += 0.05 + k.rnd() * 0.16; continue; }
      // Sets stand together: a few volumes alike.
      const set = k.rnd() < 0.4 ? 3 + Math.floor(k.rnd() * 5) : 1, w = 0.022 + k.rnd() * 0.034, h = max * (0.62 + k.rnd() * 0.34), tint = k.pick(LEATHER), c = Math.floor(k.rnd() * 8), d = depth * (0.7 + k.rnd() * 0.25);
      for (let i = 0; i < set && x + w < len / 2; i++) {
        const heap = k.heap(book, { tint: new THREE.Color(tint).multiplyScalar(1.5), rough: 0.8 }), put = k.here(x + w / 2, y, 0), a = k.here(x + w / 2 + 1, y, 0).sub(put), f = k.here(x + w / 2, y, 1).sub(put), lean = set === 1 && k.rnd() < 0.06 ? 0.16 : 0, jut = (k.rnd() - 0.5) * 0.02;
        const p = (sx: number, sy: number, sz: number, nx: number, nz: number, ny: number, u: number, v: number) => {
          const lx = sx * w * 0.5 - sy * lean * h, z = (sz * d) / 2 + jut, Y = put.y + sy * h;
          return heap.vert(put.x + a.x * lx + f.x * z, Y, put.z + a.z * lx + f.z * z, a.x * nx + f.x * nz, ny, a.z * nx + f.z * nz, u, v);
        };
        const u0 = (c + 0.04) / 8, u1 = (c + 0.96) / 8, um = (u0 + u1) / 2;
        // A rounded spine, a top of pages, and sides where they show.
        const l0 = p(-1, 0, 0.86, -0.8, 0.6, 0, u0, 0), l1 = p(-1, 1, 0.86, -0.8, 0.6, 0, u0, 1), m0 = p(0, 0, 1, 0, 1, 0, um, 0), m1 = p(0, 1, 1, 0, 1, 0, um, 1), r0 = p(1, 0, 0.86, 0.8, 0.6, 0, u1, 0), r1 = p(1, 1, 0.86, 0.8, 0.6, 0, u1, 1);
        heap.quad(l0, m0, m1, l1); heap.quad(m0, r0, r1, m1);
        const s0 = p(1, 0, 0.86, 1, 0, 0, u1, 0.02), s1 = p(1, 1, 0.86, 1, 0, 0, u1, 0.02), s2 = p(1, 1, -1, 1, 0, 0, u1, 0.02), s3 = p(1, 0, -1, 1, 0, 0, u1, 0.02);
        heap.quad(s3, s2, s1, s0);
        const w0 = p(-1, 0, 0.86, -1, 0, 0, u0, 0.02), w1 = p(-1, 1, 0.86, -1, 0, 0, u0, 0.02), w2 = p(-1, 1, -1, -1, 0, 0, u0, 0.02), w3 = p(-1, 0, -1, -1, 0, 0, u0, 0.02);
        heap.quad(w0, w1, w2, w3);
        k.heap(book, { tint: '#ffffff', rough: 1 });
        const t0 = p(-1, 0.985, 0.84, 0, 0, 1, u0, 1), t1 = p(1, 0.985, 0.84, 0, 0, 1, u1, 1), t2 = p(1, 0.985, -1, 0, 0, 1, u1, 1), t3 = p(-1, 0.985, -1, 0, 0, 1, u0, 1);
        heap.tint.fill(150, t0 * 4, t3 * 4 + 4);
        heap.quad(t0, t1, t2, t3);
        x += w + 0.0015;
      }
    }
  }
  /** Open, a big one, on a desk or lectern. */
  openBook(x: number, y: number, z: number, ry = 0, s = 1) {
    const { k } = this;
    k.at(x, z, ry, () => {
      k.box('leather', 0.46 * s, 0.012, 0.32 * s, 0, 0.006, 0, { tint: bright('#4a2218'), solid: false });
      for (const e of [-1, 1]) k.sheet(papers(), 8, 1, (a, b) => { const t = e < 0 ? 1 - a : a; return [e * t * 0.215 * s, 0.016 + 0.034 * s * Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.8 * (1 - t * 0.5) + 0.004, (0.5 - b) * 0.3 * s]; }, { solid: false }, [1.5, 1.5], false, false);
    }, y);
  }
  /** Charts, letters, ledgers: a drawn sheet lying flat. */
  paper(kind: keyof typeof PAPER, w: number, h: number, x: number, y: number, z: number, ry = 0) { this.k.picture(papers(), PAPER[kind], w, h, x, y + 0.004, z, -Math.PI / 2, ry); }
  /** The same, pinned up on a wall behind (built facing +z). */
  pinned(kind: keyof typeof PAPER, w: number, h: number, x: number, y: number, z = 0.012, tilt = 0) {
    this.k.picture(papers(), PAPER[kind], w, h, x, y, z, 0, 0, tilt);
    this.k.cyl('plain', 0.008, 0.012, x, y + h / 2 - 0.015, z + 0.005, { ...BRASS, solid: false }, 6, Math.PI / 2);
  }
  scroll(x: number, y: number, z: number, len: number, ry: number, r = 0.022) {
    this.k.cyl('plain', r, len, x, y + r, z, { tint: '#d3c096', solid: false }, 9, 0, ry, Math.PI / 2);
  }
  /** Inkwell and quill. */
  ink(x: number, y: number, z: number) {
    const { k } = this;
    k.lathe('plain', [[0, 0], [0.03, 0], [0.033, 0.02], [0.018, 0.034], [0.02, 0.042], [0.012, 0.042], [0, 0.03]], x, y, z, { tint: '#23303a', rough: 0.12, solid: false }, 9);
    k.sheet('cloth', 2, 6, (a, b) => [x + 0.05 * b + (a - 0.5) * 0.03 * Math.sin(Math.min(1, b * 1.3) * Math.PI), y + 0.03 + b * 0.22, z + 0.05 * b * b], { tint: '#e2dccb', solid: false }, [0.03, 0.2]);
  }
  pot(x: number, y: number, z: number, s = 1) {
    const { k } = this;
    k.prop('clayPot', x, y, z, k.rnd() * 6, { s: s * 0.55 });
    for (let i = 0; i < 26; i++) { const a = k.rnd() * 6.3, r = k.rnd() * 0.12 * s; this.leaf(x + Math.cos(a) * r, y + (0.17 + k.rnd() * 0.16) * s, z + Math.sin(a) * r, 0.03 * s + k.rnd() * 0.025); }
    for (let i = 0; i < 5; i++) k.lathe('plain', [[0, 0], [0.016, 0.01], [0.012, 0.026], [0, 0.026]], x + (k.rnd() - 0.5) * 0.2 * s, y + (0.3 + k.rnd() * 0.08) * s, z + (k.rnd() - 0.5) * 0.2 * s, { tint: k.pick(['#c23a2a', '#e2a03a', '#d9c9d9']), solid: false }, 6);
  }
  sack(x: number, y: number, z: number, s = 1, tint = '#c9b384') {
    const { k } = this, h = 0.5 * s, r = 0.2 * s, a0 = k.rnd() * 6;
    k.sheet('linen', 16, 8, (a, b) => {
      const f = a * Math.PI * 2, q = b < 0.8 ? Math.sin(Math.min(1, b * 1.15 + 0.16) * Math.PI) ** 0.42 : 0.32 + (b - 0.8) * 1.1, lump = 1 + 0.09 * Math.sin(f * 2 + a0) + 0.05 * Math.sin(f * 5 + b * 6 + a0);
      return [x + Math.cos(f) * r * q * lump, y + h * (b < 0.8 ? b : 0.8 + (b - 0.8) * 0.9), z + Math.sin(f) * r * q * lump * 0.86];
    }, { tint, solid: false }, [1.2 * s, h * 1.3], true);
    k.cord('plain', Array.from({ length: 9 }, (_, i) => { const f = (i / 8) * 6.283; return [x + Math.cos(f) * r * 0.36, y + h * 0.8, z + Math.sin(f) * r * 0.32] as V3; }), 0.009, { tint: '#8a6a3c', solid: false }, 4);
    k.block(r * 1.6, h * 0.9, r * 1.5, x, y + h * 0.45, z);
  }
  coil(x: number, y: number, z: number, r = 0.24, turns = 4) {
    const { k } = this, pts: V3[] = [], n = turns * 14;
    for (let i = 0; i <= n; i++) { const a = (i / 14) * Math.PI * 2, t = i / n, rr = r * (0.94 + 0.08 * Math.sin(i * 1.7)); pts.push([x + Math.cos(a) * rr, y + 0.024 + t * turns * 0.044, z + Math.sin(a) * rr]); }
    k.cord(rope(), pts, 0.024, { tint: '#c4a878', solid: false }, 6);
  }
  /** A heap of net with corks in it, hung or lying: `f` gives its shape. */
  net(f: (a: number, b: number) => V3, w: number, h: number, corks = 8, dense = 10) {
    const { k } = this;
    k.sheet(mesh(), dense, dense, f, { tint: '#8b8468', solid: false }, [w * 1.5 * 6, h * 1.5 * 6], false, true);
    for (let i = 0; i < corks; i++) { const p = f((i + 0.5) / corks, 1); k.lathe('joinery', [[0, -0.035], [0.04, -0.03], [0.045, 0], [0.04, 0.03], [0, 0.035]], p[0], p[1], p[2], { tint: '#d9b27a', solid: false }, 7, k.rnd(), 0, 1.3); }
  }
  rug(x: number, z: number, w: number, d: number, ry = 0, which = Math.floor(this.k.rnd() * 4)) {
    const { k } = this, u = (which % 2) * 0.5, v = Math.floor(which / 2) * 0.5, ph = k.rnd() * 9;
    k.at(x, z, ry, () => k.sheet(rugs(), 14, 14, (a, b) => [(a - 0.5) * w, 0.012 + 0.006 * Math.max(0, Math.sin(a * 9 + ph) * Math.sin(b * 7 + ph)), (0.5 - b) * d], { solid: false }, [1.5, 1.5], false, false));
    // (the picture's cell, laid over the sheet's own 0..1)
    const h = k.heap(rugs(), {}, false);
    for (let i = h.n - 225; i < h.n; i++) { h.uv[i * 2] = u + 0.004 + h.uv[i * 2] * 0.492; h.uv[i * 2 + 1] = v + 0.004 + h.uv[i * 2 + 1] * 0.492; }
  }
  banner(w: number, len: number, y: number, tint: string, device = 0) {
    const { k } = this, ph = k.rnd() * 6;
    k.cyl('joinery', 0.022, w + 0.16, 0, y, 0.07, { solid: false }, 8, 0, 0, Math.PI / 2);
    k.sheet('damask', 14, 10, (a, b) => [(a - 0.5) * w, y - 0.01 - b * len + (b > 0.98 ? Math.abs(a - 0.5) * 0.34 : 0), 0.07 + Math.sin(a * 11 + ph) * 0.02 * (0.3 + b) + Math.sin(b * 4 + ph) * 0.012], { tint: overRed(tint), solid: false }, [w, len], true);
    if (device) {
      const star: V3[] = [];
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * 6.283, r = (i % 2 ? 0.38 : 1) * w * 0.27; star.push([Math.sin(a) * r, y - len * 0.42 + Math.cos(a) * r, 0.1]); }
      k.cord('plain', star, 0.011, BRASS, 4);
      if (device > 1) k.cord('plain', star.map((_, i) => { const a = (i / 16) * 6.283; return [Math.sin(a) * w * 0.32, y - len * 0.42 + Math.cos(a) * w * 0.32, 0.1] as V3; }), 0.009, BRASS, 4);
    }
  }

  // ---- furniture -------------------------------------------------------------------------------------
  /** Boards on turned or square legs, built round the origin. Returns the height of the top. */
  table(w: number, d: number, o: { h?: number; turned?: boolean; tint?: string; bare?: boolean } = {}) {
    const { k } = this, h = o.h ?? 0.78, look: Look = { tint: o.tint ?? '#c8b096' }, n = Math.max(2, Math.round(d / 0.24));
    for (let i = 0; i < n; i++) k.box('joinery', w + (k.rnd() - 0.5) * 0.02, 0.045, d / n - 0.004, 0, h - 0.0225 + (k.rnd() - 0.5) * 0.003, -d / 2 + (d * (i + 0.5)) / n, { ...look, rough: 0.72, solid: false, edge: 0.006 });
    // (one lit top over the boards, so the light solver sees a table)
    k.block(w, 0.05, d, 0, h - 0.03, 0);
    for (const s of [-1, 1]) { k.box('joinery', w - 0.24, 0.09, 0.03, 0, h - 0.09, s * (d / 2 - 0.09), look); k.box('joinery', 0.03, 0.09, d - 0.2, s * (w / 2 - 0.11), h - 0.09, 0, look); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (w / 2 - 0.11), z = sz * (d / 2 - 0.09);
      if (o.turned === false) k.box('joinery', 0.075, h - 0.05, 0.075, x, (h - 0.05) / 2, z, look);
      else k.lathe('joinery', [[0, 0], [0.026, 0], [0.04, 0.03], [0.044, 0.06], [0.028, 0.09], [0.03, 0.12], [0.046, h * 0.36], [0.034, h * 0.62], [0.044, h * 0.68], [0.03, h * 0.72], [0.044, h * 0.78], [0.044, h - 0.05], [0, h - 0.05]], x, 0, z, look, 9);
    }
    k.box('joinery', w - 0.3, 0.05, 0.05, 0, 0.13, 0, look);
    this.solid(w, h, d);
    k.note('table', 0, h, 0);
    return h;
  }
  /** A hand of cards laid down in the middle of a game, and the pack. */
  cards(x: number, y: number, z: number) {
    const { k } = this, card = (a: number, h: number, b: number, r: number, face: boolean) => { k.box('plain', 0.058, 0.0008, 0.088, a, y + h, b, { tint: face ? '#e6dcc4' : '#8a3428', edge: 0, solid: false }, 0, r); if (face) k.box('plain', 0.02, 0.0009, 0.026, a, y + h + 0.0004, b, { tint: k.rnd() < 0.5 ? '#a01818' : '#1a1616', edge: 0, solid: false }, 0, r + 0.78); };
    for (let i = 0; i < 9; i++) card(x + 0.3, 0.001 + i * 0.0012, z - 0.12, 0.3 + k.rnd() * 0.06, false);
    for (const [a, b, n, r] of [[-0.3, 0.16, 4, 0.3], [0.05, 0.24, 5, -0.2], [0.15, -0.26, 3, 2.9]]) for (let i = 0; i < n; i++) card(x + a + (i - n / 2) * 0.03, 0.001 + i * 0.001, z + b + Math.abs(i - n / 2) * 0.006, r + (n / 2 - i) * 0.16, k.rnd() < 0.7);
  }
  /** A settle: a bench with a high boarded back that keeps the draught off. */
  settle(w = 1.5, h = 1.3) {
    const { k } = this, look: Look = { tint: '#c4ae94', rough: 0.85 };
    k.box('joinery', w, 0.045, 0.44, 0, 0.44, 0.02, look); k.box('joinery', w - 0.08, 0.3, 0.03, 0, 0.27, 0.2, { ...look, shade: 0.85 });
    const n = Math.round(w / 0.19);
    for (let i = 0; i < n; i++) k.box('joinery', w / n - 0.006, h - 0.1, 0.024, -w / 2 + (w * (i + 0.5)) / n, h / 2, -0.21, { ...look, shade: 0.88 + this.k.rnd() * 0.16 });
    k.box('joinery', w + 0.08, 0.07, 0.07, 0, h, -0.21, look);
    for (const s of [-1, 1]) { k.box('joinery', 0.05, h, 0.09, s * w / 2, h / 2, -0.2, look); k.box('joinery', 0.05, 0.62, 0.42, s * w / 2, 0.31, 0.02, look); k.box('joinery', 0.07, 0.04, 0.5, s * w / 2, 0.66, 0.02, look); }
    k.box('linen', w * 0.44, 0.07, 0.4, -w * 0.24, 0.5, 0.03, { tint: '#8a5a48', edge: 0.03 });
    this.solid(w, 1.0, 0.5);
  }
  bench(len: number, back = false) {
    const { k } = this, look: Look = { tint: '#bda58a' };
    k.box('joinery', len, 0.05, 0.3, 0, 0.45, 0, { ...look, rough: 0.7 });
    for (const s of [-1, 1]) { k.box('joinery', 0.05, 0.43, 0.26, s * (len / 2 - 0.16), 0.215, 0, look, 0, 0, s * 0.05); }
    k.box('joinery', len - 0.34, 0.09, 0.03, 0, 0.36, 0, look);
    if (back) { for (const s of [-1, 1]) k.box('joinery', 0.05, 0.95, 0.05, s * (len / 2 - 0.05), 0.48, -0.15, look); for (const y of [0.62, 0.8, 0.92]) k.box('joinery', len, 0.09, 0.024, 0, y, -0.16, look); }
    k.block(len, 0.04, 0.3, 0, 0.45, 0);
  }
  stool(x: number, z: number) { this.k.prop('stool', x, 0, z, this.k.rnd() * 6, { s: 0.92 }); }
  /** A bar or shop counter, panelled in front (+z), built round the origin. */
  counter(len: number, o: { d?: number; h?: number; tint?: string; brass?: boolean; rough?: number } = {}) {
    const { k } = this, d = o.d ?? 0.62, h = o.h ?? 1.04, look: Look = { tint: o.tint ?? '#a98e74' }, n = Math.max(1, Math.round(len / 0.72));
    k.box('joinery', len - 0.06, h - 0.1, d - 0.1, 0, (h - 0.1) / 2 + 0.03, -0.02, { ...look, edge: 0 });
    k.box('joinery', len + 0.12, 0.055, d + 0.12, 0, h - 0.027, 0, { tint: '#c9ad8c', rough: o.rough ?? 0.42, edge: 0.018 });
    k.box('joinery', len + 0.02, 0.1, d - 0.02, 0, 0.05, 0, { tint: '#7d6a58' });
    const z = d / 2 - 0.055;
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / n, w = len / n;
      for (const s of [-1, 1]) k.box('joinery', 0.06, h - 0.22, 0.03, x + s * (w / 2 - 0.03), h / 2, z, look);
      k.box('joinery', w, 0.07, 0.03, x, h - 0.14, z, look); k.box('joinery', w, 0.07, 0.03, x, 0.14, z, look);
      k.box('joinery', w - 0.22, h - 0.42, 0.022, x, h / 2, z - 0.006, { ...look, edge: 0.012 });
    }
    if (o.brass) {
      k.cyl('plain', 0.02, len - 0.1, 0, 0.17, d / 2 + 0.13, BRASS, 9, 0, 0, Math.PI / 2);
      for (let i = 0; i < 3; i++) k.cord('plain', [[(i - 1) * (len / 2 - 0.2), 0.17, d / 2 + 0.13], [(i - 1) * (len / 2 - 0.2), 0.15, d / 2 - 0.02]], 0.013, BRASS, 6);
    }
    this.solid(len, h, d);
    k.note('counter', 0, h, 0);
    return h;
  }
  /** Open shelves against the wall behind (facing +z). `fill` stocks each board: (row, y, width). */
  shelves(w: number, h: number, d: number, rows: number, fill: (y: number, w: number, row: number, clear: number) => void, o: { tint?: string; back?: boolean; crown?: boolean } = {}) {
    const { k } = this, look: Look = { tint: o.tint ?? '#a08a72' }, t = 0.035;
    if (o.back !== false) k.box('boards', w, h, 0.02, 0, h / 2, 0.012, { tint: '#8a7866', shade: 0.75, edge: 0 });
    for (const s of [-1, 1]) k.box('joinery', t, h, d, s * (w / 2 - t / 2), h / 2, d / 2, look);
    if (o.crown) { k.box('joinery', w + 0.14, 0.05, d + 0.08, 0, h + 0.05, d / 2, look); k.box('joinery', w + 0.07, 0.06, d + 0.04, 0, h - 0.005, d / 2, look); k.box('joinery', w + 0.04, 0.12, d + 0.02, 0, 0.06, d / 2, look); }
    const gap = (h - (o.crown ? 0.14 : 0.06)) / rows;
    for (let i = 0; i < rows; i++) {
      const y = (o.crown ? 0.12 : 0.05) + gap * i;
      k.box('joinery', w - t * 2, t * 0.8, d - 0.02, 0, y, d / 2, { ...look, solid: i % 2 === 0 ? undefined : false });
      k.at(0, d / 2, 0, () => fill(y + t * 0.4, w - t * 2 - 0.03, i, gap - t));
    }
    if (!o.crown) k.box('joinery', w, t, d, 0, h, d / 2, look);
    this.solid(w, h, d, 0, h / 2, d / 2);
    k.note('shelves', 0, h / 2, d);
  }
  /** What stands on one shelf. */
  stock(kind: string, y: number, w: number, clear: number, deep = 0.3) {
    const { k } = this;
    let x = -w / 2 + 0.06;
    if (kind === 'books') return this.row(w, y, deep * 0.8, Math.min(0.32, clear * 0.92));
    while (x < w / 2 - 0.08) {
      const z = (k.rnd() - 0.5) * deep * 0.35, r = k.rnd();
      if (kind === 'bottles') { this.bottle(x, y, z - 0.05, Math.min(1.25, clear / 0.27)); if (r < 0.5) this.bottle(x + 0.04, y, z + 0.08, Math.min(1.1, clear / 0.27)); x += 0.095 + k.rnd() * 0.05; }
      else if (kind === 'jars') { if (r < 0.75) this.jar(x, y, z, Math.min(1.3, clear / 0.25)); else this.bottle(x, y, z, Math.min(1.1, clear / 0.27)); x += 0.15 + k.rnd() * 0.07; }
      else if (kind === 'mugs') { this.mug(x, y, z); x += 0.13 + k.rnd() * 0.05; }
      else if (kind === 'plates') { k.at(x, 0, 0, () => k.lathe('plain', [[0, 0], [0.08, 0], [0.13, 0.016], [0.132, 0.02], [0.08, 0.01], [0, 0.01]], 0, y + 0.13, -deep * 0.3, { tint: k.pick(['#d9d0ba', '#9fb0b8', '#c9b08a']), rough: 0.25, solid: false }, 14, Math.PI / 2 - 0.16)); x += 0.2 + k.rnd() * 0.07; }
      else if (kind === 'cloth') {
        const wide = 0.24 + k.rnd() * 0.1; let q = y;
        while (q < y + clear * 0.8) { const t = 0.04 + k.rnd() * 0.035; k.box('linen', wide, t, deep * 0.85, x + wide / 2, q + t / 2, 0, { tint: k.pick(Object.values(CLOTH)), edge: 0.016, solid: false }, 0, (k.rnd() - 0.5) * 0.06); q += t; }
        x += wide + 0.05;
      } else if (kind === 'bread') { k.prop('loaf', x + 0.06, y, z, 1.5 + (k.rnd() - 0.5) * 0.5, { s: 1.3 + k.rnd() * 0.5, tint: k.pick(['#ffffff', '#d9c0a0', '#e8d0b0']) }); x += 0.2 + k.rnd() * 0.05; }
      else if (kind === 'scrolls') { for (let j = 0; j < 4; j++) for (let i = 0; i < 3 - (j >> 1); i++) k.cyl('plain', 0.022 + k.rnd() * 0.008, deep * 0.9, x + i * 0.055 + j * 0.02, y + 0.026 + j * 0.045, 0, { tint: k.pick(['#d3c096', '#c4ad7e', '#dccba6']), solid: false }, 8, Math.PI / 2); x += 0.24 + k.rnd() * 0.08; }
      else if (kind === 'boxes') { const s = 0.14 + k.rnd() * 0.1; k.box('joinery', s, s * 0.7, deep * 0.8, x + s / 2, y + s * 0.35, 0, { tint: k.pick(['#c8b096', '#9a8068', '#7a8a78']), solid: false }, 0, (k.rnd() - 0.5) * 0.12); k.box('plain', s * 0.5, s * 0.25, 0.003, x + s / 2, y + s * 0.35, deep * 0.41, { tint: '#d9cba4', edge: 0, solid: false }); x += s + 0.03 + k.rnd() * 0.05; }
      else if (kind === 'tools') { const p = k.pick(['hammer', 'plane', 'vice', 'potLid', 'compass'] as PropName[]); k.prop(p, x + 0.08, y, z, k.rnd() * 6, { s: 0.8 }); x += 0.24; }
      else { // odds and ends
        if (r < 0.25) this.stack(x + 0.08, y, z, 3); else if (r < 0.45) this.jar(x + 0.05, y, z); else if (r < 0.6) this.bottle(x + 0.03, y, z); else if (r < 0.72) k.prop('shell', x + 0.08, y, z, k.rnd() * 6, { s: 0.7 }); else if (r < 0.85) k.prop('vase', x + 0.05, y, z, 0, { s: 0.55 }); else k.prop('bowl', x + 0.1, y, z, k.rnd(), { s: 0.6 });
        x += 0.2 + k.rnd() * 0.12;
      }
    }
  }
  /** A tall case of books. */
  bookcase(w: number, h: number, o: { tint?: string; ladder?: boolean; full?: number } = {}) {
    const rows = Math.round(h / 0.37);
    this.shelves(w, h, 0.34, rows, (y, len, _i, clear) => this.row(len, y, 0.27, Math.min(0.33, clear * 0.94), o.full ?? 0.95), { tint: o.tint ?? '#8c7158', crown: true });
  }
  /** Set out on a table: mugs, plates, a candle. */
  laid(w: number, d: number, y: number, much = 1) {
    const { k } = this, n = Math.max(1, Math.round(w / 0.62));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const x = -w / 2 + (w * (i + 0.5)) / n;
      if (k.rnd() < 0.75 * much) this.mug(x + 0.14 + k.rnd() * 0.05, y, s * (d / 2 - 0.16 - k.rnd() * 0.05));
      if (k.rnd() < 0.55 * much) this.plate(x - 0.06, y, s * (d / 2 - 0.17));
    }
    if (k.rnd() < 0.8) this.candles((k.rnd() - 0.5) * w * 0.3, y, 0, 3, 1.1); else this.bottle(0, y, 0.02);
    if (k.rnd() < 0.5 * much) this.bottle(w * 0.3 * (k.rnd() - 0.5), y, 0.1);
    if (k.rnd() < 0.4 * much) { k.prop('bowl', w * 0.24, y, 0, 0, { s: 0.62 }); for (let i = 0; i < 4; i++) k.prop('apple', w * 0.24 + (k.rnd() - 0.5) * 0.12, y + 0.05 + (i > 2 ? 0.05 : 0), (k.rnd() - 0.5) * 0.12, i, { s: 0.9 }); }
  }
  /** Things of a desk where work is going on. */
  desk(w: number, d: number, y: number, chart = false) {
    const { k } = this;
    if (chart) this.paper('chart', Math.min(w * 0.62, 1.1), Math.min(d * 0.8, 0.8), -w * 0.06, y, 0, (k.rnd() - 0.5) * 0.14);
    else this.openBook(-w * 0.08, y, d * 0.08, (k.rnd() - 0.5) * 0.3);
    this.ink(w * 0.24, y, -d * 0.18);
    this.stack(-w * 0.4, y, -d * 0.2, 4);
    this.paper('letter', 0.2, 0.28, w * 0.2, y, d * 0.16, 0.4);
    this.paper('list', 0.2, 0.28, w * 0.28, y + 0.003, d * 0.1, -0.3);
    for (let i = 0; i < 3; i++) this.scroll(w * 0.38, y + (i === 2 ? 0.04 : 0), -d * 0.22 + (i % 2) * 0.05, 0.34, 1.3 + k.rnd() * 0.3);
    this.candelabrum(-w * 0.27, y, -d * 0.26, 1, 0, 1.3);
  }
  bed(tint: string = CLOTH.indigo, w = 1.05) {
    const { k } = this, L = 2.05, look: Look = { tint: '#a18a72' };
    for (const sx of [-1, 1]) { k.box('joinery', 0.05, 0.2, L, sx * (w / 2 - 0.02), 0.3, 0, look); for (const [z, h] of [[-L / 2, 1.02], [L / 2, 0.66]]) k.lathe('joinery', [[0, 0], [0.035, 0], [0.04, 0.06], [0.034, h * 0.8], [0.046, h * 0.86], [0.03, h * 0.92], [0.044, h * 0.97], [0, h + 0.02]], sx * (w / 2 - 0.02), 0, z, look, 9); }
    for (const [z, h] of [[-L / 2, 0.9], [L / 2, 0.54]]) for (let i = 0; i < 3; i++) k.box('joinery', w - 0.08, 0.13, 0.03, 0, h - 0.07 - i * 0.16, z, look);
    // Straw mattress, sheet, a turned-back blanket that hangs over the side.
    k.box('linen', w - 0.08, 0.2, L - 0.08, 0, 0.44, 0, { tint: '#cbb98f', edge: 0.06 });
    const ph = k.rnd() * 6;
    k.sheet('linen', 18, 16, (a, b) => {
      const x = (a - 0.5) * (w + 0.36), over = Math.max(0, Math.abs(x) - (w / 2 - 0.02)), z = L / 2 - 0.02 - b * L * 0.68;
      return [Math.sign(x) * Math.min(Math.abs(x), w / 2 + 0.015 + over * 0.12), 0.575 - over * 1.4 + Math.sin(a * 13 + b * 5 + ph) * 0.009 + Math.sin(b * 17 + a * 3) * 0.006, z];
    }, { tint, solid: false }, [w + 0.4, L * 0.7]);
    k.sheet('linen', 12, 4, (a, b) => [(a - 0.5) * (w + 0.02), 0.592 + Math.sin(a * 9 + ph) * 0.006 + Math.sin(b * Math.PI) * 0.016, -L * 0.18 - b * 0.22], { tint: '#e2d8c0', solid: false }, [w, 0.25]);
    k.sheet('linen', 12, 10, (a, b) => { const u = a * 2 - 1, q = b * 2 - 1, p = (1 - u ** 4) * (1 - q ** 4); return [u * 0.33, 0.55 + p * 0.11 + Math.sin(a * 7 + ph) * 0.01 * p, -L / 2 + 0.27 - q * 0.19]; }, { tint: '#e8dfca', solid: false }, [0.6, 0.4]);
    this.solid(w, 0.6, L);
    k.note('bed', 0, 0.5, 0);
  }
  barrel(x: number, z: number, y = 0, s = 1) { this.k.prop('barrel', x, y, z, this.k.rnd() * 6, { s: [0.72 * s, 0.86 * s, 0.72 * s], full: true, tint: this.k.pick(['#ffffff', '#d8c8b4', '#c0b0a0']) }); if (y < 0.1) this.solidAt2(x, z, 0.62 * s, 0.9 * s); }
  private solidAt2(x: number, z: number, w: number, h: number) { this.solid(w, h, w, x, h / 2, z); }
  /** A cask on its side in a cradle, its head and tap toward +z. */
  cask(x: number, y: number, z: number, s = 1) {
    const { k } = this;
    k.prop('barrel', x, y + 0.31 * s, z - 0.42 * s, 0, { s: [0.72 * s, 0.86 * s, 0.72 * s], rx: Math.PI / 2 });
    k.block(0.55 * s, 0.55 * s, 0.8 * s, x, y + 0.3 * s, z);
    k.cyl('joinery', 0.016, 0.1, x, y + 0.13 * s, z + 0.46 * s, { tint: '#c8a070', solid: false }, 7, Math.PI / 2);
    k.cyl('joinery', 0.012, 0.09, x, y + 0.16 * s, z + 0.48 * s, { solid: false }, 7);
  }
  /** A planked crate with battens; `open` shows what is in it. */
  crate(x: number, z: number, s: number, y = 0, ry = 0, open = false, solid = true) {
    const { k } = this, look: Look = { tint: k.pick(['#cdb898', '#b8a184', '#a48f78', '#d9c7a8']) };
    k.at(x, z, ry, () => {
      const t = 0.028, n = 4;
      for (const f of [0, 1, 2, 3]) k.at(0, 0, (f * Math.PI) / 2, () => {
        for (let i = 0; i < n; i++) k.box('boards', s - 0.01, s / n - 0.012, t, 0, (s * (i + 0.5)) / n, s / 2 - t / 2, { ...look, solid: false, edge: 0.004 });
        for (const e of [-1, 1]) k.box('boards', 0.08, s, t, e * (s / 2 - 0.04), s / 2, s / 2 + t * 0.4, { ...look, solid: false });
      });
      if (!open) for (let i = 0; i < n; i++) k.box('boards', s, t, s / n - 0.01, 0, s - t / 2, -s / 2 + (s * (i + 0.5)) / n, { ...look, solid: false, edge: 0.004 });
      k.block(s, s * (open ? 0.7 : 1), s, 0, s * (open ? 0.35 : 0.5), 0);
      if (solid) this.solid(s, s, s);
      k.note('crate', 0, s / 2, 0);
    }, y);
  }
  basketOf(what: 'fish' | 'apples' | 'onions' | 'bread', x: number, y: number, z: number, ry = 0) {
    const { k } = this;
    k.at(x, z, ry, () => {
      k.prop('basket', 0, 0, 0);
      for (let i = 0; i < 9; i++) {
        const a = (k.rnd() - 0.5) * 0.3, b = (k.rnd() - 0.5) * 0.2, h = 0.08 + (i > 5 ? 0.05 : 0);
        if (what === 'fish') this.fish(a * 0.4, h + i * 0.007, b, k.rnd() * 0.8 - 0.4, 0.3, k.pick(['#8b98a0', '#a0a8a4', '#7a8890']));
        else if (what === 'apples') k.prop('apple', a, h - 0.02, b, i, { tint: k.pick(['#ffffff', '#d8e090']) });
        else if (what === 'onions') k.prop('onion', a, h - 0.02, b, i);
        else k.prop('loaf', a * 0.7, h, b, k.rnd() * 3, { s: 1.2 });
      }
    }, y);
  }
  /** A framed painting on the wall behind (facing +z); `portrait` for the tall gilt one. */
  painting(x: number, y: number, portrait = false, s = 1) { this.k.prop(portrait ? 'portrait' : 'painting', x, y - (portrait ? 0.4 : 0.3) * s, 0.04, 0, { s }); }
  globe(x: number, y: number, z: number, r = 0.26) {
    const { k } = this, pts: V3[] = [];
    k.lathe(globes(), Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI - Math.PI / 2; return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r] as [number, number]; }), x, y, z, { rough: 0.5, scale: 1, solid: false }, 20, 0.35, 0.6);
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; pts.push([x + Math.cos(a) * (r + 0.03), y + Math.sin(a) * (r + 0.03), z]); }
    k.cord('plain', pts, 0.011, BRASS, 5);
    k.lathe('joinery', [[0, -y], [0.2, -y], [0.21, -y + 0.03], [0.06, -y + 0.06], [0.03, -y + 0.12], [0.05, -y * 0.6], [0.03, -r - 0.1], [0.05, -r - 0.04], [0, -r - 0.03]], x, y, z, {}, 12);
  }
  /** A brass telescope on a tripod, looking along +z. */
  telescope(x: number, z: number, ry: number) {
    const { k } = this;
    k.at(x, z, ry, () => {
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.cord('joinery', [[Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(a) * 0.05, 1.18, Math.sin(a) * 0.05]], 0.018, {}, 6); }
      k.lathe('plain', [[0, 0], [0.028, 0], [0.028, 0.34], [0.036, 0.35], [0.036, 0.72], [0.046, 0.73], [0.046, 1.12], [0.054, 1.13], [0.054, 1.17], [0.04, 1.17], [0, 1.14]], 0, 1.18, -0.5, BRASS, 14, Math.PI / 2 - 0.22);
    });
  }
  /** A cannonball-weight scale on a counter. */
  scales(x: number, y: number, z: number, ry = 0) {
    const { k } = this;
    k.at(x, z, ry, () => {
      k.lathe('plain', [[0, 0], [0.09, 0], [0.095, 0.015], [0.02, 0.04], [0.012, 0.2], [0.02, 0.36], [0.008, 0.4], [0, 0.4]], 0, 0, 0, { ...BRASS, solid: false }, 12);
      k.box('plain', 0.46, 0.014, 0.014, 0, 0.36, 0, { ...BRASS, solid: false }, 0, 0, 0.1);
      for (const s of [-1, 1]) {
        const yy = 0.36 + s * 0.023;
        for (let i = 0; i < 3; i++) { const a = i * 2.094; k.cord('plain', [[s * 0.225, yy, 0], [s * 0.225 + Math.cos(a) * 0.08, yy - 0.2, Math.sin(a) * 0.08]], 0.0022, { ...BRASS, solid: false }, 3); }
        k.lathe('plain', [[0, 0], [0.05, 0.006], [0.085, 0.03], [0.08, 0.03], [0, 0.012]], s * 0.225, yy - 0.225, 0, { ...BRASS, solid: false }, 12);
      }
    }, y);
  }
  /** Straw, shavings, dropped things: what is underfoot. */
  litter(W: number, D: number, kind: 'straw' | 'paper' | 'shavings' | 'dirt', n: number, keep?: (x: number, z: number) => boolean) {
    const { k } = this;
    for (let i = 0; i < n; i++) {
      const x = (k.rnd() - 0.5) * (W - 0.4), z = (k.rnd() - 0.5) * (D - 0.4), a = k.rnd() * 6.3;
      if (keep && !keep(x, z)) continue;
      if (kind === 'paper') this.paper(k.pick(['letter', 'list', 'notice'] as const), 0.16, 0.22, x, 0.004 + (i % 5) * 0.001, z, a);
      else if (kind === 'shavings') k.sheet('cloth', 6, 1, (u, v) => { const t = u * 7, r = 0.025 + u * 0.012; return [x + Math.cos(t) * r + v * 0.02 * Math.cos(a), 0.03 + Math.sin(t) * r * 0.8, z + v * 0.03 + u * 0.03]; }, { tint: '#d3b482', solid: false }, [0.2, 0.03]);
      else if (kind === 'dirt') k.lathe('plain', [[0, 0], [0.012, 0.002], [0.01, 0.01], [0, 0.012]], x, 0, z, { tint: k.pick(['#4a3c2c', '#6a5a44', '#332a20']), solid: false }, 5);
      else for (let j = 0; j < 5; j++) { const b = a + (k.rnd() - 0.5) * 2, l = 0.05 + k.rnd() * 0.09, u = x + (k.rnd() - 0.5) * 0.16, v = z + (k.rnd() - 0.5) * 0.16; k.box('plain', l, 0.003, 0.004, u, 0.004 + k.rnd() * 0.006, v, { tint: k.pick(['#c9a95e', '#a88a48', '#dcc27a']), edge: 0, solid: false }, 0, b); }
    }
  }
  /** Pennants on a line. */
  bunting(a: V3, b: V3, sag: number, n = 12) {
    const { k } = this;
    k.swag('plain', a, b, sag, 0.006, { tint: '#6a5a44', solid: false });
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), z = a[2] + (b[2] - a[2]) * t, l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, sw = (k.rnd() - 0.5) * 0.06;
      k.sheet('cloth', 2, 3, (u, v) => [x + dx * (u - 0.5) * 0.18 * (1 - v) + sw * v, y - v * 0.24, z + dz * (u - 0.5) * 0.18 * (1 - v) + sw * v], { tint: k.pick(Object.values(CLOTH)), solid: false }, [0.2, 0.2]);
    }
  }
}

/** The leather and damask pictures are strongly coloured: bring a wanted colour back out of them. */
function bright(hex: string) {
  const c = new THREE.Color(hex);
  return new THREE.Color(Math.min(2, c.r / 0.14), Math.min(2, c.g / 0.07), Math.min(2, c.b / 0.035));
}
const overRed = (hex: string) => new THREE.Color(hex);

// ---- drawn pictures ------------------------------------------------------------------------------------
const drawn = (size: [number, number], paint: (g: CanvasRenderingContext2D, r: () => number) => void, wrap = false) => () => {
  const c = document.createElement('canvas');
  [c.width, c.height] = size;
  paint(c.getContext('2d')!, mulberry32(4711));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** Eight book spines side by side, white: bands, labels, gilding. Colour comes from the book. */
const spines = () => pictured('spines', drawn([512, 256], (g, r) => {
  for (let i = 0; i < 8; i++) {
    const x = i * 64;
    const s = g.createLinearGradient(x, 0, x + 64, 0);
    s.addColorStop(0, '#8a8a8a'); s.addColorStop(0.3, '#ffffff'); s.addColorStop(0.7, '#f2f2f2'); s.addColorStop(1, '#7a7a7a');
    g.fillStyle = s; g.fillRect(x, 0, 64, 256);
    for (let n = 0; n < 260; n++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.12})`; g.fillRect(x + r() * 64, r() * 256, 1 + r() * 5, 1 + r() * 14); }
    for (const y of [40, 88, 168, 216]) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + 5, 64, 3); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, 64, 3); if (i % 2) { g.fillStyle = '#ffdf8a'; g.fillRect(x + 4, y - 5, 56, 2); g.fillRect(x + 4, y + 10, 56, 2); } }
    if (i % 3 !== 1) { g.fillStyle = i % 2 ? '#3a2a20' : '#ffe9b0'; g.fillRect(x + 7, 100, 50, 56); g.fillStyle = i % 2 ? '#ffdf8a' : '#5a3a20'; for (let l = 0; l < 4; l++) g.fillRect(x + 14 + (l % 2) * 5, 109 + l * 11, 36 - (l % 2) * 10, 4); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, 64, 5); g.fillRect(x, 251, 64, 5);
  }
}), { roughness: 0.6 });

const cell = (x: number, y: number, w: number, h: number): [number, number, number, number] => [x / 1024 + 0.001, 1 - (y + h) / 1024 + 0.001, (x + w) / 1024 - 0.001, 1 - y / 1024 - 0.001];
const PAPER = { chart: cell(0, 0, 640, 448), page: cell(640, 0, 384, 448), letter: cell(0, 448, 256, 320), list: cell(256, 448, 256, 320), notice: cell(512, 448, 256, 320), wanted: cell(768, 448, 256, 320), board: cell(0, 768, 1024, 256) };
const papers = () => pictured('papers', drawn([1024, 1024], (g, r) => {
  const sheet = (x: number, y: number, w: number, h: number, a = '#e6d5ab', b = '#c9ae78') => {
    const q = g.createRadialGradient(x + w / 2, y + h / 2, h * 0.2, x + w / 2, y + h / 2, w * 0.75);
    q.addColorStop(0, a); q.addColorStop(1, b);
    g.fillStyle = q; g.fillRect(x, y, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(110,74,34,${r() * 0.09})`; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, 8 + r() * 40, 6 + r() * 30, r() * 3, 0, 7); g.fill(); }
  };
  const script = (x: number, y: number, w: number, lines: number, gap: number, ink = 'rgba(58,38,20,.85)') => {
    g.strokeStyle = ink; g.lineWidth = 1.3;
    for (let l = 0; l < lines; l++) { let u = x; const end = x + w * (l === lines - 1 ? 0.5 : 0.9 + r() * 0.1); while (u < end) { const n = 8 + r() * 30; g.beginPath(); g.moveTo(u, y + l * gap); for (let i = 0; i < n; i += 3) g.lineTo(u + i, y + l * gap + (r() - 0.5) * gap * 0.5); g.stroke(); u += n + 6; } }
  };
  // The approaches to Aurelle: coast, soundings, bearings, a rose.
  sheet(0, 0, 640, 448);
  g.fillStyle = 'rgba(120,150,150,.28)'; g.fillRect(12, 12, 616, 424);
  g.fillStyle = '#d9c08c'; g.strokeStyle = '#5a3c1e'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(12, 12); g.lineTo(300, 12);
  for (let i = 0; i <= 26; i++) g.lineTo(300 - i * 7 + Math.sin(i * 1.1) * 26 + r() * 10, 12 + i * 16.3);
  g.lineTo(12, 436); g.fill(); g.stroke();
  for (const [x, y, s] of [[420, 120, 26], [505, 300, 38], [372, 366, 14], [560, 90, 12]]) { g.beginPath(); for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, q = s * (0.75 + r() * 0.5); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8); } g.fill(); g.stroke(); }
  g.strokeStyle = 'rgba(90,60,30,.45)'; g.lineWidth = 0.8;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.beginPath(); g.moveTo(470, 210); g.lineTo(470 + Math.cos(a) * 520, 210 + Math.sin(a) * 520); g.stroke(); }
  g.fillStyle = '#e6d5ab'; g.fillRect(-2, -2, 14, 452); g.fillRect(628, 0, 12, 448); g.fillRect(0, -2, 640, 14); g.fillRect(0, 436, 640, 12);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, l = i % 4 ? (i % 2 ? 18 : 28) : 46; g.fillStyle = i % 4 ? '#7a4a24' : '#8f2a1c'; g.beginPath(); g.moveTo(470 + Math.cos(a) * l, 210 + Math.sin(a) * l); g.lineTo(470 + Math.cos(a + 0.25) * 9, 210 + Math.sin(a + 0.25) * 9); g.lineTo(470 + Math.cos(a - 0.25) * 9, 210 + Math.sin(a - 0.25) * 9); g.fill(); }
  g.fillStyle = 'rgba(58,38,20,.8)'; g.font = 'italic 13px Georgia, serif';
  for (let i = 0; i < 60; i++) { const x = 300 + r() * 310, y = 24 + r() * 400; if (Math.hypot(x - 470, y - 210) > 56) g.fillText(String(2 + Math.floor(r() * 30)), x, y); }
  g.font = 'italic 30px Georgia, serif'; g.fillText('Port Aurelle', 46, 170); g.font = 'italic 17px Georgia, serif'; g.fillText('and the approaches', 56, 194);
  g.strokeStyle = '#8f2a1c'; g.setLineDash([9, 7]); g.lineWidth = 2; g.beginPath(); g.moveTo(290, 230); g.bezierCurveTo(360, 260, 420, 200, 610, 250); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#5a3c1e'; g.lineWidth = 2; g.strokeRect(12, 12, 616, 424); g.strokeRect(17, 17, 606, 414);
  // A page of a book.
  sheet(640, 0, 384, 448, '#ead9b2', '#d6be8c'); script(680, 60, 300, 24, 15); g.fillStyle = '#8f2a1c'; g.font = '44px Georgia, serif'; g.fillText('A', 676, 78);
  // Letter, list, notice, poster.
  sheet(0, 448, 256, 320, '#eadcb8'); script(34, 492, 190, 13, 17); g.fillStyle = '#8f1f18'; g.beginPath(); g.arc(196, 728, 15, 0, 7); g.fill();
  sheet(256, 448, 256, 320, '#e2d0a2'); for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(110,70,40,.4)'; g.beginPath(); g.moveTo(276, 490 + i * 22); g.lineTo(492, 490 + i * 22); g.stroke(); script(282, 484 + i * 22, 120, 1, 10); script(446, 484 + i * 22, 60, 1, 10); }
  sheet(512, 448, 256, 320, '#e9dbb6'); g.fillStyle = '#3a2414'; g.font = '700 25px Georgia, serif'; g.textAlign = 'center'; g.fillText('NOTICE', 640, 492); script(546, 520, 186, 11, 19); g.fillStyle = '#c8a23a'; g.beginPath(); g.arc(640, 742, 13, 0, 7); g.fill();
  sheet(768, 448, 256, 320, '#dcc592', '#b28f58'); g.fillStyle = '#3a2414'; g.font = '700 32px Georgia, serif'; g.fillText('WANTED', 896, 494); g.beginPath(); g.ellipse(896, 578, 40, 52, 0, 0, 7); g.fill(); g.fillRect(840, 626, 112, 40); g.fillStyle = '#dcc592'; g.fillRect(872, 566, 14, 5); g.fillRect(906, 566, 14, 5); g.fillStyle = '#3a2414'; g.font = '700 24px Georgia, serif'; g.fillText('200 gold', 896, 706); script(810, 730, 170, 2, 16);
  // The cargo board: ships, cargo, origin, owner, in chalk.
  g.fillStyle = '#20282a'; g.fillRect(0, 768, 1024, 256);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(210,220,214,${r() * 0.05})`; g.beginPath(); g.ellipse(r() * 1024, 768 + r() * 256, 20 + r() * 90, 6 + r() * 20, r(), 0, 7); g.fill(); }
  g.textAlign = 'left'; g.fillStyle = 'rgba(236,232,214,.92)'; g.font = '700 22px Georgia, serif';
  ['SHIP', 'CARGO', 'FROM', 'OWNER', 'BERTH'].forEach((t, i) => g.fillText(t, 34 + i * 200, 800));
  const rows = [['Corvina', 'salt cod', 'Ghagrabba', 'Renn', '4'], ['White Heron', 'wool, tin', 'Elder Glen', 'the Guild', '2'], ['Morrow', 'lamp oil', 'the Isles', 'Oriel & Sons', '7'], ['Bell of Cresha', 'oranges', 'Ghagrabba', 'Sabeth', '1'], ['Patience', 'timber', 'Verdant Woods', 'the Crown', '9'], ['Little Auk', 'glass', 'Cresha', 'Oriel & Sons', '3']];
  g.font = 'italic 21px Georgia, serif';
  rows.forEach((q, j) => { g.fillStyle = j === 2 ? 'rgba(236,190,150,.9)' : 'rgba(228,226,210,.85)'; q.forEach((t, i) => g.fillText(t, 34 + i * 200, 838 + j * 31)); g.strokeStyle = 'rgba(220,220,205,.25)'; g.beginPath(); g.moveTo(26, 846 + j * 31); g.lineTo(998, 846 + j * 31); g.stroke(); });
}), { roughness: 0.92, side: THREE.DoubleSide });
export const paperSurface = papers;

const rugs = () => pictured('rugs', drawn([1024, 1024], (g, r) => {
  const sets = [['#6d1f1a', '#1e2c4a', '#c79a54', '#e0cda0'], ['#22365a', '#7a2a20', '#b98f4a', '#d9cba8'], ['#4a2438', '#23423e', '#c08a44', '#d8c49a'], ['#7c5a2c', '#5a1f1a', '#26364a', '#e2d2a8']];
  sets.forEach(([a, b, c, d], n) => {
    const x = (n % 2) * 512, y = Math.floor(n / 2) * 512, S = 512;
    g.fillStyle = b; g.fillRect(x, y, S, S);
    for (const [m, col] of [[14, d], [20, b], [56, c], [60, a], [92, d], [97, a]] as [number, string][]) { g.fillStyle = col; g.fillRect(x + m, y + m, S - 2 * m, S - 2 * m); }
    // Border flowers, then a field of lozenges round a medallion.
    for (let i = 0; i < 14; i++) for (const s of [0, 1, 2, 3]) { const t = 38 + i * 33.5, [u, v] = [[t, 38], [t, S - 38], [38, t], [S - 38, t]][s]; g.fillStyle = i % 2 ? c : d; g.save(); g.translate(x + u, y + v); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.fillStyle = a; g.fillRect(-3, -3, 6, 6); g.restore(); }
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const u = x + 124 + i * 33, v = y + 124 + j * 33; g.fillStyle = (i + j) % 3 ? b : c; g.beginPath(); g.moveTo(u, v - 10); g.lineTo(u + 7, v); g.lineTo(u, v + 10); g.lineTo(u - 7, v); g.fill(); }
    for (const [k, col] of [[120, d], [112, b], [84, c], [76, a], [44, d], [36, b], [14, c]] as [number, string][]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 16; i++) { const q = (i / 16) * 6.283, l = k * (i % 2 ? 0.8 : 1); g.lineTo(x + 256 + Math.cos(q) * l, y + 256 + Math.sin(q) * l); } g.fill(); }
    // Wear and the weave.
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '196,170,126' : '30,20,14'},${r() * 0.1})`; g.beginPath(); g.ellipse(x + r() * S, y + r() * S, 20 + r() * 80, 14 + r() * 50, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < S; i += 4) g.fillRect(x, y + i, S, 1.6);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < S; i += 4) g.fillRect(x + i, y, 1.6, S);
  });
}), { roughness: 1, side: THREE.DoubleSide });

const rope = () => pictured('rope', drawn([64, 64], (g) => {
  g.fillStyle = '#b7b7b7'; g.fillRect(0, 0, 64, 64);
  g.lineWidth = 9;
  for (let i = -4; i < 8; i++) { g.strokeStyle = '#6a6a6a'; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 32, 64); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(i * 16 + 6, 0); g.lineTo(i * 16 + 38, 64); g.stroke(); g.lineWidth = 9; }
}, true), { roughness: 1 });
const mesh = () => pictured('net', drawn([64, 64], (g) => {
  g.clearRect(0, 0, 64, 64); g.strokeStyle = '#ffffff'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
  g.fillStyle = '#ffffff'; for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64], [32, 32]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
}, true), { roughness: 1, alphaTest: 0.4, side: THREE.DoubleSide });
const globes = () => pictured('globe', drawn([512, 256], (g, r) => {
  g.fillStyle = '#5d8088'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 9; i++) { g.fillStyle = ['#c9ad74', '#b7975c', '#a7a068'][i % 3]; g.beginPath(); const x = r() * 512, y = 50 + r() * 150; for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283, q = 22 + r() * 34; g.lineTo(x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q); } g.fill(); }
  g.strokeStyle = 'rgba(60,40,20,.4)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 256); g.stroke(); } for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(512, i * 32); g.stroke(); }
}, true), { roughness: 0.5 });
/** The painted sheets by name (for rooms put together on another thread). */
export const PAINTED: Record<string, () => THREE.Material> = { spines, papers, rugs, rope, net: mesh, globe: globes };
