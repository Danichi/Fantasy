// The sound of being somewhere: wind, birds, insects, rain on leaves or on the
// roof above you, the sea getting nearer, the river on your left, a fire, a wolf
// a long way off. Loops ease between places; the odd bird, owl, drip or creak is
// played now and then from somewhere out in the world around you.
import { audio, type BedKey, type SoundKey, type Space } from './engine';
import { soundPlaces } from './places';
import type { WeatherParams } from '../world/weather';

export interface Here {
  /** where you stand and which way the camera's right is */
  ear: { x: number; y: number; z: number };
  right: { x: number; z: number };
  mode: 'overworld' | 'dungeon' | 'interior' | 'dark';
  /** the region's kind of place (regionDefinitions.ts `ambience`) */
  biome: string;
  /** 0 day .. 1 night */
  night: number;
  hour: number;
  weather: WeatherParams;
  /** the room you are in, indoors */
  room?: string;
  /** under trees (0..1) and up high (0..1) */
  woods: number;
  height: number;
  underwater: boolean;
  /** which way and how near the sea is: 1 at the water's edge */
  sea: { near: number; x: number; z: number };
  /** the nearest point of a running river, and how loud it is */
  river: { near: number; x: number; z: number };
  /** wolves live hereabouts */
  wild: boolean;
  /** an orc camp stands near by */
  camp: boolean;
  /** a sandstorm, and how fast you are falling or gliding (0..1) */
  dust: number;
  rush: number;
}

type Mix = Partial<Record<BedKey, [level: number, pan?: number, dull?: number]>>;
/** Loops by day and by night for each kind of place, before the weather and what is near. */
const PLACES: Record<string, { day: Mix; night: Mix }> = {
  meadow: { day: { birds: [0.3], wind: [0.1] }, night: { crickets: [0.12], wind: [0.12] } },
  forest: { day: { forest: [0.38], wind: [0.06] }, night: { crickets: [0.14], wind: [0.16] } },
  harbor: { day: { market: [0.12], wind: [0.12] }, night: { wind: [0.15], crickets: [0.04] } },
  city: { day: { market: [0.22], birds: [0.1] }, night: { wind: [0.12], crickets: [0.05] } },
  mountain: { day: { wind: [0.34] }, night: { wind: [0.38] } },
  cave: { day: { wind: [0.24], cave: [0.2] }, night: { wind: [0.26], cave: [0.2] } },
  desert: { day: { dunes: [0.32] }, night: { dunes: [0.26], crickets: [0.05] } },
  jungle: { day: { forest: [0.46], crickets: [0.05] }, night: { crickets: [0.22], forest: [0.1] } },
  beach: { day: { birds: [0.1], wind: [0.14] }, night: { wind: [0.16], crickets: [0.08] } },
  storm: { day: { gale: [0.4], thunder: [0.12] }, night: { gale: [0.44], thunder: [0.12] } },
  underwater: { day: { wind: [0.12] }, night: { wind: [0.14] } },
  volcanic: { day: { rumble: [0.3], wind: [0.14], fire: [0.08] }, night: { rumble: [0.3], wind: [0.16], fire: [0.08] } },
};
/** Rooms: what is always heard in them. */
const ROOMS: Record<string, Mix> = {
  tavern: { tavern: [0.34], fire: [0.12] },
  home: { fire: [0.12] },
  cabin: { fire: [0.16] },
  smithy: { fire: [0.3] },
  guild: { fire: [0.14], tavern: [0.08] },
  sanctum: { crypt: [0.2] },
  palace: { dark: [0.2] },
  undercity: { crypt: [0.24] },
};
const SPACE_OF: Record<string, Space> = { home: 'room', shop: 'room', cabin: 'room', tavern: 'room', smithy: 'room', lighthouse: 'room', sanctum: 'crypt', undercity: 'crypt', palace: 'hall', sandbox: 'hall' };

