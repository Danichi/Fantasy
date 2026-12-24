import { BASE_WAVES, STORM_WAVES, SEA } from '../world/sea/seaState';

// The water under a hull: the drawn surface's height at a point, its slope, and
// how the water itself is moving there. (A Gerstner wave carries water sideways
// as it lifts it, so the point drawn over (x, z) started somewhere else: one
// correction step finds it, and the boat sits on the wave you see.)

export interface Water { y: number; nx: number; ny: number; nz: number; vx: number; vy: number; vz: number }
export const water = (): Water => ({ y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0 });

const TAU = Math.PI * 2, G = 9.8;
const train = ([dx, dz, len, amp, q]: readonly number[], storm: boolean) => {
  const l = Math.hypot(dx, dz), k = TAU / len, c = Math.sqrt(G / k);
  return { x: dx / l, z: dz / l, k, w: k * c, amp, q, storm };
};
const TRAINS = [...BASE_WAVES.map((w) => train(w, false)), ...STORM_WAVES.map((w) => train(w, true))];

export function swellAt(x: number, z: number, out: Water, t = SEA.t, amp = SEA.amp, storm = SEA.storm) {
  let ox = 0, oz = 0;
  for (const w of TRAINS) {
    const A = w.amp * (w.storm ? storm : amp);
    if (A < 1e-4) continue;
    const cs = Math.cos(w.k * (w.x * x + w.z * z) - w.w * t) * A * w.q;
    ox += w.x * cs; oz += w.z * cs;
  }
  const sx = x - ox, sz = z - oz;
  let y = 0, nx = 0, ny = 1, nz = 0, vx = 0, vy = 0, vz = 0;
  for (const w of TRAINS) {
    const A = w.amp * (w.storm ? storm : amp);
    if (A < 1e-4) continue;
    const f = w.k * (w.x * sx + w.z * sz) - w.w * t, cs = Math.cos(f), sn = Math.sin(f);
    y += A * sn;
    nx -= w.x * w.k * A * cs; nz -= w.z * w.k * A * cs; ny -= w.q * w.k * A * sn;
    vx += w.x * w.q * A * w.w * sn; vz += w.z * w.q * A * w.w * sn; vy -= A * w.w * cs;
  }
  const l = Math.hypot(nx, ny, nz);
  out.y = y; out.nx = nx / l; out.ny = ny / l; out.nz = nz / l; out.vx = vx; out.vy = vy; out.vz = vz;
  return out;
}
