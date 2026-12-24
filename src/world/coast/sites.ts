import * as THREE from 'three';
import { Bandit, Bolts } from '../../enemies/bandit';
import type { Undead } from '../../enemies/undead';
import { loot } from '../sites/batch1';
import type { SiteCtx, SiteFoe, SiteKind, SiteType } from '../sites/types';
import { heightAt } from '../terrainHeight';
import { ARCH, PLACES } from './land';
import { BARROW, BEACONS, TUNNEL } from './places';
import { basket, platform } from './build/beacons';
import { FEAST } from './build/saltreach';
import { HOARDS } from './build/hulks';
import { BELL, SQUARE, STAIR } from './build/oldAurelle';
import { HEAD_TOWER } from './build/hills';
import { dark, drowned, drownedFoe, wet } from './drowned';

// What happens along the Drowned Coast. The buildings stand all the time
// (build/index.ts); these sites put the people, the dead and the choices in
// them, and hang the whole road on one story:
//
//   the Ledge's ambushers work for Wreckers' Head  ->  the Head's false light
//   fed the Hulks, and its captain wears the White Stag's eye  ->  the eye
//   opens the barrow. Saltreach walked into the sea the night the bell rang
//   under Old Aurelle  ->  ring it, and the Exchange stair opens on the
//   harbourmaster who sold them both.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const on = (x: number, z: number, y = 0) => V(x, heightAt(x, z) + y, z);
const level = (c: SiteCtx) => Math.max(5, Math.round(c.hooks.level(c.site.x, c.site.z)));
const kv = (c: SiteCtx) => (c.state.k ??= {});
/** Raise some of the drowned at these places. */
function raise(c: SiteCtx, at: THREE.Vector3[], crowd: Undead[], name = 'Drowned', extra = 0) {
  return at.map((p) => {
    const q = c.hooks.player.pos, f = drownedFoe(drowned(p, Math.atan2(q.x - p.x, q.z - p.z), c.hooks.scene, c.hooks.fx, level(c) + extra, name), crowd, c.hooks.scene, c.hooks.fx);
    c.spawn(f);
    return f;
  });
}
/** Bandits this site let loose, and has since called off. */
const away = new WeakSet<Bandit>();
const callOff = (b: Bandit) => { if (away.has(b)) return; away.add(b); b.dispose(); };
function crew(c: SiteCtx, list: [('sword' | 'crossbow' | 'chief'), number, number][], bolts: Bolts) {
  return list.map(([role, x, z]) => {
    const b = new Bandit(role, on(x, z, 0.1), c.hooks.scene, bolts), d = level(c);
    b.name = role === 'chief' ? 'Annet Crane' : 'Wrecker';
    b.level = d;
    b.hp = b.maxHp = role === 'chief' ? 300 + d * 26 : 46 + d * 8;
    const foe: SiteFoe & { body: Bandit } = { body: b, get alive() { return b.alive && !away.has(b); }, update: (dt, p) => { if (!away.has(b)) b.update(dt, p); }, dispose: () => callOff(b) };
    c.spawn(foe);
    return b;
  });
}
const chestAt = (c: SiteCtx, x: number, z: number, y = heightAt(x, z), ry = 0, open = false) => {
  const s = c.kit.o, k = c.kit, cs = Math.cos(k.yaw), sn = Math.sin(k.yaw), dx = x - s.x, dz = z - s.z, b = k.chest(dx * cs - dz * sn, dx * sn + dz * cs, ry, open);
  b.group.position.y = b.at.y = y;
  return b;
};
const flat = (kind: SiteKind, label: string, glyph: string, color: string, clear: number, at: SiteType['at'], build: SiteType['build'], extra: Partial<SiteType> = {}): SiteType =>
  ({ kind, label, glyph, color, count: Array.isArray(at) ? at.length : 1, clear, habitats: [], at, build, ...extra });

