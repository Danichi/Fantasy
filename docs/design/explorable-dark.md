# The explorable Dark

Rebuilt 2026-12-24 (new sky, land, forest, water and crossing; the Gravewood
built out first, then Elder Glen and Port Aurelle on 2026-12-25). The Dark is the world's shadow: **the same
land, in the same place, as it lay 4,000 years ago**, crimson by day and black by night. The mechanics are as before:
crossing at any Sunwheel, the tether, emerging at other wheels, the seven
memories, the chart, and saving and resuming a run.

## Its day and its night

The Dark keeps the living world's clock, which runs on while you're there
(`render/darkSky.ts`, `render/darkAir.ts`):

| Living hour | The Dark |
|---|---|
| Day | A deep crimson overcast, a small pale sun low in the north-west, mist between the trees |
| Dusk and dawn | The crimson drains out of the sky (or back into it) as the sun swells and reddens |
| Night | Black. No stars, no moon: one huge burning red sun, and orange light along every edge that faces it |

The sun never sets here. It swings slowly over the north-west, between 9 and
19 degrees up, so everything is always lit from low down. One shared set of
uniforms (`DARK_U`: how much of night it is, where the sun is, the time) feeds
the sky, the water, the mountains and every surface.

## The crossing

`render/crossing.ts`. About six seconds going in, four coming out:

1. **The pull.** The sky drains, then the distance goes, then what is near. The
   picture is dragged toward the wheel, and the world stands still.
2. **The turn.** The worlds change places behind the last frame of the old one.
   If you're within 5 m of the wheel you stay on the very spot, and so does the
   camera, so the same hills are there on both sides.
3. **The giving way.** That last frame goes from the sky down: the new sky
   first, then the far hills, then the ground at your feet. Control returns
   about halfway through.

Coming back is the same with daylight in place of the black. A hand on any
Sunwheel is enough warning to load the Dark's scenery (`dark/scenery.ts`),
which is then kept. Death skips the crossing. Tests cross at once
(`darkJourney.instant`).

## What you see

- **The burned land.** The living world's own terrain wears the Dark's ground
  (`dark/ground.ts`): ash and grit, plates of black vein-shot rock wherever it
  tips, straw where the grass was, dark wet margins round the water, and here
  and there a thin violet vein. Everything else living goes out of view.
- **A petrified forest** (`dark/wilds.ts`, `dark/flora/`). Huge gnarled trees,
  all bent one way, away from the sun. Fallen trunks show the banded agate
  they turned into. Boulders, dead grass, and on the far hills thousands of
  bare trunks.
- **Black water** (`dark/water.ts`). The same pools, becks and sea, all but
  still. The nearest carries a real reflection (Reflections in the graphics
  settings); farther out it holds the sky, with the sun's path across it.
- **The skyline** (`dark/skyline.ts`). The Bitten Mountain in the north-west
  with a bowl scooped out of its ridge, bare ranges all round, and one broken
  wheel as big as a hill. They stand miles outside the map at true positions.
- **The Court of the Sunwheel** (`dark/gravewoodDark.ts`, `dark/masonry/`):
  what the Gravewood's graveyard is on this side. A dais round the wheel,
  ruined walls, a great pylon gate under a carved sunwheel, a road of worn
  slabs with marker stones, a round shaft with a violet light at the bottom,
  and a giant stone wheel toppled among the trees. Pale stone above, black
  below, as if a tide had stood in it.
  All of it is placed from the middle of the living Gravewood (`GRAVEWOOD` in
  `world/terrainHeight.ts`), so it goes wherever the wood goes; `LIFT` in
  `landform/gravewoodLand.ts` is how high the wood's ground lies.
- **The shaft.** There is a way down it. Step through the gap in its kerb and a
  stair winds once and a third round the wall, 27 m to the bottom. Three
  treads are gone on the way: jump. The violet fire at the foot is only a spark from
  the brink; the light on the walls becomes firelight as you go down. There is
  nothing to find there yet.
