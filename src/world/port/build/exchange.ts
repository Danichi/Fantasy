import type { P2 } from '../../portCity';
import type { PortYard } from './context';
import { Mason, TINT, mix, tone, type Colour, type V3 } from './mason';
import type { Cloth } from './atlas';
import { balustrade, barrel, basket, bench, bush, chimney, column, crate, house, ivy, lampPost, lantern, planter, seeded, stall, steps, tree, wisteria, type HouseOpts } from './parts';
import { drape, lady, limb, lion, lump, reliefFigure, scaled, sunDisc, wreath } from './exchange-sculpt';

// The Grand Exchange: the merchants' colonnade along the north of the square,
// the Lady with the gold wreath, the lion fountain, the market, and the
// balconied houses that close the square to the south and east.
// (Paintings 1 and 4.) Coordinates here are city metres.

const TAU = Math.PI * 2;
/** Where the fountain and statue really stand (between where the two paintings put them). */
export const FOUNTAIN: P2 = [3, 4];
export const STATUE: P2 = [-22, -12];
const PLAZA = 6;

export function buildExchange(y: PortYard) {
  colonnade(y);
  y.m.at(STATUE[0], STATUE[1], PLAZA, 0, () => statue(y.m));
  y.m.at(FOUNTAIN[0], FOUNTAIN[1], PLAZA, 0, () => fountain(y));
  square(y);
  market(y);
  houses(y);
}

