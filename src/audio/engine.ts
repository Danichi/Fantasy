// The game's one sound engine. Everything that is heard goes through here:
//
//   effects (blows, voices, spells) ─┐
//   world (wind, rain, fires)  ──────┤ air (muffled under water) ─┐
//   interface (menus) ───────────────┼────────────────────────────┤ master ─ limiter ─ speakers
//   music (score.ts) ────────────────┴────────────────────────────┘
//
// `audio.play('hit.flesh', { at })` plays one of that sound's recordings, placed
// where it happens: quieter, duller and to the side as it is further off, with the
// echo of the place you stand in. How loud and how far each sound carries is in
// mix.ts; the recordings and how they are made in tools/audio. `audio.bed(name)`
// is a loop that is always there and only turned up and down.
import BANK from './bank.json';
import { mixOf } from './mix';
import { TEST_MODE } from '../core/settings';

export type Bus = 'effects' | 'world' | 'interface' | 'music';
export type Space = 'open' | 'forest' | 'room' | 'hall' | 'cave' | 'crypt' | 'dark';
export type SoundKey = keyof typeof BANK.sfx;
export type BedKey = keyof typeof BANK.beds;
type V3 = { x: number; y: number; z: number };

export interface PlayOptions {
  /** where it happens; without it, it is in your ears (menus, your own body) */
  at?: V3 | null;
  /** 1 as mixed. With `at`, distance is taken off by the engine; do not take it off as well. */
  vol?: number;
  /** below 1: deeper and slower */
  pitch?: number;
  /** seconds from now */
  delay?: number;
  /** its volume already says how far off it is: only place it to the side */
  heard?: boolean;
}

// ---- the player's volumes ----
export interface Volumes { master: number; music: number; effects: number; world: number; interface: number }
const SAVED = 'audio';
const DEFAULT: Volumes = { master: 0.8, music: 0.6, effects: 0.8, world: 0.8, interface: 0.7 };
function readVolumes(): Volumes {
  const v = { ...DEFAULT };
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    if (s) for (const k of Object.keys(v) as (keyof Volumes)[]) if (typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 1) v[k] = s[k];
    if (!s && localStorage.getItem('fantasy-rpg-music-muted') === '1') v.music = 0; // (how it was kept before the sliders)
  } catch { /* no storage */ }
  return v;
}
/** Equal steps of the slider sound like equal steps. */
const curve = (v: number) => v * v;

/** How each kind of place answers: seconds the echo lasts, how much of it, how dark it is (Hz). */
const SPACES: Record<Space, [secs: number, wet: number, dark: number]> = {
  open: [0.7, 0.05, 2600],
  forest: [1.1, 0.12, 2200],
  room: [0.45, 0.16, 4200],
  hall: [1.7, 0.26, 3400],
  cave: [2.8, 0.4, 2400],
  crypt: [2.2, 0.32, 2800],
  dark: [3.6, 0.36, 1500],
};
const VOICES = 42;
/** A sound whose recording is still loading after this is let go: late is worse than missing. */
const LATE = 0.22;

interface Voice { key: string; gain: number; end: number; stop(): void }

class Engine {
  readonly volumes = readVolumes();
  /** what has been asked for, by name (the coverage test reads it) */
  readonly heard: Record<string, number> = {};
  /** automated tests ask for sounds but do not play them, unless the page says ?sound */
  readonly off = TEST_MODE && !new URLSearchParams(location.search).has('sound');
  ctx: AudioContext | null = null;
  private bus = {} as Record<Bus, GainNode>;
  private master!: GainNode;
  private air!: BiquadFilterNode;
  private echo!: GainNode;
  private echoes = new Map<Space, { node: ConvolverNode; wet: GainNode; until: number }>();
  private placeNow: Space | null = null;
  private voices: Voice[] = [];
  private files = new Map<string, AudioBuffer | Promise<AudioBuffer | null> | null>();
  private last = new Map<string, { at: number; i: number }>();
  private warmed = new Set<string>();
  private beds = new Map<BedKey, Bed>();
  private ear: V3 = { x: 0, y: 0, z: 0 };
  private right = { x: 1, z: 0 };
  private front = { x: 0, z: -1 };
  private hushed = 1;
  private hidden = 1;

  /**
   * Make sound possible. Browsers stay silent until the first click or key, so
   * this is called on each until it takes; the desktop app may play at once.
   */
  start() {
    if (this.off) return;
    if (!this.ctx) {
      try {
        this.build(new AudioContext({ latencyHint: 'interactive' }));
      } catch {
        return; // no sound card
      }
    }
    if (this.ctx!.state === 'suspended') void this.ctx!.resume().catch(() => {});
  }
  get running() {
    return this.ctx?.state === 'running';
  }

