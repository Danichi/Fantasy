# The look of the interface

Plain, quiet and quick to read. The world does the decorating; the interface is near-black panels, off-white
text, thin lines and square slots. No frames, crests, leather, parchment, seals, painted plates or star charts.

## Rules

- **One set of tokens**: `src/ui/css/base.css` (`--bg`, `--text`, `--dim`, `--faint`, `--line`, `--hp`, ...). New
  screens use those, never their own colours.
- **Colour means something**: amber is quests and money, red is health and danger, green is better, item rarity
  colours only the item's name and a thin edge, a class colour only its learned skills. Nothing is coloured to decorate.
- **Two typefaces**: Alegreya Sans (`--ui`) for everything you read, Alegreya (`--title`) for page, item and place
  names. Sentence case. No letter-spaced capitals, no little label above a heading. IM Fell English stays only on
  signs and lettering inside the world.
- **Buttons are outlined.** At most one filled (off-white) button on a page: the thing you most likely came to do.
- **Selected** is a white edge or an underline. **Off** is dimmed.
- **Words are short and plain.** Say what a thing does. No slogans, no arrows or ornaments standing in for words.
- **Empty is fine.** A page with nothing on it says so in one line.

## In play

Health, stamina and mana sit top left as three bars with level and gold under them; the compass is a thin strip at
the top; the minimap is top right with the place, the time and the tracked quest under it; weapon, off hand and the
four quick items are small plain slots bottom left; key hints are bottom right. Everything else (boss bar, prompts,
messages) only shows when it has something to say. The HUD hides behind menus, conversations and shops.

## Where it lives

`src/ui/styles.css` imports `src/ui/css/`: `base` (tokens, buttons, rarity), `hud`, `menu` (tabs, inventory, stats,
controls, death), `skills`, `journal`, `talk` (conversations, shops, workshops, guild hall, reward), `map`, `title`
(title, pause, settings, saves, creator), `world` (sailing, the Dark, traversal, films). The combat sandbox has
`src/sandbox/arena.css` on the same tokens. Modules do not inject their own styles.

`src/ui/typography.ts` loads the fonts before the world is built, because lettering drawn onto canvases (signs, map,
skill trees) would keep an early fallback font. Licences: `public/assets/ui/font-licenses.txt`.

## Hover notes

`src/ui/codexTooltip.ts` is the one shared note. Plain `title` hints in the game UI are moved to it automatically,
including hints added when a screen rebuilds. Rich notes use `codexHelp().show`. Notes work with pointer hover and
keyboard focus, stay inside the window, scroll when long, and close on Escape, page changes and pointer capture. All
note content is text, including content that looks like HTML.

## Checks

`tests/codexUI.spec.ts` covers the notes, the skill hover and selected card, inventory clicks at normal and compact
sizes, map notes and the other menu pages.
