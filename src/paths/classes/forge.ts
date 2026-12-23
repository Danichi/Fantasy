import * as THREE from 'three';
import { R, type SkillDef, type SkillRuntime, type Pending, type HitOpts } from '../skills';
import { DISC } from '../data';
import type { Style } from '../../magic/circles';
import type { DmgType } from '../../combat/core';
import type { Target } from '../../combat/targets';
import type { NumMod } from '../effects';
import { ROSTER_SPECS } from '../roster';
import { forgedEmblems } from '../../ui/art/emblems';
import { castingHand, motionAction, MOTIONS } from '../../combat/skillMotions';
import type { Shape } from '../skillShapes';
import { blink, familiar, fireNew, FORGED_PROCS, NEW_KINDS, PROC_TEXT, procRun, type Ally, type Cast, type NewKind, type Proc } from './forgeKinds';

// The skill forge: one place that builds a working, flashy skill from a short
// spec, so every tree (the later classes, the hidden ones, Oathbreaker's) gets
// real techniques instead of "not in the game yet". A spec names an archetype
// (bolt, nova, meteor, chain lightning...), a school colour, base damage,
// cooldown and cost; the forge picks the animation, aims, deals the damage
// through the skill runtime (so crits, stagger, mods and passives all apply)
// and draws it with the skill effects (paths/skillFx.ts).
//   combat classes: damage is a share of your weapon (d 20 = 100% weapon), costs stamina
//   magic and callings: damage is spell damage (d = base), costs mana

export type Kind =
  | 'bolt' | 'lance' | 'volley' | 'chain' | 'drain'
  | 'nova' | 'cone' | 'smite' | 'meteor' | 'zone'
  | 'dash' | 'blink' | 'strike' | 'whirl'
  | 'buff' | 'ward' | 'heal' | 'spirit'
  // the classes update (paths/roster): a snare that waits, a leap that lands hard, a hook that drags
  | 'trap' | 'leap' | 'grab'
  // the skills rework: classes/forgeKinds.ts
  | NewKind;
export type Rider = 'burn' | 'bleed' | 'stun' | 'pull' | 'brand' | 'leech' | 'mark' | 'root' | 'chill' | 'curse' | 'venom';
type Mods = Partial<Record<NumMod, number>>;

export interface Spec {
  k: Kind;
  s: Style;
  /** damage (spell base, or % of weapon / 5 for combat); ward/heal: strength */
  d?: number;
  cd: number;
  /** mana or stamina */
  c?: number;
  /** radius (areas) or distance (blinks) */
  r?: number;
  /** projectiles in a volley, hops in a chain */
  n?: number;
  /** seconds (zones, buffs, wards, spirits, heals) */
  t?: number;
  fx?: Rider;
  /** buffs: what they change while running */
  m?: Mods;
  /** a capstone ultimate: bigger cast, bigger show */
  big?: boolean;
  /** the body's part in it: a motion from combat/skillMotions.ts. No two techniques of a class share one. */
  mo: string;
  /** what is thrown, called up or raised (paths/skillShapes.ts) */
  sh?: Shape;
  /** buffs: what it does besides its numbers */
  pr?: Proc;
  /** summons: who comes */
  ally?: Ally;
  say: string;
  /** class resource it gives when used (paths/roster) */
  gain?: number;
  /** class resource it spends ('all': everything there is): more damage the more it spends */
  spend?: number | 'all';
}

/**
 * The class roster's engine plugs in here (paths/roster/engine.ts), so forged
 * techniques can feed and spend a class's resource and lay its mark.
 */
export const FORGE_HOOKS: {
  gain?: (disc: string, n: number) => void;
  /** spend; returns the damage multiplier it buys */
  spend?: (disc: string, n: number | 'all') => number;
  mark?: (disc: string, t: Target, n: number) => void;
  /** the resource's name, for text */
  res?: (disc: string) => string | undefined;
  markName?: (disc: string) => string | undefined;
  summon?: (kind: Ally, n: number, sec: number, dmg: number) => void;
} = {};

/** Buff key -> the mods it adds while running (read by SkillRuntime.applyMods). */
export const FORGED_BUFFS: Record<string, Mods> = {};

const DTYPE: Record<Style, DmgType> = {
  fire: 'fire', frost: 'frost', light: 'holy', steel: 'slash', blood: 'slash', gale: 'slash',
  wind: 'blunt', shadow: 'arcane', void: 'arcane', nature: 'pierce', earth: 'blunt', water: 'blunt', storm: 'arcane',
};
const SCHOOL: Record<Style, string> = {
  fire: 'fire', frost: 'frost', light: 'holy', steel: 'steel', blood: 'blood', gale: 'wind',
  wind: 'wind', shadow: 'shadow', void: 'void', nature: 'nature', earth: 'earth', water: 'water', storm: 'lightning',
};
const RIDER: Record<Rider, string> = {
  burn: ' Sets them burning.', bleed: ' Opens bleeding wounds.', stun: ' Stuns what it hits.',
  pull: ' Drags enemies into the middle.', brand: ' Brands them with light.', leech: ' Heals you for a quarter of the damage.',
  mark: ' Marks them.', root: ' Roots them where they stand.', chill: ' Chills them to the bone.', curse: ' Curses them.', venom: ' Poisons them.',
};
const MOD_TEXT: Partial<Record<NumMod, string>> = {
  melee: 'damage', spell: 'spell damage', attackSpeed: 'attack speed', moveSpeed: 'movement speed', castSpeed: 'cast speed',
  poise: 'poise damage', crit: 'crit chance', heal: 'healing', parryWindow: 'parry window', staminaRegen: 'stamina regen', manaRegen: 'mana regen',
};

const pl = (rt: SkillRuntime) => rt['player'];
const melee = (disc: string) => DISC[disc]?.fam === 'combat';
const UP = new THREE.Vector3(0, 1, 0);

function modsText(m: Mods = {}) {
  const out: string[] = [];
  for (const [k, v] of Object.entries(m) as [NumMod, number][]) {
    if (k === 'dmgTaken') out.push(`${v < 0 ? 'take' : 'but take'} ${Math.round(Math.abs(v) * 100)}% ${v < 0 ? 'less' : 'more'} damage`);
    else if (MOD_TEXT[k]) out.push(`${v > 0 ? '+' : ''}${Math.round(v * 100)}% ${MOD_TEXT[k]}`);
  }
  return out.join(', ');
}

/** Damage of a hit at a rank. */
function power(rt: SkillRuntime, disc: string, sp: Spec, rank: number) {
  const base = sp.d ?? 20;
  if (melee(disc)) return rt.weapon() * (base / 20) * R(rank);
  return base * rt.paths.spellPower * pl(rt).mods.spell * R(rank);
}
function dmgText(disc: string, sp: Spec, r: number, k = 1) {
  const base = (sp.d ?? 20) * k;
  return melee(disc) ? `${Math.round((base / 20) * 100 * R(r))}% weapon damage` : `${Math.round(base * R(r))} ${SCHOOL[sp.s]} damage`;
}
function opts(disc: string, sp: Spec, extra: Partial<HitOpts> = {}): HitOpts {
  const m = melee(disc);
  return {
    disc,
    poise: (sp.big ? 160 : 70) * (sp.fx === 'stun' ? 1.5 : 1),
    source: m ? 'melee' : 'spell',
    type: m && (sp.k === 'strike' || sp.k === 'whirl' || sp.k === 'dash' || sp.k === 'cone' || BLOWS.has(sp.k)) ? undefined : DTYPE[sp.s],
    stun: sp.fx === 'stun' || sp.fx === 'root',
    fire: sp.s === 'fire',
    school: sp.s,
    ...extra,
  };
}
/** What lingers after a hit lands. */
function rider(rt: SkillRuntime, sp: Spec, t: Target, dealt: number, disc = '') {
  if (!t.alive && sp.fx !== 'leech') return;
  if (sp.fx === 'mark') FORGE_HOOKS.mark?.(disc, t, 1);
  else if (sp.fx === 'chill') rt.kits.chill(t, rt.st(t), 2);
  else if (sp.fx === 'curse') rt.st(t).curse = 6 * pl(rt).mods.duration;
  else if (sp.fx === 'venom') {
    rt.bleed(t, Math.max(2, dealt * 0.15));
    rt.vfx.burst(t.center, 'nature', 0.4, 2);
  } else if (sp.fx === 'burn') rt.burn(t, 2);
  else if (sp.fx === 'bleed') rt.bleed(t, Math.max(2, dealt * 0.12));
  else if (sp.fx === 'brand') rt.brand(t);
  else if (sp.fx === 'leech') pl(rt).heal(dealt * 0.25);
}
/** Is this the hit that counts, of a technique that lands many (HitOpts.once)? */
const first = (rt: SkillRuntime, t: Target, o: Partial<HitOpts>) => !o.once || o.once.get(t.id) === rt['clock'];
function hitOne(rt: SkillRuntime, disc: string, sp: Spec, t: Target, amount: number, dir?: THREE.Vector3, extra: Partial<HitOpts> = {}) {
  const dealt = rt.hit(t, amount, opts(disc, sp, dir ? { ...extra, dir } : extra));
  if (sp.fx === 'leech' || first(rt, t, extra)) rider(rt, sp, t, dealt, disc);
  return dealt;
}
function hitArea(rt: SkillRuntime, disc: string, sp: Spec, at: THREE.Vector3, r: number, amount: number, extra: Parameters<SkillRuntime['area']>[3] = {}) {
  const list = rt.area(at, r, amount, { ...opts(disc, sp), pull: sp.fx === 'pull', ...extra });
  for (const t of list) if (sp.fx === 'leech' || first(rt, t, extra)) rider(rt, sp, t, amount, disc);
  return list;
}
/** Where a targeted spell lands: the locked foe, or the ground ahead. */
function landing(p: Pending) {
  return p.target?.alive ? p.target.position.clone() : p.point.clone();
}

const BLOWS = new Set<Kind>(['launch', 'throw', 'execute', 'backstab', 'skirmish', 'counter']);
const NEW = new Set<Kind>(NEW_KINDS);
/** kinds that act on every beat of their motion (the rest go off on the first) */
const EVERY = new Set<Kind>(['strike', 'cone', 'whirl', 'dash', 'execute', 'breath', 'beam', 'throw', 'backstab', 'skirmish', 'barrage']);
/** ...and share their damage out over the beats, the last counting double */
const SHARED = new Set<Kind>(['strike', 'cone', 'whirl', 'execute', 'breath', 'beam']);
/** fine in mid-air: steps and dashes */
const AIRY = new Set<Kind>(['blink', 'dash']);
/** how a cut leans, by the motion that makes it */
const TILT: Record<string, number> = { chop: 1.5, hammer: 1.55, execute: 1.5, plunge: 1.57, leapchop: 1.5, dive: 1.57, uppercut: -1.4, cleave: 0.12, backhand: -0.15, lowsweep: 0.05, scythe: -0.6, thrust: 1.57, iai: 0.02, xcut: 0.75, dashcut: -0.1, slidecut: 0.08 };
/** motions that hit with the body, not the blade */
const BODILY = new Set(['jabs', 'palm', 'palms', 'kick', 'spinkick', 'flykick', 'headbutt', 'bash', 'bodyslam', 'shoulder', 'hurl', 'haul']);
const beatsOf = (sp: Spec) => MOTIONS[sp.mo]?.at.length ?? 1;
/** the damage of one beat, as a share of the whole */
function shareOf(sp: Spec, beat: number) {
  const n = beatsOf(sp);
  if (!SHARED.has(sp.k) || n === 1) return 1;
  return (beat >= n - 1 ? 2 : 1) / (n + 1);
}

