# The skills rework: techniques that differ

There are about 745 techniques. Before this rework some 680 of them came out of
one generator with nine body motions, four projectile shapes and twenty-one
mechanics, so an uppercut, a headbutt and an overhead chop were the same slam in
three colours, and every spirit was an orb. Now a technique is three choices,
made for it by hand:

1. **a mechanic** (`k`): what it does to the fight;
2. **a motion** (`mo`): what the hero's body does;
3. **a shape** (`sh`, optional): what is thrown, called up or raised.

`tests/skillRework.spec.ts` keeps it that way: no two techniques of a class share
a motion, no motion may cover more than 5% of the roster and no mechanic more
than 15%, and every technique is used on dummies and must do what its kind says.

## Motions

`src/combat/skillMotions.ts` holds them, about ninety. A motion is a line of
hand **stations** with times (`'guard top@.32 mid@.6 slam@.65 guard'`), tracks for
the torso, hips and head, and `at`: the moments it lands. The stations are
places in front of the body (`top`, `couch`, `palmOut`, `pray`), so one line
works bare-handed, with a blade in either hand, on a two-handed grip, a staff or
a bow.

- The **left hand** mirrors the right (`mirror`), follows a beat behind (`echo`),
  has a track of its own, or counterbalances.
- A motion with several beats lands several times. Blows share the technique's
  damage over the beats, the last counting double.
- Gestures without a lunge or a deep crouch can be cast **while walking**.
- The **legs** come from the existing clips (`clip`: kicks, lunges, the running
  attack) or stand their ground. When the legs are rigged for these moves, that
  field is the part to replace.

They are fitted to the Adventurer's body. His fighting stance holds closed fists,
so an open hand (`open`) starts from straight fingers (`rigLayer.curlFingers`);
and hands held high sink when he crouches, so a low push does not cover his face.

**Looking at them:** run the dev server and open
`/tools/skill-motions.html?hold=sword&only=chop,iai`. It draws film strips with
the landing frame marked. `hold` is `bare`, `sword`, `dual`, `greatsword`, `axe`,
`spear`, `staff` or `bow`; `view` is `front`, `side` or `back`; `w` and `cols` size
it; `full` draws his real surface where there is no graphics card.

**Where the effect leaves the body** is worked out from the motion
(`castingHand`): the left palm when the right hand rests, between both palms, or
else the blade's tip or the right hand.

## Mechanics

The first twenty-one are in `src/paths/classes/forge.ts`; the rest in
`forgeKinds.ts`. `d` is always the technique's whole damage (percent of weapon
damage for combat classes, spell base for magic), and a kind that lands many
times shares it out.

| Kind | What it does |
| --- | --- |
| `launch` | tosses small foes into the air; they land hard and rise slowly |
| `throw` | seizes a foe and hurls it into the others |
| `execute` | much heavier on a foe below a third of its health |
| `backstab` | appears behind a foe, then stabs |
| `skirmish` | flickers from foe to foe, a cut at each |
| `counter` | waits; the next blow is turned aside and answered |
| `wave` | rolls outward along the ground; with a shape, a herd or a shield line |
| `fissure` | breaks the ground open in a line |
| `rings` | three shocks, each wider than the last |
| `breath`, `beam` | pour out over time and turn with you (`n` splits a beam into a fan) |
| `barrage` | shots one after another, on the motion's beats |
| `seeker` | hunts its target round corners |
| `boomerang` | cuts out and back to the hand |
| `lob` | an arc that breaks where it lands; may linger or scatter |
| `rain` | things fall across an area |
| `cage` | closes round foes, holds them, breaks |
| `mines` | scattered, each waiting for its own victim |
| `vortex` | drags foes together, then collapses |
| `storm`, `aura`, `orbit` | go where you go: strikes, a field, circling blades |
| `wall` | a barrier that throws back whoever touches it |
| `totem` | a planted thing that shoots |
| `shell` | a barrier that bursts when it goes |
| `mend`, `spring` | healing at once; healing ground |
| `summon` | allies who fight on their own (`items/catalog/allies.ts`) |

A buff may also carry a **proc** (`pr`): `blade`, `echo`, `thorns`, `arcs`, `leech` or
`regen`. Leaps carry you to the target (`SkillDef.reach`), and blinks and dashes
may be used in mid-air (`air`).

What a class does "on a hit" (marks, Chill, curses, Verdict) answers a technique
that lands many times once a second for each foe (`HitOpts.once`), so a long breath
is not worth more than one great blow. Foes too heavy to lift take a throw's damage
but stay put (`combat/impacts.ts`).

## Shapes

`src/paths/skillShapes.ts` builds the things themselves, in the school's
material: arrows, axes, hammers, rocks, bones, flasks, ships, skulls, wolves,
hawks, serpents, dragons and more. Projectiles tumble or fly head first, winged
things beat their wings.

## Adding a technique

```ts
'Hatchet Volley': k('barrage', 'steel', 9, 'Three at once.', { mo: 'bladestorm', sh: 'axe', d: 36, c: 18, n: 4 }),
```

`mo` is required and must be new to the class. Its description, emblem and
library slot are worked out from the kind.
