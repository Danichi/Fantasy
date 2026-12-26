# Elder Glen to Port Aurelle

The King’s Road runs 2.7 km along the carriageway from Elder Glen to the sea, where the coast road takes over for the last 2.1 km to Port Aurelle’s Kingsgate. Its regional surface is 8.5 m wide. The crop belts end on the Millbrook side of Lantern Beck. The city is described in [its own guide](port-aurelle.md).

| Stretch | Route and landmarks |
| --- | --- |
| East fields | Paired wheel tracks, stone verges and indigo mileposts lead through grazing land, orchards and Millbrook’s last grain fields. |
| Lantern Narrows | A customs yard overlooks the west approach. Five stone arches span 90 m above the beck. The deck has 12.6 m of clearance above the water surface at its centre, with lower clearance under the actual arches. |
| Wayfarer’s Rest | The red tiled inn has a projecting gable beside the tavern entrance. The stable gate, trough, well and freight bays are set back from through traffic. |
| Hollow Ridge and Gull Ridge | The road follows two rising bends between limestone shelves. Scattered pines, heather, standing stones and a low wall break up the open ridge before the descent. |
| Coast | The final bend comes down to the shore and turns north onto the coast road. The tour’s last four stops follow it to the brow above the city. |

## Playing and inspecting

Open the game normally for the character controller, collision and saves. Append `?journey` to use a free camera in the same region. Stops start at one. Try `&stop=6` for the arches, `&stop=7` for the customs house, `&stop=8` for the inn and `&stop=11` for the ridge.

Drag to look. Use the left and right arrows for stops, WASD to move, Shift to move faster and Q or E to change altitude. F follows the ground and bridge decks. T cycles between morning, afternoon and night. H hides the controls. The camera passes through scenery and leaves the character save alone.

## Keeping terrain and art aligned

- The ordered X coordinates and tangents in `roadData.ts` drive the elevation profile, road paint, cart routes and tree clearance. Check both traffic lanes after changing a bend.
- `glen/country.ts` contains the regional terrain functions shared by the terrain worker and the main thread. `terrainHeight.ts` cuts the main river and confluence after the village blend. Keep bridge deck heights separate from the bed used for swimming. Terrain revision 4 uses the existing save migration path.
- `glen/fields.ts` rasterizes the shared crop, pasture, road and shade map. The grain plots worth ploughing are sown from `glen/cropland.ts` (see `elder-glen.md`); the steep ones are pasture. Under the road, the pasture channel stores lateral distance for the wheel tracks. Close grass follows the terrain triangles. The clumps in `glen/sward.ts` overlap the blades and fade into the wind pattern on the terrain.
- `glen/countryside.ts` batches scenery in 72 m cells. Tree crowns persist as the density of individual leaves changes. The distant northern peaks belong to the sky. The closer ridges and cascades are world geometry.
- `glen/masonry.ts` builds the streamed bridge. `glen/wayside.ts` places road furniture and dresses the existing inn. The customs house is an exterior landmark.

Run `npm run build` and `npx playwright test tests/greaterValley.spec.ts tests/landscape.spec.ts tests/landscapePhysics.spec.ts tests/landscapeWater.spec.ts tests/valleyPost.spec.ts --workers=1`. Inspect the river, bridge ramps and inn at ground level as well as from the overlooks.

## Close views along the road

All six shipped GLBs passed the Blender skill’s Three.js checks for format, triangles, texture resolution, missing textures and transfer size. The counts below are per asset. The game shares the meshes across instances.

| Asset | Source triangles | Shipped triangles | Texture limit |
| --- | ---: | ---: | --- |
| Coastal Cliff 01 | 461,824 | 10,495 | 1,024 px |
| Namaqualand Cliff 02 | 194,080 | 7,100 | 1,024 px |
| Rock Face 01 | 20,174 | 3,200 | 1,024 px |
| Rock Face 02 | 29,566 | 2,395 | 768 px |
| Fern 02 | 6,232 | 2,096 | 512 px |
| Shrub 03 | 8,287 | 1,994 | 512 px |

