import { CLOTH, METAL, type Side } from '../../rooms/dress';
import type { Look } from '../../rooms/kit';
import { against, type House } from './bones';
import { millstone } from './pieces';
import { ABBEY, DOOR, FLOOR, MILL_LIGHTS, ROSE } from './plan';

// The abbey's nave and the windmill's round floor.

type V3 = [number, number, number];
const { IRON, BRASS } = METAL, OAK: Look = { tint: '#7f6a56' }, PALE: Look = { tint: '#e2d6be' };

/** Columns down both sides, tall lights between them, a timber roof, and an altar in the east. */
export function abbey(h: House) {
  const { k, d, W, D, eave: H } = h, back = -D / 2, front = D / 2, T = 0.27; // (short of the stone outside)
  const porch = 7.0; // the front, where the two towers come down either side of the way in
  k.slab('flags', [-W / 2, 0, -D / 2], [0, 0, 1], [1, 0, 0], D, W, 0.14, { tint: '#c6bca8' });
  k.box('flags', ABBEY.door.w, 0.12, 0.7, 0, -0.045, front + 0.35, { tint: '#b7ab98', solid: false });
  for (const s of ['w', 'e', 'n'] as Side[]) {
    const side = s === 'w' || s === 'e', at = side ? (s === 'w' ? -W / 2 : W / 2) : back, mine = h.lights.filter((q) => q.side === s);
    k.wall('limewash', s, at, side ? -D / 2 : -W / 2 - T, side ? D / 2 : W / 2 + T, -0.12, H, T, mine.map((q) => ({ at: q.at, w: q.w, y0: q.y0, y1: q.y1, clear: 0.8 })), { tint: '#e6dcc6' });
    for (const q of mine) against(h, s, q.at, () => { k.box('flags', q.w + 0.3, 0.12, T + 0.14, 0, q.y0 - 0.05, -T / 2 + 0.05, { ...PALE, solid: false }); for (const e of [-1, 1]) k.cyl('flags', 0.07, q.y1 - q.y0 + 0.1, e * (q.w / 2 + 0.09), (q.y0 + q.y1) / 2, 0.03, { ...PALE, solid: false }, 10); for (let i = 0; i < 9; i++) { const a = (Math.PI * i) / 8; k.box('flags', 0.2, 0.16, 0.14, Math.cos(a) * (q.w / 2 + 0.1), q.y1 + Math.sin(a) * 0.34, 0.04, { ...PALE, solid: false }, 0, 0, a - Math.PI / 2); } });
  }
  // The way in, between the towers, with the rose over the door.
  const pw = 2.55;
  k.wall('limewash', 's', front, -pw, pw, -0.12, H + 5.4, T, [{ at: 0, w: ABBEY.door.w, y0: -0.12, y1: ABBEY.door.h - FLOOR, dark: true }, { at: 0, w: ROSE.r * 1.42, y0: ROSE.y - ROSE.r * 0.71 - FLOOR, y1: ROSE.y + ROSE.r * 0.71 - FLOOR, clear: 0.6 }], { tint: '#e6dcc6' });
  for (const s of [-1, 1]) {
    k.box('limewash', W / 2 - pw + 0.3, H + 5, front - porch + 0.3, s * (pw + (W / 2 - pw + 0.3) / 2), (H + 5) / 2, porch + (front - porch + 0.3) / 2, { tint: '#e2d7c0' });
    h.solid(W / 2 - pw, H, front - porch, s * (pw + (W / 2 - pw) / 2), H / 2, porch + (front - porch) / 2);
    k.cyl('flags', 0.2, 4.6, s * (pw - 0.02), 2.3, porch + 0.05, PALE, 14); k.box('flags', 0.62, 0.22, 0.62, s * pw, 4.65, porch + 0.05, PALE); k.box('flags', 0.62, 0.3, 0.62, s * pw, 0.15, porch + 0.05, PALE);
    // Niches with a figure in each, facing the nave.
    k.at(s * (pw + 2.9), porch - 0.02, Math.PI, () => { k.box('flags', 1.3, 1.0, 0.5, 0, 0.5, 0.25, PALE); k.prop('king', 0, 1.0, 0.45, 0, { s: 0.72 }); d.candles(-0.45, 1.0, 0.36, 5, 2); d.candles(0.45, 1.0, 0.36, 4, 1.6); h.d.solid(1.3, 1, 0.6, 0, 0.5, 0.3); });
  }
  arch(h, 0, porch + 0.05, pw - 0.02, 4.75, 1.5);
  for (const s of [-1, 1]) k.beam('joinery', [s * (ABBEY.door.w / 2 + 0.1), 0, front - 0.05], [s * (ABBEY.door.w / 2 + 0.1), ABBEY.door.h, front - 0.05], 0.22, 0.2, OAK); k.beam('joinery', [-ABBEY.door.w / 2 - 0.3, ABBEY.door.h, front - 0.05], [ABBEY.door.w / 2 + 0.3, ABBEY.door.h, front - 0.05], 0.26, 0.26, OAK);
  k.block(ABBEY.door.w, ABBEY.door.h, 0.05, 0, ABBEY.door.h / 2, front + 0.32);
  // Tracery in the rose, seen against the sky.
  k.at(0, front + 0.12, 0, () => { const ring = (r: number, x = 0, y = 0, q = 0.035) => k.cord('plain', Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 6.2832; return [x + Math.cos(a) * r, ROSE.y - FLOOR + y + Math.sin(a) * r, 0] as V3; }), q, { tint: '#b8ab92', solid: false }, 6); ring(ROSE.r * 0.25, 0, 0, 0.05); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; ring(ROSE.r * 0.2, Math.cos(a) * ROSE.r * 0.54, Math.sin(a) * ROSE.r * 0.54); } });
  // The arcades.
  const cx = 4.7, cols = [-9.4, -5.0, -0.0, 4.6], spring = 5.3;
  for (const s of [-1, 1]) {
    for (const z of cols) {
      k.lathe('flags', [[0, 0], [0.62, 0], [0.62, 0.24], [0.5, 0.34], [0.5, 0.42], [0.4, 0.52], [0.36, 0.6], [0.34, spring - 0.5], [0.4, spring - 0.42], [0.42, spring - 0.3], [0.62, spring - 0.06], [0.62, spring + 0.1], [0, spring + 0.1]], s * cx, 0, z, PALE, 18);
      k.block(0.7, spring, 0.7, s * cx, spring / 2, z); h.solid(0.8, spring, 0.8, s * cx, spring / 2, z);
    }
    const stops = [back, ...cols, porch];
    for (let i = 0; i < stops.length - 1; i++) { const a = stops[i], b = stops[i + 1], w = (b - a) / 2 - 0.32; if (w > 0.5) k.at(s * cx, (a + b) / 2, Math.PI / 2, () => arch(h, 0, 0, w, spring + 0.1, Math.min(1.7, w), true)); }
    k.box('limewash', 0.5, H + 2.6 - spring - 1.85, porch - back, s * cx, (H + 2.6 + spring + 1.85) / 2, (porch + back) / 2, { tint: '#e6dcc6' });
  }
  // Its roof: boards over trusses of old oak.
  const span = W / 2 + 0.2, rise = 6.6, slope = Math.hypot(span, rise), a = rise / slope, b = span / slope;
  for (const s of [-1, 1]) {
    k.slab('boards', [s < 0 ? -W / 2 - 0.2 : W / 2 + 0.2, H, (s < 0 ? 1 : -1) * (D / 2 + 0.2)], [0, 0, s < 0 ? -1 : 1], [-s * b, a, 0], D + 0.4, slope, 0.1, { tint: '#8f7c68' });
    for (let j = 0; j < 14; j++) { const w = span * 2 * (1 - j / 14); k.box('limewash', w, rise / 14, 0.24, 0, H + (rise * (j + 0.5)) / 14, s * (D / 2 + 0.12), { tint: '#e6dcc6', edge: 0 }); }
    for (const f of [0.34, 0.68]) k.beam('joinery', [s * span * (1 - f), H + rise * f - 0.08, back], [s * span * (1 - f), H + rise * f - 0.08, front], 0.2, 0.24, OAK);
  }
  for (const z of [-10.6, -7.2, -2.5, 2.3, 5.9]) {
    k.beam('joinery', [-cx, H + 2.4, z], [cx, H + 2.4, z], 0.28, 0.34, OAK, 0.02); k.beam('joinery', [0, H + 2.5, z], [0, H + rise - 0.1, z], 0.2, 0.2, OAK);
    for (const s of [-1, 1]) { k.beam('joinery', [s * (span - 0.15), H, z], [0, H + rise - 0.1, z], 0.2, 0.28, OAK, 0.014); k.beam('joinery', [s * (cx - 0.2), H + 1.1, z], [s * (cx - 1.5), H + 2.3, z], 0.17, 0.2, OAK); }
  }
  // Benches with a way between, a long blue runner, wheels of candles.
  k.at(0, 0, 0, () => { k.box('linen', 1.7, 0.014, porch - back - 5.4, 0, 0.008, (porch + back) / 2 + 2.5, { tint: '#2a4068', solid: false, edge: 0.004 }); for (const s of [-1, 1]) k.box('linen', 0.07, 0.016, porch - back - 5.4, s * 0.76, 0.009, (porch + back) / 2 + 2.5, { tint: '#c79a4a', solid: false, edge: 0.004 }); });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.at(s * 2.55, -4.3 + i * 1.62, Math.PI, () => { d.bench(2.7, true); d.solid(2.7, 0.9, 0.45, 0, 0.45, 0); if (k.rnd() < 0.5) d.book((k.rnd() - 0.5) * 2, 0.5, 0, 0.13, 0.03, 0.18, k.rnd()); });
  for (const z of [-3.6, 2.6]) d.wheel(0, 4.4, z, H + 2.3, 1.15, 16, 24);
  // The altar on its three steps, and the light it is named for.
  for (let i = 0; i < 3; i++) { const w = 8.4 - i * 0.9, dep = 4.6 - i * 0.55, y = 0.17 * (i + 1); k.box('flags', w, 0.17, dep, 0, y - 0.085, back + dep / 2, { tint: '#d2c7b0' }); h.solid(w, y, dep, 0, y / 2, back + dep / 2); }
  k.at(0, back + 1.7, 0, () => {
    k.box('flags', 2.6, 0.92, 0.95, 0, 0.46, 0, { tint: '#e0d6c2', edge: 0.02 }); k.box('flags', 2.9, 0.12, 1.15, 0, 0.98, 0, PALE); d.solid(2.9, 1.04, 1.1);
    k.sheet('linen', 16, 14, (p, q) => { const z = 0.62 - q * 1.24, over = Math.max(0, Math.abs(z) - 0.585); return [(p - 0.5) * 1.5, 1.048 - (over > 0 ? over * 14 : 0) + 0.004 * Math.sin(p * 20), Math.sign(z) * Math.min(Math.abs(z), 0.595)]; }, { tint: '#e8e0cc', solid: false }, [1.5, 1.4]);
    d.openBook(0, 1.06, 0.12, 0, 1.4); for (const s of [-1, 1]) { d.candelabrum(s * 1.05, 1.05, 0, 5, 0, 3.4); k.prop('goblet', s * 0.5, 1.05, -0.1); }
  }, 0.51);
  k.at(0, back + 0.02, 0, () => {
    // A disc of beaten brass with rays, a lamp hung before it that is never let out.
    k.lathe('plain', [[0, 0.05], [0.5, 0.045], [0.62, 0.02], [0.64, 0], [0, 0]], 0, 4.5, 0.02, BRASS, 40, Math.PI / 2);
    for (let i = 0; i < 24; i++) { const q = (i / 24) * 6.2832, l = i % 2 ? 0.55 : 0.95; k.box('plain', 0.05, l, 0.02, Math.cos(q) * (0.72 + l / 2), 4.5 + Math.sin(q) * (0.72 + l / 2), 0.04, { ...BRASS, solid: false }, 0, 0, q - Math.PI / 2); }
    k.cord('plain', [[0, 7.6, 1.1], [0, 3.5, 1.1]], 0.012, BRASS, 5); k.lathe('plain', [[0, -0.2], [0.1, -0.16], [0.17, 0], [0.18, 0.04], [0.15, 0.04], [0, -0.1]], 0, 3.4, 1.1, BRASS, 18); k.flame(0, 3.52, 1.1, 0.2, 0); k.flame(0, 3.52, 1.1, 0.7, 3); k.lamp(0, 3.6, 1.2, 16, '#ffcf90', 0.2);
    for (const [x, i] of [[-3.1, 0], [3.1, 1]] as const) k.at(x, 0.05, 0, () => d.banner(1.3, 4.2, 7.2, i ? CLOTH.indigo : CLOTH.madder, 1));
  });
  for (const s of [-1, 1]) { k.at(s * 3.4, back + 1.1, 0, () => { d.candelabrum(0, 0, 0, 5, 0, 4); }, 0.51); k.at(s * (W / 2 - 0.1), -9.6, -s * Math.PI / 2, () => { d.settle(2.2, 1.5); }); }
  // The font, the candle stand, the lectern, the names of the dead.
  k.at(-6.6, 5.2, 0, () => { k.lathe('flags', [[0, 0], [0.6, 0], [0.6, 0.16], [0.36, 0.24], [0.26, 0.5], [0.36, 0.74], [0.62, 0.86], [0.64, 1.02], [0.52, 1.02], [0.46, 0.92], [0, 0.88]], 0, 0, 0, PALE, 24); k.lathe('plain', [[0, 0], [0.5, 0], [0, 0.002]], 0, 0.97, 0, { tint: '#3c565e', rough: 0.04, solid: false }, 22); d.solid(1.1, 1, 1.1); });
  k.at(6.7, 5.3, 0, () => { for (let j = 0; j < 3; j++) { k.box('plain', 1.5, 0.03, 0.18, 0, 0.8 + j * 0.16, 0.2 - j * 0.2, IRON); for (let i = 0; i < 8; i++) d.candle(-0.66 + i * 0.19, 0.81 + j * 0.16, 0.2 - j * 0.2, k.rnd() < 0.8); } for (const x of [-0.7, 0.7]) k.box('plain', 0.04, 1.1, 0.04, x, 0.55, 0, IRON); k.lamp(0, 1.5, 0.3, 9, '#ffc48c', 0.3); d.solid(1.5, 1.1, 0.6); });
  k.at(2.5, -7.0, 0.5, () => { k.lathe('joinery', [[0, 0], [0.26, 0], [0.24, 0.08], [0.07, 0.16], [0.06, 1.0], [0, 1.02]], 0, 0, 0, OAK, 14); k.box('joinery', 0.62, 0.04, 0.46, 0, 1.1, 0, OAK, 0.5); k.at(0, 0, 0, () => d.openBook(0, 1.14, 0.02, 0, 1.2)); d.solid(0.5, 1.2, 0.5); });
  against(h, 'w', 0, () => { k.box('slate', 1.6, 1.5, 0.08, 0, 1.75, 0.05, { tint: '#8a929c' }); for (let i = 0; i < 9; i++) k.box('plain', 0.8 + k.rnd() * 0.5, 0.025, 0.004, 0, 2.3 - i * 0.13, 0.092, { tint: '#d6c8a0', solid: false, edge: 0 }); d.candles(-0.5, 0.9, 0.2, 5, 2.4); k.box('flags', 1.8, 0.14, 0.42, 0, 0.83, 0.21, PALE); });
  h.act(0, 1, back + 3.4, 1.9, 'Kneel at the light', ['rest', 'the abbey']);
  h.inspect(-W / 2 + 1.3, 0, 'Read the names on the slate', 'Forty-one names, the last nine cut in one hand and one week. Somebody still brings the candles.');
  h.inspect(2.5, -6.2, 'Read the great book', '“Let the lamp be fed before the priest is.” In the margin, in a child’s hand: “it was.”');
}
/** A round arch in the plane of the frame: half width w, springing at y, rising `rise`; `fill` walls up to its crown. */
function arch(h: House, x: number, z: number, w: number, y: number, rise: number, fill = false) {
  const { k } = h, n = 13;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * (i + 0.5)) / n, px = Math.cos(a) * (w + 0.12), py = Math.sin(a) * (rise + 0.12), da = Math.PI / n, len = Math.hypot(Math.sin(a) * (w + 0.12), Math.cos(a) * (rise + 0.12)) * da * 1.12;
    k.box('flags', len, 0.32, 0.56, x + px, y + py, z, { ...PALE, solid: i % 2 === 0 }, 0, 0, Math.atan2(Math.cos(a) * rise, -Math.sin(a) * w) + Math.PI);
    if (fill) { const cw = Math.abs(Math.cos((Math.PI * i) / n) - Math.cos((Math.PI * (i + 1)) / n)) * w + 0.01, top = 1.78, low = Math.sin(a) * rise + 0.1; if (top > low) k.box('limewash', cw, top - low, 0.48, x + Math.cos(a) * w, y + (top + low) / 2, z, { tint: '#e6dcc6', edge: 0 }); }
  }
  if (fill) for (const s of [-1, 1]) k.box('limewash', 0.36, 1.78, 0.48, x + s * (w + 0.18), y + 0.89, z, { tint: '#e6dcc6', edge: 0 });
}

