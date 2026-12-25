# Art Direction: "Wild Frontier"

**Update 2026-12-13: the grounded look.** The game is moving from the stylised
Breath of the Wild target toward a grounded, photographic one (photo-scanned
materials, true light falloff, sun shafts, a cinematic grade, sunlit
interiors). See [graphics.md](design/graphics.md). Where this page and that
one disagree, graphics.md wins: `STYLE.realism` and `GRADE.real` set how far
along the way the game is, and setting both to 0 restores the look described
below.

The original target was Breath of the Wild (chosen 2026-10-29): a bright open world with soft cel light, detailed textures, clean models and a huge, airy blue distance. Wide, windy, alive, readable at a glance, and beautiful from anywhere you stand. Every asset, shader and layout decision follows this page. When something looks wrong, check it against these rules before adding detail.

The interface follows [the Dawn Codex identity](design/ui-identity.md): locally
bundled book typography, engraved names, parchment notes and substantial leather
frames. Use its shared type and surface roles for new menus and hints.

The [Elder Glen living circuit](design/elder-glen-immersion.md) is the first
playable benchmark for composition, recognizable routes, visible work and
local sound. Judge its normal Medium captures alongside the low-cost test views.

## 1. The five rules

1. **Detailed textures, clean models.** Textures keep their full detail (only a whisper of softening, so nothing reads as a photograph). Models are clean: crisp silhouettes, no noise, no outlines, no brush filters. Light does the stylising, not the textures.
2. **One lighting model for everything.** Terrain, buildings, props, characters and creatures all use the shared stylised lighting (`src/render/stylize.ts`). Nothing ships with its own realistic shading.
3. **Nothing sits on bare ground.** Every building, rock, fence post and tree has grass, flowers, pebbles or dirt around its base. Empty flat ground near the player is a bug.
4. **Distance turns blue.** Aerial perspective does the depth work: near is saturated and warm, far is pale and cool. Hills stack in visible layers.
5. **The world moves.** Grass, trees, cloth, smoke, water, birds and people are always moving a little. A still frame of the game should still suggest wind.

## 2. Lighting

- **Key light:** warm sun (`#fff1d6`), from a high angle, with soft shadows.
- **Shadows are tinted, never black:** shadowed surfaces fall back to a cool sky fill (`#6f8fb8` sky, `#7a7050` bounce from the ground).
- **Soft cel light:** lit faces sit on one bright plateau and shade on one cool plateau, with a narrow soft band between them (`src/render/stylize.ts`). Not a hard cel step, and no ink outlines.
- **Rim light:** a thin, bright sky-coloured rim on characters and creatures separates them from the background.
- **Low specular:** only metal, water and wet stone get highlights, and those are broad.
- **Time of day:** golden hour is the "hero" lighting for screenshots; midday stays bright but not flat.

## 3. Palette (starting meadows and Elderglen town)

| Role | Colour | Notes |
|---|---|---|
| Grass base | `#3f6e2f` | dark, slightly blue-green, at the root |
| Grass body | `#6fa843` | the main field colour |
| Grass tips | `#c8d66a` | warm, sunlit yellow-green |
| Dry patches | `#b9a95a` | low-frequency variation across fields |
| Path dirt | `#b08a5a` | warm, desaturated |
| Stone | `#a7a39a` | slightly warm grey, soft and rounded |
| Plaster walls | `#efe3c8` | warm cream |
| Timber | `#6b4a33` | mid-brown, never near-black |
| Roof tiles | `#b0553a` and `#5d6f8a` | terracotta and slate-blue, mixed |
| Sky zenith | `#6fb4ea` | |
| Sky horizon | `#e3f3f6` | |
| Far mountains | `#a3bccb` | pale and cool |
| Shadow tint | `#3f5d80` | never pure black |

Other regions (crypt, frontier, harbour) get their own small palettes, written down here before they are built.

## 4. Shape language

- **Chunky and readable:** exaggerated roofs, thick canopies, rounded rocks, slightly oversized props.
- **Silhouettes first:** every building and character must be recognisable as a flat black shape.
- **Organic over grid:** houses cluster and lean toward the street, paths curve, and nothing is placed on a perfect grid.
- **Scale cues:** doors, fences and barrels are human-sized, so the size of mountains and trees reads.

## 5. Vegetation