The road uses a single 1,280 px map for two tangent slopes and two surface values. The models, surface maps and sources are listed in [the asset credits](../../CREDITS.md). The original high-resolution downloads are optional. To rebuild the scans, pass their directory to `node tools/prepare-road.mjs`. Put each 1K glTF and its linked files under `<asset_id>/<asset_id>.gltf`. Name the texture inputs `<asset_id>-Diffuse.jpg` and `<asset_id>-nor_gl.jpg`. Use 2K road textures and 1K for masonry and linen.

The same shoal coordinates drive the visible outcrops, larger submerged colliders and the current field. The red channel stores the band around the upstream face and the green channel stores the diverging wake. Run `npx playwright test tests/narrows.spec.ts` to check registration and compare two actual WebGL frames. The stone abutments and coach yards remain part of the normal game. The two smithies are exterior work areas.

## Authoring the land around the road

Run `npm run desktop:journey` for the Electron tour or `npm run desktop:journey -- --stop=6` to start at Lantern Narrows. The normal `npm run desktop` entry still opens the game. Both use Three.js and the same terrain. The tour leaves character saves alone.

To paint land cover, add an ellipse to `patches` in `src/world/glen/habitat.ts` and rebuild. For example, the following entry marks a 116 by 84 metre meadow around the wind meadow stop.

```ts
{ kind: 'meadow', x: 477, z: 138, rx: 58, rz: 42 }
```

The first matching ellipse wins. Water, steep faces and the main road verge take precedence. Elsewhere the game samples elevation, local grade, shore distance and the road every eight metres. A fixed set of candidate sites and per-habitat thresholds controls woodland density and species. Clearings, crops and the road mask protect authored areas. Trees in Elder Glen keep their own hand-placed geometry.

Grass uses interpolated lengths between cells, then applies wear and slope at each root. The distant clumps use the same length rule. Ferns prefer moist banks and tree cover. Stone frequency controls small outcrops beside the road. Major cliff faces, building yards, hedgerows and crop boundaries still have authored layouts. In Lantern Beck the same site list supplies visible rocks, collision, water level and the animated foam map.

## Terrain compatibility

Four repeating surfaces share a texture array with separate mipmaps. Keep the fully lit ground at 14 or fewer active samplers for the tested scene. A failed program link switches both the tile and background meshes to the simpler terrain material on the following update. To test that path manually, append `--safe-ground` to the desktop command after `--`. The fallback retains the geometry, main regional land cover and road colours with simpler shading.

Run `npx playwright test tests/groundCoverage.spec.ts tests/habitats.spec.ts tests/narrows.spec.ts` to check terrain pixels, the sampler count, habitat priority, crown continuity and foam. Elder Glen owns its own finer ground mesh and is excluded from the isolated regional ground pixel test.

### Shaded ground, cliffs and running water

`countrySoil` returns ground elevation, X and Z slope, exclusion strength and sunlight. The last two values are sampled between texel centres. Use exclusion for wheel wear and channels. Use sunlight for shorter, cooler grass and forest litter. Painting a shadow under an oak must leave the understory intact. The verge pass adds foxglove clusters in 16 m sections and frees their instance buffers when the player leaves.

The limestone mesh adds intermediate corners at close range. Both detail levels keep the same bedding planes and faults. Project the cliff and moss scans in world metres to preserve surface scale across instance sizes. The stone material receives standard sunlight, shadows and haze.

Lantern Beck tests a rippled reflection ray against the front and back arch profiles. The bridge builder and reflection share the span count, radius ratio, crown depth and surveyed crossing. This approximation covers the masonry silhouette. Passing freight and individual parapet details are outside that reflection model.

## Elder Glen's own country

`src/world/glen/glenlands.ts` is the ground west of the river, within about 800 m of the village, and the Gravewood's basin behind the north-east hills. It is a pure height function that the main thread and the tile worker share. The order matters:

1. `land`: the Scar and its coombes to the north, the Downs to the west, Kingscar behind them both, the Beck Meadow to the south-west and Barrow Hill to the south.
2. `pads`: level ground for the camp shelves, Sunwheel Stones and quarry.
3. `corridors`: roads and paths. Each way gets a smoothed profile held to its own maximum grade, then opens the ground beside it like a valley. Side paths go first, so a road keeps its level at a junction.
4. `hollow`: the Kings' Hollow, a ravine sawn into the foot of Kingscar with the crypt at its head. It is cut after the ways, and stands clear of the road at its mouth.
5. `waterworn`: the Grey Beck, three fen pools and the flooded quarry floor.

