import * as THREE from 'three';
import { bearing, compass, outlook, SIGHTS, type Lookout, type Subject } from './lookout';
import { formatDistance, seaRandom } from './runtime';
import { STORMS } from './seaState';
import type { PirateShip, PirateOpts } from './seaThreats';
import type { Ship } from './ship';
import { HULLS, the } from './shipTypes';
import { GOOD, MARKETS } from './trade';
import { Traffic, type TrafficSave, type Voyager } from './traffic';

// Company at sea (docs/design/sailing.md §9): what passes between you and the other
// ships. Hail one and she'll back her sails and talk: news of the weather and the land,
// what's in her hold, a carpenter if you're hurt. Or run out your guns. Word gets
// about: rob enough honest traders and they'll put their sterns to you on sight, the
// customs men will want paying, and in the end the Crown's own brig comes looking.
// Drive a pirate off one, though, and the sea remembers that as well.

type Option = { label: string; run: () => void };
export interface CompanyHost {
  /** your ship, when you're aboard her */
  ship(): Ship | null;
  portName(id: string): string;
  gold(): number; addGold(n: number): void;
  /** goods into your hold, as many as fit; and how many would */
  stow(good: string, n: number): number; room(): number;
  give(id: string, n: number): void;
  xp(n: number, why?: string): void;
  toast(m: string): void;
  talk(who: string, title: string, text: string, opts: Option[]): void; close(): void;
  save(): void;
  /** turn her into someone you have to fight, or chase */
  foe(at: THREE.Vector3, danger: number, opts: PirateOpts): PirateShip;
  foes(): PirateShip[];
  fighting(): boolean;
}
export interface CompanySave extends TrafficSave { infamy: number }

const TRADE = { merchant: 'merchantman', packet: 'mail packet', fisher: 'fishing boat', navy: 'Crown patrol', smuggler: 'trader' } as const;
const HAIL = 180;
const pick = <T>(a: T[]) => a[Math.floor(seaRandom() * a.length)];

export class Company {
  readonly traffic: Traffic;
  /** how badly you're spoken of: 0 clean, 1 watched, 3 hunted */
  infamy = 0;
  private hoveT = new Map<Voyager, number>();
  private saves: { pr: PirateShip; v: Voyager; near: boolean }[] = [];
  private refused = new WeakSet<Voyager>();
  constructor(scene: THREE.Scene, private lookout: Lookout, private h: CompanyHost) { this.traffic = new Traffic(scene); }

  update(dt: number, eye: THREE.Vector3, atSea: boolean) {
    const me = this.h.ship(), foes = this.h.foes();
    this.infamy = Math.max(0, this.infamy - dt / 2400);
    this.traffic.update(dt, eye, me, atSea, [...foes.filter((f) => f.flies === 'pirate' && f.state !== 'struck' && f.state !== 'taken'), ...(me && this.infamy >= 2 ? [{ ship: me }] : [])]);
    for (const [v, t] of this.hoveT) { const left = t - dt; if (left <= 0 || !v.ship || !me || me.pos.distanceTo(v.ship.pos) > 260) { v.hove = false; this.hoveT.delete(v); } else this.hoveT.set(v, left); }
    // The Crown's brig knows your sails by now.
    if (me && this.infamy >= 3) { const v = this.traffic.near.find((q) => q.calling === 'navy' && q.ship!.pos.distanceTo(me.pos) < 420); if (v) { this.turn(v); this.h.toast(`${the(v.name, 'T')} has run out her guns. The Crown wants you, Captain.`); } }
    this.saves = this.saves.filter((s) => this.rescue(s, me));
  }
  private rescue(s: { pr: PirateShip; v: Voyager; near: boolean }, me: Ship | null) {
    const { pr, v } = s, hers = v.ship;
    if (!hers || hers.sunk || v.lost > 0) {
      v.chased = false;
      if (hers?.sunk) { if (me) this.h.toast(`${the(v.name, 'T')} has struck a last flag and gone down. You weren't in time.`); pr.quarry = null; if (pr.state === 'flee' && !pr.beaten) pr.state = 'hunt'; }
      return false;
    }
    if (me && me.pos.distanceTo(hers.pos) < 420) s.near = true;
    if (!pr.ship.sunk && !pr.plundered && pr.state !== 'struck' && pr.state !== 'taken' && this.h.foes().includes(pr)) return true;
    v.chased = false;
    if (s.near && me) {
      const purse = Math.round(110 + pr.danger * 70); this.infamy = Math.max(0, this.infamy - 1); v.helped = false;
      this.h.addGold(purse); this.h.xp(Math.round(60 + pr.danger * 25), 'saved a ship from pirates');
      this.h.toast(`${v.master} of ${the(v.name)} sends across ${purse} gold and every blessing going. "We'd have been fish food. We'll not forget it."`); this.h.save();
    }
    return false;
  }
  /** A pirate's found someone other than you to rob. Her target, if there's one near enough. */
  prey(near: THREE.Vector3): Voyager | null {
    return this.traffic.near.filter((v) => v.calling !== 'navy' && v.calling !== 'smuggler' && !v.chased && v.wait <= 0 && v.ship!.pos.distanceTo(near) < 650).sort((a, b) => a.ship!.pos.distanceTo(near) - b.ship!.pos.distanceTo(near))[0] ?? null;
  }
  chase(pr: PirateShip, v: Voyager) { v.chased = true; pr.quarry = v; this.saves.push({ pr, v, near: false }); }

