import { RESIDENTS_ENABLED } from '../npc/availability';
import * as THREE from 'three';
import { events } from '../core/events';
import type { DialogueOption } from '../ui/dialogue';

// Side quests and story quests (World Expansion §46 and phase 3). A quest is
// data: stages of objectives, the NPC who offers it, what they say, rewards.
// World scripting hangs off stage hooks (spawn a heifer, jam the mill wheel,
// wake goblins at night) so the runtime stays small and testable. Quests
// never assume a region is loaded: objectives resolve through NPC ids,
// inventory counts, events and signals.

/**
 * What any objective can carry (the dynamic main quest):
 *   optional  it doesn't hold the stage up; doing it anyway pays its bonus and sets its flag
 *   group     alternatives: the stage needs only one objective of each group
 *   flag      set (true) on the quest when it's done: later stages, lines and scenes read it
 *   bonus     paid the moment it's done
 */
export interface ObjectiveExtra {
  optional?: boolean;
  group?: string;
  flag?: string;
  bonus?: { gold?: number; xp?: number; items?: [string, number][] };
}

/** One answer to a choice: its line, what they say back, and the flags it sets. */
export interface ChoiceOption {
  id: string;
  label: string;
  say: string;
  tone?: DialogueOption['tone'];
  /** only offered when this holds (see QuestLog.test) */
  when?: string;
}

export type Objective = ObjectiveExtra & (
  /** speak to an NPC (service id like 'froest' or a townsfolk record id). sayIf: their words if a flag is set (first match wins) */
  | { type: 'talk'; npc: string; text: string; say: string; reply?: string; take?: [string, number][]; give?: [string, number][]; sayIf?: [string, string][] }
  /** stand within `radius` of a point */
  | { type: 'reach'; at: [number, number]; radius: number; text: string }
  /** hold `count` of an item (not consumed) */
  | { type: 'collect'; item: string; count: number; text: string; at?: [number, number] }
  /** hand `count` of an item to an NPC (consumed) */
  | { type: 'deliver'; npc: string; item: string; count: number; text: string; say: string }
  /** defeat enemies of a kind ('any' for all), optionally near a point */
  | { type: 'kill'; kind: string; count: number; text: string; at?: [number, number]; radius?: number }
  /** world triggers: quests.signal(id) from gameplay code */
  | { type: 'signal'; id: string; count?: number; text: string; at?: [number, number] }
  /** wait until the clock is inside [from, to) (wraps past midnight) */
  | { type: 'hour'; from: number; to: number; text: string }
  /**
   * make something at a station: a particular item, or anything in a Calling;
   * minQ: at least this quality (2 Fine, 3 Superior...). Brewing at the
   * herbalist's table counts for Herbalism.
   */
  | { type: 'craft'; item?: string; calling?: string; gear?: 'weapon' | 'armor' | 'meal' | 'jewel'; temper?: boolean; count: number; minQ?: number; text: string; at?: [number, number] }
  /** a decision, made in conversation with an NPC: sets `key` on the quest to the option's id */
  | { type: 'choose'; npc: string; key: string; text: string; prompt: string; reply?: string; options: ChoiceOption[] }
);

export interface QuestStage {
  /** journal line for this stage */
  note: string;
  objectives: Objective[];
  /** world script run when the stage begins (and again on load while it is current) */
  hook?: string;
  /** its objectives can be done in any order (normally each waits on the ones before it) */
  anyOrder?: boolean;
  /** only played when this holds (a flag, "key=value", or "!flag"); otherwise skipped */
  when?: string;
  /** the journal line instead, when a flag holds (first match wins) */
  noteIf?: [string, string][];
}

export interface QuestDef {
  id: string;
  title: string;
  /** who offers it (NPC id) */
  giver: string;
  region: string;
  summary: string;
  /** what the giver says when offering */
  offer: string;
  /** player's accept line */
  acceptLabel?: string;
  stages: QuestStage[];
  /** final line, said on completion */
  done: string;
  /** the final line instead, when a flag holds (first match wins) */
  doneIf?: [string, string][];
  rewards: { gold: number; xp: number; items?: [string, number][]; guildRep?: number };
  /** quests that must be finished first */
  requires?: string[];
  /** only offered between these hours */
  offerHours?: [number, number];
  /** main story quests sort first */
  main?: boolean;
  /** only offered while this holds (a class's level, say) */
  offerIf?: () => boolean;
  /** an Adventurer's Guild contract mirrored from the board (the guild owns its progress and pay) */
  contract?: boolean;
}

