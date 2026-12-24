# Sailing, rebuilt (design v1, phase 1: the skiff)

Replaces the sailing model, helm, camera and docking of `boating.md` §5, one hull at a
time. The older formula sailing still drives the rowboat and the big ships until their
phase comes. Trade, islands, storms, monsters, crew, skills and saves are unchanged.

## 1. The aim: weighty adventure

Easy to steer, hard to put down. You feel three things all the time: **the wind** (where
it is, and the puff that's coming), **her weight** (she carries her way, leans, slams and
surfs) and **the water** (she leaves a mark on it and it moves her). The test for every
phase: is it fun with nothing else to do?

| Phase | What | State |
| --- | --- | --- |
| 1 | One perfect boat: the skiff in Port Aurelle's bay | built |
| 2 | Bigger ships: walkable decks, ropes and wheel, a crew you see working | next |
| 3 | Combat: aimed guns, holes to patch, falling masts | |
| 4 | Weather as an event, finding things by eye, other traffic | |

## 2. The wind (`src/sail/breeze.ts`)

The breeze isn't even. One small tiling chart holds puffs that drift downwind. The boats
(`windAt`) and the ocean shader read the same chart, so a dark ruffled patch on the water
*is* a gust, and steering into it pays: about 1.3 times the wind at its heart.
Pale threads of air (`airLines.ts`) run with the wind round the boat, quicker and
thicker in a puff.

## 3. The hull (`src/sail/hull.ts`)

A boat is a body with forces on it; nothing sets its speed.

- **Water** pushes up on ten points, square to the surface: she floats, pitches, slams
  and is carried down the face of a sea.
- **The sail** has lift and drag by its angle to the wind she feels. The sheet limits the
  boom; the wind swings it. It fills, flogs, tacks and gybes for real.
- **The keel** resists going sideways. **The rudder** needs way on.
- **Drag** has a hump near 3.3 m/s. Over it, she planes.
- **The crew** lean out to hold her flat. Knocked past her limit she goes over (never
  for an assisted sailor in ordinary weather).
- **Lines and anchor** are springs with slack in them.

Frame: +z ahead, +x to port, +y up. Tiller +1 turns right. Heights are from sea level.
Flat-water speeds in a 7.5 m/s wind, sheeted hard in: 4.6 m/s at 45° off it, 6 to 7.4 m/s
from 60° to 90°, 6 m/s on a broad reach, 3.5 m/s dead before it. Left to an easy sheet she
does about a third less upwind; a seaway takes more.

## 4. The skiff as a ship (`src/sail/skiff.ts`, `skiffModel.ts`)

`Ship` keeps the books (damage, water aboard, saves, ownership); its `boat` does the
moving. Anything that changes the `Ship` from outside (a berth, a race start, a save) is
taken over by the hull at its next step.

**Assisted** (the default) trims the sheet, holds a heading when you let go of the
helm, stops her being knocked down, and when she's left too near the wind falls off until
the sail fills. **Manual** does none of that.

## 5. What you see and hear (`skipper.ts`, `wake.ts`, `boatSound.ts`, `seat.ts`)

- The hero sits to windward with a hand on the tiller and one on the sheet, moves out
  over the side as she heels, and turns to face aft at the oars.
- The camera sits astern, leans a little with her, and widens with speed. The mouse still
  looks round; it swings back once she's moving.
- Every hull leaves foam and ridges in one wake texture the ocean draws.
- The boat is synthesised into the game's mixer (`docs/design/sound.md`): wash, rush, wind, flogging canvas, creaks, laps, knocks.
- The instruments are one small dial (hull, boom, wind, the no-go wedge), the speed and
  two or three words. Key hints go away once you're under way.

## 6. Hands and quays (`skipper.ts`, `shore.ts`)

| Key | Does |
| --- | --- |
| W | casts off, hauls the sail up, then hardens her in |
| S | eases, drops the sail, then backs with the oar |
| A / D | steer |
| Shift | lean out (tiring) |
| C | row |
| E | throw a line ashore; tied up, step ashore |
| F / R | anchor / reef |

**Coming alongside.** Drop the sail and glide in, from any angle. Within 7 m of a quay or
jetty and under 3 m/s, E throws bow and stern lines; she's hauled round to lie along it,
fenders out. Touching a quay gently costs nothing. Hitting it above 1.5 m/s damages the
part of her that hit. Pinned on a wall by the wind, steering or making sail shoves her
off with an oar.

Hired in Port Aurelle, she lies across the end of the little jetty below Mira's wharf.
Stepping ashore there hands her back; anywhere else she stays where you tied her.
Harbour craft are solid, but can't be tied to (`CRAFT` in `shore.ts`).
