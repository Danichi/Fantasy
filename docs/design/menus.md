# The menu

Every menu is a page of one menu (`ui/menuBook.ts`). It opens from any page's key. How it looks: `ui-identity.md`.

| Tab | Sub-tabs (key) |
|---|---|
| Character (I) | Gear & Bag (I), Stats |
| Skills (K) | Disciplines (K), Attributes, Mastery, Herbal (O), Seamanship (N) |
| Journal (J) | Quests (J), People (P) |
| Map (M) | |

- **One layout:** the tabs run across the top with the sub-tabs beneath. Every page sits in the same content area, at the same size and in the same place.
- **What's hidden:** while a page is in the menu, its own title, close button, inner tab row and key hints are hidden. The menu's header says those once.
- **Remembering:** a tab reopens on the sub-page you last left it on.
- **One page at a time:** a page opened by its own key replaces the one showing.
- **What shows through:**
  - Behind every page the game is almost black.
  - The Character page leaves a window in that, because your character is drawn on the game canvas beneath it.
- **Quieter cards:** long descriptions on the Seamanship and Herbal cards are clamped to two lines until you point at them.

Each screen still builds its own page (inventory, skills, journal...). A `BookSub` tells the menu:
- how to open it, close it and check whether it's open;
- which element to seat in the page.
