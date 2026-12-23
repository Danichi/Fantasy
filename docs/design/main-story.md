# The main story: The Fifth Summon

> **Removed for now.** The questline described here was taken out ahead of the quest and NPC
> rework. This file is kept as a record of the old design; the code is in git
> history (`git log -- src/story/act1.ts`).

This file describes what is built. Where the story goes next, and the rules it
follows, are in [story-guide.md](story-guide.md).

Built 2026-10-29 from the lore brief in `lore-dark-dimension.md`. Code in
`src/story/`; the chain in `src/quests/mainQuest.ts`; tests in
`tests/story.spec.ts`.

## The world's secret

The **Hollow King** has ruled the Dark for thousands of years, and he is
dying. Whoever takes his chair rules the Dark. Seven great powers want it:

| Power | Who | Where it summons (and trains) its champions | Marks its champions carry |
|---|---|---|---|
| **The Dawn** | Cresha's own god; the Sunwheel is its mark | nowhere: the weakest of the seven, it drops them wherever it can reach, untaught | the Sunwheel, warm hands |
| **The Dragon God** | Ashfang, worshipped in Valoria | the Ember Temples of Valoria | ember eyes, a coiled flame |
| **The Dragon King** | Veyrmos, a living dragon in the north | the Deep Mountains | a crowned claw, slit pupils in bright light, never their back to a door |
| **The Verdant Mother** | the elves' goddess | the heart of the elven woods | a ring of thorns; they don't age |
| **The Iron Below** | the buried god of the oldest dwarf-holds | the sunken forges under the holds | black iron, cold to the touch; an anvil with an eye |
| **The Demon Lord** | ruler of the Deep Continent | the Deep Continent, where he trains them himself | a brand of black flame; shadows that fall the wrong way |
| **The Drowned Queen** | she rules the trenches under the open sea | the trenches; some come up years later, some never | salt that never dries; sea-glass eyes |

**The Accord.** Eighty years ago the seven swore never to fight each other
directly. Instead each may summon **one champion every twenty years**. Each
summoning is an **age**. Every age the Game thins, but the ones who live keep
their patron's favour and grow:

| Age | When | Summoned | Still walk | What a champion of it is like |
|---|---|---|---|---|
| First | 80 years ago | 7 | 2 | terrifying: fed by a god for eighty years (60,000 hp, no stagger, steps through the air behind you; the world bleeds red at the edges near them) |
| Second | 60 years ago | 7 | 3 | extraordinary: calls shades out of the ground, unblockable surges (9,500 hp) |
| Third | 40 years ago | 7 | 4 | a legend: bursts of the Dark around them (3,800 hp) |
| Fourth | 20 years ago | 7 | 5 (4 after the Feast) | a veteran in their prime: closes any gap in a heartbeat (1,500 hp) |
| Fifth | this year | 7 | 7 | a peer (480 hp) |

You are **the Dawn's champion of the Fifth Age**. Its first four are dead.

**Your own year comes later.** The other six Fifth Age champions were summoned
the same night as you, and their masters carried them home to train them. You
are warned about them (the Dawn at the waystone and after Mell's index, Varro at the Feast,
Dorian) but you don't meet one for a long while. The ones out in the world with
you are the older ages.

**The Game is a secret.** Everyone knows the great powers by name, and some
champions are famous as heroes and legends (the Temple's four lost knights,
Legate Varro). Nobody knows the Game: the chair, the Accord, how it is counted.
Only the Dawn tells you, in cutscenes: the chair at the standing stones (Act I),
the Accord and the count right after Mell's index (Act II). Orren, Mell, Mad
Pell and Dorian only know pieces. Other champions know, and don't explain.

**The census.** Once the Dawn has explained the Accord, the Powers & Champions page
shows every age: how many still walk, whom you know, and a "?" for each one you
don't. Champions you see die are counted out (`StoryState.slay`).

## The champions (src/story/champions.ts)

