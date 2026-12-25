import type { LightPage } from './surface';
import { LIGHT_UNIT, LIGHT_W } from './surface';

// Where each face of the city finds its light on the baked sheet. Faces are
// given little rectangles ("charts") as they are laid, shelf by shelf, one page
// after another for each quarter. Laying the same city twice gives the same
// sheet, so the light can be baked once (tools/bake-port.mjs) and only the
// picture is shipped; each page's hash tells whether it still fits.

/** Metres between two texels of baked light. */
export const GRAIN = 0.5;
/** Texels along a length of so many metres: corners sit on texel centres. */
export const texels = (m: number, grain = GRAIN) => (m < grain * 0.72 ? 1 : Math.min(260, Math.ceil(m / grain - 0.01) + 1));

/** What the baker collects: for every texel, a place and a facing, in city metres. */
export interface BakeSink { at: Float32Array; lamps: number[]; panes: number[]; size: number }

const SHELF = [1, 2, 3, 4, 5, 6, 8, 10, 13, 17, 22, 33, 45, 65, 95, 130, 260];
export class Charts {
  readonly pages: LightPage[] = [];
  sink: BakeSink | null = null;
  private shelves = new Map<number, [number, number]>();
  private name = '';
  private from = 0;
  private hash = 0;
  private sum = 0;
  /** first free row */
  rows = 0;
  constructor() { this.open('none'); this.take(1, 1, 0); }
  /** Start a quarter's page. */
  open(name: string) {
    this.close();
    this.name = name; this.from = this.rows; this.hash = 2166136261; this.sum = 0;
    this.shelves.clear();
  }
  close() {
    if (this.name) this.pages.push({ name: this.name, rows: this.rows - this.from, hash: (this.hash ^ Math.round(this.sum)) >>> 0 });
    this.name = '';
  }
  /** Room for w by h texels: its first column and row. `mark` is anything that changes when the piece moves. */
  take(w: number, h: number, mark: number): [number, number] {
    this.hash = Math.imul(this.hash ^ (w * 1021 + h), 16777619);
    this.sum += mark;
    // On the shelf of its height if there is room, else on one not much taller, else on a new one.
    const k = SHELF.findIndex((s) => s >= h), room = (t: number) => { const q = this.shelves.get(t); return q && q[0] + w <= LIGHT_W ? q : undefined; };
    let s = room(SHELF[k]);
    for (let i = k + 1; !s && i < SHELF.length && SHELF[i] <= h * 2; i++) s = room(SHELF[i]);
    if (!s) { this.shelves.set(SHELF[k], (s = [0, this.rows])); this.rows += SHELF[k]; }
    const x = s[0];
    s[0] += w;
    return [x, s[1]];
  }
  /** A texel's place on the sheet in stored units. */
  static unit = (texel: number) => Math.round((texel + 0.5) * LIGHT_UNIT);
  /** (baking only) this texel lies at (u, y, v) and faces n. */
  mark(x: number, y: number, u: number, h: number, v: number, nx: number, ny: number, nz: number) {
    const s = this.sink;
    if (!s) return;
    const i = (y * LIGHT_W + x) * 6;
    if (i + 6 > s.at.length) { const b = new Float32Array(Math.max(i + 6, s.at.length * 2)); b.set(s.at); s.at = b; }
    s.at.set([u, h, v, nx, ny, nz], i);
    s.size = Math.max(s.size, y + 1);
  }
}
