import * as THREE from 'three';
import type { Pending, SkillRuntime } from '../skills';
import type { Style } from '../../magic/circles';
import type { Target } from '../../combat/targets';
import type { Shape } from '../skillShapes';
import { WINGED } from '../skillShapes';
import { knock, throwable } from '../../combat/impacts';
import { physics } from '../../physics/physics';

// The later archetypes of the skill forge (classes/forge.ts): each does what
// its words say. A wave rolls, a flask flies and breaks, a counter waits to be
// hit, a prison holds, a thrown foe flies. forge.ts works out the numbers and
// hands over a Cast; everything here is about how the damage arrives.
//
// `amt` is the technique's full damage. Kinds that land many times share it
// out, so a flurry and a single great blow of the same strength are worth the
// same.

/**
 * Tossed off its feet: up at `vy` m/s, down again, and slow to rise. (It is no
 * opening for a critical hit: those come from play, docs/design/combat.md.)
 */
function toss(t: Target, vy: number) {
  if (!t.alive || !throwable(t)) return;
  const b = t as Target & { vel: THREE.Vector3; grounded: boolean };
  b.vel.set(b.vel.x * 0.2, vy, b.vel.z * 0.2);
  b.grounded = false;
  t.stunned = true;
  t.onBreak?.(Math.max(1.2, vy / 6));
}

export const NEW_KINDS = [
  'launch', 'throw', 'execute', 'backstab', 'skirmish', 'counter', // up close
  'wave', 'fissure', 'breath', 'beam', 'rings', // through the ground and the air
  'barrage', 'seeker', 'boomerang', 'lob', 'rain', // thrown and loosed
  'cage', 'mines', 'vortex', 'storm', 'wall', 'totem', // left behind
  'orbit', 'aura', 'shell', 'mend', 'spring', 'summon', // about you
] as const;
export type NewKind = (typeof NEW_KINDS)[number];

/** What a buff does besides its numbers. */
export type Proc = 'blade' | 'echo' | 'thorns' | 'arcs' | 'leech' | 'regen';

export type Ally = 'skeleton' | 'beast' | 'drowned' | 'wolf' | 'watchman' | 'bear' | 'golem' | 'ancestor';

export interface Cast {
  rt: SkillRuntime;
  p: Pending & { skip?: Set<number>; held?: Target | null };
  s: Style;
  amt: number;
  /** size of the show */
  big: number;
  r?: number;
  n?: number;
  t?: number;
  d?: number;
  sh?: Shape;
  ally?: Ally;
  key: string;
  melee: boolean;
  /** which beat of the motion this is, and how many there are */
  beat: number;
  beats: number;
  /** share of `amt` this beat is worth */
  share: number;
  /** hit one, or everything in a circle, with the technique's riders */
  one: (t: Target, amount: number, dir?: THREE.Vector3) => number;
  area: (at: THREE.Vector3, r: number, amount: number, extra?: Record<string, unknown>) => Target[];
  /** the locked foe's feet, or the ground ahead */
  at: () => THREE.Vector3;
  from: () => THREE.Vector3;
  summon?: (kind: Ally, n: number, sec: number, dmg: number) => void;
}

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
export const groundAt = (p: THREE.Vector3, y = p.y) => {
  const d = physics.castRay(new THREE.Vector3(p.x, y + 2.2, p.z), DOWN, 9);
  return d === null ? y : y + 2.2 - d;
};
const off = (v: THREE.Vector3, x: number, y: number, z: number) => v.clone().add(new THREE.Vector3(x, y, z));
const flat = (v: THREE.Vector3) => v.clone().setY(0).normalize();

/** Step beside (or behind) a foe, as far as the walls allow. */
function appear(c: Cast, t: Target, behind: boolean) {
  const P = c.rt['player'];
  const to = t.position.clone().sub(P.pos).setY(0);
  const dir = to.lengthSq() > 0.01 ? to.normalize() : P.forward;
  const gap = t.radius + 1.05;
  let go = dir.clone().multiplyScalar(behind ? 1 : -1);
  if (physics.castRay(t.center, go, gap + 0.5) !== null) go = go.negate();
  const at = t.position.clone().addScaledVector(go, gap);
  at.y = groundAt(at, t.position.y) + 0.1;
  P.teleport(at);
  P.yaw = Math.atan2(-go.x, -go.z);
}