type Run = { skip?: Set<number> };

/** Where a technique's effect leaves the body: the casting palm, the blade's tip, or the right hand. */
function origin(rt: SkillRuntime, disc: string, sp: Spec) {
  const hand = castingHand(sp.mo);
  return hand ? rt.palms(hand) : melee(disc) && !BODILY.has(sp.mo) ? rt.hand() : rt.castFrom();
}
/** Do the thing. Called on the action's events (or at once for blinks). */
function fire(rt: SkillRuntime, disc: string, key: string, sp: Spec, p: Pending & Run) {
  const P = pl(rt), V = rt.vfx, s = sp.s;
  const amt = power(rt, disc, sp, p.rank) * (p.k ?? 1);
  const big = sp.big ? 1.5 : 1;
  const beat = p.n, beats = beatsOf(sp), share = shareOf(sp, beat);
  // Of many quick blows, only the last carries the technique's sting.
  const blow: Spec = SHARED.has(sp.k) && beat < beats - 1 ? { ...sp, fx: undefined } : sp;
  const soft: Partial<HitOpts> = share < 1 ? { poise: (opts(disc, sp).poise ?? 70) * Math.min(1, share * 1.4) } : {};
  // Many small hits are one technique: see HitOpts.once.
  const once = NEW.has(sp.k) || SHARED.has(sp.k) ? { once: (p.once ??= new Map()) } : {};
  Object.assign(soft, once);
  const cast: Cast = {
    rt, p, s, amt, big, r: sp.r, n: sp.n, t: sp.t, d: sp.d, sh: sp.sh, ally: sp.ally, key, melee: melee(disc), beat, beats, share,
    one: (t, amount, dir) => hitOne(rt, disc, blow, t, amount, dir, once),
    area: (at, r, amount, extra = {}) => hitArea(rt, disc, blow, at, r, amount, { ...soft, ...extra }),
    at: () => landing(p),
    from: () => origin(rt, disc, sp),
    summon: FORGE_HOOKS.summon,
  };
  if (NEW.has(sp.k)) return fireNew(sp.k as NewKind, cast);
  switch (sp.k) {
    case 'bolt':
    case 'drain':
    case 'lance': {
      const from = origin(rt, disc, sp);
      V.gather(from, s, 0.8 * big);
      const lance = sp.k === 'lance';
      V.projectile({
        from, dir: rt.aimDir(p, from), speed: lance ? 38 : sp.sh === 'rock' || sp.sh === 'eye' ? 18 : 26, range: 32, style: s, shape: lance ? 'spear' : 'orb', model: sp.sh,
        size: (lance ? (sp.sh ? 1.1 : 1.3) : sp.sh ? 1 : 0.75) * big, radius: lance ? 0.5 : 0.65, pierce: lance,
        onHit: (t, at, d) => {
          hitOne(rt, disc, sp.k === 'drain' ? { ...sp, fx: 'leech' } : sp, t, amt, d);
          if (sp.r) hitArea(rt, disc, sp, at, sp.r, amt * 0.5, { skip: new Set([t.id]) });
          if (sp.k === 'drain') V.beam(() => t.center, () => P.center, s, (() => { const end = performance.now() + 450; return () => performance.now() < end; })(), 0.06);
        },
      });
      return;
    }
    case 'volley': {
      const from = origin(rt, disc, sp);
      const n = sp.n ?? 5;
      const aim = rt.aimDir(p, from);
      const blade = s === 'steel' || s === 'gale' || s === 'wind' || s === 'blood';
      V.gather(from, s, 1);
      for (let i = 0; i < n; i++) {
        const dir = aim.clone().applyAxisAngle(UP, (i / Math.max(1, n - 1) - 0.5) * 0.9);
        rt.later(i * 0.05, () => V.projectile({
          from: from.clone(), dir, speed: 24, range: 22, style: s, shape: blade ? 'blade' : 'orb', model: sp.sh, size: (sp.sh ? 0.8 : 0.5) * big, radius: 0.55,
          onHit: (t, _a, d) => hitOne(rt, disc, sp, t, amt, d),
        }));
      }
      return;
    }
    case 'chain': {
      const from = origin(rt, disc, sp);
      let cur: Target | null = p.target?.alive ? p.target : rt.nearestEnemy(P.center, 18);
      if (!cur) {
        V.lightning(from, from.clone().addScaledVector(P.forward, 9), s, 1.4 * big);
        return;
      }
      const hit = new Set<number>();
      let src = from, k = 1;
      for (let i = 0; i < (sp.n ?? 4) && cur; i++) {
        const t: Target = cur;
        hit.add(t.id);
        const a = src.clone(), b = t.center.clone(), dmg = amt * k;
        rt.later(i * 0.09, () => {
          V.lightning(a, b, s, 1.4 * big);
          if (t.alive) hitOne(rt, disc, sp, t, dmg, b.clone().sub(a).setY(0).normalize());
        });
        src = b;
        k *= 0.85;
        cur = rt.nearestEnemy(b, 8, hit);
      }
      return;
    }
    case 'nova': {
      const r = sp.r ?? 4.5;
      hitArea(rt, disc, sp, P.pos, r, amt);
      V.nova(P.pos, s, r);
      // Ground-breakers throw up stone, ice or iron at their edge.
      if (s === 'earth' || s === 'frost' || s === 'steel') for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        V.rise(P.pos.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.62, 0, Math.sin(a) * r * 0.62)), s, 0.8 * big, 0.3, 3, 0.8);
      }
      P.onShake?.(sp.big ? 0.6 : 0.3);
      return;
    }
    case 'cone': {
      const r = sp.r ?? 6;
      hitArea(rt, disc, blow, P.pos, r, amt * share, { ...soft, cone: { dir: P.forward, cos: 0.45 } });
      for (let i = 0; i < (beats > 1 ? 12 : 36); i++) {
        const dir = P.forward.applyAxisAngle(UP, (Math.random() - 0.5) * 1.6);
        V.fx.add.spawn({ pos: P.center.addScaledVector(P.forward, 0.8), vel: dir.multiplyScalar(r * 2.6).add(new THREE.Vector3(0, (Math.random() - 0.3) * 2, 0)), spread: 1, count: 1, life: [0.25, 0.45], size: [0.3, 0.02], color: 0xffffff, color2: V.color(s), drag: 2 });
      }
      V.slash(P.center.addScaledVector(P.forward, 1.0), P.yaw, r * 0.6, s, 0.7, (TILT[sp.mo] ?? 0.55) * (beat % 2 ? -1 : 1));
      V.flash(P.center.addScaledVector(P.forward, 1.2), s, 1.2);
      return;
    }
    case 'smite': {
      const at = landing(p), r = sp.r ?? 3;
      V.groundCircle(at, s, r * 2.2, 0.8);
      rt.later(0.32, () => {
        if (s === 'earth' || s === 'frost' || s === 'steel' || s === 'nature' || s === 'blood') V.rise(at, s, 2.4 * big, r * 0.4, 7, 1.2);
        else V.pillar(at, s, Math.max(0.6, r * 0.45), 10);
        V.impact(at.clone().setY(at.y + 0.4), s, 1.1 * big);
        hitArea(rt, disc, sp, at, r, amt);
        P.onShake?.(0.3);
      });
      return;
    }
    case 'meteor': {
      const at = landing(p), r = sp.r ?? 4;
      V.groundCircle(at, s, r * 2.4, 1.3);
      if (sp.sh) {
        const top = at.clone().add(new THREE.Vector3(-3, 14, -3)), size = (sp.sh === 'ship' ? 2 : 2.6) * big;
        V.prop(sp.sh, s, size, 1, (o, t) => {
          o.position.lerpVectors(top, at, Math.min(1, t / 0.9) ** 2);
          o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), at.clone().sub(top).normalize());
        });
      }
      V.meteor(at, s, (sp.sh ? 0.5 : 1.1) * big, 0.9, () => {
        hitArea(rt, disc, sp, at, r, amt);
        V.nova(at, s, r);
        P.onShake?.(0.6);
      });
      return;
    }
    case 'zone': {
      const at = landing(p), r = sp.r ?? 3.5, life = (sp.t ?? 5) * P.mods.duration;
      V.impact(at.clone().setY(at.y + 0.3), s, 0.9 * big);
      V.spiral(at, s, 2.6, r * 0.7, 24);
      V.zone({
        pos: at, radius: r, life, style: s, every: 0.5, motes: 40,
        onTick: (z) => hitArea(rt, disc, sp, z.pos, z.radius, amt * 0.22, { poise: 15 }),
      });
      return;
    }
    case 'dash': {
      // Fires on every event of the dash: cut everything you pass through, once each.
      p.skip ??= new Set();
      const hits = hitArea(rt, disc, sp, P.pos, 2 * big, amt, { skip: p.skip });
      V.fx.add.spawn({ pos: P.center, spread: 2, count: 14, life: [0.25, 0.5], size: [0.35, 0.02], color: 0xffffff, color2: V.color(s), drag: 3, jitter: 0.5 });
      V.flash(P.center, s, 0.7);
      if (hits.length) V.slash(P.center, P.yaw, 1.8, s, 1, 0.2);
      if (p.n === 0) V.ring(P.pos, s, 4);
      return;
    }
    case 'blink': {
      V.impact(P.center, s, 0.8);
      if (!blink(cast, sp.r ?? 8)) return false;
      V.nova(P.pos, s, 3);
      if (sp.d) hitArea(rt, disc, sp, P.pos, 3, amt);
      return;
    }
    case 'strike': {
      const at = P.pos.clone().addScaledVector(P.forward, 1.6), r = sp.r ?? 2.6, last = beat >= beats - 1;
      const got = hitArea(rt, disc, blow, at, r, amt * share, soft);
      const fist = BODILY.has(sp.mo) || !P.equip.mainWeapon;
      const tilt = TILT[sp.mo] ?? [0.9, -0.5, 0.2, -1.1, 1.4][beat % 5];
      if (fist) {
        V.flash(P.center.addScaledVector(P.forward, 1.1), s, last ? 1.3 : 0.7);
        for (const t of got) V.impact(t.center, s, last ? 1 * big : 0.5);
      } else {
        V.slash(P.center.addScaledVector(P.forward, 0.9), P.yaw, r * (last ? 1.1 : 0.8), s, 1.2, tilt);
        if (sp.mo === 'xcut') V.slash(P.center.addScaledVector(P.forward, 0.9), P.yaw, r * 1.1, s, 1.2, -tilt);
      }
      if (!last) return;
      V.impact(at.clone().setY(at.y + (fist ? 1.1 : 0.3)), s, 1.1 * big);
      V.ring(at, s, r * 3);
      if ((sp.mo === 'hammer' || sp.mo === 'plunge') && s === 'earth') V.rise(at, s, 1.1 * big, 0.8, 6, 0.9);
      P.onShake?.(0.35 * Math.sqrt(big));
      return;
    }
    case 'whirl': {
      const r = sp.r ?? 3.2;
      hitArea(rt, disc, blow, P.pos, r, amt * share * 1.2, soft);
      V.spinSlash(P.pos, r, s);
      if (beat >= beats - 1) V.ring(P.pos, s, r * 2.4);
      V.flash(P.center, s, 1);
      return;
    }
    case 'buff': {
      const life = (sp.t ?? 10) * R(p.rank) * P.mods.duration;
      rt.addBuff(key, life);
      procRun(rt, key, life * P.mods.duration);
      // Take a shape: it stands up over you, then sinks in.
      if (sp.sh) V.prop(sp.sh, s, 1.5 * Math.sqrt(big), 1.5, (o, t) => {
        o.position.copy(P.pos).setY(P.pos.y + (o.userData.legs ? 0 : 1.9) + t * 0.35);
        o.rotation.y = P.yaw;
      });
      V.aura(() => P.pos, s, 1.1, life);
      V.spiral(P.pos, s, 2.8, 1.0, 30);
      V.nova(P.pos, s, sp.big ? 6 : 3);
      return;
    }
    case 'ward': {
      const life = (sp.t ?? 8) * P.mods.duration;
      rt.shield((sp.d ?? 40) * R(p.rank) * (melee(disc) ? 1 : rt.paths.spellPower), life, 'barrier', s);
      V.spiral(P.pos, s, 2.6, 1.2, 26);
      V.flash(P.center, s, 1.5);
      V.ring(P.pos, s, 4);
      return;
    }
    case 'heal': {
      const life = sp.t ?? 4, pulses = 5;
      const each = (P.maxHp * ((sp.d ?? 30) / 100) * R(p.rank)) / pulses;
      V.pillar(P.pos, s, 0.9, 6);
      V.aura(() => P.pos, s, 1.2, life);
      for (let i = 0; i < pulses; i++) rt.later((i * life) / pulses, () => {
        P.heal(each);
        V.fx.add.spawn({ pos: P.center, spread: 1.2, count: 14, life: [0.5, 1], size: [0.14, 0.01], color: 0xffffff, color2: V.color(s), upBias: 1.4, jitter: 0.6 });
      });
      return;
    }
    case 'trap': {
      // Set at your feet (or the target spot): the first foe to step in springs it.
      const at = melee(disc) ? P.pos.clone().addScaledVector(P.forward, 1.5) : landing(p), r = sp.r ?? 3, life = (sp.t ?? 20) * P.mods.duration;
      V.groundCircle(at, s, 1.2, 0.6);
      V.zone({
        pos: at, radius: 1.2, life, style: s, every: 0.2, motes: 6,
        onTick: (z) => {
          if (!V.near(z.pos, 1.6).length) return;
          z.done = true;
          hitArea(rt, disc, sp, z.pos, r, amt);
          V.nova(z.pos, s, r);
          V.impact(z.pos.clone().setY(z.pos.y + 0.4), s, 1.1 * big);
          P.onShake?.(0.25);
        },
      });
      return;
    }
    case 'leap': {
      // The motion carried you there (SkillDef.reach): this is the landing.
      const r = sp.r ?? 3.5;
      hitArea(rt, disc, sp, P.pos.clone().addScaledVector(P.forward, 0.6), r, amt);
      V.nova(P.pos, s, r);
      V.pillar(P.pos, s, 0.8, 5);
      if (s === 'earth' || s === 'steel') V.rise(P.pos.clone().addScaledVector(P.forward, 1), s, 1 * big, 0.9, 6, 0.8);
      P.onShake?.(0.45 * Math.sqrt(big));
      return;
    }
    case 'grab': {
      // A hook, a chain or a hand: drag the foe to you and hit it.
      const t = p.target?.alive ? p.target : rt.nearestEnemy(P.center, sp.r ?? 10);
      if (!t) return;
      const toMe = P.pos.clone().sub(t.position).setY(0).normalize();
      V.beam(() => P.center, () => t.center, s, (() => { const end = performance.now() + 300; return () => performance.now() < end; })(), 0.07);
      hitOne(rt, disc, sp, t, amt, toMe);
      rt.hit(t, 1, { poise: 260, dir: toMe, noVerdict: true, kit: true });
      V.burst(t.center, s, 0.7, 3);
      return;
    }
    case 'spirit': familiar(cast); return;
  }
}

