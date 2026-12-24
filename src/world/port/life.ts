import * as THREE from 'three';
import type { PortAurelle } from '../portAurelle';
import { AURELLE, PORT_DISTRICTS, at, type P2 } from '../portCity';
import type { Player } from '../../player/player';
import type { Interactable } from '../../dungeon/instance';
import type { Interior } from '../interior';
import type { Door } from '../doors';
import type { DialogueOption } from '../../ui/dialogue';
import { heightAt } from '../terrainHeight';
import { PORT_SECRETS } from './discoveries';
import { events } from '../../core/events';
import { ITEMS } from '../../items/itemDefs';
import { FESTIVALS, isOpen } from '../calendar';
import { audio } from '../../audio/engine';
import type { DuelSpec } from '../../combat/duel';

type Show = (text: string, opts: DialogueOption[]) => void;
type Stored = { id: string; qty: number; q?: number; rune?: string };
/** What the port's street life needs from the game (main.ts builds this). */
interface Deps {
  port: PortAurelle;
  player: Player;
  flags: Record<string, boolean | number | string>;
  time: { day: number; hour: number; skipTo(h: number): void };
  toast(s: string): void;
  card(a: string, b: string): void;
  read(title: string, text: string, opts?: DialogueOption[]): void;
  close(): void;
  save(): void;
  give(id: string, n: number): void;
  count(id: string): number;
  take(id: string, n: number): void;
  trade(show: Show, back: () => void): DialogueOption[];
  enter(door: Door): void;
  duelling(): boolean;
  bout(spec: Omit<DuelSpec, 'ring' | 'radius'>, win: () => void): void;
}
/** Port Aurelle's day: the trade board, the auction, dock work, a room at the
 * Anchor, hidden places to find, the harbour bell, ships and the lighthouse. */
