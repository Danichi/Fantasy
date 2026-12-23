import * as THREE from 'three';
import { POISE, KNOCKDOWN, STAMINA } from '../combat/rules';
import { combat, combatOf } from '../combat/core';
import { targets, type Target, type IncomingAttack, type DefenceResult } from '../combat/targets';
import { events } from '../core/events';
import { clamp } from '../core/math';
import { armourKeeps } from './armour';
import type { Player } from './player';

// A blow reaching the player: rolled through, parried, blocked, or taken.

/** The enemy a blow most likely came from (attacks that don't name their attacker). */
function nearestAttacker(from: THREE.Vector3): Target | undefined {
  let best: Target | undefined, bd = 3.5;
  for (const t of targets) {
    if (!t.alive) continue;
    const d = Math.hypot(t.position.x - from.x, t.position.z - from.z) - t.radius;
    if (d < bd) (bd = d), (best = t);
  }
  return best;
}

/** What kind of blow this is: its own word, its attacker's last wind-up, or its weight. */
function kindOf(att: IncomingAttack) {
  if (att.kind) return att.kind;
  const armed = att.attacker && !att.projectile ? combatOf(att.attacker) : null;
  if (armed && armed.armedT > 0 && armed.armedKind !== 'normal') return armed.armedKind;
  return !att.parryable && !att.projectile && att.poise >= 70 ? 'heavy' : 'normal';
}

export function takeAttack(p: Player, att: IncomingAttack): DefenceResult {
  if (p.dead) return 'dodged';
  att.attacker ??= att.projectile ? undefined : nearestAttacker(att.from);
  const kind = kindOf(att);

  if (p.inIframes()) {
    p.onDodged?.(att);
    events.emit('attackDodged', { at: p.center });
    return 'dodged';
  }

  const toAtt = att.from.clone().sub(p.pos).setY(0).normalize();
  const facing = toAtt.dot(p.forward);
  const hooked = p.defend?.(att, facing);
  if (hooked) return hooked;
  const a = p.act;

  // Parry: inside its window the blow is thrown wide and they reel. Outside it, it does nothing.
  if (a?.def.parry && att.parryable && (kind === 'normal' || kind === 'heavy') && facing > 0.1) {
    const [p0, p1] = a.def.parry;
    if (a.t >= p0 && a.t <= p0 + (p1 - p0) * p.mods.parryWindow) {
      att.onParried?.();
      combat.parried(att.attacker);
      events.emit('parrySuccess', { at: p.center.addScaledVector(toAtt, 0.6) });
      p.onHitStop?.(0.1);
      p.onShake?.(0.22);
      return 'parried';
    }
  }

  // A raised shield (or a guarding weapon) covers what is in front of you, for stamina.
  const guard = p.equip.hasShield ? null : p.weaponGuard?.() ?? null;
  if (p.blocking && kind !== 'grab' && (p.equip.hasShield || guard) && facing > p.blockFacing && p.guardUp) {
    const st = guard ?? p.equip.offItem!.def.stats;
    // Heavy blows cost far more to hold, and a crushing one nearly everything.
    const weight = kind === 'unblockable' ? 2.6 : kind === 'heavy' ? 1.7 : 1;
    const cost = (att.damage * (1 - (st.stability ?? 0.4)) * 1.1 + 4) * p.mods.blockCost * p.paths.blockCost * weight;
    const held = p.stamina > cost;
    p.stamina = Math.max(0, p.stamina - cost);
    p.staminaPause(STAMINA.afterBlock);
    p.sinceBlock = held ? 0 : 9;
    const through = att.damage * (1 - Math.min(100, st.block ?? 80) / 100);
    const at = p.center.addScaledVector(toAtt, 0.5);
    p.takeDamage(armoured(p, att, held ? through : Math.max(through, att.damage * 0.45)));
    events.emit('blockImpact', { at, guardBroken: !held });
    if (!held) {
      p.blocking = false;
      p.react('guardBreak');
      p.onShake?.(0.35);
      return 'guardBroken';
    }
    p.shove(toAtt, (att.knock ?? 0) * 0.35 + clamp(att.poise / 60, 0.2, 1.4));
    p.onShake?.(0.12);
    return 'blocked';
  }
  if (p.blocking && p.equip.hasShield && kind !== 'grab') events.emit('guardMissed', { from: att.from.clone() });

  p.takeDamage(armoured(p, att, att.damage));
  p.suffer(att);
  if (p.dead) return 'hit';

  // Your poise: every blow wears it, armour gives you more of it, and a heavy
  // swing already on its way carries you through the light ones.
  if (kind === 'grab' && !p.staggerImmune) {
    events.emit('grabbed', { from: att.from.clone() });
    p.react('knockdown');
    p.shove(toAtt, 4.5);
  } else if (!p.staggerImmune && p.staggerCd <= 0) {
    p.poiseWorn += att.poise;
    p.poiseIdle = 0;
    // The great weapons carry it from the first frame of the swing; the rest only as the blow comes down.
    const great = !!a?.def.hit && (a.def.hyper || !!p.hyperArmour?.());
    const heavy = great || a?.def.id === 'heavy' || !!a?.def.air;
    const swing = a?.def.hit && heavy && a.t < a.def.hit.to && (great || a.t > a.def.hit.from - 0.25) ? POISE.heavySwing * (great ? 1.5 : 1) : 0;
    if (p.poiseWorn > p.toughness + swing) {
      p.react(att.poise >= KNOCKDOWN ? 'knockdown' : 'stagger');
      p.shove(toAtt, 3.2);
    }
  }
  if (att.knock) {
    p.shove(toAtt, att.knock);
    p.vel.y = Math.max(p.vel.y, att.knock * 0.4);
  }
  p.jolt(toAtt, clamp(att.damage / 30, 0.45, 1));
  p.onShake?.(0.3);
  return 'hit';
}

/** What armour (and a resistance to fire) leaves of a blow. */
function armoured(p: Player, att: IncomingAttack, dmg: number) {
  return dmg * armourKeeps(p.equip.armorValue, att) * (att.burn ? 1 - p.fireResist : 1);
}