export function fireNew(kind: NewKind, c: Cast): boolean | void {
  const { rt, p, s, amt, big } = c, P = rt['player'], V = rt.vfx;
  const share = amt * c.share;
  switch (kind) {
    // ---- up close ------------------------------------------------------------------------------
    case 'launch': {
      const at = P.pos.clone().addScaledVector(P.forward, 1.5);
      for (const t of c.area(at, c.r ?? 2.3, share)) toss(t, 7.2);
      V.slash(P.center.addScaledVector(P.forward, 0.8), P.yaw, 1.7 * big, s, 1, 1.5);
      V.spiral(at, s, 3.2, 0.5, 22);
      V.impact(off(at, 0, 1, 0), s, 0.9 * big);
      P.onShake?.(0.25);
      return;
    }
    case 'throw': {
      if (c.beat === 0) {
        const near = p.target?.alive && p.target.position.distanceTo(P.pos) < 3.6 + p.target.radius ? p.target : rt.nearestEnemy(P.center, 3.6);
        p.held = near;
        if (!near) return;
        c.one(near, amt * 0.25, P.forward);
        if (throwable(near)) V.run(0.9, () => {
          if (p.held !== near || !near.alive) return false;
          // Held up at arm's length until the turn is done.
          const goal = P.pos.clone().addScaledVector(P.forward, 1.1).setY(P.pos.y + 0.7);
          (near as unknown as { vel: THREE.Vector3 }).vel.copy(goal.sub(near.position).multiplyScalar(9));
        });
        return;
      }
      const t = p.held;
      p.held = null;
      if (!t?.alive) return;
      c.one(t, amt * 0.75, P.forward);
      knock(t, P.forward, 14, amt * 0.35);
      V.impact(t.center, s, 1);
      P.onShake?.(0.35);
      return;
    }
    case 'execute': {
      const at = P.pos.clone().addScaledVector(P.forward, 1.5);
      const hits = V.near(at, c.r ?? 2.2).filter((t) => t.position.clone().sub(P.pos).setY(0).normalize().dot(P.forward) > 0.2);
      for (const t of hits) {
        const low = t.hp < t.maxHp * 0.35;
        c.one(t, share * (low ? 1.6 : 0.9));
        if (low) V.pillar(t.position, s, 0.5, 6);
        V.impact(t.center, s, (low ? 1.5 : 0.9) * big);
      }
      V.slash(P.center.addScaledVector(P.forward, 0.9), P.yaw, 2.1 * big, s, 1.1, 1.45);
      P.onShake?.(hits.length ? 0.45 : 0.2);
      return;
    }
    case 'backstab': {
      if (c.beat === 0) {
        V.impact(P.center, s, 0.8);
        const t = p.target?.alive && p.target.position.distanceTo(P.pos) < 12 ? p.target : rt.nearestEnemy(P.center, 9);
        if (t) appear(c, t, true);
        else blink(c, 5);
        V.ring(P.pos, s, 3);
        return;
      }
      c.area(P.pos.clone().addScaledVector(P.forward, 1.2), c.r ?? 2, amt);
      V.slash(P.center.addScaledVector(P.forward, 0.8), P.yaw, 1.5, s, 0.8, 1.2);
      V.impact(P.center.addScaledVector(P.forward, 1.3), s, 0.9 * big);
      return;
    }
    case 'skirmish': {
      p.skip ??= new Set();
      const t = rt.nearestEnemy(P.center, c.r ?? 10, p.skip) ?? rt.nearestEnemy(P.center, c.r ?? 10);
      V.fx.add.spawn({ pos: P.center, spread: 1.5, count: 10, life: [0.25, 0.5], size: [0.3, 0.02], color: 0xffffff, color2: V.color(s), jitter: 0.5 });
      if (!t) return;
      const a = P.center.clone();
      p.skip.add(t.id);
      appear(c, t, c.beat % 2 === 1);
      V.lightning(a, P.center, s, 0.6);
      c.area(t.position, 1.3, amt * 0.4);
      V.slash(t.center, P.yaw, 1.7, s, 1.1, c.beat % 2 ? 0.9 : -0.4);
      return;
    }
    case 'counter': {
      // Nothing yet: whoever strikes next is answered.
      const life = c.t ?? 1.8;
      V.ring(P.pos, s, 2.6);
      V.gather(P.center.addScaledVector(P.forward, 0.6), s, 0.8);
      rt.riposte(life, () => {
        const t = rt.nearestEnemy(P.center, 5);
        if (t) P.yaw = Math.atan2(t.position.x - P.pos.x, t.position.z - P.pos.z);
        c.area(P.pos.clone().addScaledVector(P.forward, 1.3), c.r ?? 2.6, amt * 1.4);
        V.slash(P.center.addScaledVector(P.forward, 0.9), P.yaw, 2.2 * big, s, 1.3, 0.2);
        V.impact(P.center.addScaledVector(P.forward, 1.2), s, 1.2 * big);
        P.onShake?.(0.4);
      });
      return;
    }

    // ---- through the ground and the air --------------------------------------------------------
    case 'wave': {
      const dir = P.forward, from = P.pos.clone().addScaledVector(dir, 0.8), w = (c.r ?? 6) * 0.75, dist = 11 * Math.sqrt(big), sec = 0.95;
      const side = new THREE.Vector3(dir.z, 0, -dir.x), hit = new Set<number>();
      if (c.sh) {
        // A herd, a pack, a wall of shields: the wave is made of them.
        const n = Math.round(5 * big);
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1) - 0.5) * w, lag = (i * 0.37) % 0.25;
          V.prop(c.sh, s, 0.95 * Math.sqrt(big), sec + 0.25, (o, t) => {
            const at = from.clone().addScaledVector(side, x).addScaledVector(dir, Math.max(0, t - lag) * (dist / sec));
            at.y = groundAt(at) + (WINGED.has(c.sh!) ? 1.1 + Math.sin(t * 9 + i) * 0.2 : Math.abs(Math.sin(t * 12 + i)) * 0.18);
            o.position.copy(at);
            o.rotation.y = Math.atan2(dir.x, dir.z);
            if (Math.random() < 0.3) V.fx.dust(at, 0.3);
          });
        }
      } else V.roll(from, dir, s, w, 1.5 * big, dist, sec, (q) => groundAt(q));
      V.run(sec, (t) => {
        const front = from.clone().addScaledVector(dir, (t / sec) * dist);
        for (const e of V.near(front, w * 0.6)) {
          const to = e.position.clone().sub(front);
          if (hit.has(e.id) || Math.abs(to.dot(side)) > w * 0.55 + e.radius || Math.abs(to.dot(dir)) > 1.3 + e.radius) continue;
          hit.add(e.id);
          c.one(e, amt, dir);
        }
      });
      P.onShake?.(0.2 * big);
      return;
    }
    case 'fissure': {
      const dir = P.forward, hit = new Set<number>(), n = Math.round(7 * Math.sqrt(big)), start = P.pos.clone();
      for (let i = 0; i < n; i++) rt.later(i * 0.07, () => {
        const at = start.clone().addScaledVector(dir, 1.5 + i * 1.35);
        at.y = groundAt(at);
        V.rise(at, s, (0.8 + i * 0.12) * Math.sqrt(big), 0.4, 4, 1.1);
        c.area(at, 1.5 * Math.sqrt(big), amt, { skip: hit });
      });
      P.onShake?.(0.35);
      return;
    }
    case 'breath': {
      const r = c.r ?? 6;
      c.area(P.pos, r, share * 1.15, { cone: { dir: P.forward, cos: 0.72 } });
      const mouth = P.pos.clone().setY(P.pos.y + 1.5).addScaledVector(P.forward, 0.35);
      for (let i = 0; i < 46; i++) {
        const dir = P.forward.applyAxisAngle(UP, (Math.random() - 0.5) * 0.85);
        V.fx.add.spawn({ pos: mouth, vel: dir.multiplyScalar(r * (1.6 + Math.random() * 1.4)).add(new THREE.Vector3(0, -1.1 + Math.random() * 1.4, 0)), spread: 0.5, count: 1, life: [0.3, 0.6], size: [0.18, 0.75], color: V.hot(s), color2: V.color(s), drag: 1.6 });
      }
      V.flash(mouth, s, 0.8);
      return;
    }
    case 'beam': {
      const len = c.r && c.r > 8 ? c.r : 18, n = c.n ?? 1;
      // (`n` splits it into a fan, each ray its own colour.)
      const aim = (i: number) => rt.aimDir(p, c.from()).applyAxisAngle(UP, (i - (n - 1) / 2) * 0.13);
      const until = c.beat === c.beats - 1 ? 0.12 : 0.24, from = c.from(), struck = new Set<number>();
      for (let i = 0; i < n; i++) {
        const dir = aim(i), reach = physics.castRay(from, dir, len) ?? len;
        let t = 0;
        V.ray(() => c.from(), () => c.from().addScaledVector(aim(i), reach), s, () => (t += 1 / 60) < until, (n > 1 ? 0.07 : 0.12) * big, n > 1 ? new THREE.Color().setHSL((i / n) * 0.85, 1, 0.5).multiplyScalar(3.6) : undefined);
        for (const e of V.near(from.clone().addScaledVector(dir, reach / 2).setY(P.pos.y), reach / 2 + 1)) {
          const k = THREE.MathUtils.clamp(e.center.clone().sub(from).dot(dir), 0, reach);
          if (struck.has(e.id) || from.clone().addScaledVector(dir, k).distanceTo(e.center) > e.radius + 0.7) continue;
          struck.add(e.id);
          c.one(e, share * 1.15, dir);
          V.flash(e.center, s, 0.8);
        }
        if (n === 1) V.impact(from.clone().addScaledVector(dir, reach), s, 0.35);
      }
      return;
    }
    case 'rings': {
      const r = c.r ?? 5, at = P.pos.clone();
      for (let i = 0; i < 3; i++) rt.later(i * 0.32, () => {
        const k = r * (0.5 + i * 0.25);
        c.area(at, k, amt * 0.42);
        V.nova(at, s, k);
        const n = 6 + i * 3;
        if (s === 'earth' || s === 'frost' || s === 'steel') for (let j = 0; j < n; j++) {
          const a = (j / n) * Math.PI * 2 + i, q = off(at, Math.cos(a) * k, 0, Math.sin(a) * k);
          q.y = groundAt(q);
          V.rise(q, s, 0.7 * big, 0.2, 2, 0.6);
        }
        P.onShake?.(0.25 * big);
      });
      return;
    }

    // ---- thrown and loosed ---------------------------------------------------------------------
    case 'barrage': {
      const n = Math.max(c.beats, c.n ?? 5), each = amt * Math.min(1, 2.4 / n);
      const now = Math.floor(((c.beat + 1) * n) / c.beats) - Math.floor((c.beat * n) / c.beats);
      const shots = c.beats === 1 ? n : now;
      for (let i = 0; i < shots; i++) rt.later(i * (c.beats === 1 ? 0.07 : 0.035), () => {
        const from = c.from(), dir = rt.aimDir(p, from).applyAxisAngle(UP, (Math.random() - 0.5) * 0.09);
        V.projectile({ from, dir, speed: 34, range: 26, style: s, shape: 'blade', model: c.sh, size: (c.sh ? 0.75 : 0.5) * Math.sqrt(big), radius: 0.55, onHit: (t, _a, d) => c.one(t, each, d) });
      });
      return;
    }
    case 'seeker': {
      const n = c.n ?? 3, each = amt * Math.min(1, 2.4 / n), taken = new Map<number, number>();
      for (let i = 0; i < n; i++) {
        // Spread the pack over whoever is there.
        const foes = V.near(P.pos, 20).sort((a, b) => (taken.get(a.id) ?? 0) - (taken.get(b.id) ?? 0) || a.position.distanceTo(P.pos) - b.position.distanceTo(P.pos));
        const goal = i === 0 && p.target?.alive ? p.target : foes[0];
        if (goal) taken.set(goal.id, (taken.get(goal.id) ?? 0) + 1);
        rt.later(i * 0.06, () => {
          const from = c.from(), a = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2.2;
          const dir = P.forward.applyAxisAngle(UP, a).addScaledVector(UP, n === 1 ? 0.12 : 0.45).normalize();
          V.projectile({ from, dir, speed: 19, range: 34, style: s, shape: 'orb', model: c.sh, size: (c.sh ? 0.8 : 0.5) * Math.sqrt(big), radius: 0.6, turn: 6.5, seek: () => (goal?.alive ? goal.center : rt.nearestEnemy(P.center, 20)?.center ?? null), onHit: (t, _a, d) => c.one(t, each, d) });
        });
      }
      return;
    }
    case 'boomerang': {
      const from = c.from();
      V.projectile({ from, dir: rt.aimDir(p, from), speed: 21, range: 26, style: s, shape: 'blade', model: c.sh, size: (c.sh ? 1.1 : 0.9) * big, radius: 0.8, pierce: true, home: () => P.center, onHit: (t, _a, d) => c.one(t, amt * 0.6, d) });
      return;
    }
    case 'lob': {
      const from = c.from(), to = c.at(), r = c.r ?? 3, sec = 0.28 + Math.min(0.5, from.distanceTo(to) * 0.03), n = c.n ?? 1;
      const land = (at: THREE.Vector3, k: number) => {
        c.area(at, r, amt * k * (c.t ? 0.5 : 1));
        V.nova(at, s, r);
        V.impact(off(at, 0, 0.4, 0), s, 1.1 * big);
        P.onShake?.(0.25 * big);
      };
      V.prop(c.sh ?? 'flask', s, 0.9 * big, sec, (o, t) => {
        const u = Math.min(1, t / sec);
        o.position.lerpVectors(from, to, u);
        o.position.y += Math.sin(u * Math.PI) * 2.6;
        o.rotation.set(t * 11, 0, t * 4);
      });
      rt.later(sec, () => {
        land(to, n > 1 ? 0.6 : 1);
        // A cluster breaks up into little ones.
        for (let i = 1; i < n; i++) {
          const a = (i / (n - 1)) * Math.PI * 2, q = off(to, Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
          q.y = groundAt(q);
          V.prop(c.sh ?? 'flask', s, 0.45, 0.3, (o, t) => void o.position.lerpVectors(to, q, t / 0.3).setY(q.y + Math.sin((t / 0.3) * Math.PI) * 1.4));
          rt.later(0.3 + i * 0.03, () => (c.area(q, r * 0.6, amt * 0.35), V.impact(off(q, 0, 0.3, 0), s, 0.7)));
        }
        if (c.t) V.zone({ pos: to, radius: r, life: c.t * P.mods.duration, style: s, every: 0.5, motes: 46, onTick: (z) => c.area(z.pos, z.radius, amt * 0.22, { poise: 12 }) });
      });
      return;
    }
    case 'rain': {
      const at = c.at(), r = c.r ?? 4, counted = c.n !== undefined && !c.t;
      const sec = c.t ? c.t * P.mods.duration : 1.5, n = counted ? c.n! : Math.round(sec * 4), each = counted ? amt * Math.min(1, 3 / n) : amt * 0.24;
      V.groundCircle(at, s, r * 2.1, sec);
      for (let i = 0; i < n; i++) rt.later(0.12 + (i / n) * sec, () => {
        // Every other one finds somebody.
        const foes = i % 2 === 0 ? V.near(at, r) : [];
        const a = Math.random() * 6.3, k = Math.sqrt(Math.random()) * r;
        const q = foes.length ? foes[Math.floor(Math.random() * foes.length)].position.clone() : off(at, Math.cos(a) * k, 0, Math.sin(a) * k);
        q.y = groundAt(q, at.y);
        const hit = () => {
          c.area(q, 1.7, each, { poise: 30 });
          V.impact(off(q, 0, 0.3, 0), s, 0.5 * big);
        };
        if (!c.sh && (s === 'storm' || s === 'gale')) return V.lightning(off(q, (Math.random() - 0.5) * 3, 9, 0), q, s, 1.1), hit();
        const lean = off(q, -1.6, 8.5, -1);
        V.prop(c.sh ?? (s === 'fire' ? 'flame' : 'shard'), s, (c.sh === 'ship' ? 1 : 0.95) * Math.sqrt(big), 0.34, (o, t) => {
          o.position.lerpVectors(lean, q, t / 0.34);
          o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), q.clone().sub(lean).normalize());
        });
        rt.later(0.34, hit);
      });
      return;
    }

    // ---- left behind ---------------------------------------------------------------------------
    case 'cage': {
      const at = c.at(), r = Math.min(3.4, c.r ?? 2.2), life = Math.min(5, c.t ?? 3) * P.mods.duration;
      V.cage(at, s, r, life);
      V.ring(at, s, r * 2.4);
      c.area(at, r, amt * 0.5);
      V.zone({
        pos: at, radius: r, life, style: s, every: 0.25, motes: 10, circle: false,
        onTick: (z) => {
          for (const t of V.near(z.pos, z.radius)) {
            t.stunned = true;
            // The bars push them back in.
            const out = t.position.clone().sub(z.pos).setY(0);
            if (throwable(t) && out.length() > r * 0.6) knock(t, out.negate(), 1.6, 0);
          }
        },
      });
      rt.later(life - 0.05, () => {
        c.area(at, r + 0.4, amt * 0.5);
        V.nova(at, s, r);
      });
      return;
    }
    case 'mines': {
      const n = c.n ?? 5, r = c.r ?? 2.6, life = (c.t ?? 20) * P.mods.duration, f = P.forward;
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n - 1) - 0.5) * 1.9, d = 2.6 + (i % 3) * 1.9, q = P.pos.clone().addScaledVector(f.clone().applyAxisAngle(UP, a), d);
        q.y = groundAt(q);
        const from = P.center.clone();
        let gone = false;
        V.prop(c.sh ?? 'rock', s, 0.4, life, (o, t) => {
          const u = Math.min(1, t / 0.35);
          o.position.lerpVectors(from, off(q, 0, 0.1, 0), u);
          o.position.y += Math.sin(u * Math.PI) * 1.3;
          return !gone;
        });
        rt.later(0.4, () => V.zone({
          pos: q, radius: 1, life, style: s, every: 0.15, motes: 3, circle: false,
          onTick: (z) => {
            if (!V.near(q, 1.3).length) return;
            gone = z.done = true;
            c.area(q, r, amt * Math.min(0.6, 2.4 / n));
            V.nova(q, s, r);
            V.impact(off(q, 0, 0.4, 0), s, 1);
            P.onShake?.(0.2);
          },
        }));
      }
      return;
    }
    case 'vortex': {
      const at = c.melee && !p.target ? P.pos.clone().addScaledVector(P.forward, 3) : c.at(), r = c.r ?? 4.5, life = (c.t ?? 2) * P.mods.duration;
      V.zone({
        pos: at, radius: r, life, style: s, every: 0.25, motes: 34,
        onTick: (z) => {
          for (const t of V.near(at, r + 1)) {
            const d = at.clone().sub(t.position).setY(0);
            if (throwable(t) && d.length() > 0.7) (t as unknown as { vel: THREE.Vector3 }).vel.addScaledVector(d.normalize(), 3.4);
          }
          if (Math.round(z.t / 0.25) % 2 === 0) c.area(at, r, amt * 0.15, { pull: true, poise: 10 });
        },
      });
      V.run(life, (t) => {
        for (let i = 0; i < 3; i++) {
          const a = t * 7 + (i * Math.PI * 2) / 3, k = r * (1 - ((t * 0.9 + i * 0.33) % 1)), q = off(at, Math.cos(a) * k, 0.2 + (1 - k / r) * 1.8, Math.sin(a) * k);
          V.fx.add.spawn({ pos: q, spread: 0.4, count: 2, life: [0.25, 0.5], size: [0.28, 0.02], color: V.hot(s), color2: V.color(s) });
        }
      });
      rt.later(life, () => {
        c.area(at, r, amt * 0.6);
        V.nova(at, s, r);
        V.impact(off(at, 0, 0.8, 0), s, 1.4 * big);
        P.onShake?.(0.4);
      });
      return;
    }
    case 'storm': {
      // It goes where you go.
      const life = (c.t ?? 6) * P.mods.duration, r = c.r ?? 7;
      V.zone({
        pos: P.pos.clone(), follow: () => P.pos, radius: r * 0.5, life, style: s, every: 0.35, motes: 16, circle: false,
        onTick: () => {
          const foes = V.near(P.pos, r), t = foes[Math.floor(Math.random() * foes.length)];
          const a = Math.random() * 6.3, q = t ? t.position.clone() : off(P.pos, Math.cos(a) * r * 0.7, 0, Math.sin(a) * r * 0.7);
          const hit = () => (c.area(q, 1.5, amt * 0.18, { poise: 25 }), V.impact(off(q, 0, 0.3, 0), s, 0.5));
          if (c.sh) {
            const top = off(q, 0, 6, 0);
            V.prop(c.sh, s, 0.8, 0.26, (o, u) => (o.position.lerpVectors(top, q, u / 0.26), void o.rotation.set(Math.PI / 2, 0, 0)));
            rt.later(0.26, hit);
          } else V.lightning(off(q, (Math.random() - 0.5) * 2, 8, 0), q, s, 1), hit();
        },
      });
      return;
    }
    case 'wall': {
      const f = P.forward, at = P.pos.clone().addScaledVector(f, 2.6), side = new THREE.Vector3(f.z, 0, -f.x), w = (c.r ?? 4) * 1.5, life = (c.t ?? 6) * P.mods.duration;
      const solid = s === 'earth' || s === 'frost' || s === 'nature' || s === 'steel';
      if (solid) for (let i = 0; i < 7; i++) {
        const q = at.clone().addScaledVector(side, (i / 6 - 0.5) * w);
        q.y = groundAt(q);
        V.rise(q, s, 2.1, 0.25, 3, life);
      } else V.wall(at, P.yaw, w, 2.6, s, life);
      V.zone({
        pos: at, radius: w / 2, life, style: s, every: 0.5, motes: 8, circle: false,
        onTick: () => {
          for (const t of V.near(at, w / 2)) {
            const to = t.position.clone().sub(at).setY(0);
            if (Math.abs(to.dot(f)) > 1.1 + t.radius) continue;
            c.one(t, amt * 0.3, f);
            if (to.dot(f) > -1) knock(t, f, 4, 0);
          }
        },
      });
      return;
    }
    case 'totem': {
      const at = P.pos.clone().addScaledVector(P.forward, 1.3), life = (c.t ?? 12) * P.mods.duration, sh = c.sh ?? 'totem';
      at.y = groundAt(at);
      const tall = sh === 'totem' || sh === 'banner' || sh === 'figure', head = off(at, 0, tall ? 1.6 : 1.1, 0);
      V.prop(sh, s, 1, life, (o, t) => {
        o.position.copy(at).setY(at.y + (tall ? 0 : 1.1 + Math.sin(t * 2) * 0.08) + Math.max(0, 0.12 - t) * 20);
        if (!tall) o.rotation.y = t * 1.5;
      });
      V.zone({
        pos: at, radius: 2, life, style: s, every: 1, motes: 10,
        onTick: () => {
          const t = V.near(at, 12).sort((a, b) => a.position.distanceTo(at) - b.position.distanceTo(at))[0];
          if (!t) return;
          V.projectile({ from: head.clone(), dir: t.center.clone().sub(head).normalize(), speed: 24, range: 14, style: s, shape: 'orb', size: 0.45 * big, radius: 0.6, seek: () => (t.alive ? t.center : null), onHit: (e, _a, d) => c.one(e, amt * 0.45, d) });
        },
      });
      return;
    }

    // ---- about you -----------------------------------------------------------------------------
    case 'orbit': {
      const n = c.n ?? 5, r = c.r ?? 2.4, life = (c.t ?? 6) * P.mods.duration, each = (amt * 1.5) / Math.max(1, life * 2);
      for (let i = 0; i < n; i++) V.prop(c.sh ?? 'sword', s, 0.75 * Math.sqrt(big), life, (o, t) => {
        const a = t * 4.2 + (i / n) * Math.PI * 2;
        o.position.copy(P.pos).add(new THREE.Vector3(Math.cos(a) * r, 1.1 + Math.sin(t * 3 + i) * 0.15, Math.sin(a) * r));
        o.rotation.y = -a;
      });
      V.zone({ pos: P.pos.clone(), follow: () => P.pos, radius: r, life, style: s, every: 0.5, motes: 6, circle: false, onTick: () => c.area(P.pos, r + 0.5, each, { poise: 25 }) });
      return;
    }
    case 'aura': {
      const life = (c.t ?? 6) * P.mods.duration, r = c.r ?? 4;
      V.aura(() => P.pos, s, r * 0.5, life);
      V.zone({ pos: P.pos.clone(), follow: () => P.pos, radius: r, life, style: s, every: 0.5, motes: 30, circle: false, onTick: (z) => (c.area(P.pos, r, amt * 0.22, { poise: 14 }), Math.round(z.t * 2) % 2 && V.ring(P.pos, s, r * 1.8)) });
      return;
    }
    case 'shell': {
      const life = (c.t ?? 8) * P.mods.duration, str = (c.d ?? 40) * (c.melee ? 1 : rt.paths.spellPower);
      rt.shield(str, life, 'barrier', s);
      V.spiral(P.pos, s, 2.6, 1.2, 26);
      if (c.sh) for (let i = 0; i < 4; i++) V.prop(c.sh, s, 0.6, life, (o, t) => {
        const a = t * 2.2 + (i * Math.PI) / 2;
        o.position.copy(P.pos).add(new THREE.Vector3(Math.cos(a) * 1.2, 1.1, Math.sin(a) * 1.2));
        o.rotation.y = -a + Math.PI / 2;
        return rt.buff('shield');
      });
      // Broken or spent, it goes off.
      V.run(life + 0.2, (t) => {
        if (t < 0.3 || (rt.buff('shield') && t < life)) return;
        c.area(P.pos, 4, c.melee ? rt.weapon() * 0.9 : little(rt, false, 0.4));
        V.nova(P.pos, s, 4);
        V.impact(P.center, s, 1.1);
        return false;
      });
      return;
    }
    case 'mend': {
      P.heal(P.maxHp * ((c.d ?? 30) / 100) * 0.7 * (1 + 0.08 * (p.rank - 1)));
      V.pillar(P.pos, s, 0.9, 6);
      V.impact(P.center, s, 1);
      V.spiral(P.pos, s, 2.6, 0.9, 30);
      return;
    }
    case 'spring': {
      const at = P.pos.clone(), life = (c.t ?? 5) * P.mods.duration, r = 3.6, each = (P.maxHp * ((c.d ?? 30) / 100) * (1 + 0.08 * (p.rank - 1)) * 1.15) / (life * 2);
      V.spiral(at, s, 2.2, r * 0.6, 30);
      V.zone({ pos: at, radius: r, life, style: s, every: 0.5, motes: 34, onTick: () => P.pos.distanceTo(at) < r && P.heal(each) });
      return;
    }
    case 'summon': {
      const n = c.n ?? 1;
      c.summon?.(c.ally ?? 'wolf', n, (c.t ?? 15) * P.mods.duration, (amt * 0.5) / Math.sqrt(n));
      V.nova(P.pos, s, 3 * big);
      V.spiral(P.pos, s, 2.6, 1.4, 26);
      return;
    }
  }
}

