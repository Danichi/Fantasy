// ---------------------------------------------------------------------------
// The pause screen: the title screen's sister, laid over the frozen world.
//
// The world shows through, blurred and darkened toward the menu on the left,
// with the crest, where you are and how you stand, and a painted-icon menu:
// Resume, Save, Load, Settings, Controls, the Sandbox, Return to title, Quit.
// Esc resumes (or closes an open panel). Shares its look with titleScreen.ts.
// ---------------------------------------------------------------------------

import { buildSavePicker } from './savePicker';
import { buildMenu, settingsInto, type MenuItem, type TitleToggle } from './titleScreen';

export interface PauseStat {
  label: string;
  value: string;
}

export interface PauseOptions {
  resume(): void;
  save(): void;
  settings: TitleToggle[];
  controls(): void;
  /** extra lines (the Sandbox's) */
  extra(): { label: string; sub?: string; run(): void }[];
  toTitle(): void;
  quit?: () => void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function createPauseScreen(o: PauseOptions) {
  let el: HTMLDivElement | null = null;
  let onKey: ((e: KeyboardEvent) => void) | null = null;

  const hide = () => {
    if (!el) return;
    const gone = el;
    el = null;
    if (onKey) removeEventListener('keydown', onKey, true);
    gone.classList.add('ts-out');
    document.body.classList.remove('pause-open');
    setTimeout(() => gone.remove(), 220);
  };

  const show = (title: string, stats: PauseStat[]) => {
    if (el) hide();
    document.body.classList.add('pause-open');
    el = document.createElement('div');
    const root = el;
    root.className = 'ts-root ts-pause';
    root.innerHTML = `
      <div class="ts-shade"></div>
      <aside class="ts-side">
        <header class="ts-brand">
          <h1>Paused</h1>
          <p>${esc(title)}</p>
        </header>
        <div class="ts-stats">${stats.map((s) => `<span><small>${esc(s.label)}</small><b>${esc(s.value)}</b></span>`).join('')}</div>
        <nav class="ts-menu" role="menu"></nav>
      </aside>
      <section class="ts-panel" hidden><button class="ts-close" aria-label="Close"><kbd>Esc</kbd>Close</button><div class="ts-panel-body"></div></section>
      <footer class="ts-foot"><span>Esc to resume</span></footer>`;
    document.getElementById('ui')!.appendChild(root);

    const panel = root.querySelector('.ts-panel') as HTMLElement;
    const body = root.querySelector('.ts-panel-body') as HTMLElement;
    const closePanel = () => ((panel.hidden = true), (panel.dataset.kind = ''));
    root.querySelector('.ts-close')!.addEventListener('click', closePanel);
    const open = (fill: () => void) => {
      fill();
      panel.hidden = false;
    };

    const items: MenuItem[] = [
      { id: 'resume', label: 'Resume', run: () => (hide(), o.resume()) },
      {
        id: 'save',
        label: 'Save game',
        run: () => {
          o.save();
          // A short "Saved" under the line, then it goes.
          const lbl = root.querySelector('.ts-item[data-i="1"] .ts-label')!;
          lbl.classList.add('ts-saved');
          setTimeout(() => lbl.classList.remove('ts-saved'), 1800);
        },
      },
      {
        id: 'load',
        label: 'Load game',
        run: () =>
          open(() => {
            body.innerHTML = '<h2>Load game</h2><p class="ts-note">Loading another save keeps this one where it is: it saves itself first.</p>';
            buildSavePicker(body);
          }),
      },
      { id: 'settings', label: 'Settings', run: () => open(() => ((panel.dataset.kind = 'settings'), settingsInto(body, o.settings, () => (o.save(), location.reload())))) },
      { id: 'controls', label: 'Controls', run: o.controls },
      ...o.extra().map((x, i) => ({ id: 'x' + i, ...x })),
      { id: 'title', label: 'Return to title', run: () => (o.save(), o.toTitle()) },
    ];
    if (o.quit) items.push({ id: 'quit', label: 'Quit game', run: () => (o.save(), o.quit!()) });
    const menu = buildMenu(root.querySelector('.ts-menu') as HTMLElement, items);

    onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, form')) return;
      e.stopPropagation();
      if ((e.target as HTMLElement).closest('.ts-panel') && e.key !== 'Escape') return; // (the panel's own controls)
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') menu.select(menu.sel + 1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') menu.select(menu.sel - 1);
      else if (e.key === 'Enter' || e.key === ' ') items[menu.sel].run();
      else if (e.key === 'Escape') {
        if (!panel.hidden) closePanel();
        else {
          hide();
          o.resume();
        }
      } else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey, true);
    for (const ev of ['click', 'pointerdown', 'mousedown'] as const) root.addEventListener(ev, (e) => e.stopPropagation());
  };

  return {
    show,
    hide,
    get open() {
      return !!el;
    },
  };
}