export interface QuestState {
  status: 'active' | 'done';
  stage: number;
  progress: number[];
  /** choices made and flags set along the way (the dynamic main quest) */
  flags?: Record<string, string | boolean>;
}

export type QuestSave = Record<string, QuestState>;

export interface QuestContext {
  /** inventory count */
  count(item: string): number;
  take(item: string, n: number): void;
  give(item: string, n: number): void;
  gold(n: number): void;
  xp(n: number): void;
  guildRep(n: number): void;
  toast(msg: string): void;
  /** world position of an NPC (for markers), null if unknown */
  npcPos(id: string): THREE.Vector3 | null;
  hour(): number;
  /** an item's name (for "what's in it for me?") */
  itemName?(id: string): string;
  /** a quest NPC who isn't where you'd expect (asleep, indoors, off their post), and when they're back */
  npcAway?(id: string): Away | null;
  /** an NPC's name as the player knows it (for "speak with..." leads) */
  npcName?(id: string): string;
}

export interface Away {
  name: string;
  why: 'asleep' | 'inside' | 'away';
  back: string;
  where: string;
  post?: THREE.Vector3;
}

/** "Elder Maud has gone to bed. She'll be back at her post around 8:00." */
export function awayNote(a: Away, short = false) {
  if (short) {
    if (a.why === 'away') return `at ${a.where} now`;
    return `${a.why === 'asleep' ? 'asleep' : 'indoors'}${a.back ? `, back ${a.back}` : ''}`;
  }
  const first = a.name.split(' ').slice(-2).join(' ');
  if (a.why === 'away') return `${a.name} isn't at the usual spot: gone to ${a.where} for now.${a.back ? ` Back around ${a.back}.` : ''}`;
  if (a.why === 'asleep') return `${a.name} has gone to bed for the night.${a.back ? ` ${first} will be up and about around ${a.back}.` : ''}`;
  return `${a.name} is indoors and can't be reached right now.${a.back ? ` Try again around ${a.back}.` : ''}`;
}

const inHours = (h: number, from: number, to: number) => (from <= to ? h >= from && h < to : h >= from || h < to);

export class QuestLog {
  readonly defs = new Map<string, QuestDef>();
  state: QuestSave = {};
  /** stage hooks by name */
  readonly hooks = new Map<string, (q: QuestDef) => void>();
  /** the quest shown in the HUD tracker */
  tracked: string | null = null;
  onChange?: () => void;
  /** NPC overhaul: how generous a giver feels (rewards scale with reputation) */
  rewardMult?: (giver: string) => number;
  /** NPC overhaul: a refusal line when someone won't give you this side quest yet (null: they will) */
  offerGate?: (giver: string, q: QuestDef) => string | null;
  /** NPC overhaul: work someone keeps to themselves until they trust you (personal quests) */
  offerHidden?: (giver: string, q: QuestDef) => boolean;
  /** NPC overhaul: a quest was finished (the giver and the town remember) */
  onDone?: (q: QuestDef) => void;

  constructor(private ctx: QuestContext) {
    // Made at a station: craft objectives count it.
    const made = (item: string, calling: string, q: number, n: number, gear = '', temper = false) => {
      this.forEachObjective((qd, o, i, st) => {
        if (o.type !== 'craft' || !this.unlocked(qd, st, i)) return;
        // Tempering counts only where it's asked for (and then only tempering).
        if (!!o.temper !== temper) return;
        if (o.item && o.item !== item) return;
        if (o.gear && o.gear !== gear) return;
        if (o.calling && o.calling !== calling) return;
        if (o.minQ && q < o.minQ) return;
        if (st.progress[i] < o.count) this.bump(qd, i, Math.max(1, n));
      });
    };
    events.on('crafted', (e) => made(e.item, e.calling, e.q, e.n, e.gear, !!e.temper));
    events.on('brewMade', (e) => made(e.id, 'herbalism', e.quality, e.qty));
    events.on('enemyDied', ({ at, kind }) => {
      this.forEachObjective((q, o, i, st) => {
        if (o.type !== 'kill') return;
        if (o.kind !== 'any' && o.kind !== kind) return;
        if (o.at && Math.hypot(at.x - o.at[0], at.z - o.at[1]) > (o.radius ?? 60)) return;
        if (st.progress[i] < o.count) this.bump(q, i, 1);
      });
    });
  }

