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

Standard rooms (homes, taverns, shops, smithies) now have:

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

## Cost

- Post-processing only runs on Medium and High (unchanged). The shafts add
  three quarter-resolution passes; adaptation adds one 1×1 pass.
- Each standard interior adds two 512² spot shadow maps. Interiors are small,
  so this is well inside the budget.
- The scan kit is 22 MB of WebP (2K for the hero surfaces, 1K for the rest).

## Not done yet

- **Pre-computed bounce light** (the multi-bounce GI Afterlight bakes) for
  interiors and dungeons. The window light, ambient occlusion and grade carry
  most of the look for now.
- **Screen-space reflections** for puddles. Wet surfaces reflect the sky
  through the environment map only.
- **Outdoor clutter decals** (litter, leaves) around buildings.
- **Grass and trees** are still the stylised meshes, which now stand out next
  to the photographed ground.
- The grand rooms (palace, temple, library) and the undercity don't have
  window sunlight yet.
