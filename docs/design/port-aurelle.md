# Port Aurelle: the bright harbour

Port Aurelle is Cresha’s great maritime city: cream stone and blue slate on a steep green headland, the Academy and a sea castle above the roofs, and a long pier and breakwater sheltering the harbour below. Revision 3 rebuilt it from five reference paintings on a new site about 4.25 km from Elder Glen (1.5 km further than before). Character IDs, Academy ranks, Quiet Hands obligations, sea quests, guild progression and save slots carry over.

## Where it is

The King’s Road runs 2.7 km from Elder Glen to the sea. The coast road continues from there for 2.1 km along the shore, over the brow and down to Kingsgate, about 4.8 km in all. The old site is shore and shallow water again. On the painted map the city is at pixel (895.7, 363.9).

## The plan

`src/world/portCity.ts` is the source of truth. It is worker-safe and holds the ground heights, shoreline, street graph, districts, berths, harbour ladders and the `AURELLE` table of named places. Construction, quests, festivals, residents, terrain and sailing read their positions from it.

City coordinates are metres from the Exchange: `u` east, `v` south. `at(u, v)` gives world metres and `toLocal(x, z)` goes back. `src/world/port/limits.ts` answers whether a point is city ground, so wild trees, ore, herbs and beasts keep out of the streets but still grow on the hills around them.

| District | What stands there |
| --- | --- |
| Kingsgate | The twin-towered gate, the Sea View road above it, coaches and stables. |
| The Grand Exchange | The merchants’ colonnade, the Lady, the lion fountain, the market and the Guild hall. |
| Academy Heights | The three schools on their terrace, the parade ground, library, dormitory and oath wall. |
| Castle Aurelle | The old sea castle on its green hill, with the headland path behind it. |
| The Bonded Pier | Warehouses, cranes, the tall ships’ berths and the Iron Kettle’s berth. The breakwater leads on to the Aurelle Light. |
| Netters’ Basin | Wisteria Quay, the taverns, the three-arched bridge, the fish market and the hire boats. |
| Forgewater | The foundry, dry dock, ropewalk and sail loft. |
| Lantern Ward | Lodging courts, the Drowned Lantern and the old service passages. |

There are four berths along the pier’s sheltered side for owned ships, and a separate one in the basin for hire boats. Larger fleets lie at spaced moorings beyond the breakwater; migration uses the same allocation.

The old customs vault, Quiet Landing and flooded cistern share the undercity. The red-hand trapdoor still follows the existing Quiet Hands quest. The old customs and pump-house doors provide additional entrances. The lighthouse has a separate two-level signal interior, machinery well and walkable gallery.

## Indoors

Every door in the city opens on a room planned for it, with its own light (how it works: [graphics.md](graphics.md)). The rooms are in `src/world/rooms/aurelle.ts`, the Guild in `guild.ts`, the undercity in `under.ts`.

| Room | What it is about |
|---|---|
| Merchants’ Exchange | The grand room: tall windows, waxed parquet, an aisle of columns, the ship model at the door |
| Academy Library | A vaulted hall of books, Mell's desk before the great window |
| Salty Anchor, Netmaker's Arms | Bar, casks and hearth under a beamed ceiling, tables in the window light |
| Drowned Lantern | The same below the street: brick vault, wet flags, green lamps |
| Netters' Communal Kitchen | Two long tables and one fire |
| Aurelle Light | The lens on its stone pier, the gallery round it, the clockwork below |
| Undercity | The tunnel, the Quiet Hands' den, the canal landing, the cistern under its grate |
| Adventurer's Guild | Quest Wall, common room, and the gallery with the Hunt Map |
| Citadel, Assembly Hall, dormitory, Armoury | The Academy's working rooms |
| Customs House, Bonded Warehouse, Fish Market, Coach House, Expedition Office | The harbour's trades |
| Shipwrights, Foundry, Sail Loft | A hull on the stocks, the forge, a sail on the table |
| Apothecary, chandlers, rings, oysters | Shops, each with its own stock |
| Homes | Merchant, scholar, goldsmith, cloth, captain, keeper, court lodgings |

## The five views

Each view matches one reference painting. `PORT_VIEWS` in `src/world/port/yard.ts` holds the cameras.

1. The whole city and harbour from the brow above Kingsgate.
2. The Aurelle Light from the water.
3. The harbour from the Academy’s steps.
4. The Grand Exchange at street level.
5. Netters’ Basin and Wisteria Quay.

## Building it

`src/world/portAurelle.ts` assembles the city from one file per quarter in `src/world/port/build/`: `gate`, `exchange`, `academy`, `castle`, `harbour`, `lighthouse`, `basin`, `town`, `greenery` and `cliffs`. Each exports a function that takes the `PortYard` (`context.ts`), which collects doors, movers, fishing spots, landmarks and tree-free clearings. To add to a district, work in its quarter file and take positions from the plan.