// ---- the colonnade --------------------------------------------------------------------------
const BAY = 5.2, BASE = 1.7, SHAFT = 9.6, R = 0.64;
function colonnade(y: PortYard) {
  const { m } = y, stone = 0xfbf1dc, trim = TINT.pale, carve = 0xeadfc6, shade = tone(stone, 0.8);
  // frame: x along the front from the pediment's centre, z = 0 on the wings' column line, +z to the square
  m.at(-24, -27, PLAZA, 0, () => {
    const cols = Array.from({ length: 17 }, (_, i) => -39 + i * BAY), xL = -43, xR = 48.2, mid = (xL + xR) / 2, W = xR - xL, zB = -21.5, top = BASE + SHAFT, centre = (x: number) => Math.abs(x) < 13.1, C = 14.6;
    // stylobate and the long flight of steps
    m.box('ashlar', W, BASE + 4.5, 22.8, mid, -4.5, (1.3 + zB) / 2, { tint: stone, foot: TINT.shade, solid: true });
    m.box('ashlar', C * 2, BASE + 1, 2.2, 0, -1, 2.3, { tint: stone, solid: true });
    m.box('paving', W - 0.6, 0.03, 8, mid, BASE, -2.6, { tint: 0xfff4e2, skip: 'Y' });
    for (const [a, b] of [[xL, -C], [C, xR]]) steps(m, b - a, BASE, (a + b) / 2, 0, 1.3 + 3.4, { tint: stone });
    steps(m, C * 2, BASE, 0, 0, 3.4 + 3.4, { tint: stone, cheeks: true });
    for (const s of [-1, 1]) { m.box('ashlar', 1.3, BASE + 0.35, 3.6, s * (C + 0.3), 0, 5, { tint: stone, solid: true }); planter(m, s * (C + 0.3), BASE + 0.35, 5.9, 'urn', s > 0 ? 'white' : 'lavender'); }
    // columns
    for (const x of cols) column(m, x, BASE, centre(x) ? 2 : 0, SHAFT, R, { tint: stone });
    // end pavilions: solid piers with a window
    for (const [x, w] of [[xL + 1.4, 2.8], [xR - 1.4, 2.8]] as const) {
      m.box('ashlar', w, SHAFT, 8, x, BASE, -3.2, { tint: stone, solid: true, skip: 'yY' });
      for (const [yy, h] of [[0, 0.7], [SHAFT - 0.75, 0.75]]) m.box('ashlar', w + 0.24, h, 8.24, x, BASE + yy, -3.2, { tint: trim });
      m.decal('stoneSun', 1.7, 1.7, x, BASE + 6.6, 0.83); m.decal('casement', 1, 2, x, BASE + 3, 0.83); m.box('ashlar', 1.5, 0.2, 0.3, x, BASE + 2.8, 0.9, { tint: trim }); m.box('ashlar', 1.5, 0.25, 0.3, x, BASE + 5, 0.9, { tint: trim });
    }
    // hall wall behind the columns: an arch to every bay
    const zW = -6.6, open = cols.slice(1).map((x, i) => ({ x: (x + cols[i]) / 2, w: 3.1, spring: 4.9, trim: 0.36, kind: 'round' as const }));
    m.wall('ashlar', cols[16] - cols[0] + 2.6, SHAFT, 1, (cols[0] + cols[16]) / 2, BASE, zW, open.map((o) => ({ ...o, x: o.x - (cols[0] + cols[16]) / 2 })), { tint: tone(stone, 0.96), trimTint: trim, back: false, ends: false, top: false, seg: 14 });
    m.box('ashlar', W, SHAFT, 14.2, mid, BASE, (zW - 0.9 + zB) / 2, { tint: stone, skip: 'yY', solid: true });
    m.face('plain', [[cols[0] - 1, BASE, zW - 0.88], [cols[16] + 1, BASE, zW - 0.88], [cols[16] + 1, top, zW - 0.88], [cols[0] - 1, top, zW - 0.88]], 0x3a2c1c);
    open.forEach((o, i) => {
      const door = [1, 3, 7, 11, 13].includes(i), z = zW - 0.32;
      // tall glazed doors, lamplit within
      m.decal('casementLit', 2.7, 3.2, o.x, BASE + 3.3, z, { tint: 0xcdb693 }); m.decal('voidArch', 3.1, 3.3, o.x, BASE, z + 0.02, { tint: 0xffffff });
      if (door) { for (const s of [-1, 1]) m.decal('panel', 1.2, 3.2, o.x + s * 0.78, BASE, z + 0.06, { tint: 0xc9b48e }); m.box('ashlar', 3.1, 0.3, 0.4, o.x, BASE + 3.2, z + 0.15, { tint: trim }); }
      else for (const s of [-1, 0, 1]) m.box('timber', 0.13, 6.3, 0.16, o.x + s * 0.9, BASE, z + 0.08, { tint: TINT.dark, skip: 'Yy' });
      if (!door) for (const h of [1.1, 3.25, 5]) m.box('timber', 3.1, 0.13, 0.14, o.x, BASE + h, z + 0.09, { tint: TINT.dark });
      for (const s of [-1, 1]) m.box('ashlar', 0.5, 0.26, 1.2, o.x + s * 1.75, BASE + 4.75, zW + 0.05, { tint: trim });
      lantern(m, o.x, BASE + 6.7, centre(o.x) ? 0.4 : -0.9, 1.75, SHAFT - 6.7);
    });
    // responds, vault ribs and coffers over the walk
    for (const x of cols) { const zc = centre(x) ? 2 : 0; m.box('ashlar', 0.95, SHAFT, 0.35, x, BASE, zW + 0.65, { tint: stone, skip: 'ZyY' }); m.box('ashlar', 1.2, 0.5, 0.6, x, top - 1.1, zW + 0.7, { tint: trim }); m.box('ashlar', 0.8, 0.6, zc - zW, x, top - 0.6, (zc + zW) / 2, { tint: tone(stone, 0.88), skip: 'y' }); }
    m.box('plaster', W, 0.2, 9, mid, top - 0.12, -3, { tint: 0xe8d8b8, skip: 'y' }); m.box('plaster', C * 2, 0.2, 2.5, 0, top - 0.12, 1.4, { tint: 0xe8d8b8, skip: 'y' });
    // entablature: architrave in two fasciae, carved frieze, dentils, cornice
    const entablature = (x0: number, x1: number, z: number, deep: number) => {
      const w = x1 - x0, x = (x0 + x1) / 2, zc = z - deep / 2;
      m.box('ashlar', w, 0.36, deep - 0.1, x, top, zc - 0.05, { tint: tone(stone, 0.94) }); m.box('ashlar', w, 0.34, deep, x, top + 0.36, zc, { tint: stone, skip: 'Y' }); m.box('ashlar', w + 0.1, 0.12, deep + 0.12, x, top + 0.7, zc, { tint: trim });
      m.box('ashlar', w, 0.72, deep - 0.06, x, top + 0.82, zc - 0.03, { tint: tone(stone, 0.93), skip: 'yY' });
      const n = Math.round(w / 1.3); for (let i = 0; i < n; i++) { const px = x0 + ((i + 0.5) / n) * w; if (i % 3 === 1) m.decal('stoneSun', 0.62, 0.62, px, top + 0.87, z + 0.02); else { m.lathe('plain', [[0.02, 0.1], [0.13, 0.2], [0.05, 0.42], [0.14, 0.56]], px - 0.18, top + 0.84, z - 0.04, 6, { tint: carve }); m.lathe('plain', [[0.02, 0.1], [0.1, 0.3], [0.02, 0.5]], px + 0.24, top + 0.84, z - 0.04, 5, { tint: carve }); } }
      const d = Math.round(w / 0.42); m.box('ashlar', w + 0.12, 0.1, deep + 0.14, x, top + 1.54, zc, { tint: trim }); for (let i = 0; i < d; i++) m.box('plain', 0.22, 0.2, 0.26, x0 + ((i + 0.5) / d) * w, top + 1.64, z + 0.14, { tint: carve, skip: 'yZ' });
      const q = Math.round(w / 0.95); for (let i = 0; i < q; i++) m.box('plain', 0.26, 0.2, 0.62, x0 + ((i + 0.5) / q) * w, top + 1.86, z + 0.38, { tint: carve, skip: 'yZ' });
      m.box('ashlar', w + 0.5, 0.22, deep + 0.66, x, top + 1.64, zc - 0.1, { tint: shade, skip: 'y' }); m.box('ashlar', w + 1.5, 0.24, deep + 1.5, x, top + 2.06, zc, { tint: trim }); m.box('ashlar', w + 1.75, 0.12, deep + 1.75, x, top + 2.3, zc, { tint: stone });
    };
    entablature(xL, xR, 0.86, 22.3); entablature(-C, C, 2.86, 3);
    // balustraded eaves with finials, then the slate roof
    const by = top + 2.42;
    for (const [a, b] of [[xL + 0.3, -C - 0.2], [C + 0.2, xR - 0.3]]) {
      balustrade(m, [a, by, 0.7], [b, by, 0.7], { tint: stone, posts: 5.2, solid: false });
      const n = Math.round((b - a) / 5.2); for (let i = 0; i <= n; i++) m.lathe('plain', [[0.12, 0], [0.16, 0.1], [0.07, 0.2], [0.2, 0.42], [0.17, 0.6], [0.05, 0.74], [0.07, 0.8], [0, 0.88]], a + (i / n) * (b - a), by + 1.29, 0.7, 8, { tint: carve });
    }
    for (const [x, s] of [[xL + 0.3, 1], [xR - 0.3, -1]] as const) balustrade(m, [x, by, s > 0 ? zB + 0.5 : 0.7], [x, by, s > 0 ? 0.7 : zB + 0.5], { tint: stone, posts: 5.2, solid: false });
    const rise = 4.3; m.box('ashlar', W - 3, 0.7, 19.4, mid, by, -10.9, { tint: tone(stone, 0.95) }); m.hip(W - 3.2, 19.2, rise, mid, by + 0.7, -10.9, { over: 0.35 });
    for (const x of [-34, -20, 22, 38]) chimney(m, x, by + 2.4, -14.5, 3.6, 2, TINT.cream);
    // the pediment
    const half = C + 1, apex = 5.3, zf = 2.7, yb = by - 0.02, sl = Math.atan2(apex, half);
    m.face('ashlar', [[-half + 0.3, yb, zf], [half - 0.3, yb, zf], [0, yb + apex - 0.1, zf]], tone(stone, 0.86));
    m.face('ashlar', [[half - 0.3, yb, zf - 1], [-half + 0.3, yb, zf - 1], [0, yb + apex - 0.1, zf - 1]], stone);
    for (const s of [-1, 1]) {
      const lie = (x: number, dy: number, z: number): V3 => [s * x, yb + (1 - x / half) * apex + dy, z];
      for (const [z, h, w, dy, t] of [[3.35, 0.24, 1.5, 0.34, trim], [3.05, 0.22, 1, 0.1, stone], [3.5, 0.12, 1.8, 0.5, stone]] as const) m.beam('ashlar', lie(half + 0.35, dy, z - 0.35), lie(-0.02, dy, z - 0.35), w, h, t);
      for (let i = 1; i < 17; i++) { const x = (i / 17) * half; m.box('plain', 0.24, 0.22, 0.6, s * x, yb + (1 - x / half) * apex - 0.18, zf + 0.35, { tint: carve }); }
      // its own slates run back into the main roof
      const e = half + 0.25, o = 0.62, zEnd = -10.9; const P: V3[] = [[s * e, yb + o - 0.25, zf + 0.7], [s * e, yb + o - 0.25, zEnd], [0, yb + apex + o, zEnd], [0, yb + apex + o, zf + 0.7]]; m.face('slate', s > 0 ? P : [...P].reverse());
      m.box('ashlar', 0.4, 2.4, 14, s * (half - 1.3), yb - 0.6, -4.5, { tint: stone });
      // acroteria
      m.lathe('plain', [[0.42, 0], [0.46, 0.2], [0.2, 0.35], [0.42, 0.8], [0.34, 1.1], [0.1, 1.35], [0.14, 1.45], [0, 1.6]], s * (half - 0.2), yb + 0.55, 2.9, 10, { tint: carve });
    }
    void sl;
    m.lathe('plain', [[0.45, 0], [0.5, 0.2], [0.2, 0.4], [0.4, 0.8], [0.1, 1.2], [0, 1.4]], 0, yb + apex + 0.5, 2.9, 10, { tint: carve });
    const rel = 0xf4ead4, zr = zf + 0.04; sunDisc(m, 0, yb + 2.35, zr, 1.62, rel);
    m.beam('plain', [-half + 1.6, yb + 0.14, zr + 0.2], [half - 1.6, yb + 0.14, zr + 0.2], 0.5, 0.26, rel);
    for (const s of [-1, 1] as const) { reliefFigure(m, s * 2.35, yb + 0.26, zr, 2.9, 0, s, rel, 3 + s); reliefFigure(m, s * 3.5, yb + 0.26, zr, 2.5, 0, s, tone(rel, 0.97), 9 + s); reliefFigure(m, s * 4.7, yb + 0.26, zr, 2.1, 1, s, rel); reliefFigure(m, s * 6.4, yb + 0.26, zr, 1.75, 1, s === 1 ? -1 : 1, tone(rel, 0.98)); reliefFigure(m, s * 8.5, yb + 0.26, zr, 1.05, 2, s === 1 ? -1 : 1, rel); lump(m, s * 10.4, yb + 0.5, zr, 0.6, 0.3, 0.16, rel); lump(m, s * 11.3, yb + 0.42, zr, 0.4, 0.2, 0.12, tone(rel, 0.94)); }
    // banners between the columns
    for (const i of [5, 9]) m.banner(2, 7.6, -36.4 + i * BAY, BASE + 9.2, 2.25);
    for (const i of [0, 2, 4, 10, 12, 14]) m.banner(1.35, 5, -36.4 + i * BAY, BASE + 9, -2.6);
    // the back: plain, windowed, toward Ropewalk Street
    m.at(mid, zB, 0, Math.PI, () => { for (let i = 0; i < 17; i++) for (const h of [BASE + 1.4, BASE + 5.4]) { m.decal('casement', 1.2, 2.3, -40 + i * 5, h, 0.03); m.box('ashlar', 1.7, 0.18, 0.3, -40 + i * 5, h - 0.18, 0.08, { tint: trim }); m.box('ashlar', 1.7, 0.24, 0.24, -40 + i * 5, h + 2.3, 0.06, { tint: trim }); } });
    for (const s of [-1, 1]) m.at(s < 0 ? xL : xR, -14.5, 0, (s * Math.PI) / 2, () => { for (const x of [-4.2, 0, 4.2]) { m.decal('gothic', 2, 3.9, x, BASE + 2.4, 0.04); m.archTrim('ashlar', x, BASE + 2.4, 0.02, 2, 2.1, 0.26, 1, 'pointed', trim); } });
    // who keeps house here
    const door = (i: number, title: string, sub: string, info: Parameters<PortYard['door']>[3]) => { const x = -36.4 + i * BAY; y.sign(title, sub, x, BASE + 4.5, zW + 0.72, 3.3); y.door(x, BASE + 0.05, zW + 1.3, info); };
    door(3, 'ADVENTURER’S GUILD', 'Contracts & Expeditions', { kind: 'guild', name: 'The Adventurer’s Guild', keeper: 'guildmaster', w: 24, d: 16 });
    door(1, 'APOTHECARY', 'Simples · Salves · Spirits', { kind: 'shop', name: 'The Exchange Apothecary', keeper: 'quill', w: 14, d: 13 });
    door(7, 'THE MERCHANTS’ EXCHANGE', '', { kind: 'hall', name: 'The Merchants’ Exchange', w: 16, d: 12 });
    door(11, 'LUNE’S RINGS & CHARTS', '', { kind: 'shop', name: 'Lune’s Rings & Charts', keeper: 'sabeth', w: 13, d: 14 });
  });
}

