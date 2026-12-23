import type * as THREE from 'three';
import type { DialogueOption } from '../../ui/dialogue';

// What road life needs from the rest of the game. Built early (before the
// HUD exists) with stubs, then filled in by main.ts, the
// same way the Crown Road's hooks are.

export interface RoadLifeHooks {
  toast(msg: string): void;
  /** open the dialogue box */
  talk(who: string, title: string, text: string, opts: DialogueOption[]): void;
  close(): void;
  dialogueOpen(): boolean;
  give(item: string, n: number): void;
  take(item: string, n: number): void;
  count(item: string): number;
  /** add gold (negative spends) */
  gold(n: number): void;
  goldNow(): number;
  xp(n: number): void;
  hour(): number;
  day(): number;
  /** the saved world flags (road life keeps its state under 'rl:' keys) */
  flags: Record<string, boolean | number | string>;
  save(): void;
  camera(): THREE.Camera | null;
  /** the big region-name card (proclamations, the view from the Prospect) */
  card(title: string, sub: string): void;
}

export const stubHooks = (): RoadLifeHooks => ({
  toast: () => {}, talk: () => {}, close: () => {}, dialogueOpen: () => false,
  give: () => {}, take: () => {}, count: () => 0, gold: () => {}, goldNow: () => 0, xp: () => {},
  hour: () => 12, day: () => 1, flags: {}, save: () => {}, camera: () => null,
  card: () => {},
});

/** Road renown: what the road's people think of you, from deeds on the road. */
export const RENOWN_RANKS: [number, string][] = [[0, 'a stranger on the road'], [6, 'a known face'], [15, 'a Friend of the Road'], [32, 'a Champion of the Highway']];

export class Renown {
  constructor(private hooks: RoadLifeHooks) {}

  get value() {
    return Number(this.hooks.flags['rl:renown'] ?? 0);
  }

  get rank() {
    let r = RENOWN_RANKS[0][1];
    for (const [n, name] of RENOWN_RANKS) if (this.value >= n) r = name;
    return r;
  }

  /** 0 stranger, 1 known, 2 friend, 3 champion */
  get tier() {
    let t = 0;
    RENOWN_RANKS.forEach(([n], i) => this.value >= n && (t = i));
    return t;
  }

  add(n: number, why?: string) {
    const before = this.tier;
    this.hooks.flags['rl:renown'] = Number(this.hooks.flags['rl:renown'] ?? 0) + n;
    if (why) this.hooks.toast(`${why}  (road renown +${n})`);
    if (this.tier > before) this.hooks.toast(`On the roads you are now ${this.rank}.`);
  }
}
