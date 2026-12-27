import * as THREE from 'three';
import { PORT_ORIGIN } from '../portCity';

// Where grass may grow inside Port Aurelle: wherever the masons laid nothing.
// Every stone of the city is stamped on a sheet of one-metre cells as seen from
// above, so banks, verges and the lighthouse rock are green right up to the
// walls and nothing grows through a floor.

const U0 = -320, V0 = -600, W = 840, H = 940;
let laid: Uint8Array | null = null;

/** Stamp the finished city. Call before its shapes are let go. */
export function stampCity(meshes: readonly THREE.Mesh[]) {
  const sheet = new Uint8Array(W * H);
  const mark = (u: number, v: number) => {
    const i = Math.floor(u - U0), j = Math.floor(v - V0);
    if (i >= 0 && j >= 0 && i < W && j < H) sheet[j * W + i] = 1;
  };
  for (const mesh of meshes) {
    if (!mesh.name.startsWith('port solid') && !mesh.name.startsWith('port walked')) continue;
    const p = mesh.geometry.getAttribute('position').array, at = mesh.geometry.index!.array;
    for (let k = 0; k < at.length; k += 3) {
      const a = at[k] * 3, b = at[k + 1] * 3, c = at[k + 2] * 3;
      const au = p[a], av = p[a + 2], bu = p[b] - au, bv = p[b + 2] - av, cu = p[c] - au, cv = p[c + 2] - av;
      const n = Math.ceil(Math.max(Math.abs(bu), Math.abs(bv), Math.abs(cu), Math.abs(cv), Math.abs(bu - cu), Math.abs(bv - cv)) / 0.8);
      if (n < 2) mark(au + (bu + cu) / 3, av + (bv + cv) / 3);
      else for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) mark(au + (bu * i + cu * j) / n, av + (bv * i + cv * j) / n);
    }
  }
  laid = sheet;
}

/** Is this open ground of the city, a step away from anything built? */
export function cityGreen(x: number, z: number) {
  if (!laid) return false;
  const i = Math.floor(x - PORT_ORIGIN[0] - U0), j = Math.floor(z - PORT_ORIGIN[1] - V0);
  if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return true;
  for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (laid[(j + b) * W + i + a]) return false;
  return true;
}
