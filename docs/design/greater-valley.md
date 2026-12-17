# Elder Glen to Port Aurelle

The road runs east for about 2.7 km. Keep the oak, guild, stone span and inhabited village as the centre of the view. The houses should give way to cultivated holdings before the first long stretch of countryside. The city, causeway, quays and sailing routes retain their existing positions.

| Stretch | Sight line and landmarks | Ground and planting |
| --- | --- | --- |
| Elder Glen | Look north from the southern hillside across the market and east bank mill. Follow the beck upstream to the two drops at Northspring. | Close-cut lawns give way to rough pasture. Trees follow the banks and collect on the shoulders of the limestone scarps. |
| East fields to Lantern Bridge | Alternate enclosed lanes and open views of Millbrook. Leave the creek approaches, farm gates and yards clear. | Follow the irregular field boundaries in the terrain colour, individual stalks, orchard rows, walls and hedges. Let the land flatten out where Lantern Beck meets the mere. |
| Wayfarer’s Rest to Gull Ridge | Lead the eye past the inn, the timber bridge and two upland crests. Reveal the sea and roofline from above before the road descends. | Keep the carriageway clear. Concentrate taller trees on the flanks, with a line of poplars on the descent. |
| Port Aurelle | Follow the causeway through the west gate. Look back over the road or east over the canal and ships. | Blend into the city's existing terraces. Leave the quays and navigable water alone. |

## Playing and inspecting

Open the game normally for the character controller, collision and saves. Append `?journey` to the game URL for a separate camera using the same terrain, village, road, port and water builders. Add `&stop=3` for Northspring, `&stop=10` for Gull Ridge or `&stop=12` for the port. Stops are numbered from one.

Drag to look. Use the left and right arrows for stops, WASD to move, Shift to move faster and Q or E to change altitude. F follows the ground and bridge decks. T cycles between morning, afternoon and night. H hides the controls. The camera does not collide with scenery or interact with NPCs, quests or saved characters.

## Keeping terrain and art aligned

- The King's Road polyline in `roadData.ts` drives the elevation profile, road paint and tree clearance. Keep its points in ascending X order. Survey the centre line again after changing a bend.
- `glen/country.ts` contains the regional terrain functions. The terrain worker and the main thread both use them. `terrainHeight.ts` cuts the main river and confluence after the village blend. Keep bridge deck heights separate from the bed used for swimming.
- `glen/fields.ts` rasterizes one shared map per world. The four channels encode crop, pasture tone, road coverage and shade. The close grass follows the terrain triangles. The outer terrain and detailed village use a shared colour function at their join.
- `glen/countryside.ts` batches seven kinds of scenery in 112 m cells. Only nearby trunks, substantial rocks and walls receive collision bodies. The very distant northern peaks are part of the sky. The closer ridges and cascades are in world space.
- Save terrain revision 3 uses the existing migration path for older positions. Keep the migration checks when changing the road grade or the position of a crossing.

Run `npm run build` and `npx playwright test tests/greaterValley.spec.ts tests/landscape.spec.ts tests/landscapePhysics.spec.ts tests/landscapeWater.spec.ts --workers=1`. Check the village boundary, cascade, bridge ramps and port approach at ground level as well as from the overlooks.