export class PortLife {
  readonly interactables: Interactable[] = [];
  private eventCd = 0;
  private district = '';
  private visible = true;
  private bellHour = -1;
  constructor(private d: Deps) {
    this.addDiscoveries();
    this.addActivities();
    // Ground kept for the port's stories: dressed when they are told.
    for (const id of ['memorial', 'expedition', 'returnedCrew', 'kitchen', 'repairs', 'warehouseFamilies', 'warehouseSchool']) d.port.stateGroups.get(id)!.visible = false;
  }
  private at(a: P2, dy = 0) {
    return new THREE.Vector3(a[0], heightAt(a[0], a[1]) + dy, a[1]);
  }
  private near(a: P2, r = 7) {
    return (
      Math.hypot(this.d.player.pos.x - a[0], this.d.player.pos.z - a[1]) < r
    );
  }
  private hotspot(
    at: P2,
    label: string,
    action: () => void,
    enabled = () => true,
    radius = 2.1,
  ) {
    const obj: Interactable = {
      pos: this.at(at),
      radius,
      label: () => (enabled() ? label : ''),
      enabled,
      action: () => {
        if (enabled()) action();
      },
    };
    this.interactables.push(obj);
    return obj;
  }
  private read(title: string, text: string) {
    this.d.read(title, text);
  }
  private addDiscoveries() {
    for (const s of PORT_SECRETS) {
      const key = 'pa:secret:' + s.id;
      // A modest brass marker makes authored details discoverable without map clutter.
      this.d.port.kit.mesh(
        new THREE.IcosahedronGeometry(0.11, 0),
        this.d.port.kit.brass,
        s.at[0],
        heightAt(...s.at) + 0.7,
        s.at[1],
      );
      this.hotspot(
        s.at,
        `Discover: ${s.name}`,
        () => {
          if (!this.d.flags[key]) {
            this.d.flags[key] = true;
            this.d.player.prog.addXp(80);
            this.d.player.prog.addGold(s.gold);
            this.d.toast(`Discovery · ${s.name} · +80 XP, +${s.gold}g`);
            this.d.save();
          }
          this.read(s.name, s.text);
        },
        () => !this.d.flags[key],
      );
    }
    // These markers are added after the main architecture was merged.
    this.d.port.kit.finish();
  }
  private addActivities() {
    this.hotspot(AURELLE.tradeBoard, 'Read the harbour trade board', () => {
      const show: Show = (text, opts) =>
        this.d.read('The Harbour Trade Board', text, opts);
      const back = () =>
        show(
          'The public tally lists cargo, contracts and destinations.',
          this.d.trade(show, back),
        );
      back();
    });
    this.hotspot(AURELLE.marketBoard, 'Read the city noticeboard', () =>
      this.read(
        'Aurelle Today',
        'Fish auction: Netters’ Basin, dawn to noon.\nCargo hoist: work available on the Great Quay by day.\nSparring exhibition: the Academy parade, afternoons.\nEvening music: the Salty Anchor after six.\nRooms: ask for the key at the Salty Anchor.\n\nHarbour Week brings visiting stalls and special catches.',
      ),
    );
    this.hotspot(
      AURELLE.fishAuction,
      'Join the morning fish auction',
      () => {
        const day = this.d.time.day,
          key = 'pa:auctionDay';
        if (this.d.flags[key] === day)
          return this.d.toast('You have already bought today’s catch.');
        this.d.read(
          'The Morning Auction',
          'The auctioneer raises a basket: three fine bream, landed at dawn. The bidding stands at 28 gold.',
          [
            {
              label: 'Bid 30 gold for the basket.',
              run: () => {
                if (this.d.flags[key] === day || !this.spend(30)) return;
                this.d.flags[key] = day;
                this.d.give('seaBream', 3);
                this.d.close();
                this.d.toast(
                  'The auctioneer brings down the little wooden hammer. Sold!',
                );
                this.d.save();
              },
            },
            {
              label: 'Watch the bidding.',
              run: () =>
                this.read(
                  'The Morning Auction',
                  'A cook, a ship’s steward and a fisher’s daughter all know exactly what the basket is worth. The auctioneer knows what each of them can afford.',
                ),
            },
          ],
        );
      },
      () => this.d.time.hour >= 5 && this.d.time.hour < 12,
    );
    this.hotspot(
      AURELLE.hoist,
      'Help the dockhands repair the hoist',
      () => {
        const key = 'pa:hoistDay';
        if (this.d.flags[key] === this.d.time.day)
          return this.d.toast(
            'The hoist is working. The next shift has things in hand.',
          );
        this.d.read(
          'A Broken Hoist',
          'A bent pin has stopped the cargo gang. Fit a replacement from two iron ore, or help shift the load by hand.',
          [
            {
              label: 'Fit a replacement · 2 iron ore · earn 65g.',
              run: () => {
                if (this.d.flags[key] === this.d.time.day) return;
                if (this.d.count('ironOre') < 2)
                  return this.d.toast('You need two iron ore.');
                this.d.take('ironOre', 2);
                this.workDone(
                  key,
                  65,
                  'The pulley turns freely. The dock gang pays you from the shift purse.',
                );
              },
            },
            {
              label: 'Help move the cargo by hand · earn 30g.',
              run: () => {
                if (this.d.flags[key] === this.d.time.day) return;
                this.d.player.stamina = Math.max(0, this.d.player.stamina - 35);
                this.workDone(
                  key,
                  30,
                  'Together you take the strain off the jammed wheel. The cargo is safely landed.',
                );
              },
            },
          ],
        );
      },
      () => this.d.time.hour >= 8 && this.d.time.hour < 18,
    );
    this.hotspot(
      at(-124, -96), // the edge of the Academy's parade
      'Enter the afternoon cadet exhibition',
      () => {
        if (this.d.duelling())
          return this.d.toast('Finish your current bout first.');
        if (this.d.flags['pa:exhibitionDay'] === this.d.time.day)
          return this.d.toast(
            'You have fought today’s exhibition. Come back tomorrow.',
          );
        this.d.flags['pa:exhibitionDay'] = this.d.time.day;
        this.d.close();
        this.d.bout(
          {
            name: 'Senior Cadet',
            look: {
              body: 'female',
              outfit: 'ranger',
              hair: 'buns',
              cloth: 0x3a627e,
              height: 1.75,
            },
            hp: 2600,
            damage: 76,
            pace: 0.88,
            level: 17,
            style: 'gale',
          },
          () => {
            this.d.player.prog.addGold(110);
            this.d.toast('The spectators applaud. +110 gold.');
            this.d.save();
          },
        );
        this.d.save();
      },
      () => this.d.time.hour >= 12 && this.d.time.hour < 18,
    );
    this.hotspot(
      at(23, 90), // outside the Anchor on Wisteria Quay
      'Listen to the Anchor’s evening music',
      () => {
        audio.play('gem');
        this.read(
          'The Anchor Holds',
          'A fiddler starts a tune the whole room knows. The whole bar joins the chorus. A sailor at the last table finally sings the missing verse.',
        );
      },
      () => this.d.time.hour >= 18 || this.d.time.hour < 2,
    );
    this.hotspot(
      at(26, -58), // the customs steps on the Great Quay
      'Watch the customs inspection',
      () =>
        this.read(
          'An Honest Tally',
          'A clerk reads each crate aloud while a dockworker checks its mark. This time, the public copy and the cargo agree.',
        ),
      () => this.d.time.hour >= 9 && this.d.time.hour < 17,
    );
    this.hotspot(
      AURELLE.room,
      'Go up to your room',
      () => this.d.enter(this.roomDoor()),
      () => !!this.d.flags['pa:room'],
    );
    this.hotspot(
      AURELLE.room,
      'Take a room at the Salty Anchor',
      () => this.rentRoom(),
      () => !this.d.flags['pa:room'],
    );
  }
  private spend(n: number) {
    if (this.d.player.prog.gold < n) {
      this.d.toast(`You need ${n} gold.`);
      return false;
    }
    this.d.player.prog.addGold(-n);
    return true;
  }
  private workDone(key: string, gold: number, text: string) {
    this.d.flags[key] = this.d.time.day;
    this.d.player.prog.addGold(gold);
    this.d.close();
    this.d.toast(`${text} +${gold}g.`);
    this.d.save();
  }
  private roomDoor(): Door {
    return {
      pos: this.at(AURELLE.room),
      yaw: 0,
      spec: { w: 9, d: 10, floors: 1, roof: 'slate', seed: 9241 },
      kind: 'home',
      name: 'Your Room at the Salty Anchor',
    };
  }
  private rentRoom() {
    this.d.read(
      'The Salty Anchor',
      'A quiet room, a chest and a chart table. 120 gold secures the room for your visits to Aurelle.',
      [
        {
          label: 'Take the room · 120g.',
          run: () => {
            if (this.d.flags['pa:room'] || !this.spend(120)) return;
            this.d.flags['pa:room'] = true;
            this.d.save();
            this.d.close();
            this.d.enter(this.roomDoor());
          },
        },
        { label: 'Not today.', run: this.d.close },
      ],
    );
  }
  private rest() {
    const p = this.d.player;
    p.hp = p.maxHp;
    p.mana = p.maxMana;
    p.stamina = p.maxStamina;
  }
  private stash(): Stored[] {
    try {
      const x = JSON.parse(String(this.d.flags['pa:stash'] ?? '[]'));
      return Array.isArray(x)
        ? x.filter((i) => ITEMS[i.id] && Number.isInteger(i.qty) && i.qty > 0)
        : [];
    } catch {
      return [];
    }
  }
  private storage(mode: 'deposit' | 'withdraw' = 'deposit', page = 0) {
    const eq = this.d.player.equip,
      stored = this.stash();
    const eligible = eq.items.filter(
      (i) =>
        !Object.values(eq.equipped).includes(i.uid) &&
        !eq.quick.includes(i.uid) &&
        !eq.moves.includes(i.uid) &&
        eq.activeSpell !== i.uid,
    );
    const rows = mode === 'deposit' ? eligible : stored;
    const opts: DialogueOption[] = rows
      .slice(page * 8, page * 8 + 8)
      .map((it, index) => ({
        label:
          mode === 'deposit'
            ? `Store ${eligible[page * 8 + index].def.name} ×${it.qty}`
            : `Take ${ITEMS[(it as Stored).id].name} ×${it.qty}`,
        run: () => {
          if (mode === 'deposit') {
            if (stored.length >= 40)
              return this.d.toast('The chest has forty stacks already.');
            const item = eligible[page * 8 + index];
            if (!eq.items.includes(item)) return;
            stored.push({
              id: item.def.id,
              qty: item.qty,
              q: item.q,
              rune: item.rune,
            });
            eq.items.splice(eq.items.indexOf(item), 1);
          } else {
            const item = stored.splice(page * 8 + index, 1)[0];
            if (!item) return;
            eq.add(item.id, item.qty, item.q, item.rune);
          }
          this.d.flags['pa:stash'] = JSON.stringify(stored);
          events.emit('equipmentChanged', {});
          this.d.save();
          this.storage(mode, page);
        },
      }));
    if (page > 0)
      opts.push({
        label: 'Previous page.',
        run: () => this.storage(mode, page - 1),
      });
    if (rows.length > (page + 1) * 8)
      opts.push({
        label: 'Next page.',
        run: () => this.storage(mode, page + 1),
      });
    opts.push(
      {
        label: mode === 'deposit' ? 'Take something out.' : 'Store something.',
        run: () => this.storage(mode === 'deposit' ? 'withdraw' : 'deposit'),
      },
      { label: 'Close the chest.', run: this.d.close },
    );
    this.d.read(
      'Your Storage Chest',
      `${stored.length}/40 stacks. Equipped items and items on your bars stay with you.`,
      opts,
    );
  }
  /** Your room's chest, bed and desk. */
  interior(it: Interior, extras: Interactable[]) {
    if (it.door.name !== 'Your Room at the Salty Anchor') return;
    const add = (
      pos: THREE.Vector3,
      label: string,
      fn: () => void,
      enabled = () => true,
    ) => {
      for (let i = it.interactables.length - 1; i >= 0; i--) {
        const old = it.interactables[i];
        if (
          /^(Read|Inspect) /.test(old.label()) &&
          old.pos.distanceTo(pos) < 0.6
        )
          it.interactables.splice(i, 1);
      }
      return extras.push({
        pos,
        level: 1.8,
        radius: 1.8,
        label: () => (enabled() ? label : ''),
        enabled,
        action: () => {
          if (enabled()) fn();
        },
      });
    };
      add(it.at(-2, -2), 'Open your storage chest', () => this.storage());
      add(it.at(2, -2), 'Rest until morning', () => {
        this.d.time.skipTo(7);
        this.rest();
        this.d.save();
        this.read(
          'A Room of Your Own',
          'Gulls, a distant bell, and clean morning light. Your equipment and strength are restored.',
        );
      });
      add(it.at(0, -3), 'Read your letters and chart table', () =>
        this.read('Letters from the Harbour', this.letters()),
      );
  }
  private letters() {
    return [
      'Someone has pinned a chart of Aurelle above the desk. Three blue pins mark the Academy, the Exchange and your berth.',
      `Discovered places: ${PORT_SECRETS.filter((s) => this.d.flags['pa:secret:' + s.id]).length}/${PORT_SECRETS.length}.`,
    ].join('\n\n');
  }
  update(dt: number, running: boolean) {
    const { flags: f, port, time } = this.d;
    port.stateGroups.get('room')!.visible = !!f['pa:room'];
    const festival = FESTIVALS.find((x) => x.id === 'harbourWeek')!;
    port.stateGroups.get('festival')!.visible = isOpen(
      festival,
      time.day,
      time.hour,
    );
    const traffic = port.landmarks.get('traffic')!;
    const arrival =
      time.hour >= 6 && time.hour < 7
        ? time.hour - 6
        : time.hour >= 7 && time.hour < 17
          ? 1
          : time.hour >= 17 && time.hour < 18
            ? 18 - time.hour
            : 0;
    traffic.visible = arrival > 0;
    // From the open sea to an anchorage in the roads, clear of the pier head (city metres).
    traffic.position.set(700 - 442 * arrival, -0.5, -40 - 60 * arrival);
    traffic.rotation.y = time.hour < 17 ? -Math.PI / 2 : Math.PI / 2;
    const h = Math.floor(time.hour);
    if (h !== this.bellHour) {
      if (
        this.bellHour >= 0 &&
        [6, 12, 18].includes(h) &&
        this.near(AURELLE.bell, 200)
      )
        audio.play('bell.village');
      this.bellHour = h;
    }
    const lens = port.landmarks.get('lens') as THREE.Mesh;
    const mat = lens.material as THREE.MeshStandardMaterial;
    mat.emissive.set('#ffce76');
    mat.emissiveIntensity = 2;
    port.landmarks.get('beam')!.visible = time.hour >= 18 || time.hour < 6;
    if (!running || !this.visible) return;
    this.eventCd -= dt;
    if (this.eventCd <= 0) {
      this.eventCd = 3;
      const district = PORT_DISTRICTS.filter((x) =>
        this.near(x.at, x.radius),
      ).sort(
        (a, b) =>
          Math.hypot(
            this.d.player.pos.x - a.at[0],
            this.d.player.pos.z - a.at[1],
          ) -
          Math.hypot(
            this.d.player.pos.x - b.at[0],
            this.d.player.pos.z - b.at[1],
          ),
      )[0];
      if (district && district.id !== this.district) {
        this.district = district.id;
        this.d.card(district.name, district.description);
      }
    }
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.d.port.kit.root.visible = visible;
  }
  reset() {
    this.district = '';
  }
}
