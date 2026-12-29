# Painted art (Higgsfield)

Bestiary plates, conversation portraits and the title painting, all made with
Higgsfield `gpt_image_2_6` (medium quality, 2k) as sheets, then cut up here.

- `gen.py` writes `sheets.json`: the 4x4 bestiary sheets and the 5x5 portrait sheets, with their prompts.
- `slice.py <sheet> <png>`: grid cut of a transparent sheet into `public/assets/art/<id>.webp`.
  `FLOOR=90` strips a faint halo the painter sometimes leaves.
- `seg.py <sheet> <png> [skip-ids]`: cuts by the transparent gaps instead of the grid. Use it when a sheet's
  rows are uneven or the subjects overflow their cells; it checks the count matches.
- `manifest.py`: rewrites `src/ui/art/artManifest.json` from what is on disk. The game only uses art listed there.

Where it shows: `src/ui/bestiaryUI.ts` (plates), `src/ui/dialogue.ts` + `src/ui/art/portraits.ts` (portraits:
named people first, then a stock type picked from their name and title), and the title screen.

## Title screen (`public/assets/art/title/`)

- `bg.webp`: the key art (gpt_image_2_6, 16:9, 2k), painted with the left third dark for the menu.
- `loop.mp4`: Seedance 2.0 (720p, 10 s, start and end frame = the key art), then made seamless in the
  Higgsfield sandbox by crossfading the last 1.2 s into the start (ffmpeg xfade), H.264 CRF 25, about 1 MB.
- The screen itself: `src/ui/titleScreen.ts` and `src/ui/css/title.css`. The game's name and tagline are `GAME_NAME` and
  `GAME_TAGLINE` at the top of that file.

## Story films (`assets-src/film/`)

Painted cutscenes made for the first questline. It has been removed for the rework, so they are kept out of the
shipped game; `assets-src/film/README.md` says how to bring one back. Where each one played:

| film | where it plays | shots |
| --- | --- | --- |
| `fall` | New game, the prologue (captions in `assets-src/film/README.md`) | star over the kingdom, the Hollow King, seven powers round the empty throne, four graves, the star plunging, shades in the wheat, waking |
| `wheel` | Act I, touching the east-gate waystone | the Sunwheel waking under your hand |
| `malric` | Act I, Malric at the crypt | the Wheelbreaker coming up out of the crypt with the box |
| `dark` | Act I, looking through the ring | the Dark: the same hills, the Gravewood rift |
| `bells` | Act I, the Night of Bells | rifts round the Glen, the wall holding |
| `dawn` | Act I end | dawn after the Night of Bells |
| `academy` | Act II, the archive | Port Aurelle and the Academy on the cliffs |
| `feast` | Act II, the Feast of the Dawn | Varro walking through the hall |
| `duel` | Act II, the Plaza of Crowns | Malric waiting, Varro on the balcony |
| `turning` | Act III, the turning of the wheel | the ring of stones turning |
| `wheelshield` | Act III, Ysra steps in | the Wheel-Shield and Ysra |

- Key frames: gpt_image_2_6, 16:9, 2k. Clips: seedance_2_0 / seedance_2_0_mini, 720p, start_image = the key
  frame, no audio. Only one unlimited video job runs at a time.
- Prologue narration: seed_audio, preset voice Helena, all ten lines in one take; caption times from
  faster-whisper, offset 1.5 s.
- Cut in the Higgsfield sandbox with `film_build.py` (crossfades of 1 s, fade in and out, x264 crf 24 veryfast,
  1280x720, 24 fps, faststart).
- The prologue: `film_build.py fall "f1:9.0,f4:9.0,f5:7.2,f6:14.2,f7:12.2,f2:5.8,f3:5.1" prologue.wav 1.5`; the
  others are one 8 s shot each (`bells` 10 s). `wheelshield` plays mid-scene, after Ysra steps in.

## Boss intros

- `public/assets/film/boss-<id>.mp4`: a 6 s intro for twelve bosses (Grukk, Edric, the Rust Knight, the Hollow
  Thane, the Mother Ooze, Varga, the Delver, the Wraith of the Wrong Circle, Greymane, Thornhorn, the Kraken, the
  Storm Wyrm). Key frames gpt_image_2_6 written to match each bestiary plate; clips seedance_2_0_mini 720p.
  `BOSS_FILMS` in `src/story/film.ts` matches a boss bar's name to its film; main plays it the first time that
  bar comes up (`hud.onBossShown`), holding the world still; the name and title come up over it.

## Reward moments (`src/ui/reward.ts`)

- Plays (world held still, a short synthesised fanfare, `sfx.itemGet`) the first time you hold a kind of item:
  weapons from fine up, armour, shields and trinkets from rare up, key items, spells; and when you learn a new
  discipline. Nothing from the starting kit or a loaded save. Waits while a film or story scene is up.
