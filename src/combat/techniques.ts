import { DISCIPLINES } from '../paths/data';
import { treeOf } from '../paths/paths';
import { SkillRuntime, type SkillDef } from '../paths/skills';
import type { Player } from '../player/player';
import type { Input } from '../core/input';
import { events } from '../core/events';
import { BUFFER_TIME, CLASS_METERS } from './rules';

export interface TechniqueEntry {
  ref: string;
  name: string;
  discipline: string;
  school: string;
  description: string;
  cost: string;
  def?: SkillDef;
  key?: string;
}
/**
 * Your class techniques and spells. One of them is equipped at a time and T uses
 * it, like a weapon skill; the library (U) is where you change it. This is only
 * the route to the skill runtime: costs, targets and cooldowns stay there.
 */
export class Techniques {
  private dirty = true;
  private catalog: TechniqueEntry[] = [];
  private pending: { ref: string; left: number } | null = null;
  constructor(
    readonly player: Player,
    readonly runtime: SkillRuntime,
    readonly input: Input,
    private notify: (message: string) => void
  ) {
    for (const event of ['pathsChanged', 'equipmentChanged'] as const)
      events.on(event, () => {
        this.dirty = true;
      });
  }
  invalidate() {
    this.dirty = true;
  }
  get entries(): TechniqueEntry[] {
    if (!this.dirty) return this.catalog;
    this.dirty = false;
    const entries: TechniqueEntry[] = [];
    for (const d of DISCIPLINES) {
      if (!this.player.paths.learned(d.id)) continue;
      for (const n of treeOf(d)?.nodes ?? []) {
        const def = SkillRuntime.skill(d.id, n.name);
        if (!def || !this.runtime.rankOf(d.id, n.id)) continue;
        const cost =
          [
            def.stamina ? `${Math.ceil(def.stamina * this.player.mods.staminaCost)} stamina` : '',
            def.mana ? `${this.runtime.manaCost(def)} mana` : '',
            CLASS_METERS && def.flow ? `${def.flow} Flow` : '',
            CLASS_METERS && def.tempo ? `${def.tempo} Tempo` : '',
            CLASS_METERS && def.focus ? `${def.focus} Focus` : '',
            CLASS_METERS && def.needHeat ? `${def.needHeat} Heat required` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'No resource cost';
        entries.push({
          ref: `skill:${d.id}:${n.id}`,
          name: n.name,
          discipline: d.id,
          school: d.name,
          description: def.text(this.runtime.rankOf(d.id, n.id), this.runtime),
          cost,
          def,
          key: `${d.id}:${n.name}`,
        });
      }
    }
    for (const it of this.player.equip.items)
      if (it.def.kind === 'spell' && !entries.some((e) => e.ref === `spell:${it.def.id}`))
        entries.push({
          ref: `spell:${it.def.id}`,
          name: it.def.name,
          discipline: 'spells',
          school: 'Attuned spells',
          description: it.def.desc ?? '',
          cost: `${it.def.stats.manaCost ?? 0} mana`,
        });
    this.catalog = entries;
    return entries;
  }
  entry(ref: string) {
    return this.entries.find((e) => e.ref === ref);
  }
  get schools() {
    return [...new Map(this.entries.map((e) => [e.discipline, e.school])).entries()];
  }
  /** What T uses: the one you chose, else your class's first technique, else the spell you carry ready. */
  get equipped(): TechniqueEntry | undefined {
    const p = this.player, saved = this.entry(p.equip.techniques.equipped ?? '');
    if (saved) return saved;
    const spell = p.equip.get(p.equip.activeSpell ?? -1);
    return this.entries.find((e) => e.discipline === p.paths.active && e.def) ?? (spell && this.entry(`spell:${spell.def.id}`)) ?? this.entries[0];
  }
  equip(ref: string) {
    if (!this.entry(ref)) return false;
    this.player.equip.techniques.equipped = ref;
    return true;
  }
  cooldown(e: TechniqueEntry) {
    return e.key ? this.runtime.cooldown(e.key) : 0;
  }
  blocked(e: TechniqueEntry) {
    const p = this.player;
    if (p.dead) return 'You are dead';
    if (p.adventure.busy) return 'Finish climbing or grappling first';
    if (p.swimming || p.vehicle) return 'Leave the water or helm to use techniques';
    if (e.def) {
      if (e.def.action && e.def.action !== 'sk_dash' && !e.def.air && !p.grounded) return 'Land to use this technique';
      return this.runtime.blocked(e.ref);
    }
    const it = p.equip.items.find((i) => `spell:${i.def.id}` === e.ref);
    if (!it) return 'Spell no longer carried';
    if (p.mana < (it.def.stats.manaCost ?? 0)) return 'Not enough mana';
    return p.canAct ? null : 'busy';
  }
  request(ref: string) {
    const e = this.entry(ref);
    if (!e) {
      this.notify('That technique is no longer learned');
      return false;
    }
    const why = this.blocked(e);
    if (why && why !== 'busy') {
      this.notify(why);
      return false;
    }
    this.player.equip.techniques.last = ref;
    this.pending = { ref, left: BUFFER_TIME };
    this.tryPending();
    return true;
  }
  private tryPending() {
    const pending = this.pending;
    if (!pending) return;
    const e = this.entry(pending.ref);
    if (!e) {
      this.pending = null;
      return;
    }
    const why = this.blocked(e);
    if (why === 'busy') return;
    if (why) {
      this.pending = null;
      this.notify(why);
      return;
    }
    if (e.def) {
      const result = this.runtime.use(e.ref);
      if (result === 'busy') return;
      if (result) this.notify(result);
    } else {
      const it = this.player.equip.items.find((i) => `spell:${i.def.id}` === e.ref);
      if (it) this.player.useMove(it.uid);
    }
    this.pending = null;
  }
  update(dt: number, enabled = true) {
    const allowed = enabled && !this.player.adventure.busy && !this.input.uiMode && !this.player.dead && !this.player.vehicle && !this.player.swimming;
    if (!allowed) {
      this.pending = null;
      return;
    }
    if (this.input.wasPressed('technique')) {
      const e = this.equipped;
      if (e) this.request(e.ref);
      else this.notify('Learn a class technique or carry a spell first, then equip it here with U');
    }
    if (!this.pending) return;
    this.pending.left -= dt;
    if (this.pending.left < 0) this.pending = null;
    else this.tryPending();
  }
  reset() {
    this.pending = null;
    this.invalidate();
  }
}
