import { HarbourLandings } from './landings';
import { Craft } from '../../sail/craft';
import { Hands } from '../../sail/hands';
import type { Grip } from '../../sail/seat';
import { Battery, type Mark } from '../../sail/battery';
import { choresNear, Labour, placeOf, type Chore } from '../../sail/chores';
import { Wounds, type WoundEvent } from '../../sail/wounds';
import { Skipper, type Seat } from '../../sail/skipper';
import { WAKES } from '../../sail/wake';
import { standAt } from '../../sail/shore';
import { phaseState, restorePhase, type PhaseState } from './snapshot';
import { ShipStores, type StoresSave } from './stores';
import type { PirateSave } from './seaThreats';
import type { BeastSave } from './seaMonsters';
import { saveSeaWeather, restoreSeaWeather, type SeaWeatherSave } from './seaState';
import { chartRoute, RouteGuide, type SeaRoute } from './navigation';
import { showBridge } from './bridge';
import { seaRuntime, seaRandom, defaultSeaSettings, formatDistance, sailName, type SeaSettings, type TravelMode } from './runtime';
import { shipMotion, restoreMotion, type ShipMotion } from './shipState';
import { SeaVoyages, COASTAL_JOBS, type VoyageSave } from './voyages';
import { GEAR } from '../../items/catalog/hooks';
import * as THREE from 'three';
import { events } from '../../core/events';
import { heightAt } from '../terrainHeight';
import { addDropGlow, bestRarity } from '../dropGlow';
import { SEA_LEVEL } from '../worldMap';
import { waterSurfaceAt } from '../waterLevel';
import { AURELLE, HARBOUR_ROADS, LADDERS, PORT_BERTHS, PORT_LANDING, SKIFF_STEPS, portOwnedBerth } from '../portCity';
import { Ship, NO_CONTROL, POINT_NAMES, SECTION_NAMES, type ShipControls, type ShipPerks } from './ship';
import { HULLS, HULL_ORDER, UPGRADES, SLOTS, STOCK_FIT, the, type HullId, type Fit } from './shipTypes';
import { SEA, dangerAt, DANGER_NAMES, waveHeight, cellStormAt, STORMS, STORM_WAVES, BASE_WAVES, CURRENTS, windAt } from './seaState';
import { seaPerks, canBuy, type SeaPerks } from './seamanship';
import { FISH, type FishingSpot } from '../fishing';
import { Gunnery, gunMid, SHOT_NAMES, type ShotKind, type DeckFoe } from './gunnery';
import { PirateShip, SeaSerpent, Shark, Consort, type PirateOpts } from './seaThreats';
import { makeBeast, BEAST_NAMES, Leviathan, type SeaBeast, type BeastId, type BeastCtx } from './seaMonsters';
import { regionAt } from '../worldMap';
import { GOODS, GOOD, MARKETS, price, shiftSupply, recoverSupply, offers, type Contract, type Supply } from './trade';
import { CustomsCutter } from './seaThreats';
import { Company, type CompanySave } from './company';
import { bearing, Lookout, SpyglassView, type Subject } from './lookout';
import { SeaLife } from './seaLife';
import type { IslandPort } from './islandPorts';
import { makeSeaEvent, treasureSite, Shoal, type SeaEvent, type SeaEventId, type EventCtx } from './seaEvents';
import { Regatta } from './regatta';
import { candidates, dayCrew, crewEffects, crewXp, wishFor, ROLE_INFO, TRAIT_INFO, type CrewMember } from './crew';
import { Bolts } from '../../enemies/bandit';
import { SailingHud } from '../../ui/sailingHud';
import type { Player } from '../../player/player';
import type { Input } from '../../core/input';
import type { ThirdPersonCamera } from '../../player/camera';
import type { FX } from '../../fx/particles';
import type { Interactable } from '../../dungeon/instance';

// Boats you own, rent and crew (docs/design/boating.md): the Aurelle
// Shipwrights sell hulls and fit upgrades; Mira hires out skiffs, sloops and
// cutters by the day; Rigby at the Salty Anchor finds crews, and sailors wait
// around the harbour to be met and signed on. Take the helm, walk the deck,
// dock at a port. The further you sail from Port Aurelle the wilder the sea:
// bigger waves, storms, pirates and the sea serpent. A ship that sinks is
// gone for good; its wreck stays on the seabed to dive for. Seamanship grows
// with every voyage sailed well.

export interface ShipRecord {
  id: string;
  hull: HullId;
  name: string;
  fit: Fit;
  hullColor: number;
  trim: number;
  sections: number[];
  sails: number;
  water: number;
  x: number;
  z: number;
  yaw: number;
  /** the port it's berthed at, or null when anchored somewhere else */
  port: string | null;
  /** goods in the hold */
  cargo?: Record<string, number>;
  motion?: ShipMotion;
  /** sail and flag colours */
  sail?: number;
  flag?: number;
}
export interface WreckRecord { id: string; name: string; hull: HullId; x: number; z: number; gold: number; items: [string, number][]; searched: boolean }
export interface Rental { hull: HullId; until: number; deposit: number; port: string; x: number; z: number; yaw: number; sections: number[]; water: number; cargo?: Record<string, number>; motion?: ShipMotion }
export interface SailingSave {
  version?: number;
  escort?:ReturnType<Consort['snapshot']>;
  swimmer?:{depth:number;breath:number;stamina:number;pos:[number,number,number]};
  race?:ReturnType<Regatta['snapshot']>;
  eventState?:ReturnType<SeaEvent['snapshot']>;
  operation?:{phase:PhaseState;plugs:number[];shot:ShotKind;routeNext:number;doneContracts:string[]};
  floating?:{pos:[number,number,number];gold:number;items:[string,number][]}[];
  customsState?:{pos:[number,number,number];yaw:number;motion:ShipMotion;phase:PhaseState};
  sea?:SeaWeatherSave;
  stores?:StoresSave;
  voyageMetres?:number;
  encounters?:{pirates:PirateSave[];serpent?:ReturnType<SeaSerpent['snapshot']>;beast?:BeastSave;boarding:number;overboard:{id:string;pos:[number,number,number];time:number}[];lines:{ship:string;monster:'serpent'|'beast';part:number;len:number;heavy:boolean;strain:number;tow:number}[]};
  route?: SeaRoute | null;
  settings?: SeaSettings;
  bindings?: Partial<import('../../core/input').Input['bindings']>;
  voyages?: VoyageSave;
  runtime?: { time:number; seed:number; seaTime:number };
  resume?: { id:string; mode:TravelMode; local:[number,number,number]; controls:ShipControls; lashed:number|null; reload:Record<number,number>; harpoon:number; windCd:number; pressCd:number; };

  ships: ShipRecord[];
  rental: Rental | null;
  crew: CrewMember[];
  xp: number;
  mode: 'assisted' | 'seafarer';
  wrecks: WreckRecord[];
  stats: { metres: number; pirates: number; monsters: number; storms: number };
  paidDay?: number;
  /** the Seamanship tree: node id -> ranks */
  picks?: Record<string, number>;
  /** currents you've ridden */
  currents?: string[];
  /** the great monsters you've beaten (trophies) */
  trophies?: string[];
  /** the markets, your Maritime Guild contracts, first landfalls, relit lighthouses */
  supply?: Supply;
  contracts?: Contract[];
  landfalls?: string[];
  /** islands sighted (1) and named (2); the other ships, and what they think of you */
  sights?: [string, 1 | 2][];
  company?: CompanySave;
  lit?: string[];
  /** treasure maps fished out of the sea, the regatta's cups, the pearl beds' last harvest */
  treasures?: Treasure[];
  regatta?: string[];
  pearls?: Record<string, number>;
  /** a hull on the slipway */
  commission?: { hull: HullId; colour: number; ready: number } | null;
}
export interface Treasure { id: string; x: number; z: number; kind: 'dig' | 'dive'; found: boolean }

export interface SailingHooks {
  toast(msg: string): void;
  gold(): number;
  addGold(n: number): void;
  give(id: string, n: number): void;
  count(id: string): number;
  take(id: string, n: number): void;
  talk(who: string, title: string, text: string, opts: { label: string; run: () => void }[]): void;
  close(): void;
  save(): void;
  bossBar(t: { hp: number; maxHp: number; alive: boolean } | null, name?: string): void;
  day(): number;
  /** game hours since the start (day * 24 + hour) */
  hours(): number;
  /** where the player's map pin is, if they've set one */
  waypoint?(): { x: number; z: number } | null;
  /** quest signals (quests.signal / quests.wants) */
  signal?(id: string): void;
  /** chart the map around a point (a relit lighthouse) */
  reveal?(x: number, z: number, r: number): void;
  /** pencil it in: seen from the sea, not walked */
  sketch?(x: number, z: number, r: number): void;
  /** how far the air lets you see: 1 a fine day, near 0 in fog */
  clear?(): number;
  /** real seconds in a game day */
  dayLengthSec?(): number;
  /** sleep until morning (the cabin bed), open the map (the chart table) */
  sleep?(): void;
  openMap?(): void;
  wants?(id: string): boolean;
  shake(n: number): void;
  enterCabin?(ship:Ship):void;
  fish?(spot:FishingSpot):void;
}

interface Port { id: string; name: string; zone: THREE.Vector3; r: number; berths: [number, number, number][]; landing: THREE.Vector3; crown?: boolean }
const PORTS: Port[] = [
  { id: 'portAurelle', name: 'Port Aurelle', crown: true, zone: new THREE.Vector3(HARBOUR_ROADS[0] - 60, 0, HARBOUR_ROADS[1] - 90), r: 250, berths: PORT_BERTHS, landing: new THREE.Vector3(PORT_LANDING[0], 0, PORT_LANDING[1]) },
  { id: 'crownQuay', name: 'The Crown Quay', crown: true, zone: new THREE.Vector3(-3990, 0, -1010), r: 90, berths: [[-3990, -1000, Math.PI], [-3985, -985, Math.PI]], landing: new THREE.Vector3(-3916, 0, -1010) },
];
/** What the shipwright calls the monster materials an upgrade needs. */
const NEED_NAMES: Record<string, string> = { serpentScale: 'sea serpent scales', moongrass: 'moongrass', wyrmScale: 'Storm Wyrm scales', colossusShell: 'colossus shells', leviathanBone: 'leviathan bones', krakenInk: 'gourds of kraken ink' };
const needName = (id: string) => NEED_NAMES[id] ?? id;
const SHIP_NAMES = ['Sea Lark', 'Dawn Runner', 'Gull’s Pride', 'Salt Rose', 'Wavecutter', 'Lucky Kettle', 'The Brave Herring', 'Morning Star', 'Tidewalker', 'Silver Wake', 'The Stubborn Mule', 'Kestrel'];
const HULL_COLOURS: [string, number, number][] = [['Oak and gold', 0x5a3a24, 0xc9a25a], ['Crown blue', 0x24467e, 0xe8c060], ['Black and red', 0x1e1a1c, 0x8a1a1a], ['Sea green', 0x2f6a5a, 0xe8dcc0], ['White and blue', 0xd8d4cc, 0x24467e]];

const LOOK = new THREE.Vector3();
/** Seamanship: cumulative XP needed to reach each level (1..30). */
export const seamanshipLevel = (xp: number) => {
  let lvl = 1, need = 0;
  while (lvl < 30) {
    const step = 60 * Math.pow(lvl, 1.35);
    if (xp < need + step) break;
    need += step;
    lvl++;
  }
  const next = lvl >= 30 ? 1 : 60 * Math.pow(lvl, 1.35);
  return { level: lvl, frac: lvl >= 30 ? 1 : (xp - need) / next };
};

/** The sailors waiting around Port Aurelle to be met and signed on (they're the day-one candidates). */
export const HARBOUR_SAILORS = candidates(0, 8);

export class Sailing {
  records: ShipRecord[] = [];
  rental: Rental | null = null;
  crew: CrewMember[] = [];
  xp = 0;
  mode: 'assisted' | 'seafarer' = 'assisted';
  settings = defaultSeaSettings();
  readonly voyages: SeaVoyages;
  readonly route: RouteGuide;
  readonly landings:HarbourLandings;
  readonly stores=new ShipStores();
  private voyageMetres=0;
  private pendingEncounters:SailingSave['encounters'];
  inCabin = false;
  private pendingResume: SailingSave['resume'];
  private pendingRace:SailingSave['race'];
  private pendingSwimmer:SailingSave['swimmer'];
  private pendingEvent:SailingSave['eventState'];
  private lastVessel = '';
  private paidDeaths = new WeakSet<object>();
  private sinkingShips=new Set<Ship>();
  get travelMode(): TravelMode { return this.inCabin?'cabin':this.player.swimming?(this.player.underwater?'diving':'swimming'):this.boarding?'boarding':this.current?(this.atHelm?(this.current.hull==='rowboat'?'rowing':'helm'):'deck'):'ashore'; }

  wrecks: WreckRecord[] = [];
  stats = { metres: 0, pirates: 0, monsters: 0, storms: 0 };
  paidDay = -1;

  readonly ships = new Map<string, Ship>();
  /** the ship the player is aboard (at the helm or on deck) */
  current: Ship | null = null;
  atHelm = false;
  readonly interactables: Interactable[] = [];
  readonly gunnery: Gunnery;
  readonly bolts: Bolts;
  pirates: PirateShip[] = [];
  serpent: SeaSerpent | null = null;
  sharks: Shark[] = [];
  private hud = new SailingHud();
  private helm: { pos: THREE.Vector3; yaw: number; speed: number; stand: boolean; sit?: Seat; grip?: Grip } = { pos: new THREE.Vector3(), yaw: 0, speed: 0, stand: true };
  /** small boats: the hands, the lines, the wake and the noise (src/sail) */
  readonly skipper: Skipper;
  /** may the boats be heard? (main wires it to the sound settings) */
  audible = () => false;
  /** a hired skiff handed back at her berth: she lies there till you've gone */
  private handedBack: Ship | null = null;
  private ctl: ShipControls = NO_CONTROL();
  private reload: Record<number, number> = { [-1]: 0, [1]: 0 };
  private harpoonT = 0;
  private pirateT = 40;
  private monsterT = 80;
  private wasStorm = false;
  private lastPos = new THREE.Vector3();
  private overboard: { c: CrewMember; pos: THREE.Vector3; t: number; mark: THREE.Mesh }[] = [];
  private hands: Hands | null = null;
  private loot: { pos: THREE.Vector3; mesh: THREE.Object3D; gold: number; items: [string, number][] }[] = [];
  private wreckMeshes = new Map<string, THREE.Object3D>();
  private plunderBy: PirateShip | null = null;
  /** the Seamanship tree */
  picks: Record<string, number> = {};
  private perkCache: SeaPerks = seaPerks({});
  /** a lashed helm holds this heading while you're away from the wheel */
  lashed: number | null = null;
  knownCurrents = new Set<string>();
  private windT = 0;
  private windCd = 0;
  private pressCd = 0;
  private rogueT = 70;
  private rogueWarn = 0;
  private rogueDir = new THREE.Vector2();
  private wavebroken = false;
  private starDay = -1;
  private trawlT = 0;
  /** eyes on the horizon, the other ships, and the living sea (docs/design/sailing.md §9) */
  readonly lookout: Lookout;
  readonly company: Company;
  readonly life: SeaLife;
  private glassView = new SpyglassView();
  spyglass = false;
  private fovWas = 62;
  private pitchWas = 0.22;
  private tackSaid = -30001;
  private surfSaid = false;
  /** the shot in the guns, the last thunder broadside, the swivel's reload, a ram's cooldown */
  shot: ShotKind = 'ball';
  private thunderAt = -999;
  private swivelT = 0;
  private ramT = 0;
  private rakeSaid = 0;
  /** the pirate ship you've boarded (you're fighting on, or have taken, her deck) */
  boarding: PirateShip | null = null;
  /** a hired consort (Fleet Signal) and whether one sails with your next voyage */
  consort: Consort | null = null;
  consortHired = false;
  /** one great monster at a time (besides the serpent) */
  beast: SeaBeast | null = null;
  /** the great monsters you've beaten */
  trophies = new Set<string>();
  /** the markets' gluts and shortages, your contracts, ports you've reached, lighthouses you've relit */
  supply: Supply = {};
  contracts: Contract[] = [];
  landfalls = new Set<string>();
  lit = new Set<string>();
  private lighthouses = new Map<string, IslandPort['lighthouse']>();
  customs: CustomsCutter | null = null;
  private customsChecked = false;
  private supplyHour = -1;
  /** the sea event of the moment, treasure maps, the regatta, the pearl beds */
  event: SeaEvent | null = null;
  private eventT = 70;
  treasures: Treasure[] = [];
  private treasureMeshes = new Map<string, THREE.Object3D>();
  readonly regatta: Regatta;
  private pearlBeds: { id: string; pos: THREE.Vector3; mesh: THREE.Object3D }[] = [];
  private pearlDay: Record<string, number> = {};
  /** a hull on the slipway, the crew's mood, damage control */
  commission: { hull: HullId; colour: number; ready: number } | null = null;
  private slipModel: Ship | null = null;
  mutiny = false;
  private moraleHour = -1;
  private plugT = [0, 0, 0];
  /** the guns as you lay them */
  readonly battery: Battery;

  constructor(private scene: THREE.Scene, private fx: FX, private player: Player, private input: Input, private cam: ThirdPersonCamera, private hooks: SailingHooks) {
    this.route = new RouteGuide(scene);
    this.landings=new HarbourLandings(scene,player,top=>{if(this.current)this.leaveShip(top);else this.player.teleport(top.clone());this.cam.seafaring=false;this.hooks.toast('You climb onto the quay.');this.hooks.save();});
    for(const [dry,wet] of LADDERS)this.interactables.push(this.landings.add(new THREE.Vector3(dry[0],0,dry[1]),new THREE.Vector3(wet[0],0,wet[1])));

    this.voyages = new SeaVoyages(scene, id=>hooks.signal?.(id), hooks.toast, (gold,xp)=>{hooks.addGold(gold);this.addXp(xp);hooks.save();});
    this.gunnery = new Gunnery(scene, fx);
    this.skipper = new Skipper(scene, fx, player, cam);
    this.bolts = new Bolts(scene);
    this.battery = new Battery(scene);
    Wounds.told = (s, e, at, i) => this.wounded(s, e, at, i);
    this.lookout = new Lookout({
      call: (text, crew) => hooks.toast(crew ? `From the masthead: "${text}"` : text),
      sketch: (x, z, r) => hooks.sketch?.(x, z, r), xp: (n, why) => this.addXp(n, why), shake: (n) => hooks.shake(n),
    });
    this.company = new Company(scene, this.lookout, {
      ship: () => this.current, portName: (id) => this.portName(id), gold: () => hooks.gold(), addGold: (n) => hooks.addGold(n),
      stow: (good, n) => this.eventCtx().stow(good, n), room: () => (this.current ? Math.max(0, this.current.stats.cargo - this.holdUsed(this.current)) : 0),
      give: (id, n) => hooks.give(id, n), xp: (n, why) => this.addXp(n, why), toast: (m) => hooks.toast(m), talk: (a, b, c, d) => hooks.talk(a, b, c, d), close: () => hooks.close(), save: () => hooks.save(),
      foe: (at, danger, opts) => this.spawnPirate(at, danger, opts), foes: () => this.pirates, fighting: () => this.fighting,
    });
    this.life = new SeaLife(scene, fx);
    this.life.onWhale = (at) => { if (this.current) hooks.toast(`She blows! A whale, ${bearing(this.current, at.x, at.z)}.`); };
    this.life.onPod = () => hooks.toast('Dolphins at the bow!');
    this.gunnery.onGun = (ship, at, k) => { this.noise('gun', at, k); if (ship !== this.current) { const d = at.distanceTo(this.player.pos); if (d < 60) hooks.shake(0.12 * (1 - d / 60)); } };
    this.gunnery.onStrike = (what, at) => this.noise(what === 'sea' ? 'splash' : what === 'sail' ? 'rip' : 'splinter', at, 1);
    this.gunnery.onShipHit = (ship, section, dmg, by, kind, part) => {
      if (ship === this.current) {
        if (part !== 'sail' && kind !== 'grape') hooks.shake(0.3);
        if (kind === 'fire') this.hooks.toast('Fire pots! She\'s burning! Your crew run for the buckets (E on deck to help).');
        else if (part === 'hull' && dmg > 20 && seaRandom() < 0.3) this.hooks.toast(`A ball smashes into the ${SECTION_NAMES[section]}!`);
      }
      if (by && by === this.current) { const pr = this.pirates.find((p) => p.ship === ship); if (pr) pr.quarry = null; else this.company.struck(ship); }
    };
    this.gunnery.onCrewHit = (ship, n, by) => {
      const pr = this.pirates.find((p) => p.ship === ship);
      if (pr) pr.loseCrew(n);
      else if (ship === this.current) for (const c of this.crew) if (c.status === 'aboard') c.morale = Math.max(0, c.morale - 0.02 * n);
      void by;
    };
    this.gunnery.onRake = (ship, by) => {
      if (by === this.current && (seaRuntime.time * 1000) - this.rakeSaid > 8000) {
        this.rakeSaid = (seaRuntime.time * 1000);
        this.hooks.toast(`Raked her! The shot runs the length of ${the(ship.name)}.`);
        this.addXp(10);
      }
    };
    this.gunnery.onTether = (t, ev) => {
      if (t.ship !== this.current) return;
      if (ev === 'hold') {
        t.tow = this.perks.tow;
        this.hooks.toast('The harpoon bites and the line goes taut! Hold right click to reel it in; O cuts the line.');
      } else this.hooks.toast('The line parts with a crack like a pistol shot!');
    };
    events.on('playerDied',()=>{if(this.current){this.current.anchored=true;this.ctl={...NO_CONTROL(),anchor:true};this.current=null;}this.atHelm=false;this.player.vehicle=null;this.cam.extra=0;this.cam.seafaring=false;this.clearCrewActors();this.endBoarding();});
    this.buildInteractables();
    const self = this;
    this.regatta = new Regatta({
      scene,
      board: (s) => self.board(s),
      takeHelm: () => self.takeHelm(),
      leaveShip: (land) => self.leaveShip(land),
      get current() { return self.current; },
      toast: (m) => hooks.toast(m),
      xp: (n, why) => self.addXp(n, why),
      gold: (n) => hooks.addGold(n),
      give: (id, n) => hooks.give(id, n),
      level: () => self.level,
      save: () => hooks.save(),
    });
    // Treasure: dig on the beach, or open the chest on the seabed.
    const tPos = new THREE.Vector3(0, -999, 0);
    const nearTreasure = () => self.treasures.find((t) => !t.found && Math.hypot(self.player.pos.x - t.x, self.player.pos.z - t.z) < (t.kind === 'dig' ? 4 : 7) && (t.kind === 'dig' ? !self.player.swimming : self.player.underwater)) ?? null;
    this.interactables.push({
      pos: tPos, radius: 8,
      label: () => { const t = nearTreasure(); return t ? (t.kind === 'dig' ? 'Dig up the buried chest' : 'Open the sunken chest') : ''; },
      enabled: () => !!nearTreasure(),
      action: () => { const t = nearTreasure(); if (t) self.openTreasure(t); },
    });
    // The pearl beds: prise open the oysters (underwater).
    const pPos = new THREE.Vector3(0, -999, 0);
    const nearBed = () => (self.player.underwater ? self.pearlBeds.find((b) => b.pos.distanceTo(self.player.pos) < 7 && self.pearlDay[b.id] !== self.hooks.day()) ?? null : null);
    this.interactables.push({
      pos: pPos, radius: 8,
      label: () => (nearBed() ? 'Prise open the oysters' : ''),
      enabled: () => !!nearBed(),
      action: () => {
        const b = nearBed();
        if (!b) return;
        self.pearlDay[b.id] = self.hooks.day();
        const n = 1 + (self.perks.pearls ? 1 + Math.floor(seaRandom() * 2) : 0) + (seaRandom() < 0.3 ? 1 : 0);
        self.hooks.give('pearl', n);
        if (self.perks.pearls && seaRandom() < 0.15) self.hooks.give('sirenPearl', 1);
        self.addXp(12);
        self.hooks.toast(`You prise open the oysters: ${n} pearl${n > 1 ? 's' : ''}. The bed will grow back by tomorrow.`);
      },
    });
    // Below decks: the captain's cabin, the pumps, and plugging the holes.
    const deckPos = new THREE.Vector3(0, -999, 0), doorPos = deckPos.clone(), chorePos = deckPos.clone();
    const onMyDeck = () => !!self.current && !self.atHelm && !self.tied && !self.current.small && self.current.onDeck(self.player.pos);
    const nearStern = () => onMyDeck() && self.current!.hull !== 'sloop';
    this.interactables.push(
      {pos:this.player.pos,radius:2,label:()=> 'Fish from the boat',enabled:()=>!!this.current&&this.current.length<12&&Math.abs(this.current.speed)<.5&&!this.portAt(this.current.pos)&&this.hooks.count('fishingRod')>0,action:()=>{const ship=this.current;if(!ship)return;ship.anchored=true;this.ctl.anchor=true;this.ctl.sail=0;const water=ship.pos.clone().add(new THREE.Vector3(Math.cos(ship.yaw)*6,0,-Math.sin(ship.yaw)*6));water.y=waterSurfaceAt(water.x,water.z)??SEA_LEVEL;this.hooks.fish?.({pos:this.player.pos.clone(),water,kind:'sea',name:'From the boat'});}},
      {pos:this.player.pos,radius:2,label:()=>this.voyages.state.active?.id==='rescue'?'Rescue the stranded fisherman':'Complete the coastal task',enabled:()=>this.voyages.canCollect(this.current),action:()=>{if(this.voyages.canCollect(this.current)){this.voyages.collect();this.hooks.save();}}},
      {
        pos: doorPos, radius: 2.2,
        label: () => (nearStern() ? 'Go below to the captain\'s cabin' : ''),
        enabled: () => nearStern(),
        action: () => self.openCabin(),
      },
      {
        // Whatever wants doing where you stand: a hole, wreckage, the pump, a gun.
        pos: chorePos, radius: 2.6,
        label: () => (self.labour ? (self.labour.c.kind === 'gun' ? 'Leave the gun' : 'Leave off') : self.choreHere ? self.choreName(self.choreHere) : ''),
        enabled: () => !!self.labour || !!self.choreHere,
        action: () => { if (self.labour) self.letGo(); else if (self.choreHere) self.takeUp(self.choreHere); },
      },
    );
    const prevUpdate = this.updateInteractables;
    this.updateInteractables = () => {
      prevUpdate();
      tPos.copy(nearTreasure() ? self.player.pos : new THREE.Vector3(0, -999, 0));
      deckPos.copy(onMyDeck() ? self.player.pos : new THREE.Vector3(0, -999, 0));
      const plan = onMyDeck() ? self.current!.boat.plan : null;
      if (plan?.door) self.current!.toWorld(doorPos.set(plan.door[0], plan.door[1], plan.door[2] + (plan.L > 15 ? 0.7 : -0.6)), doorPos); else doorPos.set(0, -999, 0);
      self.choreHere = plan && !self.inCabin && !self.player.swimming ? choresNear(self.current!, self.current!.toLocal(self.player.pos), self.fighting)[0]?.c ?? null : null;
      if (self.labour) chorePos.copy(self.player.pos); else if (self.choreHere) self.current!.toWorld(placeOf(self.current!, self.choreHere, chorePos), chorePos); else chorePos.set(0, -999, 0);
      pPos.copy(nearBed() ? self.player.pos : new THREE.Vector3(0, -999, 0));
    };
  }

  // ---- what the player knows -------------------------------------------------------------

  get level() { return seamanshipLevel(this.xp).level; }
  get perks() { return this.perkCache; }

  /** Learn a node of the Seamanship tree (null on success, else why not). */
  learn(id: string): string | null {
    const why = canBuy(id, this.picks, this.level);
    if (why) return why;
    this.picks[id] = (this.picks[id] ?? 0) + 1;
    this.perkCache = seaPerks(this.picks);
    this.hooks.save();
    return null;
  }

  /** The helm's share of the tree: what it does to the ship you command. */
  private shipPerks(): ShipPerks {
    const p = this.perks;
    return { tackWindow: p.tackWindow, turn: p.turn, thrown: p.thrown, kick: p.kick, groundDmg: p.groundDmg, surf: p.surf, trimWidth: p.trimWidth, sailDrive: p.sailDrive, setRate: p.setRate, reefSpeed: p.reefSpeed, capsizeMargin: p.capsizeMargin, irons: p.irons, current: p.current };
  }
  get skill() { return (this.level - 1) / 29; }
  get assisted() { return this.mode === 'assisted'; }
  get aboard() { return !!this.current; }

  // ---- passage on someone else's ship (the Iron Kettle, world/mountains/ironKettle.ts) ----
  /** A ship its own crew sails: you ride, it keeps its course (take the wheel and it waits; let go and it carries on). */
  autopilot: { ship: Ship; pts: [number, number][]; i: number; cruise: number; travelled: number; total: number; onArrive: () => void; arrived: boolean } | null = null;

  /** Board a chartered ship at `from` [x, z, yaw] that sails itself along `pts` at `cruise` m/s. */
  charter(name: string, hull: HullId, from: [number, number, number], pts: [number, number][], cruise: number, onArrive: () => void) {
    this.endCharter();
    const def = HULLS[hull];
    const r: ShipRecord = { id: 'charter', hull, name, fit: STOCK_FIT(), hullColor: 0x2c2a2e, trim: 0xc8743a, sections: [def.hull, def.hull, def.hull], sails: def.sails, water: 0, x: from[0], z: from[1], yaw: from[2], port: '' };
    const ship = this.spawn(r);
    ship.owner = 'npc';
    this.board(ship);
    ship.anchored = false;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    this.autopilot = { ship, pts, i: 0, cruise, travelled: 0, total, onArrive, arrived: false };
    return ship;
  }