- **Ser Malric Dane, the Wheelbreaker** (Fourth, Iron Below): your rival. Summoned the same night as the Dawn's fourth, and broke him. Paid Grukk to dig up a Sunwheel spoke.
- **Hesk the Quiet** (Fourth, Iron Below, hidden): the Chancellor's guest; the assassin at the Feast.
- **Master Veyr** (Third, Dragon King, hidden): the old duelist of Elder Glen. Your classmate **Dorian Vale** is not a champion: he is *claw-sworn*, a mortal in the Dragon King's pay, and writes to Veyr every week. Naming Veyr's patron is part of Act II.
- **Legate Cassius Varro, the Ember Legate** (Second, Dragon God): Valoria's envoy. Burns an assassin to ash with one hand.
- **Ysra the Undying** (First, Verdant Mother): knew the Dawn's first champion.
- **The Wheel-Shield** (First, patron unknown): a backwards Sunwheel on his shield. He has killed the Dawn's champion in every age.
- The Dawn's dead: **Elin** (First; the lost champion's camps and grave), **Ser Oswald Marr** (Second; tomb under Hollow Ridge, where Ingrid's party died), **Ser Hallam** (Third; Harrow Ford, where young Corvin took his name), **Ser Tobin Reyes** (Fourth; the Rust Knight).

Hidden allegiances: clues to a hidden champion's patron are found through the
story; with two clues you can name their patron on the **Powers & Champions**
page (the People page, P).

## Story tools (src/story/)

- `scene.ts`: the director. Scenes are async scripts: camera moves, letterbox,
  subtitles, story actors (built characters that walk and animate), fades,
  the Dark mirror, choices. Esc skips; tests run scenes in fast mode
  (`director.autoChoice` answers choices).
- `ui.ts` + `story.css`: letterbox, subtitles, chapter cards, the patron's gold
  whisper, the champion card (by age), the dread vignette.
- `story.ts`: the hub. Champions, the Dark's shades, allies (watchmen who
  follow you and fight what fights you), the boss bar, the Dark mirror
  (`DARK` uniform in `render/post.ts`), rites at wheels, things to say to NPCs.
- `state.ts`: flags, "The Story So Far" (top of the Journal), champions met,
  clues, names; saved as `WorldSave.story`.
- `sunwheel.ts`: the Sunwheel network.

## The Sunwheel network (now working)

Every Sunwheel is one wheel: the waystones, the twelve Sunwheel stones (they
attune when read), the standing stones above Elder Glen, the Dawn's shrine on
the Crown Road, the Barrow of the Old Kings, Harrow Ford, the Temple of the
Dawn, and the Gravewood pedestal once the curse is broken. Touch one to attune
it. Once the wheel wakes (Act I chapter 2, or Magus Orren's old quest for old
saves) any wheel carries you to any attuned wheel, you can rest by one (full
health; you wake there if you fall), and the story's rites are done at them.
Attuned wheels show on the world map.

## The chapters

**Act I, The Fifth Summon (Elder Glen)**
1. *The Fall* (`mq-fall`): a new game opens at night in the wheat: the card, the voice ("Five."), a rift, shades; Kaela and Brannoc come over the wall as allies; morning, Maud.
2. *A Stranger in Elder Glen*: help any two of the Glen's troubles (its side quests count), Maud, Orren, then the waystone at the east gate: the voice speaks, and the wheel wakes.
3. *Lights on the Hill*: the Glen Wardens climb with you and hold the crypt door; Grukk; coming up, **Malric** waits. A choice (defy / ask about the fourth / yield), then a fight you can't come close to winning. He takes almost nothing from your blows (6%, no flinching) and throws the Iron Below's magic at you (`story/malricMagic.ts`): gravity lifts you 5 m into the air and slams you down, black iron vines burst from the ground and hold you while he closes in, a well of weight drags you to his feet, and a line of iron spikes runs out of the ground at you. After six spells, or when you're nearly beaten, he stops: twenty years ahead of you, and he wants you to know it.
4. *The Dead Wood*: a rite at the standing stones shows you the Dark; break the curse; witness the Gravewood echo through the pedestal and hear the Hollow King. This scripted six-shade encounter retains its local mirror (`world/darkRealm.ts`). The Dawn also opens a separate, fully streamed journey from every accessible Sunwheel: ancient terrain, petrified forests, monumental battle scars, tether progression and emergence through other wheels. See [The explorable Dark](explorable-dark.md) for travel, survival and save rules. The echo’s old local boundary does not restrict these journeys.
5. *The Night of Bells*: a scripted gloam siege; who fights beside you depends on your reputation; Malric comes and you drive him off.

