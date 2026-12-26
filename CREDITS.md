# Credits

## 3D models (CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/)
- **Old Rusty Gothic Worn Armor** by Pigcraft — https://sketchfab.com/s8819296
- **Orc warrior** by valkiriaixda — https://sketchfab.com/valkiriaixda
- **Orc Warchief with Iron Crown and Cleaver** by Pigcraft — https://sketchfab.com/s8819296
- **Orc House** by arloopa — https://sketchfab.com/arloopa
- **Stitched Patchwork Abomination Creature** by Pigcraft — https://sketchfab.com/s8819296 (the Gravewood's boss)

## Other 3D model licences
- **Asset Graveyard (The Darkest Red)** by KIFIR — https://sketchfab.com/kifir — CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/): **non-commercial use only**. Graves, headstones, crosses, sarcophagi and railings in the Gravewood.
- **Zombie** by David Glynch — https://sketchfab.com/yaveselyigolovastic — Sketchfab Standard licence (https://sketchfab.com/licenses): may be used in a project but not redistributed as a standalone asset. Rebound onto the hero's skeleton for the Gravewood's zombies.

Models were simplified and their textures resized for real-time use.

## Characters & animation
- Hero (Paladin J Nordstrom) and sword & shield animations from Adobe Mixamo.
- Placeholder mannequin: three.js example "Xbot" (Mixamo).

## Textures, sky and props
- Poly Haven (CC0) — textures, rocks, barrels, crates, lanterns.
- Port Aurelle’s stone, slate, plaster, timber, paving and metal (`public/assets/port/surfaces.ktx2`, `relief.ktx2`, built by `tools/port-surfaces.mjs`): Poly Haven, CC0 (https://polyhaven.com): white_sandstone_blocks_02, yellow_stone_wall, marble_cliff_05, grey_roof_tiles_02, worn_mossy_plasterwall, rough_wood, weathered_planks, square_cobblestone, cobblestone_floor_04, plastered_wall_03, rusty_metal_02, regraded to the city’s colours.


## Visual overhaul assets

The visual overhaul uses CC0 assets from Quaternius, installed locally by `tools/install-visual-assets.mjs`.

- Animated creatures (wolf, stag, goblin, orc): Quaternius CC0 assets mirrored in the public `Claude-gaming-world` asset repository; see its CREDITS.md for attribution: https://github.com/Master-Coder-Sudo/Claude-gaming-world/blob/main/CREDITS.md
- Individual nature models are fetched through Drawcall Market: https://market.drawcall.ai/

## Music

- Kevin MacLeod (https://incompetech.com), licensed under Creative Commons: By Attribution 4.0 (http://creativecommons.org/licenses/by/4.0/): "Ascending the Vale", "Village Consort", "Thatched Villagers", "Pippin the Hunchback", "Midnight Tale", "The Britons", "Master of the Feast", "Enchanted Journey", "Angevin", "Lord of the Land", "Enchanted Valley", "Night Vigil", "Heart of Nowhere", "On the Shore", "Minstrel Guild", "Tabuk", "The Snow Queen", "Lost Frontier", "Oppressive Gloom", "The Pyre", "Crusade", "Five Armies", "Crossing the Chasm", "Death and Axes", "Clash Defiant", "Corruption", "Discovery Hit", "Past the Edge".
- "Sonic Ladder" (heard in the crypts) by malachif2740
- "Global Equator" by lobozack (`public/assets/music/village.mp3`; the first village theme, kept but no longer played)

## Sound effects and ambience (CC0)

Cut and layered by `tools/audio/` from recordings published on OpenGameArt.org under CC0, with thanks to: Aharabada, Aj_, Amarikah, AntumDeluge, aquinn, ArcadeParty, artisticdude, bart, bonebrah, CaveboyTup, Colodical, congusbongus, Cough-E, Darsycho, EmoPreben, EZduzziteh, HaelDB, IgnasD, iletzy, isaiah658, JaggedStone, jordan4ibanez, Joth, Kenney, kheetor, Kresiek The Furry, Luke.RUSTLTD, Musheran, NenadSimic, Ogrebane, Oiboo, OwlishMedia, PagDev, pauliuw, PWL, qubodup, railkill, RandomMind, Rango Mango, rubberduck, saturn91, Some Weirdo, Someoneman, Spring Spring, StarNinjas, syncopika, techiew, thebardofblasphemy, themightyglider, Thimras, Tim Rockk, TinyWorlds, trazzz123, Vehicle, VishwaJai, Will Forster, William Hector, Wolfgang_, WuxiaScrub, Ylmir, Zane Little Music. Each author's packs are listed in `public/assets/audio/LICENSE.txt`.

## Stylised characters (CC0)

- Character skeletons: Quaternius, [Modular Character Outfits – Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html), reduced to their rigs by `tools/strip-rigs.mjs`. Bodies and clothes are sculpted in code (`src/npc/sculpt.ts`).
- NPC idle, talk, walk and sit clips: Quaternius [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), via the Drawcall Market mirror.

## Wild beasts (CC0)

- Hostile wild beasts (the bases for the fox, boar, aurochs and wisp hound): Quaternius animated animals, CC0 1.0, via [Poly Pizza](https://poly.pizza/u/Quaternius).

## King’s Road materials and models (CC0)

- Poly Haven [CC0](https://polyhaven.com/license) geometry and textures, reduced and packed locally by `tools/prepare-road.mjs`
  - [Coastal Cliff 01](https://polyhaven.com/a/coastal_cliff_01), [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02), [Rock Face 01](https://polyhaven.com/a/rock_face_01), [Rock Face 02](https://polyhaven.com/a/rock_face_02), [Fern 02](https://polyhaven.com/a/fern_02), [Shrub 03](https://polyhaven.com/a/shrub_03)
  - [Gravel Road](https://polyhaven.com/a/gravel_road), [Stony Dirt Path](https://polyhaven.com/a/stony_dirt_path), [Rough Linen](https://polyhaven.com/a/rough_linen), [Rustic Stone Wall 02](https://polyhaven.com/a/rustic_stone_wall_02), [Mossy Stone Wall](https://polyhaven.com/a/mossy_stone_wall), [Rock Face 04](https://polyhaven.com/a/rock_face_04)

## The adventurer and the wolf

- The main character (`public/assets/characters/adventurer.glb`) and the wolf (`public/assets/creatures/wolf.glb`) are models supplied by the project's owner. Their surfaces and textures are used as they came; `tools/rig-hero/` and `tools/rig-wolf/` added the skeletons, seams and distance copies, and `tools/thin-bodies.mjs` the lighter bodies seen in play (`adventurer-full.glb` is the main character as made).