// ---- the Lady ------------------------------------------------------------------------------------
function statue(m: Mason) {
  const t = 0xf7efdf;
  m.box('ashlar', 3.9, 0.3, 3.9, 0, 0, 0, { tint: t, solid: true }); m.box('ashlar', 3.2, 0.3, 3.2, 0, 0.3, 0, { tint: t }); m.box('ashlar', 2.5, 0.28, 2.5, 0, 0.6, 0, { tint: t, batter: 0.12 });
  m.box('ashlar', 2.05, 1.62, 2.05, 0, 0.88, 0, { tint: t, solid: true }); m.box('ashlar', 2.3, 0.14, 2.3, 0, 2.5, 0, { tint: t }); m.box('ashlar', 2.6, 0.2, 2.6, 0, 2.64, 0, { tint: t }); m.box('ashlar', 1.9, 0.16, 1.9, 0, 2.84, 0, { tint: t });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { for (const [w, h, x, yy] of [[1.6, 0.07, 0, 1.0], [1.6, 0.07, 0, 2.3], [0.07, 1.36, -0.78, 1], [0.07, 1.36, 0.78, 1]]) m.box('plain', w, h, 0.06, x, yy, 1.05, { tint: 0xe6dac0 }); m.decal('sun', 1.05, 1.05, 0, 1.16, 1.045); });
  m.at(0, 0, 3, 0.62, () => scaled(1.2, () => lady(m)));
}

// ---- the fountain ------------------------------------------------------------------------------------
function fountain(y: PortYard) {
  const { m } = y, t = 0xf0e8d2, g = 0xd6d8bd, dk = 0xb9bca0;
  m.lathe('ashlar', [[6.7, 0], [6.7, 0.22], [6.55, 0.26], [6.1, 0.26]], 0, 0, 0, 48, { tint: t });
  m.lathe('ashlar', [[6.1, 0.26], [6.1, 0.52], [6.3, 0.6], [6.3, 0.72], [5.1, 0.74]], 0, 0, 0, 48, { tint: [t, t, t, TINT.pale, t] });
  m.lathe('ashlar', [[5.1, 0.74], [5.05, 0.95], [4.9, 1.02], [4.9, 1.6], [5.15, 1.7], [5.25, 1.84], [5.2, 1.95], [4.6, 1.97], [4.55, 1.85], [4.5, 1.2]], 0, 0, 0, 48, { tint: [t, t, g, g, t, TINT.pale, TINT.pale, t, dk, dk] });
  for (let i = 0; i < 16; i++) m.at(0, 0, 0, (i / 16) * TAU, () => { m.decal('sun', 0.62, 0.62, 0, 1.0, 4.94, { tint: 0xe8d4a0 }); m.at(0, 0, 0, TAU / 32, () => m.box('plain', 0.22, 0.62, 0.14, 0, 1.0, 4.9, { tint: 0xe4dcc4 })); });
  m.lathe('water', [[4.56, 0], [0.8, 0.02]], 0, 1.68, 0, 32, { tint: 0x7fc4c0 });
  // the pedestal: scrolls, four lions, the great bowl
  m.lathe('ashlar', [[1.7, 1.2], [1.7, 1.9], [1.35, 2.05], [1.05, 2.3], [0.95, 2.6], [1.15, 3.0], [1.3, 3.35], [1.05, 3.6], [0.8, 3.75], [0.95, 3.9]], 0, 0, 0, 24, { tint: g });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * (TAU / 4) + 0.35, () => { lion(m, 0, 2.95, 1.02, 0.92, 0, g); limb(m, [[-0.8, 1.9, 1.05, 0.2], [-0.8, 2.4, 0.92, 0.17], [-0.84, 3.0, 0.88, 0.2], [-0.72, 3.5, 0.84, 0.12]], dk, 8); for (let k = 0; k < 5; k++) { const a = k / 5, b = (k + 1) / 5, f = (q: number): V3 => [0, 2.68 - q * q * 0.98, 1.38 + q * 0.95]; m.beam('water', f(a), f(b), 0.07 + a * 0.05, 0.07, 0xf2fbfb, 5); } });
  m.lathe('ashlar', [[0.95, 3.88], [1.6, 4.02], [2.3, 4.3], [2.66, 4.62], [2.78, 4.66], [2.8, 4.8], [2.62, 4.84], [2.4, 4.66], [0.5, 4.56]], 0, 0, 0, 36, { tint: [dk, g, g, t, t, TINT.pale, TINT.pale, dk, dk] });
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, p = (r: number, h: number, da: number): V3 => [Math.cos(a + da) * r, h, Math.sin(a + da) * r]; m.face('plain', [p(1.55, 4.04, 0.05), p(1.55, 4.04, -0.05), p(2.32, 4.34, -0.085), p(2.32, 4.34, 0.085)], [dk, dk, t, t]); }
  m.lathe('water', [[2.55, 0], [0.3, 0.02]], 0, 4.72, 0, 28, { tint: 0x9fd6d2 });
  m.lathe('ashlar', [[0.5, 4.5], [0.45, 4.9], [0.28, 5.05], [0.3, 5.2], [0.75, 5.42], [0.8, 5.52], [0.6, 5.5], [0.2, 5.4]], 0, 0, 0, 16, { tint: g });
  // the finial: sea-children under a pine cone
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); limb(m, [[c * 0.3, 5.45, s * 0.3, 0.13], [c * 0.32, 5.75, s * 0.32, 0.14], [c * 0.26, 5.98, s * 0.26, 0.06]], t, 8); lump(m, c * 0.27, 6.1, s * 0.27, 0.1, 0.12, 0.1, t); limb(m, [[c * 0.3 - s * 0.12, 5.9, s * 0.3 + c * 0.12, 0.05], [c * 0.2 - s * 0.2, 6.15, s * 0.2 + c * 0.2, 0.04], [c * 0.08, 6.35, s * 0.08, 0.035]], t, 6, 2); }
  m.lathe('plain', [[0.1, 6.2], [0.24, 6.36], [0.22, 6.6], [0, 6.86]], 0, 0, 0, 10, { tint: t });
  // falling water: a broken curtain from the rim, jets above
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + Math.sin(i * 7) * 0.05, w = 0.014 + ((i * 7) % 5) * 0.011, c = Math.cos(a), s = Math.sin(a), f = (q: number): V3 => [c * (2.8 + q * 0.42), 4.72 - q * q * 3, s * (2.8 + q * 0.42)], o = (p: V3, k: number): V3 => [p[0] - s * k, p[1], p[2] + c * k];
    for (let k = 0; k < 4; k++) { const p = f(k / 4), q = f((k + 1) / 4), e = w * (1 - k * 0.12), h = w * (1 - (k + 1) * 0.12); const F: V3[] = [o(p, e), o(p, -e), o(q, -h), o(q, h)]; m.face('water', F, 0xf4fcff); m.face('water', [...F].reverse(), 0xf4fcff); }
    if (i % 2) lump(m, c * 3.24, 1.72, s * 3.24, 0.16, 0.07, 0.16, 0xffffff, [0, 0, 0], 'water', 6);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; for (let k = 0; k < 4; k++) { const f = (q: number): V3 => [Math.cos(a) * (0.7 + q * 0.9), 5.5 + q * 0.5 - q * q * 1.25, Math.sin(a) * (0.7 + q * 0.9)]; m.beam('water', f(k / 4), f((k + 1) / 4), 0.06, 0.06, 0xf4fcff, 5); } }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; m.solid(2.7, 1.9, 0.9, Math.sin(a) * 4.8, 0, Math.cos(a) * 4.8, a); }
  m.solid(2.4, 5, 2.4, 0, 0, 0);
  for (const [x, z] of [[-6.9, -3.4], [-7.1, 3.2], [-3.2, 7.2], [3.4, 7.1], [7.3, 2.6], [7, -3.6]]) tub(m, x, z);
}
/** A great turned stone tub, spilling flowers. */
function tub(m: Mason, x: number, z: number, y = 0, s = 1) {
  m.lathe('ashlar', [[0.62, 0], [0.7, 0.14], [0.6, 0.2], [0.72, 0.92], [0.84, 1.0], [0.84, 1.12], [0.72, 1.14], [0.66, 1.0], [0, 1]].map(([a, b]) => [a * s, b * s] as P2), x, y, z, 18, { tint: 0xf3ead6 });
  const r = seeded(x * 3 + z);
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.55 * s; m.leaves(i % 3 ? 'lavender' : 'white', (0.62 + r() * 0.4) * s, (0.8 + r() * 0.4) * s, x + Math.cos(a) * d, y + 0.98 * s, z + Math.sin(a) * d, r() * 3, tone(0xffffff, 0.85 + r() * 0.2)); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.leaves('ivy', 0.8 * s, 0.9 * s, x + Math.cos(a) * 0.86 * s, y + 0.42 * s, z + Math.sin(a) * 0.86 * s, Math.PI / 2 - a, 0xf0ffd8, -0.1); }
  m.solid(1.5 * s, 1.2 * s, 1.5 * s, x, y, z);
}

