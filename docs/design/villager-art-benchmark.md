# Dora — character art approval study

The user requested one substantially more human, detailed villager to approve
before changing the rest of the cast. This study intentionally revisits the
simplified character proportions in the existing art guide. It changes no live
NPC, player model, save, animation, or world lighting.

Dora is the Elder Glen grain keeper: an adult human with natural proportions,
modelled eyelids, ears and hands, textured skin, curved hazel irises, fine brows,
and swept chestnut hair gathered into a woven bun. Her outfit consists of an oat
linen blouse, a moss wool waistcoat and pleated skirt, a flax apron with a sewn
pocket, a leather belt and pouch, and worn turned boots. Colour, material and
workwear establish her role rather than combat equipment.

This is a **static, high-detail art approval model**, not a rigged crowd asset.
The dense geometry is retained for close inspection. After visual approval,
production work would include a lower-detail animated mesh, baked detail maps,
facial deformation, animation testing, and distance LODs. Do not replace the live
cast by loading this dense static study into the NPC pool.

## Review the actual asset

Run `npm run dev`, then use `/tools/villager-review.html`. The page loads only
Dora, without the game world or any save access. Drag to orbit, right-drag to
pan, and scroll to inspect. Full figure, face, front, side and back buttons share
the same model. Topology reveals the real mesh. The lighting menu switches
between neutral PBR inspection and the **existing shared game shader** under
daylight. The game-light view is a shader compatibility check, not a screenshot
of Dora installed in Elder Glen.

Captured views of the actual exported mesh: [review sheet](../art-bible/progress/dora/review.png),
[turnaround](../art-bible/progress/dora/turnaround.png), and
[game daylight](../art-bible/progress/dora/game-light.png).

The distributable is `public/assets/characters/benchmark/dora.glb`, including
materials and texture maps. It uses `EXT_meshopt_compression`, decoded by the
review page with Three's MeshoptDecoder. There is no geometry simplification in
the packing step; position and UV buffers use 16-bit quantization.

## Rebuild and provenance

Requires Blender 4.3+ (with Python NumPy and Pillow) and the repository's Node dependencies.
From the repository root:

```sh
blender -b -t 4 --python tools/characters/build-dora.py -- --out /tmp/dora-review --draft
node tools/characters/pack-dora.mjs
```

Omit `--draft` for larger offline renders and all five camera angles. The source
builder retains an editable `.blend` with packed textures in the output folder,
and creates the GLB in the public benchmark folder. Generated texture sources
live beside the anatomical source data in `assets-src/characters/dora/textures`.
The checked-in anatomical cage, shape targets and skin image are sufficient to
rebuild without downloading anything.

The MakeHuman hm08 anatomical cage and two adult shape targets are explicitly
CC0, as is OnlyTheGhosts' middle-aged Eurasian female complexion. Their source
notices and full CC0 license accompany the source data. Costume, eyes, hair,
props, surface maps and assembly are authored in the builder. See
[asset credits](../../public/assets/characters/benchmark/LICENSE.txt).

## Recorded verification

- Production build and TypeScript check passed.
- Export loaded in Three.js with 1,246,792 triangles, 17 material batches,
  embedded colour/normal maps, finite coordinates, and an approximately 1.70 m height.
- All five view buttons, topology toggle and game-light reload were exercised;
  the final run reported no page errors or missing resources.
- The saved Blender source reopened with a full-figure camera and all file
  textures packed. Anatomical source checksums match the upstream data.
