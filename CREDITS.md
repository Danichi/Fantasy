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
- Poly Haven [CC0](https://polyhaven.com/license) furniture, props and surfaces for Port Aurelle's rooms, reduced and packed by `tools/pack-rooms.mjs`: `ArmChair_01`, `Chandelier_03`, `GothicBed_01`, `GothicCabinet_01`, `GothicCommode_01`, `GreenChair_01`, `Rockingchair_01`, `WoodenChair_01`, `WoodenTable_01`, `WoodenTable_02`, `antique_ceramic_vase_01`, `antique_estoc`, `bench_vice_01`, `book_encyclopedia_set_01`, `brass_candleholders`, `brass_diya_lantern`, `brass_goblets`, `brass_pan_01`, `brass_pot_01`, `brass_pot_02`, `brass_vase_01`, `brass_vase_03`, `bronze_whale_statue`, `brown_leather`, `bull_head`, `cannon_01`, `carved_wooden_plate`, `castle_brick_02_red`, `ceramic_pot`, `ceramic_vase_02`, `ceramic_vase_04`, `chess_set`, `croissant`, `cross_pein_hammer`, `dining_table`, `dutch_ship_medium`, `fancy_picture_frame_01`, `fancy_picture_frame_02`, `fern_02`, `fish_knife`, `floor_tiles_06`, `food_apple_01`, `food_pears_asian_01`, `gothic_statue`, `hand_plane_no4`, `herringbone_parquet`, `horse_statue_01`, `kite_shield`, `lambis_shell`, `large_castle_door`, `large_floor_tiles_02`, `lion_head`, `mantel_clock_01`, `marble_bust_01`, `old_wooden_floor_02`, `ornate_medieval_mace`, `ornate_war_hammer`, `painted_plaster_wall`, `painted_wooden_bench`, `painted_wooden_cabinet`, `planter_pot_clay`, `potted_plant_01`, `quatrefoil_jacquard_fabric`, `rough_linen`, `round_wooden_table_01`, `seadogs_compass`, `slate_floor`, `spinning_wheel_01`, `standing_chalkboard_01`, `street_rat`, `treasure_chest`, `vintage_cabinet_01`, `vintage_grandfather_clock_01`, `vintage_wooden_drawer_01`, `wicker_basket_01`, `wicker_basket_02`, `wine_barrel_01`, `wood_cabinet_worn_long`, `wood_table_worn`, `wooden_axe`, `wooden_bowl_01`, `wooden_bowl_02`, `wooden_broom`, `wooden_bucket_01`, `wooden_bucket_02`, `wooden_candlestick`, `wooden_crate_01`, `wooden_crate_02`, `wooden_cutting_board`, `wooden_handle_saber`, `wooden_ladder`, `wooden_lantern_01`, `wooden_spoon`, `wooden_stool_01`, `wooden_stool_02`, `worn_plaster_wall`, `yellow_onion`.
