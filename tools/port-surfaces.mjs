// Build Port Aurelle's surfaces from Poly Haven scans (CC0).
//
//   node tools/port-surfaces.mjs <folder with the KTX-Software tools> [cache folder]
//
// Each surface below becomes one layer of two texture arrays in public/assets/port:
//   surfaces.ktx2   colour, with the scan's height in alpha (joints fill with damp, moss and sand)
//   relief.ktx2     normal x, normal y, roughness, occlusion
// so the whole city is one material. Colours are pulled to the mean the city was
// painted with, keeping the scan's own contrast and part of its own hue.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SIZE = 1024;
/** layer order is the order of `LAYER` in src/world/port/build/surface.ts.
 *  scan, mean colour wanted, how much of the scan's own hue stays, contrast */
const LAYERS = [
  ['white_sandstone_blocks_02', [206, 192, 163], 0.55, 1.0], // ashlar
  ['yellow_stone_wall', [198, 183, 152], 0.45, 0.85], // rubble
  ['marble_cliff_05', [186, 175, 152], 0.5, 1.15], // rock
  ['grey_roof_tiles_02', [112, 118, 128], 0.7, 1.0], // slate
  ['worn_mossy_plasterwall', [214, 200, 172], 0.4, 0.62], // plaster
  ['rough_wood', [168, 148, 124], 0.6, 1.0], // timber
  ['weathered_planks', [170, 150, 126], 0.6, 1.1], // planks
  ['square_cobblestone', [172, 159, 134], 0.45, 1.05], // paving: worn slabs for squares and quays
  ['cobblestone_floor_04', [158, 147, 124], 0.7, 0.85], // setts: the streets
  ['plastered_wall_03', [236, 232, 224], 0.35, 1.1], // plain: takes its colour from the tint
  ['rusty_metal_02', [226, 218, 208], 0.35, 0.5], // metal
];
const [bin, cache = path.join(process.env.TMPDIR ?? '/tmp', 'port-scans')] = process.argv.slice(2);
if (!bin) throw new Error('give the folder that holds `ktx` (github.com/KhronosGroup/KTX-Software)');
fs.mkdirSync(cache, { recursive: true });
async function get(url, file) {
  if (fs.existsSync(file)) return;
  for (let i = 0; ; i++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    if (i === 3) throw new Error(`${r?.status} ${url}`);
    await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
  }
}
const colour = [], relief = [];
for (const [id, want, hue, contrast] of LAYERS) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json(), at = (k) => path.join(cache, `${id}_${k}`);
  for (const [k, name] of [['Diffuse', 'col'], ['nor_gl', 'nor'], ['arm', 'arm'], ['Displacement', 'h']]) await get((files[k]['2k'].jpg ?? files[k]['2k'].png).url, at(name));
  const raw = (f, n) => sharp(at(f)).resize(SIZE, SIZE, { kernel: 'lanczos3' }).toColourspace(n === 1 ? 'b-w' : 'srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const c = (await raw('col', 3)).data, n = (await raw('nor', 3)).data, arm = (await raw('arm', 3)).data, hh = await raw('h', 1), hs = hh.info.channels, N = SIZE * SIZE;
  const mean = [0, 0, 0]; let lo = 255, hi = 0;
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) mean[k] += c[i * 3 + k] / N;
  const lum = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11, L = lum(...mean), W = lum(...want);
  const hist = new Uint32Array(256); for (let i = 0; i < N; i++) hist[hh.data[i * hs]]++;
  for (let i = 0, s = 0; i < 256; i++) { s += hist[i]; if (s < N * 0.02) lo = i; if (s < N * 0.98) hi = i; }
  const A = Buffer.alloc(N * 4), B = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    const r = c[i * 3], g = c[i * 3 + 1], b = c[i * 3 + 2], l = lum(r, g, b), k = Math.max(0, W + (l - L) * contrast * (W / Math.max(L, 60)) ** 0.5) / W;
    // the wanted hue, plus how far this pixel strays from the scan's own mean hue
    [r, g, b].forEach((v, q) => { A[i * 4 + q] = Math.max(0, Math.min(255, want[q] * k + (v - l - (mean[q] - L)) * hue)); });
    A[i * 4 + 3] = Math.max(0, Math.min(255, ((hh.data[i * hs] - lo) / Math.max(1, hi - lo)) * 255));
    B[i * 4] = n[i * 3]; B[i * 4 + 1] = n[i * 3 + 1]; B[i * 4 + 2] = arm[i * 3 + 1]; B[i * 4 + 3] = arm[i * 3];
  }
  for (const [list, buf, tag] of [[colour, A, 'A'], [relief, B, 'B']]) { const f = at(tag + '.png'); await sharp(buf, { raw: { width: SIZE, height: SIZE, channels: 4 } }).png().toFile(f); list.push(f); }
  console.log(id, mean.map(Math.round), '->', want);
}
// (rows are stored bottom up, as three.js lays pictures)
const ktx = (list, out, srgb) => {
  const flipped = list.map((f) => { const g = f.replace('.png', '.flip.png'); execFileSync(process.execPath, ['-e', `require('sharp')(${JSON.stringify(f)}).flip().toFile(${JSON.stringify(g)})`], { cwd: process.cwd() }); return g; });
  execFileSync(path.join(bin, 'ktx'), ['create', '--format', srgb ? 'R8G8B8A8_SRGB' : 'R8G8B8A8_UNORM', '--assign-oetf', srgb ? 'srgb' : 'linear', '--assign-primaries', 'bt709', '--layers', String(list.length), '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '3', '--qlevel', srgb ? '200' : '255', ...flipped, out], { stdio: 'inherit' });
  console.log(out, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB');
};
ktx(colour, 'public/assets/port/surfaces.ktx2', true);
ktx(relief, 'public/assets/port/relief.ktx2', false);