**Act II, The Academy and the Crown**
- *The Archivist's Index* (`mq-archive`): Mell's four names, twenty years apart (the Temple sings of them as the Dawn's knights). Then, in a cutscene, the Dawn tells you what no one else knows: the Accord, and how the Game is counted (the census opens).
- *The Claw-Sworn* (`mq-dorian`): Dorian fights in Veyr's school (the rival bout) and sends a letter sealed with a crowned claw to Elder Glen at noon. Name Veyr's patron, confront Dorian (friend or rival); he tells you the Dragon King's own Fifth is in the Deep Mountains.
- The existing Academy chapters, the Crown's Summons and the Oldest Prayer.
- *The Missing Gold* (`mq-ledger`): Twig, the Chancellor (persuade, threaten or wait), the ledger.
- *The Feast of the Dawn* (`mq-feast`): Legate Varro (Second Age); Hesk strikes. Shield the King (Varro burns her) or chase her (fight her).
- *The Wheelbreaker* (`mq-wheelbreaker`): Malric at dawn on the Plaza of Crowns; beat him and he throws you the black iron box.

**Act III, part one: The Four Who Came Before**
- *The Four Who Came Before* (`mq-four`): Elin's grave, Oswald's tomb (Ingrid, Hollow Ridge), Harrow Ford (Corvin, the cairn's rite), the Rust Knight (Tobin). A spoke from each.
- *The Turning of the Wheel* (`mq-turning`): five spokes in the standing stones; the Wheel-Shield comes through the Dark. You can't win; you last until Ysra the Undying steps in.

**Next:** see [the story guide](story-guide.md): the canon (who the Dawn
really is), the rules for writing the story, the threads that join the
regions, and Acts III to VI.

## How chapters hand on

- **Every chapter ends in a conversation.** Where one ended on a scene or a trigger, a last stage sends you back:
  - after the Sunwheel wakes, back to Magus Orren;
  - after the index, and after Dorian, back to Archivist Mell;
  - after the Feast, and after the duel, back to the King.
- **The closing words point onward.** Orren sends you to Maud about the crypt lights. The King hands you Malric's letter, then sends you to Master Quill.
- **No chapter starts behind your back.** The next one is put to you by its giver. When you report to the person who also has the next chapter, their offer follows straight on in the same conversation ("What now?").
- **A chapter only starts by itself when nobody could offer it:** there is no offer text (the Outcast Sands chain, the Turning of the Wheel).
- **Between chapters,** `QuestLog.leads()` names who has the next one. The tracker shows "MAIN QUEST · NEXT: speak with ...", and the compass, waypoint and map point to them while you're not tracking anything else.
- **Order fixes:** the Road to Port Aurelle waits for the Night of Bells, and the Entrance Trial waits for the Road.

## Falling in a story fight

If you die in a story fight, the story's fighters leave and that beat resets:
it plays again when you come back (the opening replays in the wheat, the
crypt door, the mirror, Hesk in the forecourt, the duel on the plaza, the
turning at the ring; at the Night of Bells Malric comes again later). The
two fights you can't win (Malric at the crypt, the Wheel-Shield) can't kill
you: they end in their scenes. (`Story.playerFell`, `Story.lesson`.)

## Old saves

`migrateMainQuest` (story/wiring.ts): old chapters in progress map to the
nearest new stage; chapters an old story has passed count as done; the wheel
is awake for anyone past A Stranger in Elder Glen.

## Plain words

The Dawn's voice explains the setup in the prologue in plain terms: it is the
Dawn, the light that keeps the world safe from the Dark; the Dark is a second
world under this one, ruled by the dying Hollow King; seven powers want his
throne, and every twenty years each brings one champion from another world (an
"age"); the Dawn's four champions so far are dead, and you are its fifth (the
"Fifth"). The wheel, the ring rite and the Academy archive repeat it as the
story goes on, each time in ordinary sentences.

Between chapters the next chapter is a main quest in the journal ("New", with
who to speak to and when they're about), on the tracker and on the compass,
even when it's someone other than the person who ended the last chapter.
