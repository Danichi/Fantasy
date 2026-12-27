import * as THREE from 'three';
import type { WorldTime } from '../world/worldTime';
import type { Weather } from '../world/weather';
import type { WeatherKind } from '../world/regionDefinitions';
import { heightAt } from '../world/terrain';
import { cameraWaterLevel } from '../world/waterLevel';

// Creative mode (F8): fly freely in first person over the live world and set
// the time and the weather with a click, to look at the sky, clouds, light,
// water and wet ground. The game keeps running underneath (water, wind,
// clouds, people) but you take no damage and trigger nothing: your character
// waits where you left them, unless you land somewhere new. In the Dark it is
// the same: the tether holds, the dead stay down, and there is no weather to set.
//
//   Mouse        drag to look (or Tab to capture the mouse)
//   WASD         fly, in the direction you look
//   Space / E    up          Ctrl / Q   down
//   Shift        fast        Alt        slow        Wheel   cruising speed
//   T            next time of day      [ / ]   an hour back / on
//   P            stop / start the clock
//   C            next weather          R       puddles     N   snow cover   X   clear snow
//   V            cross into the Dark, or back out of it, right where you are
//   H            hide the panel        G       land here   F8  leave

export interface CreativeDeps {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLElement;
  time: WorldTime;
  weather: Weather;
  /** where your character is now */
  playerPos(): THREE.Vector3;
  /** put your character down here (landing) */
  land(at: THREE.Vector3, eye: THREE.Vector3): void;
  /** are you in the Dark */
  dark?(): boolean;
  /** go across to the other world above this ground; false if that can't be now */
  cross?(under: THREE.Vector3): boolean;
  /** called on the way in (true) and out (false): hide the HUD, freeze the character, release the mouse */
  onToggle(active: boolean): void;
  /** whether creative mode can open now (not in a dungeon, a cutscene...) */
  canOpen(): boolean;
  toast(text: string): void;
}

const HOURS: [string, number][] = [
  ['Dawn', 6.2],
  ['Morning', 9],
  ['Noon', 13],
  ['Golden hour', 17.6],
  ['Dusk', 19.6],
  ['Night', 23],
];
const SKIES: [string, WeatherKind | null][] = [
  ['Auto', null],
  ['Clear', 'clear'],
  ['Cloudy', 'cloudy'],
  ['Fog', 'fog'],
  ['Rain', 'rain'],
  ['Heavy rain', 'heavyRain'],
  ['Storm', 'storm'],
  ['Snow', 'snow'],
];

export class CreativeMode {
  active = false;
  /** the point the world streams around while you fly (the ground under you) */
  readonly focus = new THREE.Vector3();
  private eye = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private speed = 12;
  private keys = new Set<string>();
  private drag = false;
  private panel: HTMLDivElement;
  private clock: HTMLSpanElement;
  private status: HTMLSpanElement;
  private puddles = false;
  private snowCover = false;
  private hidden = false;
  private fov = 0;
  private fovSlider!: HTMLInputElement;
  private weatherRow!: HTMLDivElement;

