# Elder Glen in the overworld

A new character starts on the south side of the market oak. The Adventurers’ Guild is west of the oak. Follow the east lane across the stone bridge and turn north to reach the spring. The stalls face an open space for trading and gatherings. The green measures 58 by 47 metres at its widest points. Short, uneven grass around doorsteps and the village gives way to pasture and tall grain beyond the last houses.

## How the village fits the game

- `src/world/glen/layout.js` generates the parcels, grades, lanes and river from a fixed seed. The terrain worker and renderer use the same heights. The surrounding terrain blends back into the regional height field over 68 metres. Keep cosmetic randomness independent of parcel generation.
- `src/world/glen/valley.js` builds the district in Three.js. It streams meadow patches around the player, varies branch and leaf geometry by distance, and caches a shadow map until the direction of the main light changes. At low quality the depth map is 2048 pixels across, compared with 4096 at full quality.
- `src/world/glen/district.ts` connects the geometry to Rapier, gates, native interiors, the farm and orchard, guild trophies and interactions. The 101 properties and the guild use the RPG's interior system. The separate walkthrough's camera, demo inventory, and scripted tour are excluded.
- The overworld uses the same sky panorama, environment capture, wind functions and common surface maps as the village. Time, weather, post-processing, player control, combat and saving remain game systems. Other regions keep their own geometry, vegetation distribution and specialty materials.
- Saves resume at the stored position unless the player chose the Ghagrabba gate. Positions inside new obstacles or in the river are moved to the square. Bridge positions use the height of the deck.

## Population

The old resident roster is retired. `src/npc/availability.ts` controls spawning, including travelling characters and interior guests. NPC story sequences, raids and resident errands are on hold. The old quest identifiers remain available to load saves. Existing NPC objectives can remain in journals without a character to turn them in to. Wildlife, livestock and hostile creatures still use their own systems. The market uses unattended sales through the game's inventory and currency.

A future population pass will need new jobs, door assignments, routes, schedules and quest targets for these parcels. Re-enabling the old population flag alone would put people at obsolete locations.

## Checks

Run `npm run build` and `npx playwright test tests/glenImmersion.spec.ts --workers=1`. The integration test boots the game with the low graphics preset, checks door and collision data, and enters and leaves both the bakery and guild. For a manual review use `npm run dev`, start a character and follow the east lane. Check the crown of the bridge, trade at a stall and return at dusk.

## Materials and credits

The processed WebP maps in `public/assets/elder-glen` include original procedural artwork, a sign atlas typeset in DejaVu Serif, and derivatives of [Poly Haven CC0 assets](https://polyhaven.com/license).

- Ground, architecture and wood use grass_ground, stony_dirt_path, jolcham_oak_bark_01, clay_roof_tiles_02, roof_slates_02, thatch_roof_angled, mossy_stone_wall, rock_wall_08, castle_brick_01 and grassy_cobblestone.
- Vegetation uses tree_small_02, jacaranda_tree, grass_medium_01 and grass_bermuda_01.
- The sky comes from kloppenheim_06_puresky.