function text(disc: string, sp: Spec): SkillDef['text'] {
  return (r) => {
    const d = dmgText(disc, sp, r);
    const fx = sp.fx ? RIDER[sp.fx] : '';
    const t = (x?: number) => `${Math.round((x ?? 10) * (sp.k === 'buff' ? R(r) : 1))} s`;
    let what = '';
    const beats = beatsOf(sp), many = SHARED.has(sp.k) && beats > 1;
    const part = (k: number) => dmgText(disc, sp, r, k);
    switch (sp.k) {
      case 'bolt': what = `Deals ${d}${sp.r ? `, splashing ${sp.r} m around` : ''}.`; break;
      case 'drain': what = `Deals ${d} and drinks a quarter of it back as health.`; break;
      case 'lance': what = `Pierces everything in a line for ${d}.`; break;
      case 'volley': what = `Looses ${sp.n ?? 5} in a fan, each for ${d}.`; break;
      case 'chain': what = `Leaps between up to ${sp.n ?? 4} enemies for ${d}, a little less each hop.`; break;
      case 'nova': what = `Bursts out ${sp.r ?? 4.5} m around you for ${d}.`; break;
      case 'cone': what = many ? `${beats} blows across everything within ${sp.r ?? 6} m in front of you, ${d} in all.` : `Blasts a ${sp.r ?? 6} m cone in front of you for ${d}.`; break;
      case 'smite': what = `Strikes the target spot (${sp.r ?? 3} m) for ${d}.`; break;
      case 'meteor': what = `Calls it down on your target: ${d} across ${sp.r ?? 4} m.`; break;
      case 'zone': what = `Leaves a ${sp.r ?? 3.5} m field for ${t(sp.t)} that deals ${dmgText(disc, sp, r, 0.22)} twice a second.`; break;
      case 'dash': what = `Surge forward, hitting everything you pass for ${d}.`; break;
      case 'blink': what = `Vanish and reappear ${sp.r ?? 8} m ahead${sp.d ? `, bursting for ${d} where you land` : ''}.`; break;
      case 'strike': what = many ? `${beats} blows in front of you, ${d} in all, the last the heaviest.` : `One blow in front of you for ${d}.`; break;
      case 'whirl': what = `${beats === 1 ? 'A cut' : `${beats} spinning cuts`} all around you (${sp.r ?? 3.2} m), ${part(1.2)} in all.`; break;
      case 'buff': what = `For ${t(sp.t)}: ${modsText(sp.m)}${sp.pr ? `, and ${PROC_TEXT[sp.pr]}` : ''}.`; break;
      case 'ward': what = `A barrier soaks up ${Math.round((sp.d ?? 40) * R(r))} damage for ${t(sp.t ?? 8)}.`; break;
      case 'heal': what = `Restores ${Math.round((sp.d ?? 30) * R(r))}% of your health over ${t(sp.t ?? 4)}.`; break;
      case 'spirit': what = `For ${t(sp.t ?? 15)} it strikes the nearest enemy every second for ${dmgText(disc, sp, r, 0.45)}.`; break;
      case 'trap': what = `Set a trap that waits ${t(sp.t ?? 20)}; the first enemy to step on it springs it for ${d} across ${sp.r ?? 3} m.`; break;
      case 'leap': what = `Leap up to 12 m at your target and land for ${d} across ${sp.r ?? 3.5} m.`; break;
      case 'launch': what = `Knocks everything in front of you into the air for ${d}.`; break;
      case 'throw': what = `Seize an enemy in reach and hurl it for ${d}. It hurts whatever it lands on.`; break;
      case 'execute': what = `${part(0.9)}; ${part(1.6)} to an enemy below a third of its health.`; break;
      case 'backstab': what = `Appear behind an enemy up to 12 m away and strike for ${d}.`; break;
      case 'skirmish': what = `Flicker between enemies within ${sp.r ?? 10} m, ${beats} cuts of ${part(0.4)}.`; break;
      case 'counter': what = `Wait ${sp.t ?? 1.8} s. The next blow is turned aside and answered for ${part(1.4)}.`; break;
      case 'wave': what = `Rolls out ${sp.big ? 13 : 11} m in front of you, hitting everything in its way for ${d}.`; break;
      case 'fissure': what = `Runs along the ground ahead of you, breaking up under everything in line for ${d}.`; break;
      case 'breath': what = `Pours out over ${sp.r ?? 6} m in front of you, turning as you turn, ${part(1.15)} in all.`; break;
      case 'beam': what = `${sp.n ? `A fan of ${sp.n} beams` : 'A steady beam'} you can sweep, ${part(1.15)} in all to everything ${sp.n ? 'they touch' : 'it touches'}.`; break;
      case 'rings': what = `Three rings go out one after another, to ${sp.r ?? 5} m, each for ${part(0.42)}.`; break;
      case 'barrage': what = `${sp.n ?? 5} in quick succession, each for ${part(Math.min(1, 2.4 / (sp.n ?? 5)))}.`; break;
      case 'seeker': what = `${(sp.n ?? 3) === 1 ? 'It turns to follow its target' : `${sp.n ?? 3} of them hunt down whoever is near`}, ${(sp.n ?? 3) === 1 ? 'for' : 'each for'} ${part(Math.min(1, 2.4 / (sp.n ?? 3)))}.`; break;
      case 'boomerang': what = `Flies out through everything and comes back to your hand, ${part(0.6)} each way.`; break;
      case 'lob': what = `Breaks over ${sp.r ?? 3} m for ${part(sp.t ? 0.5 : (sp.n ?? 1) > 1 ? 0.6 : 1)}${sp.t ? `, then lingers for ${t(sp.t)}, ${part(0.22)} twice a second` : (sp.n ?? 1) > 1 ? `, scattering ${sp.n! - 1} more for ${part(0.35)} each` : ''}.`; break;
      case 'rain': what = sp.n && !sp.t ? `${sp.n} fall across ${sp.r ?? 4} m, each for ${part(Math.min(1, 3 / sp.n))}.` : `Falls across ${sp.r ?? 4} m for ${t(sp.t ?? 2)}, four times a second, each for ${part(0.24)}.`; break;
      case 'cage': what = `Closes round everything within ${Math.min(3.4, sp.r ?? 2.2)} m and holds it ${Math.min(5, sp.t ?? 3)} s: ${part(0.5)} as it shuts and again as it breaks.`; break;
      case 'mines': what = `Scatters ${sp.n ?? 5} ahead of you that wait ${t(sp.t ?? 20)}; each goes off under the first to come near, for ${part(Math.min(0.6, 2.4 / (sp.n ?? 5)))}.`; break;
      case 'vortex': what = `Drags everything within ${sp.r ?? 4.5} m together for ${t(sp.t ?? 2)}, then collapses for ${part(0.6)}.`; break;
      case 'storm': what = `Follows you for ${t(sp.t ?? 6)}, striking enemies within ${sp.r ?? 7} m three times a second for ${part(0.18)}.`; break;
      case 'wall': what = `Stands in front of you for ${t(sp.t ?? 6)}, throwing back whoever touches it for ${part(0.3)}.`; break;
      case 'totem': what = `Stands where you set it for ${t(sp.t ?? 12)}, shooting the nearest enemy every second for ${part(0.45)}.`; break;
      case 'orbit': what = `${sp.n ?? 5} circle you for ${t(sp.t ?? 6)}, striking whoever comes close: ${part(1.5)} in all.`; break;
      case 'aura': what = `Goes where you go for ${t(sp.t ?? 6)}, dealing ${part(0.22)} twice a second within ${sp.r ?? 4} m.`; break;
      case 'shell': what = `A barrier soaks up ${Math.round((sp.d ?? 40) * R(r))} damage for ${t(sp.t ?? 8)}, and bursts when it goes.`; break;
      case 'mend': what = `Restores ${Math.round((sp.d ?? 30) * 0.7 * R(r))}% of your health at once.`; break;
      case 'spring': what = `Heals you while you stand in it: ${Math.round((sp.d ?? 30) * 1.15 * R(r))}% of your health over ${t(sp.t ?? 5)}.`; break;
      case 'summon': what = `${sp.n && sp.n > 1 ? `${sp.n} fight` : 'It fights'} at your side for ${t(sp.t ?? 15)}, striking for ${part(0.5 / Math.sqrt(sp.n ?? 1))}.`; break;
      case 'grab': what = `Drag an enemy up to ${sp.r ?? 10} m away to you, hitting it for ${d}.`; break;
    }
    const res = FORGE_HOOKS.res?.(disc);
    const eco = res ? `${sp.gain ? ` Gives ${sp.gain} ${res}.` : ''}${sp.spend ? (sp.spend === 'all' ? ` Spends all your ${res}: up to twice the damage at full.` : ` Spends ${sp.spend} ${res} for half again the damage, if you have it.`) : ''}` : '';
    const fxText = sp.fx === 'mark' && FORGE_HOOKS.markName?.(disc) ? ` Lays ${FORGE_HOOKS.markName(disc)} on them.` : fx;
    return `${sp.say} ${what}${fxText}${eco}`;
  };
}