  add(...defs: QuestDef[]) {
    for (const d of defs) this.defs.set(d.id, d);
  }

  status(id: string): 'active' | 'done' | 'available' | 'locked' {
    const def = this.defs.get(id);
    return this.state[id]?.status ?? (def && this.canOffer(def) ? 'available' : 'locked');
  }

  isActive(id: string, stage?: number) {
    const s = this.state[id];
    return !!s && s.status === 'active' && (stage === undefined || s.stage === stage);
  }

  isDone(id: string) {
    return this.state[id]?.status === 'done';
  }

  private canOffer(q: QuestDef) {
    if (this.state[q.id]) return false;
    if (q.requires?.some((r) => !this.isDone(r))) return false;
    if (q.offerHours && !inHours(this.ctx.hour(), q.offerHours[0], q.offerHours[1])) return false;
    if (q.offerIf && !q.offerIf()) return false;
    return true;
  }

  /** Quests this NPC can offer right now. */
  offers(npc: string) {
    return [...this.defs.values()].filter((q) => q.giver === npc && this.canOffer(q) && !this.offerHidden?.(npc, q));
  }

  /** NPCs with something to say: '!' offers, '?' objectives waiting on them. */
  indicator(npc: string): '!' | '?' | null {
    let turnIn = false;
    this.forEachObjective((_q, o, i, st) => {
      if ((o.type === 'talk' || o.type === 'deliver' || o.type === 'choose') && o.npc === npc && this.objectiveReady(o, st.progress[i], i, st)) turnIn = true;
    });
    if (turnIn) return '?';
    return this.offers(npc).length ? '!' : null;
  }

  accept(id: string) {
    const q = this.defs.get(id);
    if (!q || this.state[id]) return;
    this.state[id] = { status: 'active', stage: 0, progress: q.stages[0].objectives.map(() => 0) };
    this.tracked = id;
    this.ctx.toast('Quest started: ' + q.title);
    events.emit('questChanged', { id, status: 'active' });
    this.enterStage(q);
    this.changed();
  }

  /** Can a talk/deliver objective be completed now? (earlier objectives in the stage come first) */
  private objectiveReady(o: Objective, progress: number, index: number, st: QuestState) {
    if (progress >= this.target(o)) return false;
    const q = [...this.defs.values()].find((d) => this.state[d.id] === st)!;
    const objs = q.stages[st.stage].objectives;
    if (!this.unlocked(q, st, index)) return false;
    void objs;
    if (o.type === 'deliver') return this.ctx.count(o.item) >= o.count;
    if (o.type === 'talk' && o.take) return o.take.every(([item, n]) => this.ctx.count(item) >= n);
    return true;
  }

  private target(o: Objective) {
    return o.type === 'collect' || o.type === 'deliver' || o.type === 'kill' || o.type === 'craft' ? o.count : o.type === 'signal' ? (o.count ?? 1) : 1;
  }

  /**
   * Has everything this objective waits on been done? In order, unless the stage
   * is anyOrder; optional objectives and alternatives (groups) never hold anything up.
   */
  private unlocked(q: QuestDef, st: QuestState, index: number) {
    const stage = q.stages[st.stage];
    const objs = stage.objectives;
    const me = objs[index];
    if (me.group && this.groupDone(q, st, me.group) && st.progress[index] < this.target(me)) return false; // another way was taken
    // Side goals never wait their turn.
    if (stage.anyOrder || me.optional) return true;
    for (let k = 0; k < index; k++) {
      const o = objs[k];
      if (o.optional || o.type === 'collect') continue;
      if (o.group && (o.group === me.group || this.groupDone(q, st, o.group))) continue;
      if (st.progress[k] < this.target(o)) return false;
    }
    return true;
  }
  private groupDone(q: QuestDef, st: QuestState, group: string) {
    return q.stages[st.stage].objectives.some((o, k) => o.group === group && st.progress[k] >= this.target(o));
  }