// ---- the four beacons ---------------------------------------------------------------------------
const BEACON = flat('coastBeacon', 'Coast Beacon', '♨', '#ffb060', 7, BEACONS.map(({ x, z, yaw }) => ({ x, z, yaw })), (c) => {
  const n = c.site.n, at = platform(n), crowd: Undead[] = [];
  let dead: SiteFoe[] = [], called = false;
  return {
    actions: [
      {
        at, radius: 2.6, label: () => `Light ${BEACONS[n].name}`, enabled: () => !c.state.done,
        act: () => {
          c.finish();
          const lit = c.siblings().filter((s, i) => c.others('coastBeacon')[i].done || s.id === c.site.id).length, fire = basket(n);
          c.hooks.fx.add.spawn({ pos: fire, jitter: 0.8, spread: 3, count: 70, life: [0.5, 1.4], size: [0.6, 0.08], color: 0xffc060, color2: 0xd03808, gravity: -4, upBias: 2 });
          c.hooks.banner?.(BEACONS[n].name.toUpperCase());
          c.hooks.xp(120);
          c.hooks.toast(lit < 4 ? `The old driftwood goes up like a torch. The drowned won't cross its light: this stretch of the road is safe after dark. ${['', 'Three', 'Two', 'One'][lit]} still ${lit === 3 ? 'stands' : 'stand'} cold.` : 'Four fires, all the way from Gull Ridge to the city. For the first time in a hundred years the coast road is safe at night.');
          if (lit === 4) { c.hooks.gold(400); c.hooks.xp(600); c.hooks.give('beaconKeepersLamp', 1); }
          // They come for a new fire, once, if it's dark enough for them.
          if (dark(c.hooks.hour()) && !called) {
            called = true;
            dead = raise(c, [0, 1, 2].map((i) => on(c.site.x + Math.sin(c.site.yaw + (i - 1) * 0.7) * 13, c.site.z + Math.cos(c.site.yaw + (i - 1) * 0.7) * 13)), crowd);
          }
          c.hooks.save();
        },
      },
      { at, radius: 2.6, label: () => 'Rest by the beacon', enabled: () => !!c.state.done && !dead.some((d) => d.alive), act: () => (dark(c.hooks.hour()) ? c.hooks.sleep() : c.hooks.rest()) },
    ],
  };
}, { name: (s) => BEACONS[s.n].name });

// ---- the Ledge ------------------------------------------------------------------------------------
const LEDGE = flat('ledge', 'The Ledge', '⌓', '#e8c890', 4, { x: ARCH.x, z: ARCH.z, yaw: ARCH.yaw }, (c) => {
  const bolts = new Bolts(c.hooks.scene), road = PLACES.ledge;
  let band: Bandit[] = [], sprung = !!kv(c).cleared;
  const purse = on(2455, -262, 0.2);
  return {
    actions: [{
      at: purse, radius: 2.6, label: () => 'Search the ambushers’ bundle', enabled: () => !!kv(c).cleared && !c.state.done,
      act: () => {
        const head = c.others('wreckers')[0];
        if (head) head.seen = true;
        c.hooks.talk('A tally, in a neat hand', 'folded round a purse', 'Two carts Tuesday. One rider, drowned men got him first.\n\nAnnet says leave the beacons BE. No light on this road but ours. Ships want a light to steer for and we give them one.\n\nShares at the Head on Sunday. Come up by the tunnel, not the gate, she has the dogs out.', [{ label: 'Take the purse.', run: () => { c.hooks.toast(`${loot(c, 'chest')}. Wreckers’ Head is marked on your map.`); c.finish(); } }]);
      },
    }],
    update: (dt, p) => {
      bolts.update(dt, p);
      const d = Math.hypot(p.pos.x - ARCH.x, p.pos.z - ARCH.z);
      if (!sprung && d < 25) {
        sprung = true;
        // Two in front, two behind, and the way off the road is ninety feet of air.
        const s = p.pos.z > ARCH.z ? -1 : 1;
        band = crew(c, [['sword', 2452, ARCH.z + s * 17], ['crossbow', 2455, ARCH.z + s * 24], ['sword', 2451, ARCH.z - s * 30], ['crossbow', 2455, ARCH.z - s * 36]], bolts);
        for (let i = 0; i < 9; i++) c.hooks.fx.dust(V(ARCH.x + (Math.random() - 0.5) * 6, ARCH.y + 0.3, ARCH.z + s * (4 + Math.random() * 5)), 1.6);
        c.hooks.toast('Stones rattle down from the arch. "That’s far enough. Purse on the ground, or you can see how deep it is."');
      }
      if (band.length && band.every((b) => !b.alive) && !kv(c).cleared) { kv(c).cleared = true; c.hooks.xp(120); c.hooks.toast('That’s the last of them. There’s a bundle tucked in under the cliff.'); }
      // Run for it, and they'll be there next time.
      if (band.length && !kv(c).cleared && Math.hypot(p.pos.x - road.x, p.pos.z - road.z) > 170) { band.forEach(callOff); band = []; sprung = false; }
    },
    dispose: () => bolts.clear(),
  };
});

