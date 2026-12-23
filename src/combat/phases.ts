import type { ActionDef } from './actions';

export type AttackPhase = 'windup' | 'commit' | 'active' | 'recovery';
export const PHASE_LABEL: Record<AttackPhase, string> = { windup: 'Prepare', commit: 'Committed', active: 'Strike', recovery: 'Open' };

/** The same clock drives the body, collision and practice readouts. */
export function actionPhase(def: ActionDef, t: number, charging = false): AttackPhase {
  const start = def.hit?.from ?? def.event?.at ?? def.dur * 0.5;
  const end = def.hit?.to ?? start + 0.08;
  if (charging || t < Math.max(0, start - 0.12)) return 'windup';
  if (t < start) return 'commit';
  return t <= end ? 'active' : 'recovery';
}

/** How much of your walking speed you keep during a move: none while you swing, a slow walk while you drink, more for a spell said on the move. */
export function actionMobility(def: ActionDef, t = 0): number {
  if (def.mobile) return t < def.cancel ? def.mobile : Math.min(0.9, def.mobile + 0.3);
  return def.id === 'drink' ? 0.42 : 0;
}
