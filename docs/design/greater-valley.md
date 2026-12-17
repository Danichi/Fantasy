# Elder Glen to Port Aurelle

The King’s Road runs 3.03 km along the carriageway from Elder Glen to the port gate. Its regional surface is 8.5 m wide. The crop belts end on the Millbrook side of Lantern Beck. The city, causeway, quays and sailing routes keep their existing positions.

| Stretch | Route and landmarks |
| --- | --- |
| East fields | Paired wheel tracks, stone verges and indigo mileposts lead through grazing land, orchards and Millbrook’s last grain fields. |
| Lantern Narrows | A customs yard overlooks the west approach. Five stone arches span 90 m above the beck. The deck has 12.6 m of clearance above the water surface at its centre, with lower clearance under the actual arches. |
| Wayfarer’s Rest | The red tiled inn has a projecting gable beside the tavern entrance. The stable gate, trough, well and freight bays are set back from through traffic. |
| Hollow Ridge and Gull Ridge | The road follows two rising bends between limestone shelves. Scattered pines, heather, standing stones and a low wall break up the open ridge before the descent. |
| Coast | The final bend leads to the existing causeway. The tour ends above the approach. |

## Playing and inspecting

Open the game normally for the character controller, collision and saves. Append `?journey` to use a free camera in the same region. Stops start at one. Try `&stop=6` for the arches, `&stop=7` for the customs house, `&stop=8` for the inn and `&stop=11` for the ridge.

Drag to look. Use the left and right arrows for stops, WASD to move, Shift to move faster and Q or E to change altitude. F follows the ground and bridge decks. T cycles between morning, afternoon and night. H hides the controls. The camera passes through scenery and leaves the character save alone.

## Keeping terrain and art aligned

- The ordered X coordinates and tangents in `roadData.ts` drive the elevation profile, road paint, cart routes and tree clearance. Check both traffic lanes after changing a bend.
- `glen/country.ts` contains the regional terrain functions shared by the terrain worker and the main thread. `terrainHeight.ts` cuts the main river and confluence after the village blend. Keep bridge deck heights separate from the bed used for swimming. Terrain revision 4 uses the existing save migration path.
- `glen/fields.ts` rasterizes the shared crop, pasture, road and shade map. Under the road, the pasture channel stores lateral distance for the wheel tracks. Close grass follows the terrain triangles. The clumps in `glen/sward.ts` overlap the blades and fade into the wind pattern on the terrain.
- `glen/countryside.ts` batches scenery in 72 m cells. Tree crowns persist as the density of individual leaves changes. The distant northern peaks belong to the sky. The closer ridges and cascades are world geometry.
- `glen/freight.ts` drives ambient trade traffic independently of the resident system. The teams use the existing horse walk animation and slow for the player. Wagon drivers and trading interactions are outside this pass.
- `glen/masonry.ts` builds the streamed bridge. `glen/wayside.ts` places road furniture and dresses the existing inn. The customs house is an exterior landmark.

Run `npm run build` and `npx playwright test tests/greaterValley.spec.ts tests/landscape.spec.ts tests/landscapePhysics.spec.ts tests/landscapeWater.spec.ts tests/freight.spec.ts tests/valleyPost.spec.ts --workers=1`. Inspect the river, bridge ramps and inn at ground level as well as from the overlooks.

## Close views along the road

The draught teams use a separate skinned mesh so the mounts in saved games retain their original rig. In Blender 4.3.2, run `blender -b --factory-startup -P tools/saddlery.py` from the project root to rebuild the horse. Only the Walk animation is exported. A team stops by slowing its animation clock along with its wheels.

All seven shipped GLBs passed the Blender skill’s Three.js checks for format, triangles, texture resolution, missing textures and transfer size. The counts below are per asset. The game shares the meshes across instances.

| Asset | Source triangles | Shipped triangles | Texture limit |
| --- | ---: | ---: | --- |
| Quaternius horse with new tack | 2,182 | 22,304 | Shader coat colours |
| Coastal Cliff 01 | 461,824 | 10,495 | 1,024 px |
| Namaqualand Cliff 02 | 194,080 | 7,100 | 1,024 px |
| Rock Face 01 | 20,174 | 3,200 | 1,024 px |
| Rock Face 02 | 29,566 | 2,395 | 768 px |
| Fern 02 | 6,232 | 2,096 | 512 px |
| Shrub 03 | 8,287 | 1,994 | 512 px |

The road uses a single 1,280 px map for two tangent slopes and two surface values. The models, surface maps and sources are listed in [the asset credits](../../CREDITS.md). The original high-resolution downloads are optional. To rebuild the scans, pass their directory to `node tools/prepare-road.mjs`. Put each 1K glTF and its linked files under `<asset_id>/<asset_id>.gltf`. Name the texture inputs `<asset_id>-Diffuse.jpg` and `<asset_id>-nor_gl.jpg`. Use 2K road textures and 1K for masonry and linen.

The same shoal coordinates drive the visible outcrops, larger submerged colliders and the current field. The red channel stores the band around the upstream face and the green channel stores the diverging wake. Run `npx playwright test tests/narrows.spec.ts` to check registration and compare two actual WebGL frames. The stone abutments and coach yards remain part of the normal game. The two smithies are exterior work areas.