- **The Weeping Terraces** (south, behind the graves). Seven tiers of
  flowstone climb the hill, hung in curtains. A violet light falls down the
  cleft in the middle of them. Black buttresses with sunwheels stand against
  the cliffs, and two broken aqueducts reach for each other over the top. A
  stair climbs every tier of the west side, left and right by turns, to the top.
- **The canyon** (north-west, past the Black Lyn). Red beds, two storeys of mesa, a rift
  with violet at the bottom of it. A path marked with cairns goes in at the
  south end, down the east wall to the floor, and out at the north end.
- **The river city** (Elder Glen). Where the village stands there was once a
  city: three walled terraces stepping up from the west bank of the river.
  You arrive at the Sunwheel under its western wall, or at the village's own,
  which stands across the river with a path down to the bridge. From the west a
  stair climbs to the
  highest terrace: a processional way between seated giants broken off at the
  shins, a violet fire, a keep split to the root, and a stone wheel standing on
  the edge with the whole city below it. The second terrace has the granaries,
  domed drums with the grain still in them, turned to stone. The lowest has the
  avenue, houses worn down to their corners, and the **threshing court**, a
  sunken wheel of paving with one millstone still in its trough. The avenue
  goes out through a pylon gate onto a bridge whose last span has fallen: the
  slabs of it are the way down to the far bank. Upstream, the river wall has
  gone into the water. Four packs of the dead hold the open places.
- **The stone wheat** (the hill south of the city). The wheat of the endless
  day, petrified where it stood, taller than you are. A sunwheel 80 m across is
  trodden into it: rim, spokes and hub are paths. A lane leads in from the city.
- **The First Wound** (north-east of the river). A crater with a black lake in
  it. A gap in the rim and a line of slabs lead to the island, ringed with
  leaning splinters, where the memory is. A row of marker stones comes to it
  from another great wheel, toppled among bronze shields.
- **The dry harbour** (Port Aurelle). The sea drew back from here for a hundred
  years, and in its bed they dug a harbour for the day it returned: five quays
  stepping down 60 m in a half ring, a cracked mud floor, and across the mouth
  a sea wall with two towers and a gate. The sea came back. The gate was never
  opened, and the water stands black against the far side, higher than you are.
  You arrive at the Forgotten Sea Gate's wheel; a road leads to the **sun gate**
  at the head of the great stair. The sun swings across the sky with the hours,
  and at dawn and dusk it hangs in line with the stair, in a bite taken out of
  the tableland behind. On the quays are houses, store-towers, cranes, a long porch, and
  bollards worn by ropes that were never tied to them. On the floor: a paved
  way between the **lamplighters**, hooded giants with bowls for a light, a
  rift crossed by a slab bridge, three hulls older than the harbour, and the
  bones of something longer than any of them. Water gets through in one place
  where the head of the wall has gone, and down the joint of the gate, into a
  black pool among fins of upturned rock. A long stair climbs the back of the
  wall to its top, and the open sea.
- **Wild ruins.** About one in two 300 m cells holds one: a broken round keep,
  a colonnade, a great arch over nothing, a fallen giant whose face was cut
  away, a huddle of burned shacks round a violet fire, an obelisk, a toppled
  Sunwheel half sunk in the ground, or a gallows. They're solid near you and
  you can climb them.
- **Mirrors of the living places.** Every other town, city, castle and port has a
  ruined mirror where it stands: a broken ring of wall, burned shacks, graves,
  a fallen statue and a violet fire. Some are special:

  | Place | Its mirror |
  |---|---|
  | The Royal Capital | A palace older than the one above: a ring of colossal columns, a fallen Sunwheel the size of a house, a faceless king on a plinth |
  | The Elven Sanctum | The World Tree, stone to the crown and long dead, seen from far off |
  | Frostpeak, the Deep Hold, Frosthold | A hold's gate split down the middle |
  | Ghagrabba, the Rust Market, the Waystop | Spires of black glass where a sun that never set melted the sand |
  | Ports | Black hulls on the dry shore beyond the town |

  The first time you come near one, a line tells you what it is.
