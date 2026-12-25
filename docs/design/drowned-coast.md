# The Drowned Coast

The road from Gull Ridge to Port Aurelle (1.9 km) and the land around it.
Golden and windy by day. After dark the drowned walk up the beach, unless a
beacon is burning. Code: `src/world/coast/`.

## The story it tells

Saltreach got up from a wedding supper and walked into the sea the night a
bell rang under **Old Aurelle**. Old Aurelle went under because its
harbourmaster, **Orrin Vale**, sold it to the Drowned Queen for one more good
season. Down the road, **Annet Crane**'s wreckers keep the beacons dark so that
ships steer by *their* light instead, and she wears the eye she cut out of the
**White Stag**.

The clues lead from one to the next:

| You find | It points to |
|---|---|
| The ambushers' tally on the Ledge | marks Wreckers' Head on the map |
| Annet Crane's necklace | marks the barrow under the White Stag |
| The harbour book in Saltreach | marks Old Aurelle |

## The places

| | Where (x, z) | What you do | What you get |
|---|---|---|---|
| Four beacons | by the road: 2441,64 · 2524,-505 · 3084,-952 · 3640,-1034 | climb up and light them; at night the drowned come for a new fire | that stretch is safe after dark, and a place to rest; all four: the Beacon-Keeper's Lamp |
| The Ledge | 2447,-235 | four wreckers, two each side of the arch | the tally and their purse |
| Saltreach | 2776,-668 | rest by day; at night seven villagers come home to the tables | peace, a bed for the night, Lise Marlow's Ring |
| The Hulks | 3096,-812 | three sea-chests; opening one wakes its crew | loot, the Sovereign's Cutlass |
| Old Aurelle | 2668,228 | ring the bell, and hold the square for three strokes | the Drowned Exchange opens |
| The Drowned Exchange | stair at 2706,246 | one dungeon floor: ring the bells, then the long room | Orrin Vale: the Harbourmaster's Hook, his coat |
| Brine-Maw's Cove | 2572,-372 | the field boss, moved down from a hilltop | (`field-bosses.md`) |
| Wreckers' Head | 2226,-262 | the front gate, or the tunnel from the cove; put out the false light | Wrecker's Lantern-Flail, the stag's eye |
| The Wrong Wood | 2284,-986 | fog that never lifts, round the vault, circle and chapel that were there | |
| The Chalk Stag | 3345,-1322 | set the eye in the barrow door at 3262,-1205 | the Chalk Stag Amulet, half an hour of speed |
| The Lavender Mile | 3330..3610 along the road | nothing: it's the reward for getting there | the first sight of the city |

## The drowned (`coast/drowned.ts`)

The Gravewood's walking dead, wet through, hung with weed, with sea-glass for
eyes. `DrownedWalk` puts up to four at a time on the road from 20:30 to 05:00,
from the seaward side when there is a beach. They sink back at first light, on
a lit stretch, or when you outrun them. Each beacon keeps one stretch
(`STRETCHES` in `places.ts`, metres along the road).

## How it is built

- `land.ts` is the shape of it: the shoreline, the shelf the road runs on, the
  Ledge, the Wrong Wood's hollow and the stag's hill. A pure function of x and
  z, because the terrain worker runs it too.
- `mile.ts` plants the Lavender Mile and the vines: whole bushes near, plain mounds far, all in one crowd.
- `figures.ts` is what people drew on the land: the stag, the lavender rows,
  Saltreach's lane. The ground map (`glen/fields.ts`) paints them and the
  planting reads the same lines. Full red under full blue means cut chalk.
- `planting.ts` is the trees and stone.
- `build/` is the buildings, laid by Port Aurelle's masons (`Mason`) from the
  same materials. They always stand, so they can be seen from the road.
- `sites.ts` is what happens there, as ordinary sites (`sites.md`), so the
  map marks and saves come with it.
- 240 older sites are pinned in `data/sites.json`, so that changing the land
  doesn't reshuffle them. The ones that had to move are in `MOVED_SITES`.