  private build(c: AudioContext) {
    this.ctx = c;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    this.master = c.createGain();
    this.master.connect(limiter).connect(c.destination);
    this.air = c.createBiquadFilter();
    this.air.type = 'lowpass';
    this.air.frequency.value = 20000;
    this.air.connect(this.master);
    for (const b of ['effects', 'world', 'interface', 'music'] as Bus[]) {
      this.bus[b] = c.createGain();
      this.bus[b].connect(b === 'effects' || b === 'world' ? this.air : this.master);
    }
    this.echo = c.createGain();
    this.level(0);
    this.place('open');
    addEventListener('visibilitychange', () => {
      this.hidden = document.hidden ? 0 : 1;
      this.level(0.3);
    });
    void this.warm('ui', 'step', 'move', 'swing', 'hit', 'guard', 'hero', 'weapon');
  }

  // ---- volumes ----
  setVolume(k: keyof Volumes, v: number) {
    this.volumes[k] = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem(SAVED, JSON.stringify(this.volumes));
      localStorage.removeItem('fantasy-rpg-music-muted');
    } catch { /* lasts until the game closes */ }
    this.level(0.05);
  }
  private level(secs: number) {
    if (!this.ctx) return;
    const v = this.volumes, set = (g: GainNode, to: number) => this.ramp(g.gain, to, secs);
    set(this.master, curve(v.master) * 3.8 * this.hidden);
    set(this.bus.effects, curve(v.effects) * this.hushed);
    set(this.bus.world, curve(v.world) * this.hushed);
    set(this.bus.interface, curve(v.interface));
    set(this.bus.music, curve(v.music));
  }
  private ramp(p: AudioParam, to: number, secs: number) {
    const t = this.ctx!.currentTime;
    p.cancelScheduledValues(t);
    if (secs <= 0) p.setValueAtTime(to, t);
    else p.setTargetAtTime(to, t, secs / 3);
  }
  /** While the game is paused the world falls quiet (menus and music do not). */
  get quiet() {
    return this.hushed;
  }
  hush(on: boolean) {
    const h = on ? 0.12 : 1;
    if (h === this.hushed) return;
    this.hushed = h;
    this.level(0.5);
  }
  private wet = false;
  /** Head under water: the world is dull. */
  underwater(on: boolean) {
    if (!this.ctx || on === this.wet) return;
    this.wet = on;
    this.ramp(this.air.frequency, on ? 520 : 20000, 0.35);
  }
  /** Where the sound leaves for other parts of the engine: the music, and what is still made in code. */
  out(b: Bus): { c: AudioContext; o: GainNode } | null {
    return this.ctx && this.running ? { c: this.ctx, o: this.bus[b] } : null;
  }

  // ---- where you are ----
  /** Once a frame: your head, and which way you look. */
  listen(ear: V3, right: V3) {
    this.ear.x = ear.x;
    this.ear.y = ear.y;
    this.ear.z = ear.z;
    const l = Math.hypot(right.x, right.z) || 1;
    this.right.x = right.x / l;
    this.right.z = right.z / l;
    this.front.x = this.right.z;
    this.front.z = -this.right.x;
  }
  distance(at: V3) {
    return Math.hypot(at.x - this.ear.x, (at.y - this.ear.y) * 0.8, at.z - this.ear.z);
  }
  /** -1 left .. 1 right */
  side(at: V3) {
    const dx = at.x - this.ear.x, dz = at.z - this.ear.z, d = Math.hypot(dx, dz);
    // (within arm's reach a sound is all round you, not hard to one side)
    return d < 0.01 ? 0 : ((dx * this.right.x + dz * this.right.z) / d) * Math.min(1, d / 3) * 0.85;
  }
  /** The echo of this kind of place. */
  place(s: Space) {
    if (!this.ctx || s === this.placeNow) return;
    const c = this.ctx, [secs, wet, dark] = SPACES[s];
    let e = this.echoes.get(s);
    if (!e) {
      const node = c.createConvolver(), g = c.createGain();
      g.gain.value = 0;
      node.buffer = room(c, secs, dark);
      node.connect(g).connect(this.air);
      this.echoes.set(s, (e = { node, wet: g, until: 0 }));
    }
    for (const [k, o] of this.echoes) {
      const on = k === s;
      if (on) this.echo.connect(o.node);
      else if (k === this.placeNow) {
        // (its tail rings out, then it costs nothing)
        const gone = o.node;
        setTimeout(() => this.placeNow !== k && this.echo.disconnect(gone), 1500);
      }
      this.ramp(o.wet.gain, on ? wet : 0, 1.2);
    }
    this.placeNow = s;
  }

  // ---- recordings ----
  private file(path: string): AudioBuffer | Promise<AudioBuffer | null> | null {
    const have = this.files.get(path);
    if (have !== undefined) return have;
    const c = this.ctx!;
    const p = fetch(path)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((b) => (this.files.set(path, b), b))
      .catch((e) => {
        console.warn(`[audio] ${path}: ${e}`);
        this.files.set(path, null);
        return null;
      });
    this.files.set(path, p);
    return p;
  }
  private forget(path: string) {
    this.files.delete(path);
  }
  /** Fetch whole families ahead of need ('wolf', 'fire'), a few files at a time. */
  async warm(...groups: string[]) {
    if (!this.ctx) return;
    const list: string[] = [];
    for (const g of groups) {
      if (this.warmed.has(g)) continue;
      this.warmed.add(g);
      for (const k of Object.keys(BANK.sfx)) if (k === g || k.startsWith(g + '.')) (BANK.sfx as Record<string, number[]>)[k].forEach((_, i) => list.push(url(k, i)));
    }
    const next = async (): Promise<void> => {
      const p = list.shift();
      if (p) return void (await this.file(p)), next();
    };
    await Promise.all([next(), next(), next()]);
  }

  // ---- one sound ----
  play(key: SoundKey, o: PlayOptions = {}) {
    this.heard[key] = (this.heard[key] ?? 0) + 1;
    const c = this.ctx;
    if (!c || !this.running || !this.hidden) return;
    const takes = (BANK.sfx as Record<string, number[]>)[key], m = mixOf(key), now = c.currentTime;
    let gain = (o.vol ?? 1) * m.gain, d = 0;
    if (o.at) {
      d = this.distance(o.at);
      if (!o.heard) {
        if (d > m.far) return;
        // Halves with each doubling beyond `near`, and is gone at `far`.
        gain *= (m.near / Math.max(m.near, d)) * Math.min(1, (m.far - d) / (m.far * 0.3));
      }
    }
    if (gain < 0.004) return;
    const prev = this.last.get(key);
    if (prev && now + (o.delay ?? 0) - prev.at < m.gap) return;
    // Never the same take twice running.
    let i = Math.floor(Math.random() * takes.length);
    if (prev && takes.length > 1 && i === prev.i) i = (i + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    this.last.set(key, { at: now + (o.delay ?? 0), i });
    const buf = this.file(url(key, i));
    if (!buf) return;
    if (buf instanceof Promise) {
      void this.warm(key.split('.')[0]);
      void buf.then((b) => b && c.currentTime - now < LATE + takes[i] * 0.15 && this.voice(key, b, gain, d, o));
    } else this.voice(key, buf, gain, d, o);
  }
  private voice(key: SoundKey, buf: AudioBuffer, gain: number, d: number, o: PlayOptions) {
    const c = this.ctx!, m = mixOf(key), t = c.currentTime + (o.delay ?? 0);
    this.voices = this.voices.filter((v) => v.end > c.currentTime);
    const same = this.voices.filter((v) => v.key === key);
    if (same.length >= m.most) same.reduce((a, b) => (a.gain < b.gain ? a : b)).stop();
    if (this.voices.length >= VOICES) {
      const quiet = this.voices.reduce((a, b) => (a.gain < b.gain ? a : b));
      if (quiet.gain > gain) return;
      quiet.stop();
    }
    const src = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner();
    src.buffer = buf;
    src.playbackRate.value = (o.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * m.vary);
    g.gain.value = gain * (1 - Math.random() * 0.12);
    let tail: AudioNode = src;
    // Air takes the edge off what is far, and a little off what is behind you.
    const behind = o.at ? Math.max(0, -((o.at.x - this.ear.x) * this.front.x + (o.at.z - this.ear.z) * this.front.z) / Math.max(3, d)) : 0;
    if (d > 10 || behind > 0.3) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(700, 16000 * Math.exp(-Math.max(0, d - 8) / 45) * (1 - behind * 0.45));
      tail = tail.connect(lp);
    }
    tail.connect(g).connect(pan);
    pan.pan.value = o.at ? this.side(o.at) : 0;
    pan.connect(this.bus[m.bus]);
    if (m.wet > 0 && m.bus !== 'interface' && m.bus !== 'music') {
      const send = c.createGain();
      // (far sounds are more echo than sound)
      send.gain.value = m.wet * Math.min(2, 1 + d / 30);
      pan.connect(send).connect(this.echo);
    }
    const stop = () => {
      g.gain.setTargetAtTime(0, c.currentTime, 0.02);
      src.stop(c.currentTime + 0.1);
      v.end = 0;
    };
    const v: Voice = { key, gain, end: t + buf.duration / src.playbackRate.value, stop };
    this.voices.push(v);
    src.onended = () => (g.disconnect(), pan.disconnect());
    src.start(t);
  }
  /** Cut off every sounding voice of a family (a boss's roar as it dies). */
  silence(group: string) {
    for (const v of this.voices) if (v.end && v.key.startsWith(group)) v.stop();
  }

  // ---- loops ----
  bed(key: BedKey): Bed {
    let b = this.beds.get(key);
    if (!b) this.beds.set(key, (b = new Bed(key)));
    return b;
  }
  /** Once a frame: loops ease to where they were set. */
  update(dt: number) {
    if (!this.ctx || !this.running) return;
    for (const b of this.beds.values()) b.update(dt, this.ctx, this.bus.world, (p) => this.file(p), (p) => this.forget(p));
  }
  /** What is sounding now (tests, the sound meter). */
  get now() {
    return { voices: this.voices.filter((v) => this.ctx && v.end > this.ctx.currentTime).map((v) => v.key), beds: [...this.beds].filter(([, b]) => b.level > 0.003).map(([k, b]) => [k, +b.level.toFixed(3)] as const), place: this.placeNow };
  }
}