  // ---- flags and choices ------------------------------------------------------------------------
  /** A quest's flag (or choice). */
  flag(id: string, key: string) {
    return this.state[id]?.flags?.[key];
  }
  setFlag(id: string, key: string, v: string | boolean = true) {
    const st = this.state[id];
    if (!st) return;
    (st.flags ??= {})[key] = v;
    events.emit('questChanged', { id, status: st.status });
  }
  /**
   * Does a condition hold for this quest? "flag", "!flag", "key=value",
   * "quest.key=value" (another quest's), several joined with "&".
   */
  test(id: string, cond?: string): boolean {
    if (!cond) return true;
    return cond.split('&').every((c0) => {
      const c = c0.trim();
      const neg = c.startsWith('!');
      const body = neg ? c.slice(1) : c;
      const [lhs, want] = body.split('=');
      const [qid, key] = lhs.includes('.') ? lhs.split('.') : [id, lhs];
      const v = this.flag(qid, key);
      const ok = want === undefined ? !!v : String(v) === want;
      return neg ? !ok : ok;
    });
  }
  /** What a talk objective's NPC says, given what's happened. */
  private sayFor(q: QuestDef, o: Extract<Objective, { type: 'talk' }>) {
    return o.sayIf?.find(([c]) => this.test(q.id, c))?.[1] ?? o.say;
  }
  /** The quest's last words, given what's happened. */
  doneFor(q: QuestDef) {
    return q.doneIf?.find(([c]) => this.test(q.id, c))?.[1] ?? q.done;
  }
  /** A stage's journal line, given what's happened. */
  note(q: QuestDef, stage: number) {
    const s = q.stages[stage];
    return s.noteIf?.find(([c]) => this.test(q.id, c))?.[1] ?? s.note;
  }

  /** Dialogue options this NPC adds: turn-ins first, then offers. */
  options(npc: string, show: (text: string, opts: DialogueOption[]) => void, back: () => void): DialogueOption[] {
    const out: DialogueOption[] = [];
    this.forEachObjective((q, o, i, st) => {
      if (o.type === 'choose' && o.npc === npc && this.objectiveReady(o, st.progress[i], i, st)) {
        // A decision: their question, then your answers (each sets the choice and moves the story).
        out.push({
          label: o.reply ?? `About "${q.title}"…`,
          auto: true,
          run: () => show(o.prompt, [
            ...o.options.filter((c) => this.test(q.id, c.when)).map((c) => ({
              label: c.label,
              tone: c.tone,
              run: () => {
                this.setFlag(q.id, o.key, c.id);
                const finishing = this.bump(q, i, 1);
                show(finishing ? `${c.say}\n\n${this.doneFor(q)}` : c.say, this.afterWord(q, npc, finishing, show, back));
              },
            })),
            { label: 'Let me think about it.', run: back },
          ]),
        });
        return;
      }
      if ((o.type !== 'talk' && o.type !== 'deliver') || o.npc !== npc) return;
      if (!this.objectiveReady(o, st.progress[i], i, st)) {
        if (o.type === 'deliver' && st.progress[i] < o.count) out.push({ label: `(${q.title}) ${o.text} — ${this.ctx.count(o.item)}/${o.count}`, run: () => show('Bring me ' + o.count + ' and we\'ll talk.', [{ label: 'Back.', run: back }]) });
        return;
      }
      out.push({
        label: o.type === 'deliver' ? `Hand over ${o.count} ${o.text.replace(/^(Bring|Deliver|Give) /, '')}` : (o.reply ?? `About "${q.title}"…`),
        // They're waiting on this: talking to them goes straight into it.
        auto: true,
        run: () => {
          if (o.type === 'deliver') this.ctx.take(o.item, o.count);
          if (o.type === 'talk') {
            for (const [item, n] of o.take ?? []) this.ctx.take(item, n);
            for (const [item, n] of o.give ?? []) this.ctx.give(item, n);
          }
          const said = o.type === 'talk' ? this.sayFor(q, o) : o.say;
          const finishing = this.bump(q, i, this.target(o));
          show(finishing ? `${said}\n\n${this.doneFor(q)}` : said, this.afterWord(q, npc, finishing, show, back));
        },
      });
    });
    // (The story's next chapter comes before any side work they have.)
    for (const q of this.offers(npc).sort((a, b) => Number(!!b.main) - Number(!!a.main))) {
      const no = q.main || q.contract ? null : this.offerGate?.(npc, q) ?? null;
      if (no) {
        out.push({ label: `❗ ${q.title}`, run: () => show(no, [{ label: 'Back.', run: back }]) });
        continue;
      }
      out.push({
        label: `❗ ${q.title}`,
        // The story's next chapter is what they want to talk about.
        auto: !!q.main,
        run: () => this.offerTalk(q, show, back),
      });
    }
    return out;
  }