/** Turn a discipline's specs into SkillDefs keyed 'disc:Name'. */
export function forge(disc: string, specs: Record<string, Spec>): Record<string, SkillDef> {
  const out: Record<string, SkillDef> = {};
  const m = melee(disc);
  for (const [name, sp] of Object.entries(specs)) {
    const key = `${disc}:${name}`;
    if (sp.k === 'buff' && sp.m) FORGED_BUFFS[key] = sp.m;
    if (sp.k === 'buff' && sp.pr) FORGED_PROCS[key] = { pr: sp.pr, s: sp.s, melee: m, hits: 0 };
    const cost = sp.c ?? (sp.big ? 40 : 18);
    const every = EVERY.has(sp.k);
    const def: SkillDef = {
      cd: sp.cd,
      ...(m ? { stamina: cost } : { mana: cost }),
      freeAim: true,
      range: sp.k === 'chain' ? 18 : 22,
      action: motionAction(sp.mo),
      kind: sp.k,
      air: AIRY.has(sp.k),
      reach: sp.k === 'leap' ? 12 : undefined,
      text: text(disc, sp),
    };
    // The class economy: spend before the first blow lands, gain when it's used.
    const economy = (p: Pending) => {
      if (p.n > 0 || (p as Pending & { paid?: boolean }).paid) return;
      (p as Pending & { paid?: boolean }).paid = true;
      if (sp.spend) p.k *= FORGE_HOOKS.spend?.(disc, sp.spend) ?? 1;
      if (sp.gain) FORGE_HOOKS.gain?.(disc, sp.gain);
    };
    def.on = (rt, p) => {
      if (!every && p.n > 0) return;
      economy(p);
      fire(rt, disc, key, sp, p);
    };
    out[key] = def;
  }
  return out;
}

// ======================================================================================
// The specs
// ======================================================================================
type S = Spec;
const k = (kind: Kind, s: Style, cd: number, say: string, o: Partial<S> & Pick<S, 'mo'>): S => ({ k: kind, s, cd, say, ...o });