- `mason.ts` is the building kit. It lays boxes, prisms, lathes, arches and roofs in a local frame, and merges everything into a few draws per block of the city.
- `parts.ts` is the pattern book: the windows, doors, stairs and other pieces the city repeats.
- `atlas.ts` draws the sheets for fittings, cloth and foliage in code.
- `coast.ts` (one folder up) shapes the coast road and the chalk cliffs across the bay.
- **One surface.** Everything solid is one material (`port/build/surface.ts`) over two texture arrays (`public/assets/port/surfaces.ktx2` and `relief.ktx2`, eleven scans, built by `tools/port-surfaces.mjs`), so a 128 m block is one draw. The shader lays the weather on: rain streaks, grime where little sky is seen, moss out of the joints and on north faces, chipped plaster over rubble, wheel lines and puddles in the streets, weed, slime and salt at the tide line.
- **Baked light.** `public/assets/port/light.bin` holds, for every half metre or so of the city: how much open sky it sees, the sunlight the stone around throws back in the morning and in the evening, and the light of lamps and windows after dark. The sun itself stays live. **After changing anything a quarter is built from, run `node tools/bake-port.mjs`** (a few minutes, no browser). A quarter that no longer fits its page logs a warning and is lit plainly until then.
- **Pieces drop out with distance** by themselves: anything thin (`Mason.fine`) and whatever is laid inside `m.small(metres, ...)`.
- **Paving** is the city's own (`port/build/paving.ts`), laid on the terrain's triangles; trees are the country's species (`port/build/grove.ts`); rooms behind shop windows and arches are worked out in the shader (`portRoom`).
- **Walls differ by house.** `house()` picks its walls from `masonry` (squared stone, rubble, limewashed rubble, plaster) and the size of its stones; `town.ts` gives each quarter its own mixture: limewash by the water and in the low lanes, stone up the hill, rubble by the forges.
- **Crags** (`cliffs.ts`) lay rock over the hill wherever it is too steep for turf. The paving stands level behind the quay walls, where the ground itself dips.
- Each quarter's trade (drying fish and gutting benches in Netters' Basin, sealed bales and the tallyman on the Bonded Pier, straw and troughs at Kingsgate, anvils and coal in Forgewater, lamps and candles in Lantern Ward, books and glasses on the hill) is in `port/build/trades.ts`.
- Goods, carts, washing, flags and lamps for the streets are in `port/build/wares.ts`; `port/build/dressing.ts` sets them out along kerbs, quays and the Exchange square, clear of doors, quest places, gangways and ladders.

### The building yard

`/aurelle.html` on the dev server shows the city alone, with a free camera. Keys 1 to 5 jump to the reference views, WASD and QE fly, and dragging looks around.

| Option | Effect |
| --- | --- |
| `?view=1..5` | Start at a reference view. |
| `?only=academy,town` | Build only those quarters. |
| `?hour=15` | Time of day. |
| `?still` | Do not run the frame loop, for screenshots at full quality. |
| `?nopost` | With `still`, turn post-processing off. |

## False Lights

Six linked quests introduce a self-contained harbour investigation alongside the existing main story:

1. **An Empty Berth:** inspect the Brightwater’s mooring, listen to Nell and report to Mira.
2. **Marks on the Cargo:** obtain an official customs copy or the warehouse’s rear tally; compare the cargo marks.
3. **What the Water Keeps:** recover the oilskin log from the nearby wreck and compare Edda’s signals.
4. **A Favour Below:** recover the guarded vault ledger or bargain with Sallow; pay gold or settle an existing obligation.
5. **The Harbour’s Witnesses:** secure testimony and choose Academy protection, Quiet Hands access, or public exposure.
6. **The Night of False Lights:** begin the night operation, defeat Captain Serrat, climb to the lighthouse gallery and restore the signal, sound the rescue bell, and decide the warehouse’s future.

Academy protection removes the signal captain’s accompanying guard. Quiet Hands support opens a maintenance approach. Choices and collected evidence are quest flags, while the restored light, returned crew and memorial follow persistent world state. The confiscated warehouse’s charter records the chosen community use. Barrow offers the rescuer’s gold pennant after the story.

## People and local work

Six additional stories:

- **A Bowl for Every Boat:** supply grain and prepare communal supper. The kitchen offers a daily restorative meal.
- **The Crooked Frame:** inspect the dry dock and test the fastening. Tessa opens her workbench.
- **The Anchor Holds:** follow an arrival slate to Bess’s old navigator. He returns to the tavern and Bess reduces the room price.
- **A Better Debt:** after the existing Aldric story, help him begin honest work in Netters’ Basin. His morning schedule changes.
- **Proof Against the North:** test the expedition’s lantern, rope and supplies. Supply chests appear and Bruni awards a lantern.
- **The Favour Comes Due:** if the player owes Sallow, recover a customs copy and choose how to settle that obligation.

Registered residents retain day/night schedules, with work, market, kitchen and tavern destinations spread across districts. Harbour arrivals and departures follow the clock; nearby moving dockworkers carry cargo. The bell marks morning, noon and evening. Harbour Week adds waterfront pennants alongside the existing festival, fish competition and regatta systems.

Repeatable local activities are a morning fish auction, daytime hoist work, afternoon senior-cadet exhibition and evening tavern music. Purchases, paid work, exhibition entry and communal meals have saved daily limits. Existing fishing, trade contracts, ships, crews, crafting and regatta progression remain available.

