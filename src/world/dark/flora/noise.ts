/** Small seeded maths for growing things. */
export type Rng = () => number;
export function rng(seed: number): Rng {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 0..1 from two whole numbers and a salt: the same place always answers the same. */
export function hash2(x: number, z: number, salt = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const h3 = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(z, 40503)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Value noise, 0..1. */
export function n3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = h3(i, j, k), b = h3(i + 1, j, k), c = h3(i, j + 1, k), d = h3(i + 1, j + 1, k);
  const e = h3(i, j, k + 1), f = h3(i + 1, j, k + 1), g = h3(i, j + 1, k + 1), h = h3(i + 1, j + 1, k + 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u;
  const m = p + (q - p) * v, n = r + (s - r) * v;
  return m + (n - m) * w;
}
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// The ground's own noise (surfaces.ts darkGL), so grass stands where the ground shows straw.
const fr = (x: number) => x - Math.floor(x);
function dH(x: number, y: number, z: number) {
  x = fr(x * 0.1031); y = fr(y * 0.1031); z = fr(z * 0.1031);
  const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32);
  return fr((x + d + y + d) * (z + d));
}
function dN(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const p = mix(dH(i, j, k), dH(i + 1, j, k), u), q = mix(dH(i, j + 1, k), dH(i + 1, j + 1, k), u);
  const r = mix(dH(i, j, k + 1), dH(i + 1, j, k + 1), u), s = mix(dH(i, j + 1, k + 1), dH(i + 1, j + 1, k + 1), u);
  return mix(mix(p, q, v), mix(r, s, v), w);
}
const dF = (x: number, y: number, z: number) =>
  dN(x, y, z) * 0.52 + dN(x * 2.07 + 3.1, y * 2.07 + 3.1, z * 2.07 + 3.1) * 0.27 + dN(x * 4.3 + 7.7, y * 4.3 + 7.7, z * 4.3 + 7.7) * 0.14 + dN(x * 9.1, y * 9.1, z * 9.1) * 0.07;
/** How much straw the ground wears at a spot, 0..1 (ground.ts `straw`, before paths and slopes). */
export function strawAt(x: number, z: number) {
  const big = dF(x * 0.018, 0, z * 0.018), fine = dF(x * 0.37 + 11, 11, z * 0.37 + 11);
  return smooth(0.47, 0.62, big * 0.55 + fine * 0.45 + 0.04);
}