// ---- Saltreach --------------------------------------------------------------------------------------
const NAMES = ['Marlow', 'Goody Pell', 'Tam Pell', 'The widow Orrin', 'Jory the ferryman', 'The netmaker', 'Old Marlow'];
const SALTREACH = flat('saltreach', 'Saltreach', '⌂', '#bfe8dc', 40, { x: PLACES.saltreach.x, z: PLACES.saltreach.z, yaw: 0 }, (c) => {
  const st = c.state, table = V(FEAST.x + 14, 0, FEAST.z + 3), crowd: Undead[] = [];
  table.y = heightAt(table.x, table.z);
  let home: ReturnType<typeof raise> = [], told = false, card = false;
  const book = on(2747.5, -701, 1), box = chestAt(c, table.x - 0.2, table.z - 5.5, undefined, 0.2, !!kv(c).chest), hearth = V(2759, heightAt(2759, -682) + 0.5, -679);
  const busy = () => home.some((h) => h.alive);
  return {
    actions: [
      {
        at: book, radius: 2.6, label: () => 'Read the harbour book',
        act: () => {
          kv(c).read = true;
          const old = c.others('oldAurelle')[0];
          if (old) old.seen = true;
          c.hooks.talk('The Harbour Book', 'chained by the inn door', '9th. Fair. Eleven boats out, eleven in.\n\n10th. Fair. Tables out on the green for Tam and Lise. Whole village sat down by six.\n\n10th, later. There’s a bell. South, over the water, off where the old port went under. My gran used to say if you heard the bell at Old Aurelle you were to stop your ears with wax and tie yourself to the bed.\n\nPells have got up. Marlow’s got up. They’ve left their plates. It is a lovely sound. I will just go down to the end of the jetty and', [{ label: 'It stops there.', run: () => {} }]);
        },
      },
      { at: hearth, radius: 3, label: () => (dark(c.hooks.hour()) ? 'Sleep at the Slack Tide' : 'Draw water and rest a while'), enabled: () => !busy() && (!!st.done || !dark(c.hooks.hour())), act: () => (dark(c.hooks.hour()) ? c.hooks.sleep() : c.hooks.rest()) },
      { at: box.at, radius: 2.4, label: () => 'Open the wedding chest', enabled: () => !!st.done && !kv(c).chest, act: () => { box.open(); kv(c).chest = true; c.hooks.gold(180); c.hooks.give('brideweedRing', 1); c.hooks.toast(`Under the linen: the Pells’ silver, and a ring nobody got to wear. ${loot(c, 'chest')}.`); c.hooks.save(); } },
    ],
    update: (_dt, p) => {
      const d = Math.hypot(p.pos.x - table.x, p.pos.z - table.z), night = dark(c.hooks.hour());
      if (!card && d < 48 && !st.done) { card = true; if (!night) c.hooks.toast('Saltreach. The boats are in, the tables are laid, the lamps are lit. There’s nobody here.'); }
      if (st.done) return;
      if (night && !home.length && d < 34) {
        // They come up the hard in the order they went down it, and sit where they sat.
        home = raise(c, NAMES.map((_, i) => on(2781 + (i % 4) * 6, -606 - Math.floor(i / 4) * 5)), crowd);
        home.forEach((h, i) => ((h.body as { label?: string }).label = NAMES[i]));
        c.hooks.toast('Every lamp in Saltreach goes green at once. Down on the hard, the village is coming home.');
      }
      if (home.length && !night && busy()) { for (const h of home) if (h.alive) { wet(c.hooks.fx, h.body.position); h.body.sink(); } home = []; told = false; return; }
      if (home.length && !busy() && !told) {
        told = true;
        if (home.some((h) => h.body.hp > 0)) { home = []; told = false; return; }
        c.finish();
        c.hooks.xp(450);
        c.hooks.banner?.('SALTREACH IS AT REST');
        c.hooks.toast('One by one the lamps burn yellow again. It’s only a village now, and an empty one. Somebody will want it.');
        c.hooks.save();
      }
    },
  };
});

