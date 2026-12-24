// The breeze (docs/design/sailing.md §2): the wind over the sea isn't even. Puffs
// drift downwind as patches a boat can see coming (dark, ruffled water) and
// sail into. One small tiling chart holds them, so the boats here and the
// ocean shader read exactly the same gusts.

/** The chart: SIZE x SIZE texels, each CELL metres, repeating. */
export const GUST_SIZE = 64, GUST_CELL = 12;
export const GUST_SPAN = GUST_SIZE * GUST_CELL;

function chart() {
  // (A fixed seed: the pattern is part of the world.)
  let seed = 0x2f6b1d;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (n: number) => {
    const g = Float32Array.from({ length: n * n }, rnd);
    return (x: number, y: number) => {
      const u = (x / GUST_SIZE) * n, v = (y / GUST_SIZE) * n, i = Math.floor(u), j = Math.floor(v);
      const f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h);
      const at = (p: number, q: number) => g[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const broad = layer(8), mid = layer(17), fine = layer(32);
  const out = new Uint8Array(GUST_SIZE * GUST_SIZE);
  for (let j = 0; j < GUST_SIZE; j++) for (let i = 0; i < GUST_SIZE; i++) {
    const n = broad(i, j) * 0.56 + mid(i, j) * 0.32 + fine(i, j) * 0.12;
    // Mostly an even breeze, with clear-edged puffs standing in it.
    const t = Math.max(0, Math.min(1, (n - 0.44) / 0.24));
    out[j * GUST_SIZE + i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  return out;
}
export const GUST_CHART = chart();

/** How far the pattern has blown (m). seaState advances and saves it. */
export const BREEZE = { x: 0, z: 0 };
export function driftBreeze(dt: number, dirX: number, dirZ: number, wind: number) {
  const v = 3 + wind * 5;
  // (Kept inside one repeat, so float32 in the shader stays exact.)
  BREEZE.x = (BREEZE.x + dirX * v * dt) % GUST_SPAN;
  BREEZE.z = (BREEZE.z + dirZ * v * dt) % GUST_SPAN;
}

/** The puff over a point: 0 (the steady breeze) .. 1 (the heart of a gust). */
export function gustAt(x: number, z: number) {
  // Bilinear with texel centres at +0.5, as the graphics card samples it.
  const u = (x - BREEZE.x) / GUST_CELL - 0.5, v = (z - BREEZE.z) / GUST_CELL - 0.5;
  const i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, M = GUST_SIZE - 1;
  const at = (p: number, q: number) => GUST_CHART[(q & M) * GUST_SIZE + (p & M)];
  return ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h) / 255;
}
/** What a puff does to the wind's strength. */
export const gustFactor = (g: number) => 0.86 + g * 0.5;
