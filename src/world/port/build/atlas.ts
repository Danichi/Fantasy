import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';

// Drawn-in-code sheets for Port Aurelle: windows, doors and gilding (fittings),
// banners, awnings and nets (cloth), leaves and blossom (foliage). One sheet is
// one material, so a whole district's windows cost a single draw.

/** A cell of a sheet: x, y, width, height in sheet pixels (y down). */
export type Cell = [number, number, number, number];
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function canvas(size: number, fill?: string) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  if (fill) (g.fillStyle = fill), g.fillRect(0, 0, size, size);
  return { c, g };
}
function texture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Fill see-through pixels with their neighbours' colour, so mipmaps don't fringe dark. */
function bleed(g: G, size: number, colour: [number, number, number]) {
  const d = g.getImageData(0, 0, size, size);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) [d.data[i], d.data[i + 1], d.data[i + 2]] = colour;
  g.putImageData(d, 0, 0);
}
function sunwheel(g: G, x: number, y: number, r: number, gold = '#d9a93c', dark = '#7c5716', light = '#f7dc84') {
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - Math.PI / 2, long = i % 2 === 0, R = long ? r : r * 0.72, w = long ? 0.13 : 0.1;
    g.beginPath();
    g.moveTo(Math.cos(a - w) * r * 0.42, Math.sin(a - w) * r * 0.42);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    g.lineTo(Math.cos(a + w) * r * 0.42, Math.sin(a + w) * r * 0.42);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    g.lineTo(Math.cos(a + w) * r * 0.42, Math.sin(a + w) * r * 0.42);
    g.closePath();
    g.fillStyle = dark;
    g.globalAlpha = 0.45;
    g.fill();
    g.globalAlpha = 1;
  }
  const disc = g.createRadialGradient(-r * 0.12, -r * 0.14, 0, 0, 0, r * 0.36);
  disc.addColorStop(0, light);
  disc.addColorStop(0.7, gold);
  disc.addColorStop(1, dark);
  g.fillStyle = disc;
  g.beginPath();
  g.arc(0, 0, r * 0.35, 0, TAU);
  g.fill();
  g.restore();
}

// ---- fittings -----------------------------------------------------------------------
export const FITTINGS = {
  casement: [0, 0, 256, 512], casementLit: [256, 0, 256, 512], small: [512, 0, 256, 256], smallLit: [768, 0, 256, 256],
  dormer: [512, 256, 256, 256], shopfront: [1024, 0, 512, 512], oriel: [1536, 0, 512, 512],
  gothic: [0, 512, 512, 1024], lancet: [512, 512, 256, 768], lancetLit: [768, 512, 256, 768],
  plank: [1024, 512, 256, 512], arched: [1280, 512, 256, 512], panel: [1536, 512, 256, 512], shutter: [1792, 512, 128, 512], shutterBrown: [1920, 512, 128, 512],
  gate: [1024, 1024, 512, 512], rose: [1536, 1024, 512, 512], sun: [1024, 1536, 512, 512], voidArch: [1536, 1536, 512, 512],
  dark: [512, 1280, 128, 128], stoneSun: [0, 1536, 512, 512], slit: [640, 1280, 128, 256],
} satisfies Record<string, Cell>;
export type Fitting = keyof typeof FITTINGS;
export const FITTINGS_SIZE = 2048;

function pointed(g: G, x: number, y: number, w: number, h: number) {
  const spring = y + w * 0.86;
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, spring);
  g.arc(x + w, spring, w, Math.PI, Math.PI * 1.335);
  g.arc(x, spring, w, -Math.PI * 0.335, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
}
function round(g: G, x: number, y: number, w: number, h: number) {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
}

