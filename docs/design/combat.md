# Combat

The fight is about reading a swing, rolling through it, and hitting back in the
opening it leaves. Everything you do commits you: a swing, a roll and a potion
all have to finish. There is no posture bar, no style meter and no layer of
combos to remember.

This replaces `combat-rework.md`, `combat-feel-rework.md`, `combat-flow.md` and
`combat-inputs.md`, which are kept only as a record.

## Controls

| Input | Move |
| --- | --- |
| LMB | Light attack. Press again as each cut finishes for the rest of the weapon's chain |
| R | Heavy attack. Hold to charge; it swings by itself when full |
| Shift + LMB | Running attack |
| LMB as a roll or backstep ends | Rolling attack |
| C, then LMB or R | Jump attack |
| Space | Roll the way you are pushing, locked on or not. Standing still: backstep |
| RMB | Block. R straight after a block is the guard counter |
| F | Parry |
| LMB on a kneeling, parried or turned enemy | Critical hit |
| T | The one equipped technique or spell. U opens the library to change it |
| 1-4 | Quick items. A potion is a drink: you walk, you cannot fight |

## The player (`src/player/`)

- `moves.ts` decides what a press becomes (`answer`), whether an enemy is open to
  a critical (`findCritical`) and how armour changes the roll (`weighRoll`).
- `player.ts` runs the action: root motion, facing, stamina, staggers.
- `strikes.ts` sweeps the blade each fixed step and lands blows and criticals.
- `defence.ts` answers a blow in order: rolled through, parried, blocked, taken.
- `armour.ts` turns armour into a damage cut (never more than 60%).

A press during a swing is remembered for 0.4 s and happens when the swing's
recovery begins. Moves are data in `src/combat/actions.ts` and each weapon
family's own table in `src/items/weapons/`. The rolling attack, guard counter
and criticals are built from the weapon's own cuts (`BUILT`), so every family
has them.

Stamina does not come back during a swing or a roll. A full bar at the start of
the game is about seven rolls; levels and Endurance add up to 90 more, on a
curve, so it never stops mattering.

Rolls by armour weight: light goes furthest, medium is the standard (safe for
the first 0.43 s), heavy is short, slow, dearer and safe for less time.

Your own poise comes from armour and wears down as you are hit. While it lasts
you swing through light blows, most of all during a heavy. When it goes you
stagger; a very heavy blow or a grab puts you on the floor.

## Stance: how enemies stagger (`src/combat/core.ts`)

Every enemy has one hidden number, its stance. Every blow wears it down: light
attacks a little, heavies, charged heavies and jump attacks the most. Left
alone for a while it comes back.

- **Small enemies** flinch when it runs out, and it starts again. The third
  flinch in a row is the last for two seconds: they swing back through your
  blows, so nobody can be held in place by swinging forever.
- **Big enemies and bosses** drop to a knee for a few seconds. One critical hit
  spends the opening.
- A **parry** opens a small enemy to a riposte. On a big one it takes a large
  bite out of its stance instead.
- A **backstab** needs an ordinary person with their back to you.

The lock-on mark brightens while the locked enemy is open.

## Enemies (`src/combat/ai.ts`)

A swing is a slow raise, a short committed beat where the enemy no longer turns,
the blow, and a recovery you can punish. Some raises are held longer, to catch a
roll made too early. Nothing flashes a colour: the raise is the warning. Only
two enemies in a group swing at once.

Built this way so far: the swordsmen (`UAL_MOVES`), the orcs (`MOVESETS.orc`) and
Grukk. Undead, then beasts, then the other bosses follow. They already use
stance, criticals and the new player rules; what is left is the pace and shape
of their own attacks.

### Orcs

Slower to start than a swordsman and harder to stop. A chop from the shoulder
that may come back the other way; the same chop held too long; a running cleave
with a full turn behind it (from 3 to 5 m); a leap that can only be rolled; a
kick for shields; a chop out of a turning kick.

Every orc in the game is an `OrcMob` on this body: the crypt, the camps and raids
round the Scar, Gorrak's warcamp, road ambushes, Ulgra's blood-sworn, and the
war-bands of the wilds (`MARAUDER` in `wildSpecs.ts`, built in `roamers.ts`). A lone
scout stands above the Glen (`beastSpawner.ts`).

Every wolf likewise wears one body, the wolf model and its gait. Pack wolves
(`creatures/wolf`) have it built in; the wolves of the roads (`beast.ts`) and of
the wilds (`wildBeast.ts`, spec field `wolf`) put it on through
`enemies/wolfBody.ts`, which gives champions and blighted wolves coats of their own.

### Grukk (`src/enemies/orc.ts`, moves in `src/enemies/warMoves.ts`)

The first true boss: a swordsman who is not in a hurry. Between attacks he
circles at a walk, the sword on his shoulder when you are far and on guard when
you are near. His blade hits where it is drawn.

| Move | From | What it asks of you |
|---|---|---|
| Shoulder cut, rising backhand, three-cut string | start | Learn the raise. One cut may be answered by the next. |
| Held cut | start | The same raise, held: roll late. |
| Full-circle cut | start | His answer to someone behind him. Back off or roll through. |
| Guard breaker (kick) | start | His answer to a raised shield. |
| Leaping slam | start | The ground jumps where he lands. Cannot be blocked. |
| **The Still Blade** | start | He lowers, sword back, and goes dead still for a time that varies. Then six metres in one cut. Step aside after he commits, or parry it. |
| **War bow** | start | He plants the sword in the ground and takes the bow off his back: one arrow, two from 60%, three from 25%. |
| **Uprooting cut** | start | Reach him while he shoots and he tears the planted sword out through you. |
| Kick and split | 60% | Two beats: a turning kick, then a chop to the ground. |
| Iron grip | 60% | His open left hand. A grab: a raised shield does not help. |
| **Earthsplitter** | 60% | He buries the blade and the floor splits in a line, twelve metres a second. Step out of the line. His longest opening. |

From 25% his big cuts run into each other (the Still Blade into a full circle or a
backhand) and he rests less. His raises do not get shorter as the fight goes on (a cut that
follows straight on from another is a little quicker). A parry throws him
wide and takes a large bite out of his stance; when the stance is gone he goes
down on one knee, open to a critical.

Varga One-Eye, Ulgra, the rock trolls and the Stitched Abomination share his
engine with the common set (`BRAWLER_MOVES`); Ulgra also splits the ground. Their
own signature moves come when each of them is rebuilt.

## Class techniques

One learned technique or spell is equipped at a time (`techniques.ts`,
`ui/techniqueLibrary.ts`). It costs stamina or mana and has a cooldown. Class
meters (Flow, Tempo, Focus, Rage, Heat, Radiance) are off: `CLASS_METERS` in
`rules.ts` is the one switch. Classes, trees and saves are untouched.

## Tuning

All shared numbers are in `src/combat/rules.ts`: charge, stamina, roll weights,
critical damage, poise. Per-move damage, stance wear and timing are on the move.

Known gaps: the hero has no clips of their own for criticals or being knocked
down. The critical uses the heavy swing and a thrust; the knockdown uses the
death fall, held and played back up.

Tests: `tests/player-combat.spec.ts` (the player, with real keys in the
Sandbox), `tests/combat.spec.ts` (the rules), `tests/combat-feel.spec.ts`
(enemies, cover, practice tools), `tests/techniqueLibrary.spec.ts` (T and U).