  /**
   * What you can say once they've finished speaking. When that conversation
   * finished a chapter of the story and the same person has the next one,
   * the talk goes straight on into it (the story never moves on behind your
   * back: the next chapter is always put to you by someone).
   */
  private afterWord(q: QuestDef, npc: string, finishing: boolean, show: (text: string, opts: DialogueOption[]) => void, back: () => void): DialogueOption[] {
    if (!finishing) return [{ label: 'On it.', run: back }];
    const next = q.main ? this.offers(npc).find((n) => n.main && n.offer) : undefined;
    if (next) return [{ label: 'What now?', run: () => this.offerTalk(next, show, back) }];
    return [{ label: 'Glad to help.', run: back }];
  }

  /**
   * The story's next steps while no chapter of it is under way: each main
   * quest that's ready, and who will put it to you. (Shown in the tracker and
   * on the map, so the story always has somewhere to point you.)
   */
  leads(): { quest: QuestDef; npc: string; name: string; away: string | null }[] {
    if (!RESIDENTS_ENABLED) return [];
    // Every chapter of the story that someone is ready to put to you, whether or
    // not another chapter is under way, and at any hour (the journal says when
    // they're about). These are main quests in the log, not footnotes.
    return [...this.defs.values()]
      .filter((q) => q.main && !!q.offer && !this.state[q.id] && !q.requires?.some((r) => !this.isDone(r)) && !this.offerHidden?.(q.giver, q))
      .map((q) => {
        const a = this.ctx.npcAway?.(q.giver);
        const hrs = q.offerHours && !inHours(this.ctx.hour(), q.offerHours[0], q.offerHours[1]) ? `they're about from ${q.offerHours[0]}:00` : null;
        return { quest: q, npc: q.giver, name: this.ctx.npcName?.(q.giver) ?? q.giver, away: a ? awayNote(a, true) : hrs };
      });
  }

