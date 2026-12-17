// node tools/prepare-road.mjs <folder with Poly Haven 1k glTF downloads and texture sets>
// Repack the scans once for runtime. Raw sources and library credentials aren't needed by the game.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld, prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const source = process.argv[2],
  out = 'public/assets/kings-road';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [key, name, size] of [
  ['wall', 'rustic_stone_wall_02', 1024],
  ['damp', 'mossy_stone_wall', 1024],
  ['linen', 'rough_linen', 768],
  ['cliff', 'rock_face_04', 1024],
]) {
  for (const [kind, suffix] of [
    ['Diffuse', ''],
    ['nor_gl', '-n'],
  ]) {
    await sharp(source + '/' + name + '-' + kind + '.jpg')
      .resize(size)
      .webp({ quality: suffix ? 82 : 87 })
      .toFile(out + '/' + key + suffix + '.webp');
  }
}
for (const [key, target, tex] of [
  ['coastal_cliff_01', 10500, 1024],
  ['namaqualand_cliff_02', 7100, 1024],
  ['rock_face_01', 3200, 1024],
  ['rock_face_02', 2400, 768],
  ['fern_02', 2100, 512],
  ['shrub_03', 2000, 512],
]) {
  const d = await io.read(source + '/' + key + '/' + key + '.gltf');
  const count = () =>
    d
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  const n = count();
  await d.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(target / n, 1), error: 0.04 }),
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 85 }),
  );
  await io.write(out + '/' + key + '.glb', d);
  console.log(key, n, count());
}
// One sampler for the stone normals and two grades of gravel on 16-sampler GPUs.
const n = 1536,
  raw = Buffer.alloc(n * n * 4);
for (const [name, channels] of [
  ['gravel_road-nor_gl', [0, 1]],
  ['gravel_road-Diffuse', [2]],
  ['stony_dirt_path-Diffuse', [3]],
]) {
  const data = await sharp(source + '/' + name + '.jpg')
    .resize(n)
    .removeAlpha()
    .raw()
    .toBuffer();
  for (let k = 0; k < n * n; k++) for (const j of channels) raw[4 * k + j] = data[k * 3 + (j < 2 ? j : 1)];
}
await sharp(raw, { raw: { width: n, height: n, channels: 4 } })
  .resize(1280)
  .webp({ quality: 94, alphaQuality: 80, smartSubsample: true })
  .toFile(out + '/aggregate.webp');
