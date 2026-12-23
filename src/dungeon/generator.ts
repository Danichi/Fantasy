// ---------------------------------------------------------------------------
// Labyrinth generator. A seeded perfect maze (recursive backtracker) is cut
// into two regions by a locked gate on the only route to the stairs; loops
// and rooms are then added *within* each region, so the gate can never be
// bypassed. Cells are 0..w-1 by 0..h-1, row 0 is north.
// Walls: hWall[j*w+i] is the north edge of cell (i,j) (j = 0..h),
//        vWall[j*(w+1)+i] is the west edge of cell (i,j) (i = 0..w).
// ---------------------------------------------------------------------------

export type Cell = [number, number];

export interface Spawn {
  cell: Cell;
  kind: 'green' | 'blue' | 'cave' | 'magma' | 'armour' | 'orc';
}

export interface FloorLayout {
  w: number;
  h: number;
  hWall: Uint8Array;
  vWall: Uint8Array;
  entrance: Cell;
  exit: Cell; // stairs down (floor 1) or boss arena centre (floor 2)
  gate: { cell: Cell; dir: 'n' | 's' | 'e' | 'w' } | null;
  key: Cell | null;
  chests: { cell: Cell; loot: string }[];
  spikes: Cell[];
  darts: { plate: Cell; from: Cell }[];
  spawns: Spawn[];
  rooms: { x: number; y: number; w: number; h: number }[];
  torches: { cell: Cell; dir: 'n' | 's' | 'e' | 'w' }[];
  /** region id per cell: 0 before the gate, 1 after */
  region: Uint8Array;
}

const DIRS: ['n' | 's' | 'e' | 'w', number, number][] = [['n', 0, -1], ['s', 0, 1], ['e', 1, 0], ['w', -1, 0]];

export class Grid {
  constructor(public w: number, public h: number, public hWall: Uint8Array, public vWall: Uint8Array) {}
  static walled(w: number, h: number) {
    return new Grid(w, h, new Uint8Array(w * (h + 1)).fill(1), new Uint8Array((w + 1) * h).fill(1));
  }
  in(i: number, j: number) {
    return i >= 0 && j >= 0 && i < this.w && j < this.h;
  }
  /** Is there a wall on side `d` of cell (i,j)? */
  wall(i: number, j: number, d: 'n' | 's' | 'e' | 'w') {
    if (d === 'n') return this.hWall[j * this.w + i] === 1;
    if (d === 's') return this.hWall[(j + 1) * this.w + i] === 1;
    if (d === 'w') return this.vWall[j * (this.w + 1) + i] === 1;
    return this.vWall[j * (this.w + 1) + i + 1] === 1;
  }
  set(i: number, j: number, d: 'n' | 's' | 'e' | 'w', v: 0 | 1) {
    if (d === 'n') this.hWall[j * this.w + i] = v;
    else if (d === 's') this.hWall[(j + 1) * this.w + i] = v;
    else if (d === 'w') this.vWall[j * (this.w + 1) + i] = v;
    else this.vWall[j * (this.w + 1) + i + 1] = v;
  }
  neighbours(i: number, j: number, blocked?: (i: number, j: number, d: 'n' | 's' | 'e' | 'w') => boolean) {
    const out: [number, number, 'n' | 's' | 'e' | 'w'][] = [];
    for (const [d, dx, dy] of DIRS) {
      const ni = i + dx, nj = j + dy;
      if (!this.in(ni, nj) || this.wall(i, j, d)) continue;
      if (blocked?.(i, j, d)) continue;
      out.push([ni, nj, d]);
    }
    return out;
  }
  /** BFS distances from a cell (-1 = unreachable). */
  bfs(start: Cell, blocked?: (i: number, j: number, d: 'n' | 's' | 'e' | 'w') => boolean) {
    const dist = new Int32Array(this.w * this.h).fill(-1);
    const prev = new Int32Array(this.w * this.h).fill(-1);
    const q: number[] = [start[1] * this.w + start[0]];
    dist[q[0]] = 0;
    for (let k = 0; k < q.length; k++) {
      const c = q[k], i = c % this.w, j = (c / this.w) | 0;
      for (const [ni, nj] of this.neighbours(i, j, blocked)) {
        const n = nj * this.w + ni;
        if (dist[n] >= 0) continue;
        dist[n] = dist[c] + 1;
        prev[n] = c;
        q.push(n);
      }
    }
    return { dist, prev };
  }
  openSides(i: number, j: number) {
    return DIRS.filter(([d, dx, dy]) => this.in(i + dx, j + dy) && !this.wall(i, j, d)).length;
  }
}
