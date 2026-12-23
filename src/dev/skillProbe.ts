import * as THREE from 'three';
import { targets, type HitInfo, type Target } from '../combat/targets';
import { ITEMS } from '../items/itemDefs';
import { DISC, DISCIPLINES } from '../paths/data';
import { treeOf } from '../paths/paths';
import { SKILLS } from '../paths/skills';
import { ROSTER_BY_ID } from '../paths/roster';

// Uses every technique in the game, one after another, on three dummies, and
// says what each did (tests/skillRework.spec.ts, docs/design/skill-rework.md).

export interface ProbeResult {
  key: string;
  kind?: string;
  action?: string;
  /** why it could not be used */
  why?: string | null;
  dmg: number;
  hits: number;
  /** foes touched */
  foes: number;
  healed: number;
  buffs: string[];
  allies: number;
  moved: number;
  error?: string;
}

const WEAPON: Record<string, string> = { bow: 'huntingBow', crossbow: 'lightCrossbow' };

/** Every technique in the trees, as disc:Name. */
export const allTechniques = () =>
  DISCIPLINES.flatMap((d) => (treeOf(d)?.nodes ?? []).flatMap((n) => n.name.split('|').map((x) => ({ disc: d.id, id: n.id, name: x, key: `${d.id}:${x}` })))).filter((x) => SKILLS[x.key]);

class Dummy implements Target {
  kind = 'probe';
  alive = true;
  radius = 0.45;
  halfHeight = 0.5;
  stunned = false;
  lockable = true;
  hp = 1e6;
  maxHp = 1e6;
  vel = new THREE.Vector3();
  grounded = true;
  dmg = 0;
  hits = 0;
  constructor(readonly id: number, readonly position: THREE.Vector3) {}
  get center() {
    return this.position.clone().setY(this.position.y + 0.95);
  }
  takeHit(h: HitInfo) {
    this.dmg += h.damage;
    this.hp -= h.damage;
    this.hits++;
  }
}

export async function probe(keys?: string[], sec = 3.2): Promise<ProbeResult[]> {
  const g = (window as any).__game, rt = g.skillRt, pl = g.player, P = pl.paths, out: ProbeResult[] = [];
  const home = pl.pos.clone(), yaw = pl.yaw;
  const kindOf = (w: string) => ({ sword: 'sword', dagger: 'dagger', axe: 'axe', mace: 'mace', spear: 'spear', staff: 'staff' })[w];
  const ids = new Map<string, string>();
  
  for (const [id, d] of Object.entries(ITEMS) as unknown as [string, { kind?: string }][]) if (d.kind && !ids.has(d.kind)) ids.set(d.kind, id);
  g.pause?.(true);
  let last = '';
  for (const t of allTechniques()) {
    if (keys && !keys.includes(t.key)) continue;
    const def = SKILLS[t.key], res: ProbeResult = { key: t.key, kind: def.kind, action: def.action, dmg: 0, hits: 0, foes: 0, healed: 0, buffs: [], allies: 0, moved: 0 };
    out.push(res);
    if (last !== t.disc) {
      last = t.disc;
      if (!P.learned(t.disc)) P.teach(t.disc);
      P.lv[t.disc] = Math.max(P.lv[t.disc] ?? 0, 25);
      if (DISC[t.disc].fam === 'combat') P.setActive(t.disc);
      const w = (ROSTER_BY_ID as any)[t.disc]?.weapon?.[0] ?? 'sword', id = WEAPON[w] ?? ids.get(kindOf(w) ?? 'sword')!;
      for (const s of ['main', 'off']) pl.equip.unequip?.(s);
      const magic = DISC[t.disc].fam === 'magic';
      if (!magic || t.disc === 'boundary') pl.equip.equip(pl.equip.add(id).uid, 'main');
      if (def.needDual || /^(cross|warbreaker)$/.test(t.disc)) pl.equip.equip(pl.equip.add(id).uid, 'off');
    }
    const node = treeOf(DISC[t.disc])!.nodes.find((n) => n.id === t.id)!;
    (P.nodes[t.disc] ??= {})[t.id] = { r: 1, pick: node.type === 'choice' ? node.name.split('|').indexOf(t.name) : undefined };
    rt.reset();
    rt.clearCooldowns();
    rt.vfx.clear();
    g.specials?.allies?.clear();
    rt.recompute();
    pl.act = null;
    pl.dead = false;
    pl.teleport(home.clone());
    pl.yaw = yaw;
    pl.maxHp && (pl.hp = pl.maxHp * 0.5);
    pl.stamina = pl.maxStamina;
    pl.mana = pl.maxMana;
    rt.heat = 60;
    rt.flow = rt.cc.tempo = 9;
    rt.cc.focus = 100;
    const f = pl.forward, side = new THREE.Vector3(f.z, 0, -f.x);
    const foes = [[2.1, 0], [3.4, 0.9], [4.6, -0.7]].map(([d, x], i) => new Dummy(9e6 + out.length * 4 + i, home.clone().addScaledVector(f, d).addScaledVector(side, x)));
    for (const d of foes) targets.add(d);
    pl.lock = foes[0];
    try {
      g.stepSim(6);
      const hp0 = pl.hp;
      res.why = rt.use(`skill:${t.disc}:${t.id}`);
      let hi = 0;
      for (let i = 0; i < sec * 60; i++) {
        g.stepSim(1);
        hi = Math.max(hi, pl.hp - hp0);
        res.moved = Math.max(res.moved, pl.pos.distanceTo(home));
        for (const k of rt.buffs.keys()) if (!res.buffs.includes(k)) res.buffs.push(k);
        // It has shown what it does: on to the next.
        res.allies = g.specials?.allies?.list.length ?? 0;
        if (!pl.act && (foes.some((d) => d.hits) || hi > 0 || res.buffs.length || res.allies)) break;
        if (res.why) break;
      }
      res.healed = +hi.toFixed(1);
    } catch (e) {
      res.error = String((e as Error).stack ?? e).slice(0, 400);
    }
    for (const d of foes) (res.dmg += d.dmg), (res.hits += d.hits), (res.foes += d.hits ? 1 : 0), targets.delete(d);
    pl.lock = null;
  }
  rt.vfx.clear();
  rt.reset();
  pl.act = null;
  g.pause?.(false);
  return out;
}
