import * as THREE from 'three';
import { ISLANDS } from '../islands/layout';
import { surveyHeightAt } from '../terrainHeight';
import { SEA_LEVEL } from '../worldMap';
import { sunk } from './horizon';
import { formatDistance } from './runtime';
import type { Ship } from './ship';
import { forecast, outflowAt, STORMS, type StormCell } from './seaState';

// Eyes on the horizon (docs/design/sailing.md §9). You find places by seeing them:
// a smudge on the edge of the sea goes on your chart in pencil, with no name; put a
// glass on it, or sail up to it, and it gets one. Weather is called the same way, from
// what can be seen of it: where it is, whether it's coming, and how long you've got.

export interface Sight { id: string; name: string; x: number; z: number; r: number; /** height of the treetops */ top: number }
export const SIGHTS: Sight[] = ISLANDS.map((i) => ({ id: i.id, name: i.name, x: i.at[0], z: i.at[1], r: i.extent * 0.5, top: i.h + 9 }));

/** What the glass can be pointed at. */
export interface Subject { id: string; x: number; y: number; z: number; /** how big, for finding it */ r: number; /** what it is at a glance, and when you've had a good look */ first: string; then: string; more?: string }
export interface LookoutHooks {
  /** someone aboard sings out (or you notice it yourself) */
  call(text: string, crew: boolean): void;
  /** pencil it on the chart */
  sketch(x: number, z: number, r: number): void;
  xp(n: number, why?: string): void;
  shake(n: number): void;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Where something lies from the ship, as a sailor says it. */
export function bearing(ship: { pos: THREE.Vector3; yaw: number }, x: number, z: number) {
  const rel = wrap(Math.atan2(x - ship.pos.x, z - ship.pos.z) - ship.yaw), a = Math.abs(rel), side = rel > 0 ? 'port' : 'starboard';
  return a < 0.14 ? 'dead ahead' : a < 0.42 ? `fine on the ${side} bow` : a < 1.2 ? `on the ${side} bow` : a < 1.95 ? `on the ${side} beam` : a < 2.8 ? `on the ${side} quarter` : 'dead astern';
}
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Compass point of a direction on the map (north is -z). */
export const compass = (dx: number, dz: number) => DIRS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
const KIND = { squall: 'squall', gale: 'gale', fog: 'fog bank' } as const;
const minutes = (s: number) => (s < 50 ? 'under a minute' : s < 90 ? 'a minute' : `${['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][Math.min(8, Math.round(s / 60) - 2)]} minutes`);
/** What a cell is going to do to a ship on this course. */
export function outlook(c: StormCell, s: { pos: THREE.Vector3; yaw: number; speed: number }) {
  const f = forecast(c, s.pos.x, s.pos.z, Math.sin(s.yaw) * s.speed, Math.cos(s.yaw) * s.speed), what = KIND[c.kind ?? 'gale'];
  if (f.eta === 0) return { ...f, what, will: 'You\'re in it.' };
  return { ...f, what, will: f.eta < 600 ? `On us in about ${minutes(f.eta)}.` : 'It should pass us by.' };
}

interface Told { said?: boolean; lull?: boolean; gust?: boolean }
export class Lookout {
  /** 1 raised (a shape on the horizon), 2 known by name */
  readonly seen = new Map<string, 1 | 2>();
  private t = 0; private look = new Map<string, number>(); private told = new WeakMap<StormCell, Told>();
  private quiet = 0; private queue: { text: string; crew: boolean }[] = [];
  /** in the glass: what's in the middle of it, and how long you've held it there */
  subject: Subject | null = null; study = 0;
  constructor(private hooks: LookoutHooks) {}

  /** Can a thing this tall be made out over this much sea? */
  static visible(top: number, d: number, clear: number, keen = 1) { return (top - sunk(d)) / d > 0.0046 / (keen * Math.max(0.05, clear)); }
  private hidden(eye: THREE.Vector3, s: Sight, d: number) {
    const y1 = s.top - sunk(d), n = Math.min(40, Math.ceil(d / 90));
    for (let i = 1; i < n; i++) { const k = i / n; if (k * d > d - s.r * 1.1) break; const at = d * k; if (surveyHeightAt(eye.x + (s.x - eye.x) * k, eye.z + (s.z - eye.z) * k) - SEA_LEVEL - sunk(at) > eye.y + (y1 - eye.y) * k + 1) return true; }
    return false;
  }