  /** How far along the chartered passage, 0..1 (null when there is none). */
  get charterProgress() {
    const a = this.autopilot;
    return a ? Math.min(1, a.travelled / Math.max(1, a.total)) : null;
  }

  /** Skip ahead along the passage (resting below decks): put the ship near the last leg. */
  charterSkip() {
    const a = this.autopilot;
    if (!a) return;
    const n = a.pts.length;
    const [x0, z0] = a.pts[Math.max(0, n - 2)], [x1, z1] = a.pts[n - 1];
    const before = a.ship.pos.clone();
    a.ship.pos.set(x0 + (x1 - x0) * 0.4, 0, z0 + (z1 - z0) * 0.4);
    a.ship.yaw = Math.atan2(x1 - x0, z1 - z0);
    a.ship.place();
    a.ship.place();
    this.player.teleport(a.ship.toWorld(a.ship.spot(0.9, a.ship.def.helmZ + 0.4, 0.3)));
    a.i = n - 2;
    a.travelled = a.total - Math.hypot(x1 - a.ship.pos.x, z1 - a.ship.pos.z);
    void before;
  }

  /** The chartered ship leaves (you are ashore, or the passage is over). */
  endCharter() {
    const s = this.ships.get('charter');
    if (s) {
      if (this.current === s) {
        if (this.atHelm) this.leaveHelm();
        s.disableDeck();
        this.current = null;
        this.clearCrewActors();
      }
      s.dispose();
      this.ships.delete('charter');
    }
    this.autopilot = null;
  }

