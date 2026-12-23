import type * as THREE from 'three';
import type { ActionDef } from '../combat/actions';
import type { Target } from '../combat/targets';

/** The one move the player is in the middle of (Player.act). */
export interface ActiveAction {
  /** resolved: the real clip's timing when that clip is loaded, and any armour or charge changes */
  def: ActionDef;
  /** where it is, in the move's own seconds, and how fast that runs */
  t: number;
  speed: number;
  /** everyone this swing has already hit */
  hitSet: Set<number>;
  /** the way a roll goes (or a critical closes in), when that isn't the way you face */
  rollDir?: THREE.Vector3;
  /** seconds heavy has been held, whether it is still held, and whether it filled */
  charge: number;
  charging: boolean;
  charged: boolean;
  released: boolean;
  fired: boolean;
  usingClip: boolean;
  landed: boolean;
  /** skill damage multiplier on this action's blade hits */
  mult: number;
  /** action time of the last simulation sample checked for hits */
  hitCheckedAt?: number;
  /** index of the next entry in def.events */
  ev: number;
  /** seconds its clip takes to blend in (longer out of another clip: a combo's link) */
  blendIn?: number;
  /** a critical hit: who it is for, and what opened them to it */
  critical?: Critical;
  /** what is being drunk (an inventory uid) */
  drinking?: number;
}

export interface Critical {
  target: Target;
  kind: 'critical' | 'riposte' | 'backstab';
}
