import * as THREE from 'three';
import { dampAngle, wrapAngle } from '../core/math';
import { combat, type AttackKind } from './core';
import type { Target } from './targets';
import type { AttackRead } from './readability';
import type { ProcPose } from '../player/rigLayer';

/** Real seconds, shared by decisions, contact windows and the drawn body. */
export interface EnemyAttackTiming {
  windup: number;
  active: number;
  recovery: number;
  commit?: number;
}
export const WOLF_BITE: EnemyAttackTiming = { windup: 0.72, commit: 0.24, active: 0.38, recovery: 0.46 };
export const WOLF_ALPHA_BITE: EnemyAttackTiming = { windup: 0.88, commit: 0.28, active: 0.42, recovery: 0.52 };
const ease = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1);

export function enemyAttackFrame(t: number, timing: EnemyAttackTiming) {
  const { windup: w, active: a, recovery: r } = timing;
  const commit = Math.min(w, timing.commit ?? 0.24);
  const phase = t < w - commit ? 'windup' : t < w ? 'commit' : t < w + a ? 'active' : 'recovery';
  const start = phase === 'windup' ? 0 : phase === 'commit' ? w - commit : phase === 'active' ? w : w + a;
  const duration = phase === 'windup' ? w - commit : phase === 'commit' ? commit : phase === 'active' ? a : r;
  const progress = THREE.MathUtils.clamp((t - start) / Math.max(0.001, duration), 0, 1);
  return {
    phase, progress, left: Math.max(0, start + duration - t), total: Math.max(0.001, duration),
    anticipation: t < w ? ease(t / Math.max(0.001, w - commit)) : 0,
    strike: phase === 'active' ? Math.sin(progress * Math.PI) : 0,
    recovery: phase === 'recovery' ? 1 - ease(progress) : 0,
    finished: t >= w + a + r,
  } as const;
}
export type EnemyAttackFrame = ReturnType<typeof enemyAttackFrame>;

/** Imported attack clips use the same preparation/contact/recovery clock. */
export function stageEnemyClip(action: THREE.AnimationAction | undefined | null, frame: EnemyAttackFrame) {
  if (!action) return;
  const p = frame.progress;
  const fraction = frame.phase === 'windup' ? 0.22 * ease(p)
    : frame.phase === 'commit' ? 0.22 + 0.13 * ease(p)
    : frame.phase === 'active' ? 0.35 + 0.3 * ease(p) : 0.65 + 0.35 * ease(p);
  action.timeScale = 0;
  action.time = Math.min(action.getClip().duration - 1e-4, action.getClip().duration * fraction);
}

/** Bounded early tracking; a visible final commitment, followed by a fixed lane. */
export function turnBeforeStrike(yaw: number, desired: number, t: number, impact: number, dt: number, rate = 6, commit = 0.24) {
  if (dt <= 0 || t >= Math.max(0, impact - commit)) return yaw;
  const delta = wrapAngle(dampAngle(yaw, desired, rate, dt) - yaw);
  return yaw + THREE.MathUtils.clamp(delta, -3.2 * dt, 3.2 * dt);
}

/** Accelerate into the strike and brake out of it, without a square velocity pulse. */
export function strikeSpeed(t: number, from: number, to: number, peak: number) {
  if (t <= from || t >= to) return 0;
  const ramp = Math.min(0.12, (to - from) * 0.3);
  return peak * ease((t - from) / ramp) * ease((to - t) / ramp);
}

export function describeEnemyAttack(target: Target, t: number, timing: EnemyAttackTiming, details: { name: string; range: number; kind?: AttackKind; arc?: number; shape?: AttackRead['shape'] }) {
  const f = enemyAttackFrame(t, timing);
  combat.describe(target, { name: details.name, range: details.range, kind: details.kind ?? 'normal', arc: details.arc ?? 0.25, shape: details.shape ?? 'cone', yaw: target.yaw ?? 0, phase: f.phase, left: f.left, total: f.total, managed: true, blow: 1, blows: 1 });
  return f;
}

/** A silhouette change over the authored clip, without replacing hand/weapon motion. */
export function enemyBodyPose(read: AttackRead | null | undefined): ProcPose | null {
  if (!read) return null;
  const p = 1 - THREE.MathUtils.clamp(read.left / Math.max(0.001, read.total), 0, 1);
  const load = read.phase === 'windup' ? ease(p) : read.phase === 'commit' ? 1 : 0;
  const strike = read.phase === 'active' ? Math.sin(p * Math.PI) : 0;
  const recover = read.phase === 'recovery' ? 1 - ease(p) : 0;
  return { hipsDrop: 0.065 * load + 0.025 * recover, spinePitch: -0.13 * load + 0.11 * strike, spineYaw: -0.1 * load * (read.shape === 'circle' ? 1.7 : 1) };
}