/** Vanish forward up to `dist` metres. False if there is no room. */
export function blink(c: Pick<Cast, 'rt'>, dist: number): boolean {
  const P = c.rt['player'], wall = physics.castRay(P.center, P.forward, dist + 0.6);
  const go = wall === null ? dist : Math.max(0, wall - 0.7);
  if (go < 0.5) return false;
  const to = P.pos.clone().addScaledVector(P.forward, go);
  to.y += 0.3;
  P.teleport(to);
  return true;
}

/** Something that keeps you company and goes for whoever is near: out, strike, back. */
export function familiar(c: Cast) {
  const { rt, s, amt, big } = c, P = rt['player'], V = rt.vfx, sh = c.sh ?? 'eye', life = (c.t ?? 15) * P.mods.duration;
  const flies = sh !== 'figure' && sh !== 'ship';
  rt.addBuff(c.key, c.t ?? 15);
  let goal: Target | null = null, wait = 0.6, k = 0, struck = false;
  const pos = P.center.clone();
  V.prop(sh, s, (sh === 'ship' ? 0.75 : flies ? 0.8 : 1) * Math.sqrt(big), life, (o, t, dt) => {
    const a = t * 1.5, home = flies ? off(P.pos, Math.cos(a) * 1.7, 2 + Math.sin(t * 2.3) * 0.25, Math.sin(a) * 1.7) : P.pos.clone().addScaledVector(P.forward.applyAxisAngle(UP, 1.9), 1.6);
    if (!goal) {
      wait -= dt;
      const step = Math.min(1, dt * 6);
      const d = home.clone().sub(pos);
      if (d.lengthSq() > 0.0004) o.rotation.y = Math.atan2(d.x, d.z);
      pos.addScaledVector(d, step);
      if (wait <= 0 && (goal = rt.nearestEnemy(P.center, 11))) (k = 0), (struck = false);
    } else {
      k += dt / 0.6;
      const at = flies ? goal.center : goal.position.clone().addScaledVector(flat(P.pos.clone().sub(goal.position)), goal.radius + 0.7);
      const u = k < 0.5 ? k * 2 : (1 - k) * 2;
      const want = home.clone().lerp(at, u * u * (3 - 2 * u));
      const d = at.clone().sub(home);
      o.rotation.y = Math.atan2(d.x, d.z);
      pos.lerp(want, Math.min(1, dt * 18));
      if (k >= 0.5 && !struck) {
        struck = true;
        if (goal.alive) c.one(goal, amt * 0.45, d.setY(0).normalize());
        V.slash(goal.center, o.rotation.y, 1.1 * big, s, 0.8, 0.8);
      }
      if (k >= 1) (goal = null), (wait = 0.4);
    }
    o.position.copy(pos);
    if (Math.random() < 0.3) V.fx.add.spawn({ pos, spread: 0.4, count: 1, life: [0.3, 0.6], size: [0.14, 0.01], color: V.hot(s), color2: V.color(s) });
    return rt.buff(c.key);
  });
}