// ---- the square ------------------------------------------------------------------------------------------
function square(y: PortYard) {
  const { m } = y, st = TINT.cream;
  // The harbour side: retaining wall, balustrade, and a stair down to the Great Quay.
  const wall = (a: P2, b: P2, h = PLAZA - 0.1) => { const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx); m.at(a[0], a[1], h, yaw, () => m.box('ashlar', len + 0.5, 6, 0.8, len / 2, -6, 0, { tint: st, foot: TINT.damp })); balustrade(m, [a[0], h, a[1]], [b[0], h, b[1]], { tint: st, posts: 2.8 }); };
  wall([29.4, -27.5], [29.4, -17]); wall([36.6, -17], [44.4, -15], 5.85); wall([54.2, -7], [58.4, 2.4], 5.6); wall([58.4, 2.4], [64, 10.4], 5.5); wall([64, 10.4], [71.5, 16.8], 5.4);
  m.at(33, -17, 0, Math.PI, () => { steps(m, 6.2, PLAZA - 0.2 - 2.1, 0, 2.1, 7.6, { cheeks: true, tint: st, going: 0.35 }); m.box('ashlar', 7.2, 6, 0.6, 0, -0.3, -0.2, { tint: st }); });
  for (const x of [29.4, 36.6]) { m.box('ashlar', 1, 1.5, 1, x, PLAZA - 0.1, -17, { tint: st }); planter(m, x, PLAZA + 1.4, -17, 'urn', 'lavender'); }
  // lamps, seats, trees
  for (const [u, v] of [[-42, -17.5], [-40, 21], [-18, 20], [22, 21], [40, 9], [26, -17], [-6, -17.8], [44, -2.5]] as P2[]) lampPost(m, u, PLAZA, v, 3.9);
  for (const [u, v, yaw] of [[-14, 16, 0], [-6, 18, 0], [14, 17, 0], [20, 10, -1.5], [-26, 2, 1.57], [52, 5, -1.57]] as [number, number, number][]) bench(m, u, PLAZA - 0.1, v, yaw, 2.4, true);
  for (const [u, v] of [[-29.5, -12], [-14.5, -12]] as P2[]) tub(m, u, v, PLAZA, 0.9);
  // notices
  m.at(-22, -3.4, PLAZA, 0, () => {
    for (const s of [-1, 1]) m.box('timber', 0.2, 2.9, 0.2, s * 1.5, 0, 0, { tint: TINT.oak }); m.box('planks', 2.9, 1.5, 0.12, 0, 0.95, 0, { tint: TINT.oak });
    m.at(0, 0, 2.7, 0, () => m.gable(3.5, 1, 0.45, 0, 0, 0, { over: 0.2, verge: 0.15 }));
    const r = seeded(5); for (let i = 0; i < 11; i++) { const w = 0.3 + r() * 0.2, h = 0.38 + r() * 0.16, x = -1.1 + (i % 6) * 0.44, yy = 1.05 + Math.floor(i / 6) * 0.62; for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => m.box('plain', w, h, 0.02, x, yy, 0.075, { tint: r() < 0.7 ? 0xf0e4c4 : 0xe2cf9e })); }
    m.solid(3.2, 2.8, 0.4, 0, 0, 0);
  });
  // trees in the court between the south houses
  for (const [u, v, h] of [[-14, 40.6, 8], [-4, 41, 7], [7, 40.4, 8.5], [16, 41, 7]]) tree(m, u, PLAZA, v, h);
  for (const [u, v] of [[-18, 40], [-9, 41.4], [1, 40], [12, 41.6]]) bush(m, u, PLAZA, v, 1.6);
}