  constructor(private d: CreativeDeps) {
    this.panel = document.createElement('div');
    this.panel.id = 'creative';
    this.panel.hidden = true;
    const css = document.createElement('style');
    css.textContent = `
      #creative{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;width:min(980px,calc(100vw - 32px));
        background:linear-gradient(170deg,#161b17ee,#22261cee);border:1px solid #c9ad7488;border-radius:6px;padding:10px 14px 8px;
        color:#f1e6cf;font:12.5px Alegreya,Georgia,serif;box-shadow:0 8px 30px #0008;user-select:none}
      #creative[hidden]{display:none}
      #creative .row{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:3px 0}
      #creative .lab{min-width:66px;color:#e2c48a;letter-spacing:.08em;font:12px 'IM Fell English SC',Georgia,serif}
      #creative button{background:#2c2f24;border:1px solid #b8995f66;border-radius:3px;color:#f5e8cd;font:12.5px Alegreya,Georgia,serif;padding:4px 9px;cursor:pointer}
      #creative button:hover{background:#40432f}
      #creative button.on{background:#7a6230;border-color:#f0cf86;color:#fff8e4}
      #creative .clock{font:18px 'IM Fell English SC',Georgia,serif;color:#fff1cf;min-width:74px;text-align:center}
      #creative .status{margin-left:auto;color:#cdbf9f;font-size:11.5px}
      #creative .help{color:#a99d84;font-size:11px;margin-top:4px}
      #creative input[type=range]{width:110px;accent-color:#d4ad5f}
      #creative-tag{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9000;font:13px 'IM Fell English SC',Georgia,serif;
        letter-spacing:.2em;color:#f6e2b8;background:#141a16c0;padding:5px 14px;border-radius:3px;pointer-events:none}
      #creative-tag[hidden]{display:none}`;
    document.head.appendChild(css);
    const row = (label: string) => {
      const r = document.createElement('div');
      r.className = 'row';
      const l = document.createElement('span');
      l.className = 'lab';
      l.textContent = label;
      r.append(l);
      this.panel.append(r);
      return r;
    };
    const button = (parent: HTMLElement, text: string, run: () => void, title = '') => {
      const b = document.createElement('button');
      b.textContent = text;
      b.title = title;
      b.onclick = (e) => {
        e.stopPropagation();
        run();
        this.refresh();
      };
      parent.append(b);
      return b;
    };
    // Time.
    const t = row('Time');
    button(t, '−1h', () => this.shiftHour(-1), '[');
    this.clock = document.createElement('span');
    this.clock.className = 'clock';
    t.append(this.clock);
    button(t, '+1h', () => this.shiftHour(1), ']');
    for (const [name, h] of HOURS) button(t, name, () => this.setHour(h)).dataset.hour = String(h);
    button(t, 'Stop clock', () => (d.time.paused = !d.time.paused), 'P').dataset.role = 'pause';
    // Weather.
    const w = (this.weatherRow = row('Weather'));
    for (const [name, kind] of SKIES) button(w, name, () => this.setWeather(kind)).dataset.sky = kind ?? 'auto';
    button(w, 'Puddles', () => (this.puddles = !this.puddles), 'R').dataset.role = 'puddles';
    button(w, 'Snow cover', () => (this.snowCover = !this.snowCover), 'N').dataset.role = 'snow';
    button(w, 'Clear snow', () => this.clearSnow(), 'X');
    // Camera.
    const c = row('Camera');
    button(c, 'Slower', () => (this.speed = Math.max(1, this.speed / 1.6)));
    button(c, 'Faster', () => (this.speed = Math.min(400, this.speed * 1.6)));
    const fl = document.createElement('span');
    fl.textContent = 'Field of view';
    fl.style.marginLeft = '10px';
    this.fovSlider = document.createElement('input');
    this.fovSlider.type = 'range';
    this.fovSlider.min = '25';
    this.fovSlider.max = '100';
    this.fovSlider.oninput = () => {
      d.camera.fov = +this.fovSlider.value;
      d.camera.updateProjectionMatrix();
    };
    c.append(fl, this.fovSlider);
    button(c, 'Enter the Dark', () => this.cross(), 'V').dataset.role = 'cross';
    button(c, 'Land here', () => this.landHere(), 'G');
    button(c, 'Hide panel', () => this.hide(true), 'H');
    button(c, 'Leave', () => this.toggle(false), 'F8');
    this.status = document.createElement('span');
    this.status.className = 'status';
    c.append(this.status);
    const help = document.createElement('div');
    help.className = 'help';
    help.textContent =
      'Drag to look · Tab captures the mouse · WASD fly · Space/E up · Ctrl/Q down · Shift fast · Alt slow · Wheel speed · T time · [ ] hour · P clock · C weather · R puddles · N snow · X clear snow · V the Dark · H hide · G land · F8 leave';
    this.panel.append(help);
    document.body.append(this.panel);
    const tag = document.createElement('div');
    tag.id = 'creative-tag';
    tag.textContent = 'CREATIVE';
    tag.hidden = true;
    document.body.append(tag);

    // Keys: F8 toggles; while flying, every key belongs to creative mode
    // (captured before the game's own input sees it).
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'F8') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.toggle();
          return;
        }
        if (!this.active) return;
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === 'INPUT') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.keys.add(e.code);
        if (e.repeat) return;
        this.key(e.code);
      },
      true
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (!this.active) return;
        e.stopImmediatePropagation();
        this.keys.delete(e.code);
      },
      true
    );
    window.addEventListener('blur', () => this.keys.clear());
    // Look: drag on the world, or move with the mouse captured (Tab).
    d.canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.active) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        this.drag = true;
      },
      true
    );
    window.addEventListener('mouseup', () => (this.drag = false));
    window.addEventListener('mousemove', (e) => {
      if (!this.active || (!this.drag && document.pointerLockElement !== d.canvas)) return;
      this.yaw -= THREE.MathUtils.clamp(e.movementX, -120, 120) * 0.0028;
      this.pitch = THREE.MathUtils.clamp(this.pitch - THREE.MathUtils.clamp(e.movementY, -120, 120) * 0.0028, -1.5, 1.5);
    });
    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        this.speed = THREE.MathUtils.clamp(this.speed * (e.deltaY > 0 ? 1 / 1.2 : 1.2), 1, 400);
        this.refresh();
      },
      { passive: true }
    );
  }

  toggle(on = !this.active) {
    if (on === this.active) return;
    if (on && !this.d.canOpen()) {
      this.d.toast('Creative mode opens in the open world and in the Dark (not underground, indoors, at sea or in a scene).');
      return;
    }
    this.active = on;
    this.keys.clear();
    this.drag = false;
    if (on) {
      // Start from where the camera is, looking where it looks.
      const cam = this.d.camera;
      this.eye.copy(cam.position);
      const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      this.yaw = e.y;
      this.pitch = e.x;
      this.fov = cam.fov;
      this.fovSlider.value = String(Math.round(cam.fov));
      this.focus.copy(this.d.playerPos());
      this.hidden = false;
    } else {
      if (document.pointerLockElement === this.d.canvas) document.exitPointerLock();
      this.d.camera.fov = this.fov || this.d.camera.fov;
      this.d.camera.updateProjectionMatrix();
      this.d.time.paused = false;
    }
    this.panel.hidden = !on || this.hidden;
    (document.getElementById('creative-tag') as HTMLElement).hidden = !on;
    this.d.onToggle(on);
    this.refresh();
  }

  private key(code: string) {
    const d = this.d;
    // (no weather in the Dark)
    if (this.dark && /^Key[CRNX]$/.test(code)) return;
    if (code === 'KeyT') {
      const next = HOURS.find(([, h]) => h > d.time.hour + 0.01) ?? HOURS[0];
      this.setHour(next[1]);
    } else if (code === 'BracketLeft') this.shiftHour(-1);
    else if (code === 'BracketRight') this.shiftHour(1);
    else if (code === 'KeyP') d.time.paused = !d.time.paused;
    else if (code === 'KeyC') {
      const i = SKIES.findIndex(([, k]) => k === d.weather.forced);
      this.setWeather(SKIES[(i + 1) % SKIES.length][1]);
    } else if (code === 'KeyR') this.puddles = !this.puddles;
    else if (code === 'KeyN') this.snowCover = !this.snowCover;
    else if (code === 'KeyX') this.clearSnow();
    else if (code === 'KeyH') this.hide(!this.hidden);
    else if (code === 'KeyG') this.landHere();
    else if (code === 'KeyV') this.cross();
    else if (code === 'Tab') {
      if (document.pointerLockElement === d.canvas) document.exitPointerLock();
      else void d.canvas.requestPointerLock?.();
    } else if (code === 'Escape' && document.pointerLockElement === d.canvas) document.exitPointerLock();
    this.refresh();
  }

  private hide(h: boolean) {
    this.hidden = h;
    this.panel.hidden = !this.active || h;
  }

  private setHour(h: number) {
    // skipTo moves on to the next such hour: within the same day for creative purposes.
    const day = this.d.time.day;
    this.d.time.skipTo(h);
    if (h > this.d.time.hour - 0.001 && this.d.time.day > day && h > 0) this.d.time.day = day;
  }

  private shiftHour(n: number) {
    let h = this.d.time.hour + n;
    if (h < 0) h += 24;
    if (h >= 24) h -= 24;
    const day = this.d.time.day;
    this.d.time.skipTo(h);
    this.d.time.day = day;
  }

  private setWeather(kind: WeatherKind | null) {
    const w = this.d.weather;
    w.forced = kind;
    if (kind) {
      // Clear skies dry the ground; rain wets it (puddles fill with the Puddles toggle).
      if (kind === 'clear' || kind === 'cloudy') w.p.wet = Math.min(w.p.wet, 0.15);
      else if (kind === 'rain' || kind === 'heavyRain' || kind === 'storm') w.p.wet = Math.max(w.p.wet, 0.8);
    }
  }

  private clearSnow() {
    const w = this.d.weather;
    this.snowCover = false;
    w.clearSnow();
    // Falling snow would only lay it again, so the sky clears with it.
    if (w.forced === 'snow' || w.p.snow > 0.08) {
      this.setWeather('clear');
      w.p.snow = 0;
      this.d.toast('Snow cleared, and the sky set to Clear.');
    } else this.d.toast('Snow cleared.');
  }

  private get dark() {
    return !!this.d.dark?.();
  }

  private cross() {
    if (!this.d.cross?.(this.focus)) this.d.toast('You can\'t cross from here just now.');
  }

  private landHere() {
    const at = new THREE.Vector3(this.eye.x, 0, this.eye.z);
    const ground = heightAt(at.x, at.z);
    const water = cameraWaterLevel(at.x, at.z);
    at.y = Math.max(ground, water ?? -1e9) + 0.3;
    this.d.land(at, this.eye);
    this.d.toast('You land where you were looking from.');
    this.toggle(false);
  }

  private refresh() {
    const d = this.d,
      h = d.time.hour;
    this.clock.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    const dark = this.dark;
    this.weatherRow.style.display = dark ? 'none' : '';
    (document.getElementById('creative-tag') as HTMLElement).textContent = dark ? 'CREATIVE · THE DARK' : 'CREATIVE';
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>('button')) {
      if (b.dataset.role === 'cross') b.textContent = dark ? 'Leave the Dark' : 'Enter the Dark';
      if (b.dataset.sky) b.classList.toggle('on', (d.weather.forced ?? 'auto') === b.dataset.sky);
      if (b.dataset.role === 'pause') {
        b.classList.toggle('on', d.time.paused);
        b.textContent = d.time.paused ? 'Clock stopped' : 'Stop clock';
      }
      if (b.dataset.role === 'puddles') b.classList.toggle('on', this.puddles);
      if (b.dataset.role === 'snow') b.classList.toggle('on', this.snowCover);
    }
    this.status.textContent = `${Math.round(this.speed)} m/s · ${Math.round(this.eye.y - heightAt(this.eye.x, this.eye.z))} m up`;
  }

  /** Per frame, after the game's camera: fly, aim the camera, hold the chosen weather. */
  update(dt: number) {
    if (!this.active) return;
    const k = this.keys,
      cam = this.d.camera;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();
    if (k.has('KeyW') || k.has('ArrowUp')) move.add(fwd);
    if (k.has('KeyS') || k.has('ArrowDown')) move.sub(fwd);
    if (k.has('KeyD') || k.has('ArrowRight')) move.add(right);
    if (k.has('KeyA') || k.has('ArrowLeft')) move.sub(right);
    if (k.has('Space') || k.has('KeyE')) move.y += 1;
    if (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyQ')) move.y -= 1;
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') ? 4 : k.has('AltLeft') || k.has('AltRight') ? 0.25 : 1;
    if (move.lengthSq() > 0) this.eye.addScaledVector(move.normalize(), this.speed * boost * Math.min(dt, 0.1));
    // Never below the ground.
    const floor = heightAt(this.eye.x, this.eye.z) + 0.35;
    if (this.eye.y < floor) this.eye.y = floor;
    cam.position.copy(this.eye);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    this.focus.set(this.eye.x, heightAt(this.eye.x, this.eye.z), this.eye.z);
    // Hold what you chose.
    const p = this.d.weather.p;
    if (this.puddles) p.wet = p.pools = 1;
    if (this.snowCover) p.pack = 1;
    this.tick = (this.tick + dt) % 0.25;
    if (this.tick < dt) this.refresh();
  }
  private tick = 0;
}
