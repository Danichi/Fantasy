import * as THREE from 'three';
import { CHARGE_DAMAGE, CHARGE_STANCE, CRITICAL, CRITICAL_SHARE } from '../combat/rules';
import { strike, combat, isBig } from '../combat/core';
import { targets, hurtSegment, type Target } from '../combat/targets';
import { afflictions } from '../combat/afflictions';
import { knock } from '../combat/impacts';
import { familyOf } from '../items/weapons';
import { events } from '../core/events';
import { segmentSegmentDistance, wrapAngle } from '../core/math';
import type { Player } from './player';
import type { ActiveAction } from './activeAction';

// The player's blade meeting enemies: checked every simulation step against
// the pose that is really drawn, so what looks like a hit is one.

type Segment = [THREE.Vector3, THREE.Vector3];

/** Between a and b round a vertical axis through `c` (angle, distance and height each eased across). */
function arcLerp(a: THREE.Vector3, b: THREE.Vector3, u: number, c: THREE.Vector3, out: THREE.Vector3) {
  const ra = Math.hypot(a.x - c.x, a.z - c.z), rb = Math.hypot(b.x - c.x, b.z - c.z);
  const aa = Math.atan2(a.x - c.x, a.z - c.z), ab = Math.atan2(b.x - c.x, b.z - c.z);
  const ang = aa + wrapAngle(ab - aa) * u, r = ra + (rb - ra) * u;
  return out.set(c.x + Math.sin(ang) * r, a.y + (b.y - a.y) * u, c.z + Math.cos(ang) * r);
}

/** Hit-stop per weapon family (heavier weapons bite longer). */
const WEIGHT_STOP: Record<string, number> = { dagger: 0.045, sword: 0.06, spear: 0.06, staff: 0.055, axe: 0.075, mace: 0.085, greatsword: 0.1 };
/** How far a move drives a small foe back (m/s), when it doesn't say itself. */
const KNOCK: Record<string, number> = { sprintAttack: 2.6, guardCounter: 3, airAttack: 2.6 };
/** The big swings: they sound, shake and stop like it. */
export const isHeavyMove = (id: string) => id === 'heavy' || id === 'airAttack' || id === 'guardCounter' || id === 'critical' || id === 'stab';

export class Blades {
  private prev: Record<'main' | 'off', Segment | null> = { main: null, off: null };

  constructor(private p: Player) {}

  /** A new swing (or a teleport): the last sample no longer joins up. */
  reset() {
    this.prev.main = this.prev.off = null;
  }

  private segment(slot: 'main' | 'off'): Segment | null {
    const m = this.p.equip.model(slot);
    if (!m || m.userData.bladeTip === undefined) return null;
    m.updateWorldMatrix(true, false);
    return [m.localToWorld(new THREE.Vector3(0, m.userData.bladeBase, 0)), m.localToWorld(new THREE.Vector3(0, m.userData.bladeTip + 0.03, 0))];
  }

  /** Everyone the swing has reached since the last step. */
  sweep(a: ActiveAction) {
    const h = a.def.hit;
    if (!h) return;
    const p = this.p, at = a.t;
    // Bare fists have no blade to trace: they hit by reach in front of you.
    const fists = !p.equip.model(h.hand) && !!p.canFightUnarmed?.();
    const reach = a.def.sweep ?? (fists ? { reach: 1.7, arc: 0.35 } : undefined);
    const seg = reach ? null : this.segment(h.hand);
    const last = this.prev[h.hand];
    this.prev[h.hand] = seg;
    // A slow frame can jump right over a fast blade's window (a dagger's is a
    // tenth of a second), so a frame that passes it still counts.
    const before = a.hitCheckedAt ?? -1;
    a.hitCheckedAt = at;
    if (at < h.from || before > h.to) return;
    if (a.critical) {
      if (a.hitSet.size === 0) this.critical(a);
      return;
    }
    if (!seg && !reach) return;
    const from = last ?? seg;
    const far = reach ? reach.reach + 0.5 : Math.max(seg![0].distanceTo(p.center), seg![1].distanceTo(p.center), last ? last[1].distanceTo(p.center) : 0) + 0.18;
    for (const t of targets) {
      if (!t.alive || a.hitSet.has(t.id)) continue;
      if (t.center.distanceTo(p.center) > far + t.radius) continue;
      if (!p.reachable(t)) continue; // the blade stops at the wall
      const met = reach ? this.inReach(t, reach) : this.crosses(t, from!, seg!);
      // Short blades (the dagger) also land on whatever is right in front at the height of the thrust.
      if (!met && !(at >= (h.from + h.to) / 2 && p.hitAssist?.(t))) continue;
      a.hitSet.add(t.id);
      this.land(a, t);
    }
  }

  private inReach(t: Target, r: { reach: number; arc: number }) {
    const to = t.position.clone().sub(this.p.pos).setY(0);
    const d = to.length() - t.radius;
    return d < r.reach && (d < 0.3 || to.normalize().dot(this.p.forward) >= r.arc) && Math.abs(t.center.y - this.p.center.y) < 1.6;
  }