// ---- the market ----------------------------------------------------------------------------------------------
type Goods = Parameters<typeof stall>[6];
/** An awning's gold fringe: a zigzag band along a line. */
function fringe(m: Mason, a: V3, b: V3, drop = 0.13) {
  const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.055), p = (t: number, d: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d, a[2] + (b[2] - a[2]) * t];
  m.beam('plain', a, b, 0.05, 0.07, 0xd8a640, 4);
  for (let i = 0; i < n; i++) { const f: V3[] = [p(i / n, 0), p((i + 0.5) / n, drop), p((i + 1) / n, 0)]; m.face('plain', f, [0xc89636, 0x8f641e, 0xc89636]); m.face('plain', [...f].reverse(), [0xc89636, 0x8f641e, 0xc89636]); }
}
function market(y: PortYard) {
  // Plane trees shade the corner where Gate Street comes in.
  for (const [u, v, h] of [[-25, 45, 7], [-25.5, 37.5, 6.2], [-41, 35, 6.6], [-43, 26.5, 6], [-22.6, 53, 6.4]]) { tree(y.m, u, PLAZA, v, h, 'broad'); y.m.solid(0.5, 3, 0.5, u, PLAZA, v); }
  const { m } = y, goods: Goods[] = ['fruit', 'cloth', 'spice', 'bread', 'metal', 'fish'], row = (list: [number, number, number, Cloth][], k = 0) => list.forEach(([u, v, yaw, c], i) => stall(m, u, PLAZA - 0.1, v, yaw, c, goods[(i + k) % 6]));
  const N = Math.PI;
  // along the colonnade's east wing, backs to its steps
  row([[-3, -18.3, 0, 'navy'], [1.4, -18.3, 0, 'gold'], [8.4, -18.3, 0, 'gold'], [12.8, -18.3, 0, 'navy'], [17.2, -18.3, 0, 'gold'], [23.6, -18.6, 0, 'canvas']]);
  // two rows back to back east of the fountain, lanes left either side
  row([[16.5, -1, N, 'navy'], [20.9, -1, N, 'navy'], [25.3, -1, N, 'gold'], [29.7, -1, N, 'gold'], [34.1, -1, N, 'gold']], 2);
  row([[18.7, 2.2, 0, 'navy'], [23.1, 2.2, 0, 'gold'], [27.5, 2.2, 0, 'canvas'], [31.9, 2.2, 0, 'gold']], 4);
  // before the south houses, a clear step from their doors
  row([[-39.4, 17.4, N, 'navy'], [-34.9, 17.4, N, 'gold'], [-24, 17.4, N, 'navy']], 5);
  row([[-19.6, 23.2, N, 'canvas'], [-15.2, 23.2, N, 'navy'], [-8.6, 23.2, N, 'gold'], [-4.2, 23.2, N, 'navy'], [2.4, 23.2, N, 'canvas'], [13.6, 23.2, N, 'navy']], 1);
  // an open crescent between the statue and the fountain
  row([[-13.5, -9.5, 0.5, 'navy'], [-8.6, -11.2, 0.2, 'gold'], [11.5, -9.6, -0.35, 'canvas'], [-20.5, 11.5, N - 0.35, 'gold'], [-11, 13.6, N, 'canvas']], 0);
  // by the west wing
  row([[-46, -18.2, 0, 'gold'], [-41.4, -18.2, 0, 'gold']], 3);
  // the handcart of bales by the fountain
  m.at(14, 11, PLAZA, 1.9, () => handcart(m));
  weigher(y);
  clothSeller(m);
}
function handcart(m: Mason) {
  const w = TINT.oak;
  m.box('planks', 1.3, 0.1, 2, 0, 0.72, 0, { tint: w }); for (const s of [-1, 1]) { m.box('planks', 0.07, 0.3, 2, s * 0.64, 0.82, 0, { tint: w }); m.beam('timber', [s * 0.5, 0.72, 0.9], [s * 0.42, 0.95, 2.5], 0.08, 0.08, w); wheel(m, s * 0.82, 0.62, -0.25, 0.62); m.beam('timber', [s * 0.45, 0.7, 0.9], [s * 0.45, 0, 1], 0.07, 0.07, w); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) lump(m, (i % 2 ? 0.31 : -0.31), 1.02 + k * 0.36, i < 2 ? -0.5 : 0.42, 0.32, 0.22, 0.48, k ? 0xd6bd8a : 0xc9ac74);
  m.solid(1.6, 1.5, 2, 0, 0, 0);
}
/** A spoked wheel in the y-z plane. */
export function wheel(m: Mason, x: number, y: number, z: number, R0: number, spokes = 10, wood: Colour = TINT.oak) {
  const n = 22; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (q: number, r: number): V3 => [x, y + Math.sin(q) * r, z + Math.cos(q) * r]; m.beam('timber', p(a, R0 * 0.92), p(b, R0 * 0.92), R0 * 0.12, R0 * 0.13, wood); m.beam('metal', p(a, R0 * 1), p(b, R0 * 1), R0 * 0.13, R0 * 0.045, 0x3b3630); }
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * TAU; m.beam('timber', [x, y + Math.sin(a) * R0 * 0.12, z + Math.cos(a) * R0 * 0.12], [x, y + Math.sin(a) * R0 * 0.88, z + Math.cos(a) * R0 * 0.88], R0 * 0.075, R0 * 0.075, wood); }
  m.beam('timber', [x - R0 * 0.2, y, z], [x + R0 * 0.2, y, z], R0 * 0.28, R0 * 0.28, tone(wood, 0.8), 10); m.beam('metal', [x - R0 * 0.24, y, z], [x + R0 * 0.24, y, z], R0 * 0.12, R0 * 0.12, 0x3b3630, 8);
}
/** A burlap sack standing open, its lip rolled down, heaped with grain or spice. */
function openSack(m: Mason, x: number, z: number, s: number, fill: Colour, seed = 1) {
  const t = 0xcbb389; m.at(x, z, 0, seed, () => {
    drape(m, [{ y: 0, rx: 0.27 * s, rz: 0.25 * s, fold: 0.012 }, { y: 0.1 * s, rx: 0.34 * s, rz: 0.31 * s, fold: 0.016 }, { y: 0.34 * s, rx: 0.35 * s, rz: 0.33 * s, fold: 0.022 }, { y: 0.56 * s, rx: 0.29 * s, rz: 0.28 * s, fold: 0.022 }, { y: 0.63 * s, rx: 0.33 * s, rz: 0.32 * s, fold: 0.018 }, { y: 0.69 * s, rx: 0.34 * s, rz: 0.33 * s, fold: 0.014 }, { y: 0.7 * s, rx: 0.29 * s, rz: 0.28 * s, fold: 0.01 }, { y: 0.6 * s, rx: 0.26 * s, rz: 0.25 * s }], (h) => mix(0xa58c62, t, Math.min(1, h / (0.5 * s))), { seg: 28, folds: 7, seed: seed + 2 });
    lump(m, 0, 0.62 * s, 0, 0.28 * s, 0.12 * s, 0.27 * s, tone(fill, 0.9), [0, 0, 0], 'plain', 16);
    const r = seeded(seed * 5 + 1); for (let i = 0; i < 30; i++) { const a = i * 2.4, q = Math.sqrt(i / 30) * 0.25 * s; lump(m, Math.cos(a) * q, 0.62 * s + 0.115 * s * Math.sqrt(Math.max(0, 1 - (q / (0.28 * s)) ** 2)), Math.sin(a) * q, 0.034 * s, 0.022 * s, 0.03 * s, tone(fill, 0.8 + r() * 0.45), [0, a, 0], 'plain', 5); }
    m.solid(0.6 * s, 0.7 * s, 0.6 * s, 0, 0, 0);
  });
}
/** A wicker basket, woven round upright stakes. */
function wicker(m: Mason, x: number, z: number, s: number) {
  const n = 20, rows = 8, R = (t: number) => (0.27 + 0.13 * t) * s, H = 0.46 * s, P = (i: number, t: number, k: number): V3 => { const a = (i / n) * TAU, q = R(t) + k; return [x + Math.sin(a) * q, t * H, z + Math.cos(a) * q]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const o = (e: number) => ((e + j) % 2 ? 0.02 : -0.006) * s, c = [0xb98a4e, 0x94683a, 0xc79a5c][(i * 3 + j) % 3]; m.face('plain', [P(i, j / rows, o(i) * 0.4), P(i + 1, j / rows, o(i + 1) * 0.4), P(i + 1, (j + 0.9) / rows, o(i + 1)), P(i, (j + 0.9) / rows, o(i))], [tone(c, 0.55), tone(c, 0.55), c, c]); }
  for (let i = 0; i < n; i++) m.beam('plain', P(i, 1, 0.01), P(i + 1, 1, 0.01), 0.055 * s, 0.05 * s, i % 2 ? 0xc79a5c : 0x9a6d3c, 5);
  m.disc('plain', R(0.9), x, H * 0.86, z, 14, 0x4a3420);
}
/** A big basket heaped with smooth fruit, a few leaves among them. */
function heaped(m: Mason, x: number, z: number, s: number, fill: Colour, leafy = true) {
  wicker(m, x, z, s); const r = seeded(x * 9 + z);
  for (let i = 0; i < 22; i++) { const a = i * 2.4, q = Math.sqrt(i / 22) * 0.33 * s, h = (0.42 + 0.24 * (1 - (q / (0.34 * s)) ** 2)) * s; lump(m, x + Math.cos(a) * q, h, z + Math.sin(a) * q, 0.095 * s, 0.09 * s, 0.095 * s, tone(fill, 0.88 + r() * 0.2), [0, 0, 0], 'plain', 12); }
  if (leafy) for (let i = 0; i < 6; i++) m.leaves('broad', 0.34 * s, 0.34 * s, x + (r() - 0.5) * 0.6 * s, 0.42 * s, z + (r() - 0.5) * 0.6 * s, r() * 3, 0xf0ffd0);
}
/** The spice weigher's stall at the west end of the square (left of painting 4). */
function weigher(y: PortYard) {
  const { m } = y;
  m.at(-52.7, 3, m.ground(-52.7, 3), -0.236, () => {
    const w = 4.4, d = 3; for (const a of [-1, 1]) for (const [z, h] of [[d / 2, 2.6], [-d / 2, 3.35]]) { m.box('timber', 0.2, h, 0.2, (a * w) / 2, 0, z, { tint: TINT.dark, solid: true }); m.beam('timber', [(a * w) / 2, h - 0.75, z], [(a * w) / 2 - a * 0.7, h - 0.05, z], 0.12, 0.12, TINT.dark); }
    m.beam('timber', [-w / 2 - 0.4, 2.62, d / 2 + 0.1], [w / 2 + 0.4, 2.62, d / 2 + 0.1], 0.16, 0.16, TINT.dark, 7); m.beam('timber', [-w / 2 - 0.4, 3.4, -d / 2], [w / 2 + 0.4, 3.4, -d / 2], 0.16, 0.16, TINT.dark, 7);
    const n = 5, x0 = -w / 2 - 0.35, s = (w + 0.7) / n, zf = d / 2 + 0.55; for (let i = 0; i < n; i++) { const a = x0 + i * s, id: Cloth = i % 2 ? 'linen' : 'plainNavy'; m.cloth(id, [[a, 2.68, 0.4], [a + s, 2.68, 0.4], [a + s, 3.5, -d / 2], [a, 3.5, -d / 2]]); m.cloth(id, [[a, 2.42, zf], [a + s, 2.42, zf], [a + s, 2.68, 0.4], [a, 2.68, 0.4]]); m.cloth(id, [[a, 1.98, zf + 0.04], [a + s, 1.98, zf + 0.04], [a + s, 2.42, zf], [a, 2.42, zf]]); }
    fringe(m, [x0, 1.98, zf + 0.05], [x0 + s * n, 1.98, zf + 0.05]);
    m.box('planks', w - 0.4, 0.86, 1, 0, 0, 1.2, { tint: TINT.oak, solid: true }); m.box('planks', w - 0.2, 0.08, 1.15, 0, 0.86, 1.2, { tint: 0xc79d74 });
    m.cloth('rugBlue', [[1.2, 0.2, 1.81], [2.05, 0.2, 1.81], [2.05, 0.96, 1.79], [1.2, 0.96, 1.79]]);
    // the scales
    m.at(1, 0.42, 0, 0, () => {
    const g = TINT.gold; m.cyl('metal', 0.16, 0.05, 0.1, 0.5, 0.94, 0.85, 10, { tint: g }); m.beam('metal', [0.5, 0.95, 0.85], [0.5, 1.75, 0.85], 0.045, 0.045, g, 6); m.beam('metal', [0.05, 1.74, 0.85], [0.95, 1.66, 0.85], 0.035, 0.035, g, 6); for (const [x, h] of [[0.05, 1.74], [0.95, 1.66]]) { for (const a of [-0.17, 0.17]) m.beam('metal', [x, h, 0.85], [x + a, h - 0.5, 0.85], 0.012, 0.012, g); m.lathe('metal', [[0, 0], [0.12, 0.02], [0.2, 0.09]], x, h - 0.56, 0.85, 14, { tint: g }); m.lathe('metal', [[0.195, 0.09], [0.1, 0.03], [0, 0.02]], x, h - 0.56, 0.85, 14, { tint: 0xb98a34 }); }
    for (let i = 0; i < 7; i++) m.lathe('metal', [[0.09, 0], [0.1, 0.2], [0.04, 0.25], [0.05, 0.3], [0, 0.33]], -1.0 + i * 0.24, 0.94, 1.0 + (i % 3) * 0.17, 10, { tint: i % 2 ? TINT.gold : TINT.bronze });
    for (const [x, c] of [[-1.6, 0xd8c79a], [0.85, 0x9c2f22]] as const) m.at(0, 0, 0.93, 0, () => openSack(m, x, 1.35, 0.42, c, x + 3));
    });
    // before it: the sun jar with its olive, oranges, sacks
    m.at(0.45, 2.45, 0, 0, () => { drape(m, [{ y: 0, rx: 0.24, rz: 0.24 }, { y: 0.4, rx: 0.38, rz: 0.38 }, { y: 0.72, rx: 0.41, rz: 0.41 }, { y: 0.98, rx: 0.27, rz: 0.27 }, { y: 1.08, rx: 0.21, rz: 0.21 }, { y: 1.16, rx: 0.29, rz: 0.29 }], 0x4b5f7c, { seg: 26 }); m.at(0, 0, 0, 0.75, () => m.decal('sun', 0.44, 0.44, 0, 0.42, 0.43)); for (let i = 0; i < 4; i++) m.leaves('olive', 1.15, 1.2, 0, 1.05, 0, i * 0.8, 0xf4ffe0); });
    heaped(m, 0.95, 2.95, 1.25, 0xf39222); heaped(m, 0.2, 3.3, 1.1, 0x6f8c3a); openSack(m, 1.52, 3.1, 1, 0x9c1f1c, 1); openSack(m, 1.72, 2.38, 1.3, 0xe2cf9c, 2.2); openSack(m, 2.2, 2.95, 0.75, 0xcaa968, 3.1); barrel(m, 2.7, 0, 0.3); crate(m, 2.7, 0, -0.7, 1, 0.3);
    // the old pergola piers behind, hung with wisteria
    for (const x of [2.3, -2.9]) { m.box('ashlar', 1.5, 0.5, 1.5, x, 0, -2.9, { tint: TINT.cream }); m.box('ashlar', 1.2, 5.2, 1.2, x, 0, -2.9, { tint: TINT.cream, solid: true }); m.box('ashlar', 1.5, 0.26, 1.5, x, 5.2, -2.9, { tint: TINT.pale }); }
    for (const z of [-3.2, -2.6]) m.beam('timber', [-3.9, 5.58, z], [3.5, 5.58, z], 0.18, 0.22, TINT.oak); for (let i = 0; i < 9; i++) m.beam('timber', [-3.6 + i * 0.85, 5.76, -3.7], [-3.6 + i * 0.85, 5.76, -1.9], 0.1, 0.13, TINT.oak);
    wisteria(m, 6.6, 0.1, 5.7, -2.1, { fall: 2.1 }); m.at(3.1, -2.7, 0, Math.PI / 2, () => wisteria(m, 1.6, 0, 5.7, 0.25, { fall: 1.7 }));
    lantern(m, 1.4, 2.4, 0.9, 0.9);
  });
}
/** The cloth seller under a vine-hung canopy (right of painting 4). */
function clothSeller(m: Mason) {
  m.at(-49.1, 12.4, m.ground(-49.1, 12.4), 1.407, () => {
    const P: V3[] = [[-2.6, 0, -1.7], [1.2, 0, -1.7], [1.2, 0, 2.6], [-2.6, 0, 2.6]], h = 3.7;
    for (const [x, , z] of P) { m.cyl('timber', 0.17, 0.13, h, x, 0, z, 8, { tint: TINT.oak }); m.solid(0.3, h, 0.3, x, 0, z); }
    for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], e = (p: V3, q: V3, k: number): V3 => [p[0] + (q[0] - p[0]) * k, h - 0.1, p[2] + (q[2] - p[2]) * k]; m.beam('timber', e(a, b, i === 2 ? -0.45 : -0.12), e(a, b, i === 0 ? 1.45 : 1.12), 0.17, 0.17, TINT.oak, 8); m.beam('timber', [a[0], h - 1, a[2]], [a[0] + (b[0] - a[0]) * 0.18, h - 0.15, a[2] + (b[2] - a[2]) * 0.18], 0.12, 0.12, TINT.oak, 6); }
    const n = 7, q = (i: number, k: number): V3 => { const s = i / n, t = k / n; return [-2.75 + s * 5.7, h + 0.05 - Math.sin(s * Math.PI) * Math.sin(t * Math.PI) * 0.75, -1.85 + t * 4.6]; };
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) m.cloth('linen', [q(i, k + 1), q(i + 1, k + 1), q(i + 1, k), q(i, k)], 0xffe6b8);
    m.beam('timber', [2.9, h - 0.1, -1.9], [2.9, h - 0.1, 2.8], 0.17, 0.17, TINT.oak, 8);
    // vines climbing the posts and trailing off the edge
    const r = seeded(4); for (let i = 0; i < 16; i++) m.leaves('broad', 0.8 + r() * 0.5, 0.7 + r() * 0.5, 3.0 + r() * 0.35, h - 0.55 - r() * 0.45, -1.9 + r() * 2.6, 1.57 + r() * 1.2 - 0.6, 0xf4ffc0); for (let i = 0; i < 12; i++) m.leaves('broad', 0.8, 0.8, 1.3 + (r() - 0.5) * 1.1, 2.7 + r() * 0.9, 2.6 + (r() - 0.5) * 0.4, r() * 3, 0xf4ffc0); for (let i = 0; i < 6; i++) m.leaves('broad', 0.8, 0.9, -2.6 + (r() - 0.5) * 0.4, 1.5 + r() * 1.7, 2.6, r() * 3, 0xf0ffc0);
    lantern(m, 1.25, h - 0.35, -0.05, 1.25, 0.3);
    // tables of cloth
    m.box('planks', 3.8, 0.09, 1.2, 0.5, 0.85, -0.9, { tint: 0xc79d74, solid: false }); for (const x of [-1.2, 2.2]) for (const z of [-1.35, -0.45]) m.box('timber', 0.12, 0.85, 0.12, x, 0, z, { tint: TINT.oak }); m.solid(3.8, 0.95, 1.2, 0.5, 0, -0.9);
    const T: [Cloth, Colour][] = [['plainNavy', 0xffffff], ['sack', 0xffd9a0], ['linen', 0xf0e4cc], ['rugRed', 0xffffff], ['rugBlue', 0xffffff], ['linen', 0xffffff]]; T.forEach(([id, t], i) => { const x = -1.35 + i * 0.63; m.cloth(id, [[x + 0.6, 0.12, -1.6], [x, 0.12, -1.6], [x, 0.98, -1.54], [x + 0.6, 0.98, -1.54]], t); m.cloth(id, [[x, 0.96, -0.6], [x + 0.6, 0.96, -0.6], [x + 0.6, 0.98, -1.54], [x, 0.98, -1.54]], t); });
    [0x2c4478, 0x8d3a2b, 0xd8c8a0, 0x24365c, 0xb07a3c].forEach((c, i) => { m.beam('plain', [-1.1 + (i % 3) * 1.25, 1.08 + (i > 2 ? 0.2 : 0), -0.75 + (i > 2 ? 0.1 : (i % 2) * 0.24)], [-0.05 + (i % 3) * 1.25, 1.08 + (i > 2 ? 0.2 : 0), -0.75 + (i > 2 ? 0.1 : (i % 2) * 0.24)], 0.22, 0.22, c, 10); });
    for (let i = 0; i < 5; i++) m.cloth((['rugBlue', 'linen', 'rugRed', 'teal', 'plainNavy'] as Cloth[])[i], [[-1.8 + i * 0.6, 0.7, 2.45], [-2.35 + i * 0.6, 0.7, 2.45], [-2.35 + i * 0.6, 3.3, 2.5], [-1.8 + i * 0.6, 3.3, 2.5]]);
    bench(m, 2.9, 0, 0.1, 1.57, 1, false); crate(m, 2.3, 0, 1.6, 0.9, 0.2); basket(m, 1.2, 0, 1.5, 1.2);
  });
}

