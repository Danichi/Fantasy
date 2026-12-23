import { ROLL_ATTACK, GUARD_COUNTER, ROLL_WEIGHT } from '../combat/rules';
import type { ActionDef } from '../combat/actions';
import { criticalOpen, isBoss, isBig, peekCombat } from '../combat/core';
import { airborne } from '../combat/impacts';
import { targets, type Target } from '../combat/targets';
import * as THREE from 'three';
import type { Player } from './player';
import type { Critical } from './activeAction';

// What a press becomes (docs/design/combat.md). One light chain and one heavy
// per weapon, and one attack each for running, rolling, jumping and answering a
// block. Nothing is shaped by which way you push, and nothing cancels a swing:
// once it starts you wait for its recovery.

export type Press = 'attack' | 'heavy' | 'offhand' | 'dodge' | 'parry' | 'cast' | 'drink' | 'originAbility';

/** 'wait': can't yet, keep the press in hand. null: that press does nothing here. */
export type Answer = string | null | 'wait';

const isReaction = (id: string) => id === 'stagger' || id === 'guardBreak' || id === 'knockdown';

export function answer(p: Player, press: Press): Answer {
  const a = p.act;
  const armed = !!p.equip.mainWeapon || !!p.canFightUnarmed?.();
  // The chain: light after light, once the blow is far enough past.
  if (a) {
    const chain = a.def.combo && a.t >= a.def.combo.from;
    if (press === 'attack' && armed && chain && p.grounded) return p.findCritical() ? 'critical' : a.def.combo!.next;
    if (press === 'heavy' && armed && chain && p.grounded) return p.findCritical() ? 'critical' : 'heavy';
    if (press === 'offhand' && p.equip.dualWield && chain && p.grounded) return a.def.id.startsWith('offslash') ? a.def.combo!.next : 'offslash1';
    // Out of a roll the attack is ready a touch before you are.
    if (a.def.roll && (press === 'attack' || press === 'heavy') && armed && a.t >= a.def.cancel * 0.92) return press === 'heavy' ? 'heavy' : p.findCritical() ? 'critical' : 'rollAttack';
    if (a.t < a.def.cancel || isReaction(a.def.id) && a.t < a.def.dur * 0.98) return 'wait';
  }
  switch (press) {
    case 'attack':
      if (!armed) return null;
      if (!p.grounded) return 'airAttack';
      if (p.findCritical()) return 'critical';
      if (p.sprinting) return 'sprintAttack';
      if (p.sinceRoll < ROLL_ATTACK) return 'rollAttack';
      return 'slash1';
    case 'heavy':
      if (!armed) return null;
      if (!p.grounded) return 'airAttack';
      if (p.findCritical()) return 'critical';
      if (p.sinceBlock < GUARD_COUNTER) return 'guardCounter';
      return 'heavy';
    case 'offhand':
      return p.equip.dualWield && p.grounded ? 'offslash1' : null;
    case 'dodge':
      if (!p.grounded) return 'wait'; // it fires as you land
      if (p.mounted) return null;
      return p.moveIntent.lengthSq() > 0 ? 'roll' : 'backstep';
    case 'parry':
      return p.equip.hasShield ? 'parryShield' : p.equip.dualWield ? 'parryDual' : p.actionFor?.('parryWeapon') ? 'parryWeapon' : null;
    case 'drink':
      return p.grounded ? 'drink' : 'wait';
    case 'cast':
    case 'originAbility':
      return press; // the player pays for these itself
  }
}

/** A roll under this much armour: far and quick in cloth, a short heave in plate. */
export function weighRoll(d: ActionDef, load: keyof typeof ROLL_WEIGHT): ActionDef {
  const k = ROLL_WEIGHT[load];
  const i = d.iframes && ([d.iframes[0], d.iframes[0] + (d.iframes[1] - d.iframes[0]) * k.iframes * k.speed] as [number, number]);
  return { ...d, roll: { ...d.roll!, dist: d.roll!.dist * k.dist }, iframes: i, stamina: d.stamina * k.cost };
}

const _to = new THREE.Vector3();
/** Behind `t`, and close: its back is there for the taking. */
function atItsBack(p: Player, t: Target) {
  if (!t.person || isBoss(t) || typeof t.yaw !== 'number') return false;
  const s = peekCombat(t);
  if ((s?.spentT ?? 0) > 0) return false;
  _to.copy(p.pos).sub(t.position).setY(0);
  if (_to.length() - t.radius > 1.15) return false;
  _to.normalize();
  return Math.sin(t.yaw) * _to.x + Math.cos(t.yaw) * _to.z < -0.72;
}

/** An enemy in front of you, open to a critical hit: on its knee, reeling from a parry, or turned away. */
export function findCritical(p: Player): Critical | null {
  if (!p.grounded || p.mounted || p.rangedInHand) return null;
  const f = p.forward;
  let best: Critical | null = null, bd = Infinity;
  for (const t of targets) {
    if (!t.alive || !t.lockable || airborne(t)) continue;
    const open = criticalOpen(t);
    if (!open && !atItsBack(p, t)) continue;
    _to.copy(t.position).sub(p.pos).setY(0);
    const d = _to.length() - t.radius;
    if (d > (isBig(t) ? 2.4 : 1.9) || Math.abs(t.center.y - p.center.y) > 1.9 + t.radius) continue;
    if (d > 0.3 && _to.normalize().dot(f) < 0.3) continue;
    const near = d - (t === p.lock ? 5 : 0);
    if (near < bd) (bd = near), (best = { target: t, kind: !open ? 'backstab' : peekCombat(t)?.broken || isBig(t) ? 'critical' : 'riposte' });
  }
  return best;
}