  /**
   * Between the blade's last and present positions: straight across, and round
   * the body along the swing's arc (after a long frame the straight chord cuts
   * inside the arc and falls short of the tip's reach).
   */
  private crosses(t: Target, from: Segment, seg: Segment) {
    const b = new THREE.Vector3(), tip = new THREE.Vector3();
    const [ha, hb] = hurtSegment(t), r = t.radius + 0.06, c = this.p.center;
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      b.lerpVectors(from[0], seg[0], u);
      tip.lerpVectors(from[1], seg[1], u);
      if (segmentSegmentDistance(b, tip, ha, hb) < r) return true;
      if (i === 0 || i === 6) continue;
      arcLerp(from[0], seg[0], u, c, b);
      arcLerp(from[1], seg[1], u, c, tip);
      if (segmentSegmentDistance(b, tip, ha, hb) < r) return true;
    }
    return false;
  }

  private weapon(a: ActiveAction) {
    const p = this.p;
    return a.def.hit?.hand === 'off' ? p.equip.offItem : p.equip.mainWeapon;
  }
  /** The weapon's damage with everything of yours on it. */
  private power(a: ActiveAction, t: Target) {
    const p = this.p, w = this.weapon(a);
    const extra = p.meleeBonus?.(t);
    const light = a.def.id.startsWith('slash') || a.def.id.startsWith('offslash') ? p.mods.lightAttack : 1;
    const base = w?.def.stats.damage ?? p.fistDamage?.() ?? 10;
    return {
      dmg: base * (1 + p.equip.bonus('damagePct')) * p.paths.meleePower(w?.def.stats.speed ?? 1) * p.mods.melee * light * a.mult * (extra?.mult ?? 1),
      crit: !!extra?.crit,
    };
  }

  private land(a: ActiveAction, t: Target) {
    const p = this.p, h = a.def.hit!, w = this.weapon(a), ws = w?.def.stats ?? {};
    const pw = this.power(a, t);
    const dir = t.position.clone().sub(p.pos).setY(0).normalize();
    const at = t.center.clone().addScaledVector(dir, -t.radius * 0.8);
    const heavy = isHeavyMove(a.def.id);
    const base = pw.dmg * h.dmg * (a.charged ? CHARGE_DAMAGE : 1);
    const r = strike(t, {
      base,
      type: a.def.dtype ?? p.weaponDmgType(h.hand),
      poise: h.poise * (a.charged ? CHARGE_STANCE : 1) * p.paths.poisePower * p.mods.poise * (ws.stagger ?? 1),
      from: p.pos.clone(),
      at,
      source: 'melee',
      heavy,
      keen: p.mods.crit + p.paths.critChance + (ws.crit ?? 0),
      forceCrit: pw.crit,
      pierce: ws.pierce,
      react: a.def.react,
      // A charged blow or one from above beats a guard aside.
      guardBreak: a.def.guardBreak || a.charged || !!a.def.air,
    });
    const back = a.def.knock ?? (a.charged ? 4 : KNOCK[a.def.id] ?? 0);
    if (t.alive && back > 0 && r.react !== 'none' && !isBig(t)) knock(t, dir, back, base);
    this.nature(t, r.damage, ws);
    events.emit('enemyHit', { at, amount: r.damage, crit: r.crit, enemyId: t.id });
    events.emit('meleeHit', { target: t, amount: r.damage, crit: r.crit, action: a.def.id });
    const stop = WEIGHT_STOP[w?.def.kind ?? ''] ?? 0.055;
    p.onHitStop?.(stop * (heavy ? 1.5 : 1) * (a.charged ? 1.25 : 1) * (r.broke ? 1.6 : 1));
    p.onShake?.(r.broke ? 0.45 : heavy ? 0.28 : 0.14);
  }

  /** The critical lands on the one it is for, wherever the blade is drawn. */
  private critical(a: ActiveAction) {
    const { target: t, kind } = a.critical!;
    a.hitSet.add(t.id);
    if (!t.alive) return;
    const p = this.p, w = this.weapon(a), ws = w?.def.stats ?? {};
    const dir = t.position.clone().sub(p.pos).setY(0).normalize();
    const at = t.center.clone().addScaledVector(dir, -t.radius * 0.8);
    const pw = this.power(a, t);
    // A dagger is made for this.
    const edge = familyOf(w?.def)?.backstab ? 1.4 : 1;
    const base = pw.dmg * CRITICAL[kind] * edge * (1 + p.mods.crit + p.paths.critChance + (ws.crit ?? 0));
    const r = strike(t, {
      base: base + (kind === 'critical' && isBig(t) ? t.maxHp * CRITICAL_SHARE : 0),
      type: a.def.dtype ?? p.weaponDmgType(),
      poise: 0,
      from: p.pos.clone(),
      at,
      source: 'melee',
      heavy: true,
      critical: kind,
      pierce: Math.max(0.5, ws.pierce ?? 0),
    });
    combat.spend(t, isBig(t) ? 0.8 : 1.5);
    this.nature(t, r.damage, ws);
    events.emit('enemyHit', { at, amount: r.damage, crit: true, enemyId: t.id });
    events.emit('meleeHit', { target: t, amount: r.damage, crit: true, action: a.def.id });
    events.emit('critical', { target: t, at, kind });
    p.onHitStop?.(0.16);
    p.onShake?.(0.5);
  }

  /** The weapon's own nature: fire that lingers, frost that locks, a blade that feeds you. */
  private nature(t: Target, amount: number, ws: { burn?: number; frost?: number; lifesteal?: number }) {
    const p = this.p;
    if (ws.burn && t.alive) afflictions.burn(t, ws.burn);
    if (ws.frost && t.alive && Math.random() < ws.frost) afflictions.freeze(t);
    if (ws.lifesteal && !p.dead) p.hp = Math.min(p.maxHp, p.hp + amount * ws.lifesteal);
  }
}
