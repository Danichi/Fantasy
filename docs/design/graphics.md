# Graphics: the grounded look

See [Elder Glen](elder-glen.md) for the current overworld sky, surface maps, wind and village lighting.

Built 2026-12-13, after studying Thomas Ricouard's "Afterlight" demo (a
Three.js and WebGL scene of an abandoned swimming pool). What made it look
real was not new technology, it was **materials and light**: photographed
textures with real roughness and relief, pre-computed bounce light, sun
shafts, wet reflections, eye adaptation and a filmic grade. This update
brings the parts that fit an open world with a day cycle.

## What changed

### Materials: photo-scanned surfaces

- `tools/fetch-scans.mjs` downloads CC0 texture scans from Poly Haven: colour,
  OpenGL normal and ARM (ambient occlusion in red, roughness in green) maps.
  It writes them as WebP to `public/assets/textures/scan/` and records each
  set's real size, average colour and source in `src/render/scanSets.json`.
- `src/render/painted.ts` uses a scan wherever one exists, for the building
  kit (stone, plaster, timber, planks, clay tiles, slate, thatch, bark), the
  ground (cobbles, dirt, rock, forest floor) and per-use materials (dungeon
  walls, flagstones). The painted textures stay as the fallback.
- Each scan is **tinted toward the painted set's average colour**, so the
  palette survives (cream plaster, terracotta roofs) while the scan brings
  the grain, wear and relief. Scale comes from the scan's real-world size
  (building UVs are about two metres to the unit).
- Current scans:

  | Surface | Poly Haven source |
  |---|---|
  | plaster | white_plaster_02 |
  | stone | rustic_stone_wall_02 |
  | timber | rough_wood |
  | planks | old_planks_02 |
  | roof_tile | clay_roof_tiles_02 |
  | roof_slate | roof_slates_03 |
  | thatch | reed_roof_04 |
  | cobbles | cobblestone_floor_08 |
  | dirt | rocky_trail |
  | rock | rock_face_03 |
  | bark | bark_brown_02 |
  | forest_floor | forest_leaves_02 |
  | flagstones | monastery_stone_floor |
  | dungeon_wall | medieval_blocks_03 |

  To swap one, edit the table in `tools/fetch-scans.mjs` and run
  `node tools/fetch-scans.mjs <name>`.
- AI-generated textures through Higgsfield were the first plan. The account's
  free plan can't use its image models, so the CC0 scans were used instead.
  `make-texture.mjs` still turns any generated image into a seamless set.

### Shading (`src/render/stylize.ts`)

- **`STYLE.realism`** (default 0.72) blends the soft two-tone cel light toward
  true light falloff, with a little wrap kept so the terminator stays soft.
  At 0 the game looks exactly as it did.
- Highlights now follow each surface's roughness map, instead of being held
  low everywhere.
- Weathered surfaces (`STYLE_WEATHER`) gain large-scale grime and staining,
  so a scanned tile never shows its repeat, and moss on sills and ledges that
  face the sky (roofs already had it).
- **`STYLE.wet`** follows the weather's wetness: walls, roofs and stone
  darken and turn glossy in the rain, sky-facing surfaces most.

### Post-processing (`src/render/post.ts`)

- **Sun shafts**: a quarter-resolution mask of open sky near the sun, blurred
  radially toward the sun's place on screen (two passes, 40 taps). Trees,
  roofs and window frames cut the light into rays. Only when the sun is in
  front of the camera and above the horizon.
- **Eye adaptation**: the scene's log-average brightness from an 8×8 grid of
  taps, eased into a 1×1 target. Exposure follows it within ×0.7 to ×1.3, so
  noon doesn't blow out and a dark hall stays dark.
- **The grounded grade**: `GRADE.real` (default 0.7) blends the bright,
  washed "wild" grade toward a cinematic one with real contrast, cool shade
  that never goes pure black, warm highlights and a whisper of film grain.
  Ambient occlusion turns darker and less blue with it.
- `GRADE.shafts` and `GRADE.adapt` switch the other two off.

### Interiors (`src/world/interior.ts`)

Port Aurelle's rooms, ship cabins and every guild hall are the newer kind, below. The other
towns' standard rooms (homes, taverns, shops, smithies) have:

