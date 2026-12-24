// Tiny typed event bus. Gameplay systems emit, UI/audio/VFX listen.
import type { Vector3 } from 'three';

export interface GameEvents {
  playerDamaged: { amount: number; blocked: boolean };
  playerDied: {};
  playerRespawned: {};
  parrySuccess: { at: Vector3 };
  blockImpact: { at: Vector3; guardBroken: boolean };
  /** a blow got round a raised shield (from the side or behind) */
  guardMissed: { from: Vector3 };
  enemyHit: { at: Vector3; amount: number; crit: boolean; enemyId: number };
  /** the player's blade connected (after enemyHit) */
  meleeHit: { target: import('../combat/targets').Target; amount: number; crit: boolean; action: string };
  /** an arrow or bolt the player loosed landed */
  /** a gateway capstone opened: its hidden teacher can now be found */
  gatewayOpened: { id: string };
  shotHit: { target: import('../combat/targets').Target; amount: number };
  enemyDied: { at: Vector3; enemyId: number; kind: string; level?: number };
  /** a night raid: the horn sounded / it was beaten back or ran its course */
  raidStarted: { kind: string; front: string };
  raidEnded: { kind: string; won: boolean };
  /** field bosses: first seen, and killed */
  bossFound: { id: string };
  bossSlain: { id: string; first: boolean };
  /** a named foe dropped a piece of its own pool (items/catalog/sources.ts poolDrop) */
  poolDrop: { kind: string; item: string; left: number; total: number };
  /** a boss says something (shown as a toast) */
  bossSpeaks: { id: string; line: string };
  /** a site (sites/): first seen within sight, and finished (looted, read, cleared, lit) */
  siteSeen: { id: string; kind: string };
  siteDone: { id: string; kind: string };
  /** a creature den (boar wallow, spider hollow, bat roost) was emptied */
  denCleared: { id: string; species: string };
  swing: { heavy: boolean };
  // ---- fluid combat (combat/flow.ts) ----
  /** the hero left the ground, rolled, stepped back, or pulled up over a ledge */
  moved: { kind: 'jump' | 'airjump' | 'roll' | 'backstep' | 'vault' };
  /** a named move began (the Sandbox's move feed, the move list) */
  combatMove: { id: string; name: string };
  /** the world hit back: a foe slammed into a wall, a fence broke, a foe was soaked or set alight */
  worldImpact: { kind: 'wall' | 'fence' | 'water' | 'brazier' | 'barrel' | 'ledge'; at: Vector3 };
  // ---- combat (combat/core.ts) ----
  /** every blow the player lands, after the target took it */
  strike: { target: import('../combat/targets').Target; at: Vector3; damage: number; crit: boolean; reason?: import('../combat/core').CritReason; react: import('../combat/core').Reaction; broke: boolean; armour: import('../combat/core').Armour; type: import('../combat/core').DmgType; heavy: boolean; typeMult: number; killed: boolean };
  /** an enemy starts an attack, and lets it go */
  attackReleased: { target: import('../combat/targets').Target; kind: import('../combat/core').AttackKind };
  telegraph: { target: import('../combat/targets').Target; kind: import('../combat/core').AttackKind; sec: number };
  /** a big enemy dropped to its knee (open to a critical), and got up */
  stanceBreak: { target: import('../combat/targets').Target; at: Vector3 };
  stanceRecover: { target: import('../combat/targets').Target };
  /** a blow passed through a roll's untouchable moment */
  attackDodged: { at: Vector3 };
  /** a guard counter began */
  guardCounter: { at: Vector3 };
  /** a critical hit landed: on a kneeling or parried enemy, or in the back */
  critical: { target: import('../combat/targets').Target; at: Vector3; kind: 'critical' | 'riposte' | 'backstab' };
  /** a heavy attack was held until it was fully charged */
  charged: {};
  /** caught in a grab */
  grabbed: { from: Vector3 };
  spellCast: { spell: string };
  spellImpact: { at: Vector3; spell: string };
  footstep: { at: Vector3; surface: string; weight?: number };
  notEnough: { stat: 'stamina' | 'mana' };
  needTarget: {};
  levelUp: { level: number };
  disciplineLevel: { id: string; level: number };
  disciplineLearned: { id: string };
  pathsChanged: {};
  progressChanged: {};
  pickup: { kind: 'xp' | 'gold' };
  bossSlam: { at: Vector3 };
  equipmentChanged: {};
  /** carried by the Sunwheel (story/sunwheel.ts) */
  wheelTravel: { to: string };
  /** a lock picked or forced (items/catalog/locks.ts) */
  lockPicked: { id: string; level: number };
  lockForced: { id: string };
  originAbility: { origin: string; ability: string; };
  slimeLand: { at: Vector3; size: number };
  mapRevealed: { cells: number };
  regionEntered: { id: string; name: string; subtitle: string; first: boolean };
  placeDiscovered: { id: string; name: string; kind: string };
  questChanged: { id: string; status: 'active' | 'done' };
  /** a great deed (a named boss, a legendary beast, a first landfall...): Renown for the Legendary Hero */
  deed: { id: string; renown: number; label: string };
  /** a plant, fungus or reagent was gathered (foraging, harvesting, beast drops) */
  herbGathered: { id: string; qty: number; at: Vector3; source: 'forage' | 'drop' | 'harvest' };
  /** a herbal brew was made (herbalism crafting) */
  brewMade: { id: string; quality: number; qty: number };
  /** mastery earned by doing (paths/mastery.ts) */
  masteryGained: { id: string; n: number };
  /** something made at a station (crafting/crafter.ts); temper: a piece raised a quality step */
  crafted: { recipe: string; item: string; calling: string; station: string; q: number; n: number; level: number; temper?: boolean; gear?: string };
}

type Handler<T> = (payload: T) => void;

class Bus {
  private map = new Map<keyof GameEvents, Set<Handler<any>>>();
  on<K extends keyof GameEvents>(k: K, h: Handler<GameEvents[K]>) {
    let s = this.map.get(k);
    if (!s) this.map.set(k, (s = new Set()));
    s.add(h);
    return () => s!.delete(h);
  }
  emit<K extends keyof GameEvents>(k: K, payload: GameEvents[K]) {
    this.map.get(k)?.forEach((h) => h(payload));
  }
}

export const events = new Bus();
