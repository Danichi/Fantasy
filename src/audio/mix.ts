// How loud each sound is, how far it carries, and which slider it belongs to.
// The recordings are all levelled alike (tools/audio/build.py), so `gain` is the
// whole of the mix: 1 is as loud as anything gets. A name takes its family's line
// ('hit') and then its own ('hit.crit').
import type { Bus } from './engine';

export interface Mix {
  gain: number;
  /** metres within which it is full strength, and at which it is gone */
  near: number;
  far: number;
  /** how much its pitch wanders from one time to the next */
  vary: number;
  /** most at once, and least seconds between two */
  most: number;
  gap: number;
  bus: Bus;
  /** how much of the place's echo it takes */
  wet: number;
}
const BASE: Mix = { gain: 0.5, near: 4, far: 45, vary: 0.05, most: 5, gap: 0.03, bus: 'effects', wet: 1 };
const M: Record<string, Partial<Mix>> = {
  step: { gain: 0.17, near: 2.5, far: 26, vary: 0.07, most: 8, wet: 0.8 },
  'step.grass': { gain: 0.15 },
  'step.stone': { gain: 0.2 },
  'step.snow': { gain: 0.24 },
  'step.water': { gain: 0.24 },
  'step.armour': { gain: 0.07 },
  move: { gain: 0.2, near: 2.5, far: 18 },
  'move.roll': { gain: 0.36 },
  'move.land': { gain: 0.36 },
  swing: { gain: 0.34, near: 3, far: 26, vary: 0.08 },
  'swing.heavy': { gain: 0.5 },
  'swing.blade': { gain: 0.11 },
  weapon: { gain: 0.26, near: 3, far: 20 },
  bow: { gain: 0.42, far: 40 },
  'bow.draw': { gain: 0.26 },
  'bow.nock': { gain: 0.14 },
  arrow: { gain: 0.42, far: 40 },
  'arrow.fly': { gain: 0.3, near: 2.5, far: 14 },
  hit: { gain: 0.62, near: 5, far: 50, vary: 0.07, gap: 0.04 },
  'hit.heavy': { gain: 0.8 },
  'hit.crit': { gain: 0.6 },
  'hit.ground': { gain: 0.8, near: 8, far: 80 },
  'hit.ghost': { gain: 0.4 },
  guard: { gain: 0.6, near: 5, far: 55 },
  'guard.perfect': { gain: 0.8 },
  'guard.break': { gain: 0.8 },
  stance: { gain: 0.85, near: 8, far: 60 },
  hero: { gain: 0.36, most: 2, vary: 0.04, wet: 0.5 },
  'hero.hurt': { gain: 0.5, gap: 0.35 },
  'hero.die': { gain: 0.65 },
  'hero.effort': { gain: 0.24, gap: 0.5 },
  'hero.heavy': { gain: 0.38, gap: 0.5 },
  'hero.jump': { gain: 0.24 },
  'hero.breath': { gain: 0.2, gap: 0.8 },
  'hero.heartbeat': { gain: 0.6, wet: 0, vary: 0 },
  orc: { gain: 0.55, near: 6, far: 60, vary: 0.08, most: 3 },
  'orc.idle': { gain: 0.34, near: 4, far: 32 },
  'orc.taunt': { gain: 0.6, most: 1, gap: 6 },
  warlord: { gain: 0.85, near: 10, far: 90, vary: 0.05, most: 2 },
  'warlord.idle': { gain: 0.5, far: 50 },
  wolf: { gain: 0.5, near: 5, far: 50, vary: 0.08, most: 3 },
  'wolf.idle': { gain: 0.36, far: 32 },
  'wolf.howl': { gain: 0.5, near: 22, far: 320, most: 3, gap: 0.6, vary: 0.04, wet: 1.4 },
  beast: { gain: 0.55, near: 6, far: 55, vary: 0.09, most: 3 },
  'beast.idle': { gain: 0.34, far: 34 },
  'beast.roar': { gain: 0.8, near: 12, far: 120, most: 2 },
  huge: { gain: 0.9, near: 16, far: 170, vary: 0.05, most: 2 },
  boar: { gain: 0.5, near: 5, far: 45, vary: 0.08 },
  bones: { gain: 0.42, near: 5, far: 42, vary: 0.09 },
  'bones.move': { gain: 0.16, near: 3, far: 22, most: 6 },
  'bones.idle': { gain: 0.28 },
  zombie: { gain: 0.46, near: 5, far: 42, vary: 0.09, most: 3 },
  'zombie.idle': { gain: 0.3 },
  ghost: { gain: 0.45, near: 6, far: 55, wet: 1.8 },
  goblin: { gain: 0.45, near: 5, far: 42, vary: 0.1 },
  spider: { gain: 0.4, near: 4, far: 34, vary: 0.1 },
  slime: { gain: 0.38, near: 4, far: 32, vary: 0.12 },
  'slime.move': { gain: 0.24 },
  bat: { gain: 0.34, near: 4, far: 34, vary: 0.1 },
  'bat.wing': { gain: 0.16, far: 14 },
  rat: { gain: 0.3, near: 4, far: 26, vary: 0.12 },
  bandit: { gain: 0.5, near: 5, far: 48, vary: 0.07 },
  stone: { gain: 0.7, near: 8, far: 70 },
  fire: { gain: 0.6, near: 6, far: 65 },
  'fire.big': { gain: 0.95, near: 14, far: 140 },
  ice: { gain: 0.55, near: 6, far: 55 },
  shock: { gain: 0.6, near: 6, far: 70 },
  holy: { gain: 0.42, near: 6, far: 45 },
  dark: { gain: 0.5, near: 6, far: 60 },
  arcane: { gain: 0.48, near: 6, far: 50 },
  wind: { gain: 0.5, near: 6, far: 50 },
  earth: { gain: 0.62, near: 8, far: 70 },
  blink: { gain: 0.45, near: 6, far: 50 },
  door: { gain: 0.5, near: 4, far: 30 },
  gate: { gain: 0.7, near: 8, far: 70 },
  chest: { gain: 0.55, near: 4, far: 25 },
  lock: { gain: 0.4, near: 3, far: 14 },
  lever: { gain: 0.55, near: 5, far: 30 },
  break: { gain: 0.65, near: 6, far: 50 },
  coin: { gain: 0.24, gap: 0.05, wet: 0.3, most: 4 },
  coins: { gain: 0.36, wet: 0.3 },
  gem: { gain: 0.2, gap: 0.06, wet: 0.3 },
  pickup: { gain: 0.34, wet: 0.3 },
  herb: { gain: 0.38, near: 3, far: 14 },
  twig: { gain: 0.3, near: 3, far: 22 },
  mine: { gain: 0.6, near: 6, far: 70 },
  chop: { gain: 0.6, near: 6, far: 70 },
  tree: { gain: 0.8, near: 12, far: 120 },
  smith: { gain: 0.42, near: 6, far: 75 },
  craft: { gain: 0.42, near: 4, far: 30 },
  brew: { gain: 0.4, near: 3, far: 16 },
  glass: { gain: 0.3, near: 3, far: 16 },
  cook: { gain: 0.4, near: 3, far: 16 },
  fish: { gain: 0.45, near: 4, far: 25 },
  splash: { gain: 0.6, near: 5, far: 45 },
  'splash.small': { gain: 0.42, far: 30 },
  swim: { gain: 0.3, near: 3, far: 20 },
  rock: { gain: 0.7, near: 10, far: 90 },
  explosion: { gain: 0.6, near: 60, far: 500, bus: 'world' },
  bell: { gain: 0.4, near: 26, far: 260, vary: 0, bus: 'world' },
  gong: { gain: 0.6, near: 15, far: 160, vary: 0 },
  war: { gain: 0.6, near: 30, far: 420, vary: 0, most: 1 },
  'war.horn': { gain: 0.8, gap: 2 },
  raid: { gain: 0.8, near: 40, far: 500, vary: 0, most: 1 },
  quake: { gain: 0.8, near: 20, far: 160, most: 2, gap: 0.3 },
  bird: { gain: 0.2, near: 8, far: 60, vary: 0.09, bus: 'world' },
  gull: { gain: 0.26, near: 12, far: 110, vary: 0.06, bus: 'world' },
  owl: { gain: 0.24, near: 14, far: 130, vary: 0.04, bus: 'world', wet: 1.5 },
  frog: { gain: 0.16, near: 6, far: 40, vary: 0.14, bus: 'world' },
  creak: { gain: 0.24, near: 5, far: 32, vary: 0.1, bus: 'world' },
  drip: { gain: 0.24, near: 4, far: 30, vary: 0.12, bus: 'world', wet: 2 },
  moan: { gain: 0.26, near: 12, far: 90, vary: 0.08, bus: 'world', wet: 2 },
  chain: { gain: 0.26, near: 5, far: 36, bus: 'world', wet: 1.6 },
  tavern: { gain: 0.2, near: 4, far: 24, bus: 'world' },
  ui: { gain: 0.34, vary: 0.02, bus: 'interface', wet: 0, most: 3 },
  'ui.hover': { gain: 0.08, gap: 0.05 },
  'ui.click': { gain: 0.24 },
  'ui.error': { gain: 0.24, gap: 0.3 },
  'ui.confirm': { gain: 0.26 },
  'ui.toast': { gain: 0.14, gap: 0.4 },
  // (short tunes belong with the music)
  sting: { gain: 0.8, vary: 0, bus: 'music', wet: 0, most: 1 },
};
const made = new Map<string, Mix>();
export function mixOf(key: string): Mix {
  let m = made.get(key);
  if (!m) made.set(key, (m = { ...BASE, ...M[key.split('.')[0]], ...M[key] }));
  return m;
}
