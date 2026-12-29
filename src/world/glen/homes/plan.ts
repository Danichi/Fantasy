// Where a village house is open: the one list that the outside (glen/valley.js),
// the walls you bump into (glen/district.ts) and the room inside (homes/) share.
//
// Everything is in the house's own frame: x across, y up from the pad it stands
// on, z out through the front door. Sides are numbered as they are built,
// turning a quarter each time: 0 the front (+z), 1 (+x), 2 the back, 3 (-x);
// `at` runs along the side as seen from outside, left to right.

export interface Plot { id: number; type: number; w: number; d: number; floors: 1 | 2 }
export interface Opening { side: 0 | 1 | 2 | 3; at: number; w: number; y0: number; y1: number; storey: 0 | 1; /** a built-out window: you look through it into the bay */ bay?: boolean }

/** the floor you walk on, over the pad */
export const FLOOR = 0.13;
/** the upper floor's boards, and the ceiling under them */
export const UPPER = 2.98, UNDER = 2.76;
/** how far the plaster stands in from the plot's edge */
export const INSET = 0.17;
export const DOOR = { w: 1.41, h: 2.26 };
/** Trades whose front has built-out windows upstairs. */
export const oriels = (type: number) => [1, 4, 7, 13, 19].includes(type);

export function windowsOf(p: Plot): Opening[] {
  const out: Opening[] = [], wide = p.id % 5 === 2 ? 1.31 : 1.02;
  for (const side of [0, 1, 2, 3] as const) {
    const W = side % 2 ? p.d : p.w;
    for (const s of [-1, 1]) {
      out.push({ side, at: s * W * 0.311, w: 0.85, y0: 1.83 - 0.566, y1: 1.83 + 0.566, storey: 0 });
      if (p.floors > 1 && side === 0 && oriels(p.type)) out.push({ side, at: s * W * 0.264, w: 1.34, y0: 4.355 - 0.58, y1: 4.355 + 0.62, storey: 1, bay: true });
      else if (p.floors > 1) out.push({ side, at: s * W * 0.245, w: wide, y0: 4.33 - 0.715, y1: 4.33 + 0.715, storey: 1 });
    }
  }
  return out;
}

/** The two halls: the Adventurers' Guild and the abbey. */
export const GUILD = { x: -24, z: -3, a: -0.14, w: 23, d: 13, door: { w: 3.2, h: 3.76 } };
export const ABBEY = { x: -56, z: -52, a: 0.11, w: 18, d: 26, h: 9, door: { w: 2.7, h: 3.55 } };
/** the round window over the abbey's door */
export const ROSE = { y: 6.811, r: 1.54 };
export const MILL = { x: 106, z: -43, door: { w: 1.41, h: 2.26 } };
/** Four small lights round the foot of the mill: which way each looks, and how high. */
export const MILL_LIGHTS = { turns: [3, 5, 11, 13].map((i) => (i * Math.PI) / 8), w: 0.78, y0: 1.2, y1: 2.3 };
export const guildWindows = (): Opening[] => {
  const out: Opening[] = [];
  for (const side of [0, 1, 2, 3] as const) {
    const W = side % 2 ? 13.76 : 23.8, n = side % 2 ? 4 : 7;
    for (let j = 0; j < n; j++) out.push({ side, at: W * ((j + 0.5) / n - 0.5), w: 1.44, y0: 7.74 - 1.2, y1: 7.74 + 1.2, storey: 1 });
    if (side) for (const j of [-1, 0, 1]) out.push({ side, at: j * W * 0.3, w: 1.32, y0: 2.56 - 1.055, y1: 2.56 + 1.055, storey: 0 });
    else for (const j of [-2, -1, 1, 2]) out.push({ side, at: j * 4.52, w: 1.68, y0: 2.46 - 1.13, y1: 2.46 + 1.13, storey: 0 });
  }
  // (the bell tower stands against the far corner; the Quest Wall is behind the middle of the back)
  return out.filter((q) => !(q.side === 2 && (q.storey ? q.at < -6 : q.at < 1)) && !(q.side === 1 && q.storey && q.at > 5));
};
/** Tall lights down both sides of the nave. */
export const abbeyWindows = (): Opening[] => {
  const out: Opening[] = [];
  for (const side of [1, 3] as const) for (const z of [-7.5, -2.5, 2.5]) out.push({ side, at: side === 1 ? -z : z, w: 1.3, y0: 2.6, y1: 7.4, storey: 0 });
  return out;
};