export function fittingsMaterial() {
  const { c, g } = canvas(FITTINGS_SIZE);
  const half = (fill: string) => { const q = canvas(FITTINGS_SIZE / 2, fill); q.g.scale(0.5, 0.5); return q; };
  const { c: gc, g: glow } = half('#000');
  /** red: how far it stands out; green: how rough (old glass is slick, and no two panes lie quite flat) */
  const { c: sc, g: skin } = half('rgb(150,200,0)');
  const rnd = mulberry32(1187);
  /** Panes of old glass in a rectangle, cool by day or lit from within. */
  const glass = (x: number, y: number, w: number, h: number, nx: number, ny: number, lit: number, lead = '#1c1a1a', lw = 3) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const px = x + (i * w) / nx, py = y + (j * h) / ny, k = rnd();
      const day = [34 + k * 34, 48 + k * 44, 66 + k * 54], warm = [172 + k * 70, 112 + k * 62, 44 + k * 40];
      g.fillStyle = `rgb(${day.map((d, q) => Math.round(d + (warm[q] - d) * lit)).join(',')})`;
      g.fillRect(px, py, w / nx + 1, h / ny + 1);
      // A slanting piece of sky.
      g.fillStyle = `rgba(190,215,235,${(0.05 + rnd() * 0.22) * (1 - lit * 0.7)})`;
      g.beginPath();
      g.moveTo(px, py + (h / ny) * 0.7); g.lineTo(px + (w / nx) * 0.7, py); g.lineTo(px + w / nx, py); g.lineTo(px, py + h / ny);
      g.fill();
      const b = Math.round((0.42 + rnd() * 0.5) * 255);
      glow.fillStyle = `rgb(${b},${Math.round(b * 0.64)},${Math.round(b * 0.27)})`;
      glow.fillRect(px + 1, py + 1, w / nx - 1, h / ny - 1);
      const across = rnd() < 0.5, tilt = skin.createLinearGradient(px, py, across ? px + w / nx : px, across ? py : py + h / ny), a = 70 + Math.round((rnd() - 0.5) * 9), b2 = 70 + Math.round((rnd() - 0.5) * 9), slick = 20 + Math.round(rnd() * 26);
      tilt.addColorStop(0, `rgb(${a},${slick},0)`); tilt.addColorStop(1, `rgb(${b2},${slick + 8},0)`); skin.fillStyle = tilt; skin.fillRect(px, py, w / nx + 1, h / ny + 1);
    }
    for (const [q, col] of [[g, lead], [glow, '#000'], [skin, 'rgb(110,120,0)']] as const) {
      q.strokeStyle = col; q.lineWidth = lw;
      q.beginPath();
      for (let i = 1; i < nx; i++) q.moveTo(x + (i * w) / nx, y), q.lineTo(x + (i * w) / nx, y + h);
      for (let j = 1; j < ny; j++) q.moveTo(x, y + (j * h) / ny), q.lineTo(x + w, y + (j * h) / ny);
      q.stroke();
    }
  };
  const bar = (x: number, y: number, w: number, h: number, col: string, hi = 'rgba(255,240,210,0.18)') => {
    g.fillStyle = col; g.fillRect(x, y, w, h);
    g.fillStyle = hi; g.fillRect(x, y, w, Math.min(3, h)); g.fillRect(x, y, Math.min(3, w), h);
    glow.fillStyle = '#000'; glow.fillRect(x, y, w, h);
    skin.fillStyle = 'rgb(200,175,0)'; skin.fillRect(x + 1, y + 1, w - 2, h - 2);
  };
  const wood = (x: number, y: number, w: number, h: number, base: string, n = 5) => {
    g.fillStyle = base; g.fillRect(x, y, w, h); skin.fillStyle = 'rgb(175,185,0)'; skin.fillRect(x, y, w, h);
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '20,12,6' : '255,220,170'},${0.05 + rnd() * 0.12})`;
      g.fillRect(x + (i * w) / n, y, w / n - 2, h);
      g.fillStyle = 'rgba(15,9,5,0.65)'; g.fillRect(x + ((i + 1) * w) / n - 3, y, 3, h); skin.fillStyle = 'rgb(110,230,0)'; skin.fillRect(x + ((i + 1) * w) / n - 4, y, 5, h);
    }
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(20,12,6,${rnd() * 0.22})`; g.lineWidth = 1.5;
      const lx = x + rnd() * w, ly = y + rnd() * h;
      g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + rnd() * 4 - 2, ly + 30 + rnd() * 80); g.stroke();
    }
  };
  const frame = '#3b2a1e';
  // Casements: two lights with a transom.
  for (const [cell, lit] of [['casement', 0.03], ['casementLit', 0.8]] as const) {
    const [x, y, w, h] = FITTINGS[cell];
    glass(x + 14, y + 14, w - 28, h - 28, 4, 7, lit, '#2b2724', 4);
    bar(x, y, 16, h, frame); bar(x + w - 16, y, 16, h, frame); bar(x, y, w, 16, frame); bar(x, y + h - 18, w, 18, frame);
    bar(x + w / 2 - 8, y, 16, h, frame); bar(x, y + h * 0.31, w, 13, frame);
  }
  for (const [cell, lit] of [['small', 0.04], ['smallLit', 0.85], ['dormer', 0.3]] as const) {
    const [x, y, w, h] = FITTINGS[cell];
    glass(x + 14, y + 14, w - 28, h - 28, 4, 4, lit, '#2b2724', 4);
    bar(x, y, 18, h, frame); bar(x + w - 18, y, 18, h, frame); bar(x, y, w, 18, frame); bar(x, y + h - 20, w, 20, frame); bar(x + w / 2 - 8, y, 16, h, frame);
  }
  // The oriels' leaded glazing, warm behind.
  { const [x, y, w, h] = FITTINGS.oriel; glass(x, y, w, h, 12, 9, 0.72, '#2a1d13', 4); for (let i = 0; i <= 4; i++) bar(x + Math.min(w - 14, Math.max(0, (i * w) / 4 - 7)), y, 14, h, '#43301f'); bar(x, y + h * 0.36, w, 12, '#43301f'); bar(x, y, w, 12, '#43301f'); bar(x, y + h - 14, w, 14, '#43301f'); }
  // A deep, lantern-lit room seen through an arch or a shop front.
  const room = (cell: Cell, shape?: 'arch') => {
    const [x, y, w, h] = cell;
    g.save(); glow.save();
    if (shape) { round(g, x, y, w, h); g.clip(); round(glow, x, y, w, h); glow.clip(); }
    const l = g.createLinearGradient(0, y, 0, y + h);
    l.addColorStop(0, '#120d09'); l.addColorStop(0.55, '#3d2817'); l.addColorStop(1, '#24180e');
    g.fillStyle = l; g.fillRect(x, y, w, h);
    for (let i = 0; i < 7; i++) {
      const lx = x + w * (0.12 + rnd() * 0.76), ly = y + h * (0.3 + rnd() * 0.3), r = w * (0.1 + rnd() * 0.14);
      for (const [q, a] of [[g, 0.75], [glow, 0.9]] as const) {
        const rg = q.createRadialGradient(lx, ly, 0, lx, ly, r);
        rg.addColorStop(0, `rgba(255,205,120,${a})`); rg.addColorStop(0.25, `rgba(235,150,60,${a * 0.55})`); rg.addColorStop(1, 'rgba(120,60,15,0)');
        q.fillStyle = rg; q.fillRect(lx - r, ly - r, r * 2, r * 2);
      }
    }
    // Shelves and people-sized shadows.
    g.fillStyle = 'rgba(14,9,6,0.55)';
    for (let i = 0; i < 5; i++) g.fillRect(x + rnd() * w * 0.9, y + h * (0.62 + rnd() * 0.12), w * (0.06 + rnd() * 0.12), h * 0.4);
    g.restore(); glow.restore();
  };
  room(FITTINGS.voidArch, 'arch');
  { const cell = FITTINGS.shopfront; room(cell); const [x, y, w, h] = cell; for (const a of [0, 0.33, 0.66, 0.97]) bar(x + a * w, y, 16, h, frame); bar(x, y + h * 0.24, w, 12, frame); bar(x, y, w, 16, frame); bar(x, y + h - 60, w, 60, '#46301f'); }
  { const [x, y, w, h] = FITTINGS.dark; void x; const l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, '#0d0a09'); l.addColorStop(1, '#2b211a'); g.fillStyle = l; g.fillRect(x, y, w, h); }
  { const [x, y, w, h] = FITTINGS.slit; g.fillStyle = '#17120f'; round(g, x + 22, y + 10, w - 44, h - 10); g.fill(); }
  // Gothic windows: stone tracery over tall leaded lights.
  const tracery = '#cdbd99', shade = '#8d7f63';
  const gothic = (cell: Cell, lights: number, lit: number) => {
    const [x, y, w, h] = cell, m = 10;
    g.save(); glow.save();
    pointed(g, x + m, y + m, w - m * 2, h - m); g.clip(); pointed(glow, x + m, y + m, w - m * 2, h - m); glow.clip();
    glass(x, y, w, h, lights * 5, Math.round((h / w) * lights * 5 * 0.8), lit, '#23252a', 2.5);
    // A little colour in the glass, as in a chapel.
    for (let i = 0; i < 46; i++) { g.fillStyle = ['rgba(60,90,170,0.35)', 'rgba(205,160,60,0.3)', 'rgba(150,60,50,0.22)', 'rgba(70,130,120,0.28)'][Math.floor(rnd() * 4)]; const s = w / (lights * 5); g.fillRect(x + Math.floor(rnd() * lights * 5) * s, y + rnd() * h, s, s * 1.2); }
    for (const [q, col, dk] of [[g, tracery, shade], [glow, '#000', '#000']] as const) {
      const lw = w / lights, tw = lights > 1 ? 20 : 16;
      const draw = () => {
        for (let i = 0; i < lights; i++) { pointed(q, x + m + (i * (w - m * 2)) / lights + 2, y + h * (lights > 1 ? 0.3 : 0.04), (w - m * 2) / lights - 4, h); q.stroke(); }
        if (lights > 1) { q.beginPath(); q.arc(x + w / 2, y + h * 0.215, w * 0.17, 0, TAU); q.stroke(); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; q.beginPath(); q.arc(x + w / 2 + Math.cos(a) * w * 0.08, y + h * 0.215 + Math.sin(a) * w * 0.08, w * 0.075, 0, TAU); q.lineWidth = 8; q.stroke(); } }
        q.beginPath(); q.moveTo(x, y + h * 0.68); q.lineTo(x + w, y + h * 0.68); q.lineWidth = 12; q.stroke();
      };
      q.strokeStyle = dk; q.lineWidth = tw + 5; draw(); q.strokeStyle = col; q.lineWidth = tw - 3; draw(); void lw;
    }
    g.restore(); glow.restore();
    g.strokeStyle = shade; g.lineWidth = 20; pointed(g, x + m, y + m, w - m * 2, h - m); g.stroke();
    g.strokeStyle = tracery; g.lineWidth = 12; g.stroke();
  };
  gothic(FITTINGS.gothic, 2, 0.06); gothic(FITTINGS.lancet, 1, 0.06); gothic(FITTINGS.lancetLit, 1, 0.7);
  { // Rose window.
    const [x, y, w] = FITTINGS.rose, cx = x + w / 2, cy = y + w / 2, R = w / 2 - 12;
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip(); glow.save(); glow.beginPath(); glow.arc(cx, cy, R, 0, TAU); glow.clip();
    glass(x, y, w, w, 16, 16, 0.1, '#23252a', 2.5); g.restore(); glow.restore();
    for (const [q, col] of [[g, tracery], [glow, '#000']] as const) { q.strokeStyle = col; q.lineWidth = 14; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; q.beginPath(); q.moveTo(cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.25); q.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); q.stroke(); q.beginPath(); q.arc(cx + Math.cos(a + TAU / 24) * R * 0.8, cy + Math.sin(a + TAU / 24) * R * 0.8, R * 0.17, 0, TAU); q.lineWidth = 8; q.stroke(); q.lineWidth = 14; } q.beginPath(); q.arc(cx, cy, R * 0.25, 0, TAU); q.stroke(); q.beginPath(); q.arc(cx, cy, R, 0, TAU); q.lineWidth = 20; q.stroke(); }
  }
  // Doors.
  const iron = '#1d1b1c';
  const straps = (x: number, y: number, w: number, h: number) => { for (const k of [0.24, 0.72]) { g.fillStyle = iron; g.fillRect(x + 6, y + h * k, w * 0.8, 12); g.beginPath(); g.arc(x + w * 0.8, y + h * k + 6, 12, 0, TAU); g.fill(); for (let i = 0; i < 5; i++) { g.fillStyle = '#4a4645'; g.beginPath(); g.arc(x + 20 + i * w * 0.15, y + h * k + 6, 4, 0, TAU); g.fill(); } } g.strokeStyle = iron; g.lineWidth = 7; g.beginPath(); g.arc(x + w * 0.84, y + h * 0.52, 15, 0, TAU); g.stroke(); };
  { const [x, y, w, h] = FITTINGS.plank; wood(x, y, w, h, '#5d3f27', 6); straps(x, y, w, h); }
  { const [x, y, w, h] = FITTINGS.arched; g.save(); round(g, x + 4, y + 4, w - 8, h - 4); g.clip(); wood(x, y, w, h, '#4d3421', 6); straps(x, y, w, h); g.restore(); }
  { const [x, y, w, h] = FITTINGS.panel; wood(x, y, w, h, '#2f4867', 1); for (const [px, py, pw, ph] of [[0.12, 0.06, 0.34, 0.36], [0.54, 0.06, 0.34, 0.36], [0.12, 0.5, 0.34, 0.42], [0.54, 0.5, 0.34, 0.42]]) { g.fillStyle = 'rgba(10,18,30,0.5)'; g.fillRect(x + px * w, y + py * h, pw * w, ph * h); g.fillStyle = 'rgba(150,185,220,0.16)'; g.fillRect(x + px * w + 7, y + py * h + 7, pw * w - 14, ph * h - 14); } g.fillStyle = '#c79a43'; g.beginPath(); g.arc(x + w * 0.5, y + h * 0.47, 8, 0, TAU); g.fill(); }
  for (const [cell, base] of [['shutter', '#5a7183'], ['shutterBrown', '#6a4b33']] as const) { const [x, y, w, h] = FITTINGS[cell]; wood(x, y, w, h, base, 3); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + h * 0.16, w, 5); g.fillRect(x, y + h * 0.8, w, 5); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, w - 6, h - 6); }
  { const [x, y, w, h] = FITTINGS.gate; g.save(); round(g, x + 4, y + 4, w - 8, h - 4); g.clip(); wood(x, y, w, h, '#54381f', 10); g.fillStyle = iron; for (const k of [0.34, 0.6, 0.86]) g.fillRect(x, y + h * k, w, 16); g.fillRect(x + w / 2 - 4, y, 8, h); for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { g.fillStyle = '#3e3a39'; g.beginPath(); g.arc(x + 28 + i * 57, y + 28 + j * 57, 7, 0, TAU); g.fill(); } g.restore(); }
  sunwheel(g, 1280, 1792, 246);
  // The same wheel cut in pale stone.
  sunwheel(g, 256, 1792, 246, '#d8c79f', '#8b7a58', '#efe2c0');
  bleed(g, FITTINGS_SIZE, [150, 135, 105]);
  const relief = texture(sc, false);
  const mat = new THREE.MeshStandardMaterial({ map: texture(c), emissiveMap: texture(gc), bumpMap: relief, bumpScale: 0.05, roughnessMap: relief, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 1, metalness: 0, alphaTest: 0.5, vertexColors: true });
  mat.userData.styleSoftness = 0;
  return mat;
}