/** The ground floor of the windmill: stones, hoppers, sacks, and the great wheel turning the shaft overhead. */
export function mill(h: House) {
  const { k, d } = h, n = 16, R = 3.98, H = 5.4, lean = 0.157;
  for (let i = 0; i < 20; i++) { const x = -R - 0.2 + (i + 0.5) * 0.42, l = 2 * Math.sqrt(Math.max(0, (R + 0.25) ** 2 - x * x)); if (l > 0.3) k.box('boards', 0.415, 0.12, l, x, -0.06, 0, { tint: ['#b8a68e', '#a8967e', '#c2b098'][i % 3] }); } k.box('flags', DOOR.w + 0.1, 0.12, 0.9, 0, -0.045, 4.5, { tint: '#b7ab98', solid: false });
  const at = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, half = Math.PI / n, r0 = R, wide = 2 * r0 * Math.tan(half), c = at(a, r0, 0), u: V3 = [-Math.cos(a), 0, Math.sin(a)], vlen = Math.hypot(1, lean), v: V3 = [-Math.sin(a) * lean / vlen, 1 / vlen, -Math.cos(a) * lean / vlen];
    const door = i === 0;
    const holes = door ? [{ a0: wide / 2 - DOOR.w / 2, a1: wide / 2 + DOOR.w / 2, b0: -0.01, b1: DOOR.h - FLOOR }] : [];
    if (MILL_LIGHTS.turns.some((q) => Math.abs(q - a) < 0.01)) {
      // A light in the thick of the wall: its splay, a frame, a deep sill.
      const { w, y0, y1 } = MILL_LIGHTS, b0 = y0 - FLOOR, b1 = y1 - FLOOR, my = (b0 + b1) / 2, n: V3 = [-Math.sin(a), 0, -Math.cos(a)], r = R - my * lean;
      holes.push({ a0: wide / 2 - w / 2, a1: wide / 2 + w / 2, b0: b0 * vlen, b1: b1 * vlen });
      k.portals.push({ c: at(a, r + 0.3, my), u, v: [0, 1, 0], n, hw: w / 2, hh: (y1 - y0) / 2, clear: 0.8, arch: 0, bars: [w / 2, (y1 - y0) / 2, 0], view: 0 });
      k.at(...([at(a, r, 0)[0], at(a, r, 0)[2]] as [number, number]), a + Math.PI, () => {
        const pale: Look = { tint: '#e2d4b8', solid: false };
        for (const s of [-1, 1]) { k.box('limewash', 0.08, b1 - b0 + 0.1, 0.5, s * (w / 2 + 0.04), my, -0.2, pale); k.box('joinery', 0.05, b1 - b0, 0.06, s * (w / 2 - 0.02), my, -0.34, { ...OAK, solid: false }); }
        k.box('limewash', w + 0.16, 0.08, 0.5, 0, b1 + 0.04, -0.2, pale); k.box('joinery', w + 0.24, 0.05, 0.56, 0, b0 - 0.02, -0.12, { tint: '#b7a894', solid: false });
        k.box('joinery', 0.036, b1 - b0, 0.05, 0, my, -0.34, { ...OAK, solid: false }); k.box('joinery', w, 0.036, 0.05, 0, my, -0.34, { ...OAK, solid: false });
        if (i % 3 === 0) d.pot(0.12, b0 + 0.01, -0.12, 0.6); else { d.jar(-0.15, b0 + 0.01, -0.1, 0.9); d.bottle(0.1, b0 + 0.01, -0.12); }
      });
    }
    k.slab('limewash', [c[0] - u[0] * wide / 2, -0.02, c[2] - u[2] * wide / 2], u, v, wide, H * vlen + 0.1, 0.2, { tint: '#e2d4b8' }, holes);
    if (!door) h.solid(wide + 0.1, H, 0.3, ...at(a, R + 0.13, H / 2), a);
    k.beam('joinery', at(a + half, R - 0.02, 0), at(a + half, R - 0.02 - H * lean, H), 0.13, 0.13, OAK);
  }
  // (the jambs of the door, through the thick of the wall)
  for (const s of [-1, 1]) { k.box('flags', 0.2, DOOR.h, 0.85, s * (DOOR.w / 2 + 0.09), DOOR.h / 2 - 0.1, 4.32, { tint: '#cfc2a8' }); h.solid(0.3, DOOR.h, 1.0, s * (DOOR.w / 2 + 0.16), DOOR.h / 2, 4.3); } k.box('flags', DOOR.w + 0.5, 0.2, 0.85, 0, DOOR.h - FLOOR + 0.1, 4.32, { tint: '#cfc2a8' });
  k.block(DOOR.w, DOOR.h, 0.05, 0, DOOR.h / 2, 4.72);
  // The stone floor above, and the wheel on the shaft.
  k.cyl('boards', R - H * lean + 0.25, 0.1, 0, H + 0.02, 0, { tint: '#a8947c' }, 28); for (let i = -2; i <= 2; i++) { const l = Math.sqrt(Math.max(0, 3.2 ** 2 - i * i)); k.beam('joinery', [i * 1.05, H - 0.14, -l], [i * 1.05, H - 0.14, l], 0.2, 0.24, OAK, 0.014); }
  k.cyl('joinery', 0.19, H, 0, H / 2 + 0.6, 0, { tint: '#8f7860' }, 16); for (const y of [1.6, 3.4, 4.7]) k.lathe('plain', [[0.19, -0.05], [0.21, -0.04], [0.21, 0.04], [0.19, 0.05]], 0, y, 0, IRON, 16);
  k.at(0, 0, 0, () => {
    k.lathe('joinery', [[0.95, -0.09], [1.28, -0.09], [1.28, 0.09], [0.95, 0.09], [0.95, -0.09]], 0, 3.95, 0, { tint: '#9a846a' }, 30); for (let i = 0; i < 4; i++) k.box('joinery', 2.1, 0.13, 0.16, 0, 3.95, 0, OAK, 0, (i * Math.PI) / 4);
    for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832; k.box('joinery', 0.055, 0.11, 0.07, Math.cos(a) * 1.33, 3.95, Math.sin(a) * 1.33, { tint: '#c8b096', solid: false }, 0, -a); }
  });
  // Two pairs of stones in their tuns, a hopper over each, driven from the wheel.
  for (const [x, z, open] of [[-1.75, -1.3, 0], [1.75, -1.3, 1]] as const) k.at(x, z, x < 0 ? 0.4 : -0.4, () => {
    k.cyl('joinery', 0.96, 0.62, 0, 0.31, 0, { tint: '#8a735c' }, 20); millstone(h, 0.62, 0.8, 0.2);
    if (open) k.at(0, 0, 0, () => millstone(h, 0.86, 0.8, 0.22)); else { k.lathe('joinery', [[0.92, 0], [0.92, 0.42], [0.86, 0.46], [0.18, 0.5], [0.18, 0.46], [0.86, 0.4], [0.86, 0]], 0, 0.62, 0, { tint: '#a48c70' }, 22); }
    for (const [a, b] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) k.beam('joinery', [a * 1.2, 1.08, b * 1.2], [a, 1.72, b], 0.06, 0.06, OAK);
    k.lathe('joinery', [[0.1, 0], [0.62, 0.52], [0.66, 0.52], [0.14, -0.02]], 0, 1.4, 0, { tint: '#b39c80' }, 4, 0, Math.PI / 4); k.lathe('plain', [[0, 0], [0.42, 0], [0.2, 0.1], [0, 0.13]], 0, 1.76, 0, { tint: '#dcb866', rough: 1, solid: false }, 12);
    k.cyl('joinery', 0.07, 1.9, 0, 2.9, 0, OAK, 10); k.lathe('joinery', [[0, -0.14], [0.36, -0.14], [0.36, 0.14], [0, 0.14]], 0, 3.95, 0, { tint: '#a8927a' }, 14);
    k.box('joinery', 0.34, 0.05, 0.9, 0, 0.34, 1.15, { tint: '#a48c70' }, 0.42); d.sack(0, 0, 1.72, 1.15, '#d8ccb0');
    d.solid(1.9, 1.3, 1.9);
  });
  h.solid(0.4, 3, 0.4, 0, 1.5, 0);
  for (let i = 0; i < 9; i++) { const a = 1.95 + i * 0.27, p = at(a, 3.35 - (i % 2) * 0.35, 0); d.sack(p[0], 0, p[2], 1.1 + (i % 3) * 0.08, ['#d8ccb0', '#c9b98e', '#cdbfa0'][i % 3]); if (i % 3 === 0) h.solid(1.1, 0.8, 0.8, p[0], 0.4, p[2], a); }
  k.at(-3.0, 1.5, 1.2, () => { const y = d.table(1.5, 0.68, { turned: false }); d.scales(-0.35, y, 0, 0.1); d.openBook(0.3, y, 0.05, 0.1); d.candle(0.62, y, -0.1, true, 1.6); k.prop('stool', 0.2, 0, 0.7, 0); });
  k.at(2.95, 1.6, -1.1, () => { k.prop('ladder', 0, 0, 0, 0, { s: [0.9, 3.9, 1.7] }); }); k.prop('broom', -1.35, 0, 3.55, 0.6);
  d.lantern(-1.0, 2.3, 1.7, H - 0.2, 8); d.lantern(1.5, 2.4, 1.2, H - 0.2, 8); d.litter(5, 5, 'dirt', 46); d.litter(5, 5, 'straw', 20);
  h.inspect(-2.4, 1.4, 'Read the miller’s book', 'Sacks in, sacks out, one in sixteen for the stones. A column at the end is headed only “wind”, and most days it says “some”.');
  h.act(1.7, 0.8, 0.5, 1.2, 'Browse the windmill', ['trade', 'the windmill', [['wheat', 3], ['trailRation', 5]]]);
}
