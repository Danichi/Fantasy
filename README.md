# Fantasy RPG: combat and movement foundation

A third-person, Souls-like fantasy action game that runs in the browser. It is
built with three.js for rendering and Rapier for physics.

**Between questlines.** The first cast of townsfolk, the first questline and the
peaceful animals (livestock, pets, wildlife, horses) have been removed so they can
be rebuilt. Until then towns are empty, there is nothing to ride, nobody teaches
classes, and the ways a quest used to unlock are open to everyone. Raids, road
encounters, road events, caravans and festivals are kept but switched off; turn
each one back on in `src/world/parked.ts`. The old code is in git history, just
before the commits that removed it (`git log -- src/npc/npcManager.ts` and
`git log -- src/world/fauna.ts`).

## Run it

```
npm install
npm run dev          # http://localhost:5190
```

Click the title screen to lock the mouse. Press **Esc** to release it and
pause.

URL options:
- `?quality=verylow|low|balanced|medium|high`: graphics preset for this visit. The game's own Settings, Graphics page has these and every single option (docs/design/graphics.md).
- `?debug`: exposes `window.__game` for poking at the game from the console.
- `?test`: no title screen, no slime spawner, and it never pauses. The tests use this.

## Controls

| Key | Action |
|---|---|
| WASD | Move |
| Mouse | Look (wheel zooms) |
| Shift | Sprint (uses stamina) |
| Space | Roll the way you are pushing, locked on or not. Standing still: a backstep. You can't be hit for the first part of a roll. |
| Left mouse | Light attack, which chains into a 3-hit combo. |
| Right mouse | Block with a shield. With two swords, it's an off-hand attack instead. |
| F | Parry. Catch a blow as it lands, then left click for a critical hit. |
| R | Heavy attack; hold to charge. Straight after a block it is a guard counter. |
| T | Use the equipped technique or spell. |
| U | Library of everything you have learned; equip one on T. |
| C | Jump; hold while falling to open the glider. A/D steer, S brakes; release C to fold. |
| E near rock | Grip a climbable face. W/S climb, A/D traverse; C pushes off, Space drops. At a ledge, W/C pulls up. |
| E at a brass ring | Grapple to a marked anchor when carrying a grappling hook. Space releases the rope. |
| 1–4 / 1–6 | Use quick items or favorite moves, according to the selected bar. |
| I | Inventory and equipment. Click to equip, shift-click for off hand, drag items onto the hotbar. |
| K | Skills: spend XP on combat classes, magic classes and callings, open their skill trees, and spend attribute points. |
| Tab | Switch the bar between quick items (1–4) and favorites (1–6) |
| Q / middle mouse | Lock on |
| E | Interact: enter the crypt, open chests, unlock gates, take stairs |
| M | In the dungeon: open the map to draw walls, floor, icons and notes |
| H | Controls |

## Characters and animation

The hero and every other person are sculpted in code (`src/npc/sculpt.ts`) on
one of four bare 65-bone rigs (`src/npc/charBuilder.ts`, made by
`tools/strip-rigs.mjs`), and play motion-captured Mixamo clips retargeted onto
them. `public/assets/character/character.glb` holds the Mixamo rest pose the
clips were recorded on, and the skeleton the undead and orcs wear. To add or
replace clips, follow **`tools/mixamo-checklist.md`** and run
`npm run import:mixamo`.

## Port Aurelle: the bright harbour

Port Aurelle stands on a green headland about 4.25 km from Elder Glen. Follow
the King's Road to the sea, then the coast road up the shore to Kingsgate. The
city has eight districts: the Grand Exchange, the Academy on its terrace, the
old sea castle, the Bonded Pier and its tall ships, a fishing basin with taverns
along the quay, and the Aurelle Light at the end of the breakwater among them.
Eighteen discoveries, daily work, fishing auctions and a room with storage at
the Salty Anchor give you reasons to return. The Iron Kettle takes you north to
Kettle Cove from the pier. Road and monster tiers rise beyond Elder Glen.

Existing saves keep their progress. A hero saved in the old city wakes at the
matching place in the new one, and berthed ships keep their cargo and get new
berths. To look around the city by itself, run the dev server and open
`/aurelle.html` (keys 1 to 5 jump to the five reference views).

See [the Port Aurelle guide](docs/design/port-aurelle.md) for districts,
activities, progression and implementation details.

## Field discoveries and wartime encounters