- **Sunlight through the windows** on one side: a shadow-casting spot light
  just inside each pane, projecting the window's panes through a cookie
  texture, so furniture and people throw shadows across a window-shaped
  patch of floor. It follows the time of day.
- **A visible light shaft** from each window to the floor, softened at its
  edges and drifting with dust, plus floating **dust motes** in the beams.
- **Glowing glass** on the sunny side that blooms.
- **Floor grime**: mud tracked in from the door, straw, old stains and dust
  along the walls (a procedural decal atlas, no downloads).
- A lower fill light and ambient level, so the window light does the work.

### Rooms with baked light (`src/world/rooms/`)

A room is planned in room coordinates (x across, z from the back wall to the door) and built
in a few milliseconds from code: `aurelle.ts` (the rooms), `guild.ts`, `under.ts` (the
undercity), `shell.ts` (floors, walls, ceilings, arcades, stairs), `dress.ts` (furniture and
clutter), `kit.ts` (the geometry: one mesh per material).

- **Bounced light** is solved in a worker when the door opens (`trace.ts`, `bake.ts`): the
  kit tells the solver about its walls, tables and lamps as boxes; every texel (about 14,000,
  a hand's breadth each) and every probe in the air looks along 64 rays, at each window
  and at each lamp, once. What each ray met is kept, so a new hour only sends light round
  the same rays again. The result is two small lightmaps (daylight; lamps, which flicker and
  dim on their own) and a grid of probes for small things, people and relief.
- **Lamps cost nothing.** Only the sun (or the moon) is a real light in here, with one
  shadow map fitted to the room.
- **Beams** (`air.ts`) are worked out in closed form, window by window, bars included, at
  half size, and sharpened by the depth of the picture. Dust hangs in them; flames are small
  quads.
- **Floors** that `look.mirror` marks draw the room again from below at 512 pixels, every
  other frame, blurred by their roughness. Everything else reflects one picture of the room
  taken from its middle and cast on its walls.
- **Surfaces and props** are Poly Haven's, graded and packed by `tools/pack-rooms.mjs` into
  `public/assets/rooms`.
- `RoomLook` holds a room's dials: which way the sun comes in, what lies outside, haze,
  wetness, mirror, how much the lamps burn by day.
- **Cost** at `medium`: 80,000 to 320,000 triangles and 65 to 90 draws, shadows included, against
  about 170,000 and 160 to 430 before (without the hero). Solving takes 0.5 to 1.7 s in the worker
  while the door opens. `tests/aurelle-rooms.spec.ts` walks every room.
- To look at one alone: `/rooms.html?room=Exchange&hour=17.5` (`src/world/rooms/yard.ts`).

A new room: write a function like the others in `aurelle.ts` and name it in `aurelleRoom`.
Declare furniture with `d.` where it exists: it adds its own collider and its own box for the
light. Keep the picture's alpha alone when drawing over it: it says how wet a thing is.

### Rooms in the open world (2026-12-28)

Elder Glen's houses use the same room builder and light solver, but stand in the street (`docs/design/elder-glen.md`, "Houses you walk into"). `ROOM_LIVE` in `rooms/shade.ts` marks their materials: one set of paints to each of the five rooms kept, so nothing compiles again when you come to the next house. The sun comes in only where it passes a window or the open door, whatever the shadow map says.

## Light and air (2026-12-25)

What a frame is made of, in order. Everything after the scene is a full-screen pass.

| Step | File | Size |
| --- | --- | --- |
| Clouds marched, a quarter of them a frame, then gathered over frames | `sky.ts`, `atmosphere.ts` | 1/4, then 1/2 |
| Sun's sharp shadow, 84 m across, every other frame | `renderer.ts` | the shadow map |
| Far shadow, half a kilometre across, at most every 14th frame | `farShadow.ts` | the shadow map |
| The scene, near things first, then the ground, then the sky | `view.ts` (`nearFirst`, `GROUND_ORDER`) | internal |
| Occlusion | `post.ts` | internal / 2 |
| Clouds' shade over the land, every sixth frame | `air.ts` | 256 x 256 |
| The air: mist, sunbeams, lamp glows | `air.ts` | internal / 3 |
| Grade, wet reflections, starburst | `post.ts` (`FINAL_FRAG`) | internal |
| Rebuilding the picture at full size from the last frames | `temporal.ts` | shown size |
| Sharpening and grain | `temporal.ts` (`finish`) | shown size |

- **Sunbeams** (`sunRays`): the air is marched toward each pixel in a dozen uneven steps, and
  each step asks the sharp shadow map, the far one and the clouds whether the sun reaches it.
  So beams stand between trees and houses whether or not the sun is in the picture. How thick
  the air is comes from `airState()` in `renderer.ts`: most at dawn and dusk, in woods and
  harbours, little at noon. A little radial glow is added when the sun itself is in view.
- **Far shadows** darken in the grade, not in every material: past the sharp map's edge the
  pass takes away the sunlight the material was given.
- **Things for other builders** are in `glow.ts`: `addGlow` (a lamp's halo), `addSunShaft` (a
  beam through a window), and `material.userData.wet` from 0 to 1 (paving, puddles, polished
  floors) for a reflection of what is on screen. A place can also hand over a plain list of
  lamps in `userData.lampSites` (the port's builder does, `Mason.flame`).

## Settings and speed

Below High the pictures of stone, timber and cloth are loaded at 1024 across instead of
2048 (`fitted` in `sharedImages.ts`), about 390 MB less on the graphics chip. Pictures
with see-through parts and lettering keep their size. Changing it needs a restart.

Settings, Graphics (title and pause screens, `src/ui/graphicsMenu.ts`) has five
presets, Very low to Ultra, and every option on its own. They live in
`src/core/settings.ts`: `G` holds the choices, `Q` the numbers behind them.
Everything applies while playing except the screen effects, which need a restart
because materials are built for one or the other. Whoever draws something either
reads `G`/`Q` as it draws or listens with `onGraphics`. Choices are kept in
localStorage under `graphics`. `?quality=verylow|low|balanced|medium|high` picks a
preset for one visit (`medium` is "High" in the menu, `high` is "Ultra").

The hero in play has 150,000 triangles (`adventurer.glb`): the sculpt's shape, with
the rest of its 1.5 million painted into the normal map. The sculpt itself
(`adventurer-full.glb`, 19 MB) is only fetched by the character creator, the one
place the camera gets close enough to tell. The big creatures were made the same
way (`tools/thin-bodies.mjs`). The light copy is the player's own choice; no preset
touches that option.

Rules that keep the frame cheap:

- **Many copies of a model** go through `src/world/scatter.ts`: one draw per model
  and distance for the whole country, filled each time the view changes from the
  blocks of land in sight. Trees, rocks, hedges, crops and the village's leaves use
  it. Do not make an instanced mesh per patch of land. A model gets three to five
  versions (`src/world/thinned.ts`: `thinned` for solid things, `sparser` for
  leaves, which keeps the bulk of a crown), a plainer one for its shadow, and its
  plainest in the river's mirror.
- **Finished scenery** (`src/render/settled.ts`): once the world is built, a worker
  makes far versions of the big one-off meshes, each used from where its error is
  under a pixel, and squares of a town become one draw from 480 m. The copies of
  their points in memory are dropped once the graphics card has them. A geometry
  that is read again later must say so with `userData.keep`.
- **Places** (`src/render/farPlaces.ts`): a camp, mill, ruin or tomb that stands by
  itself is one draw in its average colours beyond 380 m, instead of 10 to 50.
  Nothing has to register.
- **Pictures** are shared by address (`src/render/sharedImages.ts`): loading the same
  file twice puts it on the graphics card once.
- **Still things out of sight** are taken out whole before each frame by
  `src/render/view.ts`, which also skips anything that would be a speck, and only
  updates positions of what moves or is near. Nothing has to register; anything
  with a light, a skeleton or `frustumCulled = false` is left alone.
- **The village** is welded into one mesh per material and 110 m square (`weld` in
  `glen/valley.js`). Things that move must be taken out of the scene root first.
- **Grass, flowers and crops** grow a little each frame, nearest first, so running
  does not stall. They are kept in squares of ground on the processor's side, and
  only the squares in sight are copied into one buffer for each kind
  (`src/world/glen/turf.ts`, `crops.ts`, `scatter.ts`): one draw a kind, nothing
  drawn behind the camera, nothing where nothing grows.
- **One family of plants** for the whole world. The Glen and the coast have a
  painted survey (`glen/fields.ts`); everywhere else `src/world/groundCover.ts`
  says how much grass and how many flowers stand, and what land it is, and
  `src/world/wildwood.ts` sows the same oaks, spruces, scrub, boulders and ferns
  from the world map. A new species belongs in `glen/species.ts` and
  `glen/specimen.ts`, with a far shape in `glen/deadwood.ts`.
- **Smoothing** rebuilds the picture at the screen's size from a smaller one drawn
  each frame with a tiny shift (`temporal.ts`). The world is drawn at 67% (Balanced) or
  75% (High) and never more than 1600 x 900 however fine the screen is. 4x multisampling
  is only in "Best".
- **Automatic resolution** (`trackFrame` in `renderer.ts`) lowers the resolution to
  hold the frame rate, gives it back when there is room, and stops if fewer pixels
  do not help. When that is not enough it sheds effects one at a time (`Post.thrift`):
  fewer steps through the air, then the far shadow, then occlusion. If frames stay slow
  for a preset the game picked itself, it moves one preset down and says so.
- **The first start** times a small heavy drawing and reads the chip's name
  (`firstRun` in `settings.ts`): graphics built into the processor get Balanced at most.
  A choice the player makes is never changed. The Graphics page names the chip in use.
- **The ground** is most of the picture, so its shader (`terrain.ts`, `glen/fields.ts`)
  works out nothing it will paint over. Rules for changing it: put each layer behind its
  weight; take noise from the texture (`latticeNoise`), not from hashes; and inside a
  branch or a loop read textures with `READ(t, uv, scale)` or `textureLod`. Direct3D
  (every Windows browser) cannot work out a gradient there: it runs both sides of the
  branch, or takes seconds to compile.

Measured at Balanced, 960x540, per frame (no graphics card here, so counts and
processor time, not frame rates):

| Spot | Draws before | after | Triangles before | after | Drawing code before | after |
| --- | --- | --- | --- | --- | --- | --- |
| Village square | 1,222 | 475 | 8.8M | 5.2M | 14.8 ms | 7.3 ms |
| Hill above the village | 1,951 | 530 | 12.4M | 6.6M | 15.5 ms | 5.6 ms |
| Northern woods | 2,776 | 764 | 13.7M | 6.2M | 33.2 ms | 6.9 ms |

The hero was 1.5M of the triangles in every row of that table.

### Budgets

No spot should need more than 2M triangles or 350 draws at High (`medium`), all
passes together. Not everywhere is there yet. Measured at 1280x720:

| Spot | Draws before | now | Triangles before | now |
| --- | --- | --- | --- | --- |
| Village square | 626 | 396 | 6.7M | 3.2M |
| Fields west of the village | 983 | 760 | 8.9M | 4.1M |
| King's road farms | 1,073 | 567 | 28.8M | 2.9M |
| Orc country | 795 | 567 | 6.9M | 3.3M |
| Saltreach | 353 | 155 | 3.5M | 0.9M |
| Port Aurelle, quay | 506 | 214 | 5.0M | 1.2M |
| Port Aurelle, town | 253 | 227 | 4.6M | 1.7M |

At Balanced every spot is under 3M. Pictures on the graphics card went from about
2.2 GB to 1.5 GB at High and 1.1 GB at Balanced. After a clean-up the page holds
750 to 900 MB of memory, two thirds of it shapes waiting to be sent to the card;
the aim is 450 MB.

What a thing may cost: the hero 150,000 triangles, a creature 60,000 (the rock
troll is still 80,000), anything beyond 100 m a few hundred, a place beyond
380 m one draw. A model that needs a far version gets it from `thinned.ts`. Look
at what is left of it before using it: a share that is too small takes trunks and
branches first.

## Cost

- Post-processing runs with the screen effects on (Balanced and up). The shafts add
  three quarter-resolution passes; adaptation adds one 1×1 pass.
- Each standard interior adds two 512² spot shadow maps. Interiors are small,
  so this is well inside the budget.
- The scan kit is 22 MB of WebP (2K for the hero surfaces, 1K for the rest).

## Not done yet

- **Baked bounce light** in other towns' rooms and in dungeons (Port Aurelle and the guild
  halls have it).
- **Outdoor clutter decals** (litter, leaves) around buildings.
- **Grass and trees** are still the stylised meshes, which now stand out next
  to the photographed ground.
- The grand rooms outside Port Aurelle (palace, temple) don't have window sunlight yet.