const SPECS: Record<string, Record<string, S>> = {
  // ---- combat classes -------------------------------------------------------------------
  dawnblade: {
    'Dawn Strike': k('strike', 'light', 5, 'Bring your blade down wrapped in morning light.', { mo: 'chop', d: 32, c: 18, fx: 'brand' }),
    'Solar Arc': k('whirl', 'light', 8, 'Spin, trailing two arcs of sunfire.', { mo: 'spincut', d: 30, c: 22, r: 3.4 }),
    Sunburst: k('nova', 'light', 14, 'Slam your sword down and the light breaks out of it.', { mo: 'plunge', d: 34, c: 28, r: 5, fx: 'stun' }),
    'Wrath of Morning': k('meteor', 'light', 45, 'Call the morning star down on your foe.', { mo: 'callsky', sh: 'sun', d: 80, c: 40, r: 5.5, big: true, fx: 'brand' }),
    'Sanctified Ground': k('zone', 'light', 16, 'Hallow the ground at your feet; the unholy burn in it.', { mo: 'kneel', d: 30, c: 20, r: 3.6, t: 8 }),
    'Aegis of Dawn': k('ward', 'light', 20, 'A shell of dawnlight closes around you.', { mo: 'forearms', d: 45, c: 20, t: 10 }),
    'Rising Light': k('heal', 'light', 30, 'Kneel, and the light lifts you back up.', { mo: 'praise', d: 30, c: 22, t: 4 }),
    Daybreak: k('buff', 'light', 60, 'The sun stands still over you.', { mo: 'empower', sh: 'sun', c: 35, t: 12, m: { dmgTaken: -0.3, melee: 0.25 }, pr: 'arcs', big: true }),
    Sunstep: k('dash', 'light', 7, 'A streak of gold across the field.', { mo: 'dashcut', d: 18, c: 18 }),
    'Judgment Leap': k('leap', 'light', 10, 'Leap, and land as a pillar of light.', { mo: 'leapchop', d: 34, c: 24, r: 3 }),
    'Radiant Charge': k('dash', 'light', 12, 'Charge shield-first, blazing.', { mo: 'shoulder', d: 28, c: 26, fx: 'stun' }),
    'Hour of the Sun': k('buff', 'light', 60, 'For a little while you are the noon.', { mo: 'swear', c: 35, t: 15, m: { attackSpeed: 0.3, moveSpeed: 0.2, melee: 0.2 }, pr: 'blade', big: true }),
  },
  warbreaker: {
    Skullsplitter: k('execute', 'blood', 6, 'An overhead blow meant to end the argument.', { mo: 'chop', d: 40, c: 22, fx: 'bleed' }),
    Earthbreaker: k('fissure', 'blood', 10, 'Drive the blade into the ground and split it.', { mo: 'hammer', d: 30, c: 28, r: 4.5, fx: 'stun' }),
    'Ruinous Blow': k('strike', 'blood', 16, 'Everything you have, in one swing.', { mo: 'execute', d: 72, c: 35, r: 3, fx: 'stun' }),
    'The Last Swing': k('whirl', 'blood', 45, 'A storm of steel that clears the field.', { mo: 'windmill', d: 70, c: 40, r: 5.5, big: true, fx: 'bleed' }),
    'Blood Howl': k('buff', 'blood', 20, 'Howl until your blood answers.', { mo: 'roar', c: 15, t: 10, m: { melee: 0.2, poise: 0.2 }, pr: 'leech' }),
    Frenzy: k('buff', 'blood', 24, 'Stop thinking. Swing.', { mo: 'bleedpalm', c: 15, t: 8, m: { attackSpeed: 0.3, dmgTaken: 0.1 }, pr: 'echo' }),
    Rampage: k('dash', 'blood', 12, 'Run straight through them.', { mo: 'shoulder', d: 26, c: 25, fx: 'bleed' }),
    'Avatar of War': k('buff', 'blood', 70, 'Become the thing the orcs sing about.', { mo: 'empower', sh: 'figure', c: 40, t: 15, m: { melee: 0.35, dmgTaken: -0.25, poise: 0.4 }, pr: 'thorns', big: true }),
    'Shrug Off': k('mend', 'blood', 25, 'Spit, roll your shoulders, keep going.', { mo: 'swear', d: 25, c: 15 }),
    'Iron Roar': k('nova', 'blood', 14, 'A roar that knocks the wind out of them.', { mo: 'burst', d: 12, c: 18, r: 6, fx: 'stun' }),
    'Last Stand': k('ward', 'blood', 40, 'Plant your feet. Not one more step.', { mo: 'stance', d: 70, c: 20, t: 8 }),
    'Mountain That Walks': k('buff', 'blood', 60, 'Nothing moves you.', { mo: 'beatchest', sh: 'fist', c: 35, t: 12, m: { dmgTaken: -0.45, moveSpeed: -0.1, poise: 0.3 }, big: true }),
  },
  oathbreaker: {
    'Black Shield': k('shell', 'shadow', 16, 'Your shield turns black and drinks the blows.', { mo: 'forearms', d: 45, c: 18 }),
    'Penance Strike': k('strike', 'shadow', 7, 'Strike as if you could take it back.', { mo: 'chop', d: 40, c: 22, fx: 'leech' }),
    'Forsworn Wall': k('wall', 'shadow', 30, 'Stand like the oath you broke.', { mo: 'plunge', d: 74, c: 20, t: 7 }),
    'Self Flagellation': k('buff', 'blood', 20, 'Pain, turned outward.', { mo: 'bleedpalm', c: 10, t: 10, m: { melee: 0.3, dmgTaken: 0.15 }, pr: 'thorns' }),
    Reckoning: k('nova', 'shadow', 16, 'Every sin you carry, released at once.', { mo: 'burst', d: 40, c: 28, r: 4.5 }),
    'Last Confession': k('execute', 'shadow', 30, 'Say it aloud, and let it fall on them.', { mo: 'execute', d: 60, c: 30, fx: 'leech' }),
    Sentinel: k('counter', 'steel', 20, 'The old watch, kept again.', { mo: 'stance', d: 58, c: 15, t: 2.4 }),
    Ambush: k('backstab', 'shadow', 10, 'Out of the dark, through them.', { mo: 'backstab', d: 34, c: 20, fx: 'bleed' }),
    'Hold the Road': k('rings', 'steel', 18, 'None shall pass.', { mo: 'hammer', d: 24, c: 26, r: 5, fx: 'stun' }),
    // the capstones (the classes update: they had none)
    'The Knight Who Fell': k('buff', 'shadow', 60, 'Wear the fall like armour.', { mo: 'empower', sh: 'figure', c: 35, t: 15, m: { melee: 0.35, dmgTaken: -0.35, poise: 0.4 }, pr: 'blade', big: true }),
    Absolution: k('mend', 'light', 75, 'Forgiven, for a moment.', { mo: 'kneel', d: 70, c: 35, big: true }),
    'None Shall Pass': k('wave', 'steel', 50, 'Plant your feet on the road and let nothing through.', { mo: 'windmill', sh: 'shield', d: 80, c: 40, r: 7, big: true, fx: 'stun' }),
  },

  // ---- magic classes ---------------------------------------------------------------------
  cryomancer: {
    'Frost Shard': k('bolt', 'frost', 2, 'A shard of blue ice.', { mo: 'flick', sh: 'shard', d: 18, c: 10 }),
    'Ice Lance': k('lance', 'frost', 6, 'A spear of ice that goes through everything.', { mo: 'hurlspell', d: 30, c: 18 }),
    'Glacial Spike': k('smite', 'frost', 12, 'A spike of glacier erupts under them.', { mo: 'raise', d: 48, c: 28, r: 2.6, fx: 'stun' }),
    'Comet of Ice': k('meteor', 'frost', 45, 'A comet of ancient ice.', { mo: 'callsky', d: 95, c: 45, r: 5.5, big: true, fx: 'stun' }),
    'Frost Nova': k('nova', 'frost', 10, 'The air around you freezes solid.', { mo: 'clap', d: 22, c: 20, r: 5, fx: 'stun' }),
    Blizzard: k('rain', 'frost', 18, 'A howling storm of ice on one spot.', { mo: 'conduct', d: 42, c: 30, r: 5, t: 6 }),
    'Frozen Ground': k('zone', 'frost', 16, 'Rime spreads across the ground and bites.', { mo: 'groundpalm', d: 26, c: 22, r: 4, t: 8 }),
    'Endless Winter': k('storm', 'frost', 60, 'Winter, here, now, for everyone.', { mo: 'float', d: 85, c: 50, r: 8, t: 10, big: true }),
    'Ice Barrier': k('shell', 'frost', 18, 'A shell of clear ice.', { mo: 'orbit', sh: 'shard', d: 45, c: 20 }),
    'Frost Step': k('blink', 'frost', 6, 'Shatter and reform ahead.', { mo: 'vanish', d: 18, c: 12, r: 8, fx: 'stun' }),
    Cryostasis: k('heal', 'frost', 40, 'Freeze yourself still while the wounds close.', { mo: 'forearms', d: 40, c: 20, t: 3 }),
    Avalanche: k('wave', 'frost', 40, 'The mountain comes down in front of you.', { mo: 'push', sh: 'rock', d: 75, c: 45, r: 9, big: true, fx: 'stun' }),
  },
  shadowcaller: {
    'Hex Bolt': k('bolt', 'shadow', 2.5, 'A bolt of cursed dark.', { mo: 'flick', sh: 'eye', d: 20, c: 10 }),
    Wither: k('zone', 'shadow', 12, 'The ground rots under them.', { mo: 'groundpalm', d: 32, c: 20, r: 3, t: 6 }),
    Doom: k('smite', 'shadow', 18, 'Name them, and the dark falls on them.', { mo: 'crush', d: 62, c: 30, r: 2.2, fx: 'stun' }),
    'Night Eternal': k('aura', 'shadow', 60, 'Night falls on one place and never lifts.', { mo: 'float', d: 90, c: 50, r: 7, t: 8, big: true, fx: 'pull' }),
    'Soul Drain': k('drain', 'shadow', 5, 'Pull the life out of them.', { mo: 'channel', d: 26, c: 14 }),
    Reap: k('cone', 'shadow', 9, 'A scythe of shadow sweeps the field.', { mo: 'scythe', d: 34, c: 22, r: 5, fx: 'leech' }),
    'Soul Storm': k('seeker', 'shadow', 14, 'Loose the souls you carry.', { mo: 'burst', sh: 'skull', d: 14, c: 30, n: 6, fx: 'leech' }),
    'The Reaper Walks': k('spirit', 'shadow', 60, 'Something tall and patient walks beside you.', { mo: 'command', sh: 'figure', d: 34, c: 40, t: 20, big: true, fx: 'leech' }),
    'Shadow Step': k('blink', 'shadow', 6, 'Step into your own shadow and out of another.', { mo: 'vanish', d: 14, c: 12, r: 9 }),
    'Umbral Ward': k('ward', 'shadow', 20, 'A cloak of dark that turns blows.', { mo: 'shroud', d: 45, c: 20, t: 10 }),
    'Shade Form': k('buff', 'shadow', 30, 'Become half shadow.', { mo: 'sigil', sh: 'figure', c: 25, t: 8, m: { dmgTaken: -0.35, moveSpeed: 0.25 } }),
    Eclipse: k('rings', 'shadow', 50, 'Blot out the sun.', { mo: 'callsky', d: 85, c: 45, r: 8, big: true, fx: 'stun' }),
  },
  voidwalker: {
    'Void Bolt': k('bolt', 'void', 2.5, 'A sphere of nothing.', { mo: 'hurlspell', d: 22, c: 11 }),
    Rift: k('zone', 'void', 12, 'Tear a hole in the world; it drags at everything.', { mo: 'tear', d: 32, c: 22, r: 3, t: 5, fx: 'pull' }),
    Singularity: k('vortex', 'void', 18, 'A point of infinite weight.', { mo: 'gather', d: 56, c: 32, r: 4, fx: 'pull' }),
    'Collapse of Stars': k('meteor', 'void', 60, 'A dead star, falling.', { mo: 'callsky', sh: 'moon', d: 105, c: 50, r: 6, big: true, fx: 'pull' }),
    Crush: k('smite', 'void', 8, 'Gravity, all at once, on one spot.', { mo: 'crush', d: 34, c: 18, r: 2.5, fx: 'stun' }),
    'Gravity Lance': k('beam', 'void', 8, 'A line of crushing weight.', { mo: 'channel', d: 32, c: 20 }),
    'Black Hole': k('vortex', 'void', 30, 'Nothing escapes it.', { mo: 'weave', d: 52, c: 38, r: 6, t: 5, fx: 'pull' }),
    'The Great Attractor': k('vortex', 'void', 60, 'Everything falls toward you, and breaks.', { mo: 'float', d: 95, c: 50, r: 9, t: 2, big: true, fx: 'pull' }),
    'Phase Shift': k('blink', 'void', 5, 'Step through the space between.', { mo: 'vanish', c: 10, r: 10 }),
    'Void Shell': k('shell', 'void', 20, 'Wrap yourself in nothing.', { mo: 'forearms', d: 50, c: 22 }),
    Riftwalk: k('dash', 'void', 10, 'Walk the rift, tearing them as you go.', { mo: 'glide', d: 30, c: 20 }),
    'Step Beyond': k('buff', 'void', 70, 'Stand half outside the world.', { mo: 'shroud', c: 40, t: 10, m: { dmgTaken: -0.5, moveSpeed: 0.35, spell: 0.25 }, pr: 'arcs', big: true }),
  },

  // ---- callings -----------------------------------------------------------------------------
  beastbinding: {
    'Slime Burst': k('lob', 'nature', 8, 'Uncork a slime essence; it bursts everywhere.', { mo: 'lob', sh: 'flask', d: 18, c: 14, fx: 'stun' }),
    'Wolf Spirit': k('summon', 'nature', 25, 'A wolf of green light runs at your side.', { mo: 'whistle', ally: 'wolf', d: 22, c: 20, t: 15 }),
    'Bat Swarm': k('seeker', 'shadow', 12, 'A jar of bats, opened at them.', { mo: 'overarm', sh: 'bat', d: 10, c: 22, n: 8, fx: 'leech' }),
    Chimera: k('spirit', 'nature', 60, 'Every essence at once, in one terrible shape.', { mo: 'burst', sh: 'dragon', d: 42, c: 40, t: 25, big: true }),
    'Spirit Hawk': k('spirit', 'wind', 20, 'A hawk of wind circles above you.', { mo: 'command', sh: 'hawk', d: 18, c: 18, t: 20 }),
    'Bear Spirit': k('ward', 'nature', 22, 'The bear stands over you.', { mo: 'beatchest', d: 50, c: 20, t: 12 }),
    'Stag Spirit': k('wave', 'nature', 10, 'Ride the charge of a spirit stag.', { mo: 'raise', sh: 'stag', d: 30, c: 20, fx: 'stun' }),
    'King of Beasts': k('buff', 'nature', 60, 'Every beast you have bound lends you its strength.', { mo: 'empower', sh: 'stag', c: 40, t: 15, m: { melee: 0.25, spell: 0.25, moveSpeed: 0.2 }, pr: 'leech', big: true }),
    'Thorn Lash': k('cone', 'nature', 5, 'A whip of thorns.', { mo: 'lash', d: 22, c: 12, r: 5, fx: 'bleed' }),
    Entangle: k('cage', 'nature', 14, 'Roots burst from the ground and hold them.', { mo: 'groundpalm', d: 18, c: 18, fx: 'stun' }),
    'Wild Growth': k('heal', 'nature', 30, 'Moss and flowers close your wounds.', { mo: 'plantdown', d: 35, c: 22, t: 6 }),
    'Heart of the Forest': k('rings', 'nature', 60, 'The old forest rises around your foes.', { mo: 'float', d: 65, c: 45, r: 7, big: true, fx: 'leech' }),
  },

  // ---- hidden classes ---------------------------------------------------------------------
  stormdancer: {
    'Squall Step': k('dash', 'gale', 6, 'Become a gust and pass through them.', { mo: 'dashcut', d: 22, c: 16 }),
    Thunderclap: k('nova', 'gale', 10, 'Clap the air and it answers with thunder.', { mo: 'clap', d: 30, c: 22, r: 4.5, fx: 'stun' }),
    'Storm Waltz': k('whirl', 'gale', 12, 'Dance inside the storm.', { mo: 'pirouette', d: 40, c: 26, r: 4 }),
    'Heart of the Tempest': k('vortex', 'gale', 50, 'Become the eye of a hurricane.', { mo: 'windmill', d: 90, c: 40, r: 7, t: 3, big: true, fx: 'stun' }),
    'Arc Slash': k('cone', 'gale', 5, 'A slash that leaves lightning behind.', { mo: 'cleave', d: 28, c: 15, r: 5 }),
    'Chain Lightning': k('chain', 'gale', 8, 'Lightning jumps from blade to blade.', { mo: 'thrust', d: 30, c: 20, n: 5 }),
    Skyfall: k('smite', 'gale', 14, 'The sky strikes where you point.', { mo: 'callsky', d: 50, c: 28, r: 3.2, fx: 'stun' }),
    'Wrath of the Sky': k('rain', 'gale', 45, 'The whole storm, all at once.', { mo: 'empower', d: 70, c: 40, n: 9, t: 5, big: true }),
    Cloudstep: k('blink', 'gale', 5, 'Step onto the wind and off again.', { mo: 'vanish', c: 12, r: 9 }),
    'Storm Shroud': k('shell', 'gale', 20, 'Wrap yourself in a cloak of storm.', { mo: 'orbit', d: 45, c: 18 }),
    'Gale Mantle': k('buff', 'gale', 26, 'The wind carries you.', { mo: 'swear', c: 18, t: 10, m: { moveSpeed: 0.3, attackSpeed: 0.2 } }),
    'Lord of Storms': k('storm', 'gale', 60, 'A storm cloud follows you, striking at your foes.', { mo: 'conduct', d: 40, c: 40, t: 12, big: true }),
  },
  moonblade: {
    'Moon Draw': k('strike', 'frost', 5, 'Draw, and a crescent of silver follows the blade.', { mo: 'iai', d: 36, c: 18 }),
    'Crescent Wave': k('volley', 'frost', 8, 'Three silver crescents fly from the cut.', { mo: 'backhand', sh: 'crescent', d: 22, c: 20, n: 3 }),
    'Lunar Cleave': k('strike', 'frost', 14, 'A cut the shape of the full moon.', { mo: 'cleave', d: 68, c: 30, r: 3.4, fx: 'stun' }),
    Moonfall: k('meteor', 'frost', 45, 'Cut the moon from the sky.', { mo: 'callsky', sh: 'moon', d: 95, c: 40, r: 6, big: true }),
    'Eclipse Cut': k('dash', 'shadow', 7, 'A cut in the dark.', { mo: 'slidecut', d: 28, c: 18, fx: 'bleed' }),
    'New Moon': k('buff', 'shadow', 22, 'Go dark, like the moon.', { mo: 'shroud', c: 15, t: 10, m: { crit: 0.15, melee: 0.15 } }),
    'Blood Moon': k('whirl', 'blood', 14, 'A red moon rises with your blade.', { mo: 'spincut', d: 40, c: 26, r: 4, fx: 'bleed' }),
    'Total Eclipse': k('rings', 'shadow', 50, 'Darkness at noon, and the blade in it.', { mo: 'plunge', d: 85, c: 40, r: 8, big: true, fx: 'stun' }),
    'Tidal Slash': k('wave', 'frost', 6, 'A wave of silver water.', { mo: 'scythe', d: 30, c: 16, r: 6 }),
    Riptide: k('zone', 'frost', 14, 'The tide pulls them under.', { mo: 'lowsweep', d: 30, c: 22, r: 4, t: 5, fx: 'pull' }),
    'Moon Mirror': k('counter', 'frost', 20, 'A mirror of moonlight turns blows aside.', { mo: 'stance', d: 58, c: 18, t: 2.4 }),
    'Night of a Thousand Moons': k('orbit', 'frost', 50, 'A sky full of silver crescents.', { mo: 'pirouette', sh: 'crescent', d: 30, c: 40, n: 8, t: 7, big: true }),
  },
  swordsaint: {
    'Mirror Cut': k('counter', 'steel', 5, 'A cut that answers theirs.', { mo: 'stance', d: 34, c: 16, t: 2 }),
    'Turning Blade': k('whirl', 'steel', 9, 'Turn every blade around you.', { mo: 'spincut', d: 32, c: 20, r: 3.4, fx: 'stun' }),
    'Heaven Splitter': k('fissure', 'light', 16, 'A cut that parts the clouds.', { mo: 'chop', d: 80, c: 30, r: 3.6 }),
    'Sword of Heaven': k('meteor', 'light', 45, 'A sword of light falls from heaven.', { mo: 'empower', sh: 'sword', d: 100, c: 40, r: 5, big: true, fx: 'stun' }),
    Iai: k('strike', 'steel', 6, 'Draw and cut in one motion, behind them before they see it.', { mo: 'iai', d: 34, c: 16, r: 3.6 }),
    'Hundred Cuts': k('cone', 'steel', 12, 'A hundred cuts, too fast to see.', { mo: 'flurry', d: 12, c: 24, r: 4, n: 9 }),
    'Void Cut': k('lance', 'void', 14, 'A cut through the space itself.', { mo: 'backhand', sh: 'crescent', d: 56, c: 26 }),
    'The Last Lesson': k('skirmish', 'steel', 50, 'Everything forty years of practice taught.', { mo: 'skirmish', d: 95, c: 40, big: true }),
    Meditation: k('heal', 'light', 25, 'Breathe. The wounds close.', { mo: 'lotus', d: 30, c: 12, t: 4 }),
    'Serene Ward': k('ward', 'steel', 18, 'Calm, made solid.', { mo: 'swear', d: 50, c: 16, t: 8 }),
    Enlightenment: k('buff', 'light', 30, 'See every blow before it comes.', { mo: 'kneel', c: 20, t: 10, m: { parryWindow: 0.6, crit: 0.12, attackSpeed: 0.15 }, pr: 'echo' }),
    'Perfect Stillness': k('buff', 'light', 70, 'Nothing touches you.', { mo: 'salute', c: 40, t: 8, m: { dmgTaken: -0.6, melee: 0.3 }, big: true }),
  },
  reaver: {
    Rend: k('strike', 'blood', 5, 'Tear them open.', { mo: 'cleave', d: 32, c: 16, fx: 'bleed' }),
    Carve: k('whirl', 'blood', 8, 'Carve a circle of red.', { mo: 'spincut', d: 34, c: 20, r: 3.4, fx: 'bleed' }),
    Massacre: k('barrage', 'blood', 14, 'Throw blades until nothing moves.', { mo: 'bladestorm', sh: 'axe', d: 18, c: 26, n: 7, fx: 'bleed' }),
    'Red Harvest': k('wave', 'blood', 45, 'Reap the whole field.', { mo: 'scythe', d: 80, c: 40, r: 6, big: true, fx: 'leech' }),
    Bloodletting: k('cone', 'blood', 7, 'Open every vein in reach.', { mo: 'xcut', d: 26, c: 16, r: 4.5, fx: 'leech' }),
    Gorge: k('drain', 'blood', 8, 'Feed.', { mo: 'haul', d: 30, c: 18 }),
    'Blood Tide': k('rings', 'blood', 16, 'A tide of blood, out and back.', { mo: 'groundpalm', d: 40, c: 28, r: 5, fx: 'leech' }),
    'Crimson Feast': k('buff', 'blood', 60, 'Every wound you open feeds you.', { mo: 'bleedpalm', c: 35, t: 15, m: { melee: 0.3, attackSpeed: 0.2, heal: 0.5 }, pr: 'leech', big: true }),
    'Dread Charge': k('dash', 'blood', 8, 'They see you coming and wish they hadn\'t.', { mo: 'shoulder', d: 28, c: 18, fx: 'stun' }),
    'Howl of Ruin': k('nova', 'shadow', 14, 'A howl that stops their hearts a moment.', { mo: 'roar', d: 16, c: 18, r: 6, fx: 'stun' }),
    Executioner: k('execute', 'blood', 16, 'The finishing blow.', { mo: 'execute', d: 85, c: 30 }),
    'Death Dance': k('skirmish', 'blood', 45, 'Dance through all of them, twice.', { mo: 'skirmish', d: 70, c: 40, big: true, fx: 'bleed' }),
  },
  nightblade: {
    'Shadow Strike': k('backstab', 'shadow', 5, 'Strike from the dark and are gone.', { mo: 'backstab', d: 30, c: 15 }),
    'Smoke Bomb': k('lob', 'shadow', 14, 'Smoke, and blades in it.', { mo: 'lob', d: 24, c: 18, t: 5, fx: 'stun' }),
    Assassinate: k('execute', 'shadow', 14, 'One cut, in the right place.', { mo: 'thrust', d: 90, c: 28 }),
    'Thousand Shadows': k('rain', 'shadow', 45, 'Every shadow in the room throws a knife.', { mo: 'fan', sh: 'knife', d: 28, c: 40, n: 12, big: true }),
    'Venom Blade': k('buff', 'nature', 18, 'Coat both blades.', { mo: 'anoint', c: 12, t: 15, m: { melee: 0.2, crit: 0.05 }, pr: 'blade' }),
    'Poison Fan': k('volley', 'nature', 8, 'A fan of poisoned knives.', { mo: 'sidearm', sh: 'knife', d: 14, c: 16, n: 5, fx: 'bleed' }),
    'Death Bloom': k('nova', 'nature', 16, 'Poison bursts from every wound around you.', { mo: 'burst', d: 36, c: 26, r: 5, fx: 'bleed' }),
    'Kiss of the Widow': k('strike', 'nature', 45, 'A single drop. That is all it takes.', { mo: 'uppercut', d: 100, c: 40, r: 4, big: true, fx: 'leech' }),
    'Shadow Clone': k('summon', 'shadow', 22, 'A copy of you fights alongside.', { mo: 'sigil', ally: 'watchman', d: 22, c: 18, n: 1, t: 12 }),
    Vanish: k('blink', 'shadow', 8, 'Gone.', { mo: 'vanish', c: 12, r: 9 }),
    'Puppet Strings': k('grab', 'shadow', 18, 'Threads of shadow pull them in.', { mo: 'haul', d: 22, c: 22, r: 5, t: 4, fx: 'pull' }),
    Masquerade: k('buff', 'shadow', 60, 'Wear a hundred faces.', { mo: 'shroud', c: 35, t: 12, m: { dmgTaken: -0.4, crit: 0.2, moveSpeed: 0.2 }, big: true }),
  },
  bladedancer: {
    Twirl: k('whirl', 'steel', 5, 'A spinning step.', { mo: 'pirouette', d: 26, c: 14, r: 3 }),
    'Blade Waltz': k('dash', 'steel', 8, 'Waltz through them.', { mo: 'slidecut', d: 28, c: 18 }),
    'Grand Finale': k('nova', 'steel', 14, 'End the dance with a flourish.', { mo: 'plunge', d: 48, c: 28, r: 5, fx: 'stun' }),
    'Dance of a Thousand Blades': k('skirmish', 'steel', 45, 'The dance they will talk about.', { mo: 'skirmish', d: 85, c: 40, big: true }),
    'Ribbon Cut': k('cone', 'steel', 5, 'Steel that flows like ribbon.', { mo: 'lash', d: 26, c: 14, r: 5.5 }),
    'Silk Storm': k('seeker', 'steel', 9, 'Ribbons of steel everywhere.', { mo: 'conduct', sh: 'knife', d: 16, c: 20, n: 6 }),
    'Steel Ribbon': k('boomerang', 'steel', 12, 'One long ribbon of steel through the line.', { mo: 'sidearm', sh: 'crescent', d: 44, c: 24 }),
    'Storm of Ribbons': k('orbit', 'steel', 45, 'A storm of blades that keeps dancing.', { mo: 'orbit', sh: 'sword', d: 70, c: 40, n: 7, t: 8, big: true }),
    'Flash Step': k('blink', 'light', 5, 'Here. Now there.', { mo: 'vanish', d: 14, c: 12, r: 8 }),
    Spotlight: k('buff', 'light', 22, 'All eyes on you.', { mo: 'empower', c: 14, t: 10, m: { crit: 0.15, attackSpeed: 0.15 } }),
    'Curtain Call': k('leap', 'light', 14, 'Take your bow on their heads.', { mo: 'leapchop', d: 50, c: 26, r: 3.4, fx: 'stun' }),
    'Opening Night': k('buff', 'light', 60, 'The show of your life.', { mo: 'swear', c: 35, t: 15, m: { melee: 0.3, attackSpeed: 0.25, moveSpeed: 0.2 }, pr: 'echo', big: true }),
  },
  stillmind: {
    'Still Pulse': k('nova', 'frost', 6, 'A ripple of stillness.', { mo: 'palm', d: 22, c: 14, r: 4 }),
    'Mind Ward': k('ward', 'frost', 18, 'A thought that stops swords.', { mo: 'forearms', d: 50, c: 16, t: 10 }),
    Stillfield: k('zone', 'frost', 18, 'Everything in the field slows to nothing.', { mo: 'groundpalm', d: 24, c: 22, r: 4.5, t: 6, fx: 'stun' }),
    'Absolute Stillness': k('rings', 'frost', 50, 'The world holds its breath.', { mo: 'clap', d: 80, c: 40, r: 9, big: true, fx: 'stun' }),
    'Echo Strike': k('strike', 'steel', 5, 'Strike, and the strike strikes again.', { mo: 'xcut', d: 34, c: 16 }),
    Resound: k('nova', 'steel', 10, 'The ring rings out.', { mo: 'plunge', d: 30, c: 20, r: 5 }),
    'Sonic Ring': k('cone', 'steel', 12, 'A wave of pure sound.', { mo: 'roar', d: 44, c: 24, r: 7, fx: 'stun' }),
    'Thunder of Silence': k('vortex', 'steel', 50, 'Silence so loud it breaks bones.', { mo: 'gather', d: 90, c: 40, r: 8, t: 2, big: true }),
    'Focus Beam': k('beam', 'frost', 6, 'A beam of pure attention.', { mo: 'channel', d: 34, c: 16 }),
    Insight: k('buff', 'frost', 22, 'See it all.', { mo: 'lotus', c: 14, t: 12, m: { crit: 0.15, parryWindow: 0.4 }, pr: 'regen' }),
    'Mind Blade': k('seeker', 'frost', 10, 'Blades of thought.', { mo: 'weave', sh: 'sword', d: 18, c: 20, n: 5 }),
    'Mind over Matter': k('buff', 'frost', 60, 'Pain is only an idea.', { mo: 'float', c: 35, t: 12, m: { dmgTaken: -0.5, poise: 0.3 }, pr: 'thorns', big: true }),
  },
  ironwall: {
    'Iron Ring': k('nova', 'steel', 7, 'The ring hardens into iron and slams outward.', { mo: 'spincut', d: 26, c: 16, r: 4 }),
    Bastion: k('ward', 'steel', 18, 'You become a wall.', { mo: 'plunge', d: 70, c: 20, t: 8 }),
    Fortress: k('buff', 'steel', 30, 'Nothing gets in.', { mo: 'forearms', c: 20, t: 12, m: { dmgTaken: -0.4, poise: 0.3 }, pr: 'thorns' }),
    'The Wall Stands': k('buff', 'steel', 70, 'The wall stands. It always stands.', { mo: 'kneel', c: 40, t: 10, m: { dmgTaken: -0.7 }, big: true }),
    'Spike Burst': k('nova', 'blood', 8, 'Spikes burst from your armour.', { mo: 'burst', d: 26, c: 16, r: 3.5, fx: 'bleed' }),
    Retribution: k('counter', 'blood', 10, 'Give it back, harder.', { mo: 'stance', d: 46, c: 22, t: 2.4 }),
    'Iron Maiden': k('cage', 'blood', 18, 'A cage of spikes closes on them.', { mo: 'crush', d: 34, c: 24, fx: 'bleed' }),
    'Field of Spikes': k('zone', 'blood', 45, 'Iron spikes everywhere.', { mo: 'groundpalm', d: 70, c: 40, r: 7, t: 8, big: true, fx: 'bleed' }),
    'Wall Slam': k('strike', 'steel', 6, 'Slam into them like a falling wall.', { mo: 'bash', d: 36, c: 18, fx: 'stun' }),
    'Siege Ram': k('dash', 'steel', 10, 'Through the gate, and through them.', { mo: 'shoulder', d: 34, c: 22, fx: 'stun' }),
    'Avalanche of Iron': k('rings', 'steel', 16, 'Iron falls on everything around you.', { mo: 'hammer', d: 52, c: 30, r: 5.5 }),
    Landslide: k('wave', 'steel', 45, 'The whole wall comes down on them.', { mo: 'windmill', sh: 'shield', d: 95, c: 40, r: 9, big: true, fx: 'stun' }),
  },
  shieldwarden: {
    'Guardian Ward': k('ward', 'light', 16, 'A ward for the one who needs it.', { mo: 'anoint', d: 50, c: 16, t: 10 }),
    'Bulwark Line': k('wave', 'light', 9, 'A line of light shoves them back.', { mo: 'bash', sh: 'shield', d: 24, c: 18, r: 6, fx: 'stun' }),
    'Aegis Dome': k('spring', 'light', 30, 'A dome of light over you.', { mo: 'kneel', d: 40, c: 22, t: 8 }),
    'Unbreakable Aegis': k('ward', 'light', 60, 'It will not break.', { mo: 'forearms', d: 200, c: 35, t: 12, big: true }),
    'Vow of Iron': k('buff', 'steel', 22, 'Swear it.', { mo: 'swear', c: 14, t: 12, m: { melee: 0.15, dmgTaken: -0.15 }, pr: 'thorns' }),
    Oathstrike: k('strike', 'light', 6, 'Strike in the name of your word.', { mo: 'chop', d: 36, c: 18, fx: 'brand' }),
    'Sacred Oath': k('nova', 'light', 16, 'The oath burns outward.', { mo: 'plunge', d: 40, c: 26, r: 5 }),
    'The Final Oath': k('execute', 'light', 45, 'The last promise, kept.', { mo: 'execute', d: 100, c: 40, big: true, fx: 'stun' }),
    Rally: k('mend', 'light', 24, 'Stand up. We are not done.', { mo: 'roar', d: 30, c: 16 }),
    'Shield Throw': k('boomerang', 'steel', 6, 'Throw your shield; it comes back.', { mo: 'sidearm', sh: 'shield', d: 34, c: 16 }),
    'Hold the Line': k('wall', 'steel', 30, 'Not one step back.', { mo: 'windmill', d: 74, c: 20 }),
    'For the Fallen': k('summon', 'light', 50, 'For everyone who stood here before you.', { mo: 'empower', ally: 'watchman', d: 85, c: 40, r: 8, n: 3, t: 14, big: true, fx: 'stun' }),
  },
  lifewarden: {
    'Bloom of Life': k('heal', 'nature', 18, 'Flowers bloom where you stand.', { mo: 'raise', d: 30, c: 16, t: 4 }),
    Lifespring: k('spring', 'nature', 20, 'A spring of life; enemies in it wither.', { mo: 'groundpalm', d: 30, c: 22, t: 7 }),
    Revival: k('mend', 'light', 45, 'Come back from the edge.', { mo: 'lotus', d: 60, c: 30 }),
    'Garden of Life': k('totem', 'nature', 60, 'A garden grows; it heals you and strangles them.', { mo: 'plantdown', sh: 'leaf', d: 60, c: 45, r: 7, t: 12, big: true, fx: 'leech' }),
    'Mercy Ward': k('ward', 'light', 18, 'Mercy, as a shield.', { mo: 'forearms', d: 55, c: 18, t: 10 }),
    Lifebond: k('drain', 'nature', 6, 'Bind their life to yours.', { mo: 'channel', d: 26, c: 14 }),
    Sanctuary: k('buff', 'light', 30, 'Nothing can hurt you here.', { mo: 'kneel', c: 22, t: 8, m: { dmgTaken: -0.5, heal: 0.3 }, pr: 'regen' }),
    'Wings of Mercy': k('buff', 'light', 60, 'Wings of light fold over you.', { mo: 'wingbeat', sh: 'hawk', c: 35, t: 12, m: { dmgTaken: -0.4, heal: 0.6, moveSpeed: 0.2 }, big: true }),
    'Life Lance': k('lance', 'nature', 6, 'A spear of living light.', { mo: 'hurlspell', d: 32, c: 16 }),
    'Verdant Nova': k('nova', 'nature', 12, 'Life bursts out of you, too much of it.', { mo: 'burst', d: 34, c: 24, r: 5, fx: 'leech' }),
    Lifestorm: k('seeker', 'nature', 14, 'Seeds of light, everywhere.', { mo: 'conduct', sh: 'leaf', d: 16, c: 26, n: 7, fx: 'leech' }),
    'Dawn of Life': k('rings', 'light', 50, 'A new dawn, for you alone.', { mo: 'praise', d: 85, c: 40, r: 8, big: true, fx: 'leech' }),
  },
  inquisitor: {
    Accuse: k('bolt', 'light', 3, 'Point, and name them guilty.', { mo: 'command', sh: 'eye', d: 24, c: 12, fx: 'brand' }),
    Condemn: k('smite', 'light', 10, 'The sentence falls.', { mo: 'callsky', d: 44, c: 24, r: 2.6, fx: 'brand' }),
    Execution: k('smite', 'light', 18, 'No appeal.', { mo: 'execute', d: 80, c: 32, r: 2, fx: 'stun' }),
    'Last Judgment': k('meteor', 'light', 50, 'The last judgment, falling.', { mo: 'raise', sh: 'sword', d: 110, c: 50, r: 6, big: true, fx: 'brand' }),
    'Purging Fire': k('breath', 'fire', 6, 'Burn out the heresy.', { mo: 'breathe', d: 28, c: 16, fx: 'burn' }),
    'Holy Pyre': k('zone', 'fire', 14, 'A pyre, lit beneath them.', { mo: 'groundpalm', d: 36, c: 24, r: 3.5, t: 6, fx: 'burn' }),
    'Auto-da-fe': k('nova', 'fire', 18, 'An act of faith, in fire.', { mo: 'burst', d: 50, c: 30, r: 5.5, fx: 'burn' }),
    Crusade: k('buff', 'fire', 60, 'March on, burning.', { mo: 'empower', sh: 'banner', c: 40, t: 15, m: { spell: 0.35, melee: 0.2, moveSpeed: 0.15 }, pr: 'blade', big: true }),
    'Holy Chains': k('chain', 'light', 8, 'Chains of light bind them together.', { mo: 'lash', d: 26, c: 18, n: 4, fx: 'stun' }),
    Interrogate: k('drain', 'light', 6, 'Draw the truth out, and the life with it.', { mo: 'channel', d: 26, c: 14 }),
    'Prison of Light': k('cage', 'light', 22, 'A cell of light; none leave it.', { mo: 'gather', d: 26, c: 26, t: 4, fx: 'stun' }),
    'Eternal Prison': k('cage', 'light', 60, 'A prison that never opens.', { mo: 'tear', d: 75, c: 45, r: 3.4, t: 5, big: true, fx: 'pull' }),
  },
  lightweaver: {
    'Light Thread': k('chain', 'light', 4, 'A thread of light stitches them together.', { mo: 'flick', d: 20, c: 12, n: 3 }),
    Prism: k('beam', 'light', 9, 'Split the light into a fan of colours.', { mo: 'channel', d: 18, c: 20, n: 6 }),
    'Weave of Stars': k('rain', 'light', 18, 'A tapestry of stars falls over them.', { mo: 'conduct', sh: 'star', d: 40, c: 28, r: 5, t: 5 }),
    'The Great Tapestry': k('meteor', 'light', 50, 'Weave a star and drop it.', { mo: 'float', sh: 'star', d: 105, c: 50, r: 6, big: true }),
    'Light Shield': k('ward', 'light', 16, 'A shield woven of light.', { mo: 'sigil', d: 50, c: 18, t: 10 }),
    Lattice: k('nova', 'light', 10, 'A lattice of light snaps out from you.', { mo: 'tear', d: 30, c: 20, r: 4.5, fx: 'stun' }),
    'Cathedral of Light': k('spring', 'light', 30, 'A cathedral rises around you.', { mo: 'praise', d: 40, c: 26, t: 8 }),
    'Cloak of Dawn': k('buff', 'light', 60, 'Wear the dawn.', { mo: 'shroud', c: 40, t: 15, m: { dmgTaken: -0.35, spell: 0.35, castSpeed: 0.25 }, pr: 'arcs', big: true }),
    'Light Needle': k('lance', 'light', 4, 'A needle of light through the line.', { mo: 'hurlspell', d: 26, c: 12 }),
    'Needle Storm': k('barrage', 'light', 10, 'A storm of needles.', { mo: 'push', sh: 'shard', d: 12, c: 22, n: 9 }),
    'Seam Ripper': k('fissure', 'light', 16, 'Unpick them at the seams.', { mo: 'crush', d: 58, c: 30, r: 3 }),
    Unravelling: k('chain', 'light', 50, 'Pull one thread and they all come apart.', { mo: 'gather', d: 75, c: 45, n: 10, big: true }),
  },
  sunbreaker: {
    'Solar Flare': k('bolt', 'fire', 2.5, 'A flare torn off the sun.', { mo: 'hurlspell', sh: 'flame', d: 24, c: 12, r: 1.8, fx: 'burn' }),
    Sunspot: k('zone', 'fire', 14, 'A spot of the sun, on the ground.', { mo: 'groundpalm', d: 38, c: 24, r: 4, t: 6, fx: 'burn' }),
    Supernova: k('nova', 'fire', 20, 'Explode like a dying star.', { mo: 'burst', d: 62, c: 34, r: 7, fx: 'burn' }),
    Sunbreak: k('meteor', 'fire', 55, 'Break the sun, and let it fall.', { mo: 'callsky', sh: 'sun', d: 120, c: 55, r: 7, big: true, fx: 'burn' }),
    'Plasma Lance': k('beam', 'fire', 6, 'A lance of fire past fire.', { mo: 'channel', d: 36, c: 18, fx: 'burn' }),
    'Plasma Chain': k('chain', 'fire', 9, 'Plasma arcs from foe to foe.', { mo: 'lash', d: 30, c: 22, n: 5, fx: 'burn' }),
    Fusion: k('vortex', 'fire', 16, 'Two flames become one, much bigger.', { mo: 'clap', d: 64, c: 32, r: 3.5, t: 1.5, fx: 'burn' }),
    'Birth of a Star': k('rings', 'fire', 55, 'A star is born at your feet.', { mo: 'float', d: 110, c: 55, r: 10, big: true, fx: 'burn' }),
    'Black Sun': k('seeker', 'void', 6, 'A sun that gives no light.', { mo: 'weave', sh: 'moon', d: 34, c: 18, r: 2.5, n: 1, fx: 'pull' }),
    'Solar Wind': k('breath', 'fire', 8, 'A wind off the sun.', { mo: 'breathe', d: 30, c: 18, fx: 'burn' }),
    'Corona Shield': k('shell', 'fire', 20, 'The sun\'s crown, around you.', { mo: 'orbit', sh: 'flame', d: 55, c: 22 }),
    'Sun Swallower': k('vortex', 'void', 60, 'Swallow the sun; it burns inside the dark.', { mo: 'gather', d: 90, c: 50, r: 7, t: 4, big: true, fx: 'pull' }),
  },
  ashwalker: {
    'Ash Step': k('dash', 'fire', 6, 'Walk through them as embers.', { mo: 'glide', d: 24, c: 14, fx: 'burn' }),
    'Scorched Path': k('fissure', 'fire', 12, 'The path behind you burns.', { mo: 'lash', d: 30, c: 20, r: 3.5, fx: 'burn' }),
    Ashstorm: k('storm', 'fire', 18, 'A storm of hot ash.', { mo: 'conduct', d: 44, c: 28, r: 5.5, t: 6, fx: 'burn' }),
    'Year of Ash': k('rings', 'fire', 55, 'Nothing grows here for a year.', { mo: 'burst', d: 105, c: 50, r: 9, big: true, fx: 'burn' }),
    'Smoke Cloud': k('aura', 'shadow', 14, 'Choking smoke.', { mo: 'shroud', d: 22, c: 18, r: 4, t: 6, fx: 'stun' }),
    'Ember Rain': k('rain', 'fire', 10, 'Embers fall like rain.', { mo: 'callsky', sh: 'flame', d: 14, c: 22, n: 8, fx: 'burn' }),
    Pyroclasm: k('smite', 'fire', 18, 'A gout of rock and fire from below.', { mo: 'raise', d: 58, c: 32, r: 4, fx: 'burn' }),
    Eruption: k('meteor', 'fire', 55, 'The mountain answers you.', { mo: 'crush', sh: 'rock', d: 115, c: 55, r: 7, big: true, fx: 'burn' }),
    'Funeral Flame': k('bolt', 'fire', 3, 'A flame for the dead.', { mo: 'flick', sh: 'flame', d: 24, c: 12, fx: 'burn' }),
    Cremate: k('cage', 'fire', 12, 'Burn them to nothing.', { mo: 'gather', d: 52, c: 26, fx: 'burn' }),
    'Pyre of Kings': k('nova', 'fire', 18, 'A pyre fit for a king, lit around you.', { mo: 'groundpalm', d: 56, c: 30, r: 6, fx: 'burn' }),
    'The Great Burning': k('wave', 'fire', 60, 'Everything burns.', { mo: 'push', d: 100, c: 55, r: 9, big: true, fx: 'burn' }),
  },
  phoenix: {
    'Phoenix Feather': k('bolt', 'fire', 2.5, 'A feather of living flame.', { mo: 'flick', sh: 'feather', d: 22, c: 11, fx: 'burn' }),
    'Rising Flame': k('heal', 'fire', 25, 'Rise from your own ashes.', { mo: 'raise', d: 35, c: 20, t: 4 }),
    'Resurrection Fire': k('shell', 'fire', 40, 'A fire that will not let you die.', { mo: 'orbit', sh: 'feather', d: 90, c: 30 }),
    'Rise Again': k('mend', 'fire', 90, 'Every ending is kindling.', { mo: 'burst', d: 100, c: 50, big: true }),
    'Flame Wings': k('dash', 'fire', 6, 'Spread wings of fire and glide through them.', { mo: 'glide', d: 26, c: 16, fx: 'burn' }),
    'Wing Sweep': k('wave', 'fire', 8, 'A sweep of burning wings.', { mo: 'wingbeat', sh: 'hawk', d: 32, c: 18, r: 6, fx: 'burn' }),
    'Firebird Dive': k('leap', 'fire', 16, 'Dive like a burning bird.', { mo: 'bodyslam', d: 60, c: 30, r: 4, fx: 'burn' }),
    Firebird: k('spirit', 'fire', 60, 'A firebird circles you, diving at your foes.', { mo: 'whistle', sh: 'hawk', d: 44, c: 45, t: 20, big: true, fx: 'burn' }),
    'Phoenix Cry': k('nova', 'fire', 10, 'A cry that sets the air alight.', { mo: 'roar', d: 30, c: 20, r: 5, fx: 'burn' }),
    'Song of Embers': k('buff', 'fire', 24, 'Sing, and the embers dance.', { mo: 'praise', c: 16, t: 12, m: { spell: 0.25, castSpeed: 0.2 }, pr: 'arcs' }),
    'Blazing Aria': k('chain', 'fire', 12, 'The song leaps from foe to foe.', { mo: 'conduct', d: 34, c: 24, n: 6, fx: 'burn' }),
    'Song of the Phoenix': k('rings', 'fire', 55, 'The last note, and everything burns.', { mo: 'float', d: 110, c: 50, r: 9, big: true, fx: 'burn' }),
  },
};

export const FORGED_SKILLS: Record<string, SkillDef> = Object.assign({}, ...Object.entries({ ...SPECS, ...ROSTER_SPECS }).map(([d, s]) => forge(d, s)));
// Every forged technique gets its own painted emblem (ui/art/emblems.ts).
for (const [d, s] of Object.entries(SPECS)) forgedEmblems(d, DISC[d]?.color, DISC[d]?.fam, s);