// ---- cloth --------------------------------------------------------------------------------
export const CLOTH = {
  banner: [0, 0, 256, 768], flag: [256, 0, 512, 256], navy: [256, 256, 256, 256], gold: [512, 256, 256, 256], teal: [256, 512, 256, 256], tan: [512, 512, 256, 256],
  canvas: [768, 0, 256, 256], rugBlue: [768, 256, 256, 256], rugRed: [768, 512, 256, 256], net: [0, 768, 256, 256], linen: [256, 768, 256, 256], sack: [512, 768, 256, 256], plainNavy: [768, 768, 256, 256],
} satisfies Record<string, Cell>;
export type Cloth = keyof typeof CLOTH;
export const CLOTH_SIZE = 1024;
export function clothMaterial() {
  const { c, g } = canvas(CLOTH_SIZE);
  const rnd = mulberry32(77);
  const weave = ([x, y, w, h]: Cell, a = 0.07) => { for (let i = 0; i < h; i += 2) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; g.fillRect(x, y + i, w, 2); } for (let i = 0; i < w; i += 2) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; g.fillRect(x + i, y, 2, h); } };
  const fill = (cell: Cell, col: string) => { g.fillStyle = col; g.fillRect(...cell); };
  const navy = '#1f2f58', cream = '#e9dcbd', gold = '#d5a53d';
  { // The city's banner: a gold sun on navy, swallow-tailed.
    const [x, y, w, h] = CLOTH.banner;
    const shape = (m: number) => { g.beginPath(); g.moveTo(x + m, y + m); g.lineTo(x + w - m, y + m); g.lineTo(x + w - m, y + h - 90 - m * 0.4); g.lineTo(x + w / 2, y + h - m * 1.6); g.lineTo(x + m, y + h - 90 - m * 0.4); g.closePath(); };
    g.save(); shape(0); g.clip(); fill(CLOTH.banner, gold); shape(13); g.fillStyle = navy; g.fill(); weave(CLOTH.banner, 0.08); g.restore();
    shape(22); g.strokeStyle = gold; g.lineWidth = 3; g.stroke();
    sunwheel(g, x + w / 2, y + h * 0.4, 100);
  }
  { const [x, y, w, h] = CLOTH.flag; fill(CLOTH.flag, navy); weave(CLOTH.flag); g.strokeStyle = gold; g.lineWidth = 12; g.strokeRect(x + 6, y + 6, w - 12, h - 12); sunwheel(g, x + w * 0.5, y + h / 2, 100); sunwheel(g, x + 78, y + h / 2, 40); sunwheel(g, x + w - 78, y + h / 2, 40); }
  // Awning stripes run down the slope (v), four of each colour across.
  for (const [cell, a] of [['navy', '#2b4274'], ['gold', '#dba43a'], ['teal', '#3e7780'], ['tan', '#a5794c']] as const) { const [x, y, w] = CLOTH[cell]; fill(CLOTH[cell], cream); g.fillStyle = a; for (let i = 0; i < 4; i++) g.fillRect(x + (i * w) / 4, y, w / 8, 256); weave(CLOTH[cell]); }
  fill(CLOTH.canvas, '#d9c8a2'); weave(CLOTH.canvas, 0.1); fill(CLOTH.linen, '#eee4cd'); weave(CLOTH.linen, 0.06); fill(CLOTH.sack, '#b1945f'); weave(CLOTH.sack, 0.2); fill(CLOTH.plainNavy, navy); weave(CLOTH.plainNavy, 0.08);
  for (const [cell, base, ink] of [['rugBlue', '#e6dcc3', '#2f4c86'], ['rugRed', '#8d3a2b', '#dcb263']] as const) {
    const [x, y, w, h] = CLOTH[cell]; fill(CLOTH[cell], base); g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 6; g.strokeRect(x + 12, y + 12, w - 24, h - 24); g.lineWidth = 3; g.strokeRect(x + 28, y + 28, w - 56, h - 56);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const cx = x + 56 + i * 48, cy = y + 56 + j * 48; g.beginPath(); g.moveTo(cx, cy - 17); g.quadraticCurveTo(cx + 15, cy, cx, cy + 17); g.quadraticCurveTo(cx - 15, cy, cx, cy - 17); g.fill(); g.beginPath(); g.arc(cx + 24, cy + 24, 5, 0, TAU); g.fill(); }
    weave(CLOTH[cell]);
  }
  { const [x, y, w, h] = CLOTH.net; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = '#d9c092'; g.lineWidth = 5; for (let i = -8; i < 16; i++) { g.beginPath(); g.moveTo(x + i * 32, y); g.lineTo(x + i * 32 + 256, y + 256); g.stroke(); g.beginPath(); g.moveTo(x + i * 32, y); g.lineTo(x + i * 32 - 256, y + 256); g.stroke(); } g.restore(); }
  bleed(g, CLOTH_SIZE, [150, 125, 85]);
  const mat = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.4, vertexColors: true });
  mat.userData.styleSoftness = 0;
  return mat;
}

