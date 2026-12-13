// Fetch the scanned (photographed) surface kit from Poly Haven (CC0).
//
//   node tools/fetch-scans.mjs [name ...]
//
// For each kit surface below: downloads the Poly Haven texture's colour,
// OpenGL normal and ARM (ambient occlusion, roughness, metal) maps as 2K JPGs,
// writes them as WebP to public/assets/textures/scan/<name>_{albedo,normal,arm}.webp
// at the kit size, and records the set in src/render/scanSets.json (its real
// size in metres, its average colour and the Poly Haven source), which
// src/render/painted.ts reads. All Poly Haven assets are CC0: no attribution
// is required, but the source of each is kept in the JSON.
import sharp from 'sharp';
import fs from 'node:fs';

/** kit name -> [Poly Haven id, size in px (albedo and normal), fallback metres if the API has none, optional metres override] */
const KIT = {
  // (its grime reads better spread over two metres than over its true one)
  plaster: ['white_plaster_02', 2048, 2, 2],
  stone: ['rustic_stone_wall_02', 2048, 2.5],
  timber: ['rough_wood', 1024, 2],
  planks: ['old_planks_02', 2048, 2],
  roof_tile: ['clay_roof_tiles_02', 2048, 2, 3.6],
  roof_slate: ['roof_slates_03', 1024, 2],
  thatch: ['reed_roof_04', 1024, 2],
  cobbles: ['cobblestone_floor_08', 2048, 2],
  dirt: ['rocky_trail', 2048, 3],
  rock: ['rock_face_03', 2048, 4],
  bark: ['bark_brown_02', 1024, 2],
  forest_floor: ['forest_leaves_02', 1024, 2],
  flagstones: ['monastery_stone_floor', 1024, 2],
  dungeon_wall: ['medieval_blocks_03', 1024, 2.5],
};
const OUT = 'public/assets/textures/scan';
const JSON_OUT = 'src/render/scanSets.json';
const only = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const sets = fs.existsSync(JSON_OUT) ? JSON.parse(fs.readFileSync(JSON_OUT, 'utf8')) : {};

async function get(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

for (const [name, [id, size, fallbackM, overrideM]] of Object.entries(KIT)) {
  if (only.length && !only.includes(name)) continue;
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${id}`)).toString());
  const info = JSON.parse((await get(`https://api.polyhaven.com/info/${id}`)).toString());
  const pick = (key) => files[key]?.['2k']?.jpg?.url ?? files[key]?.['2k']?.png?.url;
  const urls = { albedo: pick('Diffuse'), normal: pick('nor_gl'), arm: pick('arm') };
  if (!urls.albedo || !urls.normal) throw new Error(`${id}: missing maps`);
  const img = {};
  for (const [k, u] of Object.entries(urls)) if (u) img[k] = await get(u);
  await sharp(img.albedo).resize(size, size).webp({ quality: 84 }).toFile(`${OUT}/${name}_albedo.webp`);
  await sharp(img.normal).resize(size, size).webp({ quality: 90 }).toFile(`${OUT}/${name}_normal.webp`);
  if (img.arm) await sharp(img.arm).resize(size / 2, size / 2).webp({ quality: 85 }).toFile(`${OUT}/${name}_arm.webp`);
  const { channels } = await sharp(img.albedo).resize(64, 64).stats();
  const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
  const color = '#' + channels.slice(0, 3).map((c) => hex(c.mean)).join('');
  // Poly Haven records the real size in millimetres (width, height).
  const dim = overrideM ? [overrideM, overrideM] : Array.isArray(info.dimensions) && info.dimensions.length >= 2 ? [info.dimensions[0] / 1000, info.dimensions[1] / 1000] : [fallbackM, fallbackM];
  sets[name] = { source: `polyhaven:${id}`, license: 'CC0', metres: dim.map((v) => Math.round(v * 100) / 100), color, arm: !!img.arm, size };
  console.log(name, id, sets[name].metres, color, img.arm ? 'arm' : 'no arm');
}
fs.writeFileSync(JSON_OUT, JSON.stringify(sets, null, 2) + '\n');
