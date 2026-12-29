// ---------------------------------------------------------------------------
// The title screen: the first thing anyone sees.
//
// A painted valley at dusk that moves (a Higgsfield video loop over its still,
// with drifting mist, fireflies and a little parallax under the mouse), the
// crest and name, and a menu down the left with painted icons. Load game and
// Settings open in a panel on the right. Arrow keys and Enter work too.
//
// This is only the first screen. Pausing uses the old card (inventory.ts).
// Art: public/assets/art/title/ (tools/art/README.md).
// ---------------------------------------------------------------------------

import { graphicsInto } from './graphicsMenu';
import { soundInto } from './soundMenu';
import { listSlots, createSlot } from '../save';
import { ORIGINS } from '../origins/data';
import { buildSavePicker } from './savePicker';

export const GAME_NAME = 'Elderglen';
export const GAME_TAGLINE = 'A tale of the Five Realms';

export const ART = '/assets/art/title';
/** sessionStorage: "New Game" made a fresh slot and reloaded; open the creator straight away */
const NEW_GAME_KEY = 'ts:newGame';

export interface TitleToggle {
  label: string;
  /** the current value, as shown */
  value(): string;
  /** change it; return the new value */
  next(): string;
}

export interface TitleOptions {
  /** start or continue: what clicking the old start card did */
  begin(): void;
  sandbox(): void;
  controls(): void;
  settings: TitleToggle[];
  quit?: () => void;
  version?: string;
}

export interface MenuItem {
  id: string;
  label: string;
  sub?: string;
  run(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The Settings panel's contents (title and pause screens). */
export function settingsInto(body: HTMLElement, settings: TitleToggle[], restart: () => void) {
  body.innerHTML = '<h2>Settings</h2><div class="ts-tabs"><button class="on">Graphics</button><button>Sound</button><button>Game</button></div><div class="gfx"></div><div class="gfx snd" hidden></div><div class="ts-settings" hidden></div>';
  const box = body.querySelector<HTMLElement>('.ts-settings')!, gfx = body.querySelector<HTMLElement>('.gfx')!, snd = body.querySelector<HTMLElement>('.snd')!;
  const tabs = [...body.querySelectorAll<HTMLButtonElement>('.ts-tabs button')];
  tabs.forEach((t, i) =>
    t.addEventListener('click', () => {
      tabs.forEach((x) => x.classList.toggle('on', x === t));
      [gfx, snd, box].forEach((page, k) => (page.hidden = i !== k));
    }),
  );
  graphicsInto(gfx, restart);
  soundInto(snd);
  for (const s of settings) {
    const b = document.createElement('button');
    b.className = 'ts-toggle';
    b.innerHTML = `<span>${esc(s.label)}</span><b>${esc(s.value())}</b>`;
    b.addEventListener('click', () => (b.querySelector('b')!.textContent = s.next()));
    box.append(b);
  }
}

/** Fill a menu column with its lines; returns select(i) and the current index. */
export function buildMenu(nav: HTMLElement, items: MenuItem[]) {
  nav.innerHTML = items
    .map(
      (it, i) => `<button class="ts-item" role="menuitem" data-i="${i}">
        <span class="ts-label">${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</span>
      </button>`,
    )
    .join('');
  const buttons = [...nav.querySelectorAll<HTMLButtonElement>('.ts-item')];
  const m = {
    sel: 0,
    select(i: number) {
      m.sel = (i + buttons.length) % buttons.length;
      buttons.forEach((b, k) => b.classList.toggle('sel', k === m.sel));
    },
  };
  m.select(0);
  buttons.forEach((b, i) => {
    b.addEventListener('pointerenter', () => m.select(i));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      m.select(i);
      items[i].run();
    });
  });
  return m;
}