  /**
   * Offering a quest is a conversation: they ask, and you can ask back
   * (the pay, where to start) before you give your answer.
   */
  private offerTalk(q: QuestDef, show: (text: string, opts: DialogueOption[]) => void, back: () => void) {
    const asked = new Set<string>();
    const answer = () => {
      const r = q.rewards;
      const k = q.contract ? 1 : this.rewardMult?.(q.giver) ?? 1;
      const gold = Math.round(r.gold * k);
      const things = (r.items ?? []).map(([id, n]) => (n > 1 ? `${n} × ` : '') + (this.ctx.itemName?.(id) ?? id));
      const pay = gold ? `${gold} gold` : '';
      const all = [pay, ...things].filter(Boolean);
      if (!all.length) return 'Pay? There\'s no purse in this one. But you\'ll come out of it knowing more than you do now — and people remember who helped.';
      const list = all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0];
      return `${list}. That's what it's worth to me${gold > r.gold ? ' — a little extra, for a friend' : ''}.`;
    };
    const ask = [
      { id: 'pay', label: 'What\'s in it for me?', say: answer },
      { id: 'start', label: 'Where would I start?', say: () => this.note(q, 0) },
    ];
    const choose = (text: string) => show(text, [
      { label: q.acceptLabel ?? 'I\'ll do it.', tone: 'kind', run: () => { this.accept(q.id); show(this.note(q, 0), [{ label: 'Farewell.', run: back }]); } },
      ...ask.filter((a) => !asked.has(a.id)).map((a) => ({ label: a.label, run: () => { asked.add(a.id); choose(a.say()); } })),
      { label: 'Not right now.', run: back },
    ]);
    choose(q.offer || q.summary);
  }

  /**
   * Show a quest that another system runs (guild contracts): the log only
   * displays and tracks it; progress is copied in, and completion comes from
   * unmirror(). Its objectives should be signals nothing else fires.
   */
  mirror(def: QuestDef, progress: number[], quiet = false) {
    this.defs.set(def.id, def);
    const st = this.state[def.id];
    if (!st) {
      this.state[def.id] = { status: 'active', stage: 0, progress: [...progress] };
      if (!quiet) {
        this.tracked = def.id;
        this.ctx.toast('Contract accepted: ' + def.title);
        events.emit('questChanged', { id: def.id, status: 'active' });
      }
      this.changed();
      return;
    }
    if (st.status === 'active' && progress.some((p, i) => p !== st.progress[i])) {
      st.progress = [...progress];
      this.changed();
    }
  }

  /** A mirrored quest ended: completed (kept in the journal) or dropped. */
  unmirror(id: string, completed: boolean) {
    const st = this.state[id];
    if (!st || st.status !== 'active') return;
    if (completed) st.status = 'done';
    else delete this.state[id];
    if (this.tracked === id) this.tracked = this.active()[0]?.id ?? null;
    events.emit('questChanged', { id, status: completed ? 'done' : 'active' });
    this.changed();
  }

  /** A world trigger fired (repairs, lures, glyph rubbings...). */
  /**
   * A stage with an hour objective ("after midnight", "at dawn") wants the
   * rest of it done during those hours: standing in the circle at noon and then
   * waiting for midnight somewhere else doesn't count.
   */
  private inWindow(q: QuestDef, st: QuestState) {
    const w = q.stages[st.stage]?.objectives.find((o) => o.type === 'hour') as Extract<Objective, { type: 'hour' }> | undefined;
    return !w || inHours(this.ctx.hour(), w.from, w.to);
  }

  signal(id: string, n = 1) {
    let hit = false;
    this.forEachObjective((q, o, i, st) => {
      if (o.type === 'signal' && o.id === id && st.progress[i] < (o.count ?? 1) && !q.contract && this.inWindow(q, st)) {
        this.bump(q, i, n);
        hit = true;
      }
    });
    return hit;
  }

  /** Is a signal objective currently wanted? (so world triggers only show when useful) */
  wants(id: string) {
    let yes = false;
    this.forEachObjective((_q, o, i, st) => {
      if (o.type === 'signal' && o.id === id && st.progress[i] < (o.count ?? 1)) yes = true;
    });
    return yes;
  }

  private t = 0;
  /** last away state per NPC (to refresh the tracker when it changes) and who we've already warned about */
  private awaySig = '';
  private warned = new Set<string>();
  update(dt: number, player: THREE.Vector3) {
    this.t += dt;
    if (this.t < 0.25) return;
    this.t = 0;
    this.checkAway(player);
    this.forEachObjective((q, o, i, st) => {
      if (st.progress[i] >= this.target(o)) {
        // Collected items can be lost again (sold, eaten) before the stage ends.
        if (o.type === 'collect' && this.ctx.count(o.item) < o.count) {
          st.progress[i] = this.ctx.count(o.item);
          this.changed();
        }
        return;
      }
      if (o.type === 'reach' && Math.hypot(player.x - o.at[0], player.z - o.at[1]) < o.radius && this.inWindow(q, st)) this.bump(q, i, 1);
      else if (o.type === 'collect') {
        const c = Math.min(o.count, this.ctx.count(o.item));
        if (c !== st.progress[i]) this.bump(q, i, c - st.progress[i]);
      } else if (o.type === 'hour' && inHours(this.ctx.hour(), o.from, o.to)) this.bump(q, i, 1);
    });
  }

  /**
   * Quest NPCs keep hours. When one you need has gone to bed or indoors, the
   * tracker says so, and walking up to where they are tells you when to come back.
   */
  private checkAway(player: THREE.Vector3) {
    if (!this.ctx.npcAway) return;
    let sig = '';
    this.forEachObjective((q, o, i, st) => {
      if ((o.type !== 'talk' && o.type !== 'deliver') || st.progress[i] >= this.target(o)) return;
      const a = this.ctx.npcAway!(o.npc);
      if (!a) {
        for (const k of [...this.warned]) if (k.startsWith(o.npc + ':')) this.warned.delete(k);
        return;
      }
      sig += o.npc + a.why + a.where + ';';
      // Warn once, near where you'd look for them (their post, or their door).
      const key = o.npc + ':' + a.why;
      const near = (v: THREE.Vector3 | null | undefined) => !!v && Math.hypot(player.x - v.x, player.z - v.z) < 20;
      const at = a.why === 'away' ? null : this.ctx.npcPos(o.npc);
      if (!this.warned.has(key) && (near(a.post) || near(at))) {
        for (const k of [...this.warned]) if (k.startsWith(o.npc + ':')) this.warned.delete(k);
        this.warned.add(key);
        this.ctx.toast(awayNote(a));
      }
    });
    if (sig !== this.awaySig) {
      this.awaySig = sig;
      this.changed();
    }
  }

  /** Advance an objective; returns true if the quest finished. */
  private bump(q: QuestDef, i: number, n: number) {
    const st = this.state[q.id];
    const o = q.stages[st.stage].objectives[i];
    const was = st.progress[i];
    st.progress[i] = Math.max(0, Math.min(this.target(o), st.progress[i] + n));
    // Just done: its flag, and any bonus it pays.
    if (was < this.target(o) && st.progress[i] >= this.target(o)) {
      if (o.flag) (st.flags ??= {})[o.flag] = true;
      if (o.bonus) {
        if (o.bonus.gold) this.ctx.gold(o.bonus.gold);
        if (o.bonus.xp) this.ctx.xp(o.bonus.xp);
        for (const [item, k] of o.bonus.items ?? []) this.ctx.give(item, k);
        if (o.optional) this.ctx.toast(`${q.title}: ${o.text} (done)${o.bonus.xp ? ` +${o.bonus.xp} xp` : ''}${o.bonus.gold ? ` +${o.bonus.gold}g` : ''}`);
      } else if (o.optional) this.ctx.toast(`${q.title}: ${o.text} (done)`);
    }
    let finished = false;
    if (this.stageDone(q, st)) {
      // On to the next stage that applies (stages can wait on a choice or a flag).
      let next = st.stage + 1;
      while (next < q.stages.length && !this.test(q.id, q.stages[next].when)) next++;
      if (next < q.stages.length) {
        st.stage = next;
        st.progress = q.stages[st.stage].objectives.map(() => 0);
        this.ctx.toast(q.title + ': ' + this.note(q, st.stage));
        this.enterStage(q);
      } else {
        finished = true;
        this.complete(q);
      }
    }
    events.emit('questChanged', { id: q.id, status: st.status });
    this.changed();
    return finished;
  }

  /** Every required objective done (optional ones aside; one of each group of alternatives). */
  private stageDone(q: QuestDef, st: QuestState) {
    const objs = q.stages[st.stage].objectives;
    return objs.every((o, k) => o.optional || st.progress[k] >= this.target(o) || (!!o.group && this.groupDone(q, st, o.group)));
  }

  private complete(q: QuestDef) {
    const st = this.state[q.id];
    st.status = 'done';
    const r = q.rewards;
    // Those who think well of you pay well; those who don't, less.
    const k = q.contract ? 1 : this.rewardMult?.(q.giver) ?? 1;
    const gold = Math.round(r.gold * k);
    if (gold) this.ctx.gold(gold);
    if (r.xp) this.ctx.xp(r.xp);
    if (r.guildRep) this.ctx.guildRep(r.guildRep);
    for (const [item, n] of r.items ?? []) this.ctx.give(item, n);
    const extra = gold > r.gold ? ` (${gold - r.gold}g extra, for a friend)` : gold < r.gold ? ` (${r.gold - gold}g less: they don't think much of you)` : '';
    this.ctx.toast(`Quest complete: ${q.title}  (+${gold}g, +${r.xp} xp)${extra}`);
    this.onDone?.(q);
    if (this.tracked === q.id) this.tracked = this.active()[0]?.id ?? null;
    // The story hands on: the next chapter is a main quest in the log from now,
    // with who to see, even when that's someone else entirely.
    if (q.main) {
      for (const l of this.leads()) {
        if (!(l.quest.requires ?? []).includes(q.id)) continue;
        this.ctx.toast(`New main quest: ${l.quest.title}. Speak with ${l.name}.`);
        if (!this.tracked || !this.defs.get(this.tracked)?.main) this.tracked = 'lead:' + l.quest.id;
      }
    }
    this.hooks.get(q.id + ':done')?.(q);
  }

  private enterStage(q: QuestDef) {
    const st = this.state[q.id];
    const hook = q.stages[st.stage].hook;
    if (hook) this.hooks.get(hook)?.(q);
  }

  /** Active quests, main story first. */
  active() {
    return [...this.defs.values()].filter((q) => this.state[q.id]?.status === 'active').sort((a, b) => Number(!!b.main) - Number(!!a.main));
  }

  completed() {
    return [...this.defs.values()].filter((q) => this.state[q.id]?.status === 'done');
  }

  /** Current objective lines for a quest: [text, progress, target]. */
  lines(id: string): [string, number, number][] {
    const q = this.defs.get(id);
    const st = this.state[id];
    if (!q || !st || st.status !== 'active') return [];
    return q.stages[st.stage].objectives.map((o, i) => {
      // Someone you need is asleep or indoors: say so, and when they're back.
      const a = (o.type === 'talk' || o.type === 'deliver') && st.progress[i] < this.target(o) ? this.ctx.npcAway?.(o.npc) : null;
      const done = st.progress[i] >= this.target(o);
      // Alternatives read "Either...", "or..."; an unneeded alternative says so.
      const g = o.group ? q.stages[st.stage].objectives.filter((x) => x.group === o.group) : [];
      const pre = o.optional ? 'Optional: ' : g.length > 1 ? (g[0] === o ? 'Either: ' : 'Or: ') : '';
      const skip = !done && o.group && this.groupDone(q, st, o.group) ? ' (another way was taken)' : '';
      return [`${pre}${a ? `${o.text} (${awayNote(a, true)})` : o.text}${skip}`, st.progress[i], this.target(o)];
    });
  }

  /** Away notes for the tracked/active objectives, for the journal. */
  awayNotes(id: string) {
    const q = this.defs.get(id), st = this.state[id];
    if (!q || !st || st.status !== 'active') return [];
    const out: string[] = [];
    q.stages[st.stage].objectives.forEach((o, i) => {
      if ((o.type !== 'talk' && o.type !== 'deliver') || st.progress[i] >= this.target(o)) return;
      const a = this.ctx.npcAway?.(o.npc);
      if (a) out.push(awayNote(a));
    });
    return out;
  }

  /** Where the current objectives are (for the map, minimap and compass). */
  markers(): { x: number; z: number; label: string; quest: string }[] {
    const out: { x: number; z: number; label: string; quest: string }[] = [];
    this.forEachObjective((q, o, i, st) => {
      if (st.progress[i] >= this.target(o)) return;
      let p: [number, number] | null = null;
      if (o.group && this.groupDone(q, st, o.group)) return;
      if ((o.type === 'talk' || o.type === 'deliver' || o.type === 'choose')) {
        const v = this.ctx.npcPos(o.npc);
        if (v) p = [v.x, v.z];
      } else if (o.type === 'reach') p = o.at;
      else if ('at' in o && o.at) p = o.at;
      if (p) out.push({ x: p[0], z: p[1], label: o.text, quest: q.id });
    });
    for (const l of this.leads()) {
      const v = this.ctx.npcPos(l.npc);
      if (v) out.push({ x: v.x, z: v.z, label: `Speak with ${l.name}`, quest: 'lead:' + l.quest.id });
    }
    return out;
  }

  private forEachObjective(fn: (q: QuestDef, o: Objective, i: number, st: QuestState) => void) {
    for (const [id, st] of Object.entries(this.state)) {
      if (st.status !== 'active') continue;
      const q = this.defs.get(id);
      if (!q) continue;
      const stage = st.stage;
      const objs = q.stages[stage]?.objectives ?? [];
      // (Once an objective moves the quest on, the rest of the old stage's objectives are past.)
      objs.forEach((o, i) => {
        if (st.stage === stage && st.status === 'active') fn(q, o, i, st);
      });
    }
  }

  private changed() {
    this.onChange?.();
  }

  toJSON(): QuestSave {
    return JSON.parse(JSON.stringify(this.state));
  }

  fromJSON(d: QuestSave | undefined) {
    if (!d) return;
    this.state = {};
    for (const [id, st] of Object.entries(d)) {
      const q = this.defs.get(id);
      if (!q) continue;
      const stage = Math.min(st.stage, q.stages.length - 1);
      const n = q.stages[stage].objectives.length;
      this.state[id] = { status: st.status, stage, progress: Array.from({ length: n }, (_, k) => st.progress?.[k] ?? 0), ...(st.flags ? { flags: { ...st.flags } } : {}) };
    }
    this.tracked = this.active()[0]?.id ?? null;
    // Re-run the current stage hooks so the world matches the saved quest state.
    for (const q of this.active()) this.enterStage(q);
    for (const q of this.completed()) this.hooks.get(q.id + ':done')?.(q);
  }
}
