import './techniqueLibrary.css';
import type { Techniques, TechniqueEntry } from '../combat/techniques';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const POS = [
  [1, 1],
  [1, 2],
  [1, 3],
  [2, 3],
  [3, 3],
  [3, 2],
  [3, 1],
  [2, 1],
];
/** Everything you have learned, on a paged wheel (U). One of them goes on T; any of them can be used from here. */
export class TechniqueLibrary {
  readonly root = document.createElement('section');
  readonly launcher = document.createElement('button');
  open = false;
  get timeScale() {
    return this.open ? 0.15 : 1;
  }
  private selected = '';
  private page = 0;
  private timer = 0;
  private search: HTMLInputElement;
  private school: HTMLSelectElement;
  private restoreFocus: HTMLElement | null = null;
  constructor(
    readonly model: Techniques,
    private allowed: () => boolean,
    private onToggle: (open: boolean) => void,
    private save: () => void
  ) {
    this.root.className = 'technique-library';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'technique-title');
    this.root.innerHTML = `<div class="tl-panel"><header><div><small>COMBAT TECHNIQUES</small><h2 id="technique-title">Everything you have learned</h2></div><button data-close aria-label="Close technique library">Close · Esc</button></header>
      <p class="tl-intro">Choose the one you want ready and equip it: T uses it in a fight. The world slows while you browse.</p>
      <div class="tl-filters"><input type="search" aria-label="Search learned techniques" placeholder="Search moves or disciplines…"><select aria-label="Filter discipline"></select></div>
      <div class="tl-layout"><div><div class="tl-wheel"></div><nav><button data-prev>← Previous</button><span class="tl-count"></span><button data-next>Next →</button></nav></div>
      <aside class="tl-detail"><h3></h3><p class="tl-description"></p><p class="tl-cost"></p><p class="tl-reason" role="status" aria-live="polite"></p><button class="tl-use" data-equip>Equip on T · Enter</button><button class="tl-now" data-use>Use it now</button></aside></div><footer>T · use the equipped technique &nbsp; U · open or close this library</footer></div>`;
    this.search = this.root.querySelector('input[type=search]')!;
    this.school = this.root.querySelector('.tl-filters select')!;
    this.launcher.className = 'technique-launcher';
    this.launcher.textContent = 'U · Techniques';
    this.launcher.onclick = () => this.toggle(true);
    document.body.append(this.root, this.launcher);
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.toggle(false);
      else if (b.hasAttribute('data-equip')) this.equip();
      else if (b.hasAttribute('data-use')) this.use();
      else if (b.dataset.ref) {
        this.selected = b.dataset.ref;
        this.render();
      } else if (b.hasAttribute('data-prev') || b.hasAttribute('data-next')) {
        this.page += b.hasAttribute('data-prev') ? -1 : 1;
        this.selected = this.filtered()[Math.max(0, this.page) * 8]?.ref ?? '';
        this.render();
      }
    });
    this.search.addEventListener('input', () => {
      this.page = 0;
      this.render();
    });
    this.school.addEventListener('change', () => {
      this.page = 0;
      this.render();
    });
    window.addEventListener('keydown', (e) => this.keydown(e), true);
  }
  private keydown(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement | null)?.matches?.('input,textarea,select');
    if (!this.open) {
      if (!typing && !e.repeat && !e.ctrlKey && !e.metaKey && this.model.input.bindings.techniqueLibrary.includes(e.code) && this.allowed()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(true);
      }
      return;
    }
    e.stopPropagation();
    if (e.code === 'Escape' || (!typing && this.model.input.bindings.techniqueLibrary.includes(e.code))) {
      e.preventDefault();
      this.toggle(false);
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      const focus = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')],
        i = focus.indexOf(document.activeElement as HTMLElement);
      focus[(i + (e.shiftKey ? -1 : 1) + focus.length) % focus.length]?.focus();
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      this.equip();
      return;
    }
    if (typing) return;
    e.preventDefault();
    if (e.code.startsWith('Arrow')) {
      const list = this.filtered(),
        i = Math.max(
          0,
          list.findIndex((x) => x.ref === this.selected)
        ),
        step = ['ArrowLeft', 'ArrowUp'].includes(e.code) ? -1 : 1,
        next = (i + step + list.length) % list.length;
      if (list[next]) {
        this.selected = list[next].ref;
        this.page = Math.floor(next / 8);
        this.render();
      }
    }
  }
  toggle(on = !this.open) {
    if (on === this.open || (on && !this.allowed())) return;
    this.open = on;
    this.root.hidden = !on;
    this.model.input.releaseAll();
    this.model.player.clearCombatInput();
    this.model.reset();
    if (on) {
      this.restoreFocus = document.activeElement as HTMLElement;
      this.model.invalidate();
      this.search.value = '';
      this.page = 0;
      this.selected = this.model.equipped?.ref ?? '';
      this.school.innerHTML = '<option value="">All disciplines</option>' + this.model.schools.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('');
      this.school.value = this.model.entry(this.selected)?.discipline ?? '';
      this.render();
    }
    this.onToggle(on);
    if (on) this.root.querySelector<HTMLButtonElement>('[data-close]')!.focus();
    else {
      this.save();
      this.restoreFocus?.focus();
    }
  }
  private filtered() {
    const q = this.search.value.toLocaleLowerCase().trim();
    return this.model.entries.filter((e) => (!this.school.value || e.discipline === this.school.value) && (!q || `${e.name} ${e.school}`.toLocaleLowerCase().includes(q)));
  }
  private equip() {
    if (!this.model.equip(this.selected)) return;
    this.save();
    this.render();
  }
  private use() {
    const e = this.model.entry(this.selected);
    if (!e) return;
    const why = this.model.blocked(e);
    if (why && why !== 'busy') {
      this.refreshStatus();
      return;
    }
    const ref = e.ref;
    this.toggle(false);
    this.model.request(ref);
    this.save();
  }
  private status(e: TechniqueEntry) {
    const cd = this.model.cooldown(e);
    return cd > 0 ? `Recharging · ${cd.toFixed(1)}s` : (this.model.blocked(e) ?? 'Ready');
  }
  private render() {
    const all = this.filtered(),
      pages = Math.max(1, Math.ceil(all.length / 8));
    this.page = Math.max(0, Math.min(pages - 1, this.page));
    if (!all.some((e) => e.ref === this.selected)) this.selected = all[this.page * 8]?.ref ?? '';
    const entries = all.slice(this.page * 8, this.page * 8 + 8);
    this.root.querySelector('.tl-wheel')!.innerHTML =
      `<div class="tl-center"><b>${all.length}</b><span>learned techniques</span><small>Arrows to select<br>Enter to equip</small></div>` +
      entries
        .map(
          (e, i) =>
            `<button data-ref="${esc(e.ref)}" aria-pressed="${e.ref === this.selected}" data-equipped="${e.ref === this.model.equipped?.ref}" style="grid-row:${POS[i][0]};grid-column:${POS[i][1]}"><small>${esc(e.school)}</small><b>${esc(e.name)}</b><span>${esc(e.cost)}</span><em class="tl-status"></em></button>`
        )
        .join('') +
      (!all.length ? '<p class="tl-empty">No matching learned techniques. Learn a class or carry a spell to add it here.</p>' : '');
    this.root.querySelector('.tl-count')!.textContent = `${this.page + 1} / ${pages}`;
    this.root.querySelector<HTMLButtonElement>('[data-prev]')!.disabled = this.page === 0;
    this.root.querySelector<HTMLButtonElement>('[data-next]')!.disabled = this.page === pages - 1;
    const selected = this.model.entry(this.selected);
    this.root.querySelector('h3')!.textContent = selected?.name ?? 'Your technique library';
    this.root.querySelector('.tl-description')!.textContent = selected?.description ?? 'Every implemented technique you learn appears here automatically.';
    this.root.querySelector('.tl-cost')!.textContent = selected?.cost ?? '';
    const on = !!selected && selected.ref === this.model.equipped?.ref;
    const equip = this.root.querySelector<HTMLButtonElement>('[data-equip]')!;
    equip.disabled = !selected || on;
    equip.textContent = on ? 'Equipped on T' : 'Equip on T · Enter';
    this.refreshStatus();
  }
  private refreshStatus() {
    for (const card of this.root.querySelectorAll<HTMLElement>('[data-ref]')) {
      const e = this.model.entry(card.dataset.ref!);
      if (!e) continue;
      const reason = this.status(e);
      card.querySelector('.tl-status')!.textContent = reason === 'busy' ? 'Finishing current move' : reason;
      card.dataset.ready = String(reason === 'Ready');
    }
    const e = this.model.entry(this.selected),
      reason = e ? this.status(e) : 'Choose a technique';
    this.root.querySelector('.tl-reason')!.textContent = reason === 'busy' ? 'Queued inputs wait briefly for your recovery window.' : reason;
    this.root.querySelector<HTMLButtonElement>('[data-use]')!.disabled = !e || (reason !== 'Ready' && reason !== 'busy');
  }
  update(dt: number) {
    if (this.open && (this.model.player.dead || this.model.player.vehicle || this.model.player.swimming)) this.toggle(false);
    this.launcher.hidden = this.open || this.model.input.uiMode || this.model.player.dead || this.model.player.adventure.busy || this.model.player.adventure.gliding || !!this.model.player.vehicle || this.model.player.swimming;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.1;
    const e = this.model.equipped;
    const cd = e ? this.model.cooldown(e) : 0;
    this.launcher.innerHTML = e ? `<kbd>T</kbd><b>${esc(e.name)}</b>${cd > 0 ? `<i>${cd.toFixed(0)}s</i>` : ''}<span>U · change</span>` : '<span>U · Techniques</span>';
    this.launcher.classList.toggle('waiting', cd > 0);
    if (this.open) this.refreshStatus();
  }
}