- **The seven scars.** Each is a floor of fused glass, a ring of leaning
  monoliths you can climb, violet cracks, and a memory stone. The memories now
  tell the war that ended the endless day (see the story guide):

  | Scar | Memory |
  |---|---|
  | The First Wound | Light fell the wrong way, down into the shadow |
  | The Severed Crown | A knight cut a ridge in two to stop an army that never slept |
  | The Unbuilt Harbour | The sea pulled back for a hundred years |
  | The Spear of Silence | Trees turned to stone rather than face the light |
  | The Fallen Horizon | A city that kept its lamps lit for someone else's king |
  | The Rootless Choir | Eleven knights went down; one came back, then went down alone |
  | The Last Footfall | Something remembers being held, and let go |

## What lives there

- **Packs of shades.** About one in two 180 m cells has a pack of two to four
  skeletons and zombies that rise out of the ground when you come within 110 m.
  They're as strong as the living zone there, plus two levels. A cleared pack
  stays cleared for the rest of the trip.
- **The scars' knights.** Each scar keeps a knight (a living armour) and two
  shades, stronger with each scar. They stay dead once killed (saved).
- **Black-iron caches.** About one in three 260 m cells has one: gold and the
  stuff of the Dark (shade smoke, gloam ichor, bone dust, rift shards, and now
  and then a Dusk Elixir at higher tiers). Each opens once (saved).
- **Lost Lanterns.** Besides the Gravewood's ring, the Dark has lanterns round
  each scar and by its wheels. **A relit lantern is a Wardlight: standing by
  one holds the tether** like a Sunwheel does (unless an enemy is close).

## Playing

- At a Sunwheel, choose **Use the Dawn · enter the Dark**. Dismount and stand
  on dry ground.
- The tether panel sits top-left, where the minimap was. **M** opens the Dark
  chart; M or Esc closes it.
- Walk, sprint, climb and glide as normal. Nothing anyone built is solid in
  the Dark: no walls, gates or guards. The Dark's own ruins and trees are.
- Touch a Dark wheel to emerge at its living counterpart, recall to your
  entry, or keep exploring. Emerging checks the living side for room first.
- **Recall** on the panel or chart returns you to where the trip began.
  Exhaustion does this automatically. Death uses the normal death screen, then
  returns you to the entry.

- **Creative mode** (F8) works here too. Fly anywhere, set the hour, land (G) on
  the ground or on top of whatever is under you. The tether holds and the dead
  stay down while you fly. **V**, or *Enter the Dark* on the panel, crosses from
  wherever you are flying in either world, with no Sunwheel; nothing is attuned
  by it, and going back leaves your hero where they were.

## Tether rules

Unchanged: capacity starts at 90 seconds and grows with living wheels
(+8 s each, first 30), Dark wheels (+35 s each) and memories (+18 s each), to
15 minutes. Damage frays it by `min(15, damage × 0.25)` seconds. Menus pause it.
Sunwheels and Wardlights hold it while no enemy is within 15 m.

## How it works

- **The veil** (`physics/physics.ts`): `physics.veil(true)` switches off every
  fixed collider except the terrain's heightfields, including ones that stream
  in while it's up. Colliders made inside `physics.dark(...)` belong to the
  Dark and stay solid. `veil(false)` brings back everything that still exists.
  Emerging lowers the veil for the overlap check, so a living wall still
  blocks an exit.
- **The scene veil** (`dark/journey.ts`): every visible scene child except the
  land, the sky, you, the particles, the lights and the Dark itself is hidden
  on entry and shown again on the way out.