// ---- what buffs do ---------------------------------------------------------------------------
export const FORGED_PROCS: Record<string, { pr: Proc; s: Style; melee: boolean; hits: number }> = {};
export const PROC_TEXT: Record<Proc, string> = {
  blade: 'your weapon burns with it, adding 15% of its damage to every blow',
  echo: 'every third blow throws a cut across the field',
  thorns: 'whoever hurts you is hurt back',
  arcs: 'it leaps at whoever is near you',
  leech: 'every blow gives back a little health',
  regen: 'your wounds slowly close',
};
const active = (rt: SkillRuntime, pr: Proc) => Object.entries(FORGED_PROCS).filter(([k, v]) => v.pr === pr && rt.buff(k)).map(([, v]) => v);
const little = (rt: SkillRuntime, melee: boolean, k: number) => (melee ? rt.weapon() * k : k * 60 * rt.paths.spellPower * rt['player'].mods.spell);

/** A weapon blow landed. */
export function procHit(rt: SkillRuntime, t: Target) {
  const P = rt['player'];
  for (const b of active(rt, 'blade')) {
    rt.hit(t, little(rt, b.melee, 0.15), { poise: 0, kit: true, noVerdict: true, source: 'spell', fire: b.s === 'fire', school: b.s });
    rt.vfx.flash(t.center, b.s, 0.7);
  }
  for (const b of active(rt, 'echo')) if (++b.hits % 3 === 0) {
    const from = rt.hand();
    rt.vfx.projectile({ from, dir: P.forward, speed: 26, range: 16, style: b.s, shape: 'blade', size: 0.9, radius: 0.7, pierce: true, onHit: (e, _a, d) => rt.hit(e, little(rt, b.melee, 0.45), { poise: 20, dir: d, kit: true, noVerdict: true, school: b.s }) });
  }
  if (active(rt, 'leech').length) P.heal(P.maxHp * 0.015);
}
/** You were hurt. */
export function procHurt(rt: SkillRuntime) {
  const P = rt['player'];
  for (const b of active(rt, 'thorns')) {
    rt.area(P.pos, 2.8, little(rt, b.melee, 0.4), { poise: 40, kit: true, noVerdict: true, school: b.s });
    rt.vfx.nova(P.pos, b.s, 2.8);
  }
}
/** The parts of a buff that run on their own. */
export function procRun(rt: SkillRuntime, key: string, life: number) {
  const b = FORGED_PROCS[key], P = rt['player'], V = rt.vfx;
  if (!b) return;
  let acc = 0;
  V.run(life, (_t, dt) => {
    if (!rt.buff(key)) return false;
    acc += dt;
    if (b.pr === 'blade' || b.pr === 'echo') V.fx.add.spawn({ pos: rt.hand(), spread: 0.5, count: 1, life: [0.2, 0.4], size: [0.16, 0.01], color: V.hot(b.s), color2: V.color(b.s), upBias: 0.8, jitter: 0.12 });
    else if (b.pr === 'arcs' && acc > 1.1) {
      acc = 0;
      const t = rt.nearestEnemy(P.center, 7);
      if (!t) return;
      V.lightning(P.center, t.center, b.s, 0.9);
      rt.hit(t, little(rt, b.melee, 0.3), { poise: 20, kit: true, noVerdict: true, school: b.s });
    } else if (b.pr === 'regen' && acc > 1) {
      acc = 0;
      P.heal(P.maxHp * 0.012);
    }
  });
}