// ---- foliage ---------------------------------------------------------------------------------
export const LEAVES = {
  broad: [0, 0, 512, 512], cypress: [512, 0, 256, 512], olive: [768, 0, 256, 512], ivy: [0, 512, 512, 512], wisteria: [512, 512, 256, 512],
  white: [768, 512, 256, 256], lavender: [768, 768, 128, 256], cornflower: [896, 768, 128, 256],
} satisfies Record<string, Cell>;
export type Leaf = keyof typeof LEAVES;
export const LEAVES_SIZE = 1024;
export function foliageMaterial() {
  const { c, g } = canvas(LEAVES_SIZE);
  const rnd = mulberry32(5150);
  // Each plant is drawn inside its own cell, so no leaf strays onto its neighbour's card.
  const within = (cell: Cell) => { g.restore(); g.save(); g.beginPath(); g.rect(...cell); g.clip(); };
  g.save();
  const leaf = (x: number, y: number, l: number, w: number, a: number, col: string) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,210,0.16)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(l * 0.1, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
  const tone = (base: [number, number, number], k: number) => `rgb(${base.map((b) => Math.round(Math.min(255, b * k))).join(',')})`;
  { // A dense head of broad leaves, darker at its heart.
    const [x, y, w, h] = LEAVES.broad; within(LEAVES.broad);
    for (let i = 0; i < 1500; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 218 * (0.86 + 0.14 * Math.sin(a * 7)), k = 0.45 + (i / 1500) * 0.75 + rnd() * 0.15; leaf(x + w / 2 + Math.cos(a) * r, y + h / 2 + Math.sin(a) * r, 22 + rnd() * 16, 8, rnd() * TAU, tone([124, 156, 66], k)); }
  }
  { const [x, y, w, h] = LEAVES.cypress; within(LEAVES.cypress); for (let i = 0; i < 1700; i++) { const t = rnd(), half = 106 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.9)), 0.6); const px = x + w / 2 + (rnd() * 2 - 1) * half, k = 0.5 + rnd() * 0.75; leaf(px, y + h - 6 - t * (h - 40), 26 + rnd() * 18, 5, -Math.PI / 2 + (px - x - w / 2) * 0.004 + (rnd() - 0.5) * 0.5, tone([82, 114, 64], k)); } }
  { const [x, y, , h] = LEAVES.olive; within(LEAVES.olive); for (let s = 0; s < 9; s++) { const bx = x + 128 + (rnd() - 0.5) * 30, a = -Math.PI / 2 + (s - 4) * 0.22; for (let i = 0; i < 30; i++) { const d = 60 + i * 13; leaf(bx + Math.cos(a) * d * 0.62, y + h - 10 + Math.sin(a) * d, 34, 5.5, a + (i % 2 ? 0.7 : -0.7), tone([134, 146, 104], 0.62 + rnd() * 0.6)); } } }
  { const [x, y, w, h] = LEAVES.ivy; within(LEAVES.ivy); for (let i = 0; i < 1500; i++) { const px = x + 26 + rnd() * (w - 52), py = y + 26 + rnd() * (h - 52), e = Math.min(px - x, x + w - px, py - y, y + h - py); if (e < 70 && rnd() > e / 80) continue; leaf(px, py, 26 + rnd() * 12, 10, Math.PI / 2 + (rnd() - 0.5) * 2.4, tone([110, 146, 64], 0.42 + (i / 1500) * 0.7 + rnd() * 0.2)); } }
  { // Wisteria: racemes hanging from the top edge.
    const [x, y, w, h] = LEAVES.wisteria; within(LEAVES.wisteria); for (let s = 0; s < 6; s++) { const rx = x + 34 + s * 38 + rnd() * 10, len = h * (0.55 + rnd() * 0.42); for (let i = 0; i < 230; i++) { const t = rnd(), half = 24 * (1 - t) ** 0.7 + 3, k = 0.78 + rnd() * 0.42; g.fillStyle = tone([196 - t * 26, 158 - t * 30, 222], k); g.beginPath(); g.ellipse(rx + (rnd() * 2 - 1) * half, y + 4 + t * len, 6.4, 5, rnd() * 3, 0, TAU); g.fill(); } } for (let i = 0; i < 60; i++) leaf(x + rnd() * w, y + rnd() * 40, 28, 8, rnd() * TAU, tone([104, 134, 52], 0.7 + rnd() * 0.4)); }
  const flowers = (cell: Cell, col: [number, number, number], n: number, r: number) => { within(cell); const [x, y, w, h] = cell; for (let i = 0; i < n * 5; i++) leaf(x + w * (0.12 + rnd() * 0.76), y + h * (0.3 + rnd() * 0.66), 22, 6, -Math.PI / 2 + (rnd() - 0.5) * 2, tone([86, 118, 50], 0.55 + rnd() * 0.6)); for (let i = 0; i < n; i++) { const fx = x + w * (0.12 + rnd() * 0.76), fy = y + h * (0.12 + rnd() * 0.6); for (let k = 0; k < 5; k++) { g.fillStyle = tone(col, 0.85 + rnd() * 0.25); g.beginPath(); g.arc(fx + Math.cos((k / 5) * TAU) * r * 0.7, fy + Math.sin((k / 5) * TAU) * r * 0.7, r * 0.62, 0, TAU); g.fill(); } g.fillStyle = '#e8c04e'; g.beginPath(); g.arc(fx, fy, r * 0.35, 0, TAU); g.fill(); } };
  flowers(LEAVES.white, [240, 236, 220], 26, 13); flowers(LEAVES.lavender, [150, 116, 206], 40, 6); flowers(LEAVES.cornflower, [74, 102, 208], 14, 9);
  g.restore();
  bleed(g, LEAVES_SIZE, [70, 92, 44]);
  const mat = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.42, vertexColors: true });
  mat.userData.styleSoftness = 0;
  return mat;
}