Twenty-eight new field stops add clue trails, lookouts, civilian relief, disputed
checkpoints, convoy fights and Dark rifts across the playable regions. Use **E**
at their props and camps, and **J → Field Notes** to reread clues and outcomes.
Supplies, evidence, payment and combat provide
different responses; helping a route modestly changes later road traffic.
Cresha and the other mortal governments retain their own interests, and the
Dark’s breaches remain separate from their wars. See the
[field stories guide](docs/design/field-stories.md).

## The Verdant Elves’ forest

Take Greenwood Road north from Elder Glen to the marker stone. The forest includes Thornwick, hidden Silverbough, the World Tree’s
walkable canopy city, the Ancient Forest, Temple of Starfall and Moonlight Glade.
It has Lost Woods paths, a spirit-fox trail, root harps, night gathering and two
bosses (also available in the combat sandbox).

Follow the lanterns, or take a trail guide's lantern at the marker for a day
(80 gold) to see the hidden paths. Discovered refuge
waystones provide return travel, rest and a way to wait until moonrise. The
[forest guide](docs/design/verdant-elves.md#playing-the-forest) explains progression.

## The island expeditions

Explore all 43 islands across the Azure, Emerald, Shattered and Sunken
archipelagos: shore landings, inland trails, outposts, pirate camps, sanctuary
puzzles and underwater finds, with four regional bosses, new crafted keepsakes
and level 24–41 encounters. See the
[island expedition guide](docs/design/islands.md) for progression and details.

## The crypt (first dungeon)

The crypt entrance is under the Scar, a limestone cliff about 450 m north of the village. Take the north road, then fork left at the signpost. Three orc camps hold ground nearby: the Coombe Warcamp (with a chief, Vrask Halftusk), Gap Watch above Greenwood Road, and a small camp behind the Scar. None of them bars the road. A beaten camp stays empty for about eight minutes. Inside:
- **Upper Crypt:** a labyrinth with a locked portcullis. The key is in a chest somewhere on your side of the gate. Beyond the gate are the stairs down.
- **Lower Crypt:** Grukk, the Orc Warlord, waits in his hall. He wields a giant odachi (cleave, spinning sweep, three-hit combo, leaping slam, kick) and a war bow, and he's faster below half health.

You map the dungeon yourself: the minimap only shows where you are and which way you face. Press **M** to draw. Enemies drop XP and gold. XP is a currency: press **K** to invest it in your classes and callings, open each one's skill tree, and spend attribute points. Switch your active combat class at the Registrar's ledger in any guild hall. Progress, gear and your maps save to the browser automatically.

## The Gravewood (overworld graveyard)

South-west of Elder Glen, a dead, fog-bound wood: take the Logging Road west out of town and turn south at the "The Gravewood (danger)" signpost onto the Gravewood Trail. At its heart is a walled graveyard. The wood is about 380 m across, with black fen pools and the Grey Beck running through it.

- Walk through the gate and it slams shut. A wall of smoke rises around the graveyard, both maps fog over and you can't leave.
- About 20 seconds later the dead start clawing out of their graves: zombies and skeleton warriors, in three waves. A cold light heals you a little between waves.
- In the third wave the Stitched Abomination climbs out of the pit in the middle and roars. It fights like Grukk without the bow: cleaves, sweeps, combos, leaps and kicks.
- Die and you wake at the gate with everything reset; walk back in to try again.
- Win and a beam of light breaks out of the pit the abomination climbed from: the fog clears, the gate opens, flowers grow out of its body (which stays where it fell) and spread across the graveyard, and a stone pedestal carved with the Sunwheel rises out of the pit (it does nothing yet). The graveyard stays cleared, body and flowers included.

Code: `src/world/gravewood.ts` (the place and the trap), `src/enemies/undead.ts` (zombies and skeletons), `src/audio/sfx.ts` (synthesised roar, gate slam, rumbles, groans). Aimed at about level 2–4.

## Layout

```
src/
  main.ts              boot + fixed 60Hz loop, hit-stop, render interpolation
  core/                input (rebindable, buffered), events, math, quality presets
  render/renderer.ts   renderer, HDRI sky, sun shadows, dynamic resolution, optional bloom/SMAA
  physics/physics.ts   Rapier world, character controllers, collision groups
  world/               terrain (splat-blended PBR), grass, houses, palisade, props, dummies
  player/              character loader, rig layer (IK, grip frames), player controller, camera
  combat/              action timing data (hit/parry/i-frame windows), targets
  npc/                 the sculpted people: bodies, faces, clothes, the hero's look
  quests/              the quest log (guild contracts use it today)
  story/               champions, boss films, the Sunwheel network
  items/               item data, equipment/inventory, procedural sword/shield/armour models
  enemies/             slimes (jelly shader + AI) and spawner
  magic/spells.ts      Fireball, Healing Light, potion effects
  paths/               classes and callings: data, XP investing, attributes, tree points
  fx/particles.ts      pooled particles and jelly droplets
  ui/                  HUD, inventory, skills screen and skill trees, icons, overlays
tools/
  mixamo-checklist.md  what to download from Mixamo and how
  import-mixamo.mjs    FBX -> GLB, root-motion extraction, manifest
  fetch-polyhaven.mjs  download CC0 textures/models
  optimize-props.mjs   simplify Poly Haven photoscans to game budgets
  prep-models.mjs      shrink downloaded Sketchfab models (triangles, WebP textures)
  rig-orcs.mjs         skin static models (orcs, the abomination) onto the hero
                       skeleton, or rebind an already-rigged one (the zombie), so
                       they play the hero's mocap clips (run prep-models first)
  shot.mjs, poses.mjs  screenshot + pose contact-sheet helpers
tests/smoke.spec.ts    Playwright end-to-end checks
```

## Tests

```
npm run typecheck
npm test             # Playwright; starts Vite if it isn't running
```

## Assets and licences

- Surface textures are the hand-painted kit in `public/assets/textures/painted/` (generated with Higgsfield, made seamless by `tools/make-texture.mjs`; see `docs/art-bible/README.md`).
- HDRI and props come from Poly Haven (CC0).
- Characters: Quaternius character kits (CC0); animations from Mixamo.
- Swords, shields, armour, slimes, houses and trees are generated in code.

## Sailing and swimming

Every boat now has a sailing HUD. **W/S** set sail or rowing speed, **A/D** steer,
**E** boards or docks, and **P** opens ship orders, charts, coastal work, provisions
and control settings. Speed defaults to km/h; knots and detailed instruments are
optional. Ship orders offer the free Sea Legs course and short coastal jobs.

In water, **WASD** swims, **Shift** swims faster, **C** dives and **Space** rises.
Rest at the surface to recover stamina and breath. Use **E** at a boat or harbour
ladder to climb out. Larger ships have walkable captain’s cabins. Voyage saves
resume your helm, deck, boarding encounter or swim. See the
[seafaring rebuild](docs/design/seafaring-rework.md) for the full systems and checks.

## Combat Sandbox

Choose **Combat Sandbox** from the title or pause menu to open the Proving Grounds with
its own saved character. Every combat class is level 50; select a style and magic
school, bind moves, grant equipment, and configure stationary targets or attacking
opponents. **F6** opens the fight console, **F7** resets the fight, **F8** changes speed, and **F9** shows
combat hitboxes. Damage, DPS and perfect defence counters appear while practicing.

Sandbox equipment, progression and rules save separately from your adventure.
**Return to adventure** in the fight console resumes the adventure where you left it.
The **Boss roster** offers every implemented boss and rival champion, including naval
trials with a training ship (F2 swivel, F3 harpoon, F4 broadside). Search, choose a
practice mode, then **Spawn & fight**.
See [Sandbox combat lab](docs/design/sandbox.md) for controls and save details.


## Combat feel and practice

Enemy attack preparation stays visible through animation and effects. Floating
attack-name and defense-hint cards have been removed. A committed humanoid swing stops turning toward you;
step out of its line, then punish the recovery. Crossbow enemies visibly prepare
their shots. Light attacks allow controlled positioning steps and recover into
movement; heavy strikes retain their commitment. Sword attacks advance further,
and long weapons keep their actual swept reach.

In Sandbox, **Reference duel · real costs** starts a repeatable sword duel with
normal resource costs and damage enabled. **Read the tell** offers uninterrupted
practice. Choose one enemy attack or a repeated cut/held-strike/lunge sequence,
turn attack footprints on or off, and use **F8** to cycle 100%, 50% and 25% speed.
Moving targets help compare weapon spacing. Practice damage counts each resolved
combat strike once. See [combat](docs/design/combat.md).

Terrain now has denser grass tufts, woodland pockets, mountain pines, and streamed boulder clusters and rock fins. Steep faces slow uphill travel and slide above the walking limit; use trails and genuine ledges to gain height.

Terrain authoring, traversal controls, regional changes and streaming details: [World terrain overhaul](docs/design/terrain-overhaul.md).

How combat works, and where its numbers are: [Combat](docs/design/combat.md). What techniques do and how they move: [the skills rework](docs/design/skill-rework.md).
