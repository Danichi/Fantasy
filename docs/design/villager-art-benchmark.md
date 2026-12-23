# Dora — character art approval study

The user requested one substantially more human, detailed villager to approve
before changing the rest of the cast. This study intentionally revisits the
simplified character proportions in the existing art guide. It changes no live
NPC, player model, save, animation, or world lighting.

Study 03 retains the grain-keeper design and improves the material detail. Dora has a warm, freckled
face with a small smile, hazel eyes, chestnut side braid and brass wheat pin.
The outfit has a laced petrol-teal bodice, rolled ivory sleeves, gathered olive
skirt over a russet underskirt, flour-marked asymmetric flax apron with a sewn
repair, brown/olive shoulder mantle, terracotta scarf, walnut belt and satchel,
iron granary keys, laced leather boots and a tally book. A relaxed arm pose and
small head tilt replace the first study's symmetrical stance. Garment folds,
seams, lacing and thickness are authored geometry; weave, grain, wear and skin
details are embedded texture maps.

## Material detail

The blouse/apron now use a photographed linen weave, the wool layers a distinct
herringbone weave, and the belt/boots/satchel a photographed leather grain.
These are free CC0 Poly Haven sources with 2K albedo, OpenGL normal and roughness
maps, adapted to the existing garment colors. The apron has brushed flour and
hem grime; leather has lighter worn edges. All three channels use the same UV
transform, preserved through glTF export. The viewer uses anisotropic filtering
to retain detail at oblique angles.

Skin has dedicated 4K albedo, normal and roughness maps. The original 2K CC0
complexion is resampled and augmented with authored pore relief, shallow forehead
and smile creases, softer irregular freckles, and regional roughness across the
nose, cheeks, forehead and lips. This adds independent surface response rather
than putting dark noise into the color map. It is not a native 4K skin scan.

Hunyuan3D-2.1 was studied at revision
`82920d643c0dc2f7bfd7255f45f62d386edfe60c`, particularly its
[PBR painting pipeline](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/82920d643c0dc2f7bfd7255f45f62d386edfe60c/hy3dpaint/textureGenPipeline.py)
and [material/lighting validation](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/82920d643c0dc2f7bfd7255f45f62d386edfe60c/hy3dpaint/README.md).
The relevant principles are separating albedo from roughness, maintaining
surface alignment across views, and checking multiple lighting conditions.
Its neural paint pipeline was not run: it requires CUDA and recommends at least
21 GB VRAM, while this environment has no GPU. No Hunyuan code or weights are
included; the delivered maps use the CC0 scans and the local authored builder.

This is a reference-led reconstruction using Blender and free CC0 source
assets, with no fal or paid image-to-3D service. The face, hidden surfaces and
materials are interpreted in 3D; they are not an exact identity match or
pixel-for-pixel extraction from the concept image. Review the actual exported
mesh below before approving the character style.

This is a **static, high-detail art approval model**, not a rigged crowd asset.
The dense geometry is retained for close inspection. After visual approval,
production work would include a lower-detail animated mesh, baked detail maps,
facial deformation, animation testing, and distance LODs. Do not replace the live
cast by loading this dense static study into the NPC pool.

## Review the actual asset

Run `npm run dev`, then use `/tools/villager-review.html`. The page loads only
Dora, without the game world or any save access. Drag to orbit, right-drag to
pan, and scroll to inspect. Full figure, face, fabric detail, front, side and back buttons share
the same model. Topology reveals the real mesh. The lighting menu switches
between neutral PBR inspection and the **existing shared game shader** under
daylight. The game-light view is a shader compatibility check, not a screenshot
of Dora installed in Elder Glen.

Captured views of the actual exported mesh: [review sheet](../art-bible/progress/dora/review.png),
[turnaround](../art-bible/progress/dora/turnaround.png), and
[game daylight](../art-bible/progress/dora/game-light.png). The
[material close-ups](../art-bible/progress/dora/material-detail.png) show the
skin and cloth on the actual exported model, in the same neutral lighting.

The distributable is `assets-src/characters/dora/export/dora.glb`, including
materials and texture maps. It uses `EXT_meshopt_compression`, decoded by the
review page with Three's MeshoptDecoder. There is no geometry simplification in
the packing step; positions use 16-bit and normals 12-bit quantization. UVs in
the unit square use 16-bit quantization; tiled garment UVs retain their range.

## Rebuild and provenance

Requires Blender 4.3+ (with Python NumPy and Pillow) and the repository's Node dependencies.
From the repository root:

```sh
blender -b -t 4 --python tools/characters/build-dora.py -- --out /tmp/dora-review --draft
node tools/characters/pack-dora.mjs
node tools/characters/verify-dora-materials.mjs
```

Omit `--draft` for larger offline renders and all five camera angles. Use
`--skip-renders` to export and save the source without offline camera captures.
The builder retains an editable `.blend` with packed textures in the output folder,
and creates the GLB in `assets-src/characters/dora/export` (outside `public/`, so it never ships with the game). Generated texture sources
live beside the anatomical source data in `assets-src/characters/dora/textures`.
The checked-in anatomical cage, shape targets, skin image, PBR source scans and selected braid
source files are sufficient to rebuild without downloading anything. Copy the
unpacked GLB to the output folder before running the packing step if needed
for applications without Meshopt support. The `.blend` is generated locally,
not checked into Git.

The MakeHuman hm08 cage, adult/anatomy/expression targets, OnlyTheGhosts'
middle-aged Eurasian female complexion and Elvaerwyn's unkempt French braid
are published as CC0. Source notices, publisher manifest, full CC0 license and
checksums accompany the source data. The hair proxy preserves its original
older generated license header alongside the current publisher's CC0 manifest.
The builder fits and recolors that hair, adds skin details, and authors the
costume, eyes, props, skin detail and material adaptations. Poly Haven's scans
are credited with their authors, original URLs and checksums. See
[asset credits](../../assets-src/characters/dora/export/LICENSE.txt).

## Recorded verification

- Production build and TypeScript check passed.
- Export contains 1,479,408 triangles, 21 materials and 20 embedded textures;
  its compressed GLB is 79,765,056 bytes. Detailed metadata and hash are in
  `assets-src/characters/dora/export/dora.json`.
- All six view buttons, topology toggle and game-light reload were exercised;
  the final run reported no page errors or missing resources.
- The saved Blender source reopened with a full-figure camera and all file
  textures packed. Anatomical source checksums match the upstream data.
- `verify-dora-materials.mjs` checks the shipped GLB's ten organic materials:
  all PBR channels, 4K/2K dimensions, non-flat normal/roughness data, zero
  metalness and matching UV transforms. The result is retained in
  `docs/art-bible/progress/dora/material-validation.json` with the asset hash.
