// The helm's instruments (docs/design/boating.md §5.9; the skiff's small dial: sailing.md §5): the ship and the sea it's on, a compass rose with the wind,
// speed and point of sail, the trim telltales, sail, hull sections and water
// in the hold, the waves against what the hull can take, the guns, the crew.
// Plus a breath meter and an underwater tint when diving.

export interface HelmReadout {
  name: string;
  hull: string;
  danger: number;
  dangerName: string;
  heading: number; // rad (0 = +z, south on the map)
  windRel: number; // rad: wind direction relative to the bow
  windSpeed: number;
  knots: number;
  point: string;
  trim: number; // 0..1
  assisted: boolean;
  sail: number;
  reefed: boolean;
  anchored: boolean;
  sections: number[]; // 0..1
  sails: number; // 0..1
  water: number; // 0..1
  waves: number; // m
  rated: number; // m
  storm: number;
  guns: number;
  reload: [number, number]; // port, starboard (s; 0 = ready)
  harpoon: boolean;
  crew: number;
  crewMin: number;
  morale: number;
  courseError: number; // rad/s being kicked
  atHelm: boolean;
  level: number;
  xpFrac: number;
  /** extra lines: heading, bearing to the pin, the safe angle, surfing, a current, timers */
  notes?: string[];
  /** extra keys learned (Y windcaller, U full press, T shot) */
  extraKeys?: string;
  skiff?: boolean;
  rowboat?: boolean;
  order?: number;
  advanced?: boolean;
  units?: 'kmh' | 'knots';
  travelMode?: string;
  modeLabel?: string;
  destination?: string;
  warning?: string;
  target?: string;
  ammunition?: string;
  tether?: string;
  hints?: string;
  /** a small boat's own instruments: boom (rad, + to port), how full the sail is, a puff on her (0..1), what she's doing */
  small: { boom: number; fill: number; hoist: number; gust: number; doing: string; /** what the canvas is doing, and where her masts stand (of her length, + forward) */ canvas?: string; masts?: number[]; ship?: boolean; good?: boolean; showHints: boolean; /** shot holes: [side (+1 left), along her (+ forward), 0 patched / 1 open / 2 letting in water] */ holes?: number[][]; /** masts lost */ down?: boolean[]; /** looking along the guns */ sight?: { text: string; ready: boolean; held: boolean } };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pct = (n: number) => `${Math.round(Math.max(0, Math.min(1, n)) * 100)}%`;
const track = (n: number) => `<div class="sea-track"><i style="width:${pct(n)};background:${n < 0.25 ? '#d9614e' : '#edece8'}"></i></div>`;
const stat = (label: string, value: string, bar?: number) =>
  `<div class="sea-stat"><small>${label}</small><strong>${value}</strong>${bar === undefined ? '' : track(bar)}</div>`;
export class SailingHud {
  readonly el: HTMLDivElement;
  private water: HTMLDivElement;
  /** the mark in the middle of the view, with the guns under your eye */
  private sight = document.createElement('div');
  private air = 1;
  private under = false;
  private t = 0;
  constructor(root: HTMLElement = document.getElementById('ui') ?? document.body) {
    this.el = document.createElement('div');
    this.el.className = 'sea-hud helm';
    this.el.style.display = 'none';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-label', 'Sailing and swimming');
    this.water = document.createElement('div');
    this.water.className = 'sea-water';
    this.sight.className = 'sea-sight'; this.sight.style.display = 'none'; this.sight.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 6V22M30 38V54M6 30H22M38 30H54" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="30" cy="30" r="1.6" fill="currentColor"/></svg><span></span>';
    root.append(this.el, this.sight);
    document.body.append(this.water);
    new ResizeObserver(() => document.body.style.setProperty('--sea-hud-height', `${this.el.classList.contains('small') && innerWidth > 800 ? 36 : this.el.getBoundingClientRect().height}px`)).observe(
      this.el,
    );
  }
  hide() {
    this.el.style.display = this.sight.style.display = 'none';
    delete document.body.dataset.seaTravel;
    this.t = 0;
  }
  setBreath(breath: number, under: boolean) {
    this.air = breath;
    this.under = under;
    this.water.style.opacity = under ? '1' : '0';
  }
  swim(stamina: number, depth: number, fast: boolean, nearBoat: boolean, hints: string) {
    this.el.style.display = 'block';
    this.el.dataset.mode = this.under ? 'diving' : 'swimming';
    document.body.dataset.seaTravel = this.el.dataset.mode; this.sight.style.display = 'none';
    this.el.classList.remove('small');
    this.el.innerHTML = `<header><h3>${this.under ? 'Below the surface' : fast ? 'Swimming fast' : 'Swimming'}</h3><span class="sea-mode">${this.under ? depth.toFixed(1) + ' m deep' : 'Surface water'}</span></header><div class="sea-grid">${stat('Stamina', pct(stamina), stamina)}${stat('Breath', pct(this.air), this.air)}</div><div class="sea-message ${this.air < 0.3 || stamina < 0.15 ? 'warn' : ''}">${this.air < 0.3 ? 'Air is running low — rise to the surface.' : stamina < 0.15 ? 'Rest at the surface or climb aboard.' : nearBoat ? 'A boat is nearby. Swim to its side to climb aboard.' : 'Rest at the surface to recover. Look for a ladder or a shallow shore.'}</div><footer>${hints}</footer>`;
  }
  /** Bow up: the hull, her boom, and where the wind's coming from; how fast; what she's doing. */
  private boat(r: HelmReadout, s: NonNullable<HelmReadout['small']>, speed: number) {
    const from = 180 - (r.windRel * 180) / Math.PI, k = Math.PI / 180, wedge = 34;
    const rim = (a: number, d: number) => `${(50 + Math.sin(a * k) * d).toFixed(1)} ${(50 - Math.cos(a * k) * d).toFixed(1)}`;
    const bx = 50 - Math.sin(s.boom) * 24, by = 41 + Math.cos(s.boom) * 24, lee = Math.sign(s.boom) || 1, belly = lee * 9 * s.fill * s.hoist;
    const hull = r.sections.reduce((a, b) => a + b, 0) / 3, puff = s.gust > 0.45;
    // Each mast's sail, swung to the wind.
    const cloth = (x: number, y: number, len: number, w: number) => { const ex = x - Math.sin(s.boom) * len, ey = y + Math.cos(s.boom) * len, b = belly * (len / 24); return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + ex) / 2 - Math.cos(s.boom) * b).toFixed(1)} ${((y + ey) / 2 - Math.sin(s.boom) * b).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="#fffaf0" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`; };
    const thick = 1.5 + s.hoist * 2.4, sails = s.masts && s.masts.length > 1 ? s.masts.map((m, i) => { if (s.down?.[i]) return `<circle cx="50" cy="${(48 - m * 62).toFixed(1)}" r="2" fill="#ff9b73"/>`; const y = 48 - m * 62; return cloth(50 + Math.sin(s.boom) * 9, y - Math.cos(s.boom) * 9, 18, thick); }).join('') : r.rowboat ? '<path d="M28 52L72 52" stroke="#fffaf0" stroke-width="1.8" stroke-linecap="round"/>' : s.down?.[0] ? '<circle cx="50" cy="41" r="2" fill="#ff9b73"/>' : cloth(50, 41, Math.hypot(bx - 50, by - 41), thick);
    const holes = (s.holes ?? []).map(([side, z, k]) => { const y = 47 - z * 50, w = 8.4 * Math.min(1, (y - 21) / 16); return `<circle cx="${(50 - side * w).toFixed(1)}" cy="${y.toFixed(1)}" r="${k ? 2.6 : 1.9}" fill="${k === 2 ? '#ff5a3c' : k ? '#ffb45e' : '#8a6a48'}" stroke="#1a0f08" stroke-width=".7"/>`; }).join('');
    const dial = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#0b1f2b88" stroke="${puff ? '#ffe9a8' : '#e8d29d77'}" stroke-width="${puff ? 2.6 : 1.4}"/><path d="M50 50L${rim(from - wedge, 45)}A45 45 0 0 1 ${rim(from + wedge, 45)}Z" fill="#e0765033"/><path d="M50 22Q62 38 59 72L41 72Q38 38 50 22Z" fill="#c99a63" stroke="#fff3d8" stroke-width="1.4"/>${sails}${holes}<g transform="rotate(${from.toFixed(0)} 50 50)"><path d="M50 ${puff ? 25 : 21}L43 5L50 9L57 5Z" fill="${puff ? '#ffe9a8' : '#a9dcea'}"/></g></svg>`;
    const fast = r.units === 'knots' ? r.knots : speed * 3.6, deg = Math.round((((180 - (r.heading * 180) / Math.PI) % 360) + 360) % 360), rose = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
    const gun = (t: number) => (t <= 0 ? '<i class="up">ready</i>' : `<i>${Math.ceil(t)}s</i>`);
    const line = (t: string, c = '') => `<em${c ? ` class="${c}"` : ''}>${t}</em>`;
    return `<div class="skf">${dial}<div><b>${fast.toFixed(fast < 10 ? 1 : 0)}<span>${r.units === 'knots' ? 'kn' : 'km/h'}</span></b>${line(esc(s.doing), s.good ? 'good' : '')}${s.canvas ? line(esc(s.canvas)) : ''}${s.ship ? line(`Heading ${rose} · ${deg}°`, 'dim') : ''}${hull < 0.985 ? line(`Hull ${pct(hull)}`, hull < 0.4 ? 'warn' : '') : ''}${r.sails < 0.9 ? line(`Sails ${pct(r.sails)}`, r.sails < 0.4 ? 'warn' : '') : ''}${r.water > 0.04 ? line(`Water aboard ${pct(r.water)}`, r.water > 0.4 ? 'warn' : '') : ''}${r.guns ? line(`Guns ◀ ${gun(r.reload[0])} · ${gun(r.reload[1])} ▶`, 'guns') : ''}</div></div>${r.destination ? `<div class="sea-route">${esc(r.destination)}</div>` : ''}${r.warning ? `<div class="sea-message warn">${esc(r.warning)}</div>` : ''}${r.guns && r.atHelm && r.target ? `<div class="sea-message">${esc(r.ammunition ?? 'Round shot')} · ${esc(r.target)}</div>` : ''}${r.tether ? `<div class="sea-message">${esc(r.tether)}</div>` : ''}${r.advanced ? `<div class="sea-message">${esc(r.point)} · trim ${pct(r.trim)} · wind ${(r.windSpeed * 3.6).toFixed(0)} km/h · waves ${r.waves.toFixed(1)} / ${r.rated.toFixed(1)} m${s.ship && r.crewMin ? ` · crew ${r.crew}/${r.crewMin} · morale ${pct(r.morale)}<br>Bow ${pct(r.sections[0])} · middle ${pct(r.sections[1])} · stern ${pct(r.sections[2])}` : ''}${r.notes?.length ? `<br>${r.notes.map(esc).join(' · ')}` : ''}</div>` : ''}${s.showHints ? `<footer>${r.hints ?? ''}</footer>` : ''}`;
  }

  update(dt: number, r: HelmReadout) {
    this.el.style.display = 'block';
    this.el.dataset.mode = r.travelMode ?? (r.atHelm ? 'helm' : 'deck');
    document.body.dataset.seaTravel = this.el.dataset.mode;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.1;
    const speed = r.knots / 1.94;
    this.el.classList.add('small');
    this.el.innerHTML = this.boat(r, r.small, speed);
    const g = r.small.sight; this.sight.style.display = g ? 'block' : 'none';
    if (g) { this.sight.className = `sea-sight${g.ready ? ' ready' : ''}${g.held ? ' held' : ''}`; (this.sight.lastElementChild as HTMLElement).textContent = g.text; }
  }
}