/** Something heard once in a while from somewhere about you: how often (s), how far off (m). */
interface Now { key: SoundKey; every: number; from: number; to: number; up?: number; when(h: Here): boolean; pitch?: number; vol?: number }
const fair = (h: Here) => h.weather.rain < 0.25 && h.weather.storm < 0.2 && h.weather.snow < 0.4;
const NOW: Now[] = [
  { key: 'bird', every: 9, from: 12, to: 42, up: 6, when: (h) => h.mode === 'overworld' && h.night < 0.35 && fair(h) && !['desert', 'volcanic', 'storm', 'cave', 'city'].includes(h.biome) },
  { key: 'owl', every: 34, from: 25, to: 80, up: 7, when: (h) => h.mode === 'overworld' && h.night > 0.6 && fair(h) && (h.woods > 0.2 || h.biome === 'forest' || h.biome === 'meadow') },
  { key: 'gull', every: 13, from: 20, to: 75, up: 14, when: (h) => h.mode === 'overworld' && h.night < 0.6 && h.sea.near > 0.12 && h.weather.storm < 0.4 },
  { key: 'frog', every: 6, from: 8, to: 28, when: (h) => h.mode === 'overworld' && h.night > 0.4 && h.river.near > 0.15 && h.weather.snow < 0.2 },
  { key: 'wolf.howl', every: 95, from: 130, to: 240, when: (h) => h.mode === 'overworld' && h.night > 0.7 && h.wild, vol: 0.8 },
  { key: 'creak.tree', every: 26, from: 8, to: 24, up: 5, when: (h) => h.mode === 'overworld' && h.woods > 0.3 },
  { key: 'twig', every: 40, from: 14, to: 24, when: (h) => h.mode === 'overworld' && h.woods > 0.4 && h.night > 0.5 },
  { key: 'rock.fall', every: 120, from: 50, to: 85, up: 14, when: (h) => h.mode === 'overworld' && (h.biome === 'mountain' || h.biome === 'cave'), vol: 0.4 },
  { key: 'drip', every: 5, from: 4, to: 22, up: 2, when: (h) => h.mode === 'dungeon' || h.room === 'undercity' || h.room === 'sanctum' },
  { key: 'moan.far', every: 48, from: 35, to: 80, when: (h) => h.mode === 'dungeon' || h.mode === 'dark' },
  { key: 'chain', every: 55, from: 12, to: 32, when: (h) => h.mode === 'dungeon' },
  { key: 'rock.fall', every: 75, from: 25, to: 60, when: (h) => h.mode === 'dungeon' || h.mode === 'dark', vol: 0.3, pitch: 0.8 },
  { key: 'ghost.idle', every: 60, from: 30, to: 50, when: (h) => h.mode === 'dark', vol: 0.8, pitch: 0.8 },
  { key: 'tavern.clink', every: 4, from: 3, to: 10, when: (h) => h.room === 'tavern' },
  { key: 'war.drums', every: 28, from: 40, to: 60, when: (h) => h.mode === 'overworld' && h.camp, vol: 0.45 },
  { key: 'creak.ship', every: 16, from: 12, to: 30, when: (h) => h.mode === 'overworld' && h.biome === 'harbor' && h.sea.near > 0.4 },
];

export class WorldSound {
  /** every loop's level this frame, by name (tests) */
  readonly levels = new Map<BedKey, { level: number; pan: number; dull: number }>();
  private waits = NOW.map((n) => n.every * (0.3 + Math.random()));
  private was: Set<BedKey> = new Set();

  update(dt: number, h: Here) {
    this.mix(h);
    for (const [k, l] of this.levels) audio.bed(k).set(l.level, l.pan, l.dull, l.level > 0.003 ? 1.4 : 2.4);
    for (const k of this.was) if (!this.levels.has(k)) audio.bed(k).set(0, 0, 20000, 2.4);
    this.was = new Set(this.levels.keys());
    audio.place(this.space(h));
    audio.underwater(h.underwater);
    this.now(dt, h);
    audio.update(dt);
  }

  space(h: Here): Space {
    if (h.mode === 'dungeon') return 'crypt';
    if (h.mode === 'dark') return 'dark';
    if (h.mode === 'interior') return SPACE_OF[h.room ?? ''] ?? 'hall';
    return h.biome === 'cave' ? 'cave' : h.woods > 0.35 ? 'forest' : 'open';
  }