// ---- the houses round the square ----------------------------------------------------------------------------------
/** A stone balcony on scrolled brackets, planted. y is its floor; the wall face is at z. */
export function balcony(m: Mason, x: number, y: number, z: number, w: number, d = 1.15, wood = false, green: 'wisteria' | 'flowers' | 'none' = 'flowers') {
  const t = wood ? TINT.oak : TINT.pale, mat = wood ? 'timber' as const : 'ashlar' as const;
  m.box(mat, w, 0.2, d, x, y - 0.2, z + d / 2, { tint: t }); for (const s of [-0.4, 0, 0.4]) { m.beam(mat, [x + s * w, y - 0.95, z], [x + s * w, y - 0.24, z + d * 0.85], 0.2, 0.26, tone(t, 0.9)); }
  const h = 0.95; if (wood) { for (const [a, b] of [[[-w / 2, d], [w / 2, d]], [[-w / 2, 0], [-w / 2, d]], [[w / 2, 0], [w / 2, d]]]) { m.beam('timber', [x + a[0], y + h, z + a[1]], [x + b[0], y + h, z + b[1]], 0.1, 0.1, t); m.beam('timber', [x + a[0], y + 0.12, z + a[1]], [x + b[0], y + 0.12, z + b[1]], 0.08, 0.08, t); const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.24)); for (let i = 0; i <= n; i++) m.box('timber', 0.06, h - 0.1, 0.06, x + a[0] + ((b[0] - a[0]) * i) / n, y + 0.1, z + a[1] + ((b[1] - a[1]) * i) / n, { tint: t, skip: 'yY' }); } }
  else { balustrade(m, [x - w / 2 + 0.15, y, z + d - 0.18], [x + w / 2 - 0.15, y, z + d - 0.18], { h, solid: false, posts: 2 }); for (const s of [-1, 1]) balustrade(m, s < 0 ? [x - w / 2 + 0.15, y, z] : [x + w / 2 - 0.15, y, z + d - 0.18], s < 0 ? [x - w / 2 + 0.15, y, z + d - 0.18] : [x + w / 2 - 0.15, y, z], { h, solid: false, posts: 3 }); }
  m.decal('panel', 1.3, 2.3, x, y + 0.02, z + 0.04, { tint: 0xd8c0a0 }); m.box('ashlar', 1.8, 0.24, 0.24, x, y + 2.35, z + 0.06, { tint: TINT.pale });
  const r = seeded(x + z); if (green !== 'none') for (let i = 0; i < Math.round(w / 0.45); i++) { const px = x - w / 2 + 0.3 + i * 0.45; m.leaves(r() < 0.5 ? 'ivy' : 'white', 0.9, 0.95, px, y + 0.5, z + d + 0.03, (r() - 0.5) * 0.5, 0xf4ffd8); if (r() < 0.6) m.leaves('ivy', 0.9, 1.1, px, y - 0.6, z + d + 0.05, (r() - 0.5) * 0.4, 0xe8f8c8); }
  if (green === 'wisteria') wisteria(m, w, x, y + 0.5, z + d - 0.05, { fall: 1.9, r });
}
function houses(y: PortYard) {
  const { m } = y;
  interface H { u: number; v: number; w: number; d: number; yaw: number; o: HouseOpts; name: string; kind?: 'home' | 'shop' | 'hall'; extra?: (w: number, z: number) => void; foot?: number }
  const S = Math.PI;
  const list: H[] = [
    // south side, facing the square
    { u: -17.4, v: 33, w: 11.4, d: 11, yaw: S, o: { n: 311, floors: 3, front: 'arcade', wall: 'ashlar', roof: 'hip', dormers: 2, timbered: false }, name: 'The Spice Factor’s House', extra: (_w, z) => balcony(m, 0, 4.1, z, 5.4, 1.2, false, 'wisteria') },
    { u: -6.1, v: 32.6, w: 10.6, d: 10.2, yaw: S, o: { n: 312, floors: 2, front: 'arcade', wall: 'ashlar', roof: 'gable', timbered: false, dormers: 2 }, name: 'The Cloth Hall Lodgings', extra: (_w, z) => { balcony(m, -2.2, 4.1, z, 4, 1.4, true); m.at(-2.2, z + 0.7, 6.9, 0, () => { for (const s of [-1, 1]) m.box('timber', 0.14, 2.8, 0.14, s * 1.9, -2.8, 0.6, { tint: TINT.oak }); m.face('slate', [[-2.3, 0, 1], [2.3, 0, 1], [2.1, 0.9, -0.7], [-2.1, 0.9, -0.7]]); }); } },
    { u: 5.2, v: 33.2, w: 11.4, d: 11.4, yaw: S, o: { n: 313, floors: 3, front: 'arcade', wall: 'ashlar', roof: 'hip', timbered: false, oriel: false, dormers: 3 }, name: 'The Goldsmiths’ House', extra: (w, z) => { balcony(m, w * 0.2, 4.1, z, 4.2); balcony(m, -w * 0.27, 7.2, z, 2.6, 1, true, 'wisteria'); } },
    { u: 15.4, v: 32.6, w: 8.4, d: 10.2, yaw: S, o: { n: 314, floors: 3, front: 'arcade', wall: 'rubble', roof: 'hip', timbered: true, dormers: 0 }, name: 'The Interpreter’s House', extra: (_w, z) => balcony(m, 0, 4.1, z, 4.4, 1.1, false, 'flowers') },
    { u: 37, v: 31.4, w: 12.4, d: 9.6, yaw: S, o: { n: 316, floors: 3, front: 'arcade', wall: 'ashlar', roof: 'hip', timbered: false, dormers: 2 }, name: 'The Harbour Notary', foot: 5, extra: (w, z) => { balcony(m, w * 0.22, 4.1, z, 4.4, 1.2, false, 'wisteria'); balcony(m, -w * 0.24, 7.2, z, 3.2, 1, true); } },
    // east side, looking back across the stalls
    { u: 49.4, v: 20.4, w: 11.6, d: 8.8, yaw: -S / 2, o: { n: 317, floors: 3, front: 'arcade', wall: 'ashlar', roof: 'hip', timbered: false, dormers: 2 }, name: 'The Captains’ Rooms', foot: 4, extra: (_w, z) => balcony(m, 0, 4.1, z, 5, 1.2, false, 'wisteria') },
    // beside the colonnade, above the quay: garden terrace and wisteria (painting 4)
    { u: 29.6, v: -36.4, w: 10.2, d: 8.6, yaw: 0, o: { n: 318, floors: 3, front: 'home', wall: 'ashlar', roof: 'hip', timbered: false, dormers: 3, chimneys: 2 }, name: 'The Harbourmaster’s House', foot: 6, extra: (_w, z) => { m.box('ashlar', 5, 6.6, 3.6, -2.4, -4.5, z + 1.8, { tint: TINT.cream, solid: true }); balustrade(m, [-4.8, 2.1, z + 3.4], [0, 2.1, z + 3.4], { solid: false }); wisteria(m, 5.2, -2.4, 2.9, z + 3.5, { fall: 2 }); for (const [x, h] of [[-3.8, 3.4], [-1.6, 2.8]]) tree(m, x, 2.1, z + 1.6, h + 1.4, 'olive'); ivy(m, 3, 4, 3.4, 1.5, z); } },
    // west corner
    { u: -53.2, v: 28.6, w: 12, d: 9.4, yaw: S / 2, o: { n: 319, floors: 2, front: 'shop', wall: 'rubble', roof: 'gable', timbered: false, awning: 'canvas', dormers: 1 }, name: 'The Chandler’s Corner', kind: 'shop' },
    // the back range, facing the low town
    { u: -14, v: 47, w: 12.6, d: 8.6, yaw: 0, o: { n: 331, floors: 2, roof: 'hip', wisteria: true }, name: 'A Court House' },
    { u: 0.4, v: 47.4, w: 11.6, d: 8.6, yaw: 0, o: { n: 332, floors: 2, roof: 'gable', timbered: true }, name: 'A Court House' },
    { u: 13, v: 47, w: 9.4, d: 8.6, yaw: 0, o: { n: 333, floors: 3, roof: 'hip' }, name: 'A Court House' },
  ];
  for (const h of list) m.at(h.u, h.v, PLAZA - 0.05, h.yaw, () => { const b = house(m, h.w, h.d, { ...h.o, footing: h.foot ?? 1.4 }); y.door(b.door[0], 0.1, b.door[1], { kind: h.kind ?? 'home', name: h.name, w: Math.round(h.w), d: Math.round(h.d), floors: 2 }); h.extra?.(h.w, h.d / 2); });
}
/** Ground this quarter builds on, for the town's lots: [u, v, half width, half depth, yaw]. */
export const EXCHANGE_GROUND: readonly [number, number, number, number, number][] = [[-52, 8, 9, 30, 0], [29.6, -34, 6, 8, 0], [48, 20, 7, 8, 0], [-22, -36, 47, 14, 0]];
void wreath; void mix;
