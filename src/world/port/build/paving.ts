import { BASIN_QUAY, CITY_QUAY, PORT_ORIGIN, along, localGround, pavedIn, shoreAt, sideOf, streetBeside, type P2 } from '../../portCity';
import { heightAt } from '../../terrainHeight';
import type { PortYard } from './context';
import { TINT, tone, type V3 } from './mason';

// The city's own streets: setts with their wheel lines, gutters and puddles,
// and slabs on the squares and quays. They lie on the terrain's two-metre
// triangles, so feet and colliders notice nothing.

const STEP = 2, BLOCK = 16, N = BLOCK / STEP;

/** The ground dips over its last metres to the water, behind the quay walls. The quays stand level there, and so does their paving. */
export function levelQuays() {
  const line = [...along(CITY_QUAY, 4), ...along(BASIN_QUAY, 4)];
  return (u: number, v: number, h: number) => {
    const d = shoreAt(u, v).d;
    if (d > 6 || d < -3 || h > 2.4 || !line.some((p) => (p.u - u) ** 2 + (p.v - v) ** 2 < 90)) return h;
    const a = shoreAt(u + 1, v).d - shoreAt(u - 1, v).d, b = shoreAt(u, v + 1).d - shoreAt(u, v - 1).d, l = Math.hypot(a, b) || 1, back = 7 - d, inland = localGround(u + (a / l) * back, v + (b / l) * back);
    return inland > 1.5 && inland < 3.4 ? Math.max(h, Math.min(inland, 2 + Math.max(0, inland - 2) * 0.6)) : h;
  };
}

export function buildPaving(y: PortYard) {
  const m = y.m, up: V3 = [0, 1, 0], level = levelQuays(), basin = along(BASIN_QUAY, 2);
  for (let v = -544; v < 304; v += BLOCK) for (let u = -352; u < 480; u += BLOCK) {
    if (pavedIn(u + BLOCK / 2, v + BLOCK / 2).in < -BLOCK) continue;
    const inside = Array.from({ length: (N + 1) ** 2 }, (_, i) => pavedIn(u + (i % (N + 1)) * STEP, v + Math.floor(i / (N + 1)) * STEP).in);
    if (Math.max(...inside) < -0.4) continue;
    const W = N + 3, high = new Float32Array(W * W), h = (i: number, j: number) => high[(j + 1) * W + i + 1];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) high[j * W + i] = level(u + (i - 1) * STEP, v + (j - 1) * STEP, heightAt(PORT_ORIGIN[0] + u + (i - 1) * STEP, PORT_ORIGIN[1] + v + (j - 1) * STEP));
    const normal = (i: number, j: number): V3 => { const a = h(i - 1, j) - h(i + 1, j), b = h(i, j - 1) - h(i, j + 1), l = Math.hypot(a, STEP * 2, b); return Math.abs(a) + Math.abs(b) > 9 ? up : [a / l, (STEP * 2) / l, b / l]; };
    m.pave(u, v, N, STEP, h, normal, (i, j) => {
      const corners = [0, 1, 2, 3].map((e) => (j + (e >> 1)) * (N + 1) + i + (e & 1));
      if (Math.max(...corners.map((c) => inside[c])) < -0.4) return null;
      const hs = [h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)];
      if (Math.min(...hs) < -0.6) return null; // (over a quay's edge)
      const cu = u + (i + 0.5) * STEP, cv = v + (j + 0.5) * STEP, at = pavedIn(cu, cv), s = streetBeside(cu, cv), quay = s && ['quay', 'pier', 'mole', 'tavern'].includes(s.id);
      // The basin's apron joins on here: no kerb, so no gutter and no ragged edge.
      const joins = basin.some((p) => (p.u - cu) ** 2 + (p.v - cv) ** 2 < 49);
      const ways = corners.map((c, e): P2 => [s && !(at.slabs && !quay) ? sideOf(s, cu + ((e & 1) - 0.5) * STEP, cv + ((e >> 1) - 0.5) * STEP) : 90, joins ? Math.max(inside[c], 3) : inside[c]]);
      // (a cell that straddles the middle of the way must not fold over)
      return { mat: at.slabs || quay ? 'paving' : 'setts', tint: tone(TINT.white, at.slabs ? 1 : 0.94), ways };
    });
  }
}
