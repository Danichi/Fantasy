import * as THREE from 'three';
import { physics } from '../physics/physics';
import { events } from '../core/events';
import { strike, combatOf, isBig } from './core';
import type { Target } from './targets';
import { afflictions } from './afflictions';
import { waterDepthAt } from '../world/water';
import { propNear, breakProp, inPool } from './props';

// What happens to a small foe driven back by a heavy blow: into a wall (a slam),
// through a fence, into a brazier or a pool, or off a ledge. Works on anything
// with a velocity and a grounded flag (bandits, the dead, orcs, beasts); bosses
// and big foes only give a little ground.

type Body = Target & { vel?: THREE.Vector3; grounded?: boolean };

const movable = (t: Target): t is Body & { vel: THREE.Vector3 } => (t as Body).vel instanceof THREE.Vector3 && typeof (t as Body).grounded === 'boolean';
/** Light enough to throw about. */
export const throwable = (t: Target) => movable(t) && !isBig(t) && combatOf(t).stanceMax <= 80;
/** In the air right now (knocked off its feet, or falling; a step down a kerb doesn't count). */
export const airborne = (t: Target) => movable(t) && !(t as Body).grounded && Math.abs(t.vel.y) > 2;

interface Knock {
  t: Body & { vel: THREE.Vector3 };
  dir: THREE.Vector3;
  left: number;
  /** blow damage the slam is scaled from */
  base: number;
  startY: number;
  done: Set<string>;
}

const knocks = new Map<number, Knock>();
const _o = new THREE.Vector3();

/**
 * Knocked back along `dir` at `speed` m/s. For the next half second the foe is
 * watched: a wall it hits is a slam, a fence breaks, a brazier sets it alight,
 * water soaks it, a long drop takes it out of the fight for a while.
 */
export function knock(t: Target, dir: THREE.Vector3, speed: number, base: number) {
  if (!t.alive || !movable(t)) return;
  const d = dir.clone().setY(0);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  const heavy = !throwable(t);
  const sp = heavy ? speed * 0.35 : speed;
  t.vel.x = d.x * sp;
  t.vel.z = d.z * sp;
  if (!heavy) {
    t.vel.y = Math.max(t.vel.y, 1.6);
    t.grounded = false;
  }
  knocks.set(t.id, { t, dir: d, left: 0.55, base, startY: t.position.y, done: new Set() });
}

function slam(k: Knock, kind: 'wall' | 'fence', mult: number) {
  const t = k.t;
  k.done.add('wall');
  strike(t, { base: k.base * mult, type: 'blunt', poise: 95, from: t.position.clone().addScaledVector(k.dir, -1), at: t.center.clone(), source: 'melee', heavy: true, noCrit: true, react: 'knockdown' });
  t.vel.x = -k.dir.x * 1.2;
  t.vel.z = -k.dir.z * 1.2;
  t.onBreak?.(1.5);
  t.stunned = true;
  events.emit('worldImpact', { kind, at: t.center.clone() });
}

/** Per fixed step: follow every knocked foe for what it runs into. */
export function stepImpacts(dt: number) {
  for (const [id, k] of knocks) {
    const t = k.t;
    k.left -= dt;
    if (!t.alive || k.left <= 0) {
      knocks.delete(id);
      continue;
    }
    // A fence in the way breaks (and still hurts).
    const fence = propNear('fence', t.position, t.radius + 0.35);
    if (fence && !k.done.has('wall')) {
      breakProp(fence);
      slam(k, 'fence', 0.7);
      continue;
    }
    // A wall: the ray along the knock meets static geometry right in front.
    if (!k.done.has('wall')) {
      _o.copy(t.center);
      const hit = physics.castRay(_o, k.dir, t.radius + 0.45);
      if (hit !== null) {
        slam(k, 'wall', 1.1);
        continue;
      }
    }
    // A brazier: alight.
    if (!k.done.has('fire')) {
      const br = propNear('brazier', t.position, t.radius + 0.3);
      if (br) {
        k.done.add('fire');
        afflictions.burn(t, Math.max(6, k.base * 0.25), 4);
        events.emit('worldImpact', { kind: 'brazier', at: br.pos.clone().setY(br.pos.y + 1) });
      }
    }
    // Water: soaked through, slow to get up.
    if (!k.done.has('water') && (inPool(t.position) || waterDepthAt(t.position.x, t.position.z) > 0.35)) {
      k.done.add('water');
      t.onBreak?.(1.4);
      t.stunned = true;
      strike(t, { base: k.base * 0.2, type: 'blunt', poise: 40, from: t.position.clone().addScaledVector(k.dir, -1), at: t.center.clone(), source: 'melee', noCrit: true });
      events.emit('worldImpact', { kind: 'water', at: t.position.clone() });
    }
    // Off a ledge: a long drop.
    if (!k.done.has('ledge') && t.position.y < k.startY - 2.5) {
      k.done.add('ledge');
      t.onBreak?.(2.2);
      strike(t, { base: k.base * 0.8, type: 'blunt', poise: 80, from: t.position.clone(), at: t.center.clone(), source: 'melee', noCrit: true, react: 'knockdown' });
      events.emit('worldImpact', { kind: 'ledge', at: t.position.clone() });
    }
  }
}

/** Forget everything in flight (tests, a Sandbox reset). */
export function resetImpacts() {
  knocks.clear();
}
