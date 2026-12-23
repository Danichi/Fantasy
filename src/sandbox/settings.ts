import { SANDBOX_SETTINGS_KEY } from './mode';
export type Scenario = 'dummy' | 'moving' | 'shield' | 'iron' | 'world' | 'melee' | 'ranged' | 'group' | 'crowd' | 'gauntlet' | 'boss';
export const SCENARIOS: Scenario[] = ['dummy', 'moving', 'shield', 'iron', 'world', 'melee', 'ranged', 'group', 'crowd', 'gauntlet', 'boss'];
const SETTINGS_VERSION = 2;
export interface SandboxSettings {
  bossId: string;
  bossHealth: number;
  bossDamage: number;
  drill: string;
  speed: number;
  footprints: boolean;
  combat: string;
  magic: string;
  immortal: boolean;
  unlimited: boolean;
  instantCooldowns: boolean;
  enemyAI: boolean;
  autoReset: boolean;
  scenario: Scenario;
  targetHp: number;
  enemyDamage: number;
  /** moves you have pulled off here (the move list) */
  learned: string[];
  /** the move list beside the fight is open */
  showMoves: boolean;
  /** best combo and gauntlet time, kept between visits */
  best: { combo: number; gauntlet: number };
}
export function readSandboxSettings(): SandboxSettings {
  const defaults: SandboxSettings = {
    bossId: 'greyjaw',
    bossHealth: 1,
    bossDamage: 1,
    drill: 'free',
    speed: 1,
    footprints: false,
    combat: 'gale',
    magic: '',
    immortal: false,
    unlimited: false,
    instantCooldowns: false,
    enemyAI: true,
    autoReset: true,
    scenario: 'melee',
    targetHp: 600,
    enemyDamage: 550,
    learned: [],
    showMoves: true,
    best: { combo: 0, gauntlet: 0 },
  };
  try {
    const s = JSON.parse(localStorage.getItem(SANDBOX_SETTINGS_KEY) ?? 'null');
    // Settings from before the combat rebuild (invulnerable, bottomless stamina) would hide how it plays.
    if (!s || typeof s !== 'object' || s.v !== SETTINGS_VERSION) return defaults;
    for (const key of ['footprints', 'immortal', 'unlimited', 'instantCooldowns', 'enemyAI', 'autoReset', 'showMoves'] as const)
      if (typeof s[key] === 'boolean') defaults[key] = s[key];
    if (['free', 'sequence', 'cut', 'delayed', 'lunge', 'cleave', 'whirl', 'flurry', 'second'].includes(s.drill)) defaults.drill = s.drill;
    if ([0.25, 0.5, 1].includes(s.speed)) defaults.speed = s.speed;
    if (typeof s.bossId === 'string') defaults.bossId = s.bossId;
    for (const key of ['bossHealth', 'bossDamage'] as const) if ([0.25, 0.5, 1, 2, 4].includes(s[key])) defaults[key] = s[key];
    if (typeof s.combat === 'string') defaults.combat = s.combat;
    if (typeof s.magic === 'string') defaults.magic = s.magic;
    if (SCENARIOS.includes(s.scenario)) defaults.scenario = s.scenario;
    if (Array.isArray(s.learned)) defaults.learned = s.learned.filter((x: unknown) => typeof x === 'string').slice(0, 80);
    if (s.best && typeof s.best === 'object')
      defaults.best = {
        combo: Number(s.best.combo) || 0,
        gauntlet: Number(s.best.gauntlet) || 0,
      };
    if (Number.isFinite(s.targetHp)) defaults.targetHp = Math.max(100, Math.min(10000000, Math.round(s.targetHp)));
    if (Number.isFinite(s.enemyDamage)) defaults.enemyDamage = Math.max(1, Math.min(10000, Math.round(s.enemyDamage)));
  } catch {}
  return defaults;
}
export function saveSandboxSettings(settings: SandboxSettings) {
  try {
    localStorage.setItem(SANDBOX_SETTINGS_KEY, JSON.stringify({ ...settings, v: SETTINGS_VERSION }));
  } catch {}
}