  /**
   * `keen` is how good the eyes aloft are, `crew` whether there are any; `clear` how far
   * the air lets anyone see (1 a fine day, near 0 in fog); `dir` where you're looking.
   */
  update(dt: number, ship: Ship, o: { crew: boolean; keen: number; clear: number; eye: THREE.Vector3; dir: THREE.Vector3; glass: boolean; subjects: () => Subject[] }) {
    this.quiet -= dt; this.t -= dt;
    if (this.quiet <= 0 && this.queue.length) { const c = this.queue.shift()!; this.hooks.call(c.text, c.crew); this.quiet = 5; }
    this.weather(ship, o.crew, o.keen);
    if (o.glass) this.focus(dt, ship, o); else { this.subject = null; this.study = 0; }
    if (this.t > 0) return;
    this.t = 0.5;
    const eye = V.set(ship.pos.x, Math.max(4, ship.def.deckY + ship.length * 0.6), ship.pos.z);
    for (const s of SIGHTS) {
      const was = this.seen.get(s.id); if (was === 2) continue;
      const d = Math.hypot(s.x - eye.x, s.z - eye.z);
      if (d < s.r + 220) { this.name(s, ship, o.crew); continue; }
      if (was || !Lookout.visible(s.top, d, o.clear, o.keen) || this.hidden(eye, s, d)) continue;
      // Your own eyes have to be turned that way; the masthead's are turned every way.
      const off = Math.acos(Math.max(-1, Math.min(1, ((s.x - eye.x) * o.dir.x + (s.z - eye.z) * o.dir.z) / (d * (Math.hypot(o.dir.x, o.dir.z) || 1))))), mine = off < Math.max(o.glass ? 0.1 : 0.45, s.r / d);
      const n = (this.look.get(s.id) ?? 0) + (mine ? 1 : o.crew ? 0.34 : -1); this.look.set(s.id, Math.max(0, n));
      if (n >= 3) { this.raise(s); this.say(o.crew ? `Land ho! ${cap(bearing(ship, s.x, s.z))}!` : `Land, ${bearing(ship, s.x, s.z)}.`, o.crew); }
    }
  }
  /** On the chart in pencil. */
  raise(s: Sight) {
    if (this.seen.has(s.id)) return false;
    this.seen.set(s.id, 1); this.look.delete(s.id); this.hooks.sketch(s.x, s.z, s.r + 120); this.hooks.xp(8, 'raised new land');
    return true;
  }
  name(s: Sight, ship: Ship | null = null, crew = false) {
    if (this.seen.get(s.id) === 2) return;
    this.raise(s); this.seen.set(s.id, 2); this.hooks.xp(12);
    if (ship) this.say(crew ? `That's ${s.name}, ${bearing(ship, s.x, s.z)}.` : `You know it now: ${s.name}.`, crew);
  }
  private say(text: string, crew: boolean) { if (this.queue.length < 3) this.queue.push({ text, crew }); }

  /** Weather, called once as it comes up, and again as it breathes in and lets go. */
  private weather(ship: Ship, crew: boolean, keen: number) {
    for (const c of STORMS) {
      let m = this.told.get(c); if (!m) this.told.set(c, (m = {}));
      const d = Math.hypot(c.x - ship.pos.x, c.z - ship.pos.z);
      if (!m.said) {
        if (d < c.r) { m.said = true; continue; }
        if (d - c.r > (crew ? 1100 : 750) * keen || (c.age ?? 99) < 12) continue;
        m.said = true; const o = outlook(c, ship), coming = o.eta < 600;
        const what = c.kind === 'fog' ? 'Fog bank' : c.kind === 'squall' ? 'Squall' : 'Heavy weather';
        this.queue.unshift({ crew, text: `${what} ${bearing(ship, c.x, c.z)}! ${coming ? `${o.will} ${c.kind === 'fog' ? 'Mark your heading while you can see.' : 'Reef, or run for it!'}` : 'It should pass us by.'}` });
        continue;
      }
      if (c.kind === 'fog' || d > c.r * 2.2 || (m.lull && m.gust)) continue;
      const air = outflowAt(ship.pos.x, ship.pos.z, AIR);
      if (!m.lull && air.lull > 0.35 && air.gust < 0.05) { m.lull = true; this.queue.unshift({ crew, text: 'The wind\'s dropped. That\'s it drawing breath...' }); }
      if (!m.gust && air.gust > 0.4) { m.gust = m.lull = true; this.quiet = 0; this.queue.unshift({ crew, text: 'Here it comes! Hold on!' }); this.hooks.shake(0.35); }
    }
  }