- `dark/world.ts`: the Dark's streaming (graves every 24 m, sites every 30 m),
  the wheels, scars, mirrors, ruins, caches, packs, fires and ash.
- **Land of its own** (`dark/landform/`): where the Dark's ground differs from
  the living land. A `Strip` is a line across the map with a profile (height
  and cragginess, per metre along it); it gives both the height at any point
  and a mesh with overhangs. `darkHeightAt` is the living height with the
  strips laid over it. The land's tiles that a strip or the shaft touches are
  made again for the Dark, with a hole where the strip's own rock
  (`landform/rock.ts`) takes over, and swapped in by `terrain.setDark`.
  `heightAt` answers for whichever world you're in; `livingHeightAt` never
  changes. All of it is made ready a few milliseconds at a time from the first
  touch of a Sunwheel. In the Dark you can go down to -80 before
  the game thinks you fell out of the world (-30 in the living world).
  Elder Glen's terraces and crater (`landform/glenLand.ts`) are simpler: the
  same tiles with other heights. The ground can only step up over two metres,
  so every step is hidden inside a wall wide enough to walk on. The crater's
  lake is water the living world doesn't have; `waterSurfaceAt` asks for it.
  Aurelle's (`landform/aurelleLand.ts`) is both: reshaped tiles for the quays
  and the floor, strips for the cliffs and the rift. It is told in its own
  coordinates (`world(s, t)`: along the great stair and across it;
  `round(r, a)`: round the middle). `darkWaterAt` can also say "dry here",
  whatever the living sea does. It is only made when you come within 1.5 km.
- **Masonry** (`dark/masonry/`): `Mason` lays single stones; `build.ts` and
  `city.ts` make walls, towers, ramparts, stairs, granaries and houses of them;
  `relics.ts` has the great wheels, shields and pilgrims' roads; `harbour.ts`
  the hulls, lamplighters, chains, piers, cranes and bones. A place is a
  list of parts (`place.ts`), each laid twice at once: worn stones for near,
  and the same as plain blocks (a sixth of the triangles) beyond 38 m.
- **The forest's makes** (`dark/wilds.ts`): each kind of tree or stone has up
  to four, finest first. Near the end of one's reach the next is let in grain
  by grain, so nothing pops.
- `dark/surfaces.ts`: what everything is made of. Scanned stone, bark and grit
  sampled from three sides in world space, with lichen, the pale-over-black
  tide line and the violet veins, so no two stones match.
- `dark-lab.html` (dev server only): the Dark without the game round it, open in
  seconds. `?with=wilds,gravewood,glen,land,aurelle,aurelleLand,water,skyline`, `?at=aurelle`, `?night=0..1`, `?hour=0..24`;
  `lab.look(x, z, h, tx, tz, th, fov)` in the console stands you somewhere.
- `dark/ruins.ts`: the ruin kit. Every ruin is built in world coordinates,
  each piece grounded where it stands, and merged into one mesh per material.
- `dark/land.ts`: the scars and the extra paired wheels (logical and physical
  coordinates are now the same).
- `dark/journey.ts`, `dark/tether.ts`, `dark/view.ts`: crossings, saving,
  recall, death, the HUD and the chart.

`tests/darkDimension.spec.ts` covers the tether maths, the veil, a real
crossing (the land shown, the veil up, the grading at full, the dead forest),
walking, damage, pausing, an obstructed exit, emerging, a scar's knight and
memory, travel far across the map, saving, reloading, exhaustion, death and
cleanup. `tests/darkSky.spec.ts` covers the clock, the sky's two faces and the
crossing itself. `tests/gravewoodDark.spec.ts` walks a real player down the shaft
and back, through the canyon and up the terraces; `tests/elderGlenDark.spec.ts`
does the same for the city, the wheat and the crater, and
`tests/aurelleDark.spec.ts` for the harbour, from its rim to its floor and the
top of the sea wall.