// ---- the Hulks ----------------------------------------------------------------------------------------
const HULKS = flat('hulks', 'The Hulks', '⚓', '#c8d8d0', 40, { x: PLACES.hulks.x + 20, z: PLACES.hulks.z - 30, yaw: 0 }, (c) => {
  const st = c.state, crowd: Undead[] = [], up: SiteFoe[][] = [[], [], []];
  const boxes = HOARDS.map(([x, z, y], i) => chestAt(c, x, z, heightAt(x, z) + y, i * 1.3, !!kv(c)['c' + i]));
  const words = ['The Sovereign’s pay chest, that never reached the fleet', 'A brig’s strongbox, stamped with the Aurelle sun', 'A cog’s sea-chest, packed for a long voyage'];
  return {
    actions: boxes.map((b, i) => ({
      at: b.at, radius: 2.5, label: () => (up[i].some((f) => f.alive) ? 'They want it back' : 'Open the sea-chest'), enabled: () => !kv(c)['c' + i],
      act: () => {
        if (up[i].some((f) => f.alive)) return;
        if (!up[i].length) {
          up[i] = raise(c, [0, 1, 2].slice(0, i ? 2 : 3).map((k) => on(b.at.x + Math.cos(k * 2.3 + i) * 6, b.at.z + Math.sin(k * 2.3 + i) * 6)), crowd, 'Drowned sailor');
          c.hooks.toast('A hand comes up through the sand and closes on the hasp. The crew aren’t done with it.');
          return;
        }
        b.open();
        kv(c)['c' + i] = true;
        c.hooks.toast(`${words[i]}: ${loot(c, 'chest')}${i ? '' : ', and an officer’s cutlass'}.`);
        if (!i) c.hooks.give('sovereignsCutlass', 1);
        if ([0, 1, 2].every((k) => kv(c)['c' + k])) { c.finish(); c.hooks.xp(260); }
        c.hooks.save();
      },
    })),
    update: () => void st,
  };
});