Eighteen authored discoveries award one-time XP and modest gold. They include ship traditions, reused foundations, shared courtyards, local memorials and details connecting households to the sea.

## A room at the Anchor

Bess rents the player a permanent local room for 120 gold, reduced to 75 after helping her navigator. The room has a bed, chart table, letters and a chest holding forty inventory stacks. Equipment quality and runes survive storage and saves. Equipped items, attuned spells and items on the action bars cannot be deposited. Letters respond to completed harbour stories. Sleeping restores health, mana, stamina and armour.

## Combat progression

Encounter strength is authored by location and rank, rather than tracking the player’s current gear.

| Encounter | Level | HP | Base damage |
|---|---:|---:|---:|
| First ladder cadet | 14 | 1,800 | 62 |
| Wren | 15 | 2,100 | 68 |
| Dorian, ladder | 17 | 2,600 | 78 |
| Lyra | 20 | 3,400 | 92 |
| Sable | 22 | 4,100 | 108 |
| Hadrik | 25 | 5,000 | 128 |
| Marrow | 28 | 6,400 | 148 |
| Entrance trial | 16 | 2,800 | 78 |
| Rival quest | 15 | 2,400 | 72 |
| Vault guard | 16 | 1,600 | 65 |
| Signal captain | 23 | 4,800 | 98 |

Gale partners use mobile skirmishing, Boundary partners use heavier defence and retaliation, and Cross partners press close openings. Academy duels remain non-lethal. Explicit non-boss classification keeps their posture rules appropriate despite higher HP.

Practical lessons teach dodge-and-counter, perfect parries and guard counters against a real practice partner. First Lessons requires completion of one chosen school’s practical alongside the instructor introductions. Earlier mastery counts, and completed older saves keep their progress. Completion is recorded once, with repeat practice available. Leaving the ring or starting a duel ends the practical and clears its damage floor.

Eastward road tiers rise from the introductory Glen encounters to level 14 approaches and level 18 port-country encounters. Creature health now grows quadratically with level; wild-danger scaling is steeper too. Instanced dungeons use authored tiers rather than deriving strength from their remote world coordinates. Port cistern rats and their matron are substantially stronger than farm pests.

## Save compatibility and lifecycle

`port/migration.ts` runs once for saves predating layout revision 3, whichever earlier revision they come from. A hero saved in the old city wakes at the matching place in the new one: the Salty Anchor for the Salty Anchor, the Academy for the Academy. Ships berthed in the old harbour, or anchored where it has silted up, get new berths with their cargo and upgrades. A hero saved aboard one of them steps ashore beside it. Voyages, other regions, character progression, quest IDs and obligations keep their data.

PortLife owns event subscriptions, temporary combatants, practical lessons and interior additions. Temporary actors are cleared on exit/reset; state-dependent scenery is reconstructed from quests and flags. PortKit owns its procedural scenery and colliders.

## Validation

The rebuild has dedicated Playwright coverage for its structure, harbour depths, complete investigation, guarded and negotiated evidence routes, non-lethal combat tiers, public walking routes, practical mastery, daily reward limits, quality-preserving storage and legacy migration. Existing Academy, port and interior tests also exercise the retained progression.

Run with the normal bundled Playwright browser, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed Chromium executable. GPU-less runs use `PW_SWIFTSHADER=1`.

## Verification of the revision 2 story and activity work

These results predate the move to the new site.

- `npm run build`: passed, including TypeScript and the production Vite build.
- Port/Academy coverage: 19 scenarios passed in the complete run. The two failing cases (lighthouse stairs and the old trial test's wall-clock timing) pass after correction. An additional migration test confirms a hero leaves a moved berth safely while a hired boat on a voyage keeps its position. All 15 dedicated rebuild cases have passing results across that run and the focused reruns.
- The broader eight-file run passed 44 of 54 scenarios, including the combat balance, creatures, rebuilt dungeons, interiors, fishing, ship purchase/refit and save/reload checks. Dummy-hit and sailing scenarios still report failures in the software-rendered browser. Five of seven selected failures also reproduced on main at `c5c84b1`; a further ship-combat rerun fails the grapeshot crew assertion, and its cause remains unresolved. These failures remain visible in the validation record.
- Unpacked Linux and Windows desktop folders package successfully. Windows packaging uses the verified Electron distribution with executable metadata editing and signing disabled; native Windows execution and installer signing were not tested.
- City and lighthouse screenshots were captured at 1440×900 with the Low visual preset and shadows enabled. The final capture reports no JavaScript page errors.

## Screenshots of revision 2

These show the city on its old site. The new city is best seen in the building yard.

![Port Aurelle overview](port-aurelle/overview.png)

![Grand Exchange](port-aurelle/exchange.png)

![Great Quays](port-aurelle/quays.png)

![Academy approach](port-aurelle/academy.png)

![Lantern Ward](port-aurelle/lantern.png)

![The lighthouse stairs and gallery](port-aurelle/lighthouse.png)