// ---- painted boards ---------------------------------------------------------------------------
/** Shop and inn signs, written one after another onto one sheet. */
export class Boards {
  static readonly SIZE = 2048;
  private g = canvas(Boards.SIZE, '#1c2b50').g;
  private at = new Map<string, Cell>();
  readonly material = new THREE.MeshStandardMaterial({ map: texture(this.g.canvas), roughness: 0.55, vertexColors: true });
  write(title: string, sub: string): Cell {
    const key = title + '|' + sub, had = this.at.get(key);
    if (had) return had;
    const n = this.at.size, cell: Cell = [(n % 3) * 682, Math.floor(n / 3) * 156, 680, 154], g = this.g, rnd = mulberry32(n * 31 + 5);
    this.at.set(key, cell);
    g.save(); g.translate(cell[0], cell[1]); g.scale(cell[2] / 1024, cell[3] / 232); g.beginPath(); g.rect(0, 0, 1024, 232); g.clip();
    const wood = g.createLinearGradient(0, 0, 0, 232); wood.addColorStop(0, '#24365c'); wood.addColorStop(1, '#16233f');
    g.fillStyle = wood; g.fillRect(0, 0, 1024, 232);
    // Three boards, their grain showing through the paint.
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '8,12,24' : '150,170,205'},${rnd() * 0.1})`; g.fillRect(rnd() * 900 - 60, rnd() * 232, 90 + rnd() * 320, 1 + rnd() * 2); }
    g.fillStyle = 'rgba(5,8,16,0.7)'; g.fillRect(0, 76, 1024, 3); g.fillRect(0, 154, 1024, 3);
    g.strokeStyle = '#b98a35'; g.lineWidth = 9; g.strokeRect(12, 12, 1000, 208); g.lineWidth = 3; g.strokeRect(27, 27, 970, 178);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${sub ? 78 : 96}px "IM Fell English SC", Georgia, serif`;
    g.fillStyle = 'rgba(4,7,16,0.75)'; g.fillText(title, 515, sub ? 95 : 123, 930); g.fillStyle = '#e2bb5c'; g.fillText(title, 512, sub ? 92 : 120, 930);
    if (sub) { g.fillStyle = '#ddd0b0'; g.font = '40px Alegreya, Georgia, serif'; g.fillText(sub, 512, 168, 930); }
    // Weather: flaked paint along the edges, rust from the nails.
    for (let i = 0; i < 90; i++) { const e = rnd() < 0.5, x = e ? rnd() * 1024 : (rnd() < 0.5 ? rnd() * 40 : 984 + rnd() * 40), y = e ? (rnd() < 0.5 ? rnd() * 18 : 214 + rnd() * 18) : rnd() * 232; g.fillStyle = `rgba(${rnd() < 0.5 ? '122,92,62' : '92,70,50'},${0.4 + rnd() * 0.5})`; g.fillRect(x, y, 3 + rnd() * 26, 2 + rnd() * 5); }
    for (const x of [44, 980]) for (const y of [40, 192]) { const r = g.createLinearGradient(0, y, 0, y + 60); r.addColorStop(0, 'rgba(120,58,22,0.7)'); r.addColorStop(1, 'rgba(120,58,22,0)'); g.fillStyle = r; g.fillRect(x - 4, y, 8, 60); g.fillStyle = '#2a211c'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
    g.restore();
    this.material.map!.needsUpdate = true;
    return cell;
  }
}