  /** What each loop should be at, here and now. */
  mix(h: Here) {
    const out = this.levels;
    out.clear();
    const add = (k: BedKey, level: number, pan = 0, dull = 20000) => {
      if (level < 0.003) return;
      const have = out.get(k);
      if (!have) out.set(k, { level, pan, dull });
      else {
        // Two of the same loop become one, between them.
        const sum = have.level + level;
        have.pan = (have.pan * have.level + pan * level) / sum;
        have.dull = (have.dull * have.level + dull * level) / sum;
        have.level = Math.min(0.85, Math.hypot(have.level, level));
      }
    };
    const w = h.weather, side = (x: number, z: number) => audio.side({ x, y: h.ear.y, z });
    if (h.mode === 'dungeon') {
      add('crypt', 0.3);
      add('cave', 0.12);
    } else if (h.mode === 'dark') {
      add('dark', 0.42);
      add('gale', 0.1, 0, 1800);
      add('rumble', 0.12);
    } else {
      const inside = h.mode === 'interior', deep = inside && ['sanctum', 'undercity', 'sandbox'].includes(h.room ?? '');
      if (inside) for (const [k, [l]] of Object.entries(ROOMS[h.room ?? ''] ?? { fire: [0.08] }) as [BedKey, [number]][]) add(k, l);
      if (!deep) {
        // Indoors the outside comes through the walls.
        const thru = inside ? 0.22 : 1, dull = inside ? 700 : 20000, bad = Math.min(1, w.rain * 1.2 + w.storm + w.snow * 0.7);
        const p = PLACES[h.biome] ?? PLACES.meadow;
        for (const [m, k] of [[p.day, 1 - h.night], [p.night, h.night]] as const)
          for (const [bed, [l]] of Object.entries(m) as [BedKey, [number]][]) {
            const alive = bed === 'birds' || bed === 'crickets' || bed === 'forest' || bed === 'market';
            add(bed, l * k * thru * (alive ? 1 - bad * 0.9 : 1), 0, dull);
          }
        // Wind: by the weather, the height, and stronger out of the trees.
        const blow = Math.min(1, w.wind * 0.6 + h.height * 0.5);
        add('wind', blow * 0.3 * thru, 0, dull);
        add('gale', Math.max(w.storm, (w.snow > 0.6 ? w.snow - 0.4 : 0)) * 0.42 * thru, 0, dull);
        add('dunes', h.dust * 0.6 * thru, 0, dull);
        if (inside) add('roof', w.rain * 0.4);
        else {
          add('rain', Math.min(1, w.rain * 1.4) * 0.42);
          add('downpour', Math.max(0, w.rain - 0.5) * 0.7);
        }
        add('thunder', w.storm * 0.17 * (inside ? 0.6 : 1), 0, inside ? 900 : 20000);
        add('sea', h.sea.near * 0.5 * thru, side(h.sea.x, h.sea.z) * 0.7, inside ? 600 : 1500 + h.sea.near * 14000);
        add('river', h.river.near * 0.42 * thru, side(h.river.x, h.river.z), inside ? 600 : 2000 + h.river.near * 14000);
      }
    }
    // Fires, falls, forges near by.
    if (h.mode !== 'interior')
      for (const s of soundPlaces) {
        const d = Math.hypot(s.at.x - h.ear.x, s.at.z - h.ear.z, ((s.at.y ?? h.ear.y) - h.ear.y) * 0.7);
        if (d > s.radius || (s.on && !s.on())) continue;
        const l = (1 - d / s.radius) ** 2 * s.gain * (s.daytime ? 1 - h.night : 1);
        add(s.bed, l, side(s.at.x, s.at.z), 1800 + 16000 * (1 - d / s.radius));
      }
    if (h.rush > 0) add('gale', h.rush * 0.4);
    if (h.underwater) add('bubbles', 0.4);
  }

  private now(dt: number, h: Here) {
    NOW.forEach((n, i) => {
      if (!n.when(h) || (this.waits[i] -= dt) > 0) return;
      this.waits[i] = n.every * (0.45 + Math.random() * 1.1);
      const a = Math.random() * Math.PI * 2, d = n.from + Math.random() * (n.to - n.from);
      audio.play(n.key, { at: { x: h.ear.x + Math.cos(a) * d, y: h.ear.y + (n.up ?? 0) * (0.5 + Math.random()), z: h.ear.z + Math.sin(a) * d }, vol: n.vol, pitch: n.pitch });
    });
  }

  /** Lightning: a crack near by, or a roll that comes after it from far off. */
  thunder(strength: number) {
    const far = 1 - strength;
    audio.play('explosion.far', { vol: 0.5 + strength * 0.9, pitch: 0.55 + strength * 0.25, delay: far * 2.6 });
    audio.play('rock.fall', { vol: 0.35 + strength * 0.4, pitch: 0.5, delay: far * 2.6 + 0.25, at: null });
  }
}
