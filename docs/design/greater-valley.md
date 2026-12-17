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