// ---- Old Aurelle -----------------------------------------------------------------------------------------
const OLD = flat('oldAurelle', 'Old Aurelle', '♗', '#9fd8c8', 30, { x: SQUARE.x, z: SQUARE.z, yaw: 0.24 }, (c) => {
  const st = c.state, crowd: Undead[] = [], rope = V(BELL.x + 0.1, heightAt(BELL.x, BELL.z) + 1, BELL.z + 0.2);
  let wave = 0, dead: SiteFoe[] = [], wait = 0, t = 0;
  const ring = (n: number) => {
    const a = n * 2.1;
    return Array.from({ length: 3 + n }, (_, i) => on(SQUARE.x + Math.cos(a + i * 1.35) * 13, SQUARE.z + Math.sin(a + i * 1.35) * 13));
  };
  const toll = () => { c.hooks.fx.add.spawn({ pos: V(BELL.x, heightAt(BELL.x, BELL.z) + 12.5, BELL.z), spread: 9, count: 50, life: [0.8, 1.6], size: [0.18, 0.02], color: 0x9ff0d8, color2: 0x12403a, drag: 1.4 }); };
  return {
    actions: [{
      at: rope, radius: 3, label: () => (wave ? 'The bell is still sounding' : 'Pull the bell rope'), enabled: () => !kv(c).bell,
      act: () => {
        if (wave) return;
        wave = 1; toll(); dead = raise(c, ring(1), crowd, 'Townsman of Old Aurelle');
        c.hooks.toast('One note, and the water in the square goes flat as glass. Then it starts to stand up.');
      },
    }],
    update: (dt, p) => {
      t += dt;
      if (!wave || kv(c).bell) return;
      if (Math.hypot(p.pos.x - SQUARE.x, p.pos.z - SQUARE.z) > 90) { for (const f of dead) if (f.alive) f.dispose(); dead = []; wave = 0; wait = 0; return; }
      if (dead.some((f) => f.alive)) { wait = 0; return; }
      if ((wait += dt) < 2.4) return;
      wait = 0;
      if (wave < 3) { wave++; toll(); dead = raise(c, ring(wave), crowd, 'Townsman of Old Aurelle', wave - 1); c.hooks.toast(wave === 2 ? 'The bell rings again. You are not holding the rope.' : 'A third stroke, and the whole street gets to its feet.'); return; }
      kv(c).bell = true;
      wave = 0;
      c.finish();
      c.hooks.xp(420);
      c.hooks.gold(120);
      c.hooks.toast('The bell stops with your hand on it. Across the square, the water runs back off the Exchange steps, and there’s a light down there.');
      c.hooks.save();
      void st; void t;
    },
  };
});

// ---- Wreckers' Head -----------------------------------------------------------------------------------------
const HEAD = flat('wreckers', 'Wreckers’ Head', '☠', '#ffc890', 26, { x: PLACES.wreckers.x, z: PLACES.wreckers.z, yaw: 0 }, (c) => {
  const st = c.state, bolts = new Bolts(c.hooks.scene), W = PLACES.wreckers, lampY = heightAt(HEAD_TOWER.x, HEAD_TOWER.z) + 7.05;
  const box = chestAt(c, HEAD_TOWER.x - 1.9, HEAD_TOWER.z + 0.9, lampY, 1.2, !!kv(c).chest);
  let band: Bandit[] = [];
  if (!kv(c).cleared) band = crew(c, [['chief', W.x + 5, W.z + 8], ['sword', W.x - 5, W.z + 3], ['sword', W.x - 9, W.z - 6], ['crossbow', W.x + 14, W.z + 12], ['crossbow', W.x + 2, W.z - 15], ['sword', W.x - 13, W.z + 8]], bolts);
  const foot = on(TUNNEL.foot.x + Math.sin(TUNNEL.foot.yaw) * 1.6, TUNNEL.foot.z + Math.cos(TUNNEL.foot.yaw) * 1.6, 0.4), head = on(TUNNEL.head.x + Math.sin(TUNNEL.head.yaw) * 1.8, TUNNEL.head.z + Math.cos(TUNNEL.head.yaw) * 1.8, 0.4);
  return {
    actions: [
      { at: head, radius: 2.4, label: () => 'Take the smugglers’ tunnel down to the cove', act: () => c.hooks.teleport(foot.clone(), TUNNEL.foot.yaw) },
      {
        at: V(HEAD_TOWER.x, lampY + 0.6, HEAD_TOWER.z), radius: 3.1, label: () => 'Put out the false light', enabled: () => !kv(c).out,
        act: () => {
          if (band.some((b) => b.alive)) return c.hooks.toast('Not with a knife at your back. Deal with the wreckers first.');
          kv(c).out = true;
          c.finish(); c.hooks.xp(300);
          c.hooks.toast('You tip the lamp into the sand. Out on the water, a ship that was turning in toward the shoals turns away again.');
          c.hooks.save();
        },
      },
      {
        at: box.at, radius: 2.2, label: () => 'Open the wreckers’ chest', enabled: () => !kv(c).chest,
        act: () => {
          if (band.some((b) => b.alive)) return c.hooks.toast('Annet Crane wears the key.');
          box.open(); kv(c).chest = true; c.hooks.gold(220);
          c.hooks.give('lanternFlail', 1);
          c.hooks.toast(`Rings, watches, a ship’s bell and a child’s shoe. ${loot(c, 'chest')}.`);
        },
      },
    ],
    update: (dt, p) => {
      bolts.update(dt, p);
      if (band.length && !kv(c).eye && !band[0].alive) {
        kv(c).eye = true;
        const stag = c.others('chalkStag')[0];
        if (stag) stag.seen = true;
        c.hooks.toast('Round Annet Crane’s neck, on a bootlace: a polished white stone as big as a fist, with a black band across it. It looks back at you. The chalk stag on the north downs is missing an eye.');
      }
      if (band.length && !kv(c).cleared && band.every((b) => !b.alive)) kv(c).cleared = true;
      void st;
    },
    dispose: () => bolts.clear(),
  };
});

