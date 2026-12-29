import { BRANCHES, SEA_NODES, canBuy, seaPoints, spentPoints } from '../world/sea/seamanship';

// The Seamanship screen (N, and a page of the book): the calling's seven
// branches side by side, each node with its ranks, the level that opens it and
// what it does; click to learn. Styled like the Skills screen (it borrows its
// .sk frame) in the navy and gold of the menus.

export interface SeamanshipSource {
  level: number;
  xpFrac: number;
  picks: Record<string, number>;
  stats: { metres: number; pirates: number; monsters: number; storms: number };
  learn(id: string): string | null;
}


export class SeamanshipPanel {
  open = false;
  onToggle?: (open: boolean) => void;
  readonly el: HTMLDivElement;
  private backdrop: HTMLDivElement;
  private grid: HTMLDivElement;
  private foot: HTMLDivElement;
  private msg = '';

  constructor(private src: () => SeamanshipSource) {
    const root = document.getElementById('ui') ?? document.body;
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'sk-backdrop hidden';
    this.backdrop.addEventListener('click', () => this.toggle(false));
    this.el = document.createElement('div');
    this.el.className = 'sk sea hidden';
    this.el.innerHTML = `
      <div class="sk-top">
        <div class="sk-title"><div class="sk-crumb">The calling of the sea</div><h2>Seamanship</h2></div>
        <div class="sk-purse">
          <div class="sk-coin xp"><span class="v" data-k="pts">0</span><span class="l">Points to spend</span></div>
          <div class="sk-coin"><span class="v" data-k="lv">1</span><span class="l">Seamanship</span></div>
          <button class="sk-close" type="button" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="sea-grid"></div>
      <div class="sea-foot"></div>`;
    root.append(this.backdrop, this.el);
    this.grid = this.el.querySelector('.sea-grid')!;
    this.foot = this.el.querySelector('.sea-foot')!;
    this.el.querySelector('.sk-close')!.addEventListener('click', () => this.toggle(false));
    this.grid.addEventListener('click', (e) => {
      const n = (e.target as HTMLElement).closest<HTMLElement>('[data-node]');
      if (!n) return;
      const err = this.src().learn(n.dataset.node!);
      this.msg = err ? err : `Learned: ${SEA_NODES.find((x) => x.id === n.dataset.node)?.name}`;
      this.render();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.open || e.code !== 'Escape') return;
      e.stopImmediatePropagation();
      this.toggle(false);
    });
  }

  toggle(force?: boolean) {
    const next = force ?? !this.open;
    if (next === this.open) return;
    this.open = next;
    this.el.classList.toggle('hidden', !next);
    this.backdrop.classList.toggle('hidden', !next);
    this.msg = '';
    if (next) this.render();
    this.onToggle?.(next);
  }

  render() {
    const s = this.src();
    const free = seaPoints(s.level) - spentPoints(s.picks);
    (this.el.querySelector('[data-k="pts"]') as HTMLElement).textContent = String(free);
    (this.el.querySelector('[data-k="lv"]') as HTMLElement).textContent = String(s.level);
    this.grid.innerHTML = BRANCHES.map((b) => {
      const nodes = SEA_NODES.filter((n) => n.branch === b.id).map((n) => {
        const have = s.picks[n.id] ?? 0;
        const why = canBuy(n.id, s.picks, s.level);
        const locked = !!why && why !== 'Mastered' && have === 0;
        return `<div class="sea-node${have ? ' have' : ''}${locked ? ' locked' : ''}${n.capstone ? ' cap' : ''}" data-node="${n.id}">
          <span class="req">${n.level}</span>
          <b>${n.name}</b>
          <p>${n.desc}</p>
          <div class="pips">${Array.from({ length: n.ranks }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</div>
          ${why && why !== 'Mastered' ? `<div class="why">${why}${n.cost > 1 ? ` · ${n.cost} points` : ''}</div>` : ''}
        </div>`;
      }).join('');
      return `<div class="sea-col"><h3>${b.name}</h3><div class="blurb">${b.blurb}</div>${nodes}</div>`;
    }).join('');
    const st = s.stats;
    this.foot.innerHTML = `<span>Next level <b>${Math.round(s.xpFrac * 100)}%</b></span><span>Sailed <b>${(st.metres / 1000).toFixed(1)} km</b></span><span>Storms weathered <b>${st.storms}</b></span><span>Pirates beaten <b>${st.pirates}</b></span><span>Monsters slain <b>${st.monsters}</b></span>${this.msg ? `<span class="sea-msg">${this.msg}</span>` : ''}`;
  }
}
