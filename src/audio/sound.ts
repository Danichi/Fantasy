// The game's sound, put together: what you do (hero.ts), what you fight
// (voices.ts), where you are (world.ts), the music (score.ts) and the menus
// (ui.ts). main.ts makes one of these and tells it once a frame what is going on.
import * as THREE from 'three';
import { events } from '../core/events';
import type { Player } from '../player/player';
import type { RegionDef } from '../world/regionDefinitions';
import type { WeatherParams } from '../world/weather';
import { GLEN_SOUNDS } from '../world/glenCircuitData';
import { surfaceAt, heightAt } from '../world/terrainHeight';
import { RELIEF, macroReady, reliefAt } from '../world/worldMap';
import { waterSurfaceAt } from '../world/waterLevel';
import { audio } from './engine';
import { HeroSound, footfall, type Ground } from './hero';
import { soundPlace } from './places';
import { Score, moodOf } from './score';
import { Surroundings } from './surroundings';
import { Voices } from './voices';
import { WorldSound, type Here } from './world';
import { uiSound } from './ui';

export interface Frame {
  camera: THREE.Camera;
  mode: Here['mode'];
  room?: string;
  region?: RegionDef;
  night: number;
  hour: number;
  weather: WeatherParams;
  /** a sandstorm, 0..1 */
  dust: number;
  title: boolean;
  paused: boolean;
  film: boolean;
  dead: boolean;
  inTown: boolean;
  camp: boolean;
  feast: boolean;
  raid: boolean;
  boss: boolean;
}

/** Boarded rooms; the rest are flagged with stone. */
const BOARDS = new Set(['home', 'tavern', 'shop', 'library', 'cabin']);
/** Country with wolves in it, for the howls at night. */
const WOLVES = new Set(['elderGlen', 'cresha', 'verdantElves', 'whiteMountains', 'wildlands', 'southernMarches', 'frostedPeaks', 'deepWilderness']);

export class GameSound {
  readonly hero: HeroSound;
  readonly voices: Voices;
  readonly world = new WorldSound();
  readonly score = new Score();
  readonly around = new Surroundings();
  private f: Frame | null = null;
  private right = new THREE.Vector3();

  constructor(private player: Player) {
    this.hero = new HeroSound(player, (at) => this.groundAt(at));
    this.voices = new Voices(() => player.pos, (at, weight) => footfall(this.groundAt(at), at, weight));
    for (const s of GLEN_SOUNDS) soundPlace({ ...s });
    uiSound(document.getElementById('ui') ?? document.body);
    // Browsers wait for a click or a key before they let a page be heard.
    const wake = () => audio.start();
    for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, wake, { capture: true, passive: true });
    wake();
    events.on('playerDied', () => this.score.over('defeat'));
    events.on('bossSlain', () => this.won());
    events.on('raidEnded', ({ won }) => won && this.won());
    events.on('raidStarted', () => void audio.warm('orc', 'raid', 'war'));
  }
  private won() {
    this.voices.heat = 0;
    this.score.over('victory');
  }

  /** What is under this foot. */
  groundAt(at: THREE.Vector3): Ground {
    const f = this.f;
    if (f?.mode === 'dungeon') return 'stone';
    if (f?.mode === 'interior') return BOARDS.has(f.room ?? '') ? 'wood' : 'stone';
    const ground = heightAt(at.x, at.z);
    // Up on something built: planks by the water and on carts and stairs, stone in the capital.
    if (at.y - ground > 0.45) return f?.region?.ambience === 'city' ? 'stone' : 'wood';
    const water = f?.mode === 'dark' ? null : waterSurfaceAt(at.x, at.z);
    if (water !== null && water > at.y + 0.06) return 'water';
    const s = surfaceAt(at.x, at.z);
    if (f?.mode === 'dark') return s === 'stone' ? 'stone' : 'dirt';
    const land = macroReady() ? reliefAt(at.x, at.z) : RELIEF.open;
    if (land === RELIEF.snow || (f?.weather.snow ?? 0) > 0.5) return 'snow';
    if (s === 'stone') return 'stone';
    if (land === RELIEF.sand || land === RELIEF.beach) return 'sand';
    return s === 'dirt' && (f?.weather.wet ?? 0) > 0.5 ? 'mud' : s;
  }

  update(dt: number, f: Frame) {
    this.f = f;
    const p = this.player, r = this.right.setFromMatrixColumn(f.camera.matrixWorld, 0), biome = f.region?.ambience ?? 'meadow';
    // You hear from your own head, but turn it with the camera.
    audio.listen({ x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z }, r);
    audio.hush(f.paused && !f.title);
    this.around.update(dt, p.pos);
    if (!f.paused) {
      this.hero.update(dt);
      this.voices.update(dt);
    }
    const { sea, river, woods, height } = this.around;
    this.world.update(dt, {
      ear: { x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z }, right: r, mode: f.mode, biome, night: f.night, hour: f.hour, weather: f.weather, room: f.room,
      woods, height, sea, river, underwater: p.underwater, wild: WOLVES.has(f.region?.id ?? '') && !f.inTown, dust: f.dust, camp: f.camp,
      rush: p.swimming || p.grounded ? 0 : Math.max(0, Math.min(1, (Math.hypot(p.vel.x, p.vel.y, p.vel.z) - 7) / 22)),
    });
    this.score.update(dt, moodOf({
      title: f.title, mode: f.mode, country: f.region?.music ?? 'wild', biome, night: f.night, hour: f.hour, room: f.room, inTown: f.inTown,
      woods, sea: sea.near, camp: f.camp, feast: f.feast, heat: this.voices.heat, raid: f.raid, boss: f.boss, dead: f.dead,
    }), f.film ? 0.2 : f.paused && !f.title ? 0.55 : 1);
  }
}