| Place | At | Notes |
| --- | --- | --- |
| The Old Crypt | -640, -430 | A temple front at the head of the Kings' Hollow. `CRYPT` follows `CRYPT_AT`. |
| Coombe Warcamp | -212, -372 | Vrask Halftusk and six orcs. Palisade, lookout, tents, cage. |
| Gap Watch | -66, -512 | Three orcs and a lookout over Greenwood Road. |
| Backslope Camp | -206, -528 | Four orcs behind the Scar. |
| Hanger Camp | -362, -274 | Four orcs in Scar Hanger. |
| Downs Camp | -500, -138 | Four orcs in the West Downs. |
| Blackpine Warcamp | -346, -560 | Hurga Pinebreaker and six orcs in the Backslope Pines. |
| The Toll Stakes | -556, -271 | Three orcs with a barricade across the crypt road, at the top of the pass. |
| Crow Perch | -536, -300 | Two bows and a horn above the toll. |
| Warden Wood Den | -132, -352 | Four orcs asleep or idling under the trees. |
| Grukk's Court | -640, -403 | Morg Ironjaw and six orcs, inside the Hollow, behind the war gate. |
| The Old Quarry | -180, -262 | Dry yard with ore, benches, a flooded floor at -228, -300. |
| The Gravewood | 700, -560 | Follows `GRAVEWOOD_AT`. `GRAVEWOOD_R` is 190. Its trail leaves the King's Road at Millbrook. |
| The Beck Meadow | -340, 330 | Where the Gravewood used to be. `beckMeadow.ts` plants its flowers, thickest where `meadowAt` is 1. |

`woods.ts` names the woods and plants every stem, living and dead, from one plan. `groves.ts` draws them: far silhouettes in fixed 96 m blocks, near trees instanced by detail. `forestFloor.ts` streams litter and undergrowth under any canopy, and the ground, grass and trees read the same canopy survey. To add a wood, add an entry to `woods`. To keep a site clear, add it to `reserved`.

`orcCamps.ts` builds the camps, one orc at a time as the player comes within 130 m, and empties them beyond 215 m. `survey()` runs the fires and smoke without a player, which the flythrough uses. The water in `narrows.ts` (`brookGL`) covers every beck and pool that is not Lantern Narrows, and turns to black peat water inside the Gravewood.

Stops 14 to 37 of the flythrough (`?journey&stop=14`) visit all of this. Run `npx playwright test tests/hinterland.spec.ts tests/orcCamps.spec.ts` after changing it. The first checks camp levels, road grades, the beck and the number of dead trees. The second plays through the systems below.

### Orc country

The way to Grukk is the Toll Stakes, the war gate, Morg Ironjaw, then the crypt door.

- **Duties.** `OrcMob` takes an optional duty: grunt, archer, horn or chief, with a post, a pose (stand, sit, sleep) and perhaps a beat to walk. Without one it behaves as it always did.
- **Noticing.** An orc sees ahead of him, by day further than by night, and hears running further than sneaking. "?" means he is looking, "!" means he is coming. A blow on an orc who has not noticed you does 1.7 times the damage, and 2.6 times if he is asleep.
- **The horn.** A horn-blower who gets his call off rouses every camp within 95 m. Kill him first.
- **Bows.** `orcArrows.ts` draws for 1.25 s in plain sight, then looses an arrow that can be blocked, rolled or sidestepped. An archer puts his blade away to shoot and draws it when you close.
- **Chests.** Each camp has a war chest that opens when the band is dead. A broken camp stands empty for three days (`RETURN`). The court is not taken again.
- **The war gate** opens when forced, or from inside once the court is roused. The crypt door is barred until Morg falls.
- **Raids.** `orcRaids.ts` keeps the burnt byre on the north field. From the third day on, and at most every couple of days, a party comes down at night to fire the ricks. It is smaller for every camp you have broken. Stop it for gold.
- **Afterwards.** Grukk's death empties every camp for good, and takes his war-gear off the crypt.

Progress is kept in the world flags `orcs:*`. The cliffs are scanned rock set by `scarStone.ts`, which also breaks the Scar's steep ground into ledges.
