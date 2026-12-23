import type { Colour, Mason, V3 } from './mason';
import { TINT, column, mix, tone } from './parts';

// Gothic pieces shared by the Academy and the castle: arcades on carved
// columns, groin vaults with ribs, pinnacles, pointed windows, round towers.
const TAU = Math.PI * 2;

/** Columns carrying round arches along x from x0 to x1, standing on y at z. Returns the bay width. */
export function arcade(m: Mason, x0: number, x1: number, y: number, z: number, o: { bay?: number; col?: number; r?: number; thick?: number; top?: number; tint?: Colour; ends?: [boolean, boolean]; trim?: number } = {}) {
  const len = x1 - x0, n = Math.max(1, Math.round(len / (o.bay ?? 5))), bay = len / n, r = o.r ?? 0.36, h = o.col ?? 4.2, th = o.thick ?? 0.8, w = bay - r * 2.5, t = o.tint ?? TINT.cream, H = w / 2 + (o.top ?? 0.85);
  for (let i = 0; i <= n; i++) if ((i > 0 || o.ends?.[0] !== false) && (i < n || o.ends?.[1] !== false)) column(m, x0 + i * bay, y, z, h, r, { tint: t, order: 'corinthian', flutes: false });
  m.wall('ashlar', len, H, th, (x0 + x1) / 2, y + h, z, Array.from({ length: n }, (_, i) => ({ x: -len / 2 + (i + 0.5) * bay, w, spring: 0.03, trim: o.trim ?? 0.3 })), { tint: t, trimTint: TINT.pale });
  m.solid(len, H - w / 2, th, (x0 + x1) / 2, y + h + w / 2, z);
  return { bay, n, top: y + h + H, crown: y + h + w / 2 };
}
/** A ribbed groin vault over a w x d bay centred on x, z; springs at y and rises by `rise`. Seen from below. */
export function groinVault(m: Mason, x: number, z: number, w: number, d: number, y: number, rise: number, o: { tint?: Colour; rib?: number; n?: number } = {}) {
  const n = o.n ?? 8, t = o.tint ?? 0xf4e6c8, dk = tone(t, 0.8), rib = o.rib ?? 0.24;
  const f = (a: number, b: number) => rise * Math.max(Math.sqrt(Math.max(0, 1 - a * a)), Math.sqrt(Math.max(0, 1 - b * b)));
  const p = (i: number, j: number): V3 => { const a = (i / n) * 2 - 1, b = (j / n) * 2 - 1; return [x + (a * w) / 2, y + f(a, b), z + (b * d) / 2]; };
  const c = (q: V3) => mix(dk, t, Math.min(1, (q[1] - y) / rise));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const A = p(i, j), B = p(i + 1, j), C = p(i + 1, j + 1), D = p(i, j + 1), same = (i < n / 2) === (j < n / 2);
    const T: V3[][] = same ? [[A, B, C], [A, C, D]] : [[A, B, D], [B, C, D]];
    for (const q of T) m.face('ashlar', q, q.map(c));
  }
  const k = 10;
  for (const s of [1, -1]) for (let i = 0; i < k; i++) {
    const q = (e: number): V3 => { const a = -Math.cos((e / k) * Math.PI); return [x + (a * w) / 2, y + rise * Math.sqrt(Math.max(0, 1 - a * a)) - rib * 0.3, z + (s * a * d) / 2]; };
    m.beam('plain', q(i), q(i + 1), rib, rib * 1.15, 0xf0e0c0);
  }
  m.lathe('plain', [[0, -0.34], [rib * 1.6, -0.26], [rib * 1.9, -0.06], [rib * 1.2, 0.04]], x, y + rise, z, 10, { tint: 0xe9d6b0 });
}
/** A pinnacle with crocketed spire and finial, base at y. */
export function pinnacle(m: Mason, x: number, y: number, z: number, h: number, w = 0.9, t: Colour = TINT.cream) {
  m.box('ashlar', w, h * 0.42, w, x, y, z, { tint: t });
  m.box('ashlar', w * 1.25, 0.16, w * 1.25, x, y + h * 0.42, z, { tint: TINT.pale });
  for (let k = 0; k < 4; k++) m.at(x, z, y + h * 0.42 + 0.16, (k * Math.PI) / 2, () => m.face('plain', [[-w * 0.5, 0, w * 0.52], [w * 0.5, 0, w * 0.52], [0, w * 0.95, w * 0.44]], 0xeedfbe));
  m.lathe('ashlar', [[w * 0.6, 0], [w * 0.1, h * 0.5]], x, y + h * 0.42 + 0.16, z, 4, { tint: [tone(t, 0.9), t], from: Math.PI / 4, flat: true });
  for (let i = 1; i < 4; i++) for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4 + Math.PI / 4, r = w * (0.62 - i * 0.12); m.sphere('plain', w * 0.09, x + Math.cos(a) * r, y + h * (0.44 + i * 0.12), z + Math.sin(a) * r, 0xe6d5b0, 5); }
  m.lathe('plain', [[w * 0.06, 0], [w * 0.22, w * 0.18], [w * 0.05, w * 0.36], [w * 0.14, w * 0.5], [0, w * 0.75]], x, y + h * 0.9, z, 6, { tint: 0xeadab6 });
}
/** A tall traceried window in a moulded pointed frame. Foot at y on the wall face z. */
export function gothicWindow(m: Mason, x: number, y: number, z: number, w: number, h: number, id: 'gothic' | 'lancet' | 'lancetLit' = 'gothic') {
  m.decal(id, w, h, x, y, z + 0.02);
  m.archTrim('ashlar', x, y, z, w * 0.97, h - w * 0.86, Math.min(0.42, w * 0.13), 1, 'pointed', TINT.pale, 12, 0.24);
  m.archTrim('plain', x, y, z, w * 1.24, h - w * 0.86, Math.min(0.2, w * 0.06), 1, 'pointed', 0xeadcbc, 12, 0.36);
  m.box('ashlar', w * 1.3, 0.28, 0.5, x, y - 0.28, z + 0.16, { tint: TINT.pale });
}
/** A slender stone dormer with a pointed gable and finial: face at z, foot at y. */
export function gothicDormer(m: Mason, x: number, y: number, z: number, back: number, w = 1.3) {
  const h = 1.9, top = w * 1.25;
  m.box('ashlar', w, h, back, x, y, z - back / 2, { tint: TINT.cream, skip: 'yYZ' });
  m.decal('lancet', w * 0.6, h * 1.02, x, y + 0.2, z + 0.03);
  m.face('ashlar', [[x - w / 2, y + h, z], [x + w / 2, y + h, z], [x, y + h + top, z]], TINT.pale);
  m.face('slate', [[x + w * 0.62, y + h - 0.15, z + 0.12], [x + w * 0.62, y + h - 0.15, z - back], [x, y + h + top + 0.05, z - back], [x, y + h + top + 0.05, z + 0.12]]);
  m.face('slate', [[x - w * 0.62, y + h - 0.15, z - back], [x - w * 0.62, y + h - 0.15, z + 0.12], [x, y + h + top + 0.05, z + 0.12], [x, y + h + top + 0.05, z - back]]);
  for (const s of [-1, 1]) m.beam('plain', [x + s * w * 0.64, y + h - 0.15, z + 0.1], [x, y + h + top + 0.06, z + 0.1], 0.16, 0.18, 0xf2e6cc);
  m.lathe('plain', [[0.1, 0], [0.18, 0.2], [0.05, 0.4], [0, 0.95]], x, y + h + top, z + 0.05, 5, { tint: 0xeadab6 });
}
/** A round battlemented tower with corbels; radius r, base at y, height to the wall walk h. */
export function roundTower(m: Mason, x: number, y: number, z: number, r: number, h: number, o: { tint?: Colour; sink?: number; seg?: number } = {}) {
  const t = o.tint ?? TINT.cream, sink = o.sink ?? 6, seg = o.seg ?? 22, R = r * 1.14, f = tone(t, 0.74);
  m.lathe('ashlar', [[r * 1.16, -sink], [r * 1.1, 0], [r * 1.02, 1.8], [r, h - 1.4], [r * 1.02, h - 1.3]], x, y, z, seg, { tint: [f, tone(t, 0.86), t, t, t] });
  const n = Math.round((TAU * r) / 1.05);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; m.at(x + Math.cos(a) * r * 1.06, z + Math.sin(a) * r * 1.06, y, Math.PI / 2 - a, () => m.box('plain', 0.42, 0.95, r * 0.16, 0, h - 1.35, 0, { tint: 0xe6d6b2 })); }
  m.lathe('ashlar', [[r * 1.0, h - 0.5], [R, h - 0.4], [R, h + 0.9]], x, y, z, seg, { tint: [tone(t, 0.8), t, t] });
  m.lathe('ashlar', [[R - 0.5, h + 0.9], [R - 0.5, h]], x, y, z, seg, { tint: tone(t, 0.85) });
  m.disc('paving', R, x, y + h, z, seg, 0xe6dcc6);
  const c = Math.max(8, Math.round((TAU * R) / 2.2)), a0 = TAU / c;
  for (let i = 0; i < c; i++) {
    m.lathe('ashlar', [[R, 0.9], [R, 1.85], [R - 0.5, 1.85], [R - 0.5, 0.9]], x, y + h, z, 3, { tint: t, from: i * a0, sweep: a0 * 0.62 });
    for (const e of [0, 0.62]) { const a = (i + e) * a0, q = (rr: number, yy: number): V3 => [x + Math.cos(a) * rr, y + h + yy, z + Math.sin(a) * rr], F = [q(R, 0.9), q(R - 0.5, 0.9), q(R - 0.5, 1.85), q(R, 1.85)]; m.face('ashlar', e ? [...F].reverse() : F, tone(t, 0.94)); }
  }
  // the top of the breast between merlons
  m.lathe('ashlar', [[R, 0.9], [R - 0.5, 0.91]], x, y + h, z, seg, { tint: t });
  for (let k = 0; k < 5; k++) { const a = k * 2.3 + x; m.at(x + Math.cos(a) * (r + 0.05), z + Math.sin(a) * (r + 0.05), y, Math.PI / 2 - a, () => m.decal('slit', 0.42, 1.4, 0, h * (0.28 + (k % 3) * 0.2), 0.03)); }
  m.solid(r * 1.75, h + sink, r * 1.75, x, y - sink, z);
}
/** A square battlemented tower on corbels: w x d, walk at h. */
export function squareTower(m: Mason, x: number, y: number, z: number, w: number, d: number, h: number, o: { tint?: Colour; sink?: number; windows?: boolean; yaw?: number } = {}) {
  const t = o.tint ?? TINT.cream, sink = o.sink ?? 6;
  m.at(x, z, y, o.yaw ?? 0, () => {
    m.box('ashlar', w + 0.9, sink + 1.6, d + 0.9, 0, -sink, 0, { tint: tone(t, 0.92), foot: tone(t, 0.7), batter: 0.4, skip: 'Y' });
    m.box('ashlar', w, h - 1.6, d, 0, 1.6, 0, { tint: t, foot: tone(t, 0.9), skip: 'yY' });
    const W = w + 0.9, D = d + 0.9;
    for (const [len, off, yaw] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]] as const) m.at(0, 0, 0, yaw, () => {
      const n = Math.round(len / 1.1); for (let i = 0; i < n; i++) m.box('plain', 0.45, 0.85, 0.5, -len / 2 + ((i + 0.5) / n) * len, h - 0.95, off + 0.18, { tint: 0xe6d6b2 });
      const L = yaw === 0 || yaw === Math.PI ? W : D, half = off + 0.45;
      crenels(m, L, half, h, t);
      if (o.windows !== false) { const k = Math.max(1, Math.floor(len / 5)); for (let f = 0; f < Math.floor((h - 5) / 5); f++) for (let i = 0; i < k; i++) if ((i + f + Math.round(off)) % 2 === 0) m.decal(f ? 'lancet' : 'slit', f ? 0.9 : 0.42, f ? 2.2 : 1.4, -len / 2 + ((i + 0.5) / k) * len, 4.5 + f * 5, off + 0.03); }
    });
    m.box('ashlar', W, 0.3, D, 0, h - 0.18, 0, { tint: TINT.pale });
    m.box('paving', W - 1, 0.04, D - 1, 0, h + 0.12, 0, { tint: 0xe6dcc6, skip: 'Y' });
    m.solid(w, h + sink, d, 0, -sink, 0);
  });
}
/** One side of a battlemented parapet along x, its outer face at z = half, on a walk at h. */
export function crenels(m: Mason, len: number, half: number, h: number, t: Colour, th = 0.5) {
  m.box('ashlar', len, 0.8, th, 0, h + 0.12, half - th / 2, { tint: t });
  const n = Math.max(2, Math.round(len / 2)), w = len / n;
  for (let i = 0; i < n; i++) m.box('ashlar', w * 0.58, 0.95, th, -len / 2 + (i + 0.5) * w, h + 0.92, half - th / 2, { tint: t });
}