export function createTitleScreen(o: TitleOptions) {
  const slots = listSlots();
  const cur = slots.find((s) => s.current);
  const hero = cur?.hero ?? null;

  const el = document.createElement('div');
  el.className = 'ts-root ts-intro';
  el.innerHTML = `
    <div class="ts-bg">
      <img class="ts-still" src="${ART}/bg.webp" alt="" draggable="false">
      <video class="ts-video" muted loop playsinline preload="auto" poster="${ART}/bg.webp"></video>
    </div>
    <div class="ts-shade"></div>
    <aside class="ts-side">
      <header class="ts-brand">
        <h1>${GAME_NAME}</h1>
        <p>${GAME_TAGLINE}</p>
      </header>
      <nav class="ts-menu" role="menu"></nav>
    </aside>
    <section class="ts-panel" hidden><button class="ts-close" aria-label="Close"><kbd>Esc</kbd>Close</button><div class="ts-panel-body"></div></section>
    <footer class="ts-foot"><span>Best with keyboard and mouse</span><span>${esc(o.version ?? '')}</span></footer>
    <div class="ts-fade"></div>`;
  document.getElementById('ui')!.appendChild(el);

  // ---- the moving background --------------------------------------------
  const video = el.querySelector('.ts-video') as HTMLVideoElement;
  // The still shows at once; the loop fades in over it when it can play through.
  video.addEventListener('canplaythrough', () => el.classList.add('ts-moving'), { once: true });
  const lowPower = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!lowPower) {
    video.src = `${ART}/loop.mp4`;
    void video.play().catch(() => {});
  }

  // ---- the menu -----------------------------------------------------------
  const panel = el.querySelector('.ts-panel') as HTMLElement;
  const body = el.querySelector('.ts-panel-body') as HTMLElement;
  const closePanel = () => {
    panel.hidden = true;
    panel.dataset.kind = '';
  };
  el.querySelector('.ts-close')!.addEventListener('click', closePanel);

  const openSaves = () => {
    body.innerHTML = '<h2>Load game</h2><p class="ts-note">Pick a save to load it. Each keeps its own hero and world.</p>';
    buildSavePicker(body);
    panel.dataset.kind = 'saves';
    panel.hidden = false;
  };
  const openSettings = () => {
    settingsInto(body, o.settings, () => location.reload());
    panel.dataset.kind = 'settings';
    panel.hidden = false;
  };
  const originName = (id: string) => (ORIGINS as Record<string, { name: string }>)[id]?.name ?? id;

  const items: MenuItem[] = [];
  if (hero)
    items.push({
      id: 'continue',
      label: 'Continue',
      sub: `${esc(hero.name)} · ${esc(originName(hero.origin))} · Level ${hero.level}${hero.day ? ` · Day ${hero.day}` : ''}`,
      run: () => leave(o.begin),
    });
  items.push({
    id: 'new',
    label: 'New game',
    run: () => {
      if (!hero) return leave(o.begin);
      // Your game stays where it is; the new one gets a fresh save.
      createSlot('');
      try {
        sessionStorage.setItem(NEW_GAME_KEY, '1');
      } catch {}
      el.classList.add('ts-leaving');
      setTimeout(() => location.reload(), 450);
    },
  });
  if (slots.length > 1 || hero) items.push({ id: 'load', label: 'Load game', run: openSaves });
  items.push({ id: 'sandbox', label: 'Combat sandbox', run: () => leave(o.sandbox) });
  items.push({ id: 'settings', label: 'Settings', run: openSettings });
  items.push({ id: 'controls', label: 'Controls', run: o.controls });
  if (o.quit) items.push({ id: 'quit', label: 'Quit', run: o.quit });

  const nav = el.querySelector('.ts-menu') as HTMLElement;
  const menu = buildMenu(nav, items);
  const select = (i: number) => menu.select(i);

  // Keys: up and down, Enter, Escape closes a panel. Nothing reaches the game underneath.
  const onKey = (e: KeyboardEvent) => {
    if (!active) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, form')) return;
    e.stopPropagation();
    if (t.closest('.ts-panel') && e.key !== 'Escape') return; // (the panel's own controls)
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') select(menu.sel + 1);
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') select(menu.sel - 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      items[menu.sel].run();
    } else if (e.key === 'Escape') closePanel();
    else return;
    e.preventDefault();
  };
  addEventListener('keydown', onKey, true);
  // Clicks on the title never fall through to the game.
  for (const ev of ['click', 'pointerdown', 'mousedown'] as const) el.addEventListener(ev, (e) => e.stopPropagation());

  let active = true;
  const leave = (then: () => void) => {
    if (!active) return;
    el.classList.add('ts-leaving');
    setTimeout(() => {
      then();
      hide();
    }, 520);
  };
  const hide = () => {
    active = false;
    el.remove();
    removeEventListener('keydown', onKey, true);
    video.pause();
    video.removeAttribute('src');
    video.load();
  };
  requestAnimationFrame(() => el.classList.remove('ts-intro'));

  // "New Game" reloaded into a fresh save: go straight to the character creator.
  let autostart = false;
  try {
    autostart = sessionStorage.getItem(NEW_GAME_KEY) === '1' && !hero;
    sessionStorage.removeItem(NEW_GAME_KEY);
  } catch {}
  if (autostart) setTimeout(() => leave(o.begin), 300);

  return {
    el,
    hide,
    get active() {
      return active;
    },
  };
}
