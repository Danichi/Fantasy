// The helm's instruments (docs/design/boating.md §5.9; the skiff's small dial: sailing.md §5), in the navy-and-gold
// of the menus: the ship and the sea it's on, a compass rose with the wind,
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

const CSS = `
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) :is(.loadout-wrap,.quest-tracker,.hint,.book-button,.compass,.waypoint){display:none !important}
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) .sea-hud{bottom:16px}
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) .prompt{top:auto;bottom:calc(var(--sea-hud-height,220px) + 28px);z-index:45;max-width:calc(100vw - 40px);box-sizing:border-box}

.sea-hud{position:fixed;left:50%;bottom:94px;transform:translateX(-50%);width:min(760px,calc(100vw - 32px));box-sizing:border-box;color:#f5ead4;background:linear-gradient(135deg,rgba(13,31,43,.96),rgba(11,20,33,.93));border:1px solid #a48d60;border-top:3px solid #d4b875;border-radius:10px;padding:12px 18px;font:13px Alegreya,sans-serif;z-index:42;pointer-events:none;box-shadow:0 6px 28px #0008}
.sea-hud header{display:flex;align-items:center;justify-content:space-between;gap:12px}.sea-hud h3{font:600 17px IM Fell English SC,serif;margin:0;color:#f7dfaa}.sea-hud .sea-mode{color:#a9c8cf;font-size:11px;text-transform:uppercase;letter-spacing:.12em}.sea-hud .sea-grid{display:flex;flex-wrap:wrap;gap:14px;margin:10px 0}.sea-hud .sea-stat{flex:1;min-width:75px}.sea-hud small{display:block;color:#b4c7ca;font-size:10px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}.sea-hud strong{font-size:16px;font-weight:600}.sea-hud .sea-track{height:5px;margin-top:5px;background:#ffffff18;border-radius:3px;overflow:hidden}.sea-hud .sea-track i{display:block;height:100%;background:#76c8ac}.sea-hud .sea-route{color:#e8d29d}.sea-hud .sea-message{color:#97c3d0;margin-top:7px}.sea-hud .warn{color:#ffb18c}.sea-hud footer{border-top:1px solid #ffffff20;margin-top:9px;padding-top:8px;color:#c4d3d4;font-size:11px;line-height:1.6}.sea-hud kbd{font:600 10px Alegreya,sans-serif;color:#fff1cc;padding:2px 4px;border:1px solid #9d8c66;border-radius:3px}.sea-hud details{margin-top:8px;color:#b4c7ca}.sea-hud .sea-extra{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;margin-top:8px}.sea-hud .sea-battery{position:fixed;left:50%;top:28%;transform:translateX(-50%);font-size:13px;color:#fff3d4;padding:5px 10px;background:#0c2030b8;border:1px solid #c9a55a;border-radius:4px}.sea-water{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at center,rgba(20,90,110,.1),rgba(4,30,46,.6));z-index:5}

body .sea-hud.small{left:28px;bottom:26px !important;transform:none;width:auto;max-width:min(360px,calc(100vw - 48px));padding:10px 26px 10px 0;background:linear-gradient(90deg,#06121ab8,#06121a80 60%,transparent) !important;background-clip:padding-box;border-radius:52px 0 0 14px;border:0 !important;box-shadow:none !important;border-image:none !important;outline:0 !important;text-shadow:0 1px 3px #000c,0 0 10px #0007}
body .sea-hud.small[data-mode=deck]{left:26px;bottom:172px !important;zoom:.86}
.sea-hud .skf em.dim{color:#c3d6d6;font-size:13px}.sea-hud .skf em.warn{color:#ffb18c}.sea-hud .skf em i{font-style:normal;color:#d9c9a4}.sea-hud .skf em i.up{color:#bff0d2}
body .sea-hud.small::before,body .sea-hud.small::after{display:none !important}
.sea-sight{position:fixed;left:50%;top:50%;transform:translate(-50%,-30px);width:240px;text-align:center;pointer-events:none;color:#cfd6d6;opacity:.75;font:600 16px/1.2 Alegreya,serif;text-shadow:0 1px 2px #000,0 0 5px #000,0 0 9px #000a}.sea-sight svg{display:block;width:60px;height:60px;margin:0 auto;filter:drop-shadow(0 0 1px #000) drop-shadow(0 1px 2px #000b);transition:transform .15s}.sea-sight.ready{color:#ffe9b8;opacity:.95}.sea-sight.held svg{transform:scale(.72)}
.sea-hud .skf{display:flex;align-items:center;gap:14px}.sea-hud .skf svg{width:104px;height:104px;flex:none;filter:drop-shadow(0 2px 5px #0007)}
.sea-hud .skf b{font:600 30px/1 IM Fell English SC,serif;color:#fff6dd}.sea-hud .skf b span{font-size:14px;color:#dfe9e6;margin-left:4px}.sea-hud .skf em{display:block;font:15px/1.3 Alegreya,serif;color:#f1e6cd}.sea-hud .skf em.good{color:#bff0d2}
.sea-hud.small .sea-route{color:#f0dfb4;font-size:13px}.sea-hud.small .sea-message{margin-top:4px}.sea-hud.small footer{border:0;margin-top:6px;padding-top:0;line-height:1.5;color:#e9e4d6}
@media(max-height:500px){.sea-hud{bottom:48px;padding:6px 10px;font-size:11px;max-height:calc(100vh - 100px);overflow:hidden}.sea-hud .sea-grid{margin:5px 0}.sea-hud h3{font-size:13px}.sea-hud footer{margin-top:4px;padding-top:3px;line-height:1.3}.sea-hud .sea-extra{margin-top:4px}}
@media(max-width:800px){.sea-hud{bottom:82px;padding:10px 12px}.sea-hud strong{font-size:13px}.sea-hud .sea-grid{gap:8px}.sea-hud .sea-stat{min-width:60px}.sea-hud h3{font-size:14px}}
`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pct = (n: number) => `${Math.round(Math.max(0, Math.min(1, n)) * 100)}%`;
const track = (n: number) => `<div class="sea-track"><i style="width:${pct(n)};background:${n < 0.25 ? '#ef9b73' : '#76c8ac'}"></i></div>`;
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
    if (!document.getElementById('helm-css')) {
      const st = document.createElement('style');
      st.id = 'helm-css';
      st.textContent = CSS;
      document.head.append(st);
    }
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