  /** Someone within hail, and not too busy to talk. */
  hailable(): Voyager | null {
    const me = this.h.ship(); if (!me || this.h.fighting()) return null;
    const v = this.traffic.near.filter((q) => q.ship!.pos.distanceTo(me.pos) < HAIL).sort((a, b) => a.ship!.pos.distanceTo(me.pos) - b.ship!.pos.distanceTo(me.pos))[0];
    return v && !v.chased ? v : null;
  }
  private greeting(v: Voyager) {
    const to = this.h.portName(this.traffic.bound(v));
    if (v.calling === 'fisher') return pick(['"Mind my nets! ...No, you\'re all right. Fair day for it."', '"Come to buy, or come to scare the fish?"']);
    if (v.calling === 'navy') return this.infamy >= 1 ? '"We\'ve a description that fits you rather well, Captain. Behave yourself."' : '"HMS Resolute, on patrol. All quiet, I trust?"';
    if (v.calling === 'packet') return `"Mails for ${to}! Make it quick, I'm paid by the hour."`;
    if (v.calling === 'smuggler') return '"You didn\'t see us. We didn\'t see you. ...Unless you\'re buying."';
    return `"${the(v.name, 'T')}, ${this.h.portName(this.traffic.from(v))} for ${to} with ${GOOD[v.good]?.name.toLowerCase() ?? 'mixed cargo'}. What ship are you?"`;
  }
  hail(v = this.hailable()) {
    const me = this.h.ship(); if (!v?.ship || !me) return;
    if (this.infamy >= 2 && v.calling !== 'smuggler') { if (!this.refused.has(v)) { this.refused.add(v); this.h.toast(`No answer from ${the(v.name)}. They know what you are.`); } return; }
    v.hove = true; this.hoveT.set(v, 45); this.menu(v, this.greeting(v));
  }
  private menu(v: Voyager, text: string) {
    const me = this.h.ship(); if (!me || !v.ship) return;
    const opts: Option[] = [], again = (t: string) => this.menu(v, t), done = () => { this.h.close(); this.hoveT.set(v, 4); };
    if (!v.spoken) opts.push({ label: 'What news?', run: () => { v.spoken = true; this.h.xp(5); again(this.news(v)); } });
    if (v.good && v.spare > 0) {
      const g = GOOD[v.good], each = Math.max(1, Math.round(g.base * (v.calling === 'fisher' ? 0.5 : g.contraband ? 0.6 : 0.78))), n = Math.min(5, v.spare, this.h.room(), Math.floor(this.h.gold() / each));
      opts.push({ label: n > 0 ? `Buy ${n} ${g.name.toLowerCase()} (${n * each}g)` : `Buy ${g.name.toLowerCase()} at ${each}g (${this.h.room() ? 'not enough gold' : 'your hold is full'})`, run: () => {
        if (n <= 0) return again('"When you\'ve room and coin for it, Captain."');
        const got = this.h.stow(v.good, n); v.spare -= got; this.h.addGold(-got * each); this.h.save(); again(`Bales swing across on a line: ${got} ${g.name.toLowerCase()} in your hold.`);
      } });
    }
    if (me.hullFrac < 0.8 && !v.helped && v.calling !== 'smuggler') {
      const cost = v.calling === 'navy' ? 0 : 40;
      opts.push({ label: cost ? `Ask the loan of a carpenter (${cost}g)` : 'Ask the loan of a carpenter', run: () => {
        if (this.h.gold() < cost) return again('"He doesn\'t work for nothing, Captain."');
        v.helped = true; this.h.addGold(-cost); for (let i = 0; i < 3; i++) me.sections[i] = Math.min(me.stats.hull, me.sections[i] + me.stats.hull * 0.3); me.water *= 0.4;
        again('Their carpenter comes over with a bag of oakum and an opinion of your hull. An hour\'s work, done in half of one: she\'s a good deal sounder.');
      } });
    }
    if (me.stats.guns && v.calling !== 'navy') opts.push({ label: 'Run out the guns: "Heave to, or I fire!"', run: () => { this.h.close(); this.raid(v); } });
    opts.push({ label: v.calling === 'navy' ? 'All quiet. Carry on, Lieutenant.' : 'Fair winds to you.', run: done });
    this.h.talk(v.master, `${v.name}, ${TRADE[v.calling]}`, text, opts);
  }
  /** Something true, and useful. */
  private news(v: Voyager): string {
    const me = this.h.ship()!, near = (x: number, z: number) => Math.hypot(x - me.pos.x, z - me.pos.z);
    const storm = STORMS.filter((c) => near(c.x, c.z) < 4500).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    const isle = SIGHTS.filter((s) => !this.lookout.seen.has(s.id) && near(s.x, s.z) < 5000).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    const tales: (() => string)[] = [];
    if (storm) tales.push(() => { const o = outlook(storm, me); return `"There's a ${o.what} to the ${compass(storm.x - me.pos.x, storm.z - me.pos.z)}, ${formatDistance(o.edge)} off. ${o.eta < 900 ? 'If you hold this course you\'ll meet it.' : 'You\'ll miss it, by my reckoning.'}"`; });
    if (isle) tales.push(() => { this.lookout.raise(isle); return `"There's an island to the ${compass(isle.x - me.pos.x, isle.z - me.pos.z)}, ${formatDistance(near(isle.x, isle.z))} or so. ${isle.name}, they call it. Here, I'll prick it on your chart."`; });
    const dear = Object.entries(MARKETS).filter(([id]) => id !== this.traffic.bound(v) && this.h.portName(id) !== id);
    if (dear.length) tales.push(() => { const [id, m] = pick(dear), g = pick(m.want); return `"They're short of ${GOOD[g].name.toLowerCase()} at ${this.h.portName(id)}. If I'd the hold for it, that's where I'd be going."`; });
    return tales.length ? pick(tales.length > 2 ? tales.slice(0, 2) : tales)() : '"Nothing but sea, Captain. Long may it last."';
  }