// ---- the White Stag ------------------------------------------------------------------------------------------
const STAG = flat('chalkStag', 'The White Stag', '♘', '#ffffff', 14, { x: BARROW.x, z: BARROW.z, yaw: BARROW.yaw }, (c) => {
  const door = V(BARROW.x + Math.sin(BARROW.yaw) * 1.4, heightAt(BARROW.x, BARROW.z) + 0.8, BARROW.z + Math.cos(BARROW.yaw) * 1.4);
  let quiet = 0;
  return {
    actions: [{
      at: door, radius: 3.4, label: () => (c.others('wreckers')[0]?.k?.eye ? 'Set the stag’s eye in the stone' : 'Look at the barrow door'), enabled: () => !c.state.done,
      act: () => {
        if (!c.others('wreckers')[0]?.k?.eye) return c.hooks.toast('A stone door under the stag, carved with its head. Where the eye should be there’s a hole the size of a fist, worn smooth.');
        c.finish();
        c.hooks.fx.add.spawn({ pos: door, jitter: 1.4, spread: 1.6, count: 60, life: [0.9, 2], size: [0.14, 0.02], color: 0xffffff, color2: 0xbfe0ff, upBias: 0.8, drag: 1 });
        c.hooks.banner?.('THE WHITE STAG WAKES');
        c.hooks.give('chalkStagAmulet', 1);
        c.hooks.xp(520); c.hooks.gold(260);
        c.hooks.bless({ id: 'whiteStag', label: 'Run of the Stag', sec: 1800, m: { moveSpeed: 0.12, staminaRegen: 0.25 } });
        c.hooks.toast('The stone turns on a pin. Behind it, no bones: a small dry room, a bed of white hawthorn, still in flower, and an amulet of chalk and gold. Something large walks away over the turf above you.');
        c.hooks.save();
        quiet = 1;
      },
    }],
    update: () => void quiet,
  };
});

export const COAST_SITES: SiteType[] = [BEACON, LEDGE, SALTREACH, HULKS, OLD, HEAD, STAG];
/** Up from the cove, by the wreckers' back door (it's far from their site's own actions). */
export const TUNNEL_UP = {
  at: () => on(TUNNEL.foot.x + Math.sin(TUNNEL.foot.yaw) * 1.6, TUNNEL.foot.z + Math.cos(TUNNEL.foot.yaw) * 1.6, 0.4),
  to: () => on(TUNNEL.head.x + Math.sin(TUNNEL.head.yaw) * 2.2, TUNNEL.head.z + Math.cos(TUNNEL.head.yaw) * 2.2, 0.4),
};
export const EXCHANGE_STAIR = {
  door: () => { const y = Math.max(heightAt(STAIR.x, STAIR.z), -1.75) + 1; return V(STAIR.x - Math.sin(STAIR.yaw) * 0.4, y, STAIR.z - Math.cos(STAIR.yaw) * 0.4); },
  out: () => { const y = Math.max(heightAt(STAIR.x, STAIR.z), -1.75) + 1; return V(STAIR.x + Math.sin(STAIR.yaw) * 2.2, y, STAIR.z + Math.cos(STAIR.yaw) * 2.2); },
  yaw: STAIR.yaw,
};
