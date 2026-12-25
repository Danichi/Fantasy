import * as THREE from 'three';

// Shared world noise (r: gusts / lushness, g: patches / dryness, b: fine grain).
// Grass, terrain and flowers sample the same texture at the same world scale,
// so blade colour and the ground under it always agree.
//
// The alpha channel is white noise, one value to a texel. Read half way between
// texels it is value noise for the price of one texture read, where hashing the
// four corners in a shader costs sixty sums (LATTICE_GLSL; the ground's shader
// alone wants a dozen of them a pixel).

function build() {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  let seed = 90127;
  const white = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 16;
  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x: number, y: number, f: number, seed: number) => {
    const X = (x / N) * f, Y = (y / N) * f;
    const xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (a: number, b: number) => hash((((a % f) + f) % f) + seed, (((b % f) + f) % f) + seed * 3.1);
    return (w(xi, yi) * (1 - u) + w(xi + 1, yi) * u) * (1 - v) + (w(xi, yi + 1) * (1 - u) + w(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4;
      data[k] = (vn(x, y, 4, 1) * 0.6 + vn(x, y, 8, 2) * 0.3 + vn(x, y, 16, 3) * 0.1) * 255;
      data[k + 1] = (vn(x, y, 6, 7) * 0.7 + vn(x, y, 12, 8) * 0.3) * 255;
      data[k + 2] = vn(x, y, 32, 11) * 255;
      data[k + 3] = white() & 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter; // no shimmer on distant hills
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** GLSL: `float latticeNoise(vec2 p)`, value noise with one cell to the unit. Wants `uniform sampler2D tNoise` (worldNoise) and `float groundLod`, log2 of the pixel's size in metres. */
export const LATTICE_GLSL = /* glsl */ `
  float latticeNoise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    return textureLod(tNoise, (i + f * f * (3. - 2. * f) + .5) * ${(1 / 256).toFixed(8)}, max(0., groundLod)).a;
  }
`;

let cached: THREE.DataTexture | null = null;
export function worldNoise() {
  return (cached ??= build());
}