- **Grass** is the signature. Dense, knee-high (0.35 to 0.7 m), thin blades that fade from a dark root to bright tips. Visible wind gusts roll across fields as bright bands. The ground under the grass matches its colour, so the edge of the grass is invisible.
- **Trees** have fat, soft canopies with spherised normals, so they shade like clouds rather than leaf noise. They are grown in code (`src/world/glen/specimen.ts`); no pack models.
- **Flowers** grow in clusters of one colour (white, yellow, violet), not scattered evenly.
- **Undergrowth:** bushes, ferns and tall grass tufts collect around rocks, fences and walls.

## 6. Architecture (Elderglen)

- Timber-framed houses with cream plaster, steep terracotta or slate roofs, stone foundations, and chimneys that smoke.
- Houses come in at least four sizes and cluster in twos and threes around shared yards.
- Every house gets at least three props from the dressing kit: fence, garden bed, barrels or crates, bench, lantern, washing line, woodpile, flower box, cart.
- Roofs overhang generously, and doors and windows glow warm at dusk.

## 7. Characters

The [Dora character study](design/villager-art-benchmark.md) explores the user’s
requested move toward more human proportions and richer character detail. It is
an isolated approval model; the cast retains the existing style until approval.

- **Style:** stylised, storybook proportions (slightly large heads, hands and feet), clean shapes, soft painted materials, no photoreal skin or scanned fabric.
- **Clothing reads by colour block:** each named character has one signature colour so they are identifiable from 30 m away.
- **Rig:** every character uses the shared humanoid skeleton (`hips`, `spine`, `chest`, `leftUpperArm`…). Animations are retargeted onto it, so any character can play any clip.
- **Signature colours (town cast):**
  - Hero: sky blue
  - Kaela Voss: teal and white
  - Ser Corvin: gunmetal and deep red
  - Master Veyr: ochre and black
  - Magus Orren: violet
  - Master Fröst: ice blue and leather
  - Villagers: cream, brown and muted green

## 8. Atmosphere and effects

- **Sky:** a painted gradient with soft stylised clouds. No photographic sky.
- **Haze:** the signature. Height fog tinted toward the horizon colour, and distance that drains to pale blue long before it disappears: trees 100 m away are already softer and bluer, hills 300 m away stack in pale layers (`src/render/post.ts`).
- **Always-on ambience:**
  - drifting pollen and leaves
  - wind streaks on gusts
  - birds
  - chimney smoke
  - fireflies at dusk
- **Post-processing:** soft bloom on sky and highlights; a bright, slightly washed-out grade, warm in the light, with shade lifted toward a soft sky blue (never black); a subtle vignette. No chromatic aberration, no heavy sharpening, no outlines, no painterly filters. (The old `?look=` test switch is gone: this is the only look.)

## 9. Performance budget (Intel Iris Xe, Medium preset)

- Target 30 to 45 fps at 1080p, with dynamic resolution holding the rest.
- Grass: about 120k blades near the player on Medium (40k on Low, 250k on High). Grass doesn't cast shadows.
- Vegetation far off uses a simpler model of itself; on the skyline one crown stands for three (`src/world/glen/greenery.ts`).
- Only the sun casts shadows, and the shadow box follows the player.

## 10. Checking work

Any visual change gets screenshots from the fixed look-dev viewpoints before it is committed:

```sh
npx vite --port 5190 &
sh tools/views/all.sh <name>     # spawn, vista, meadow, street
node tools/views/grid.mjs <name> # 2x2 contact sheet in screenshots/
```

Compare against the previous sheet. Judge by eye, not by metrics.

## 11. The painted texture kit

Every wall, roof, beam, street, path, cliff and dungeon surface is hand-painted: no photographs anywhere. The kit lives in `public/assets/textures/painted/` (an albedo and a normal map per surface) and is listed in `src/render/paintedSets.json`. The reference sheets, the rules for adding to it and the roadmap are in `docs/art-bible/README.md`.

- **One look:** soft painterly brushwork, clean readable shapes, flat even light painted in (no cast shadows, no highlights: the game's lighting does that).
- **Palette first:** a new painting is prompted with the hex colours from §3 and pulled to them with `--tint` if it drifts.
- **Calm at a distance:** broad stains and blotches are taken out of the tile (`--calm`), because the same stain every two metres reads as wallpaper. Walls get their drift, rain streaks and moss in the shader, in world space.
- **Direction matters:** wood grain runs along the beam (`beam()` in `src/world/buildings.ts`), and tiles, slates and thatch hang toward the eave.
- **Adding or changing one:** put the source painting in `assets-src/higgsfield/<name>.png`, add a line to `tools/build-textures.sh`, run it, and look at the 2 × 2 sheet it writes to `docs/art-bible/materials/` before looking in the game.