  private focus(dt: number, ship: Ship, o: { clear: number; keen: number; crew: boolean; eye: THREE.Vector3; dir: THREE.Vector3; subjects: () => Subject[] }) {
    let best: Subject | null = null, bq = 1;
    const consider = (s: Subject) => {
      D.set(s.x - o.eye.x, 0, s.z - o.eye.z); const d = D.length(); D.y = s.y - sunk(d) - o.eye.y;
      // (In the glass, that is: not merely somewhere above or below it.)
      if (Math.abs(Math.asin(D.y / Math.hypot(d, D.y)) - Math.asin(o.dir.y)) > 0.07 + Math.max(0, s.y) / Math.max(d, 1)) return;
      const off = D.normalize().angleTo(o.dir), q = off / Math.max(0.022, Math.min(0.16, (s.r / d) * 1.1));
      if (q < bq) { bq = q; best = s; }
    };
    for (const s of o.subjects()) consider(s);
    for (const s of SIGHTS) {
      const d = Math.hypot(s.x - o.eye.x, s.z - o.eye.z);
      if (!Lookout.visible(s.top, d, o.clear, o.keen * 1.8)) continue;
      const known = this.seen.get(s.id) === 2;
      consider({ id: s.id, x: s.x, y: SEA_LEVEL + s.top * 0.4, z: s.z, r: s.r, first: known ? s.name : 'Land', then: s.name });
    }
    for (const [i, c] of STORMS.entries()) { const w = outlook(c, ship); consider({ id: 'cell' + i, x: c.x, y: 60, z: c.z, r: c.r * 0.6, first: cap(w.what), then: cap(w.what), more: `${formatDistance(w.edge)} off. ${w.will}` }); }
    const b = best as Subject | null;
    if (b && this.subject?.id === b.id) this.study += dt; else this.study = 0;
    this.subject = b;
    if (b && this.study > 1) { const s = SIGHTS.find((q) => q.id === b.id); if (s && !this.hidden(o.eye, s, Math.hypot(s.x - o.eye.x, s.z - o.eye.z))) this.name(s, ship, false); }
  }
  /** The words under the glass. */
  caption(ship: Ship): { title: string; text: string } | null {
    const s = this.subject; if (!s) return null;
    const d = Math.hypot(s.x - ship.pos.x, s.z - ship.pos.z), long = this.study > 1;
    return { title: long ? s.then : s.first, text: `${long && s.more ? `${s.more} ` : ''}${s.id.startsWith('cell') && long ? '' : `${formatDistance(d)}, `}${bearing(ship, s.x, s.z)}`.trim() };
  }

  /** The chart's marks: a query where you've only seen it, its name where you know it. */
  marks() { return SIGHTS.filter((s) => this.seen.has(s.id)).map((s) => ({ x: s.x, z: s.z, kind: 'isle' as const, label: this.seen.get(s.id) === 2 ? s.name : 'Unknown land' })); }
  toJSON() { return [...this.seen]; }
  fromJSON(d?: [string, 1 | 2][]) { this.seen.clear(); this.look.clear(); this.queue = []; this.quiet = 0; this.told = new WeakMap(); for (const [id, n] of d ?? []) this.seen.set(id, n); }
}
const V = new THREE.Vector3(), D = new THREE.Vector3(), AIR = { gust: 0, lull: 0, x: 0, z: 0 };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The brass and the glass: a round field with the world blacked out about it, and a line of writing underneath. */
export class SpyglassView {
  private el = document.createElement('div'); private words = document.createElement('div'); private last = '';
  constructor(root: HTMLElement = document.getElementById('ui') ?? document.body) {
    this.el.className = 'spyglass'; this.words.className = 'spyglass-words';
    this.el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;transition:opacity .16s;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 36vmin,rgba(20,12,4,.42) 37.6vmin,#8a6a34 38vmin,#e2bf74 38.7vmin,#7c5a28 39.6vmin,#1a120a 40.4vmin,#050403 43vmin)';
    this.words.style.cssText = 'position:absolute;left:50%;top:calc(50% + 12vmin);transform:translateX(-50%);width:50vmin;text-align:center;color:#edece8;font:500 17px/1.3 Alegreya Sans,sans-serif;text-shadow:0 1px 3px #000,0 0 8px #000';
    this.words.setAttribute('role', 'status'); this.el.append(this.words); root.append(this.el);
  }
  show(on: boolean, c: { title: string; text: string } | null) {
    this.el.style.opacity = on ? '1' : '0';
    const html = on && c ? `<div style="font-size:21px">${esc(c.title)}</div><div style="font-weight:500;opacity:.9">${esc(c.text)}</div>` : '';
    if (html !== this.last) this.words.innerHTML = this.last = html;
  }
}
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