const url = (key: string, i: number) => {
  const [g, n] = key.split('.');
  return `/assets/audio/sfx/${g}/${n ?? g}-${i + 1}.ogg`;
};

/** A place's echo: noise dying away, darker as it goes, after a few first bounces. */
function room(c: AudioContext, secs: number, dark: number) {
  const n = Math.ceil(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n, a = 1 - Math.exp((-2 * Math.PI * dark * (1 - k * 0.7)) / c.sampleRate);
      y += ((Math.random() * 2 - 1) * Math.exp(-6.2 * k) - y) * a;
      d[i] = i < c.sampleRate * 0.006 ? 0 : y;
    }
    for (let k = 1; k <= 5; k++) d[Math.min(n - 1, Math.floor(c.sampleRate * secs * (0.012 * k + Math.random() * 0.03)))] += 0.5 / k;
  }
  return b;
}

/** A loop: turned up and down, never restarted. Two readings of it, half a lap apart, make it wide. */
class Bed {
  level = 0;
  private want = 0;
  private pan = 0;
  private dull = 20000;
  private ease = 1.2;
  private idle = 0;
  private nodes: { srcs: AudioBufferSourceNode[]; gain: GainNode; lp: BiquadFilterNode; pan: StereoPannerNode } | null = null;
  constructor(readonly key: BedKey) {}
  /** `ease`: seconds to get there. `pan` narrows it to a side; `dull` is a wall between you and it (Hz). */
  set(level: number, pan = 0, dull = 20000, ease = 1.2) {
    this.want = Math.max(0, level);
    this.pan = pan;
    this.dull = dull;
    this.ease = ease;
  }
  update(dt: number, c: AudioContext, to: AudioNode, file: (p: string) => AudioBuffer | Promise<AudioBuffer | null> | null, forget: (p: string) => void) {
    const path = `/assets/audio/beds/${this.key}.ogg`;
    if (!this.nodes) {
      this.level = 0;
      if (this.want < 0.003) return;
      const buf = file(path);
      if (!(buf instanceof AudioBuffer)) return;
      const gain = c.createGain(), lp = c.createBiquadFilter(), pan = c.createStereoPanner();
      gain.gain.value = 0;
      lp.type = 'lowpass';
      lp.frequency.value = this.dull;
      gain.connect(lp).connect(pan).connect(to);
      const start = Math.random() * buf.duration;
      const srcs = [-0.7, 0.7].map((side, k) => {
        const s = c.createBufferSource(), p = c.createStereoPanner();
        s.buffer = buf;
        s.loop = true;
        p.pan.value = side;
        s.connect(p).connect(gain);
        s.start(0, (start + (k * buf.duration) / 2) % buf.duration);
        return s;
      });
      this.nodes = { srcs, gain, lp, pan };
    }
    const n = this.nodes, k = 1 - Math.exp(-dt / Math.max(0.02, this.ease / 2.5));
    this.level += (this.want - this.level) * k;
    n.gain.gain.value = this.level;
    n.pan.pan.value += (this.pan - n.pan.pan.value) * k;
    n.lp.frequency.value += (this.dull - n.lp.frequency.value) * k;
    this.idle = this.want < 0.003 && this.level < 0.003 ? this.idle + dt : 0;
    if (this.idle > 20) {
      // Long gone: stop it and give the memory back.
      for (const s of n.srcs) s.stop();
      n.pan.disconnect();
      this.nodes = null;
      this.idle = 0;
      forget(path);
    }
  }
}

export const audio = new Engine();
