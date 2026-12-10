// Verify the shipped GLB, including channels and UV transforms, not just source nodes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

await MeshoptDecoder.ready;
const file = 'public/assets/characters/benchmark/dora.glb';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const document = await io.read(file);
const report = [];
const textileScale = new Map([
  ['Ivory gathered linen', 3.5],
  ['Flour marked flax', 1],
  ['Olive gathered wool', 2.6],
  ['Deep petrol teal', 1.6],
  ['Worn walnut hide', 1.2],
  ['Terracotta wool', 1.6],
  ['Russet wool', 2.4],
  ['Brown olive wool', 1.5],
  ['Old russet patch', 0.7]
]);
for (const material of document.getRoot().listMaterials()) {
  const name = material.getName().split(' •')[0];
  const skin = name === 'Dora';
  if (!skin && !textileScale.has(name)) continue;
  assert.equal(material.getMetallicFactor(), 0, `${name}: organic surface must not be metallic`);
  const channels = [material.getBaseColorTexture(), material.getNormalTexture(), material.getMetallicRoughnessTexture()];
  assert(channels.every(Boolean), `${name}: missing albedo, normal or roughness map`);
  const dimensions = [];
  for (const texture of channels) {
    const bytes = Buffer.from(texture.getImage());
    const metadata = await sharp(bytes).metadata();
    assert(metadata.width === (skin ? 4096 : 2048) && metadata.height === metadata.width, `${name}: wrong map dimensions`);
    dimensions.push([metadata.width, metadata.height]);
  }
  const normalStats = await sharp(Buffer.from(channels[1].getImage())).stats();
  assert(normalStats.channels[0].stdev > 0.3 && normalStats.channels[1].stdev > 0.3, `${name}: flat normal map`);
  const roughStats = await sharp(Buffer.from(channels[2].getImage())).stats();
  assert(roughStats.channels[1].stdev > 0.3, `${name}: flat roughness channel`);
  const expected = skin ? 1 : textileScale.get(name);
  for (const info of [material.getBaseColorTextureInfo(), material.getNormalTextureInfo(), material.getMetallicRoughnessTextureInfo()]) {
    const scale = info.getExtension('KHR_texture_transform')?.getScale() ?? [1, 1];
    for (const value of scale) assert(Math.abs(value - expected) < 0.0001, `${name}: lost or mismatched UV scale (${scale})`);
  }
  report.push({
    name: material.getName(),
    dimensions,
    uvScale: expected,
    normalStrength: material.getNormalScale(),
    normalVariance: normalStats.channels.slice(0, 2).map((c) => c.stdev),
    roughnessVariance: roughStats.channels[1].stdev
  });
}
assert.equal(report.length, 10, 'Expected skin and nine textile/leather materials');
const result = { sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex'), materials: report };
fs.writeFileSync('docs/art-bible/progress/dora/material-validation.json', JSON.stringify(result, null, 2) + '\n');
console.log(`Verified ${report.length} materials: exported maps, dimensions, detail variance and matching UV transforms.`);
