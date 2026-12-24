# Sound

Everything heard goes through `src/audio`. One rule: game code never makes a sound itself, it emits an event or calls `audio.play('family.name', { at })`.

| File | What it does |
| --- | --- |
| `engine.ts` | The mixer: volumes, distance and side, echo per kind of place, loops, a limiter, at most 42 sounds at once |
| `mix.ts` | How loud each sound is, how far it carries, how many at once |
| `sound.ts` | `GameSound`: made once in `main.ts`, told once a frame what is going on; decides the ground under a foot |
| `hero.ts` | Your blows by what they land on, guard, feet, breath, spells, finds and rewards (from events) |
| `voices.ts` | Every enemy's voice and tread, by kind, in one table; also how hot the fight is (for the music) |
| `world.ts`, `surroundings.ts`, `places.ts` | Wind, birds, insects, rain, sea, rivers, falls, fires; things heard now and then |
| `score.ts` | Which music plays: a mood is chosen from where you are and what is happening |
| `ui.ts` | Menus: hover, click, drag; the sound an item makes |
| `bank.json` | Every recording and its length (written by the build script) |

## Adding things

- **An enemy**: if its `kind` matches a line in `KINDS` (`voices.ts`) it already has a voice. Otherwise it goes by its armour. Add a line for its own.
- **A fire, forge or fall**: `const hush = fireSound(at, size)`, and call `hush()` when it goes.
- **A recording**: add a line to `tools/audio/recipe.py`, run `python3 -I tools/audio/build.py <packs> <music> <group>`, credit it in `public/assets/audio/LICENSE.txt`, and give it a line in `mix.ts` if its family's is wrong for it. All clips are levelled alike, so `mix.ts` is the whole of the mix.

## Notes

- Sound was all but absent in the desktop app because the `app://` scheme was not marked `stream`, so `<audio>` refused every file. `electron/main.cjs` also answers byte ranges, which music needs to loop and to resume.
- Volumes live under Settings, Sound (title and pause) and are saved as `audio` in localStorage.
- Automated tests keep the engine off but it still counts requests in `audio.heard`; `?test&sound` turns it on.
- Music is by Kevin MacLeod under CC BY 4.0: the credit in `CREDITS.md` has to stay with the game.
