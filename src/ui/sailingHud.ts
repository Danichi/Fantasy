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
  small?: { boom: number; fill: number; hoist: number; gust: number; doing: string; good?: boolean; showHints: boolean };
}

const CSS = `
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) :is(.loadout-wrap,.quest-tracker,.hint,.book-button,.compass,.waypoint){display:none !important}
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) .sea-hud{bottom:16px}
body:is([data-sea-travel="helm"],[data-sea-travel="rowing"],[data-sea-travel="swimming"],[data-sea-travel="diving"]) .prompt{top:auto;bottom:calc(var(--sea-hud-height,220px) + 28px);z-index:45;max-width:calc(100vw - 40px);box-sizing:border-box}

.sea-hud{position:fixed;left:50%;bottom:94px;transform:translateX(-50%);width:min(760px,calc(100vw - 32px));box-sizing:border-box;color:#f5ead4;background:linear-gradient(135deg,rgba(13,31,43,.96),rgba(11,20,33,.93));border:1px solid #a48d60;border-top:3px solid #d4b875;border-radius:10px;padding:12px 18px;font:13px Alegreya,sans-serif;z-index:42;pointer-events:none;box-shadow:0 6px 28px #0008}
.sea-hud header{display:flex;align-items:center;justify-content:space-between;gap:12px}.sea-hud h3{font:600 17px IM Fell English SC,serif;margin:0;color:#f7dfaa}.sea-hud .sea-mode{color:#a9c8cf;font-size:11px;text-transform:uppercase;letter-spacing:.12em}.sea-hud .sea-grid{display:flex;flex-wrap:wrap;gap:14px;margin:10px 0}.sea-hud .sea-stat{flex:1;min-width:75px}.sea-hud small{display:block;color:#b4c7ca;font-size:10px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}.sea-hud strong{font-size:16px;font-weight:600}.sea-hud .sea-track{height:5px;margin-top:5px;background:#ffffff18;border-radius:3px;overflow:hidden}.sea-hud .sea-track i{display:block;height:100%;background:#76c8ac}.sea-hud .sea-route{color:#e8d29d}.sea-hud .sea-message{color:#97c3d0;margin-top:7px}.sea-hud .warn{color:#ffb18c}.sea-hud footer{border-top:1px solid #ffffff20;margin-top:9px;padding-top:8px;color:#c4d3d4;font-size:11px;line-height:1.6}.sea-hud kbd{font:600 10px Alegreya,sans-serif;color:#fff1cc;padding:2px 4px;border:1px solid #9d8c66;border-radius:3px}.sea-hud details{margin-top:8px;color:#b4c7ca}.sea-hud .sea-extra{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;margin-top:8px}.sea-hud .sea-battery{position:fixed;left:50%;top:28%;transform:translateX(-50%);font-size:13px;color:#fff3d4;padding:5px 10px;background:#0c2030b8;border:1px solid #c9a55a;border-radius:4px}.sea-water{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at center,rgba(20,90,110,.1),rgba(4,30,46,.6));z-index:5}

body .sea-hud.small{left:28px;bottom:26px !important;transform:none;width:auto;max-width:min(360px,calc(100vw - 48px));padding:10px 26px 10px 0;background:linear-gradient(90deg,#06121ab8,#06121a80 60%,transparent) !important;background-clip:padding-box;border-radius:52px 0 0 14px;border:0 !important;box-shadow:none !important;border-image:none !important;outline:0 !important;text-shadow:0 1px 3px #000c,0 0 10px #0007}
body .sea-hud.small::before,body .sea-hud.small::after{display:none !important}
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
    root.append(this.el);
    document.body.append(this.water);
    new ResizeObserver(() => document.body.style.setProperty('--sea-hud-height', `${this.el.classList.contains('small') ? 36 : this.el.getBoundingClientRect().height}px`)).observe(
      this.el,
    );
  }
  hide() {
    this.el.style.display = 'none';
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
    document.body.dataset.seaTravel = this.el.dataset.mode;
    this.el.classList.remove('small');
    this.el.innerHTML = `<header><h3>${this.under ? 'Below the surface' : fast ? 'Swimming fast' : 'Swimming'}</h3><span class="sea-mode">${this.under ? depth.toFixed(1) + ' m deep' : 'Surface water'}</span></header><div class="sea-grid">${stat('Stamina', pct(stamina), stamina)}${stat('Breath', pct(this.air), this.air)}</div><div class="sea-message ${this.air < 0.3 || stamina < 0.15 ? 'warn' : ''}">${this.air < 0.3 ? 'Air is running low — rise to the surface.' : stamina < 0.15 ? 'Rest at the surface or climb aboard.' : nearBoat ? 'A boat is nearby. Swim to its side to climb aboard.' : 'Rest at the surface to recover. Look for a ladder or a shallow shore.'}</div><footer>${hints}</footer>`;
  }
  /** Bow up: the hull, her boom, and where the wind's coming from; how fast; what she's doing. */
  private boat(r: HelmReadout, s: NonNullable<HelmReadout['small']>, speed: number) {
    const from = 180 - (r.windRel * 180) / Math.PI, k = Math.PI / 180, wedge = 34;
    const rim = (a: number, d: number) => `${(50 + Math.sin(a * k) * d).toFixed(1)} ${(50 - Math.cos(a * k) * d).toFixed(1)}`;
    const bx = 50 - Math.sin(s.boom) * 24, by = 41 + Math.cos(s.boom) * 24, lee = Math.sign(s.boom) || 1, belly = lee * 9 * s.fill * s.hoist;
    const hull = r.sections.reduce((a, b) => a + b, 0) / 3, puff = s.gust > 0.45;
    const dial = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#0b1f2b88" stroke="${puff ? '#ffe9a8' : '#e8d29d77'}" stroke-width="${puff ? 2.6 : 1.4}"/><path d="M50 50L${rim(from - wedge, 45)}A45 45 0 0 1 ${rim(from + wedge, 45)}Z" fill="#e0765033"/><path d="M50 22Q62 38 59 72L41 72Q38 38 50 22Z" fill="#c99a63" stroke="#fff3d8" stroke-width="1.4"/><path d="M50 41Q${((50 + bx) / 2 - Math.cos(s.boom) * belly).toFixed(1)} ${((41 + by) / 2 - Math.sin(s.boom) * belly).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}" fill="none" stroke="#fffaf0" stroke-width="${(1.5 + s.hoist * 2.4).toFixed(1)}" stroke-linecap="round"/><g transform="rotate(${from.toFixed(0)} 50 50)"><path d="M50 ${puff ? 25 : 21}L43 5L50 9L57 5Z" fill="${puff ? '#ffe9a8' : '#a9dcea'}"/></g></svg>`;
    const fast = r.units === 'knots' ? r.knots : speed * 3.6;
    return `<div class="skf">${dial}<div><b>${fast.toFixed(fast < 10 ? 1 : 0)}<span>${r.units === 'knots' ? 'kn' : 'km/h'}</span></b><em class="${s.good ? 'good' : ''}">${esc(s.doing)}</em>${hull < 0.985 ? `<em${hull < 0.4 ? ' class="warn"' : ''}>Hull ${pct(hull)}</em>` : ''}${r.water > 0.04 ? `<em class="${r.water > 0.4 ? 'warn' : ''}">Water aboard ${pct(r.water)}</em>` : ''}</div></div>${r.destination ? `<div class="sea-route">${esc(r.destination)}</div>` : ''}${r.warning ? `<div class="sea-message warn">${esc(r.warning)}</div>` : ''}${r.advanced ? `<div class="sea-message">${esc(r.point)} · trim ${pct(r.trim)} · wind ${(r.windSpeed * 3.6).toFixed(0)} km/h</div>` : ''}${s.showHints ? `<footer>${r.hints ?? ''}</footer>` : ''}`;
  }

  update(dt: number, r: HelmReadout) {
    this.el.style.display = 'block';
    this.el.dataset.mode = r.travelMode ?? (r.atHelm ? 'helm' : 'deck');
    document.body.dataset.seaTravel = this.el.dataset.mode;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.1;
    const speed = r.knots / 1.94;
    this.el.classList.toggle('small', !!r.small);
    if (r.small) return void (this.el.innerHTML = this.boat(r, r.small, speed));
    const heading = (((180 - (r.heading * 180) / Math.PI) % 360) + 360) % 360;
    const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8];
    const windFrom = (((r.windRel * 180) / Math.PI + 540) % 360) - 180;
    const hull = r.sections.reduce((a, b) => a + b, 0) / 3;
    const sail = r.rowboat
      ? (r.order ?? 0) < 0.05
        ? 'Stopped'
        : 'Rowing'
      : r.anchored
        ? 'Stopped · anchored'
        : r.reefed
          ? 'Reefed'
          : (r.order ?? r.sail) < 0.05
            ? 'Stopped'
            : (r.order ?? r.sail) < 0.38
              ? 'Slow'
              : (r.order ?? r.sail) < 0.8
                ? 'Half'
                : 'Full';
    const wind = r.rowboat
      ? 'Oars'
      : r.point === 'In irons'
        ? 'Ahead — turn to catch it'
        : Math.abs(windFrom) < 45
          ? 'From behind'
          : windFrom < 0
            ? 'From the left'
            : 'From the right';
    this.el.innerHTML = `<header><div><span class="sea-mode">${esc(r.modeLabel ?? (r.atHelm ? 'At the helm' : 'On deck'))} · ${r.assisted ? 'Assisted' : 'Advanced'}</span><h3>${esc(r.name)}</h3></div><span class="sea-mode">${esc(r.dangerName)}</span></header><div class="sea-grid">${stat('Speed', `${(r.units === 'knots' ? r.knots : speed * 3.6).toFixed(1)} ${r.units === 'knots' ? 'kn' : 'km/h'}`)}${stat('Heading', `${compass} · ${Math.round(heading)}°`)}${stat(r.rowboat ? 'Oars' : 'Sails', sail)}${stat('Hull', hull > 0.7 ? 'Good' : hull > 0.35 ? 'Damaged' : 'Critical', hull)}${stat('Wind', `<span aria-hidden="true" style="display:inline-block;transform:rotate(${windFrom.toFixed(0)}deg)">↑</span> ${esc(wind)}`)}</div><div class="sea-route">${esc(r.destination ?? 'P: choose a destination or a voyage')}</div>${r.warning ? `<div class="sea-message warn">${esc(r.warning)}</div>` : ''}${r.guns ? `<div class="sea-extra"><span>◀ Left battery ${r.reload[0] <= 0 ? 'READY' : Math.ceil(r.reload[0]) + 's'}</span><span>Right battery ▶ ${r.reload[1] <= 0 ? 'READY' : Math.ceil(r.reload[1]) + 's'}</span><span>${esc(r.ammunition ?? 'Round shot')} · ${esc(r.target ?? 'Look along a side to aim')}</span></div>` : ''}${r.tether ? `<div class="sea-message">${esc(r.tether)}</div>` : ''}${r.advanced ? `<div class="sea-extra"><span>${esc(r.point)} · trim ${pct(r.trim)}</span><span>Wind ${(r.windSpeed * 3.6).toFixed(0)} km/h · waves ${r.waves.toFixed(1)} m / rating ${r.rated.toFixed(1)} m</span><span>Flooding ${pct(r.water)} · crew ${r.crew}/${r.crewMin} · morale ${pct(r.morale)}</span><span>Bow ${pct(r.sections[0])} · middle ${pct(r.sections[1])} · stern ${pct(r.sections[2])}</span></div>` : ''}${r.advanced && r.notes?.length ? `<div class="sea-extra">${r.notes.map(esc).join(' · ')}</div>` : ''}<footer>${r.hints ?? 'W/S speed · A/D steer · E leave helm · P ship & navigation'}</footer>`;
  }
}