  private steerCharter(dt: number, ship: Ship) {
    const a = this.autopilot!;
    if (a.arrived) {
      ship.speed *= Math.exp(-1.5 * dt);
      this.ctl = { ...NO_CONTROL(), anchor: true };
      return;
    }
    const [tx, tz] = a.pts[Math.min(a.i + 1, a.pts.length - 1)];
    const dx = tx - ship.pos.x, dz = tz - ship.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < (a.i + 2 >= a.pts.length ? 40 : 60)) {
      a.i++;
      if (a.i >= a.pts.length - 1) {
        a.arrived = true;
        a.onArrive();
        return;
      }
    }
    // Steer straight for the next mark (the boiler drives her, whatever the wind).
    const want = Math.atan2(dx, dz);
    const err = Math.atan2(Math.sin(want - ship.yaw), Math.cos(want - ship.yaw));
    ship.yaw += Math.max(-0.35 * dt, Math.min(0.35 * dt, err));
    ship.yawRate = 0;
    const slow = a.i + 2 >= a.pts.length ? Math.max(0.35, Math.min(1, d / 220)) : 1;
    ship.speed = a.cruise * slow * (Math.abs(err) > 0.6 ? 0.6 : 1);
    ship.anchored = false;
    this.ctl = { ...NO_CONTROL(), sail: 1 };
    a.travelled += ship.speed * dt;
  }
  /** Owned ships (records) and the live ship for each. */
  ownedShips() { return this.records.map((r) => ({ r, ship: this.ships.get(r.id) })); }

  private addXp(n: number, why?: string) {
    const before = this.level;
    this.xp += n;
    const after = this.level;
    if (after > before) {
      const unlocked = HULL_ORDER.find((h) => HULLS[h].level === after);
      this.hooks.toast(`Seamanship ${after}!${unlocked ? ` You can now command a ${HULLS[unlocked].name}.` : ''}`);
    } else if (why && n >= 25) this.hooks.toast(`+${n} Seamanship (${why})`);
  }

  // ---- ships in the world ------------------------------------------------------------------

  private spawn(r: ShipRecord) {
    const ship = new Ship(this.scene, r.hull, r.fit, { name: r.name, hullColor: r.hullColor, trim: r.trim, sail: r.sail, flag: r.flag });
    ship.pos.set(r.x, 0, r.z);
    ship.yaw = r.yaw;
    ship.sections = r.sections.map((h) => Math.min(h, ship.stats.hull));
    ship.sailHp = Math.min(r.sails, ship.stats.sails);
    ship.water = r.water;
    ship.anchored = true;
    ship.place();
    ship.place(); // (twice: the deck's previous frame too)
    ship.onEvent = (e, d) => this.shipEvent(ship, e, d);
    restoreMotion(ship,r.motion);
    this.ships.set(r.id, ship);
    return ship;
  }

  private freeBerth(port: Port) {
    if (port.id === 'portAurelle') {
      // Keep Mira's hire berth free, and never stack a large fleet at the last pier.
      for (let i = 0; ; i++) {
        const b = portOwnedBerth(i);
        if (![...this.ships.values()].some((s) => !s.sunk && Math.hypot(s.pos.x - b[0], s.pos.z - b[1]) < 18)) return b;
      }
    }
    for (const b of port.berths) {
      const taken = [...this.ships.values()].some((s) => !s.sunk && Math.hypot(s.pos.x - b[0], s.pos.z - b[1]) < 9);
      if (!taken) return b;
    }
    return port.berths[port.berths.length - 1];
  }

  /** Buy a new hull: it's waiting at a berth in Port Aurelle. */
  buy(hull: HullId, colour = 0) {
    const def = HULLS[hull];
    const port = PORTS[0];
    const [x, z, yaw] = this.freeBerth(port);
    const [, hc, tc] = HULL_COLOURS[colour];
    const r: ShipRecord = {
      id: 'ship-' + Date.now().toString(36) + Math.floor(seaRandom() * 1e4), hull, name: SHIP_NAMES[(this.records.length * 5 + Math.floor(seaRandom() * 3)) % SHIP_NAMES.length],
      fit: STOCK_FIT(), hullColor: hc, trim: tc, sections: [def.hull, def.hull, def.hull], sails: def.sails, water: 0, x, z, yaw, port: port.id,
    };
    this.records.push(r);
    this.skipper.snug(this.spawn(r));
    return r;
  }

  /** Hire a boat for a day: it's waiting at the port's rental berth. */
  rent(hull: HullId, portId = 'portAurelle') {
    if (this.rental) return this.ships.get('rental')!;
    const def = HULLS[hull];
    const port = PORTS.find((p) => p.id === portId)!;
    const [x, z, yaw] = portId === 'portAurelle' ? (hull === 'skiff' ? SKIFF_STEPS : port.berths[port.berths.length - 1]) : port.berths[0];
    this.handedBack?.dispose();
    this.handedBack = null;
    this.rental = { hull, until: (this.hooks.day() + 1) * 24 + 8, deposit: def.deposit, port: portId, x, z, yaw, sections: [def.hull, def.hull, def.hull], water: 0 };
    const r: ShipRecord = { id: 'rental', hull, name: hull === 'rowboat' ? 'Hired Rowboat' : hull === 'skiff' ? 'Hired Skiff' : hull === 'sloop' ? 'Mira’s Sloop' : 'The Hired Cutter', fit: STOCK_FIT(), hullColor: hull === 'skiff' ? 0xe6dcc6 : 0x6a4a2a, trim: 0x2f7f86, sections: this.rental.sections, sails: def.sails, water: 0, x, z, yaw, port: portId };
    const ship = this.spawn(r);
    ship.owner = 'rental';
    this.skipper.snug(ship);
    return ship;
  }

  private endRental(refund: boolean) {
    const r = this.rental;
    if (!r) return;
    const ship = this.ships.get('rental');
    if (ship) {
      if (this.current === ship) this.leaveShip(this.landingNear(ship) ?? PORTS[0].landing);
      if (ship.boat.hull.moored && ship.small) { this.handedBack?.dispose(); this.handedBack = ship; }
      else ship.dispose();
      this.ships.delete('rental');
    }
    if (refund) {
      const late = Math.max(0, Math.ceil((this.hooks.hours() - r.until) / 24));
      const back = Math.max(0, r.deposit - late * HULLS[r.hull].rent);
      if (back) this.hooks.addGold(back);
      this.hooks.toast(`Boat returned. ${back}g of your deposit back${late ? ` (${late} day${late > 1 ? 's' : ''} late)` : ''}.`);
    }
    this.rental = null;
  }

  pushClear() {
    const s = this.current;
    if (!s) return;
    if (this.pirates.some((p) => !p.plundered && p.ship.pos.distanceTo(s.pos) < 200))
      return this.hooks.toast('Break contact before pushing clear.');
    if (this.player.stamina < 25) return this.hooks.toast('Rest before pushing the boat clear.');
    let best: THREE.Vector3 | null = null,
      depth = SEA_LEVEL - heightAt(s.pos.x, s.pos.z);
    for (const radius of [2, 4, 6, 8])
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12,
          p = s.pos.clone().add(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
        const d = SEA_LEVEL - heightAt(p.x, p.z);
        if (d > depth) {
          depth = d;
          best = p;
        }
      }
    if (!best) return this.hooks.toast('No deeper water is in reach. Turn toward the channel or unload cargo at the nearest landing.');
    const local = s.toLocal(this.player.pos);
    s.pos.copy(best);
    s.speed = 0;
    s.anchored = true;
    this.ctl.anchor = true;
    this.ctl.sail = 0;
    s.place();
    s.place();
    if (this.atHelm) this.placeHelm();
    else this.player.teleport(s.toWorld(local));
    this.player.stamina -= 25;
    this.hooks.close();
    this.hooks.save();
    this.hooks.toast('The crew ease the hull toward deeper water. Check the channel before raising sail.');
  }
  private storesMenu() {
    const s = this.current,
      st = this.stores.state;
    const buy = (n: number) => {
      if (!s || !this.portAt(s.pos)) return this.hooks.toast('Fresh provisions are sold at a harbour.');
      const cost = n * 3;
      if (this.hooks.gold() < cost) return this.hooks.toast(`Provisions cost ${cost}g.`);
      this.hooks.addGold(-cost);
      st.rations += n;
      st.water += n;
      this.hooks.save();
      this.storesMenu();
    };
    this.hooks.talk(
      'Ship’s stores',
      'Provisions & wages',
      `${Math.floor(st.rations)} rations · ${Math.floor(st.water)} fresh-water measures. Enough for ${this.stores.days(this.crew).toFixed(1)} days with the current crew.\nDaily wages: ${Math.round(this.crew.filter((c) => c.hire === 'permanent').reduce((n, c) => n + c.wage, 0) * this.perks.wages)}g. Unpaid wages: ${st.wageDebt}g. A cook helps morale; each person uses one ration and one measure of water per day.`,
      [
        { label: 'Buy 10 rations and 10 water — 30g', run: () => buy(10) },
        { label: 'Buy 30 rations and 30 water — 90g', run: () => buy(30) },
        {
          label: `Settle unpaid wages — ${st.wageDebt}g`,
          run: () => {
            if (this.hooks.gold() < st.wageDebt) return this.hooks.toast('You do not have enough gold to clear the wages.');
            this.hooks.addGold(-st.wageDebt);
            st.wageDebt = 0;
            this.cheer(0.1);
            this.hooks.save();
            this.storesMenu();
          },
        },
        { label: 'Back', run: () => this.openOrders() },
      ],
    );
  }
  private encounterSnapshot(): NonNullable<SailingSave['encounters']> {
    const prey = this.current ?? this.ships.get(this.lastVessel) ?? null;
    const pirates = this.pirates.filter((p) => p.flies === 'pirate' && !p.plundered && !p.ship.sunk && p.ship.pos.distanceTo(this.player.pos) < 2200);
    const lines: NonNullable<SailingSave['encounters']>['lines'] = [];
    for (const t of this.gunnery.tethers) {
      const id = [...this.ships].find(([, s]) => s === t.ship)?.[0];
      if (!id) continue;
      if (t.target === this.serpent)
        lines.push({ ship: id, monster: 'serpent', part: 0, len: t.len, heavy: t.heavy, strain: t.strain, tow: t.tow });
      else {
        const i = this.beast?.parts().indexOf(t.target) ?? -1;
        if (i >= 0) lines.push({ ship: id, monster: 'beast', part: i, len: t.len, heavy: t.heavy, strain: t.strain, tow: t.tow });
      }
    }
    return {
      pirates: pirates.map((p) => p.snapshot(prey)),
      serpent: this.serpent?.alive ? this.serpent.snapshot() : undefined,
      beast: this.beast && !this.trophiesTaken.has(this.beast) ? this.beast.snapshot() : undefined,
      boarding: this.boarding ? pirates.indexOf(this.boarding) : -1,
      overboard: this.overboard.map((o) => ({ id: o.c.id, pos: o.pos.toArray() as [number, number, number], time: o.t })),
      lines,
    };
  }
  private restoreEncounters() {
    const data = this.pendingEncounters;
    this.pendingEncounters = undefined;
    const eventPrey = this.ships.get(this.pendingResume?.id ?? this.lastVessel) ?? this.ships.values().next().value;
    const e = this.pendingEvent;
    this.pendingEvent = undefined;
    if (e && eventPrey) {
      this.event = makeSeaEvent(
        e.id,
        this.scene,
        this.fx,
        eventPrey,
        this.perks.bigGame,
        new THREE.Vector3(...e.pos),
      );
      this.event.restore(e);
    }
    if (!data) return;
    const prey = this.ships.get(this.pendingResume?.id ?? this.lastVessel) ?? this.regatta.race?.mine ?? null;
    for (const p of data.pirates) {
      const pirate = this.spawnPirate(new THREE.Vector3(...p.pos), p.danger, {
        name: p.name,
        captain: p.captain,
        tag: p.tag,
        bounty: p.bounty,
        hull: p.hull,
        fit: p.fit,
      });
      pirate.restore(p, prey);
    }
    this.boarding = data.boarding >= 0 ? (this.pirates[data.boarding] ?? null) : null;
    if (this.boarding?.state === 'taken') this.plunderBy = this.boarding;
    if (data.serpent) {
      const s = this.spawnSerpent(new THREE.Vector3(...data.serpent.pos), data.serpent.danger);
      s.restore(data.serpent);
    }
    if (data.beast) {
      const b = makeBeast(data.beast.id, this.scene, this.fx, new THREE.Vector3(...data.beast.pos), data.beast.danger);
      b.restore(data.beast, prey);
      if (b instanceof Leviathan) b.onBreach = (dir, size) => this.current?.rogue(dir, size);
      this.beast = b;
    }
    for (const o of data.overboard) {
      const c = this.crew.find((c) => c.id === o.id);
      if (!c || o.time <= 0) continue;
      c.status = 'overboard';
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe3bb65 }));
      const pos = new THREE.Vector3(...o.pos);
      mark.position.copy(pos);
      this.scene.add(mark);
      this.overboard.push({ c, pos, t: o.time, mark });
    }
    for (const l of data.lines) {
      const ship = this.ships.get(l.ship),
        target = l.monster === 'serpent' ? this.serpent : this.beast?.parts()[l.part];
      if (ship && target) this.gunnery.restoreLine(ship, target, l);
    }
  }

  private key(action: import('../../core/input').Action) {
    return this.input.bindings[action]
      .slice(0, 1)
      .map((k) =>
        k
          .replace(/^Key/, '')
          .replace(/^Digit/, '')
          .replace('Mouse0', 'LMB')
          .replace('Mouse2', 'RMB')
          .replace('ShiftLeft', 'Shift'),
      )
      .join('/');
  }
  private swimHints() {
    return `${this.key('forward')}/${this.key('back')}/${this.key('left')}/${this.key('right')} swim · ${this.key('sprint')} faster · ${this.key('swimUp')} rise · ${this.key('swimDown')} dive · ${this.key('interact')} ladder / climb · ${this.key('seaOrders')} settings`;
  }
  private skiffReadout(s: Ship) {
    const h = s.boat.hull, k = this.skipper, set = h.hoist > 0.1, head = s.offWind < (s.near - 0.05) * 180 / Math.PI && h.hoist > 0.4; // (by the true wind: the wind over a moving deck always draws ahead)
    const doing = k.tie && !k.tie.fast ? 'Warping in' : s.anchored ? (h.moored ? 'Tied up' : s.boat.aweigh > 0.02 && h.big ? 'Anchoring' : 'At anchor') : h.aground ? 'Aground'
      : h.big && s.boat.aweigh < 0.98 ? 'Weighing anchor' : s.boat.helm.oar < 0 ? 'Backing off' : this.ctl.row > 0 ? (h.big ? 'Under sweeps' : 'Rowing') : s.hull === 'rowboat' ? 'Resting on the oars'
      : h.planing > 0.6 ? 'Planing!' : s.surge > 0.12 ? 'Surfing!' : head ? 'Head to wind - bear away' : !set ? (h.speed > 1 ? 'Gliding' : h.big ? 'Sails furled' : 'Sail down')
      : !h.big && Math.abs(h.heel) > 0.42 && h.hiked < 0.7 ? 'Heeling hard - lean out' : s.boat.gust > 0.5 ? 'A puff!' : h.fill > 0.75 ? POINT_NAMES(s.offWind) : h.big ? 'Sails shaking' : 'Sail shaking';
    const canvas = s.hull === 'rowboat' || !h.big || s.anchored ? '' : s.boat.setting ? (s.boat.going > 0 ? 'Making sail' : 'Taking in sail') : h.hoist < 0.05 ? '' : s.reefed ? 'Reefed down' : h.hoist > 0.95 ? 'All sail set' : h.hoist > 0.6 ? 'Most sail set' : h.hoist > 0.35 ? 'Half sail' : 'Easy sail';
    return { boom: h.boom, fill: h.fill, hoist: s.hull === 'rowboat' ? 0 : h.hoist, gust: s.boat.gust, doing, canvas, good: h.planing > 0.6 || s.surge > 0.12 || (s.boat.gust > 0.5 && h.fill > 0.75), masts: s.boat.plan ? s.boat.plan.masts.map((m) => m.z / s.length) : undefined, ship: s.hull !== 'skiff', holes: s.wounds?.holes.map((h) => [h.side, h.z / s.length, h.patched ? 0 : h.wet > 0.2 ? 2 : 1]), down: s.wounds?.masts.map((m) => m.state !== 'up'), sight: this.sight(s), showHints: s.anchored || this.tied || this.skiffHints > 0 };
  }
  /** What you see along the barrels. */
  private sight(s: Ship) {
    const a = this.battery.aim, l = this.labour, one = l?.c.kind === 'gun' ? l.c : null; if (!s.stats.guns || (!this.atHelm && !one) || this.battery.shown < 0.3 || !a.side) return undefined;
    const wait = one ? this.battery.wait[one.side][one.k] ?? 0 : this.reload[a.side];
    return { text: `${a.mark ? (a.mark.name ?? 'Sea target') + ' · ' : ''}${Math.round(a.range)} m · ${s.fit.guns === 1 ? 'Swivel' : SHOT_NAMES[this.shot]}${wait > 0 ? ` · ${Math.ceil(wait)}s` : ''}`, ready: wait <= 0, held: this.laying };
  }
  private skiffHints = 25;
  private helmHints() {
    const v = this.company.hailable();
    return (v ? `${this.key('seaHail')} hail ${the(v.name)} · ` : '') + this.workHints();
  }
  private workHints() {
    if (this.atHelm && this.current?.hull === 'skiff')
      return `${this.key('forward')} haul / harden sail · ${this.key('back')} ease / drop / back · ${this.key('left')}/${this.key('right')} steer · ${this.key('sprint')} lean out · ${this.key('seaRow')} row · ${this.key('seaAnchor')} anchor · ${this.key('seaReef')} reef · ${this.key('seaOrders')} ship & navigation`;
    if (!this.atHelm)
      return this.labour ? (this.labour.c.kind === 'gun' ? `Hold ${this.key('attack')} to lay the gun, let go to fire · ${this.key('left')}/${this.key('right')} next gun · ${this.key('interact')} leave it` : `${this.key('interact')} leave off`) : this.station ? `${this.key('forward')} haul sail up · ${this.key('back')} take it in · ${this.key('seaReef')} reef · ${this.key('interact')} let go`
        : `${this.key('interact')} at the wheel, ropes, capstan, pump, guns or damage · ${this.key('seaOrders')} ship & navigation`;
    return `${this.key('forward')}/${this.key('back')} ${this.current?.hull === 'rowboat' ? 'row / stop' : 'more / less sail'} · ${this.key('left')}/${this.key('right')} steer · ${this.key('interact')} helm / dock · ${this.key('seaOrders')} ship & navigation${this.current?.hull === 'rowboat' ? '' : ` · ${this.key('seaAnchor')} anchor · ${this.key('seaReef')} reef`}${this.current?.stats.guns ? ' · hold LMB to lay the guns you look over, let go to fire' : ''}`;
  }
  private warning(s: Ship) {
    if (s.capsized) return 'Capsized — swim to the boat and use the righting prompt.';
    if (s.water > 0.65) return 'She\'s foundering! Pump, and stop those holes.';
    if (s.fire > 0.05) return 'Fire aboard — leave the helm and help the crew with the buckets.';
    const w = s.wounds, over = w ? w.masts.findIndex((m) => m.state === 'over') : -1;
    if (over >= 0) return `The ${Sailing.mastName(s, over)} is dragging alongside. Cut it away, at the stump.`;
    if (w && s.water > 0.06 && w.open.some((h) => h.wet > 0.2)) return `${w.open.filter((h) => h.wet > 0.2).length > 1 ? 'Holes' : 'A hole'} below the waterline. Plug it from the rail above, or heel her the other way.`;
    if (s.grounded) return `Grounded — lower sail, turn toward deep water, or use ${this.key('seaOrders')} to push clear.`;
    if (this.stores.days(this.crew) < 1) return 'Provisions are running low. Resupply through P at the next harbour.';
    if (s.hull === 'skiff') return s.stormExposure > 0.35 && !s.reefed ? `Too much wind - ${this.key('seaReef')} reef her down.` : '';
    if (s.anchored) return s.boat.hull.moored ? '' : `Anchor down. ${this.key('forward')} gets under way; ${this.key('seaAnchor')} raises the anchor.`;
    if (s.sailSet > 0.1 && s.offWind < 32 && s.hull !== 'rowboat')
      return `Wind straight ahead. Steer left or right to fill the sail; ${this.key('seaRow')} rows small boats clear.`;
    if (s.crew < s.def.crewMin) return 'Short-handed — hire crew at a harbour for better handling.';
    if (STORMS.some((c) => Math.hypot(c.x - s.pos.x, c.z - s.pos.z) < c.r + 500 && c.power > 0.4) && s.stormExposure < 0.3)
      return `Storm front nearby — ${this.key('seaReef')} reef sails before it arrives.`;
    if (s.thrown > 0.3) return `Rough water — ${this.key('seaReef')} reef sails and seek shelter.`;
    return '';
  }
  private targetReadout(s: Ship) {
    const a = this.battery.aim;
    return !s.stats.guns ? '' : a.mark && a.bears ? `${a.mark.name ?? 'Sea target'} · ${formatDistance(Math.hypot(a.mark.pos.x - s.pos.x, a.mark.pos.z - s.pos.z))}` : '';
  }
  private navigationReadout(s: Ship) {
    this.route.update(s.pos);
    const r = this.route.route;
    if (r) {
      const distance = this.route.remaining(s.pos);
      return `${r.destination} · ${formatDistance(distance)} · ~${Math.max(1, Math.ceil(distance / Math.max(2, Math.abs(s.speed)) / 60))} min · leg ${Math.min(this.route.next, r.points.length - 1)} / ${r.points.length - 1}`;
    }
    const pin = this.hooks.waypoint?.();
    return pin
      ? `Chart pin · ${formatDistance(Math.hypot(pin.x - s.pos.x, pin.z - s.pos.z))}`
      : `${this.key('seaOrders')}: choose a harbour, training course or coastal job`;
  }
  openOrders() {
    showBridge({
      name: this.current?.name ?? 'On the water',
      status: this.current
        ? `${this.current.name} · ${sailName(this.ctl.sail)} · ${this.warning(this.current) || 'Ready for orders.'}\nProvisions: ${this.stores.days(this.crew).toFixed(1)} days with this crew. Wages owed: ${this.stores.state.wageDebt}g.`
        : 'Swimming is available from any shore. Space rises, C dives, Shift swims faster. Rest at the surface to recover.',
      settings: this.settings,
      input: this.input,
      save: () => this.hooks.save(),
      close: () => this.hooks.close(),
      show: (text, opts) => this.hooks.talk('Captain’s orders', 'Ship & navigation', text, opts),
      navigate: () => this.chooseRoute(),
      jobs: () => this.coastalJobs(),
      shipMenu: () => this.openCabin(),
      walk: () => {
        this.hooks.close();
        this.leaveHelm();
      },
      helm: () => {
        this.hooks.close();
        this.takeHelm();
      },
      anchor: () => {
        this.ctl.sail = 0;
        this.ctl.anchor = true;
        if (this.current) this.current.anchored = true;
        this.hooks.close();
      },
      recover: () => this.pushClear(),
      stores: () => this.storesMenu(),
      dive: () => this.enterWater(),
      cabin: () => this.enterCabin(),
      atHelm: this.atHelm,
      aboard: !!this.current,
      log: this.voyages.state.log,
    });
  }
  private chooseRoute() {
    const ship = this.current;
    if (!ship)
      return this.hooks.talk('Charts', 'Navigation', 'Board a boat to chart a route matched to its draft.', [
        { label: 'Back', run: () => this.openOrders() },
      ]);
    this.hooks.talk(
      'Charts',
      'Choose a destination',
      'Routes are checked for shallow water. Follow the gold line and slow down at the harbour. Every crossing is sailed.',
      [
        ...PORTS.map((p) => ({
          label: `${p.name} · ${formatDistance(ship.pos.distanceTo(p.zone))}`,
          run: () => {
            const route = chartRoute(ship.pos, p.zone, ship.def.draft, p.name);
            if (!route)
              return this.hooks.talk(
                'Charts',
                'No clear route',
                'These charts cannot find a safe water route for this hull. Try a shallower vessel, a coastal intermediate stop, or mark your own passage on the map.',
                [{ label: 'Back', run: () => this.chooseRoute() }],
              );
            this.route.set(route);
            this.voyages.record(`Charted a course to ${p.name}.`);
            this.hooks.save();
            this.hooks.close();
          },
        })),
        {
          label: 'Read the world chart',
          run: () => {
            this.hooks.close();
            this.hooks.openMap?.();
          },
        },
        {
          label: 'Clear course',
          run: () => {
            this.route.set(null);
            this.hooks.save();
            this.openOrders();
          },
        },
        { label: 'Back', run: () => this.openOrders() },
      ],
    );
  }
  private coastalJobs() {
    const day = this.hooks.day();
    this.hooks.talk(
      'Dockmaster Mira',
      'Coastal work',
      this.voyages.state.active
        ? 'Finish your current job and return to Aurelle for payment.'
        : 'Short working voyages from Aurelle. One payment per job each day. Bring supplies, aid a fisherman, or take a sounding.',
      [
        ...(this.hooks.wants?.('sea-course') || this.hooks.wants?.('sea-dock')
          ? [
              {
                label: 'Prepare the free Sea Legs training skiff',
                run: () => {
                  if (this.portAt(this.current?.pos ?? this.player.pos)?.id !== 'portAurelle')
                    return this.hooks.toast('Mira’s training boats are launched at Port Aurelle.');
                  if (this.rental) {
                    this.hooks.close();
                    const s = this.ships.get('rental');
                    if (s && this.portAt(s.pos)?.id === 'portAurelle') this.board(s);
                    else this.hooks.toast('Your hired boat is away from Aurelle. Return it before preparing a training skiff.');
                    return;
                  }
                  const s = this.rent('skiff');
                  this.rental!.deposit = 0;
                  this.hooks.close();
                  this.board(s);
                  this.takeHelm();
                },
              },
            ]
          : []),
        ...COASTAL_JOBS.map((j) => ({
          label: `${j.name} — ${j.pay}g${this.voyages.state.paid[j.id] === day ? ' · completed today' : ''}`,
          run: () => {
            if (this.portAt(this.current?.pos ?? this.player.pos)?.id !== 'portAurelle')
              return this.hooks.toast('Accept this job at Port Aurelle.');
            if (this.voyages.state.paid[j.id] === day) return this.hooks.toast('This job has already paid today.');
            if (!this.voyages.start(j.id)) return this.hooks.toast('Complete or abandon your active coastal job first.');
            this.hooks.save();
            this.hooks.talk('Coastal work', j.name, j.brief, [{ label: 'Set sail', run: () => this.hooks.close() }]);
          },
        })),
        ...(this.voyages.state.active
          ? [
              {
                label: 'Abandon the current coastal job',
                run: () => {
                  delete this.voyages.state.active;
                  this.hooks.save();
                  this.coastalJobs();
                },
              },
            ]
          : []),
        { label: 'Back', run: () => this.openOrders() },
      ],
    );
  }
  hireRowboat() {
    if (this.rental) return this.hooks.toast('Return your current hired boat before hiring another.');
    if (this.hooks.gold() < 5) return this.hooks.toast('A rowing boat costs 5g.');
    this.hooks.addGold(-5);
    const s = this.rent('rowboat');
    this.hooks.close();
    this.board(s);
    this.hooks.save();
  }
  launchRowboat(at: THREE.Vector3, yaw: number) {
    if (this.rental) return this.hooks.toast('A hired boat is already waiting for you.');
    const s = this.rent('rowboat');
    s.pos.copy(at);
    s.yaw = yaw;
    s.place();
    s.place();
    this.board(s);
  }
  enterWater() {
    const s = this.current;
    if (!s) return;
    if (Math.abs(s.speed) > 2.5) return this.hooks.toast('Slow down before using the boarding ladder.');
    this.hooks.close();
    if (this.atHelm) this.leaveHelm();
    this.ctl.sail = 0;
    this.ctl.anchor = true;
    s.anchored = true;
    // Over whichever side has open water, facing out from her.
    const room = (k: number) => { let r = 1.7; while (r < 12) { const w = s.toWorld(new THREE.Vector3(k * (s.beam / 2 + r), 0, 0)); if (standAt(w.x, w.z) > -0.8) break; r += 0.8; } return r; };
    const side = room(-1) > room(1) ? -1 : 1, at = s.toWorld(new THREE.Vector3(side * (s.beam / 2 + 1.7), 0, 0));
    at.y = (waterSurfaceAt(at.x, at.z) ?? SEA_LEVEL) - 1;
    this.letGo(); this.current = null;
    this.player.yaw = this.cam.yaw = s.yaw + (side * Math.PI) / 2;
    this.player.vehicle = null;
    this.cam.extra = 0;
    this.cam.seafaring = false;
    this.player.teleport(at);
    this.player.swimming = true;
    this.hooks.save();
  }
  private enterCabin() {
    const s = this.current;
    if (!s || s.length < 10) return this.hooks.toast('This small boat has an open deck.');
    if (Math.abs(s.speed) > 0.7 || this.pirates.some((p) => !p.plundered && p.ship.pos.distanceTo(s.pos) < 250))
      return this.hooks.toast('Heave to in safe water before going below.');
    this.hooks.close();
    if (this.atHelm) this.leaveHelm();
    this.ctl.anchor = true;
    this.ctl.sail = 0;
    s.anchored = true;
    this.inCabin = true;
    this.hooks.enterCabin?.(s);
  }
  leaveCabin() {
    this.inCabin = false;
    const s = this.current;
    if (s) {
      s.enableDeck();
      this.player.teleport(s.toWorld(s.spot(0.5, 0, 0.3)));
    }
    this.hooks.save();
  }
  restoreVoyage() {
    const seed = seaRuntime.seed;
    const sw = this.pendingSwimmer;
    this.pendingSwimmer = undefined;
    if (sw) {
      this.player.teleport(new THREE.Vector3(...sw.pos));
      this.player.swimming = true;
      this.player.diveDepth = sw.depth;
      this.player.breath = sw.breath;
      this.player.stamina = Math.min(this.player.maxStamina, sw.stamina);
    }
    const r = this.pendingResume;
    if (this.pendingRace) {
      this.regatta.restore(this.pendingRace);
      this.pendingRace = undefined;
    }
    this.restoreEncounters();
    this.pendingResume = undefined;
    seaRuntime.seed = seed;
    if (!r) return;
    const ship = r.id === 'regatta' ? this.regatta.race?.mine : this.ships.get(r.id);
    if (!ship || ship.sunk) return;
    this.lastVessel = r.id;
    if (r.mode === 'swimming' || r.mode === 'diving' || r.mode === 'ashore') return;
    const motion = shipMotion(ship),
      metres = this.voyageMetres,
      wavebroken = this.wavebroken,
      checked = this.customsChecked;
    this.board(ship);
    this.wavebroken = wavebroken;
    this.customsChecked = checked;
    restoreMotion(ship, motion);
    this.voyageMetres = metres;
    this.ctl = { ...r.controls };
    this.lashed = r.lashed;
    this.reload = { ...r.reload };
    this.harpoonT = r.harpoon;
    this.windCd = r.windCd;
    this.pressCd = r.pressCd;
    if (r.mode === 'helm' || r.mode === 'rowing') {
      this.takeHelm();
      this.ctl = { ...r.controls };
      this.placeHelm();
    } else {
      this.atHelm = false;
      this.player.vehicle = null;
      const deck = this.boarding?.ship ?? ship;
      deck.enableDeck();
      const local = new THREE.Vector3(...r.local);
      if (Math.abs(local.x) > deck.beam || Math.abs(local.z) > deck.length) local.copy(deck.spot(0.5, 0, 0.3));
      this.player.teleport(deck.toWorld(local));
    }
    this.voyageFrom.copy(ship.pos);
    this.frame(0);
  }

  restInCabin() {
    // A passage (the Iron Kettle): sleep below until landfall.
    if (this.inCabin && this.autopilot && this.current === this.autopilot.ship) {
      this.onCharterRest?.();
      return;
    }
    if (this.inCabin && this.current?.anchored) this.hooks.sleep?.();
  }
  /** what resting below decks does on a passage (the Iron Kettle skips to landfall) */
  onCharterRest?: () => void;

  // ---- getting aboard and ashore -----------------------------------------------------------

  /** Step aboard a ship: big ships put you on deck, a skiff at the tiller. */
  board(ship: Ship) {
    if (this.current && this.current !== ship) this.current.disableDeck();
    this.inCabin=false;
    this.current = ship;
    this.lastVessel = [...this.ships].find(([,s])=>s===ship)?.[0]??'';
    ship.anchored = true;
    this.ctl = { ...NO_CONTROL(), sail: ship.sailSet, anchor: true, reef: ship.reefed };
    // Your crew (and any hired for the voyage) come aboard with you.
    for (const c of this.crew) if (c.status === 'ashore') c.status = 'aboard';
    this.spawnCrewActors();
    if (ship.small) this.takeHelm();
    else {
      ship.place();
      ship.enableDeck();
      ship.clearView(false);
      if (!ship.onDeck(this.player.pos) && !ship.onPlank(this.player.pos, -0.5)) this.player.teleport(ship.toWorld(ship.spot(0.9, ship.def.helmZ + 0.4, 0.3)));
      this.hooks.toast(`Aboard ${the(ship.name)}. The wheel is at the stern.`);
    }
    this.lastPos.copy(ship.pos);
    this.voyageFrom.copy(ship.pos);
    this.voyageMetres=0;
    this.hooks.signal?.('sea-boarded');
    this.wavebroken = false;
    this.customsChecked = false;
    ship.perks = this.shipPerks();
    // A hired consort joins you off the quarter.
    if (this.consortHired && !this.consort && !ship.small) {
      const back = new THREE.Vector3(-Math.sin(ship.yaw), 0, -Math.cos(ship.yaw));
      const at = ship.pos.clone().addScaledVector(back, 50);
      this.consort = new Consort(this.scene, at, ship.yaw, 'HMS Steadfast');
      this.consortHired = false;
      this.hooks.toast('Your consort, the Steadfast, falls in astern.');
    }
  }
  private voyageFrom = new THREE.Vector3();
  private wakeAt = new WeakMap<Ship, number>();

  takeHelm() {
    const ship = this.current;
    if (!ship) return;
    this.letGo();
    this.atHelm = true;
    this.player.vehicle = this.helm;
    this.player.swimming = false;
    this.lashed = null;
    this.ctl = { ...NO_CONTROL(), sail: ship.sailSet, anchor: ship.anchored, reef: ship.reefed };
    this.player.lock = null;
    this.hooks.signal?.('sea-helm');
    this.placeHelm();
    this.cam.yaw = ship.yaw; this.cam.pitch = ship.small ? 0.3 : 0.22;
  }

  leaveHelm() {
    const ship = this.current;
    if (!ship || !this.atHelm) return;
    this.atHelm = false;
    this.player.vehicle = null;
    this.cam.extra = 0;
    this.cam.seafaring = false;
    if (ship.small) return;
    // Somebody takes the wheel from you and holds her on her course (or it's lashed, and she steers herself).
    this.ctl.rudder = 0; this.ctl.row = 0;
    ship.clearView(false);
    const mate = this.crew.find((c) => c.status === 'aboard');
    if (mate && !ship.anchored && Math.abs(ship.speed) > 0.8 && !this.autopilot && !this.mutiny) {
      this.lashed = ship.yaw;
      this.hooks.toast(`${mate.name} takes the wheel and holds her as she goes.`);
    }
    this.player.teleport(ship.toWorld(ship.spot(0.9, ship.def.helmZ + 0.4, 0.3)));
  }

  /** Go ashore (or onto a pier) at `land`; the ship stays where it is, at anchor. */
  leaveShip(land: THREE.Vector3, walked = false) {
    const ship = this.current;
    if (!ship) return;
    if (this.atHelm) { this.atHelm = false; this.player.vehicle = null; this.cam.extra = 0; this.cam.seafaring=false; }
    this.letGo();
    this.inCabin = false;
    this.cam.seafaring = false;
    ship.anchored = true;
    this.ctl = { ...NO_CONTROL(), anchor: true };
    this.lashed = null;
    this.endBoarding();
    if (this.consort) {
      this.consort.dispose();
      this.consort = null;
      this.hooks.toast('Your consort fires a gun in salute and makes for port.');
    }
    ship.windOverride = null;
    ship.lean = 0;
    this.skipper.left();
    this.current = null;
    // (A jetty's deck stands over the water: `land` carries its height.)
    if (!walked) this.player.teleport(land.clone().setY(Math.max(heightAt(land.x, land.z), land.y > SEA_LEVEL + 1.4 ? land.y : -99) + 0.4));
    // A voyage crew goes home; your own crew waits in port.
    this.crew = this.crew.filter((c) => c.hire !== 'voyage');
    for (const c of this.crew) if (c.status === 'aboard') c.status = 'ashore';
    this.clearCrewActors();
    this.syncRecord(ship);
    this.hooks.save();
  }

  /** Dock at a port: the ship takes a berth (or, tied up by hand, lies where she is) and you step onto the quay. */
  dock(port: Port, land?: THREE.Vector3, walked = false) {
    const ship = this.current;
    if (!ship) return;
    if (!land) {
      const [x, z, yaw] = this.freeBerth(port);
      ship.pos.set(x, 0, z);
      ship.yaw = yaw;
      ship.speed = 0;
      ship.place();
      ship.place();
      this.skipper.snug(ship);
    }
    const rec = this.records.find((r) => this.ships.get(r.id) === ship);
    if (rec) rec.port = port.id;
    this.voyages.dock(port.id,this.hooks.day());
    if(this.voyageMetres>80) this.addXp(10, 'docked');
    this.hooks.signal?.('sea-dock');
    if (!this.landfalls.has(port.id)) {
      this.landfalls.add(port.id);
      if (port.id !== 'portAurelle') {
        this.addXp(150, 'first landfall');
        this.hooks.toast(`First landfall at ${port.name}!`);
        events.emit('deed', { id: 'landfall:' + port.id, renown: 1, label: `First landfall at ${port.name}` });
      }
    }
    // The customs cutter on your heels catches you at the quay.
    if (this.customs && this.customs.state !== 'gone' && this.customs.ship.pos.distanceTo(ship.pos) < 300) this.inspect(ship);
    // The crew learn from every voyage.
    const sailed = this.voyageMetres;
    for (const c of this.crew) if (c.status === 'aboard' && c.hire === 'permanent') {
      if(sailed>80)crewXp(c, Math.round(15 + sailed / 40));
      // After a couple of voyages a crewman asks something of you.
      c.voyages = (c.voyages ?? 0) + (sailed > 300 ? 1 : 0);
      if (!c.wish && c.voyages >= 2) {
        c.wish = wishFor(c);
        this.hooks.toast(`${c.name} would like a word (in the captain's cabin, or ask Rigby).`);
      }
    }
    this.wishProgress('visit', port.id);
    if (this.mutiny) {
      this.mutiny = false;
      for (const c of this.crew) c.morale = Math.max(c.morale, 0.4);
      this.hooks.toast('In port the crew\'s anger cools. Shore leave and a hot meal.');
    }
    this.leaveShip(land ?? port.landing, walked);
    if (ship.owner === 'rental' && this.rental && (!land || this.byHireBerth(ship))) this.endRental(true);
  }

  /** Lying where Mira's lads can take a hired boat back. */
  private byHireBerth(ship: Ship) {
    return !!this.rental && ship.owner === 'rental' && Math.hypot(ship.pos.x - this.rental.x, ship.pos.z - this.rental.z) < 40;
  }
  /** What E does about the shore. In a small boat: throw a line, step ashore, or run her up a beach. */
  private shore(ship: Ship): { label: string; run: () => void } | null {
    const k = this.skipper, port = this.portAt(ship.pos);
    if (k.tie && !k.tie.fast) return null;
    if (!ship.small) return this.shipShore(ship, port);
    const lying = ship.anchored ? k.quayBy(ship, 3) : null;
    if (lying) {
      const c = Math.cos(ship.yaw), s = Math.sin(ship.yaw), mid = lying.ends[0].clone().add(lying.ends[1]).multiplyScalar(0.5);
      const land = new THREE.Vector3(mid.x + c * lying.side * 0.7, 0, mid.z - s * lying.side * 0.7);
      land.y = SEA_LEVEL + standAt(land.x, land.z);
      return { label: this.byHireBerth(ship) ? 'Step ashore and hand her back' : 'Step ashore', run: () => (port ? this.dock(port, land) : this.leaveShip(land)) };
    }
    if (k.canThrow(ship)) return { label: 'Throw a line ashore', run: () => { k.throwLine(ship, this.ctl); } };
    if (Math.abs(ship.speed) < 2) {
      const land = this.landingNear(ship, 4);
      if (land) return { label: 'Go ashore', run: () => this.leaveShip(land) };
    }
    return null;
  }

  /** What there is to do about the shore in a ship: lines, a berth, or the boat to a beach. */
  private shipShore(ship: Ship, port: Port | null): { label: string; run: () => void } | null {
    const k = this.skipper, slow = Math.abs(ship.speed) < 2.5;
    if (ship.boat.hull.moored && ship.boat.hull.lines.length) {
      const q = k.quayBy(ship, 6), end = q ? q.ends[0].clone().add(q.ends[1]).multiplyScalar(0.5) : null;
      if (end) { end.y = SEA_LEVEL + standAt(end.x, end.z); return { label: port ? `Dock at ${port.name}` : 'Go ashore', run: () => (port ? this.dock(port, end) : this.leaveShip(end)) }; }
    }
    if (k.canThrow(ship)) return { label: 'Throw the lines ashore', run: () => { if (k.throwLine(ship, this.ctl)) this.hooks.toast('Lines away! They warp her in.'); } };
    if (port && slow) return { label: `Dock at ${port.name}`, run: () => this.dock(port) };
    const land = Math.abs(ship.speed) < 2 ? this.landingNear(ship) : null;
    return land ? { label: 'Go ashore', run: () => this.leaveShip(land) } : null;
  }

  /** Ships lying near you have real decks: walk aboard yours by the plank, and ashore again. */
  private nearDeck(s: Ship) {
    if (s.small || s.sunk) return;
    const d = Math.hypot(s.pos.x - this.player.pos.x, s.pos.z - this.player.pos.z) - s.length * 0.5;
    if (d < 25) s.enableDeck(); else if (d > 45) s.disableDeck();
    if (d < 45) this.skipper.bridge(s); else s.gangplank(1, null);
  }
  private stepAboard() {
    const P = this.player;
    if (this.inCabin || P.dead || P.mounted) return;
    if (!this.current) {
      if (P.vehicle || P.swimming || P.flying || !P.grounded) return;
      for (const s of this.ships.values()) if (!s.small && !s.sunk && s.hasDeck && (s.onDeck(P.pos) || s.onPlank(P.pos))) return this.board(s);
      return;
    }
    const s = this.current;
    if (s.small || this.atHelm || this.tied) return;
    if (s.hasDeck && !P.swimming && s.below(P.pos)) return P.teleport(s.toWorld(((q) => s.spot(q.x, q.z, 0.3))(s.toLocal(P.pos))));
    // Down the plank and onto the stones: that's landfall.
    if (s.boat.hull.moored && P.grounded && !P.swimming && !this.boarding && !s.onDeck(P.pos) && !s.onPlank(P.pos, -0.3)) {
      const l = s.toLocal(P.pos), y = standAt(P.pos.x, P.pos.z);
      if (Math.abs(l.x) > s.beam * 0.5 + 0.6 && Math.abs(P.pos.y - SEA_LEVEL - y) < 0.35) { const port = this.portAt(s.pos); if (port) this.dock(port, P.pos.clone(), true); else this.leaveShip(P.pos.clone(), true); }
    }
  }

  // ---- a hand on the ropes --------------------------------------------------------------------------------

  /** hauling at one of the pinrails: W sets sail, S takes it in */
  private station: { i: number; beat: number; pull: number; v: { pos: THREE.Vector3; yaw: number; speed: number; stand: boolean; grip: Grip } } | null = null;
  private pinSide(ship: Ship, i: number) { const p = ship.boat.plan!, q = p.pins[i], m = p.masts.reduce((a, b) => (Math.abs(b.z - q[2]) < Math.abs(a.z - q[2]) ? b : a)); return Math.sign(q[2] - m.z) || 1; }
  private nearPin() {
    const s = this.current; if (!s?.boat.plan || this.atHelm || this.tied) return -1;
    const l = s.toLocal(this.player.pos); let best = -1, bd = 1.7;
    s.boat.plan.pins.forEach(([x, y, z], i) => { const d = Math.hypot(l.x - x, l.z - z) + Math.abs(l.y - y) * 0.5; if (d < bd) { bd = d; best = i; } });
    return best;
  }
  private takeRope(i: number) {
    this.station = { i, beat: 0, pull: 0, v: { pos: new THREE.Vector3(), yaw: 0, speed: 0, stand: true, grip: { hands: [new THREE.Vector3(), new THREE.Vector3()], bend: 0.1 } } };
    this.player.vehicle = this.station.v; this.player.lock = null;
    if (this.current) this.atStation(this.current);
    this.hooks.toast(`On the ropes: ${this.key('forward')} hauls sail up, ${this.key('back')} takes it in, ${this.key('seaReef')} reefs, ${this.key('interact')} lets go.`);
  }
  /** your hands are full: on a rope, or at some job about the deck */
  private get tied() { return !!this.station || !!this.labour; }
  private letGo() { if (!this.tied) return; this.station = null; this.labour?.dispose(); this.labour = null; this.cam.zoom = 0; this.battery.hide(); this.skipper.guns.on = false; if (!this.atHelm) this.player.vehicle = null; const s = this.current; if (s && !s.small) this.player.teleport(this.player.pos.clone()); }
  private workStation(dt: number, ship: Ship) {
    const st = this.station!, inp = this.input, c = this.ctl;
    if (ship.sunk || this.autopilot?.ship === ship || inp.held('left') || inp.held('right') || inp.wasPressed('jump')) return this.letGo();
    const pull = inp.uiMode ? 0 : (inp.held('forward') ? 1 : 0) - (inp.held('back') ? 1 : 0);
    if (!inp.uiMode && inp.wasPressed('seaReef')) { c.reef = !c.reef; this.hooks.toast(c.reef ? 'Reefed down.' : 'Reefs shaken out.'); }
    if (pull > 0) c.sail = Math.min(1, c.sail + dt * 0.3); else if (pull < 0) c.sail = Math.max(0, c.sail - dt * 0.4);
    st.pull += (pull - st.pull) * Math.min(1, dt * 6); st.beat += dt * 4.2 * Math.abs(st.pull);
  }
  // ---- damage control, and the guns ------------------------------------------------------------------------

  private labour: Labour | null = null;
  private choreHere: Chore | null = null;
  private laying = false; private refused = 0; private firedT = 0;
  /** is somebody out there spoiling for a fight? */
  get fighting() { const s = this.current; return !!s && this.pirates.some((p) => !p.ship.sunk && p.state !== 'flee' && p.ship.pos.distanceToSquared(s.pos) < 350 * 350); }
  private static mastName(ship: Ship, i: number) { const n = ship.boat.plan!.masts.length; return n === 1 ? 'mast' : i === 0 ? 'foremast' : i === 1 ? 'mainmast' : 'mizzen'; }
  private choreName(c: Chore) {
    const s = this.current!;
    if (c.kind === 'patch') return `Plug the leak in the ${SECTION_NAMES[s.sectionOf(new THREE.Vector3(0, 0, c.hole.z))]} (${c.hole.side > 0 ? 'left' : 'right'} side)`;
    if (c.kind === 'cut') return `Cut away the ${Sailing.mastName(s, c.mast)}`;
    if (c.kind === 'jury') return `Rig a spare spar on the ${Sailing.mastName(s, c.mast)}'s stump`;
    if (c.kind === 'pump') return `Man the pumps (${Math.round(s.water * 100)}% water in the hold)`;
    return s.fit.guns === 1 ? 'Man the swivel gun' : 'Man this gun';
  }
  private takeUp(c: Chore) {
    const s = this.current; if (!s) return;
    this.letGo(); this.labour = new Labour(this.scene, s, c); this.laying = false;
    this.player.vehicle = this.labour.stand(); this.player.lock = null;
    if (c.kind === 'gun') { this.cam.yaw = s.yaw - (c.side * Math.PI) / 2; this.cam.pitch = 0.08; this.hooks.toast(`At the gun: hold ${this.key('attack')} to lay it, let go to fire. ${this.key('left')}/${this.key('right')} next gun, ${this.key('interact')} leaves it.`); }
    else if (c.kind === 'pump') this.hooks.toast(`Heave! ${this.key('interact')} to leave off.`);
  }
  private workChore(dt: number, ship: Ship) {
    const l = this.labour!, inp = this.input, c = l.c;
    if (ship.sunk || ship !== l.ship || this.player.dead) return this.letGo();
    if (!inp.uiMode && (inp.wasPressed('jump') || inp.wasPressed('back') || inp.wasPressed('forward') || (c.kind !== 'gun' && (inp.wasPressed('left') || inp.wasPressed('right'))))) return this.letGo();
    if (c.kind === 'gun') {
      const n = ship.stats.guns, on = inp.uiMode ? 0 : (inp.wasPressed('right') ? 1 : 0) - (inp.wasPressed('left') ? 1 : 0);
      // (Guns count from the stern forward, whichever way you're facing.)
      if (on && n > 1) l.c = { ...c, k: (c.k + (c.side > 0 ? -on : on) * this.gunStep(ship, c.side) + n) % n };
      return this.serveGuns(dt, ship, l.c as { side: -1 | 1; k: number });
    }
    const { done, blow } = l.work(dt);
    if (blow) { this.noise(blow, l.v.grip.hands[1], 1); if (blow === 'axe') this.cam.shake(0.05); }
    if (done) { if (c.kind === 'pump') this.hooks.toast('The pumps suck dry. She\'s sound.'); this.addXp(c.kind === 'pump' ? 2 : 8); this.letGo(); }
  }
  /** +1 if gun numbers go up toward the bow. */
  private gunStep(ship: Ship, side: -1 | 1) { return ship.gunLocal(side, ship.stats.guns - 1).z >= ship.gunLocal(side, 0).z ? 1 : -1; }

  /** Everything worth pointing a gun at. */
  private marks(ship: Ship): Mark[] {
    const out: Mark[] = [], beast = (p: { pos: THREE.Vector3; vel?: THREE.Vector3 }, name: string, half: number) => out.push({ pos: p.pos, vel: p.vel, name, half, hull: 1.2, top: 3 });
    for (const p of this.pirates) if (!p.ship.sunk) out.push({ pos: p.ship.pos, vel: new THREE.Vector3(Math.sin(p.ship.yaw) * p.ship.speed, 0, Math.cos(p.ship.yaw) * p.ship.speed), name: p.ship.name, half: p.ship.length * 0.5, hull: p.ship.def.deckY + 0.5, top: p.ship.def.deckY + 3 + p.ship.length * 0.2, ship: p.ship });
    if (this.serpent?.alive) beast(this.serpent, 'Sea serpent', 5);
    if (this.beast) for (const p of this.beast.parts()) if (p.alive) beast(p, BEAST_NAMES[this.beast.id] ?? 'Sea beast', 4);
    for (const s of this.sharks) if (s.alive && s.pos.distanceToSquared(ship.pos) < 60 * 60) beast(s, 'Shark', 2);
    if (this.event) for (const p of this.event.parts) if (p.alive) beast(p, 'Sea target', 3);
    if (this.event instanceof Shoal && this.event.fish?.alive) beast(this.event.fish, 'Great fish', 2);
    return out;
  }
  /** Lay the guns where you're looking, and fire them when you let go: a whole side from the wheel, or the one you're standing at. */
  private serveGuns(dt: number, ship: Ship, one: { side: -1 | 1; k: number } | null) {
    const inp = this.input, eff = crewEffects(this.crew, ship.thrown), swivels = ship.fit.guns === 1, now = seaRuntime.time;
    if (!ship.stats.guns) return;
    if (!inp.uiMode && inp.wasPressed('seaShot') && !swivels) {
      // The shot in the guns (round always; chain and grape, and fire pots, are learned).
      const kinds = this.shotKinds();
      this.shot = kinds[(kinds.indexOf(this.shot) + 1) % kinds.length];
      this.hooks.toast(`${SHOT_NAMES[this.shot]} in the guns.`);
    }
    if (swivels || !this.shotKinds().includes(this.shot)) this.shot = 'ball';
    const shot: ShotKind = swivels ? 'swivel' : this.shot, only = one?.k ?? null, a = this.battery.lay(dt, ship, this.cam.camera, shot, this.marks(ship), this.assisted, only);
    if (one && a.side !== one.side) a.bears = false;
    const side = (one?.side ?? a.side) as -1 | 0 | 1, ready = side ? this.battery.ready(ship, side, one ? 0 : this.reload[side], only) : [];
    // Hold to lay them carefully, let go to fire; a tap does both.
    const down = !inp.uiMode && inp.held('attack'), tap = !inp.uiMode && inp.wasPressed('attack'), fire = (this.laying && !down && !inp.uiMode) || (tap && !down);
    this.laying = down && (this.laying || tap); this.firedT = Math.max(0, this.firedT - dt); this.refused = Math.max(0, this.refused - dt);
    const quarry = !!a.mark || this.fighting; this.battery.show(dt, ship, shot, a.bears && (this.laying || this.firedT > 0 || quarry), ready, this.assisted, only);
    this.cam.zoom = this.laying && a.bears ? (one ? 20 : 18) : 0;
    const eye = this.skipper.guns; eye.on = !one && !!a.side && (this.laying || (eye.on && this.firedT > 1.9)); if (eye.on) { const m = gunMid(ship, a.side as -1 | 1); eye.side = a.side as -1 | 1; eye.y = ship.def.deckY; eye.z = m.z; }
    if (!fire) return;
    if (!side || !a.bears || !ready.length) { if (this.refused <= 0) { this.refused = 2.5; this.hooks.toast(!side || !a.bears ? 'The guns won\'t bear. Look out over her side, or turn her.' : 'Still loading!'); } return; }
    // Thunder Broadside: every ninety seconds, every gun as one.
    const thunder = !one && !swivels && this.perks.thunder && now - this.thunderAt > 90;
    if (thunder) { this.thunderAt = now; this.hooks.toast('Thunder broadside!'); }
    const wait = (swivels ? 2.4 : Gunnery.reload(ship, one ? Math.max(eff.gunner, 1) : eff.gunner) * (one ? 0.75 : 1)) * this.perks.reload * (1 - GEAR.cannonReload), n = ready.length;
    // (The barrels point where they point: each goes off along its own, as she rolls.)
    this.gunnery.broadside(ship, side, 0, undefined, undefined, { shot, dmg: this.perks.ballDmg * (thunder ? 2 : 1) * (swivels ? 0.68 : 1), spread: this.perks.spread * (thunder ? 0.3 : 1) * (one ? 0.6 : 1), lay: () => this.battery.dir(ship, side), guns: ready, wait });
    if (one) this.battery.wait[side][one.k] = wait; else this.reload[side] = wait;
    this.firedT = 3.5; eye.on = !one; this.hooks.shake(thunder ? 0.7 : Math.min(0.45, 0.12 + n * 0.05));
  }
  private noise(e: string, at: THREE.Vector3, k: number) { this.skipper.sound.play(e, k / (1 + at.distanceTo(this.cam.camera.position) / (e === 'gun' ? 90 : 28))); }

  /** Something gave way, or was made good. */
  private wounded(ship: Ship, e: WoundEvent, at: THREE.Vector3, i: number) {
    const mine = ship === this.current, near = at.distanceTo(this.player.pos) < 260, mast = e === 'holed' || e === 'patched' ? '' : Sailing.mastName(ship, i);
    if (!near) return;
    const chips = (n: number, up: number) => this.fx.alpha.spawn({ pos: at, vel: new THREE.Vector3(0, up, 0), spread: 5, count: n, life: [0.7, 1.9], size: [0.24, 0.08], color: 0xc99a62, color2: 0x6a4a2a, alpha: 1, gravity: 9 });
    if (e === 'holed') { const h = ship.wounds!.holes[i]; if (mine && h && h.y < 0.25 && h.cost > ship.stats.hull * 0.04 && seaRuntime.time - this.holedSaid > 12) { this.holedSaid = seaRuntime.time; this.hooks.toast(`Holed at the waterline, ${h.side > 0 ? 'left' : 'right'} side! She\'s taking water.`); } return; }
    if (e === 'patched') { this.noise('hammer', at, 1); return; }
    if (e === 'creak') { this.noise('crack', at, 0.45); chips(10, 1); if (mine) this.hooks.toast(`The ${mast} is badly wounded. Ease the sail, or she\'ll lose it.`); return; }
    if (e === 'falls') { this.noise('crack', at, 1); chips(50, 3); if (mine) { this.hooks.shake(0.6); this.hooks.toast(`The ${mast} is going! Stand clear!`); } else if (this.pirates.some((p) => p.ship === ship)) { this.hooks.toast(`Down comes ${the(ship.name)}\'s ${mast}!`); this.addXp(20); this.cheer(0.03); this.cheerT = 3; } return; }
    if (e === 'over') {
      this.noise('crash', at, 1); if (mine) { this.hooks.shake(0.9); this.hooks.toast(`The ${mast} is over the side and dragging. Cut it away!`); }
      const p = at.clone().setY(SEA_LEVEL + 0.3), out = new THREE.Vector3(Math.cos(ship.yaw), 0, -Math.sin(ship.yaw)).multiplyScalar(ship.wounds!.masts[i].side);
      for (let k = 1; k < 5; k++) this.fx.alpha.spawn({ pos: p.clone().addScaledVector(out, k * ship.length * 0.12), vel: new THREE.Vector3(0, 7, 0), spread: 4, count: 26, life: [0.7, 1.8], size: [0.55, 0.2], color: 0xffffff, color2: 0xd8eef4, alpha: 0.85, gravity: 10, jitter: 1 });
      return;
    }
    if (e === 'cut') { this.noise('crash', at, 0.4); if (mine) this.hooks.toast(`The ${mast} is away. She swims free of it.`); return; }
    if (mine) this.hooks.toast('A scrap of sail on a spare spar. It\'ll get you home.');
  }
  private holedSaid = -99;

  private atStation(ship: Ship) {
    const st = this.station!, [x, y, z] = ship.boat.plan!.pins[st.i], e = this.pinSide(ship, st.i), w = Math.sin(st.beat), g = st.v.grip;
    ship.toWorld(st.v.pos.set(x, y + 0.02, z + e * 0.52), st.v.pos); st.v.yaw = ship.yaw + (e > 0 ? Math.PI : 0); st.v.speed = ship.speed;
    ship.toWorld(g.hands[0].set(x, y + 1.34 + w * 0.32, z + e * 0.14), g.hands[0]); ship.toWorld(g.hands[1].set(x, y + 1.34 - w * 0.32, z + e * 0.14), g.hands[1]);
    g.bend = 0.1 + Math.abs(st.pull) * (0.1 + 0.12 * Math.abs(w));
  }

  /** The nearest dry land (or pier) within reach of the ship's side. */
  private landingNear(ship: Ship, reach = 14) {
    for (const r of [ship.beam / 2 + 2, ship.beam / 2 + 5, ship.beam / 2 + 9, ship.beam / 2 + 14]) {
      if (r > ship.beam / 2 + reach) break;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const x = ship.pos.x + Math.cos(a) * r, z = ship.pos.z + Math.sin(a) * r;
        const surf = waterSurfaceAt(x, z);
        if (surf === null || heightAt(x, z) > surf + 0.15) return new THREE.Vector3(x, 0, z);
      }
    }
    return null;
  }

  private portAt(p: THREE.Vector3) {
    return PORTS.find((port) => Math.hypot(p.x - port.zone.x, p.z - port.zone.z) < port.r) ?? null;
  }

  private placeHelm(dt = 0) {
    const ship = this.current!;
    this.cam.chasing = true;
    if (ship.small) {
      this.skipper.sit(dt, ship, this.helm);
      this.cam.seafaring = true;
      this.cam.motion = this.settings.cameraMotion;
      this.skipper.view(ship, this.settings.cameraMotion);
      return;
    }
    this.skipper.steer(ship, this.helm);
    ship.clearView(true);
    this.cam.seafaring = true;
    this.cam.motion = this.settings.cameraMotion;
    this.skipper.view(ship, this.settings.cameraMotion);
    // With guns run out and something out there, the view stays where you've laid it.
    const near = (at: THREE.Vector3) => at.distanceToSquared(ship.pos) < 350 * 350;
    if ((ship.stats.guns || ship.stats.harpoon) && (this.pirates.some((p) => !p.ship.sunk && p.state !== 'flee' && near(p.ship.pos)) || (this.serpent && near(this.serpent.pos)) || (this.beast && near(this.beast.pos)))) this.cam.chase.moving = 0;
  }

  // ---- the crew aboard ------------------------------------------------------------------------

  private spawnCrewActors() {
    this.clearCrewActors();
    const ship = this.current;
    if (!ship || ship.small) return;
    this.hands = new Hands(this.scene, ship, this.crew.filter((c) => c.status === 'aboard'));
  }
  private clearCrewActors() {
    this.hands?.dispose();
    this.hands = null;
  }
  /** What your people should be seeing to. */
  private workTheShip(dt: number, ship: Ship) {
    if (!this.hands) return;
    Hands.see(this.cam.camera.position);
    const s = ship, loading: (-1 | 1)[] = [], under = !s.anchored && (s.sailSet > 0.05 || Math.abs(s.speed) > 0.6);
    for (const k of [-1, 1] as const) if (s.stats.guns && this.reload[k] > 0.6) loading.push(k);
    const tie = this.skipper.tie;
    this.hands.update(dt, { steer: under && !this.atHelm, loading, fighting: this.fighting, skill: 1 + crewEffects(this.crew, s.thrown).repair, storm: s.stormExposure, cheering: this.cheerT > 0, lines: tie && !tie.fast ? tie.side : 0 });
    this.cheerT = Math.max(0, this.cheerT - dt);
  }
  private cheerT = 0;

  // ---- interactables ------------------------------------------------------------------------

  private buildInteractables() {
    const self = this;
    const p = this.player;
    const nearShip = () => {
      // A ship you can board: yours or your rental, close by, and you're not aboard.
      if (self.current) return null;
      let best: Ship | null = null, bd = Infinity;
      for (const s of self.ships.values()) {
        if (s.sunk) continue;
        const d = Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) - s.length * 0.5;
        if (d < 6 && d < bd) (bd = d), (best = s);
      }
      return best;
    };
    const boardPos = new THREE.Vector3(0, -999, 0);
    const helmPos = new THREE.Vector3(0, -999, 0);
    const ashorePos = new THREE.Vector3(0, -999, 0);
    const pinPos = new THREE.Vector3(0, -999, 0), capstanPos = new THREE.Vector3(0, -999, 0);
    const wreckPos = new THREE.Vector3(0, -999, 0);
    const lootPos = new THREE.Vector3(0, -999, 0);
    const plunderPos = new THREE.Vector3(0, -999, 0);
    const rescuePos = new THREE.Vector3(0, -999, 0);
    const boardEnemyPos = new THREE.Vector3(0, -999, 0);
    const returnPos = new THREE.Vector3(0, -999, 0);
    const firePos = new THREE.Vector3(0, -999, 0);
    this.interactables.push(
      {
        pos: boardPos, radius: 7,
        label: () => { const s = nearShip(); return s ? (s.capsized ? `Right ${the(s.name)}` : `Board ${the(s.name)}`) : ''; },
        enabled: () => !!nearShip(),
        action: () => {
          const s = nearShip();
          if (!s) return;
          if (s.capsized) {
            s.capsized = false;
            s.water = Math.max(0, s.water - 0.4);
            this.hooks.toast('You haul her upright. Water sloshes in the bilge.');
          }
          self.board(s);
        },
      },
      {
        pos: helmPos, radius: 2.4,
        label: () => (self.atHelm ? 'Leave the helm' : self.current && !self.atHelm ? 'Take the helm' : ''),
        enabled: () => !!self.current && !self.inCabin && (self.atHelm ? !self.laying && !self.current.small && !(Math.abs(self.current.speed) < 3 && !self.current.boat.hull.moored && self.shore(self.current)) : !self.tied),
        action: () => (self.atHelm ? self.leaveHelm() : self.takeHelm()),
      },
      {
        pos: ashorePos, radius: 30,
        label: () => {
          const s = self.current;
          if (!s) return '';
          return self.shore(s)?.label ?? '';
        },
        enabled: () => {
          const s = self.current;
          return !!s && !self.inCabin && !self.tied && (self.atHelm || !s.small) && Math.abs(s.speed) < 3 && !!self.shore(s);
        },
        action: () => { const s = self.current; if (s) self.shore(s)?.run(); },
      },
      {
        pos: pinPos, radius: 1.8,
        label: () => (self.station ? 'Let go the rope' : self.nearPin() >= 0 ? (self.ctl.sail < 0.05 ? 'Haul on the halyards (set sail)' : 'Take hold of the sail ropes') : ''),
        enabled: () => !!self.current && !self.inCabin && !self.autopilot && (!!self.station || self.nearPin() >= 0),
        action: () => { if (self.station) self.letGo(); else { const i = self.nearPin(); if (i >= 0) self.takeRope(i); } },
      },
      {
        pos: capstanPos, radius: 2.3,
        label: () => { const s = self.current; return s?.boat.plan?.capstan ? (self.ctl.anchor ? (s.boat.hull.moored ? 'Cast off' : 'Man the capstan (weigh anchor)') : 'Let go the anchor') : ''; },
        enabled: () => { const s = self.current; return !!s?.boat.plan?.capstan && !self.atHelm && !self.inCabin && !self.tied && !self.autopilot; },
        action: () => {
          const s = self.current; if (!s) return;
          if (self.ctl.anchor && s.boat.hull.moored) { self.skipper.castOff(s, self.ctl); self.hooks.toast('Lines in. She\'s adrift: get sail on her.'); return; }
          self.ctl.anchor = !self.ctl.anchor; if (self.ctl.anchor) self.ctl.sail = 0;
          self.hooks.toast(self.ctl.anchor ? 'Let go! The cable runs out with a roar.' : 'Heave round! The cable comes home link by link.');
        },
      },
      {
        pos: wreckPos, radius: 7,
        label: () => { const w = self.nearWreck(); return w ? `Search the wreck of ${the(w.name)}` : ''; },
        enabled: () => !!self.nearWreck(),
        action: () => {
          const w = self.nearWreck();
          if (!w) return;
          w.searched = true;
          if (w.gold) self.hooks.addGold(w.gold);
          for (const [id, n] of w.items) self.hooks.give(id, n);
          self.hooks.toast(`In the drowned hold of ${the(w.name)}: ${w.gold} gold${w.items.length ? ' and more' : ''}.`);
          self.hooks.save();
        },
      },
      {
        pos: lootPos, radius: 9,
        label: () => (self.nearLoot() ? 'Haul in the floating cargo' : ''),
        enabled: () => !!self.nearLoot(),
        action: () => {
          const l = self.nearLoot();
          if (!l) return;
          self.hooks.addGold(l.gold);
          for (const [id, n] of l.items) self.hooks.give(id, n);
          self.scene.remove(l.mesh);
          self.loot = self.loot.filter((x) => x !== l);
          self.hooks.toast(`Hauled aboard: ${l.gold} gold of salvage.`);
        },
      },
      {
        pos: plunderPos, radius: 18,
        label: () => (self.plunderBy ? `Decide the fate of ${the(self.plunderBy.ship.name)}` : ''),
        enabled: () => !!self.plunderBy,
        action: () => { if (self.plunderBy) self.parley(self.plunderBy); },
      },
      {
        pos: boardEnemyPos, radius: 16,
        label: () => { const pr = self.boardable(); return pr ? `Grapple and board ${the(pr.ship.name)}!` : ''; },
        enabled: () => !!self.boardable(),
        action: () => { const pr = self.boardable(); if (pr) self.boardEnemy(pr); },
      },
      {
        pos: returnPos, radius: 6,
        label: () => (self.boarding && self.current && !self.current.onDeck(self.player.pos) && self.boarding.ship.onDeck(self.player.pos) ? `Back aboard ${the(self.current.name)}` : ''),
        enabled: () => !!self.boarding && !!self.current && self.boarding.ship.onDeck(self.player.pos),
        action: () => { const c = self.current; if (c) self.player.teleport(c.toWorld(c.spot(0.5, 0, 0.3))); },
      },
      {
        pos: firePos, radius: 30,
        label: () => (self.current && self.current.fire > 0 && self.current.onDeck(self.player.pos) ? 'Fight the fire!' : ''),
        enabled: () => !!self.current && self.current.fire > 0 && self.current.onDeck(self.player.pos),
        action: () => {
          const c = self.current;
          if (!c) return;
          c.fire = Math.max(0, c.fire - 0.3);
          self.fx.alpha.spawn({ pos: self.player.pos.clone().setY(self.player.pos.y + 1), spread: 1.5, count: 12, life: [0.6, 1.2], size: [0.4, 1.2], color: 0xd8d4cc, alpha: 0.6, upBias: 0.4 });
          self.hooks.toast(c.fire > 0 ? 'A bucket on the flames: keep at it!' : 'The fire\'s out.');
        },
      },
      {
        pos: rescuePos, radius: 5,
        label: () => (self.player.swimming && self.current === null && self.lastShipNear() ? 'Climb aboard' : ''),
        enabled: () => self.player.swimming && !!self.lastShipNear(),
        action: () => {
          const s = self.lastShipNear();
          if (s) self.board(s);
        },
      },
    );
    // (Positions follow the player and the ships each step.)
    this.updateInteractables = () => {
      const s = nearShip();
      boardPos.copy(s ? p.pos : new THREE.Vector3(0, -999, 0));
      const c = self.current;
      if (c) {
        helmPos.copy(self.atHelm ? p.pos : c.toWorld(c.spot(0, c.def.helmZ)));
        // At the wheel you call it; on deck, it's at the gate in her side.
        ashorePos.copy(self.atHelm || c.small ? p.pos : c.toWorld(new THREE.Vector3(c.toLocal(p.pos).x > 0 ? c.beam * 0.36 : -c.beam * 0.36, c.def.deckY, c.boat.plan!.gate)));
        const pin = self.nearPin(), cap = c.boat.plan?.capstan;
        pinPos.copy(self.station ? p.pos : pin >= 0 ? c.toWorld(new THREE.Vector3(...c.boat.plan!.pins[pin])) : new THREE.Vector3(0, -999, 0));
        if (cap) c.toWorld(capstanPos.set(...cap), capstanPos); else capstanPos.set(0, -999, 0);
      } else {
        pinPos.set(0, -999, 0); capstanPos.set(0, -999, 0);
        helmPos.set(0, -999, 0);
        ashorePos.set(0, -999, 0);
      }
      wreckPos.copy(self.nearWreck() ? p.pos : new THREE.Vector3(0, -999, 0));
      lootPos.copy(self.nearLoot() ? p.pos : new THREE.Vector3(0, -999, 0));
      plunderPos.copy(self.plunderBy ? p.pos : new THREE.Vector3(0, -999, 0));
      rescuePos.copy(self.player.swimming && self.lastShipNear() ? p.pos : new THREE.Vector3(0, -999, 0));
      boardEnemyPos.copy(self.boardable() ? p.pos : new THREE.Vector3(0, -999, 0));
      returnPos.copy(self.boarding ? p.pos : new THREE.Vector3(0, -999, 0));
      firePos.copy(self.current && self.current.fire > 0 ? p.pos : new THREE.Vector3(0, -999, 0));
    };
  }
  private updateInteractables = () => {};

  private nearWreck() {
    if (!this.player.underwater) return null;
    return this.wrecks.find((w) => !w.searched && Math.hypot(this.player.pos.x - w.x, this.player.pos.z - w.z) < 9) ?? null;
  }
  private nearLoot() {
    const c = this.current;
    const at = c ? c.pos : this.player.pos;
    return this.loot.find((l) => Math.hypot(at.x - l.pos.x, at.z - l.pos.z) < (c ? c.length * 0.5 + 8 : 4)) ?? null;
  }
  private lastShipNear() {
    for (const s of this.ships.values()) {
      if (s.sunk || s.capsized) continue;
      if (Math.hypot(this.player.pos.x - s.pos.x, this.player.pos.z - s.pos.z) < s.length * 0.5 + 3) return s;
    }
    return null;
  }

  // ---- every simulation step ----------------------------------------------------------------

  /** Before the player moves: ships sail, decks carry what stands on them, threats act. */
  preStep(dt: number) {
    seaRuntime.time += dt;
    for(const s of this.sinkingShips){s.update(dt,NO_CONTROL(),{skill:0,assisted:true});if(s.sinkT>15){s.dispose();this.sinkingShips.delete(s);}}
    if(this.inCabin)return;
    if(this.input.wasPressed('seaOrders') && !this.input.uiMode) this.openOrders();
    this.stores.update(this.hooks.hours(),this.crew,!!this.current);
    this.voyages.update(dt,this.current,!!this.hooks.wants?.('sea-course'));
    if(this.voyages.state.training===3 && this.hooks.wants?.('sea-course'))this.hooks.signal?.('sea-course');
    this.stepAboard();
    const ship = this.current;
    const eff = crewEffects(this.crew, ship ? ship.thrown : 0);
    Craft.eye.copy(ship?.pos ?? this.player.pos);
    const pk = this.perks;
    // The Diver's craft, and floating wreckage to cling to.
    this.player.breathTime = 25 * pk.breath;
    this.player.swimSpeedMul = pk.swimSpeed;
    this.player.swimStaminaMul = pk.swimStamina;
    this.player.armourDrag = !pk.weighted;
    this.player.tideChild = pk.childOfTide;
    this.player.buoyed = this.player.swimming && this.loot.some((l) => Math.hypot(l.pos.x - this.player.pos.x, l.pos.z - this.player.pos.z) < 3);
    // The spyglass: hold B to look far.
    const glass = this.aboard && !this.input.uiMode && this.input.held('seaSpyglass');
    if (glass !== this.spyglass) {
      this.spyglass = glass;
      if (glass) {
        this.fovWas = this.cam.fovBase; this.pitchWas = this.cam.pitch;
        this.cam.fovBase = 16; this.cam.pitch = 0; // (up it comes, level with the horizon)
      } else { this.cam.fovBase = this.fovWas; this.cam.pitch = this.pitchWas; }
      this.cam.steady = glass;
    }
    // (You hold it clear of your own rigging: nothing of the ship you're on gets between.)
    const k = this.cam.camera, near = glass && ship && k.fov < 40 ? k.position.distanceTo(ship.pos) + ship.length * 0.75 : 0.08;
    if (Math.abs(k.near - near) > 0.05) { k.near = near; k.updateProjectionMatrix(); }
    this.watch(dt, ship, eff);
    this.windCd = Math.max(0, this.windCd - dt);
    this.reload[-1]=Math.max(0,this.reload[-1]-dt);this.reload[1]=Math.max(0,this.reload[1]-dt);this.harpoonT=Math.max(0,this.harpoonT-dt);this.swivelT=Math.max(0,this.swivelT-dt);this.battery.rest(dt);
    this.pressCd = Math.max(0, this.pressCd - dt);
    // The markets settle back, hour by hour.
    const hourNow = Math.floor(this.hooks.hours());
    if (hourNow !== this.supplyHour) {
      if (this.supplyHour >= 0) recoverSupply(this.supply, hourNow - this.supplyHour);
      this.supplyHour = hourNow;
    }
    this.updateCustoms(dt, ship);
    this.updateSlipway();
    this.regatta.update(dt);
    this.updateEvent(dt, ship);
    // Lit lighthouses shine at night.
    const night = this.hooks.hours() % 24;
    const dark = night > 19 || night < 6;
    for (const [id, l] of this.lighthouses) if (this.lit.has(id)) (l.glow.material as THREE.SpriteMaterial).opacity = dark ? 0.9 : 0.25;
    // Ships nobody sails ride at anchor (only the near ones need updating).
    for (const s of this.ships.values()) {
      if (s === ship) continue;
      s.tended = false; s.crew = 0;
      if (Math.hypot(s.pos.x - this.player.pos.x, s.pos.z - this.player.pos.z) < 700) {
        s.update(dt, { ...NO_CONTROL(), anchor: true }, { skill: 0, assisted: true });
        this.skipper.berthed(s);
        this.nearDeck(s);
      }
    }
    if (this.handedBack) {
      const s = this.handedBack;
      if (Math.hypot(s.pos.x - this.player.pos.x, s.pos.z - this.player.pos.z) > 160) { s.dispose(); this.handedBack = null; }
      else { s.update(dt, { ...NO_CONTROL(), anchor: true }, { skill: 0, assisted: true }); this.skipper.berthed(s); }
    }
    // Everything under way near you leaves its mark on the water.
    const eye = ship?.pos ?? this.player.pos;
    for (const o of [...this.pirates.map((q) => q.ship), ...this.company.traffic.near.map((q) => q.ship!), this.consort?.ship, this.regatta.race?.rival]) {
      if (o && Math.hypot(o.pos.x - eye.x, o.pos.z - eye.z) < 45) this.wakeAt.set(o, Skipper.mark(o, (this.wakeAt.get(o) ?? 0) + Math.abs(o.speed) * dt));
    }
    WAKES.update(dt, eye.x, eye.z);
    if (ship) {
      ship.perks = this.shipPerks();
      for (let k = 0; k < 3; k++) this.plugT[k] = Math.max(0, this.plugT[k] - dt);
      this.crewMood(ship);
      if (this.atHelm && !this.input.uiMode) this.readHelm(dt, ship);
      else if(this.atHelm){this.ctl.rudder=0;this.laying=false;}
      else if (this.autopilot?.ship === ship) this.steerCharter(dt, ship);
      else if (this.lashed !== null) {
        // The lashed wheel: she holds the heading you left her on.
        const err = Math.atan2(Math.sin(ship.yaw - this.lashed), Math.cos(ship.yaw - this.lashed));
        this.ctl.rudder = Math.max(-1, Math.min(1, err * 3));
      }
      if (!this.atHelm || this.input.uiMode) ship.lean = 0;
      ship.pumping = 0; ship.tended = eff.hands < 1 || !!this.hands?.here;
      if (this.station) this.workStation(dt, ship);
      if (this.labour) this.workChore(dt, ship);
      if (!this.atHelm && !this.labour) { this.battery.hide(); this.skipper.guns.on = false; this.laying = false; this.cam.zoom = 0; }
      if (this.windT > 0) {
        this.windT -= dt;
        if (this.windT <= 0) {
          ship.windOverride = null;
          this.hooks.toast('The called wind dies away.');
        }
      }
      if (pk.mend && !ship.sunk) {
        ship.sailHp = Math.min(ship.stats.sails, ship.sailHp + ship.stats.sails * 0.004 * dt);
        for (let i = 0; i < 3; i++) ship.sections[i] = Math.min(ship.stats.hull, ship.sections[i] + ship.stats.hull * 0.0015 * dt);
      }
      ship.crew = this.mutiny ? 0 : eff.hands + (this.atHelm ? 0 : 1) + (this.station ? 1 : 0);
      if (eff.sailing > 1) ship.perks.sailDrive *= eff.sailing ** 2; // a good bosun gets more out of her canvas
      const skill = Math.min(1, this.skill + eff.seaSense);
      ship.update(dt, this.ctl, { skill, assisted: this.assisted });
      // The shipwright makes good at sea, once the holes are stopped.
      if (eff.repair > 0) for (let i = 0; i < 3; i++) ship.sections[i] = Math.min(ship.stats.hull, ship.sections[i] + eff.repair * dt * (ship.sections[i] < ship.stats.hull * 0.98 && !ship.wounds?.open.some((h) => ship.sectionOf(new THREE.Vector3(0, 0, h.z)) === i) ? 1 : 0));
      this.skipper.step(dt, ship, this.ctl);
      if (this.atHelm) this.placeHelm(dt);
      else if (this.station) this.atStation(ship);
      else if (this.labour) { const c = this.labour.c; if (c.kind === 'gun') this.labour.stand(this.battery.train[c.side], (this.battery.wait[c.side][c.k] ?? 0) > 0.8); else this.labour.stand(); }
      else if (ship.onDeck(this.player.pos) || ship.onPlank(this.player.pos, 0)) {
        // Whoever stands on the deck moves with it, exactly.
        this.player.carry(ship.carry(this.player.pos), ship.carryYaw());
      } else if (this.boarding && this.boarding.ship.onDeck(this.player.pos)) {
        // Fighting on the enemy's deck: it carries you just the same.
        const s2 = this.boarding.ship;
        this.player.carry(s2.carry(this.player.pos), s2.carryYaw());
      }
      // Your crew fight the fire, and the ram.
      if (ship.fire > 0) ship.fire = Math.max(0, ship.fire - dt * 0.012 * Math.min(6, eff.hands));
      this.ramT = Math.max(0, this.ramT - dt);
      if (Math.abs(ship.speed) > 3 && this.ramT <= 0) {
        const bow = ship.toWorld(new THREE.Vector3(0, 0.6, ship.length * 0.5));
        for (const pr of this.pirates) {
          if (pr.ship.sunk || !pr.ship.contains(bow, 0.6)) continue;
          // Ramming: her bow stove into the pirate's side; it costs you some planking too.
          const hit = Math.abs(ship.speed) * ship.length * 3.2;
          const sec = pr.ship.sectionOf(pr.ship.toLocal(bow));
          pr.ship.damage(sec, hit, pr.ship.toLocal(bow));
          pr.loseCrew(2);
          ship.damage(0, hit * (ship.fit.hull >= 2 ? 0.15 : 0.3), new THREE.Vector3(0.2, 0.3, ship.length * 0.44));
          ship.speed *= 0.3;
          this.ramT = 3;
          this.hooks.shake(0.9);
          this.hooks.toast(`You ram ${the(pr.ship.name)} in the ${SECTION_NAMES[sec]}!`);
          this.addXp(15);
        }
      }
      // Seamanship for sailing well: distance on a good trim.
      const moved = Math.hypot(ship.pos.x - this.lastPos.x, ship.pos.z - this.lastPos.z);
      this.lastPos.copy(ship.pos);
      if (moved < 5) {
        this.stats.metres += moved;
        this.voyageMetres += moved;
        if (ship.trim > 0.8 && ship.sailSet > 0.5) this.xp += moved * (this.assisted ? 0.03 : 0.045) * (1 + dangerAt(ship.pos.x, ship.pos.z) * 0.25);
      }
      this.workTheShip(dt, ship);
      // Storms: a warning, then the reward for coming through one.
      const storm = Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z));
      if (storm > 0.45 && !this.wasStorm) {
        this.wasStorm = true;
        ship.driftLog.set(0, 0);
        this.hooks.toast('A storm is on you! Reef the sails (R) and meet the waves on the bow quarter.');
      } else if (storm < 0.2 && this.wasStorm) {
        this.wasStorm = false;
        this.stats.storms++;
        this.wishProgress('storms');
        this.cheer(0.05);
        const km = ship.driftLog.length() / 1000;
        if (km > 0.01) {
          const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
          const b = Math.atan2(ship.driftLog.x, -ship.driftLog.y);
          this.hooks.toast(`You came through the storm. It blew you ${km >= 1 ? km.toFixed(1) + ' km' : Math.round(km * 1000) + ' m'} to the ${dirs[(Math.round(b / (Math.PI / 4)) + 8) % 8]}.`);
        }
        this.addXp(Math.round(50 + ship.def.length * 2), 'weathered a storm');
      }
      this.encounters(dt, ship, eff.lookout);
      this.seaCraft(dt, ship, storm, eff);
    } else { this.cam.extra = 0; this.cam.zoom = 0; this.battery.hide(); this.skipper.guns.on = false; if (this.tied) this.letGo(); }
    this.updateThreats(dt, ship, eff);
    if (this.consort) {
      this.consort.update(dt, ship, this.pirates, this.gunnery);
      if (this.consort.ship.sunk && this.consort.ship.sinkT > 30) {
        this.consort.dispose();
        this.consort = null;
      }
    }
    const foes: DeckFoe[] = this.pirates.flatMap((p) => p.fighters());
    this.gunnery.update(dt, [...this.ships.values(), ...this.pirates.map((p) => p.ship), ...this.company.traffic.near.map((v) => v.ship!), ...(this.consort ? [this.consort.ship] : [])], [...(this.serpent ? [this.serpent] : []), ...this.sharks, ...(this.beast ? this.beast.parts() : []), ...(this.event ? this.event.parts.filter((p) => p.alive) : [])], foes);
    this.bolts.update(dt, this.player);
    this.updateOverboard(dt);
    this.updateInteractables();
    this.payWages();
    // Rentals that are never brought back cost the deposit.
    if (this.rental && this.hooks.hours() > this.rental.until + 72) {
      this.hooks.toast('Mira has written off your hired boat. The deposit is gone.');
      this.rental.deposit = 0;
      this.endRental(false);
    }
  }

  /** The helm: rudder, sail, reef, anchor, oars, trim, and the guns. */
  private readHelm(dt: number, ship: Ship) {
    const inp = this.input;
    const c = this.ctl;
    const steer = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
    c.rudder += (steer - c.rudder) * Math.min(1, dt * (steer ? 3 : 2));
    this.skipper.hands(dt, ship, c, inp);
    if (inp.wasPressed('seaReef')) {
      c.reef = !c.reef;
      this.hooks.toast(c.reef ? 'Sails reefed: slower, steadier.' : 'Reefs shaken out.');
    }
    if (inp.wasPressed('seaAnchor')) {
      c.anchor = !c.anchor;
      this.hooks.toast(c.anchor ? 'Anchor down.' : 'Anchor up.');
    }
    if (inp.wasPressed('seaMode')) {
      this.mode = this.assisted ? 'seafarer' : 'assisted';
      this.hooks.toast(this.assisted ? 'Assisted sailing: the sails trim themselves.' : 'Full sailing: trim with Z and X. More Seamanship for sailing well.');
      if (!this.assisted) c.sheet = ship.sheet;
    }
    if (!this.assisted) {
      if (c.sheet === null) c.sheet = ship.sheet;
      if (inp.held('seaTrimIn')) c.sheet = Math.max(0, c.sheet - dt * 0.8);
      if (inp.held('seaTrimOut')) c.sheet = Math.min(1.5, c.sheet + dt * 0.8);
    } else c.sheet = null;
    if (inp.wasPressed('seaLash') && !ship.small) {
      // Lash the wheel and walk away: she holds this heading.
      this.leaveHelm();
      this.lashed = ship.yaw;
      this.hooks.toast('Helm lashed. She\'ll hold this heading; the wind and waves still have their say.');
      return;
    }
    if (inp.pressedKey('KeyY') && this.perks.windcaller) {
      if (this.windCd > 0) this.hooks.toast(`The wind won't answer again for ${Math.ceil(this.windCd / 60)} minutes.`);
      else {
        // A fair wind on the quarter, whatever the sky was doing.
        const a = ship.yaw + (seaRandom() < 0.5 ? 1 : -1) * 0.95;
        ship.windOverride = { dir: new THREE.Vector2(Math.sin(a), Math.cos(a)), speed: Math.max(11, ship.windSpeed) };
        this.windT = 60;
        this.windCd = 600;
        this.hooks.toast('You call the wind, and it comes: fair on the quarter.');
      }
    }
    if (inp.pressedKey('KeyU') && this.perks.fullPress) {
      if (this.pressCd > 0) this.hooks.toast(`The crew are spent: ${Math.ceil(this.pressCd)}s.`);
      else {
        ship.pressT = 30;
        this.pressCd = 300;
        this.hooks.toast('Full press! Every stitch of canvas, and she points higher.');
      }
    }
    // Guns: the side you're looking over.
    this.serveGuns(dt, ship, null);
    const eff = crewEffects(this.crew, ship.thrown), look = this.cam.forward();
    const line = this.gunnery.tetheredTo(ship);
    if (line) {
      // On the line: hold right click to reel in, O to cut it loose.
      if (inp.held('offhand')) this.gunnery.reel(ship, dt);
      if (inp.wasPressed('seaCut')) {
        this.gunnery.cut(ship);
        this.hooks.toast('You cut the line.');
      }
    } else if (inp.wasPressed('offhand') && ship.stats.harpoon && this.harpoonT <= 0) {
      // The harpooner lays it on whatever's near where you're looking.
      this.gunnery.harpoon(ship, look, ship.stats.harpoon >= 2, this.nearestEnemy(ship, look, 0.94, 90, true) ?? undefined, this.perks.harpoonDmg);
      this.harpoonT = 4 / eff.harpoon;
    }
  }

  /** The nearest pirate or monster within the cone `dir`·`cos`, out to `range`. */
  private nearestEnemy(ship: Ship, dir: THREE.Vector3, cos: number, range = 160, sharks = false) {
    const d0 = dir.clone().setY(0).normalize();
    let best: { pos: THREE.Vector3; vel?: THREE.Vector3; name?:string } | null = null, bd = range;
    const consider = (pos: THREE.Vector3, vel?: THREE.Vector3, name?:string) => {
      const to = pos.clone().sub(ship.pos).setY(0);
      const d = to.length();
      if (d < bd && to.normalize().dot(d0) > cos) (bd = d), (best = { pos, vel, name });
    };
    for (const p of this.pirates) if (!p.ship.sunk) consider(p.ship.pos, new THREE.Vector3(Math.sin(p.ship.yaw) * p.ship.speed, 0, Math.cos(p.ship.yaw) * p.ship.speed),p.ship.name);
    if (this.serpent?.alive) consider(this.serpent.pos, this.serpent.vel,'Sea serpent');
    if (this.beast) for (const p of this.beast.parts()) consider(p.pos, p.vel);
    if (sharks) for (const s of this.sharks) if (s.alive) consider(s.pos, s.vel);
    if (sharks && this.event instanceof Shoal && this.event.fish?.alive) consider(this.event.fish.pos, this.event.fish.vel);
    return best as { pos: THREE.Vector3; vel?: THREE.Vector3; name?:string } | null;
  }

  /** Eyes aloft, a glass to your eye, and everyone else at sea. */
  private watch(dt: number, ship: Ship | null, eff: ReturnType<typeof crewEffects>) {
    const p = ship?.pos ?? this.player.pos, hour = this.hooks.hours() % 24, night = hour > 20 || hour < 5, storm = Math.max(SEA.storm, cellStormAt(p.x, p.z)), eye = this.cam.camera.position;
    this.company.update(dt, p, this.offshore);
    this.life.update(dt, eye, ship, this.company.traffic.near, { atSea: this.offshore, night, storm, danger: dangerAt(p.x, p.z) });
    if (!ship || this.inCabin || this.boarding) { this.lookout.subject = null; return; }
    this.cam.camera.getWorldDirection(LOOK);
    this.lookout.update(dt, ship, { crew: eff.hands > 0, keen: eff.lookout * (this.perks.weatherEye ? 1.35 : 1), clear: (this.hooks.clear?.() ?? 1) * (night ? 0.45 : 1), eye, dir: LOOK, glass: this.spyglass, subjects: () => this.inSight() });
    if (this.input.wasPressed('seaHail') && !this.input.uiMode) this.company.hail();
  }
  /** On or beside the sea in the open world: main says so. */
  offshore = false;
  /** Lights to be seen from far off at night: the lighthouses you've relit, and every ship's stern lantern. */
  lamps() {
    const out: { x: number; y: number; z: number; k: number; turns: boolean }[] = [];
    for (const [id, l] of this.lighthouses) if (this.lit.has(id)) out.push({ x: l.pos.x, y: l.pos.y + 14, z: l.pos.z, k: 1.6, turns: true });
    for (const v of this.company.traffic.voyagers) if (v.lost <= 0 && v.calling !== 'smuggler') out.push({ x: v.x - Math.sin(v.yaw) * HULLS[v.hull].length * 0.48, y: 3 + HULLS[v.hull].length * 0.12, z: v.z - Math.cos(v.yaw) * HULLS[v.hull].length * 0.48, k: 0.55, turns: false });
    return out;
  }
  /** Ships and beasts a glass can pick out. */
  private inSight(): Subject[] {
    const out = this.company.subjects();
    for (const pr of this.pirates) if (!pr.ship.sunk) { const n = pr.ship.stats.guns; out.push({ id: 'p:' + pr.ship.name, x: pr.ship.pos.x, y: pr.ship.length * 0.45, z: pr.ship.pos.z, r: pr.ship.length * 0.7, first: pr.flies === 'pirate' ? 'Black sails' : 'A sail', then: pr.ship.name, more: `${pr.ship.def.name}, ${n ? `${n} gun${n > 1 ? 's' : ''} a side` : 'no guns'}, ${pr.state === 'struck' ? 'struck her colours' : pr.ship.hullFrac < 0.5 ? 'badly holed' : pr.ship.hullFrac < 0.85 ? 'hurt' : 'sound'}.` }); }
    if (this.beast?.alive) out.push({ id: 'beast', x: this.beast.pos.x, y: 3, z: this.beast.pos.z, r: 14, first: 'Something very big', then: this.beast.name });
    if (this.serpent?.alive) out.push({ id: 'serpent', x: this.serpent.pos.x, y: 2, z: this.serpent.pos.z, r: 8, first: 'Coils in the water', then: 'Sea Serpent' });
    const w = this.life.whaleAbout; if (w) out.push({ id: 'whale', x: w.x, y: 1, z: w.z, r: 9, first: 'A whale', then: 'A whale', more: 'Blowing.' });
    return out;
  }

  // ---- what the sea throws at you ---------------------------------------------------------------

  private encounters(dt: number, ship: Ship, lookout: number) {
    const danger = dangerAt(ship.pos.x, ship.pos.z);
    // Pirates in open water, more the wilder it gets.
    this.pirateT -= dt;
    if (this.pirateT <= 0) {
      this.pirateT = 70 + seaRandom() * 80;
      const max = danger < 3 ? 1 : 2;
      if (danger >= 1.2 && this.pirates.filter((p) => !p.ship.sunk).length < max && seaRandom() < 0.18 + (danger - 1.2) * 0.14) {
        const a = seaRandom() * Math.PI * 2, d = 620 + seaRandom() * 180;
        const at = new THREE.Vector3(ship.pos.x + Math.cos(a) * d, 0, ship.pos.z + Math.sin(a) * d);
        if (heightAt(at.x, at.z) < SEA_LEVEL - 3) {
          // (She'd as soon rob a fat merchantman as you.)
          const pr = this.spawnPirate(at, danger), other = seaRandom() < 0.5 ? this.company.prey(at) : null, where = bearing(ship, at.x, at.z);
          if (other) this.company.chase(pr, other);
          if (other) this.hooks.toast(`Gunfire ${bearing(ship, other.x, other.z)}! ${the(other.name, 'T')} has a pirate after her.`);
          else this.hooks.toast(lookout > 1.2 ? `Your lookout cries: "Sail ho, ${where}! Black sails, ${the(pr.ship.name)}!"` : `A ship with black sails, ${where}, and closing on you!`);
        }
      }
    }
    // The serpent hunts the wild water.
    this.monsterT -= dt;
    if (this.monsterT <= 0) {
      this.monsterT = 100 + seaRandom() * 90;
      this.beastEncounter(ship, danger);
      const hunting = this.beast ? 0 : this.hooks.wants?.('serpent-slain') ? 3 : 1;
      if (danger >= 2.3 && !this.serpent && seaRandom() < (0.12 + (danger - 2.3) * 0.12) * hunting) {
        const a = seaRandom() * Math.PI * 2;
        this.spawnSerpent(new THREE.Vector3(ship.pos.x + Math.cos(a) * 90, 0, ship.pos.z + Math.sin(a) * 90), danger);
        this.hooks.toast('The water heaves. Something huge is circling the ship…');
      }
    }
  }

  spawnSerpent(at: THREE.Vector3, danger: number) {
    const s = new SeaSerpent(this.scene, this.fx, at, danger);
    s.weakMul = this.perks.weakPoint;
    s.onRam = (sec) => {
      const ship = this.current;
      if (!ship) return;
      ship.damage(sec, ship.stats.hull * 0.16 * ship.stats.monster);
      ship.water = Math.min(1, ship.water + 0.05);
      this.hooks.shake(0.8);
      this.hooks.toast(`The serpent rams the ${SECTION_NAMES[sec]}!`);
      this.crewOverboard(0.25);
    };
    s.onBite = () => {
      this.hooks.shake(0.5);
      const crewHit = this.crew.filter((c) => c.status === 'aboard');
      if (crewHit.length && seaRandom() < 0.3) {
        const c = crewHit[Math.floor(seaRandom() * crewHit.length)];
        c.morale = Math.max(0, c.morale - 0.2);
        this.hooks.toast(`The serpent snaps at ${c.name}!`);
      }
    };
    s.onDeath = () => {
      if(this.paidDeaths.has(s))return;this.paidDeaths.add(s);
      const n = 2 + Math.round(danger);
      this.hooks.give('serpentScale', n);
      this.hooks.addGold(Math.round(150 + danger * 120));
      this.hooks.toast(`The sea serpent sinks, dead. You cut ${n} great scales from its back.`);
      this.addXp(Math.round(220 + danger * 80), 'slew a sea serpent');
      this.stats.monsters++;
      this.hooks.signal?.('serpent-slain');
      events.emit('deed', { id: 'beast:serpent', renown: 2, label: 'Slew a sea serpent' });
      this.wishProgress('beast');
      this.cheer(0.1);
    };
    this.serpent = s;
    return s;
  }

  spawnPirate(at: THREE.Vector3, danger: number, opts?: PirateOpts) {
    const pr = new PirateShip(this.scene, this.fx, this.bolts, at, danger, opts);
    pr.ship.onEvent = (e) => { if (e === 'sinking') this.pirateSunk(pr); };
    this.pirates.push(pr);
    return pr;
  }

  private pirateSunk(pr: PirateShip) {
    if (pr.plundered) return;
    pr.plundered = true;
    if (pr.flies !== 'pirate') {
      const c = this.company.drowned(pr);
      this.hooks.toast(`${the(pr.ship.name, 'T')} goes down with her colours flying. There'll be talk of this in every port.`);
      for (let k = 0; k < 2; k++) this.dropLoot(pr.ship.pos.clone().add(new THREE.Vector3((seaRandom() - 0.5) * 14, 0, (seaRandom() - 0.5) * 14)), Math.round(pr.bounty / 4) + (c?.n ?? 0) * 4, []);
      this.addWreck(pr.ship, Math.round(pr.bounty / 2), []);
      return;
    }
    this.stats.pirates++;
    this.wishProgress('pirates');
    this.cheer(0.08);
    this.addXp(Math.round(80 + pr.danger * 50), 'sank a pirate');
    // Floating cargo where she went down, and her wreck to dive.
    for (let k = 0; k < 3; k++) this.dropLoot(pr.ship.pos.clone().add(new THREE.Vector3((seaRandom() - 0.5) * 14, 0, (seaRandom() - 0.5) * 14)), Math.round(pr.bounty / 4), k === 0 ? [['healthPotion', 1]] : []);
    this.addWreck(pr.ship, Math.round(pr.bounty / 2), [['greaterHealthPotion', 1]]);
  }

  private dropLoot(at: THREE.Vector3, gold: number, items: [string, number][]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 1), new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.9 }));
    mesh.position.copy(at).setY(SEA_LEVEL);
    mesh.castShadow = true;
    // Glows its best find's rarity, so cargo can be spotted among the waves.
    addDropGlow(mesh, bestRarity(items.map(([id]) => id)), 0.5);
    this.scene.add(mesh);
    this.loot.push({ pos: at, mesh, gold, items });
  }

  private addWreck(ship: Ship, gold: number, items: [string, number][]) {
    const w: WreckRecord = { id: 'wreck-' + Date.now().toString(36) + Math.floor(seaRandom() * 1e4), name: ship.name, hull: ship.hull, x: ship.pos.x, z: ship.pos.z, gold, items, searched: false };
    this.wrecks.push(w);
    this.showWreck(w);
  }

  private showWreck(w: WreckRecord) {
    if (this.wreckMeshes.has(w.id)) return;
    const s = new Ship(this.scene, w.hull, STOCK_FIT(), { name: w.name, hullColor: 0x3a3028, trim: 0x4a4038 });
    s.sailSet = 0;
    s.place();
    const g = s.group;
    g.position.set(w.x, heightAt(w.x, w.z) + 0.6, w.z);
    g.rotation.set(0.15, seaRandom() * 6, 0.9);
    this.wreckMeshes.set(w.id, g);
  }

  private updateThreats(dt: number, ship: Ship | null, eff: ReturnType<typeof crewEffects>) {
    for (const pr of this.pirates) {
      // One that's after somebody else comes for you when you get in the way.
      if (pr.quarry && (!pr.quarry.ship || pr.quarry.ship.sunk || (ship && ship.pos.distanceTo(pr.ship.pos) < 85))) pr.quarry = null;
      pr.update(dt, pr.quarry?.ship ?? ship, this.gunnery, !!ship && !pr.quarry);
      pr.updateBoarders(dt, this.player);
      // Your crew fight boarders (and defenders when you board her): they wear them down.
      const fierce = eff.fighters * (this.perks.boardingParty ? 2 : 1);
      if (ship && (pr.grappled || pr.state === 'boarded')) for (const b of pr.fighters()) if (seaRandom() < dt * 0.25 * fierce / 3) b.takeHit({ damage: 18, poise: 10, dir: new THREE.Vector3(1, 0, 0), at: b.center.clone(), crit: false, source: 'melee' });
      if (pr.state === 'struck' && !pr.plundered && ship && pr.ship.pos.distanceTo(ship.pos) < 30) this.plunderBy = pr;
      if (pr === this.boarding && pr.won) {
        pr.state = 'taken';
        this.plunderBy = pr;
        this.hooks.toast(`${the(pr.ship.name, 'T')} is yours! Her last defender falls. Decide her fate (E).`);
        this.addXp(Math.round(80 + pr.danger * 40), 'took a ship by boarding');
      }
    }
    if (this.plunderBy && (this.plunderBy.plundered || !ship)) this.plunderBy = null;
    // Pack up what's sunk, fled or far behind.
    this.pirates = this.pirates.filter((pr) => {
      if (pr === this.boarding) return true;
      const far = pr.ship.pos.distanceTo(this.player.pos) > 1100;
      const gone = (pr.ship.sunk && pr.ship.sinkT > 30) || far;
      if (gone) pr.dispose();
      return !gone;
    });
    const s = this.serpent;
    if (s) {
      s.update(dt, ship, this.player);
      const near = s.alive && s.pos.distanceTo(this.player.pos) < 60;
      if (near) this.hooks.bossBar(s, 'Sea Serpent');
      else if (!s.alive) this.hooks.bossBar(null);
      if ((!s.alive && s.state === 'dying' && !s.pos.y) || s.pos.distanceTo(this.player.pos) > 900) {
        if (!s.alive || s.pos.distanceTo(this.player.pos) > 900) {
          this.hooks.bossBar(null);
          s.dispose();
          this.serpent = null;
        }
      }
    }
    // The great monster of the moment.
    const bst = this.beast;
    if (bst) {
      // A Siren Bell's note (items/catalog) holds the beast still for a while.
      if (bst.calmT > 0) bst.calmT -= dt;
      else bst.update(dt, ship, this.player, this.beastCtx(ship));
      const near = bst.alive && bst.pos.distanceTo(this.player.pos) < 260;
      if (near) this.hooks.bossBar(bst, bst.name);
      if (bst.beaten && !this.trophiesTaken.has(bst)) {
        this.trophiesTaken.add(bst);
        this.beastBeaten(bst);
      }
      if (bst.finished || bst.pos.distanceTo(this.player.pos) > 1200) {
        this.hooks.bossBar(null);
        bst.dispose();
        this.beast = null;
      }
    }
    // Sharks circle anyone in the water out at sea.
    const danger = dangerAt(this.player.pos.x, this.player.pos.z);
    if (this.player.swimming && danger >= 0.8 && this.sharks.length === 0) {
      const n = 1 + Math.floor(danger / 1.5);
      for (let k = 0; k < n; k++) {
        const a = seaRandom() * Math.PI * 2;
        this.sharks.push(new Shark(this.scene, this.fx, this.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 22, 0, Math.sin(a) * 22)), danger));
      }
    }
    for (const sh of this.sharks) sh.update(dt, this.player);
    this.sharks = this.sharks.filter((sh) => {
      const gone = !sh.alive || sh.bored > 25 || sh.pos.distanceTo(this.player.pos) > 200;
      if (gone) sh.dispose();
      return !gone;
    });
  }

  // ---- ship events ---------------------------------------------------------------------------

  private shipEvent(ship: Ship, e: string, d?: number) {
    const mine = ship === this.current;
    // Wavebreaker: once a voyage, a knockdown is shrugged off.
    if ((e === 'broach' || e === 'capsize') && mine && this.perks.wavebreaker && !this.wavebroken) {
      this.wavebroken = true;
      ship.capsized = false;
      ship.water = Math.max(0, ship.water - 0.12);
      (ship as unknown as { knock: number }).knock = 0;
      this.hooks.toast('Wavebreaker! You throw your weight and the wheel over, and she rights herself.');
      return;
    }
    if (e === 'tack' && mine) {
      if (d) {
        this.hooks.signal?.('sea-tack');
        this.addXp(this.assisted ? 5 : 8);
        if ((seaRuntime.time * 1000) - this.tackSaid > 30000) { this.tackSaid = (seaRuntime.time * 1000); this.hooks.toast('A clean tack: she comes through the wind and keeps her way.'); }
      } else this.hooks.toast('A slow tack: she hung in the wind and lost her way.');
      return;
    }
    if (e === 'jibe' && mine) {
      if (d) this.hooks.toast('Crash jibe! The boom slams across and tears the canvas. Reef or slow down to jibe.');
      else this.addXp(4);
      return;
    }
    if (e === 'irons' && mine) {
      this.hooks.toast('In irons: you can\'t sail into the wind. Bear away (A/D), or row out (C).');
      return;
    }
    if (e === 'surf' && mine) {
      this.addXp(3);
      if (!this.surfSaid) { this.surfSaid = true; this.hooks.toast('Surfing! She catches the face of a wave and flies.'); }
      return;
    }
    if (e === 'shallows' && mine) {
      this.hooks.toast('"Shoal water ahead!" Bear away or slow down.');
      return;
    }
    if (e === 'rogue') return;
    if (e === 'bump') {
      if (mine && d && d > 1.5) this.hooks.toast(d > 3 ? 'She hits hard! Planking splinters.' : 'A hard knock. Come in slower: drop the sail early and let her glide.');
      return;
    }
    if (e === 'broach' && mine) {
      this.hooks.shake(1);
      this.hooks.toast('A sea breaks over the side and knocks her flat!');
      this.crewOverboard(0.35);
      if (!this.atHelm && ship.onDeck(this.player.pos) && seaRandom() < 0.35) this.washOverboard(ship);
    } else if (e === 'capsize' && mine) {
      this.hooks.toast(`${the(ship.name, 'T')} capsizes! Swim to her and right her.`);
      this.washOverboard(ship);
    } else if (e === 'ground' && mine) {
      this.hooks.shake(0.6);
      this.hooks.toast(`Aground! ${the(ship.name, 'T')}'s bow grinds on the bottom.`);
    } else if (e === 'lightning' && mine) {
      this.hooks.shake(0.7);
      this.hooks.toast('Lightning strikes the mast! The sails burn.');
    } else if (e === 'greenWater' && mine && !this.atHelm && ship.onDeck(this.player.pos) && seaRandom() < 0.2) {
      this.hooks.toast('Green water sweeps the deck!');
    } else if (e === 'sinking') {
      if (mine) this.hooks.toast(`${the(ship.name, 'T')} is going down! Abandon ship!`);
      if (ship.owner === 'player' || ship.owner === 'rental') this.lose(ship);
    }
    void d;
  }

  /** A ship of yours is lost: gone for good, its wreck stays on the seabed. */
  private lose(ship: Ship) {
    ship.disableDeck();
    this.sinkingShips.add(ship);
    if (this.current === ship) {
      if (this.atHelm) { this.atHelm = false; this.player.vehicle = null; this.cam.extra = 0; this.cam.seafaring=false; }
      this.current = null;
      this.washOverboard(ship);
      this.clearCrewActors();
      // Crew in the water: most reach floating wreckage, some don't.
      for (const c of this.crew) if (c.status === 'aboard') {
        if (c.traits.includes('cantSwim') || seaRandom() < 0.25) c.status = 'lost';
        else c.status = 'ashore';
      }
      const lost = this.crew.filter((c) => c.status === 'lost');
      if (lost.length) this.hooks.toast(`Lost with the ship: ${lost.map((c) => c.name).join(', ')}.`);
      this.crew = this.crew.filter((c) => c.status !== 'lost' && c.hire !== 'voyage');
    }
    if (ship.owner === 'rental') {
      this.hooks.toast('Mira’s boat is lost. So is your deposit.');
      this.rental = null;
      this.ships.delete('rental');
    } else {
      const rec = this.records.find((r) => this.ships.get(r.id) === ship);
      if (rec) {
        this.records = this.records.filter((r) => r !== rec);
        this.ships.delete(rec.id);
        this.addWreck(ship, Math.round(HULLS[ship.hull].price * 0.1), []);
        this.hooks.toast(`${the(ship.name, 'T')} is lost for good. Her wreck lies where she sank.`);
      }
    }
    this.hooks.save();
  }

  private washOverboard(ship: Ship) {
    const right = new THREE.Vector3(-Math.cos(ship.yaw), 0, Math.sin(ship.yaw));
    const at = ship.pos.clone().addScaledVector(right, (seaRandom() < 0.5 ? -1 : 1) * (ship.beam / 2 + 2.5));
    if (this.atHelm) { this.atHelm = false; this.player.vehicle = null; this.cam.extra = 0; this.cam.seafaring=false; }
    this.current = ship.capsized || ship.sunk ? null : this.current;
    if (this.current === ship) this.current = null;
    this.player.teleport(at.setY(SEA_LEVEL - 1.2));
    this.hooks.toast('You’re in the water! Swim back and climb aboard (E).');
  }

  private crewOverboard(chance: number) {
    const aboard = this.crew.filter((c) => c.status === 'aboard');
    const ship = this.current;
    if (!ship || !aboard.length || seaRandom() > chance * this.perks.overboard) return;
    const c = aboard[Math.floor(seaRandom() * aboard.length)];
    c.status = 'overboard';
    const right = new THREE.Vector3(-Math.cos(ship.yaw), 0, Math.sin(ship.yaw));
    const pos = ship.pos.clone().addScaledVector(right, (seaRandom() < 0.5 ? -1 : 1) * (ship.beam / 2 + 4));
    const mark = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 6, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff6a3a, emissive: 0x8a2a10 }));
    mark.position.copy(pos).setY(SEA_LEVEL);
    this.scene.add(mark);
    this.overboard.push({ c, pos, t: c.traits.includes('cantSwim') ? 25 : 60, mark });
    this.clearCrewActors();
    this.spawnCrewActors();
    this.hooks.toast(`${c.name} is washed overboard! Come about and pick them up.`);
  }

  private updateOverboard(dt: number) {
    const ship = this.current;
    for (const o of this.overboard) {
      o.t -= dt;
      o.mark.position.y = SEA_LEVEL + Math.sin((seaRuntime.time * 1000) / 400) * 0.15;
      if (ship && Math.hypot(ship.pos.x - o.pos.x, ship.pos.z - o.pos.z) < ship.beam / 2 + 6 && Math.abs(ship.speed) < 4) {
        o.c.status = 'aboard';
        o.t = -999;
        this.hooks.toast(`${o.c.name} is hauled back aboard, coughing.`);
        this.spawnCrewActors();
      } else if (o.t <= 0 && o.t > -900) {
        o.c.status = 'lost';
        this.hooks.toast(`${o.c.name} is lost to the sea.`);
        this.crew = this.crew.filter((c) => c !== o.c);
      }
    }
    for (const o of this.overboard) if (o.t <= 0) this.scene.remove(o.mark);
    this.overboard = this.overboard.filter((o) => o.t > 0);
  }

  /** Wages each morning: pay your crew, or watch their morale sink. */
  private payWages() {
    const day = this.hooks.day();
    if (this.paidDay === day || this.hooks.hours() % 24 < 8) return;
    const days = this.paidDay < 0 ? 1 : Math.max(1,day-this.paidDay);
    this.paidDay = day;
    const daily=Math.round(this.crew.filter(c=>c.hire==='permanent').reduce((n,c)=>n+c.wage,0)*this.perks.wages);
    const owed=daily*days+this.stores.state.wageDebt;
    if(!owed)return;
    if(this.hooks.gold()>=owed){this.hooks.addGold(-owed);this.stores.state.wageDebt=0;for(const c of this.crew)c.morale=Math.min(1,c.morale+.05);this.hooks.toast(`Crew wages paid: ${owed}g.`);}
    else {this.stores.state.wageDebt=owed;for(const c of this.crew)c.morale=Math.max(.05,c.morale-.2);this.hooks.toast(`Crew wages unpaid: ${owed}g owed. Morale falls; settle the debt at a harbour.`);}
  }

  // ---- ship against ship: shot, boarding, prizes, parley, the Black Tide -----------------------

  /** The shot you can load: round always; chain and grape, then fire pots, by Gunnery. */
  shotKinds(): ShotKind[] {
    const k: ShotKind[] = ['ball'];
    if (this.perks.chainShot) k.push('chain', 'grape');
    if (this.perks.firePots) k.push('fire');
    return k;
  }

  /** A pirate alongside you can board: beaten, grappled to you, or (Boarding Party) below half her hull. */
  boardable() {
    const ship = this.current;
    if (!ship || this.boarding || this.atHelm || !ship.onDeck(this.player.pos)) return null;
    return this.pirates.find((pr) => !pr.ship.sunk && !pr.plundered && pr.state !== 'taken' && pr.state !== 'boarded'
      && pr.ship.pos.distanceTo(ship.pos) < (pr.ship.beam + ship.beam) / 2 + 9
      && (pr.state === 'struck' || pr.grappled || (this.perks.boardingParty && pr.ship.hullFrac < 0.5))) ?? null;
  }

  /** Grapples over, and over the rail onto her deck: her crew make their stand. */
  boardEnemy(pr: PirateShip) {
    const ship = this.current;
    if (!ship) return;
    this.boarding = pr;
    if (pr.state === 'struck') {
      // She has struck: her crew throw down their arms.
      pr.yieldTo(ship);
      this.plunderBy = pr;
    } else pr.defend(ship);
    this.player.teleport(pr.ship.toWorld(pr.ship.spot(0.5, 0, 0.3)));
    this.hooks.toast(pr.state === 'taken' ? `You board ${the(pr.ship.name)}. Her crew throw down their arms.` : `Over the rail! ${pr.captain} and the crew of ${the(pr.ship.name)} stand to meet you.`);
  }

  private endBoarding() {
    const pr = this.boarding;
    if (!pr) return;
    this.boarding = null;
    if (!pr.ship.sunk && pr.state !== 'taken') pr.state = 'flee';
    pr.ship.disableDeck();
  }

  /** What to do with a beaten pirate: plunder and scuttle her, ransom her crew, or sail her home. */
  parley(pr: PirateShip) {
    const opts: { label: string; run: () => void }[] = [], honest = pr.flies !== 'pirate';
    const finish = () => {
      pr.plundered = true;
      this.plunderBy = null;
      if (!honest) {
        this.stats.pirates++;
        this.wishProgress('pirates');
        this.cheer(0.08);
      }
      if (this.boarding === pr) {
        const c = this.current;
        this.boarding = null;
        if (c) this.player.teleport(c.toWorld(c.spot(0.5, 0, 0.3)));
      }
      this.hooks.close();
      this.hooks.save();
    };
    if (honest) {
      const p = this.company.prize(pr);
      for (const o of p.opts) opts.push({ label: o.label, run: () => { o.run(); pr.state = 'flee'; pr.release(); if (pr.ship.hasDeck) pr.ship.disableDeck(); finish(); } });
      this.hooks.talk(pr.captain, pr.ship.name, p.text, [...opts, { label: 'Not yet.', run: () => this.hooks.close() }]);
      return;
    }
    opts.push({
      label: `Plunder her and scuttle her (${pr.bounty}g and her stores)`,
      run: () => {
        this.hooks.addGold(pr.bounty);
        this.hooks.give('healthPotion', 2);
        if (pr.danger > 2.5) this.hooks.give('greaterHealthPotion', 1);
        this.addXp(Math.round(60 + pr.danger * 40), 'a pirate taken');
        this.hooks.toast(`You take ${pr.bounty} gold and her stores, put her crew in the boats and fire her magazine. ${the(pr.ship.name, 'T')} goes down.`);
        pr.ship.sunk = true;
        this.addWreck(pr.ship, Math.round(pr.bounty / 4), []);
        finish();
      },
    });
    const ransom = Math.round(pr.bounty * 1.35);
    opts.push({
      label: `Ransom her crew and let them sail (${ransom}g)`,
      run: () => {
        this.hooks.addGold(ransom);
        this.addXp(Math.round(40 + pr.danger * 30), 'a pirate ransomed');
        this.hooks.toast(`${pr.captain} pays ${ransom}g in Crown silver and ${the(pr.ship.name)} limps away, chastened.`);
        pr.state = 'flee';
        pr.release();
        if (pr.ship.hasDeck) pr.ship.disableDeck();
        finish();
      },
    });
    if (this.perks.prizeCrew) {
      opts.push({
        label: this.records.length >= 4 ? 'Take her as a prize (your fleet is full)' : `Put a prize crew aboard: sail her to Port Aurelle as yours (a ${HULLS[pr.ship.hull].name})`,
        run: () => {
          if (this.records.length >= 4) return;
          this.takePrize(pr);
          finish();
        },
      });
    }
    this.hooks.talk(pr.captain, pr.ship.name, pr.state === 'taken' ? `"Mercy, Captain. The ship is yours. Do with her what you will."` : `"We strike! We strike!" ${the(pr.ship.name, 'T')}'s colours come down.`, [...opts, { label: 'Not yet.', run: () => this.hooks.close() }]);
  }

  /** A captured ship joins your fleet: her prize crew sails her home to a berth. */
  private takePrize(pr: PirateShip) {
    const s = pr.ship;
    pr.release();
    this.pirates = this.pirates.filter((p) => p !== pr);
    s.disableDeck();
    s.owner = 'player';
    s.anchored = true;
    s.fire = 0;
    s.name = 'The ' + ['Redemption', 'Second Chance', 'Prize', 'Turncoat', 'Fortune'][this.records.length % 5];
    const port = PORTS[0];
    const [x, z, yaw] = this.freeBerth(port);
    s.pos.set(x, 0, z);
    s.yaw = yaw;
    s.speed = 0;
    s.place();
    s.place();
    this.skipper.snug(s);
    s.onEvent = (e, d) => this.shipEvent(s, e, d);
    const r: ShipRecord = { id: 'ship-' + Date.now().toString(36) + Math.floor(seaRandom() * 1e4), hull: s.hull, name: s.name, fit: { ...s.fit }, hullColor: 0x1e1a1c, trim: 0x8a1a1a, sections: [...s.sections], sails: s.sailHp, water: 0, x: s.pos.x, z: s.pos.z, yaw: s.yaw, port: port.id };
    this.records.push(r);
    this.ships.set(r.id, s);
    this.hooks.toast(`A prize crew sails her into Port Aurelle. She's yours now: ${s.name}, a ${HULLS[s.hull].name}. Barrow can refit her.`);
    this.addXp(120, 'a prize taken');
  }

  // ---- the island harbours, trade and the Maritime Guild ------------------------------------------

  /** The island harbours join the ports you can dock at (and their lighthouses can be relit). */
  addPorts(ports: IslandPort[]) {
    for (const ip of ports) {
      if (PORTS.some((p) => p.id === ip.def.id)) continue;
      PORTS.push({ id: ip.def.id, name: ip.def.name, zone: ip.zone, r: 110, berths: ip.berths, landing: ip.landing });
      this.lighthouses.set(ip.def.id, ip.lighthouse);
      const outward=ip.zone.clone().sub(ip.landing).setY(0).normalize();for(let d=1;d<=12;d+=.5){const water=ip.landing.clone().addScaledVector(outward,d);if(SEA_LEVEL-heightAt(water.x,water.z)>1.4){this.interactables.push(this.landings.add(ip.landing,water));break;}}
      if (ip.def.style === 'azure' || ip.def.style === 'sunken' || ip.def.style === 'emerald') this.seedPearlBeds(ip);
      const self = this;
      const at = ip.lighthouse.pos.clone();
      this.interactables.push({
        pos: at, radius: 5,
        label: () => (self.lit.has(ip.def.id) ? '' : `Relight the lighthouse of ${ip.def.name}`),
        enabled: () => !self.lit.has(ip.def.id),
        action: () => {
          self.lightUp(ip.def.id);
          self.addXp(80, 'relit a lighthouse');
          events.emit('deed', { id: 'lighthouse:' + ip.def.id, renown: 1, label: `Relit the lighthouse of ${ip.def.name}` });
          self.hooks.reveal?.(at.x, at.z, 1600);
          self.hooks.toast(`The lamp of ${ip.def.name} burns again. Ships will see it for leagues, and so will you: the waters around are charted.`);
          self.hooks.save();
        },
      });
    }
  }

  /** Light (or put out) a lighthouse. */
  lightUp(id: string, on = true) {
    const l = this.lighthouses.get(id);
    if (on) this.lit.add(id);
    if (!l) return;
    l.lamp.emissiveIntensity = on ? 2.6 : 0;
    (l.glow.material as THREE.SpriteMaterial).opacity = on ? 0.9 : 0;
  }

  portName(id: string) {
    return PORTS.find((p) => p.id === id)?.name ?? id;
  }

  /** Your ships (and a hired one) in a port's harbour. */
  shipsInPort(portId: string) {
    const port = PORTS.find((p) => p.id === portId);
    if (!port) return [];
    return [...this.ships.values()].filter((s) => !s.sunk && (s.owner === 'player' || s.owner === 'rental') && Math.hypot(s.pos.x - port.zone.x, s.pos.z - port.zone.z) < port.r + 40);
  }

  /** A ship's hold (goods -> count). */
  holdOf(ship: Ship): Record<string, number> {
    if (ship.owner === 'rental' && this.rental) return (this.rental.cargo ??= {});
    const rec = this.records.find((r) => this.ships.get(r.id) === ship);
    return rec ? (rec.cargo ??= {}) : {};
  }
  holdUsed(ship: Ship) {
    return Object.values(this.holdOf(ship)).reduce((a, n) => a + n, 0);
  }

  /** A trader: buy and sell by the shipload. */
  tradeOptions(portId: string, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    if (!MARKETS[portId]) return [];
    const ships = this.shipsInPort(portId);
    if (!ships.length) return [{ label: 'Trade cargo', run: () => show('My goods go by the shipload, Captain. Bring your ship into the harbour and we\'ll talk.', [{ label: 'Back.', run: back }]) }];
    return [{
      label: 'Trade cargo',
      run: () => ships.length === 1 ? this.tradeMenu(portId, ships[0], show, back) : show('Which ship\'s hold?', [...ships.map((sh) => ({ label: `${sh.name} (${this.holdUsed(sh)}/${sh.stats.cargo})`, run: () => this.tradeMenu(portId, sh, show, back) })), { label: 'Back.', run: back }]),
    }];
  }

  tradeMenu(portId: string, ship: Ship, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const hold = this.holdOf(ship);
    const opts = GOODS.map((g) => {
      const b = price(portId, g.id, this.supply, 'buy');
      const sl = price(portId, g.id, this.supply, 'sell');
      const n = hold[g.id] ?? 0;
      if (b === null && (sl === null || !n)) return null;
      return { label: `${g.name}: ${b !== null ? `buy ${b}g` : '—'} / ${sl !== null ? `sell ${sl}g` : 'no market'}${n ? ` · ${n} aboard` : ''}`, run: () => this.goodMenu(portId, ship, g.id, show, back) };
    }).filter((x): x is { label: string; run: () => void } => !!x);
    show(`${the(ship.name, 'T')}'s hold: ${this.holdUsed(ship)} of ${ship.stats.cargo}. What's made here is cheap; what's wanted here is dear.`, [...opts, { label: 'Done.', run: back }]);
  }

  private goodMenu(portId: string, ship: Ship, good: string, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const hold = this.holdOf(ship);
    const g = GOOD[good];
    const b = price(portId, good, this.supply, 'buy');
    const sl = price(portId, good, this.supply, 'sell');
    const n = hold[good] ?? 0;
    const room = ship.stats.cargo - this.holdUsed(ship);
    const again = () => this.goodMenu(portId, ship, good, show, back);
    const buy = (k: number) => {
      const cost = (b ?? 0) * k;
      if (k > room) return show(`She hasn't the room: ${room} left in the hold.`, [{ label: 'Back.', run: again }]);
      if (this.hooks.gold() < cost) return show(`That's ${cost}g.`, [{ label: 'Back.', run: again }]);
      this.hooks.addGold(-cost);
      hold[good] = n + k;
      shiftSupply(this.supply, portId, good, k);
      again();
    };
    const sell = (k: number) => {
      const got = (sl ?? 0) * k;
      this.hooks.addGold(got);
      hold[good] = n - k;
      if (hold[good] <= 0) delete hold[good];
      shiftSupply(this.supply, portId, good, -k);
      this.hooks.toast(`Sold ${k} ${g.name} for ${got}g.`);
      again();
    };
    const opts: { label: string; run: () => void }[] = [];
    if (b !== null) for (const k of [1, 5, 10]) if (k <= Math.max(1, room)) opts.push({ label: `Buy ${k} — ${b * k}g`, run: () => buy(k) });
    if (sl !== null && n > 0) {
      opts.push({ label: `Sell 1 — ${sl}g`, run: () => sell(1) });
      if (n > 1) opts.push({ label: `Sell all ${n} — ${sl * n}g`, run: () => sell(n) });
    }
    show(`${g.name}${g.contraband ? ' (contraband: the Crown\'s customs will take it)' : ''}. ${b !== null ? `${b}g each to buy` : 'Not sold here'}; ${sl !== null ? `${sl}g each to sell` : 'nobody here buys it'}. ${n} aboard, room for ${room}.`, [...opts, { label: 'Back.', run: () => this.tradeMenu(portId, ship, show, back) }]);
  }

  private contractLabel(c: Contract) {
    const left = c.due - this.hooks.hours();
    const mins = Math.round(left * 60);
    const time = left > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : 'overdue';
    return c.kind === 'courier' ? `sealed letters to ${this.portName(c.to)} — ${c.pay}g (${time})` : `${c.n} ${GOOD[c.good!].name} to ${this.portName(c.to)} — ${c.pay}g (${time})`;
  }

  /** The Maritime Guild's board at a port: today's offers and your contracts. */
  contractsMenu(portId: string, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const now = this.hooks.hours();
    const ids = PORTS.map((p) => p.id);
    const dist = (a: string, b: string) => {
      const pa = PORTS.find((p) => p.id === a)!, pb = PORTS.find((p) => p.id === b)!;
      return Math.hypot(pa.zone.x - pb.zone.x, pa.zone.z - pb.zone.z);
    };
    // Game hours per metre at a steady 6 m/s.
    const hpm = 24 / (this.hooks.dayLengthSec?.() ?? 2880) / 6;
    const list = offers(portId, this.hooks.day(), now, ids, dist, hpm).filter((c) => !this.contracts.some((x) => x.id === c.id) && !this.doneContracts.has(c.id));
    const opts: { label: string; run: () => void }[] = list.map((c) => ({
      label: `Take it: ${this.contractLabel(c)}`,
      run: () => {
        if (this.contracts.length >= 4) return show('Four contracts is all the Guild trusts one captain with.', [{ label: 'Back.', run: back }]);
        if (c.kind === 'cargo') {
          const sh = this.shipsInPort(portId).find((x) => x.stats.cargo - this.holdUsed(x) >= c.n!);
          if (!sh) return show(`The cargo goes aboard here: you need a ship in the harbour with room for ${c.n}.`, [{ label: 'Back.', run: back }]);
          const hold = this.holdOf(sh);
          hold[c.good!] = (hold[c.good!] ?? 0) + c.n!;
          this.hooks.toast(`${c.n} ${GOOD[c.good!].name} loaded into ${the(sh.name)}, bound for ${this.portName(c.to)}.`);
        } else this.hooks.toast(`Sealed letters for ${this.portName(c.to)}. The Guild pays half again if they're early.`);
        this.contracts.push(c);
        this.hooks.save();
        this.contractsMenu(portId, show, back);
      },
    }));
    for (const c of this.contracts) opts.push({ label: `Abandon: ${this.contractLabel(c)}`, run: () => { this.contracts = this.contracts.filter((x) => x !== c); this.doneContracts.add(c.id); this.hooks.toast('The Guild notes it. Your name is a little less good with them.'); this.contractsMenu(portId, show, back); } });
    show(list.length ? 'The Maritime Guild pays for cargo delivered on time, and half again for early. Cargo is loaded here, into a ship of yours in the harbour.' : 'Nothing more on the board today. Come back tomorrow.', [...opts, { label: 'Back.', run: back }]);
  }
  private doneContracts = new Set<string>();

  /** Hand over a contract's cargo (or letters) here. */
  deliver(c: Contract, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const now = this.hooks.hours();
    if (c.kind === 'cargo') {
      const sh = this.shipsInPort(c.to).find((x) => (this.holdOf(x)[c.good!] ?? 0) >= c.n!);
      if (!sh) return show(`Where's the cargo? Bring a ship into the harbour with ${c.n} ${GOOD[c.good!].name} aboard.`, [{ label: 'Back.', run: back }]);
      const hold = this.holdOf(sh);
      hold[c.good!] -= c.n!;
      if (hold[c.good!] <= 0) delete hold[c.good!];
    }
    const pay = now <= c.early ? Math.round(c.pay * 1.5) : now <= c.due ? c.pay : now <= c.due + 24 ? Math.round(c.pay * 0.5) : 0;
    this.hooks.addGold(pay);
    this.contracts = this.contracts.filter((x) => x !== c);
    this.doneContracts.add(c.id);
    this.addXp(pay ? Math.round(30 + pay / 10) : 5, 'a contract delivered');
    this.hooks.signal?.('contract-done');
    show(pay > c.pay ? `Early! The Guild pays ${pay}g, half again for the speed.` : pay ? `On time. ${pay}g, as agreed.` : 'A full day late? The Guild pays nothing for that, Captain.', [{ label: 'Back.', run: back }]);
    this.hooks.save();
  }

  // ---- the ship as home: the cabin, the crew's mood, the slipway, paint ------------------------------

  /** The captain's cabin: the bed, the trophy wall, the chart table, the log, the hold, the crew. */
  openCabin() {
    const ship = this.current;
    if (!ship) return;
    const back = () => this.openCabin();
    const show = (t: string, o: { label: string; run: () => void }[]) => this.hooks.talk('The Captain\'s Cabin', ship.name, t, o);
    const storm = Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z));
    const threat = this.pirates.some((p) => !p.ship.sunk && p.state !== 'flee' && p.state !== 'struck') || !!this.beast || !!this.serpent;
    const opts: { label: string; run: () => void }[] = [];
    opts.push({
      label: 'Sleep in your bunk until morning',
      run: () => {
        if (threat) return show('Sleep? With that out there? Not likely.', [{ label: 'Back.', run: back }]);
        if (storm > 0.3) return show('The cabin pitches like a bucket. Nobody sleeps in a storm.', [{ label: 'Back.', run: back }]);
        if (!ship.anchored && !this.portAt(ship.pos)) return show('Drop anchor first (F at the helm), or she\'ll wander off while you snore.', [{ label: 'Back.', run: back }]);
        this.hooks.close();
        this.hooks.sleep?.();
        this.hooks.toast('You sleep to the creak of timber and the slap of water, and wake rested.');
      },
    });
    opts.push({
      label: 'Look at the trophy wall',
      run: () => {
        const names: Record<string, string> = { kraken: 'a gourd of the Kraken\'s ink, sealed in wax', crab: 'a claw of the Crab Colossus over the door', sirens: 'a siren\'s pearl that still hums', wyrm: 'a Storm Wyrm\'s scale that crackles in the dark', oldTeeth: 'Old Teeth\'s jaw, every tooth a finger long', leviathan: 'a barb torn from the Leviathan\'s back' };
        const t = [...this.trophies].map((id) => names[id]).filter(Boolean);
        if (this.hooks.count('regattaPennant')) t.push('Quint\'s red-and-gold pennant');
        if (this.stats.pirates) t.push(`${this.stats.pirates} pirate flag${this.stats.pirates > 1 ? 's' : ''}`);
        show(t.length ? `On the wall: ${t.join('; ')}.` : 'The wall is bare. The sea will fill it, if you let it.', [{ label: 'Back.', run: back }]);
      },
    });
    opts.push({ label: 'Study the chart table', run: () => { this.hooks.close(); this.hooks.openMap?.(); } });
    opts.push({
      label: 'Read the ship\'s log',
      run: () => {
        const st = this.stats;
        const ports = [...this.landfalls].map((id) => this.portName(id));
        show(`${(st.metres / 1000).toFixed(1)} km sailed. ${st.storms} storm${st.storms === 1 ? '' : 's'} weathered, ${st.pirates} pirate${st.pirates === 1 ? '' : 's'} beaten, ${st.monsters} monster${st.monsters === 1 ? '' : 's'} slain. Landfalls: ${ports.length ? ports.join(', ') : 'none yet'}. Contracts open: ${this.contracts.length}. Seamanship ${this.level}.`, [{ label: 'Back.', run: back }]);
      },
    });
    const hold = this.holdOf(ship);
    const goods = Object.entries(hold).filter(([, n]) => n > 0);
    opts.push({
      label: `The hold (${this.holdUsed(ship)}/${ship.stats.cargo})`,
      run: () => show(goods.length ? goods.map(([g, n]) => `${n} ${GOOD[g]?.name ?? g}`).join(', ') + '.' : 'Empty, and echoing.', [
        ...goods.map(([g, n]) => ({ label: `Jettison the ${GOOD[g]?.name ?? g} (${n})`, run: () => { delete hold[g]; this.hooks.toast(`Over the side it goes: ${n} ${GOOD[g]?.name ?? g}.`); back(); } })),
        { label: 'Back.', run: back },
      ]),
    });
    const aboard = this.crew.filter((c) => c.status === 'aboard' && c.hire === 'permanent');
    if (aboard.length) {
      opts.push({
        label: `Talk to the crew (morale ${Math.round(crewEffects(this.crew, 0).morale * 100)}%${this.mutiny ? ', MUTINOUS' : ''})`,
        run: () => show(aboard.map((c) => `${c.name} (${ROLE_INFO[c.role].name}): ${c.wish && !c.wish.done ? `"${c.wish.say}" (${c.wish.got}/${c.wish.need})` : c.morale < 0.3 ? '"I\'ve had better captains."' : c.morale > 0.8 ? '"Fair winds, Captain!"' : '"Aye, Captain."'}`).join(' '), [
          { label: `Pay them a bonus — ${aboard.length * 20}g`, run: () => {
            if (this.hooks.gold() < aboard.length * 20) return show('You haven\'t the coin.', [{ label: 'Back.', run: back }]);
            this.hooks.addGold(-aboard.length * 20);
            for (const c of aboard) c.morale = Math.min(1, c.morale + 0.35);
            if (this.mutiny) this.hooks.toast('The crew take the silver and go back to their stations, grumbling less.');
            this.mutiny = false;
            back();
          } },
          { label: 'Back.', run: back },
        ]),
      });
    }
    show('Charts, a bunk, a lamp swinging on its chain. Your own small kingdom.', [...opts, { label: 'Back on deck.', run: () => this.hooks.close() }]);
  }

  /** A crewman's wish moves on (a port reached, a monster slain, a storm weathered, a pirate beaten). */
  private wishProgress(kind: 'visit' | 'beast' | 'storms' | 'pirates', target?: string) {
    for (const c of this.crew) {
      const w = c.wish;
      if (!w || w.done || w.kind !== kind || c.status !== 'aboard' || (w.target && w.target !== target)) continue;
      w.got++;
      if (w.got >= w.need) {
        w.done = true;
        crewXp(c, 200);
        c.morale = 1;
        c.wage = Math.max(1, Math.round(c.wage * 0.8));
        this.addXp(60, 'a crewman\'s wish');
        this.hooks.toast(`${c.name}'s wish is granted. "I'll sail with you to the end of the world, Captain." (They'll work for less, too.)`);
      }
    }
  }

  /** Good news lifts the crew. */
  private cheer(n: number) {
    for (const c of this.crew) if (c.status === 'aboard') c.morale = Math.min(1, c.morale + n);
  }

  /** Hour by hour at sea: a cook keeps spirits up; without one they sag. Too low and they mutiny. */
  private crewMood(ship: Ship) {
    const hour = Math.floor(this.hooks.hours());
    if (hour === this.moraleHour) return;
    const first = this.moraleHour < 0;
    this.moraleHour = hour;
    if (first || this.portAt(ship.pos)) return;
    const aboard = this.crew.filter((c) => c.status === 'aboard');
    if (!aboard.length) return;
    const cook = aboard.some((c) => c.role === 'cook');
    for (const c of aboard) c.morale = Math.max(0, Math.min(1, c.morale + (cook ? 0.02 : -0.015) + this.perks.morale * 0.2 + ship.stats.morale * 0.02));
    const avg = aboard.reduce((a, c) => a + c.morale, 0) / aboard.length;
    if (!this.mutiny && avg < 0.22 && aboard.filter((c) => c.hire === 'permanent').length >= 2) {
      this.mutiny = true;
      this.hooks.toast('The crew have downed tools! Nobody will touch a rope until they\'re paid a bonus (the cabin) or brought into port.');
    }
  }

  /** The hull on the slipway, and her launch. */
  private showSlip() {
    if (this.slipModel && !this.commission) {
      this.slipModel.dispose();
      this.slipModel = null;
    }
    if (!this.commission || this.slipModel) return;
    const [, hc, tc] = HULL_COLOURS[this.commission.colour];
    const s = new Ship(this.scene, this.commission.hull, STOCK_FIT(), { name: 'On the slipway', hullColor: hc, trim: tc });
    s.owner = 'npc';
    s.sailSet = 0;
    s.yaw = Math.PI / 2 - 0.05;
    s.pos.set(AURELLE.drydock[0], 0, AURELLE.drydock[1]);
    s.place();
    s.group.position.y = 3 + 1.2;
    this.slipModel = s;
  }

  private updateSlipway() {
    const c = this.commission;
    if (!c || this.hooks.hours() < c.ready) return;
    this.commission = null;
    this.showSlip();
    if (this.records.length >= 4) {
      this.hooks.toast('Barrow has launched your new hull, but your fleet is full: he\'ll hold her for you. (Sell a ship and ask him.)');
      this.commission = { ...c, ready: this.hooks.hours() + 1 };
      return;
    }
    const r = this.buy(c.hull, c.colour);
    this.hooks.toast(`Your new ${HULLS[c.hull].name}, ${the(r.name)}, slides down the slipway to cheers! She's waiting at a berth in Port Aurelle.`);
    this.hooks.save();
  }

  private paintMenu(r: ShipRecord, ship: Ship, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const SAILS: [string, number][] = [['Plain canvas', 0xece0c4], ['Snow white', 0xf8f6f0], ['Crimson', 0xb83a2e], ['Sable black', 0x2a2a2e], ['Crown blue', 0x3a5a9a], ['Saffron', 0xe0b040], ['Sea green', 0x4a8a6a]];
    const FLAGS: [string, number][] = [['Cresha red', 0xb8402e], ['Aurelle gold', 0xd8b060], ['Crown blue', 0x2f5f9a], ['Black', 0x141414], ['Emerald', 0x3a8a4a]];
    const NAMES = ['Sea Lark', 'Dawn Runner', 'Gull\'s Pride', 'Salt Rose', 'Wavecutter', 'Tidewalker', 'Silver Wake', 'Kestrel', 'Morning Star', 'The Brave Herring', 'Stormpetrel', 'Lady of the Isles', 'Fortune\'s Favour', 'The Wandering Star', 'Cresha\'s Hope', 'The Sea Wolf\'s Bane'];
    const pay = () => {
      if (this.hooks.gold() < 60) { show('Sixty gold for the paint and the men\'s time.', [{ label: 'Back.', run: back }]); return false; }
      this.hooks.addGold(-60);
      return true;
    };
    const apply = () => {
      ship.repaint(r.hullColor, r.trim, r.sail, r.flag);
      ship.name = r.name;
      this.syncRecord(ship);
      this.hooks.save();
      this.paintMenu(r, ship, show, back);
    };
    show(`${the(r.name, 'T')}. What'll it be?`, [
      { label: 'Hull paint', run: () => show('Her hull?', [...HULL_COLOURS.map(([name, hc, tc]) => ({ label: name, run: () => { if (pay()) { r.hullColor = hc; r.trim = tc; apply(); } } })), { label: 'Back.', run: () => this.paintMenu(r, ship, show, back) }]) },
      { label: 'Sail colour', run: () => show('Her canvas?', [...SAILS.map(([name, c]) => ({ label: name, run: () => { if (pay()) { r.sail = c; apply(); } } })), { label: 'Back.', run: () => this.paintMenu(r, ship, show, back) }]) },
      { label: 'Pennant', run: () => show('Her pennant?', [...FLAGS.map(([name, c]) => ({ label: name, run: () => { if (pay()) { r.flag = c; apply(); } } })), { label: 'Back.', run: () => this.paintMenu(r, ship, show, back) }]) },
      { label: 'A new name on her stern', run: () => show('What shall I letter on her stern?', [...NAMES.filter((n) => !this.records.some((x) => x.name === n)).slice(0, 9).map((n) => ({ label: n, run: () => { if (pay()) { r.name = n; apply(); } } })), { label: 'Back.', run: () => this.paintMenu(r, ship, show, back) }]) },
      { label: 'Done.', run: back },
    ]);
  }

  // ---- life on the sea: events, treasure, pearl beds ----------------------------------------------

  /** Raise a sea event (encounters; tests). */
  startEvent(id: SeaEventId) {
    const ship = this.current;
    if (!ship) return null;
    this.event?.dispose();
    this.event = makeSeaEvent(id, this.scene, this.fx, ship, this.perks.bigGame);
    return this.event;
  }

  private updateEvent(dt: number, ship: Ship | null) {
    const ev = this.event;
    if (ev) {
      ev.update(dt, ship, this.eventCtx());
      if (ev.done || ship === null) {
        ev.dispose();
        this.event = null;
      }
      return;
    }
    if (!ship || this.regatta.race || Math.abs(ship.speed) < 1 || this.portAt(ship.pos)) return;
    if (this.pirates.some((p) => !p.ship.sunk && p.state !== 'flee') || this.beast || this.serpent) return;
    this.eventT -= dt;
    if (this.eventT > 0) return;
    const danger = dangerAt(ship.pos.x, ship.pos.z);
    this.eventT = 60 + seaRandom() * 60 - Math.min(20, danger * 4);
    const storm = Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z));
    const hour = this.hooks.hours() % 24;
    const night = hour > 20.5 || hour < 5;
    const weights: [SeaEventId, number][] = [
      ['flotsam', 2.5],
      ['bottle', 1.2],
      ['waterspout', storm > 0.3 || danger >= 2.5 ? 1.5 : 0],
      ['bloom', night && danger >= 1 && danger <= 4.5 ? 2.5 : 0],
      ['survivors', danger >= 1 ? 1.2 : 0],
      ['shoal', this.perks.shoalSight ? 4 : 2],
    ];
    let r = seaRandom() * weights.reduce((a, [, w]) => a + w, 0);
    const pick = weights.find(([, w]) => (r -= w) <= 0)?.[0] ?? 'flotsam';
    this.startEvent(pick);
  }

  private eventCtx(): EventCtx {
    return {
      toast: (m) => this.hooks.toast(m),
      shake: (n) => this.hooks.shake(n),
      xp: (n, why) => this.addXp(n, why),
      gold: (n) => this.hooks.addGold(n),
      give: (id, n) => this.hooks.give(id, n),
      stow: (good, n) => {
        const s = this.current;
        if (!s) return 0;
        const k = Math.max(0, Math.min(n, s.stats.cargo - this.holdUsed(s)));
        if (k) { const h = this.holdOf(s); h[good] = (h[good] ?? 0) + k; }
        return k;
      },
      rescue: () => {
        const room = this.current ? HULLS[this.current.hull].crewMax + this.perks.berths : 0;
        if (this.crew.filter((c) => c.hire === 'permanent').length < room && seaRandom() < 0.6) {
          const c = candidates(this.hooks.day() * 7 + Math.floor(seaRandom() * 99), 1)[0];
          this.crew.push({ ...c, status: 'aboard', morale: 0.95, wage: Math.round(c.wage * 0.6) });
          this.spawnCrewActors();
          return `${c.name}, a ${ROLE_INFO[c.role].name.toLowerCase()}, swears to sail with you for half pay.`;
        }
        this.hooks.addGold(140);
        return 'A merchant and his clerk: they press 140 gold on you when you reach port.';
      },
      treasure: (near) => {
        const site = treasureSite(near);
        const t: Treasure = { id: 't-' + Date.now().toString(36), ...site, found: false };
        this.treasures.push(t);
        this.showTreasure(t);
        const d = Math.hypot(t.x - near.x, t.z - near.z);
        const b = Math.round(((Math.atan2(t.x - near.x, -(t.z - near.z)) * 180) / Math.PI + 360) % 360);
        this.hooks.toast(`The map marks ${t.kind === 'dig' ? 'a beach' : 'a spot on the seabed'} ${(d / 1000).toFixed(1)} km away, bearing ${b}°. It's on your chart now.`);
      },
      bigGame: this.perks.bigGame,
      shoalSight: this.perks.shoalSight,
    };
  }

  private showTreasure(t: Treasure) {
    if (t.found || this.treasureMeshes.has(t.id)) return;
    const g = new THREE.Group();
    if (t.kind === 'dig') {
      // An X of stones on the sand.
      for (const a of [0.785, -0.785]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.35), new THREE.MeshStandardMaterial({ color: 0x8a8070 }));
        bar.rotation.y = a;
        g.add(bar);
      }
      g.position.set(t.x, heightAt(t.x, t.z) + 0.05, t.z);
    } else {
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: 0x6a4a2a }));
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x5a3a22 }));
      lid.rotation.z = Math.PI / 2;
      lid.position.y = 0.4;
      g.add(chest, lid);
      g.position.set(t.x, heightAt(t.x, t.z) + 0.4, t.z);
    }
    this.scene.add(g);
    this.treasureMeshes.set(t.id, g);
  }

  private clearTreasures() {
    for (const m of this.treasureMeshes.values()) this.scene.remove(m);
    this.treasureMeshes.clear();
  }

  private openTreasure(t: Treasure) {
    t.found = true;
    const m = this.treasureMeshes.get(t.id);
    if (m) this.scene.remove(m);
    this.treasureMeshes.delete(t.id);
    const gold = 220 + Math.floor(seaRandom() * 380);
    this.hooks.addGold(gold);
    const items: [string, number][] = [['greaterHealthPotion', 1], ['waterBreathingDraught', 1], ['pearl', 3], ['sirenPearl', 1]];
    const [id, n] = items[Math.floor(seaRandom() * items.length)];
    this.hooks.give(id, n);
    this.addXp(70, 'found buried treasure');
    this.hooks.toast(t.kind === 'dig' ? `Your spade strikes wood: a sea chest! ${gold} gold and more inside.` : `The chest's lock is rusted through. Inside, ${gold} gold and more.`);
    this.hooks.save();
  }

  /** Oyster beds in the warm shallows round a harbour. */
  private seedPearlBeds(ip: IslandPort) {
    const [lx, lz] = ip.def.land;
    let n = 0;
    for (let r = 70; r < 320 && n < 3; r += 25) {
      for (let k = 0; k < 16 && n < 3; k++) {
        const a = (k / 16) * Math.PI * 2 + r * 0.37;
        const x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r;
        const depth = SEA_LEVEL - heightAt(x, z);
        if (depth < 3.5 || depth > 12) continue;
        if (this.pearlBeds.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 60)) continue;
        const g = new THREE.Group();
        const shell = new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.6 });
        for (let j = 0; j < 7; j++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), shell);
          s.scale.set(1, 0.4, 0.8);
          s.position.set((seaRandom() - 0.5) * 3, 0, (seaRandom() - 0.5) * 3);
          s.rotation.y = seaRandom() * 6;
          g.add(s);
        }
        const y = heightAt(x, z);
        g.position.set(x, y + 0.1, z);
        this.scene.add(g);
        this.pearlBeds.push({ id: `${ip.def.id}-${n}`, pos: new THREE.Vector3(x, y, z), mesh: g });
        n++;
      }
    }
  }

  // ---- the customs cutter -----------------------------------------------------------------------

  private contrabandIn(ship: Ship) {
    const hold = this.holdOf(ship);
    return Object.entries(hold).filter(([g, n]) => n > 0 && GOOD[g]?.contraband);
  }

  private updateCustoms(dt: number, ship: Ship | null) {
    if (ship && !this.customs && !this.customsChecked) {
      const crown = PORTS.find((p) => p.crown && Math.hypot(ship.pos.x - p.zone.x, ship.pos.z - p.zone.z) < 750);
      const wanted = this.company.infamy >= 1;
      if (crown && (wanted || this.contrabandIn(ship).length)) {
        this.customsChecked = true;
        const hour = this.hooks.hours() % 24;
        const chance = wanted ? 1 : 0.7 * (ship.fit.hold >= 2 ? 0.4 : 1) * (hour > 20 || hour < 5 ? 0.55 : 1);
        if (seaRandom() < chance) {
          const dir = new THREE.Vector3(crown.zone.x - ship.pos.x, 0, crown.zone.z - ship.pos.z).normalize();
          this.customs = new CustomsCutter(this.scene, ship.pos.clone().addScaledVector(dir, 220));
          this.hooks.toast('A navy cutter puts out from the harbour flying the customs flag. Heave to for inspection, or run for it!');
        }
      }
    }
    const cu = this.customs;
    if (!cu) return;
    cu.update(dt, ship);
    if (ship && cu.state === 'alongside' && Math.abs(ship.speed) < 3) this.inspect(ship);
    if (cu.state === 'gone') {
      if (!cu.ship.sunk && ship && cu.ship.pos.distanceTo(ship.pos) > 590 && !this.lostCustoms) {
        this.lostCustoms = true;
        this.hooks.toast('You\'ve shaken off the customs cutter.');
      }
      if (!ship || cu.ship.pos.distanceTo(this.player.pos) > 900) {
        cu.dispose();
        this.customs = null;
        this.lostCustoms = false;
      }
    }
  }
  private lostCustoms = false;

  /** The customs men come aboard. */
  inspect(ship: Ship) {
    const cu = this.customs;
    if (cu) {
      cu.state = 'gone';
      this.lostCustoms = true;
    }
    const wanted = this.company.infamy;
    if (wanted >= 1) {
      const fine = Math.min(this.hooks.gold(), Math.round(150 * wanted));
      this.hooks.addGold(-fine); this.company.infamy = 0;
      this.hooks.toast(`"There's a matter of piracy, Captain." The Crown takes ${fine}g for the traders you've robbed, and calls it quits. This time.`);
    }
    const found = this.contrabandIn(ship);
    if (!found.length) return wanted >= 1 ? this.hooks.save() : this.hooks.toast('The customs men poke about the hold and find nothing amiss. They wish you good day.');
    if (ship.fit.hold >= 2 && seaRandom() < 0.75) return this.hooks.toast('The customs men search her stem to stern and find nothing. Your smuggler\'s hold keeps its secrets.');
    const hold = this.holdOf(ship);
    let value = 0;
    for (const [g, n] of found) {
      value += GOOD[g].base * n;
      delete hold[g];
    }
    const fine = Math.min(this.hooks.gold(), Math.round(value * 0.3));
    this.hooks.addGold(-fine);
    this.hooks.toast(`The customs men find your contraband and seize it all, and fine you ${fine}g.`);
    this.hooks.save();
  }

  // ---- the chart: what the sea shows on your map --------------------------------------------------

  /** Map marks: your ships, wrecks, lit lighthouses, storms (Weather Eye), contract ports. */
  seaMarkers() {
    const out: { x: number; z: number; kind: 'ship' | 'wreck' | 'light' | 'storm' | 'dest' | 'treasure' | 'isle'; label?: string }[] = this.lookout.marks();
    const target=this.voyages.target(!!this.hooks.wants?.('sea-course'));if(target)out.push({x:target.x,z:target.z,kind:'dest',label:target.label});
    for (const r of this.records) {
      const sh = this.ships.get(r.id);
      if (sh && !sh.sunk) out.push({ x: sh.pos.x, z: sh.pos.z, kind: 'ship', label: r.name });
    }
    for (const w of this.wrecks) if (!w.searched || this.perks.starReckoning) out.push({ x: w.x, z: w.z, kind: 'wreck', label: `Wreck of ${the(w.name)}` });
    for (const id of this.lit) { const l = this.lighthouses.get(id); if (l) out.push({ x: l.pos.x, z: l.pos.z, kind: 'light', label: `${this.portName(id)} light` }); }
    if (this.perks.weatherEye) for (const c of STORMS) out.push({ x: c.x, z: c.z, kind: 'storm', label: c.kind === 'fog' ? 'Fog' : c.kind === 'squall' ? 'Squall' : 'Gale' });
    for (const c of this.contracts) { const p = PORTS.find((x) => x.id === c.to); if (p) out.push({ x: p.zone.x, z: p.zone.z, kind: 'dest', label: this.contractLabel(c) }); }
    for (const t of this.treasures) if (!t.found) out.push({ x: t.x, z: t.z, kind: 'treasure', label: t.kind === 'dig' ? 'Buried treasure' : 'Sunken chest' });
    return out;
  }

  /** Map lines: sea routes between ports you've reached (Charts), currents (Current Lore). */
  seaLines() {
    const out: { pts: [number, number][]; kind: 'route' | 'current' }[] = [];
    if(this.route.route)out.push({pts:this.route.route.points,kind:'route'});
    if (this.perks.charts) {
      const known = PORTS.filter((p) => p.id === 'portAurelle' || this.landfalls.has(p.id));
      for (let i = 0; i < known.length; i++) for (let j = i + 1; j < known.length; j++) out.push({ pts: [[known[i].zone.x, known[i].zone.z], [known[j].zone.x, known[j].zone.z]], kind: 'route' });
    }
    if (this.perks.currentLore) for (const c of CURRENTS) out.push({ pts: c.pts, kind: 'current' });
    return out;
  }

  // ---- the great monsters ---------------------------------------------------------------------

  private trophiesTaken = new WeakSet<SeaBeast>();

  /** Raise a great monster near the ship (encounters, quests, tests). */
  spawnBeast(id: BeastId, at?: THREE.Vector3) {
    const ship = this.current;
    const base = ship ? ship.pos : this.player.pos;
    this.beast?.dispose();
    const danger = dangerAt(base.x, base.z);
    let where = at;
    if (!where) {
      if (id === 'sirens') {
        // Their rocks lie ahead, off the bow.
        const yaw = ship ? ship.yaw : 0;
        where = base.clone().add(new THREE.Vector3(Math.sin(yaw) * 230 + (seaRandom() - 0.5) * 80, 0, Math.cos(yaw) * 230 + (seaRandom() - 0.5) * 80));
      } else if (id === 'leviathan') where = base.clone().add(new THREE.Vector3(140, 0, 60));
      else if (id === 'wyrm') where = base.clone().add(new THREE.Vector3(60, 0, -40));
      else if (id === 'oldTeeth') where = base.clone().add(new THREE.Vector3(30, 0, 30));
      else where = base.clone();
    }
    const b = makeBeast(id, this.scene, this.fx, where, Math.max(1.5, danger));
    if (b instanceof Leviathan) b.onBreach = (dir, size) => { const s = this.current; if (s && s.pos.distanceTo(b.pos) < 400) s.rogue(dir, size); };
    this.beast = b;
    const tell: Record<BeastId, string> = {
      kraken: 'The sea goes black around the hull, and something vast moves beneath it…',
      crab: 'Sand boils up through the shallows. The reef is moving.',
      sirens: 'Fog gathers on the water ahead, and rocks rise out of it.',
      wyrm: 'Something long and winged twists through the storm clouds above you!',
      oldTeeth: 'A fin the size of a door cuts the water, and circles. Old Teeth.',
      leviathan: 'The sea swells ahead as if an island were rising. It is not an island.',
    };
    this.hooks.toast(tell[id]);
    return b;
  }

  /** Which great monster the sea throws at you here, if any. */
  private beastEncounter(ship: Ship, danger: number) {
    if (this.beast || this.serpent) return;
    const depth = SEA_LEVEL - heightAt(ship.pos.x, ship.pos.z);
    const storm = Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z));
    const hour = this.hooks.hours() % 24;
    const region = regionAt(ship.pos.x, ship.pos.z);
    const roll = seaRandom();
    let id: BeastId | null = null;
    if (ship.pos.x > 8500 && danger >= 4.3 && roll < 0.35) id = 'leviathan';
    else if (storm > 0.6 && danger >= 3 && roll < 0.3) id = 'wyrm';
    else if (danger >= 4.1 && depth > 25 && roll < 0.12) id = 'kraken';
    else if ((region === 'shatteredIsles' || danger >= 3.6) && (hour >= 18 || hour < 5) && roll < 0.22) id = 'sirens';
    else if (depth > 3 && depth < 16 && danger >= 1.8 && roll < 0.16) id = 'crab';
    else if (this.perks.oldTeeth && !this.trophies.has('oldTeeth') && danger >= 0.9 && danger <= 2.6 && roll < 0.2) id = 'oldTeeth';
    if (!id) return;
    this.spawnBeast(id);
  }

  private beastCtx(ship: Ship | null): BeastCtx {
    return {
      toast: (m) => this.hooks.toast(m),
      shake: (n) => this.hooks.shake(n),
      crewOverboard: (c) => this.crewOverboard(c),
      crewLost: () => {
        const aboard = this.crew.filter((c) => c.status === 'aboard');
        if (!aboard.length || (this.perks.overboard < 1 && seaRandom() < 0.5)) return null;
        const c = aboard[Math.floor(seaRandom() * aboard.length)];
        c.status = 'lost';
        this.crew = this.crew.filter((x) => x !== c);
        this.spawnCrewActors();
        return c.name;
      },
      weak: this.perks.weakPoint,
      lore: this.perks.monsterLore,
      earplugs: this.hooks.count('waxEarplugs') > 0,
      monster: ship ? ship.stats.monster : 1,
    };
  }

  /** A great monster beaten: its spoils, a trophy, Seamanship. */
  private beastBeaten(b: SeaBeast) {
    const first = !this.trophies.has(b.id);
    this.trophies.add(b.id);
    const loot: Record<BeastId, { items: [string, number][]; gold: number; xp: number; say: string }> = {
      kraken: { items: [['krakenInk', 4]], gold: 2600, xp: 1600, say: 'The Kraken sinks into the deep, its eye dark. Its ink stains the sea for a mile: you fill four gourds.' },
      crab: { items: [['colossusShell', 3]], gold: 900, xp: 700, say: 'The Crab Colossus is dead. You pry three great plates of shell from its back.' },
      sirens: { items: [['sirenPearl', 3]], gold: 300, xp: 600, say: 'On the silent rocks you find the sirens\' hoard: pearls that hum when you hold them.' },
      wyrm: { items: [['wyrmScale', 3]], gold: 1400, xp: 1200, say: 'The Storm Wyrm falls into the sea, and the storm loses its voice. You cut three scales from its hide.' },
      oldTeeth: { items: first ? [['oldTeethJaw', 1]] : [], gold: 1500, xp: 1300, say: 'Old Teeth, the terror of the coastal shelf, is dead at last. Its jaw will hang in your cabin.' },
      leviathan: { items: first ? [['leviathanBone', 2]] : [['leviathanBone', 1]], gold: 0, xp: first ? 3000 : 800, say: 'The barbs you tore from the Leviathan\'s back float up, pale as moonlight. You haul them aboard.' },
    };
    const l = loot[b.id];
    for (const [id, n] of l.items) this.hooks.give(id, n);
    if (l.gold) this.hooks.addGold(l.gold);
    this.hooks.toast(l.say);
    this.addXp(l.xp, `beat ${BEAST_NAMES[b.id]}`);
    this.stats.monsters++;
    this.hooks.signal?.('beast-' + b.id);
    events.emit('deed', { id: 'beast:' + b.id, renown: 2, label: `Beat ${BEAST_NAMES[b.id]}` });
    this.wishProgress('beast');
    this.cheer(0.1);
    this.hooks.save();
  }

  // ---- the craft: rogue waves, weather eye, star sights, currents, the trawl --------------------

  private seaCraft(dt: number, ship: Ship, storm: number, eff: ReturnType<typeof crewEffects>) {
    const pk = this.perks;
    // Rogue waves: in a big storm, now and then a wall of water twice the rest.
    if (storm > 0.5 && !ship.sunk) {
      if (this.rogueWarn > 0) {
        this.rogueWarn -= dt;
        if (this.rogueWarn <= 0) {
          const beam = ship.rogue(this.rogueDir, waveHeight(SEA.amp, storm) * 2);
          this.hooks.shake(beam > 0.55 ? 1 : 0.6);
          const right = new THREE.Vector3(-Math.cos(ship.yaw), 0, Math.sin(ship.yaw));
          for (let k = -3; k <= 3; k++) this.fx.alpha.spawn({ pos: ship.pos.clone().addScaledVector(right, k * 3).setY(SEA_LEVEL + 1), vel: new THREE.Vector3(this.rogueDir.x * 4, 9, this.rogueDir.y * 4), spread: 3, count: 14, life: [0.8, 1.6], size: [0.8, 0.3], color: 0xeef6fa, alpha: 0.85, gravity: 9 });
          if (beam <= 0.55) this.hooks.toast('She climbs the rogue wave and slams down its back. Well met!');
          if (beam <= 0.55) this.addXp(20, 'met a rogue wave');
          else this.crewOverboard(0.6);
        }
      } else {
        this.rogueT -= dt;
        if (this.rogueT <= 0) {
          this.rogueT = 60 + seaRandom() * 70;
          const big = STORM_WAVES[0];
          const d = new THREE.Vector2(big[0], big[1]).normalize();
          this.rogueDir.copy(d);
          this.rogueWarn = 4 + (pk.waveReader ? 2 : 0);
          // Where it comes from, relative to the bow.
          const rel = Math.atan2(Math.sin(Math.atan2(-d.x, -d.y) - ship.yaw), Math.cos(Math.atan2(-d.x, -d.y) - ship.yaw));
          const where = Math.abs(rel) < 0.5 ? 'dead ahead' : Math.abs(rel) > 2.6 ? 'astern' : `off the ${rel > 0 ? 'port' : 'starboard'} ${Math.abs(rel) < 1.6 ? 'bow' : 'quarter'}`;
          this.hooks.toast(`A rogue wave rears out of the storm, ${where}! Turn your bow into it!`);
        }
      }
    } else this.rogueWarn = 0;
    // A star sight at night: where you are, by the heavens.
    const hour = this.hooks.hours() % 24;
    const day = this.hooks.day();
    if (pk.starReckoning && (hour > 21 || hour < 4.5) && this.starDay !== day && this.atHelm) {
      this.starDay = day;
      const km = (Math.hypot(ship.pos.x - PORTS[0].zone.x, ship.pos.z - PORTS[0].zone.z) / 1000).toFixed(1);
      this.hooks.toast(`A star sight: ${km} km from Port Aurelle, and true to your reckoning.`);
      this.addXp(15);
    }
    // Currents: the first time you ride one, it's yours.
    if (ship.currentId && !this.knownCurrents.has(ship.currentId)) {
      this.knownCurrents.add(ship.currentId);
      const c = CURRENTS.find((x) => x.id === ship.currentId);
      this.hooks.toast(`You've found ${c?.name ?? 'a current'}: the sea itself carries you here.`);
      this.addXp(30, 'found a current');
    }
    if (ship.currentSpeed > 0.4 && seaRandom() < dt * (pk.currentLore ? 6 : 2)) {
      // Streaks on the water where it runs.
      const a = seaRandom() * Math.PI * 2, r = 10 + seaRandom() * 40;
      this.fx.alpha.spawn({ pos: new THREE.Vector3(ship.pos.x + Math.cos(a) * r, SEA_LEVEL + 0.15, ship.pos.z + Math.sin(a) * r), spread: 1.5, count: pk.currentLore ? 6 : 3, life: [1.2, 2.2], size: [0.5, 0.2], color: 0xeaf6fa, alpha: 0.5, gravity: 0 });
    }
    // The trawl: sail slow with the net out and the sea fills it.
    if (pk.trawl && ship.hull !== 'skiff' && ship.sailSet > 0.2 && Math.abs(ship.speed) > 0.6 && Math.abs(ship.speed) < 4.5) {
      this.trawlT += dt * (pk.baitLore ? 1.4 : 1) * this.shoalBoost(ship);
      if (this.trawlT > 45) {
        this.trawlT = 0;
        const pool = FISH.filter((f) => f.water.includes('sea') && !f.bigGame && (f.rarity > 0 || (pk.deepTables && f.deep && dangerAt(ship.pos.x, ship.pos.z) > 1.5)));
        const w = pool.map((f) => (f.deep ? 1.2 : f.rarity));
        let r = seaRandom() * w.reduce((a, b) => a + b, 0);
        const fish = pool.find((_, i) => (r -= w[i]) <= 0) ?? pool[0];
        this.hooks.give(fish.id, 1);
        this.hooks.toast(`The trawl comes up heavy: a ${fish.name}.`);
        this.addXp(4);
      }
    }
    void eff;
    void BASE_WAVES;
    void windAt;
  }

  /** A shoal under the keel fills the trawl three times as fast (sea events add shoals). */
  shoalBoost(ship: Ship) {
    return this.event instanceof Shoal && this.event.contains(ship.pos) ? 3 : 1;
  }

  // ---- the HUD (every rendered frame) --------------------------------------------------------

  frame(dt: number) {
    const ship = this.current;
    this.skipper.frame(dt, ship && !this.inCabin ? ship : null, this.audible());
    this.hud.setBreath(this.player.breath, this.player.underwater);
    this.glassView.show(this.spyglass && !!ship, ship ? this.lookout.caption(ship) : null);
    if(this.player.swimming) return this.hud.swim(this.player.stamina/this.player.maxStamina,this.player.diveDepth,this.player.sprinting,!!this.lastShipNear(),this.swimHints());
    if (!ship || this.inCabin) return this.hud.hide();
    Battery.see(this.cam.camera);
    const eff = crewEffects(this.crew, ship.thrown);
    const w = { dir: SEA.windDir };
    const windYaw = Math.atan2(w.dir.x, w.dir.y);
    const lvl = seamanshipLevel(this.xp);
    if (!ship.anchored) this.skiffHints = Math.max(0, this.skiffHints - dt);
    this.hud.update(dt, {
      small: this.skiffReadout(ship),
      name: ship.name, hull: ship.def.name,
      rowboat:ship.hull==='rowboat', order:this.ctl.sail, advanced:this.settings.advanced, units:this.settings.units, travelMode:this.travelMode,
      modeLabel:this.travelMode==='rowing'?'At the oars':this.atHelm?'At the helm':'On deck',
      destination:this.regatta.race?this.regatta.notes(ship).join(' · '):this.voyages.description(ship,!!this.hooks.wants?.('sea-course'))??(!ship.anchored&&!this.route.route&&!this.hooks.waypoint?.()?'':this.navigationReadout(ship)),
      warning:this.warning(ship), ammunition:SHOT_NAMES[this.shot], target:this.targetReadout(ship),
      tether:this.gunnery.tetheredTo(ship)?`Harpoon attached · ${Math.round(this.gunnery.tetheredTo(ship)!.len)} m · Hold ${this.key('offhand')} to reel · ${this.key('seaCut')} release`:'',
      hints:this.helmHints()+(ship.stats.harpoon?` · ${this.key('offhand')} harpoon / reel`:'')+(this.shotKinds().length>1?` · ${this.key('seaShot')} ammunition`:'')+(this.perks.windcaller?' · Y windcall':'')+(this.perks.fullPress?' · U full press':''),
      danger: dangerAt(ship.pos.x, ship.pos.z), dangerName: DANGER_NAMES[Math.min(5, Math.round(dangerAt(ship.pos.x, ship.pos.z)))],
      heading: ship.yaw, windRel: windYaw - ship.yaw, windSpeed: ship.windSpeed, knots: Math.abs(ship.speed) * 1.94, point: POINT_NAMES(ship.offWind), trim: ship.trim, assisted: this.assisted,
      sail: ship.sailSet, reefed: ship.reefed, anchored: ship.anchored, sections: ship.sections.map((h) => h / ship.stats.hull), sails: ship.sailHp / ship.stats.sails, water: ship.water,
      waves: waveHeight(SEA.amp, Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z))), rated: ship.stats.seaworthy * (1 + this.skill * 0.35), storm: Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z)),
      guns: ship.stats.guns, reload: [this.reload[-1], this.reload[1]], harpoon: ship.stats.harpoon > 0, crew: eff.hands, crewMin: ship.def.crewMin, morale: eff.morale,
      courseError: ship.kick, atHelm: this.atHelm, level: lvl.level, xpFrac: lvl.frac,
      notes: this.helmNotes(ship), skiff: ship.small || ship.hull === 'sloop',
      extraKeys: [this.shotKinds().length > 1 && ship.fit.guns > 1 ? 'T change shot' : '', this.perks.windcaller ? `Y call the wind${this.windCd > 0 ? ` (${Math.ceil(this.windCd / 60)}m)` : ''}` : '', this.perks.fullPress ? `U full press${this.pressCd > 0 ? ` (${Math.ceil(this.pressCd)}s)` : ''}` : ''].filter(Boolean).join(' · '),
    });
  }

  /** The helm's extra lines: what the Navigator and Helmsman know, and what's happening. */
  private helmNotes(ship: Ship) {
    const out: string[] = [];
    const pk = this.perks;
    const deg = (a: number) => Math.round(((a * 180) / Math.PI + 360) % 360);
    // Bearing on the map: 0 is north (-z), 90 east (+x).
    const bearing = (dx: number, dz: number) => deg(Math.atan2(dx, -dz));
    if (pk.compass) {
      out.push(`Heading ${bearing(Math.sin(ship.yaw), Math.cos(ship.yaw))}°`);
      const wp = this.hooks.waypoint?.();
      if (wp) {
        const d = Math.hypot(wp.x - ship.pos.x, wp.z - ship.pos.z);
        out.push(`Pin bears ${bearing(wp.x - ship.pos.x, wp.z - ship.pos.z)}°, ${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}`);
      }
    }
    const storm = Math.max(SEA.storm, cellStormAt(ship.pos.x, ship.pos.z));
    if (pk.waveReader && ship.thrown > 0.1) {
      // Meet the seas on the bow quarter: 30-45 degrees off where they come from.
      const big = storm > 0.3 ? STORM_WAVES[0] : BASE_WAVES[0];
      const from = Math.atan2(-big[0], -big[1]);
      const rel = Math.atan2(Math.sin(from - ship.yaw), Math.cos(from - ship.yaw));
      const off = Math.abs(rel) * (180 / Math.PI);
      out.push(off >= 25 && off <= 50 ? 'Seas on the bow quarter: well met.' : off < 25 ? 'Seas dead ahead: bear off a little.' : `Seas ${off > 120 ? 'astern' : 'abeam'}: turn ${rel > 0 ? 'left (A)' : 'right (D)'} to meet them.`);
    }
    out.push(...this.regatta.notes(ship));
    if (ship.surge > 0.1) out.push(`Surfing +${Math.round(ship.surge * 100)}%`);
    if (ship.currentSpeed > 0.4) out.push(`In ${CURRENTS.find((c) => c.id === ship.currentId)?.name ?? 'a current'} (${(ship.currentSpeed * 1.94).toFixed(1)} kn)`);
    if (this.windT > 0) out.push(`Called wind: ${Math.ceil(this.windT)}s`);
    if (ship.pressT > 0) out.push(`Full press: ${Math.ceil(ship.pressT)}s`);
    if (this.lashed !== null && !this.atHelm) out.push('Helm lashed: holding her course.');
    if (ship.stats.guns && ship.fit.guns > 1) out.push(`Guns loaded with ${SHOT_NAMES[this.shot].toLowerCase()}`);
    if (ship.fit.guns === 1) out.push('Swivel guns: aim over either rail and click');
    const line = this.gunnery.tetheredTo(ship);
    if (line) out.push(`<span class="${line.strain > 0.5 ? 'warn' : ''}">On the line: ${Math.round(line.len)} m${line.strain > 0.5 ? ', straining!' : ''} · hold right click to reel, O to cut</span>`);
    if (this.consort) out.push(`Consort ${this.consort.name}: hull ${Math.round(this.consort.ship.hullFrac * 100)}%`);
    if (ship.fire > 0) out.push('<span class="warn">FIRE ABOARD!</span>');
    if (this.rogueWarn > 0) out.push('<span class="warn">ROGUE WAVE!</span>');
    return out;
  }

  // ---- port services (dialogue options) -----------------------------------------------------

  /** Dockmaster Mira: boats for hire by the day, and returning them. */
  miraOptions(show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const out: { label: string; run: () => void }[] = [{label:'Training course and coastal jobs',run:()=>this.coastalJobs()},{label:'Ship controls, swimming and navigation',run:()=>this.openOrders()}];
    const hire = (hull: HullId) => {
      const d = HULLS[hull];
      const cost = d.rent + d.deposit;
      if (this.hooks.gold() < cost) return show(`${d.rent}g for the day and ${d.deposit}g deposit, love. You're short.`, [{ label: 'Back.', run: back }]);
      this.hooks.addGold(-cost);
      this.rent(hull);
      this.hooks.close();
      this.hooks.toast(`The ${d.name} is yours until 8 tomorrow, at the end of the wharf. Board her (E). Bring her back for your deposit.`);
    };
    if (!this.rental) {
      out.push({ label: `Hire a skiff for the day — ${HULLS.skiff.rent}g (+${HULLS.skiff.deposit}g deposit)`, run: () => hire('skiff') });
      out.push({ label: `Hire the fishing sloop — ${HULLS.sloop.rent}g (+${HULLS.sloop.deposit}g deposit)`, run: () => hire('sloop') });
      if (this.level >= 5) out.push({ label: `Hire a cutter — ${HULLS.cutter.rent}g (+${HULLS.cutter.deposit}g deposit)`, run: () => hire('cutter') });
    } else {
      out.push({ label: 'About my hired boat…', run: () => show(`Due back by 8 on day ${Math.floor(this.rental!.until / 24)}. Sail her into the harbour and dock (E) and I'll give you your deposit back.`, [{ label: 'Right.', run: back }]) });
    }
    out.push(...this.regatta.options(show, back));
    out.push({ label: 'Sailing lessons', run: () => show('W and S set and take in the sail. A and D steer. You can\'t sail straight into the wind: zig-zag across it. Fastest with the wind on your beam. Reef (R) when it blows hard, and meet big waves on the bow quarter, never side-on. The further out you go the rougher it gets: past the harbour mouth you\'re in Coastal Waters, then the Open Sea, and beyond that, well. Upgrade your boat or learn your trade before you go far.', [{ label: 'Thanks, Mira.', run: back }]) });
    return out;
  }

  /** Old Maud Reeve at the Crown Quay: a skiff for the capital's river. */
  ferryOptions(show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    if (this.rental) return [];
    const d = HULLS.skiff;
    return [{
      label: `Hire a skiff for the river \u2014 ${d.rent}g (+${d.deposit}g deposit)`,
      run: () => {
        if (this.hooks.gold() < d.rent + d.deposit) return show('Coin first, dearie.', [{ label: 'Back.', run: back }]);
        this.hooks.addGold(-(d.rent + d.deposit));
        this.rent('skiff', 'crownQuay');
        this.hooks.close();
        this.hooks.toast('The skiff is tied up off the quay. Board her (E). The river runs south to the sea.');
      },
    }];
  }

  /** The Aurelle Shipwrights: hulls, upgrades, repairs, paint. */
  shipwrightOptions(show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const here = this.ownedShips().filter(({ ship }) => ship && !ship.sunk && this.portAt(ship.pos)?.id === 'portAurelle');
    const out: { label: string; run: () => void }[] = [];
    out.push({
      label: 'Buy a ship',
      run: () => show(`Every hull here was laid on my slipway. Seamanship ${this.level} lets you command up to a ${HULLS[[...HULL_ORDER].reverse().find((h) => HULLS[h].level <= this.level) ?? 'skiff'].name}.`, [
        ...HULL_ORDER.map((h) => {
          const d = HULLS[h];
          const ok = this.level >= d.level;
          return {
            label: `${d.name} — ${d.price}g${ok ? '' : ` (Seamanship ${d.level})`} · ${d.desc}`,
            run: () => {
              if (!ok) return show(`You'd drown her and yourself. Come back at Seamanship ${d.level}.`, [{ label: 'Back.', run: back }]);
              if (this.records.length >= 4) return show('Four ships is a fleet. Sell one first (the harbourmaster handles that).', [{ label: 'Back.', run: back }]);
              if (this.hooks.gold() < d.price) return show(`${d.price} gold. Not a copper less: oak doesn't grow on trees. Well, it does, but slowly.`, [{ label: 'Back.', run: back }]);
              show('What colours will she wear?', HULL_COLOURS.map(([name], i) => ({
                label: name,
                run: () => {
                  this.hooks.addGold(-d.price);
                  const r = this.buy(h, i);
                  this.hooks.close();
                  this.hooks.toast(`${the(r.name, 'T')} is yours! She's at a berth off the quay. Walk out along the pier and board her (E).`);
                  this.hooks.save();
                },
              })));
            },
          };
        }),
        { label: 'Not today.', run: back },
      ]),
    });
    if (!this.commission) {
      out.push({
        label: 'Commission a new hull (15% off, launched in a day)',
        run: () => show('Build her on my slipway, to your order. Pay now; she\'s launched by this time tomorrow.', [
          ...HULL_ORDER.filter((h) => h !== 'skiff').map((h) => {
            const d = HULLS[h];
            const cost = Math.round(d.price * 0.85);
            return {
              label: `${d.name} — ${cost}g${this.level < d.level ? ` (Seamanship ${d.level})` : ''}`,
              run: () => {
                if (this.level < d.level) return show(`Come back at Seamanship ${d.level}.`, [{ label: 'Back.', run: back }]);
                if (this.records.length >= 4) return show('Four ships is a fleet. Sell one first.', [{ label: 'Back.', run: back }]);
                if (this.hooks.gold() < cost) return show(`${cost} gold, Captain.`, [{ label: 'Back.', run: back }]);
                show('And her colours?', HULL_COLOURS.map(([name], i) => ({
                  label: name,
                  run: () => {
                    this.hooks.addGold(-cost);
                    this.commission = { hull: h, colour: i, ready: this.hooks.hours() + 24 };
                    this.showSlip();
                    this.hooks.close();
                    this.hooks.toast(`Barrow's men lay the keel of your ${d.name} on the slipway. She'll be launched by this time tomorrow.`);
                    this.hooks.save();
                  },
                })));
              },
            };
          }),
          { label: 'Back.', run: back },
        ]),
      });
    } else out.push({ label: `Your ${HULLS[this.commission.hull].name} on the slipway`, run: () => show(`She'll be launched in about ${Math.max(1, Math.ceil(this.commission!.ready - this.hooks.hours()))} hours. The planking's nearly done.`, [{ label: 'Good.', run: back }]) });
    if (here.length) {
      out.push({
        label: 'Paint, canvas and colours — 60g',
        run: () => show('Which ship?', [...here.map(({ r, ship }) => ({ label: r.name, run: () => this.paintMenu(r, ship!, show, back) })), { label: 'Back.', run: back }]),
      });
      out.push({
        label: 'Upgrade a ship',
        run: () => show('Which ship?', [...here.map(({ r, ship }) => ({ label: `${r.name} (${HULLS[r.hull].name})`, run: () => this.upgradeMenu(r, ship!, show, back) })), { label: 'Back.', run: back }]),
      });
      out.push({
        label: 'Repair',
        run: () => {
          const jobs = here.map(({ r, ship }) => {
            const s = ship!;
            const dmg = 1 - (s.hullFrac * 3 + s.sailHp / s.stats.sails) / 4;
            const cost = Math.round(dmg * HULLS[r.hull].price * 0.2 + s.water * 30 + (s.wounds?.spars ?? 0) * HULLS[r.hull].price * 0.12);
            return { r, s, cost };
          }).filter((j) => j.cost > 0);
          if (!jobs.length) return show('Not a plank out of place. Off you go.', [{ label: 'Back.', run: back }]);
          show('My carpenters can have her right by the evening tide.', [...jobs.map((j) => ({
            label: `${j.r.name} — ${j.cost}g`,
            run: () => {
              if (this.hooks.gold() < j.cost) return show('Gold first, then nails.', [{ label: 'Back.', run: back }]);
              this.hooks.addGold(-j.cost);
              j.s.repairAll();
              j.s.fire = 0;
              this.syncRecord(j.s);
              this.hooks.close();
              this.hooks.toast(`${the(j.r.name, 'T')} is sound again.`);
              this.hooks.save();
            },
          })), { label: 'Back.', run: back }]);
        },
      });
    }
    return out;
  }

  private upgradeMenu(r: ShipRecord, ship: Ship, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const hullIdx = HULL_ORDER.indexOf(r.hull);
    const lines = SLOTS.map((slot) => `${UPGRADES[slot].label}: ${UPGRADES[slot].tiers[r.fit[slot]].name}`).join(' · ');
    show(`${the(r.name, 'T')}. ${lines}`, [
      ...SLOTS.map((slot) => {
        const next = UPGRADES[slot].tiers[r.fit[slot] + 1];
        if (!next) return null;
        const fits = (next.minHull ?? 0) <= hullIdx && !(slot === 'guns' && HULLS[r.hull].guns === 0) && !(slot === 'harpoon' && HULLS[r.hull].harpoons === 0);
        return {
          label: `${UPGRADES[slot].label}: ${next.name} — ${next.price}g${next.needs ? ` + ${next.needs[1]} ${needName(next.needs[0])}` : ''}${fits ? '' : ' (needs a bigger hull)'}`,
          run: () => {
            if (!fits) return show('She hasn\'t the frame for it. A bigger hull would.', [{ label: 'Back.', run: back }]);
            if (this.hooks.gold() < next.price) return show(`${next.price} gold for ${next.name}.`, [{ label: 'Back.', run: back }]);
            if (next.needs && this.hooks.count(next.needs[0]) < next.needs[1]) return show(`I need ${next.needs[1]} ${needName(next.needs[0])} for that. Bring them and I'll fit it.`, [{ label: 'Back.', run: back }]);
            this.hooks.addGold(-next.price);
            if (next.needs) this.hooks.take(next.needs[0], next.needs[1]);
            r.fit = { ...r.fit, [slot]: r.fit[slot] + 1 } as Fit;
            ship.refit(r.fit);
            this.syncRecord(ship);
            this.hooks.toast(`${next.name} fitted to ${the(r.name)}. ${next.desc}`);
            this.hooks.save();
            this.upgradeMenu(r, ship, show, back);
          },
        };
      }).filter((x): x is { label: string; run: () => void } => !!x),
      { label: 'Done.', run: back },
    ]);
  }

  /** A harbourmaster (any port): contracts, your ships, fetching one here, selling one, consorts. */
  harbourOptions(show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void, portId = 'portAurelle') {
    const out: { label: string; run: () => void }[] = [];
    const port = PORTS.find((p) => p.id === portId) ?? PORTS[0];
    // The Maritime Guild's board, and anything due here.
    for (const c of this.contracts.filter((c) => c.to === portId)) {
      out.push({ label: `Deliver: ${this.contractLabel(c)}`, run: () => this.deliver(c, show, back) });
    }
    out.push({ label: 'The Maritime Guild\'s contracts', run: () => this.contractsMenu(portId, show, back) });
    if (portId === 'portAurelle' && this.perks.fleetSignal && !this.consortHired && !this.consort) {
      out.push({
        label: 'Hire a consort ship for your next voyage — 450g',
        run: () => {
          if (this.hooks.gold() < 450) return show('The Steadfast\'s captain wants his fee first.', [{ label: 'Back.', run: back }]);
          this.hooks.addGold(-450);
          this.consortHired = true;
          this.hooks.close();
          this.hooks.toast('The brigantine Steadfast will sail with you on your next voyage.');
        },
      });
    }
    if (!this.records.length) return out;
    out.push({
      label: 'My ships',
      run: () => show(this.records.map((r) => {
        const sh = this.ships.get(r.id);
        const at = PORTS.find((p) => p.id === r.port);
        const where = at ? at.name : `at anchor ${(Math.hypot((sh?.pos.x ?? r.x) - port.zone.x, (sh?.pos.z ?? r.z) - port.zone.z) / 1000).toFixed(1)} km from here`;
        const h = r.cargo ? Object.values(r.cargo).reduce((x, y) => x + y, 0) : 0;
        return `${r.name} (${HULLS[r.hull].name}): ${where}, hull ${Math.round((sh?.hullFrac ?? 1) * 100)}%${h ? `, ${h} cargo aboard` : ''}`;
      }).join('. '), [{ label: 'Back.', run: back }]),
    });
    for (const r of this.records.filter((r) => r.port !== portId)) {
      const sh = this.ships.get(r.id);
      if (!sh || sh === this.current) continue;
      const fee = Math.round(40 + Math.hypot(sh.pos.x - port.zone.x, sh.pos.z - port.zone.z) / 25);
      out.push({
        label: `Send a crew to sail ${the(r.name)} here — ${fee}g`,
        run: () => {
          if (this.hooks.gold() < fee) return show('They won\'t row out for less.', [{ label: 'Back.', run: back }]);
          this.hooks.addGold(-fee);
          const [x, z, yaw] = this.freeBerth(port);
          sh.pos.set(x, 0, z);
          sh.yaw = yaw;
          sh.place();
          sh.place();
          r.port = port.id;
          this.syncRecord(sh);
          this.hooks.close();
          this.hooks.toast(`${the(r.name, 'T')} is berthed at ${port.name}.`);
        },
      });
    }
    for (const r of this.records) {
      const sh = this.ships.get(r.id);
      if (!sh || sh === this.current) continue;
      const value = Math.round(HULLS[r.hull].price * 0.55 * sh.hullFrac);
      out.push({
        label: `Sell ${the(r.name)} — ${value}g`,
        run: () => show(`Sell ${the(r.name)} for ${value}g? She won't come back.`, [
          { label: 'Sell her.', run: () => { this.hooks.addGold(value); sh.dispose(); this.ships.delete(r.id); this.records = this.records.filter((x) => x !== r); this.hooks.close(); this.hooks.save(); } },
          { label: 'No.', run: back },
        ]),
      });
    }
    return out;
  }

  /** Rigby, who finds crews: today's sailors, a crew for one voyage, your own crew. */
  brokerOptions(show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const day = this.hooks.day();
    const hiredIds = new Set(this.crew.map((c) => c.id));
    const pool = [...HARBOUR_SAILORS, ...candidates(day, 6)].filter((c) => !hiredIds.has(c.id));
    return [
      {
        label: 'Who\'s looking for a berth?',
        run: () => show('Here\'s who I can vouch for. The ones on the quay and in the Anchor you can meet yourself.', [
          ...pool.slice(0, 10).map((c) => ({ label: `${c.name}: ${ROLE_INFO[c.role].name} ${c.level} — ${c.wage}g a day${c.traits.length ? ' · ' + c.traits.map((t) => TRAIT_INFO[t].split(':')[0]).join(', ') : ''}`, run: () => this.signOn(c, show, back) })),
          { label: 'Back.', run: back },
        ]),
      },
      {
        label: 'Ship\'s stores',
        run: () => show('Odds and ends a captain shouldn\'t sail without.', [
          ...([['waxEarplugs', 'Wax earplugs for the crew (the sirens) — 15g', 15], ['waterBreathingDraught', 'A Draught of Gills (breathe underwater) — 60g', 60]] as [string, string, number][]).map(([id, label, cost]) => ({
            label,
            run: () => {
              if (this.hooks.gold() < cost) return show('Coin first, Captain.', [{ label: 'Back.', run: back }]);
              this.hooks.addGold(-cost);
              this.hooks.give(id, 1);
              this.hooks.toast(label.split(' — ')[0] + ': stowed.');
            },
          })),
          { label: 'Back.', run: back },
        ]),
      },
      {
        label: 'Hire a crew for one voyage',
        run: () => show('Deckhands for a single voyage, paid up front. They go home when you dock.', [
          ...([[2, 25], [4, 55], [8, 120]] as [number, number][]).map(([n, fee]) => ({
            label: `${n} hands — ${fee}g`,
            run: () => {
              if (this.hooks.gold() < fee) return show('Up front, I said.', [{ label: 'Back.', run: back }]);
              this.hooks.addGold(-fee);
              this.crew.push(...dayCrew(n, day).map((c) => ({ ...c, status: 'ashore' as const })));
              this.hooks.close();
              this.hooks.toast(`${n} hands will come aboard with you on your next voyage.`);
            },
          })),
          { label: 'Back.', run: back },
        ]),
      },
      {
        label: 'My crew',
        run: () => {
          if (!this.crew.length) return show('You haven\'t got one, captain.', [{ label: 'Back.', run: back }]);
          show(this.crew.map((c) => `${c.name}, ${ROLE_INFO[c.role].name} ${c.level} (morale ${Math.round(c.morale * 100)}%${c.hire === 'voyage' ? ', this voyage only' : `, ${c.wage}g/day`})${c.wish && !c.wish.done ? `: "${c.wish.say}" (${c.wish.got}/${c.wish.need})` : ''}`).join(' '), [
            ...this.crew.filter((c) => c.hire === 'permanent').map((c) => ({ label: `Let ${c.name} go`, run: () => { this.crew = this.crew.filter((x) => x !== c); this.hooks.toast(`${c.name} shoulders their sea-bag and goes.`); back(); } })),
            { label: 'Back.', run: back },
          ]);
        },
      },
    ];
  }

  /** Talk to a sailor in the harbour: they'll sign on if you pay. */
  sailorOptions(id: string, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    const c = HARBOUR_SAILORS.find((x) => x.id === id);
    if (!c || this.crew.some((x) => x.id === id)) return [];
    return [{ label: `Sign on as my ${ROLE_INFO[c.role].name.toLowerCase()} — ${c.wage}g a day`, run: () => this.signOn(c, show, back) }];
  }

  private signOn(c: CrewMember, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) {
    if (!this.records.length && !this.rental) return show('Sign on to what, a rowing boat? Come back when you\'ve a ship.', [{ label: 'Fair.', run: back }]);
    const room = Math.max(...this.records.map((r) => HULLS[r.hull].crewMax), this.rental ? HULLS[this.rental.hull].crewMax : 0);
    if (this.crew.filter((x) => x.hire === 'permanent').length >= Math.max(room, 2) + this.perks.berths) return show('Your ship\'s full up. Bigger hull, bigger crew.', [{ label: 'Back.', run: back }]);
    this.crew.push({ ...c, status: 'ashore', morale: 0.75 });
    this.hooks.close();
    this.hooks.toast(`${c.name} signs on as your ${ROLE_INFO[c.role].name.toLowerCase()} (${c.wage}g a day): ${ROLE_INFO[c.role].does}.`);
    this.hooks.save();
  }

  // ---- saving ----------------------------------------------------------------------------------

  private syncRecord(ship: Ship) {
    const rec = this.records.find((r) => this.ships.get(r.id) === ship);
    if (rec) {
      rec.x = ship.pos.x;
      rec.z = ship.pos.z;
      rec.yaw = ship.yaw;
      rec.sections = [...ship.sections];
      rec.sails = ship.sailHp;
      rec.water = ship.water;
      rec.fit = ship.fit;
      rec.motion = shipMotion(ship);
      if (!this.portAt(ship.pos)) rec.port = null;
    }
    if (ship.owner === 'rental' && this.rental) {
      Object.assign(this.rental, {
        x: ship.pos.x,
        z: ship.pos.z,
        yaw: ship.yaw,
        sections: [...ship.sections],
        water: ship.water,
        motion: shipMotion(ship),
      });
    }
  }

  toJSON(): SailingSave {
    for (const s of this.ships.values()) this.syncRecord(s);
    const id =
      this.current === this.regatta.race?.mine
        ? 'regatta'
        : this.current
          ? [...this.ships].find(([, s]) => s === this.current)?.[0]
          : this.lastVessel;
    const resumeShip = id === 'regatta' ? this.regatta.race?.mine : id ? this.ships.get(id) : null;
    const local = resumeShip
      ? ((this.boarding?.ship ?? resumeShip).toLocal(this.player.pos).toArray() as [number, number, number])
      : ([0, 0, 0] as [number, number, number]);
    const operationKeys = [
      'consortHired',
      'pirateT',
      'monsterT',
      'wasStorm',
      'windT',
      'rogueT',
      'rogueWarn',
      'wavebroken',
      'starDay',
      'trawlT',
      'tackSaid',
      'thunderAt',
      'swivelT',
      'ramT',
      'customsChecked',
      'supplyHour',
      'eventT',
      'moraleHour',
      'mutiny',
      'windCd',
      'pressCd',
    ];
    const phase = phaseState(this);
    for (const k of Object.keys(phase)) if (!operationKeys.includes(k)) delete phase[k];
    return {
      version: 2,
      escort: this.consort?.snapshot(),
      swimmer: this.player.swimming
        ? {
            depth: this.player.diveDepth,
            breath: this.player.breath,
            stamina: this.player.stamina,
            pos: this.player.pos.toArray() as [number, number, number],
          }
        : undefined,
      race: this.regatta.snapshot(),
      eventState: this.event?.snapshot(),
      operation: { phase, plugs: [...this.plugT], shot: this.shot, routeNext: this.route.next, doneContracts: [...this.doneContracts] },
      floating: this.loot.map((l) => ({ pos: l.pos.toArray() as [number, number, number], gold: l.gold, items: l.items })),
      customsState:
        this.customs && this.customs.state !== 'gone'
          ? {
              pos: this.customs.ship.pos.toArray() as [number, number, number],
              yaw: this.customs.ship.yaw,
              motion: shipMotion(this.customs.ship),
              phase: phaseState(this.customs),
            }
          : undefined,
      sea: saveSeaWeather(),
      stores: { ...this.stores.state },
      voyageMetres: this.voyageMetres,
      encounters: this.encounterSnapshot(),
      route: this.route.route,
      settings: { ...this.settings },
      bindings: structuredClone(this.input.bindings),
      voyages: structuredClone(this.voyages.state),
      runtime: { time: seaRuntime.time, seed: seaRuntime.seed, seaTime: SEA.t },
      resume:
        id && resumeShip && !resumeShip.sunk
          ? {
              id,
              mode: this.travelMode,
              local,
              controls: { ...this.ctl },
              lashed: this.lashed,
              reload: { ...this.reload },
              harpoon: this.harpoonT,
              windCd: this.windCd,
              pressCd: this.pressCd,
            }
          : undefined,
      ships: this.records,
      rental: this.rental,
      crew: this.crew,
      xp: Math.round(this.xp),
      mode: this.mode,
      wrecks: this.wrecks,
      stats: this.stats,
      paidDay: this.paidDay,
      picks: this.picks,
      currents: [...this.knownCurrents],
      trophies: [...this.trophies],
      supply: this.supply,
      contracts: this.contracts,
      landfalls: [...this.landfalls],
      sights: this.lookout.toJSON(),
      company: this.company.toJSON(),
      lit: [...this.lit],
      treasures: this.treasures,
      regatta: this.regatta.toJSON(),
      pearls: this.pearlDay,
      commission: this.commission,
    };
  }

  fromJSON(d: SailingSave | undefined) {
    this.player.vehicle = null;
    this.cam.extra = 0;
    this.cam.seafaring = false;
    this.clearCrewActors();
    this.gunnery.clear();
    this.consort?.dispose();
    this.consort = null;
    for (const s of this.sinkingShips) s.dispose();
    this.sinkingShips.clear();
    for (const p of this.pirates) p.dispose();
    this.pirates = [];
    this.serpent?.dispose();
    this.serpent = null;
    this.beast?.dispose();
    this.beast = null;
    this.boarding = null;
    this.plunderBy = null;
    this.customs?.dispose();
    this.customs = null;
    this.event?.dispose();
    this.event = null;
    for (const o of this.overboard) this.scene.remove(o.mark);
    this.overboard = [];
    this.rental = null;
    this.inCabin = false;

    for (const s of this.ships.values()) s.dispose();
    this.ships.clear();
    this.current = null;
    this.atHelm = false;
    this.pendingSwimmer = d?.swimmer;
    this.pendingResume = d?.resume;
    this.pendingRace = d?.race;
    this.pendingEncounters = d?.encounters;
    this.stores.fromJSON(d?.stores);
    this.voyageMetres = d?.voyageMetres ?? 0;
    restoreSeaWeather(d?.sea);
    this.settings = { ...defaultSeaSettings(), ...d?.settings };
    if (d?.bindings)
      for (const [action, codes] of Object.entries(d.bindings))
        if (action in this.input.bindings && Array.isArray(codes) && codes.length)
          this.input.bindings[action as keyof Input['bindings']] = codes.filter((c) => typeof c === 'string');
    this.voyages.fromJSON(d?.voyages);
    this.route.set(d?.route ?? null);
    if (d?.operation) {
      restorePhase(this, d.operation.phase);
      this.plugT = [...d.operation.plugs];
      this.shot = d.operation.shot;
      this.route.next = Math.min(Math.max(1, d.operation.routeNext), Math.max(1, (this.route.route?.points.length ?? 2) - 1));
      this.doneContracts = new Set(d.operation.doneContracts ?? []);
    }
    for (const l of this.loot) this.scene.remove(l.mesh);
    this.loot = [];
    for (const l of d?.floating ?? []) this.dropLoot(new THREE.Vector3(...l.pos), l.gold, l.items);
    if (d?.customsState) {
      const c = d.customsState;
      this.customs = new CustomsCutter(this.scene, new THREE.Vector3(...c.pos));
      this.customs.ship.yaw = c.yaw;
      restoreMotion(this.customs.ship, c.motion);
      restorePhase(this.customs, c.phase);
    }
    this.pendingEvent = d?.eventState;
    if (d?.runtime) {
      seaRuntime.time = d.runtime.time;
      seaRuntime.seed = d.runtime.seed;
      SEA.t = d.runtime.seaTime;
    }
    if (!d) return;
    this.records = d.ships ?? [];
    this.crew = (d.crew ?? [])
      .filter((c) => c.hire === 'permanent' || (!!d.resume && d.resume.mode !== 'ashore'))
      .map((c) => ({ ...c, status: d.resume && d.resume.mode !== 'ashore' ? c.status : c.status === 'lost' ? 'lost' : 'ashore' }));
    this.xp = d.xp ?? 0;
    this.mode = d.mode ?? 'assisted';
    this.wrecks = d.wrecks ?? [];
    this.stats = d.stats ?? this.stats;
    this.paidDay = d.paidDay ?? -1;
    this.picks = { ...(d.picks ?? {}) };
    this.perkCache = seaPerks(this.picks);
    this.knownCurrents = new Set(d.currents ?? []);
    this.trophies = new Set(d.trophies ?? []);
    this.supply = d.supply ?? {};
    this.contracts = d.contracts ?? [];
    this.landfalls = new Set(d.landfalls ?? []);
    this.lookout.fromJSON(d.sights);
    this.company.fromJSON(d.company);
    this.lit = new Set(d.lit ?? []);
    for (const id of this.lit) this.lightUp(id);
    this.clearTreasures();
    this.treasures = d.treasures ?? [];
    for (const t of this.treasures) this.showTreasure(t);
    this.regatta.fromJSON(d.regatta);
    this.pearlDay = d.pearls ?? {};
    this.commission = d.commission ?? null;
    this.showSlip();
    for (const r of this.records) this.spawn(r);
    for (const w of this.wrecks) this.showWreck(w);
    if (d.rental) {
      this.rental = d.rental;
      const ship = this.spawn({
        id: 'rental',
        hull: d.rental.hull,
        name: 'Hired Boat',
        fit: STOCK_FIT(),
        hullColor: d.rental.hull === 'skiff' ? 0xe6dcc6 : 0x6a4a2a,
        trim: 0x2f7f86,
        sections: d.rental.sections,
        sails: HULLS[d.rental.hull].sails,
        water: d.rental.water,
        x: d.rental.x,
        z: d.rental.z,
        yaw: d.rental.yaw,
        port: d.rental.port,
        cargo: d.rental.cargo,
        motion: d.rental.motion,
      });
      ship.owner = 'rental';
    }
    if (d.escort) {
      const e = d.escort;
      this.consort = new Consort(this.scene, new THREE.Vector3(...e.pos), e.yaw, e.name);
      this.consort.restore(e);
    }
    if (d.runtime) seaRuntime.seed = d.runtime.seed;
  }

  /** Everything off the water (tests). */
  reset() {
    this.fromJSON(undefined);
    this.lookout.fromJSON();
    this.skiffHints = 25; // (a new captain is shown the ropes again)
    this.company.reset();
    this.life.reset();
    this.records = [];
    this.rental = null;
    this.crew = [];
    this.xp = 0;
    this.mode = 'assisted';
    this.reload = { [-1]: 0, [1]: 0 };
    this.harpoonT = 0;
    this.swivelT = 0;
    this.ramT = 0;
    this.windT = 0;
    this.windCd = 0;
    this.pressCd = 0;
    this.tackSaid = -30001;
    this.wasStorm = false;
    this.pirateT = 40;
    this.monsterT = 80;
    this.eventT = 70;
    this.paidDay = -1;
    this.moraleHour = -1;
    this.supplyHour = -1;
    this.customsChecked = false;
    this.voyageMetres = 0;
    this.doneContracts.clear();
    for (const m of this.wreckMeshes.values()) this.scene.remove(m);
    this.wreckMeshes.clear();
    this.wrecks = [];
    this.stats = { metres: 0, pirates: 0, monsters: 0, storms: 0 };
    this.picks = {};
    this.perkCache = seaPerks({});
    this.knownCurrents.clear();
    this.lashed = null;
    if (this.spyglass) {
      this.spyglass = false;
      this.cam.fovBase = this.fovWas; this.cam.steady = false; this.cam.camera.near = 0.08; this.cam.camera.updateProjectionMatrix();
    }
    this.player.vehicle = null;
    this.cam.extra = 0;
    this.cam.seafaring = false;
    this.skipper.left();
    this.handedBack?.dispose();
    this.handedBack = null;
    WAKES.clear();
    for (const p of this.pirates) p.dispose();
    this.pirates = [];
    this.boarding = null;
    this.plunderBy = null;
    this.consort?.dispose();
    this.consort = null;
    this.consortHired = false;
    this.beast?.dispose();
    this.beast = null;
    this.trophies.clear();
    this.supply = {};
    this.contracts = [];
    this.landfalls.clear();
    this.customs?.dispose();
    this.customs = null;
    for (const id of [...this.lit]) this.lightUp(id, false);
    this.lit.clear();
    this.event?.dispose();
    this.event = null;
    this.clearTreasures();
    this.treasures = [];
    this.regatta.fromJSON(undefined);
    this.voyages.fromJSON();
    seaRuntime.reset();
    this.inCabin = false;
    this.lastVessel = '';
    this.cam.seafaring = false;
    this.pearlDay = {};
    this.commission = null;
    this.showSlip();
    this.mutiny = false;
    this.shot = 'ball';
    this.serpent?.dispose();
    this.serpent = null;
    for (const s of this.sharks) s.dispose();
    this.sharks = [];
    for (const l of this.loot) this.scene.remove(l.mesh);
    this.loot = [];
    this.gunnery.clear();
    this.clearCrewActors();
    this.hud.hide();
  }
}