  /** You've shown your teeth. */
  raid(v: Voyager) {
    if (!v.ship) return;
    this.infamy += 1; const pr = this.turn(v), me = this.h.ship();
    const meek = me && pr.flies === 'trader' && me.stats.guns >= 2 && me.pos.distanceTo(pr.ship.pos) < 110 && seaRandom() < 0.45;
    if (meek) { pr.state = 'struck'; this.h.toast(`${the(pr.ship.name, 'T')} looks along your gun ports and hauls down her colours. Come alongside her.`); }
    else this.h.toast(pr.flies === 'navy' ? 'You\'ve fired on the Crown. God help you.' : `${the(pr.ship.name, 'T')} crowds on sail and runs! Shred her canvas or hole her, and she'll strike.`);
  }
  /** Out of the traffic, and into the fight, in the same ship. */
  private turn(v: Voyager) {
    const s = v.ship!, danger = v.calling === 'navy' ? 3.4 : 0.8, g = GOOD[v.good];
    const pr = this.h.foe(s.pos, danger, { ship: s, flies: v.calling === 'navy' ? 'navy' : 'trader', hull: s.hull, fit: s.fit, name: v.name, captain: v.master, bounty: Math.round(HULLS[s.hull].cargo * 2.5 + 30) });
    this.cargo.set(pr, { good: v.good, n: g ? Math.max(3, Math.round(v.spare * 0.8)) : 0 });
    this.traffic.lose(v, 2400, true); this.saves = this.saves.filter((q) => q.v !== v);
    return pr;
  }
  private cargo = new WeakMap<PirateShip, { good: string; n: number }>();
  /** You put a shot into her. */
  struck(ship: Ship) { const v = this.traffic.of(ship); if (v) this.raid(v); }
  /** What becomes of an honest ship that's struck to you. */
  prize(pr: PirateShip): { text: string; opts: Option[] } {
    const c = this.cargo.get(pr), g = c && GOOD[c.good], opts: Option[] = [];
    if (c && g && c.n) opts.push({ label: `Take her cargo and let her go (${c.n} ${g.name.toLowerCase()})`, run: () => { const n = this.h.stow(c.good, c.n); this.h.toast(n ? `${n} ${g.name.toLowerCase()} come up out of her hold and go down into yours.` : 'Your hold is full: you\'ve robbed her for nothing.'); } });
    opts.push({ label: `Take the strongbox and let her go (${pr.bounty}g)`, run: () => { this.h.addGold(pr.bounty); this.h.toast(`${pr.captain} counts out ${pr.bounty} gold without looking at you.`); } });
    opts.push({ label: 'Let her go, with an apology', run: () => { this.infamy = Math.max(0, this.infamy - 0.7); this.h.toast(`${the(pr.ship.name, 'T')} makes sail before you can change your mind.`); } });
    return { text: pr.flies === 'navy' ? '"You have my sword, Captain. You\'ll hang for this, of course."' : '"Take what you want and be damned. There\'s families aboard."', opts };
  }
  /** She's gone to the bottom, and everyone will hear of it. */
  drowned(pr: PirateShip) { this.infamy += pr.flies === 'navy' ? 3 : 2; const c = this.cargo.get(pr); return c; }

  /** For the glass. */
  subjects(): Subject[] {
    return this.traffic.voyagers.filter((v) => v.lost <= 0).map((v) => ({
      id: 'v:' + v.id, x: v.x, y: HULLS[v.hull].length * 0.45, z: v.z, r: HULLS[v.hull].length * 0.7, first: v.hull === 'cutter' || v.hull === 'sloop' ? 'A small sail' : 'A sail', then: v.name,
      more: `${HULLS[v.hull].name}, ${v.calling === 'smuggler' ? 'no colours showing' : TRADE[v.calling]}${v.chased ? ', under attack!' : v.wait > 0 ? ', at anchor' : v.round ? '' : `, for ${this.h.portName(this.traffic.bound(v))}`}.`,
    }));
  }
  where(v: Voyager) { const s = this.h.ship(); return s ? bearing(s, v.x, v.z) : ''; }
  reset() { this.infamy = 0; this.saves = []; this.hoveT.clear(); this.traffic.reset(); }
  toJSON(): CompanySave { return { ...this.traffic.toJSON(), infamy: +this.infamy.toFixed(2) }; }
  fromJSON(d?: CompanySave) { this.reset(); this.infamy = d?.infamy ?? 0; this.traffic.fromJSON(d); }
}
