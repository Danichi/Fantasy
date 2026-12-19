import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { Kit, V, pi } from './kit';

// The top skin is continuous across the slope. V runs down the reeds, with
// small offsets at bundle boundaries and ragged cut ends at the drip line.
function reedSkin(width: number, length: number, seed: number) {
  const random = mulberry32(seed),
    nx = Math.ceil(width * 37),
    nz = Math.ceil(length * 6);
  const positions = [],
    uv = [],
    indices = [];
  for (let i = 0; i <= nx; i++) {
    const x = width * (i / nx - 0.5),
      ridge = 0.025 * Math.sin(x * 19) + 0.013 * random(),
      edge = 0.077 * random() + 0.032 * Math.sin(x * 8);
    for (let j = 0; j <= nz; j++) {
      const t = j / nz,
        z = t * length + (j === nz ? edge : 0);
      positions.push(x, 0.026 + ridge + 0.013 * Math.sin(z * 9 + x) + 0.008 * random(), z);
      uv.push(x * 0.84, z * 0.67);
      const n = i * (nz + 1) + j;
      if (i && j) indices.push(n - nz - 2, n - nz - 1, n, n - nz - 2, n, n - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function covering(k: Kit, s: number, span: number, pitch: number, peak: number) {
  const straw = k.plot.kind === 'cottage',
    clay = k.plot.kind === 'merchant';
  const length = span / Math.cos(pitch),
    width = 2 * k.plot.d + 1.34,
    turn = (s * pi) / 2;
  const r = mulberry32(745 + s),
    mat = straw ? 'thatch' : clay ? 'tile' : 'slate',
    colour = straw ? 0xffda92 : clay ? 0xf1b999 : 0x9aaab5;
  const at = (t: number, h: number, z: number) => new V(s * t * Math.cos(pitch), peak - t * Math.sin(pitch) + h, z);
  const mid = at(length * 0.5, straw ? 0.31 : 0.124, 0);
  k.box(mat, colour, mid.x, mid.y, 0, width, straw ? 0.42 : 0.084, length, pitch, turn);
  if (straw) {
    const name = 'reed' + s;
    k.lib.geo.set(name, reedSkin(width, length, 322 + s));
    const top = 0.31 + 0.21 / Math.cos(pitch);
    k.put(name, mat, 0xffecb9, 0, peak + top, 0, 1, 1, 1, pitch, turn);
    // Slim cut stems form a broken silhouette along the rake and eaves.
    if (!k.lib.geo.has('reedTip')) k.lib.geo.set('reedTip', new T.CylinderGeometry(0.23, 0.5, 1, 4));
    for (let i = 0; i < 1450; i++) {
      const verge = i < 650,
        z = verge ? (i % 2 ? 1 : -1) * (width * 0.5 + r() * 0.018 - 0.005) : width * (r() - 0.5);
      const t = verge ? 0.46 + r() * (length - 0.46) : length + 0.09 * r(),
        h = verge ? 0.19 + r() * (top - 0.19) : 0.16 + r() * 0.43;
      k.beam(
        at(t - 0.28 - r() * 0.17, h, z),
        at(t + 0.1 * r(), h - 0.087 * r(), z + 0.035 * (r() - 0.5)),
        0.005 + r() * 0.011,
        r() < 0.5 ? 0x62452e : 0x88683f,
        'plain',
        'reedTip',
      );
    }
    for (let i = 0; i < width / 0.31; i++) {
      const z = -width / 2 + i * 0.31;
      for (const dir of [-1, 1])
        k.beam(at(0.06, top + 0.054, z), at(0.67, top + 0.052, z + dir * 0.145), 0.024, 0xf8c287, 'wood', 'rod');
    }
  } else {
    // Overlapping, staggered courses with half tiles on alternating ends.
    const rows = Math.ceil(length / 0.34),
      cols = Math.ceil(width / (clay ? 0.245 : 0.33)),
      step = length / rows,
      w = width / cols;
    for (let row = 0; row < rows; row++) {
      const split = row % 2;
      for (let i = 0; i < cols + split; i++) {
        const a = Math.max(0, i - split * 0.5),
          b = Math.min(cols, i + 1 - split * 0.5);
        const p = at((row + 0.5) * step, 0.227 + 0.009 * r(), (a + b) * w * 0.5 - width * 0.5);
        k.put(
          'box',
          mat,
          colour,
          p.x,
          p.y,
          p.z,
          (b - a) * w - 0.003,
          0.059,
          step + 0.096 + r() * 0.017,
          pitch - 0.137,
          turn,
          0.015 * (r() - 0.5),
        );
      }
    }
  }
  if (s === 1) {
    const count = Math.ceil(width / 0.43);
    for (let j = 0; j < count; j++)
      k.put(
        'rod',
        mat,
        colour,
        0,
        peak + (straw ? 0.57 : 0.26),
        width * ((j + 0.5) / count - 0.5),
        straw ? 0.33 : 0.24,
        width / count + 0.006,
        straw ? 0.33 : 0.24,
        pi / 2,
      );
  }
}
