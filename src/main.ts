import { farPlaces } from './render/farPlaces';
import { settle } from './render/settled';
import { cameraWaterLevel } from './world/waterLevel';
import { forgetSurvey } from './world/glen/environment';
import { services as valleyServices, safeResume } from './world/glen/district';
import { Homes } from './world/glen/homes/village';
import { inValley } from './world/glen/layout.js';
import { TraversalView } from './player/traversalView';
import { FrontierLife } from './world/frontiers/frontierLife';
import { Techniques } from './combat/techniques';
import { TechniqueLibrary } from './ui/techniqueLibrary';
import { TerrainDressing } from './world/landscape/dressing';
import { Landscape, landscapeFishingSpots, migrateTerrainPosition } from './world/landscape/landscape';
import { TERRAIN_REVISION } from './world/landscape/layout';
import { SANDBOX_MODE, RETURNING_FROM_SANDBOX, travelToSandbox } from './sandbox/mode';
import { SandboxArena } from './sandbox/arena';
import { sandboxBuild, starterSandboxGear } from './sandbox/hero';
import { readSandboxSettings } from './sandbox/settings';
import { PortLife } from './world/port/life';
import { migrateAurelle } from './world/port/migration';
import { PORT_REVISION } from './world/portCity';
// Fonts are bundled so the game works offline (desktop build).
import { combat } from './combat/core';
import { director } from './combat/ai';
import { combatFeedback } from './combat/feedback';
import { EAST_GATE } from './world/desert/ghagrabbaPlaces';
import { NAMED_KINDS, RANKS, rankIndex } from './guild/ranks';
import type { HallId } from './guild/contracts';
import { Mastery, wireMastery } from './paths/mastery';
import { CombatTelegraphs } from './combat/telegraphs';
import { CombatDebug } from './combat/debugOverlay';
import { WeaponTrail } from './fx/weaponTrail';
import { STYLE } from './render/stylize';
import { CreativeMode } from './ui/creative';
import { initCompressedGltf } from './core/gltf';
import './ui/fantasyTheme.css';
import { loadGameFonts } from './ui/typography';
import { codexHelp } from './ui/codexTooltip';
import * as THREE from 'three';
import { Renderer, SUN_DIR } from './render/renderer';
import { physics, PhysicsDebug } from './physics/physics';
import { Terrain, initTerrainData, heightAt, riverX } from './world/terrain';
import { loadWorldMap } from './world/worldMap';
import { Input } from './core/input';
import { Player, isDrunk } from './player/player';
import { ThirdPersonCamera } from './player/camera';
import { DEBUG, G, TEST_MODE, LEAN_TEST, onGraphics, Q, setGraphics, stepDown, usePreset } from './core/settings';
import { fpsCounter } from './ui/graphicsMenu';
import { setupLoadout } from './items/loadout';
import { FX } from './fx/particles';
import { BeastSpawner } from './enemies/beastSpawner';
import { Spells } from './magic/spells';
import { buildIcons, pumpIcons, setOnIconsReady, loadBakedIcons, exportAllIcons, iconFor, classEmblemIcon } from './ui/icons';
import { RewardUI, rewardCaption, rewardPlaying } from './ui/reward';
import { ICONS as CLASS_SIGILS, HEX as CLASS_HEX } from './ui/skillTree';
import { HUD, writeDamageNumbers } from './ui/hud';
import { regionArt } from './ui/art/portraits';
import { InventoryUI, buildOverlays } from './ui/inventory';
import { GameSound } from './audio/sound';
import { Ambient } from './world/ambient';
import { WorldTime } from './world/worldTime';
import { FarmLife } from './world/farmLife';
import { buildRoadFurniture } from './world/roadNetwork';
import { Foraging } from './world/foraging';
import { buildKingsRoad } from './world/kingsRoad';
import { buildTiles, prefetchTiles } from './world/tilePool';
import { Encounters } from './world/encounters';
import { Caravans } from './world/caravans';
import { buildPortAurelle, PORT_SPOTS } from './world/portAurelle';
import { DrownedCoast } from './world/coast/build';
import { COAST_SITES, EXCHANGE_STAIR, TUNNEL_UP } from './world/coast/sites';
import { DrownedWalk } from './world/coast/drowned';
import { FEAST } from './world/coast/build/saltreach';
import { drownedExchangeDef } from './dungeon/dungeons/drownedExchange';
import { Fishing, type FishingSpot } from './world/fishing';
import { Duel, type DuelSpec } from './combat/duel';
import { DOORS, type Door, type InteriorKind } from './world/doors';
import { guildHook, type Interior } from './world/interior';
import type { Interactable } from './dungeon/instance';
import { Boats } from './world/boats';
import { RIVER_LEVEL, DROWNED_MERE, SINKHOLE, roadDist, TOWN_R } from './world/terrainHeight';
import { GearRuntime } from './items/catalog/gearRuntime';
import { Locks } from './items/catalog/locks';
import { Specials } from './items/catalog/specials';
import { Exposure } from './items/catalog/exposure';
import { GEAR } from './items/catalog/hooks';
import { CatalogSources } from './items/catalog/sources';
import { ORE_SENSE } from './world/gatheringNodes';
import { buildGlenLandmarks, LANDMARK_CLEARINGS } from './world/glenLandmarks';
import { QuestLog } from './quests/questLog';
import { linkGuildContracts } from './quests/guildContracts';
import { GoldenExpanse } from './world/desert/goldenExpanse';
import { Wilds, WILDS_CLEARINGS } from './world/wilds/wilds';
import { inCity } from './world/desert/cityGrid';
import { GhagrabbaLife } from './world/desert/ghagrabbaLife';
import { ScrapTowns } from './world/desert/scrapTowns';
import type { GhagrabbaDeps } from './world/desert/ghagrabbaTypes';
import { SUNSPIRE } from './world/desert/desertLayout';
import { buildRoadLife, stubHooks as roadLifeStubHooks, type RoadLifeHooks } from './world/roadLife';
import { Herbalism } from './herbalism/herbalism';
import { ReagentDrops } from './world/herbs/reagentDrops';
import { FlowerMeadow, MEADOW_CLEARING } from './world/flowerMeadow';
import { PARKED } from './world/parked';
import { setupWheels } from './story/wheels';
import { AdventurerGuild } from './guild/adventurerGuild';
import { GravewoodKey } from './world/gravewoodKey';
import { CorruptedBrother, summonEdricDead } from './enemies/corruptedBrother';
import { Undead } from './enemies/undead';
import { RoyalCapital, CAPITAL_SPOTS } from './world/royalCapital';
import { buildCrownRoad, type CrownRoadHooks } from './world/crownRoad';
import { OrcCamps, ORC_CAMP_CLEARINGS, QUIET } from './world/glen/orcCamps';
import { OrcRaids, RAID_CLEARINGS, type RaidHooks } from './world/glen/orcRaids';
import { baseTable, rollChest } from './dungeon/kit/loot';
import { QuestUI } from './ui/questUI';
import { MenuBook } from './ui/menuBook';
import { Bestiary } from './progression/bestiary';
import { BestiaryUI } from './ui/bestiaryUI';
import { ITEMS } from './items/itemDefs';
import { Weather } from './world/weather';
import { Precipitation } from './world/precipitation';
import { audio } from './audio/engine';
import { itemSound } from './audio/ui';
import { REGIONS } from './world/regionDefinitions';
import { Discovery } from './world/discovery';
import { Cartography } from './world/cartography';
import { WorldMapUI } from './ui/worldMap';
import { PerfOverlay } from './ui/perfOverlay';
import { regionAt } from './world/worldMap';
import { targets } from './combat/targets';
import { Ocean } from './world/sea/ocean';
import * as seaState from './world/sea/seaState';
import { FarLand, seaward } from './world/sea/horizon';
import { StormSky } from './world/sea/stormSky';
import { SignsOfLand } from './world/sea/seaLife';
const { updateSea, localWeather } = seaState;
import { Sailing, seamanshipLevel } from './world/sea/sailing';
import { SeamanshipPanel } from './ui/seamanshipPanel';
import { buildIslandPorts } from './world/sea/islandPorts';
import { SkillsUI } from './ui/skills';
import { DISC, DISCIPLINES } from './paths/data';
import { ROSTER_HOOKS } from './paths/roster/engine';
import { FORGE_HOOKS } from './paths/classes/forge';
import { SkillRuntime } from './paths/skills';
import { CharPreview } from './ui/charPreview';
import { events } from './core/events';
import { buildWorld } from './world/props';
import { River } from './world/water';
import { Wildwood } from './world/wildwood';
import { DarkJourney } from './world/dark/journey';
import { Rewards, XP_FOR_KIND } from './progression/progression';
import { levelScale } from './creatures/creature';
import { Population, zoneLevel } from './creatures/population';
import { creatureReady } from './creatures/geometryStore';
import { Sites } from './world/sites/sites';
import { BATCH1 } from './world/sites/batch1';
import { BATCH2 } from './world/sites/batch2';
import { BATCH3 } from './world/sites/batch3';
import { BATCH4 } from './world/sites/batch4';
import { BATCH5 } from './world/sites/batch5';
import { DISCOVERY_BOSSES } from './bosses/discoveryBosses';
import { tickRatFur } from './creatures/rat/visual';
import { tickDelverFur } from './creatures/delver/visual';
import { tickUndeadHair } from './creatures/undeadHumanoid/visual';
import { registerSpecies } from './creatures/species';
import { creatureView } from './creatures/view';
import { GuardArc } from './ui/guardArc';
import { setupMountains } from './world/mountains/wiring';
import { Archipelagos } from './world/islands/archipelagos';
import { ElvenForest } from './world/elves/elvenForest';
import { ColdMeter } from './ui/coldMeter';
import { stepImpacts } from './combat/impacts';
import { Raids } from './raid/raids';
import { FieldBosses } from './bosses/fieldBosses';
import { GRASS_MASKS } from './world/groundCover';
import { GREYJAW } from './bosses/greyjaw';
import { WHITE_STAG } from './bosses/whiteStag';
import { BRINE_MAW } from './bosses/brineMaw';
import { MOTHER_OOZE } from './bosses/motherOoze';
import { HOLLOW_THANE } from './bosses/hollowThane';
import { RUST_KNIGHT } from './bosses/rustKnight';
import { SNAGGLETOOTH } from './bosses/snaggletooth';
import { VARGA_ONE_EYE } from './bosses/varga';

/** Field bosses, in the order they were added (bosses/). */
const BOSS_DEFS = [GREYJAW, WHITE_STAG, BRINE_MAW, MOTHER_OOZE, HOLLOW_THANE, RUST_KNIGHT, SNAGGLETOOTH, VARGA_ONE_EYE, ...DISCOVERY_BOSSES];
import { tickBoarFur } from './creatures/boar/visual';
import { tickSpiderFur } from './creatures/spider/visual';
import { updateSnare } from './creatures/spider/spider';
import { tickBatFur } from './creatures/bat/visual';
import { tickWolfFur } from './creatures/wolf/visual';
import { tickStagFur } from './creatures/stag/visual';
import { tickWightHair } from './creatures/wight/visual';
import { tickGoblinFur } from './creatures/goblin/visual';
import { DungeonMapUI } from './ui/dungeonMap';
import { Realm } from './dungeon/realm';
import { setupDungeonEntrances } from './dungeon/dungeons/entrances'; // Dungeons Reborn (feat/dungeons)
import { DialogueUI } from './ui/dialogue';
import { loadArmourKit } from './enemies/armourKit';
import { MINE_CLEARING } from './world/mineEntrance';
import { loadSave, writeSave, buildSave, applySave } from './save';
import { buildSavePicker } from './ui/savePicker';
import { createTitleScreen, type TitleToggle } from './ui/titleScreen';
import { createPauseScreen } from './ui/pauseScreen';
import { MicroDiscoveries } from './world/microDiscoveries';
import { Gravewood } from './world/gravewood';
import { afflictions } from './combat/afflictions';
import { ShopUI, type ShopOpts } from './ui/shopUI';
import { setupArms } from './crafting/arms'; // Arms and Crafting (feat/arms)
// ---- Origins (feat/origins) ----
import { prepareHero } from './origins/hero';
import { spread } from './world/dark/landform/rock';
import { wireOrigins } from './origins/wiring';
import { CharacterCreator } from './ui/creator';
import { placeLanterns, LostLanterns, TELL_STEP, BLESS, type LanternSpot } from './world/lostLanterns';
import { Festivals } from './world/festivals';
import { Almanac } from './ui/almanac';
import { mulberry32 } from './core/math';
import { CATALOG_ITEMS, SOURCES as CATALOG_SOURCES } from './items/catalog';
import { priceOf } from './items/catalog/sources';
import { CHAPEL } from './world/kingsRoad';
import { bossFilmFor, filmPlaying, filmSeen, playFilm } from './story/film';

/** Built once at the start and never changed or read again (see render/settled.ts). */
const SETTLED = new Set(['Elder Glen', 'Port Aurelle · rebuilt', 'The Drowned Coast', 'The Kings’ Hollow', 'Gull Ridge watchtower']);
const STEP = 1 / 60;

const bootTimes: Record<string, number> = {};
let bootLast = performance.now();
const mark = (k: string) => {
  const n = performance.now();
  bootTimes[k] = Math.round(n - bootLast);
  bootLast = n;
};
(window as any).__boot = bootTimes;

async function boot() {
  await loadGameFonts();
  codexHelp();
  const container = document.getElementById('game')!;
  const r = new Renderer(container);
  initCompressedGltf(r.renderer);
  const input = new Input(r.renderer.domElement);
  await physics.init();
  await r.useValleySky();
  mark('sky');
  await loadWorldMap();
  mark('worldmap');
  initTerrainData();
  mark('heights');
  const terrain = new Terrain(r.scene, r.renderer);
  mark('terrain');

  const player = new Player();
  let sandbox: SandboxArena | null = null;
  // ---- Origins (feat/origins): build the saved hero's look from the start ----
  prepareHero(player, TEST_MODE && !location.search.includes('save') ? null : loadSave());
  const spawn = new THREE.Vector3(5, heightAt(5, 13), 13);
  terrain.warm(spawn);
  await player.init(r.scene, spawn);
  mark('player');
  const saveData = TEST_MODE && !location.search.includes('save') ? null : loadSave();
  migrateAurelle(saveData);
  if (saveData) {
    applySave(player, saveData);
    // Saves from before the opening handed you a shield: a hero who is armed but
    // has never owned one gets the rusted buckler (blocking is needed early on).
    if (player.equip.mainWeapon && !player.equip.items.some((i) => i.def.kind === 'shield')) {
      const sh = player.equip.add('rustedShield');
      if (!player.equip.offItem) player.equip.equip(sh.uid, 'off');
    }
  } else {
    setupLoadout(player.equip, TEST_MODE); // (a new game starts with rusted gear; tests start fully armed)
    // A new character starts full (max health depends on level and attributes).
    player.hp = player.maxHp;
    player.stamina = player.maxStamina;
    player.mana = player.maxMana;
  }

  if (SANDBOX_MODE) {
    const config = readSandboxSettings();
    starterSandboxGear(player);
    sandboxBuild(player, config.combat, config.magic, !!saveData);
  }

  const fx = new FX(r.scene, heightAt);
  afflictions.fx = fx;
  const slimes = new BeastSpawner(r.scene, fx);
  if (TEST_MODE) slimes.enabled = false;
  // Wild creatures across Cresha (src/creatures): wanderers, dens, region levels.
  const population = new Population(r.scene, fx, (m) => hud.toast(m));
  registerSpecies(population, r.scene);
  population.placeDens(7, { x0: -820, z0: -820, x1: 820, z1: 820 }, 10);
  if (TEST_MODE) population.enabled = false;
  // Fur locks are the heaviest part of a creature: medium quality and up.
  creatureView.fur = !LEAN_TEST && Q.fur;
  onGraphics(() => (creatureView.fur = !LEAN_TEST && Q.fur));
  const spells = new Spells(r.scene, fx, player);
  const skillRt = new SkillRuntime(r.scene, player, fx, spells);
  // Mastery: earned by doing, with perks at every rank (paths/mastery.ts).
  const mastery = new Mastery(player.paths);
  wireMastery(mastery, player.paths);
  skillRt.extra = () => mastery.effects();
  skillRt.recompute();
  const world = await buildWorld(r.scene, r.renderer, fx);
  mark('world');
  const river = new River(r.scene, world.valley.waterMaterial);
  mark('river');
  // Heights along the roads and across the port, computed in parallel first.
  await prefetchTiles(buildTiles());
  mark('tilePrefetch');
  const { farm, orchards, valley } = world;
  const kingsRoad = buildKingsRoad(r.scene, world.mats, fx);
  mark('kingsRoad');
  // The Crown Road to the capital: its outpost, hamlet, inn, camps and barrow (hooks wired once the HUD exists).
  const crownHooks: CrownRoadHooks = { toast: () => {}, bossBar: () => {}, flags: {}, give: () => {}, gold: () => {}, heal: () => {}, hour: () => 12, save: () => {} };
  const crownRoad = buildCrownRoad(r.scene, world.mats, fx, slimes, crownHooks);
  valley.connect([...kingsRoad.clearings, ...crownRoad.clearings]);
  // Orc country: the camps on the Scar, the crypt's court, and raids on the north field.
  const orcHooks: RaidHooks = { ...QUIET, hour: () => 12, gold: () => {}, strength: () => 0 };
  const orcCamps = new OrcCamps(r.scene, world.mats, fx, orcHooks, world.crypt);
  const orcRaids = new OrcRaids(r.scene, world.mats, fx, orcHooks);
  orcRaids.enabled = !TEST_MODE;
  mark('crownRoad');
  // Road life on the roads into the capital: travellers, wayside stops, road events (hooks filled in below).
  const roadLifeHooks: RoadLifeHooks = roadLifeStubHooks();
  const roadLife = buildRoadLife(r.scene, world.mats, fx, roadLifeHooks);
  mark('roadLife');
  const port = buildPortAurelle(r.scene, world.mats, fx);
  // The Drowned Coast (world/coast/): the beacons, Saltreach, the Hulks, Old Aurelle and the hills behind the road.
  const coast = new DrownedCoast(r.scene, port, world.mats, fx);
  // The island harbours across the Grand Ocean.
  const islands = buildIslandPorts(r.scene, world.mats);
  mark('port');
  // The Royal Capital: its skyline now, the city itself streamed in as you come near.
  const capital = new RoyalCapital(r.scene, world.mats, fx);
  mark('capital');
  const wildwood = new Wildwood(r.scene);
  // Sites (world/sites/): the points of interest across Cresha, placed clear of everything above.
  let lanternSpots: LanternSpot[] = [];
  /** where map caches and treasure must not go (world/cartography.ts) */
  let cartoAvoid: [number, number, number][] = [];
  let almanac: Almanac | null = null;
  const fairAt = new THREE.Vector3();
  const sites = new Sites({
    scene: r.scene, fx, mats: world.mats, player,
    toast: (m) => hud.toast(m),
    give: (id, n) => giveItem(id, n),
    gold: (n) => player.prog.addGold(n),
    xp: (n) => player.prog.addXp(n),
    rest: () => { player.hp = player.maxHp; player.stamina = player.maxStamina; player.mana = player.maxMana; save(); hud.toast('You rest by the fire a while. Your wounds feel better, and your progress is saved.'); },
    sleep: () => { time.skipTo(7); player.hp = player.maxHp; player.stamina = player.maxStamina; player.mana = player.maxMana; save(); hud.toast('You sleep by the fire until morning.'); },
    save: () => save(),
    reveal: (x, z, rr) => discovery.revealAround(x, z, rr),
    bless: (b) => { arms.runtime.buffs.set(b.id, { id: b.id, label: b.label, left: b.sec, m: b.m }); hud.toast(`${b.label} for ${Math.round(b.sec / 60)} min`); },
    hour: () => time.hour,
    day: () => time.day,
    talk: (name, title, text, options) => dialogue.show(name, title, text, options.map((o) => ({ label: o.label, run: () => { dialogue.close(); o.run(); } }))),
    level: (x, z) => zoneLevel(x, z, () => 0.5),
    wheel: (id, quiet) => wheels.touchStone(id, quiet),
    ready: (k) => creatureReady(k),
    teleport: (at) => player.teleport(at),
    count: (id) => countItem(id),
    take: (id, n) => {
      if (countItem(id) < n) return false;
      takeItem(id, n);
      return true;
    },
    spend: (g) => {
      if (player.prog.gold < g) return false;
      player.prog.addGold(-g);
      return true;
    },
    calmRaids: (days) => raids.calm(time.day, days),
    boss: (id) => ({
      body: bosses.body(id),
      slain: bosses.slainFor(id) && !!bosses.st(id).kills,
      summon: (at) => bosses.summon(id, at),
    }),
    fullMoon: () => time.fullMoon,
    moonIn: () => time.nightsToFull,
    banner: (t) => hud.showBanner(t),
  });
  {
    const avoid: [number, number, number][] = [...WILDS_CLEARINGS, ...roadLife.clearings, MEADOW_CLEARING, ...farm.clearings, ...LANDMARK_CLEARINGS, ...ORC_CAMP_CLEARINGS, ...RAID_CLEARINGS, ...kingsRoad.clearings, ...port.clearings, ...coast.clearings, ...capital.clearings, ...crownRoad.clearings, Gravewood.clearing, MINE_CLEARING, ...BOSS_DEFS.map((d) => [d.home.x, d.home.z, d.home.r + 30] as [number, number, number]), ...population.dens.map((d) => [d.x, d.z, 12] as [number, number, number])];
    const ms = sites.place([...BATCH5, ...BATCH1, ...BATCH2, ...BATCH3, ...BATCH4, ...COAST_SITES], avoid.filter(([x, z]) => !DISCOVERY_BOSSES.some((d) => d.home.x === x && d.home.z === z)));
    console.info(`[sites] placed ${sites.sites.length} in ${ms.toFixed(0)} ms`);
    // The Lost Lanterns (world/lostLanterns.ts): placed clear of the same things, and of the sites themselves.
    const t0 = performance.now();
    lanternSpots = placeLanterns({ avoid: [...avoid, ...sites.clearings], sites: sites.sites });
    cartoAvoid = [...avoid, ...sites.clearings, ...lanternSpots.map((l) => [l.x, l.z, 4] as [number, number, number])];
    // The Harvest Fair's ground: the nearest open, level field at the Glen's edge.
    {
      const keep = [...avoid, ...sites.clearings, ...lanternSpots.map((l) => [l.x, l.z, 3] as [number, number, number])];
      let best: [number, number] | null = null, bd = Infinity;
      for (let r = 125; r < 320 && !best; r += 12) for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (keep.some(([cx, cz, cr]) => (x - cx) ** 2 + (z - cz) ** 2 < (cr + 16) ** 2) || roadDist(x, z) < 14 || Math.abs(x - riverX(z)) < 24) continue;
        const h0 = heightAt(x, z);
        if ([0, 1, 2, 3, 4, 5].some((j) => Math.abs(heightAt(x + Math.cos(j) * 11, z + Math.sin(j) * 11) - h0) > 1.4)) continue;
        const dd = Math.hypot(x, z - 120);
        if (dd < bd) { bd = dd; best = [x, z]; }
      }
      fairAt.set(best?.[0] ?? 40, 0, best?.[1] ?? 160);
    }
    console.info(`[lanterns] placed ${lanternSpots.length} in ${(performance.now() - t0).toFixed(0)} ms`);
  }
  wildwood.clearings = [...lanternSpots.map((l) => [l.x, l.z, l.style === 'tall' || l.style === 'nook' ? 3.2 : 2.2] as [number, number, number]), ...sites.clearings, [DROWNED_MERE.x, DROWNED_MERE.z, DROWNED_MERE.r + 14], [SINKHOLE.x, SINKHOLE.z, SINKHOLE.r + 8], ...WILDS_CLEARINGS, ...roadLife.clearings, MEADOW_CLEARING, ...farm.clearings, ...LANDMARK_CLEARINGS, ...ORC_CAMP_CLEARINGS, ...RAID_CLEARINGS, ...kingsRoad.clearings, ...port.clearings, ...coast.clearings, ...islands.clearings, ...capital.clearings, ...crownRoad.clearings, Gravewood.clearing, MINE_CLEARING, ...BOSS_DEFS.filter((d) => d.clearing).map((d) => [d.home.x, d.home.z, d.clearing!] as [number, number, number]), ...population.dens.map((d) => [d.x, d.z, 8] as [number, number, number])];
  wildwood.warm(spawn, spawn);
  mark('wildwood');
  const ambient = new Ambient(r.scene);
  const ocean = new Ocean(r.scene, SUN_DIR);
  let farLand: FarLand | null = null, stormSky: StormSky | null = null, signs: SignsOfLand | null = null, clearAir = 1;
  /** The other ships' sails, the towns' smoke and lamps: everything you'd see from a deck that's too far off to be real. */
  const seaSigns = (on: boolean, dt = 0, light?: typeof time.state & { haze: THREE.Color }, w?: typeof weather.p) => {
    if (on && !signs && r.sky) signs = new SignsOfLand(r.scene);
    if (light && w) sailing.company.traffic.draw(r.camera.position, on, light, w);
    const s = light ?? time.state;
    signs?.update(dt, on, { night: s.night, murk: 1 - clearAir, sky: s.hemiSky, wind: seaState.SEA.windDir, wanted: on ? sailing.lamps() : [], px: r.renderer.getPixelRatio() });
  };
  // Living world: clock, weather, rain and snow, ambience.
  const time = new WorldTime();
  time.fromJSON(saveData?.world?.time);
  const weather = new Weather(20260929);
  weather.fromJSON(saveData?.world?.weather);
  const precip = new Precipitation(r.scene,r.post?.indirect);
  const sound = new GameSound(player);
  weather.onLightning = (s) => {
    r.lightning(s);
    sound.world.thunder(s);
  };
  // The Golden Expanse (desert, far west-south-west); built once the save and quests exist.
  let desert: GoldenExpanse | null = null;
  let wilds: Wilds | null = null;
  /** Systems built after the realm that hide with the overworld. */
  const hideHooks: ((hidden: boolean) => void)[] = [];
  void ocean;
  mark('weather');
  const rewards = new Rewards(r.scene, player.prog);
  events.on('enemyDied', ({ at, kind, level }) => {
    const [xp, gold] = XP_FOR_KIND[kind] ?? [10, 2];
    const k = level ? levelScale(level).xp : 1;
    rewards.spawn(at, Math.round(xp * k), Math.round(gold * k));
  });
  events.on('bossSlam', ({ at }) => cam.shake(Math.max(0.15, 0.6 - at.distanceTo(player.pos) * 0.04)));
  events.on('levelUp', () => {
    player.hp = player.maxHp;
   
    player.mana = player.maxMana;
    player.stamina = player.maxStamina;
    fx.add.spawn({ pos: player.center, spread: 3, count: 60, life: [0.6, 1.3], size: [0.1, 0.01], color: 0xcfe8ff, color2: 0x5a9cff, upBias: 1.5, drag: 1.5, jitter: 0.6 });
    save();
  });
  const physDebug = new URLSearchParams(location.search).get('debug') === 'physics' ? new PhysicsDebug(r.scene) : null;

  const cam = new ThirdPersonCamera(r.camera, input);
  cam.snapTo(player.pos);
  player.onShake = (a) => cam.shake(a);
  player.fallBack = () => realm.respawnPoint;
  player.onPlungeLand = (at) => {
    fx.dust(at, 3);
    fx.add.spawn({ pos: at.clone().setY(at.y + 0.2), spread: 7, count: 30, life: [0.2, 0.5], size: [0.12, 0.02], color: 0xfff1c8, color2: 0xff9a3a, gravity: 6, upBias: 0.3 });
  };

  // ---- UI ------------------------------------------------------------------
  const hud = new HUD(player, r.camera);
  // Blows, parries, breaks and criticals seen and heard (combat/feedback.ts).
  combatFeedback(fx, player);
  const telegraphs = new CombatTelegraphs(r.scene, player);
  const combatDebug = new CombatDebug(r.scene, player); // F9
  const trail = new WeaponTrail(r.scene, player);
  // Where a raised shield covers, and a crosshair to aim it.
  const guardArc = new GuardArc(r.scene, player);
  hud.resource = () => skillRt.resources();
  skillRt.notify = (m) => hud.toast(m);
  const techniques = new Techniques(player, skillRt, input, message => hud.toast(message));
  events.on('pathsChanged', () => hud.markHotbarDirty());
  const preview = new CharPreview(r.renderer, r.scene, player, [r.sun, r.hemi]);
  const inv = new InventoryUI(player, preview);
  const skills = new SkillsUI(player);
  skills.runtime = skillRt;
  // ---- Arms and Crafting (feat/arms): weapon families, bows, crafting ----
  const arms = setupArms({ scene: r.scene, player, cam, skillRt, fx, toast: (m) => hud.toast(m), hours: () => gameHours(), overworld: () => realm.mode === 'overworld' && !realm.interior });
  // A Calling's mastery perks feed its crafting; every new rank is announced.
  arms.crafter.extra = (c, k) => mastery.craftX(c, k);
  mastery.onRank = (d, rank, perks) => {
    hud.toast(`${d.name} mastery: ${Mastery.title(rank)} (rank ${rank})${perks.length ? ' · ' + perks.map((p) => p.text).join(' · ') : ''}`);
    if (rank === 5 || rank === 10) hud.showBanner(`${d.name} · ${Mastery.title(rank)}`);
  };
  arms.fromJSON(saveData?.world?.arms);
  const mapUI = new DungeonMapUI();
  let microDiscoveries!: MicroDiscoveries;
  let fieldLife: FrontierLife | undefined;
  let darkJourney: DarkJourney | undefined;
  let darkReady = false;
  const realm = new Realm(r, player, cam, fx, hud, mapUI, {
    hide: (h) => {
      darkJourney?.setLivingVisible(!h);
      valley.group.visible = !h;
      terrain.group.visible = !h;
      ambient.setVisible(!h);
      ocean.setVisible(!h);
      if (h) { stormSky?.hide(); if (farLand) farLand.mesh.visible = false; seaSigns(false); }
      precip.setVisible(!h);
      questUI?.setVisible(!h);
      foraging?.setVisible(!h);
      arms.gathering.setVisible(!h); // Arms and Crafting: ore veins and timber
      caravans?.setVisible(!h);
      desert?.setVisible(!h);
      wilds?.setVisible(!h);
      roadLife.setVisible(!h);
      for (const f of hideHooks) f(h);
      encounters?.setVisible(!h);
      river.mesh.visible = !h;
      wildwood.setVisible(!h);
      gravewood.setVisible(!h);
      microDiscoveries?.setVisible(!h);
      fieldLife?.setVisible(!h);
      guild.setVisible(!h);
    },
    clearEnemies: () => { slimes.clear(); encounters?.clear(); roadLife.clear(); wilds?.clear(); },
    enemiesEnabled: (on) => (slimes.enabled = on && !TEST_MODE),
  }, rewards, world.crypt.door, world.mineDoor);
  // ---- Dungeons Reborn (feat/dungeons): Hollow Ridge Caves and the Drowned Shrine open onto the world ----
  const dungeons = setupDungeonEntrances(r.scene, world.mats, realm);
  // The Drowned Coast's two ways down: Old Aurelle's Exchange (once the bell has rung) and the wreckers' tunnel.
  realm.registerKit(drownedExchangeDef(), EXCHANGE_STAIR.door(), EXCHANGE_STAIR.out(), EXCHANGE_STAIR.yaw, 'Go down into the Drowned Exchange', () => !!sites.st('oldAurelle0').k?.bell);
  realm.overworldInteractables.push({ pos: TUNNEL_UP.at(), radius: 2.6, label: () => 'Climb the smugglers\u2019 tunnel', enabled: () => true, action: () => player.teleport(TUNNEL_UP.to()) });
  const drownedWalk = new DrownedWalk(r.scene, fx, {
    hour: () => time.hour, day: () => time.day, lit: (n) => !!sites.st('coastBeacon' + n).done, level: (x, z) => zoneLevel(x, z, () => 0.5), toast: (t) => hud.toast(t),
    quiet: (x, z) => (Math.hypot(x - FEAST.x, z - FEAST.z) < 75 && !sites.st('saltreach0').done) || !sites.enabled,
  });
  const dialogue = new DialogueUI();
  dialogue.paging = !TEST_MODE; // tests go straight to the replies
  const guild = new AdventurerGuild(r.scene, player.prog, dialogue);
  const shopUI = new ShopUI(player);
  /** A merchant's counter: their own stock, and the catalog's for their trade and region. */
  const showShop = (speaker: string, title: string, intro: string, stock: [string, number][], extra: Partial<ShopOpts> = {}) => {
    dialogue.close();
    shopUI.show({ speaker, title, intro, stock: catalogSources.stockFor(speaker, title, intro, stock), ...extra });
  };
  realm.overworldInteractables.push(...valleyServices(valley, {
    bell: () => {audio.play('bell.village'); hud.toast('The Market Bell carries across the Glen.');},
    drink: () => {
      player.stamina=player.maxStamina;
      player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.1);
      hud.toast('Cold water from the east-bank spring');
    },
    rest: () => {player.stamina=player.maxStamina; hud.toast('You rest in the shade of the oak.');},
    trade: (name,id) => {
      const offers:Record<number,[string,number][]> = {
        0:[['trailRation',5]],1:[['bandage',6]],3:[['wheatSeed',4],['carrotSeed',4]],
        4:[['battleBread',20]],5:[['healthPotion',22]],8:[['brambleBerries',4]],
        9:[['healthPotion',22]],10:[['honeycomb',12]],12:[['manaPotion',22]],
        13:[['manaPotion',22]],14:[['trailRation',5]],15:[['trailRation',5]]
      };
      const stock=(offers[id]??[]).filter(([item])=>!!ITEMS[item]);
      showShop('Market ledger',name,'Leave payment in the strongbox.',stock.length?stock:[['trailRation',5]]);
    }
  }));
  // ---- Elder Glen's houses: every door opens, and you walk in (world/glen/homes/) ----------
  const homes = SANDBOX_MODE ? null : new Homes(valley, r, r.scene, {
    read: (title, text) => dialogue.show('Elder Glen', title, text, [{ label: 'Step back.', run: () => dialogue.close() }]),
    rest: (name) => { player.hp = player.maxHp; player.mana = player.maxMana; player.stamina = player.maxStamina; hud.toast(`You rest a while in ${name}.`); },
    sleep: () => { time.skipTo(7); player.hp = player.maxHp; player.mana = player.maxMana; player.stamina = player.maxStamina; save(); hud.toast('You sleep until morning.'); },
    trade: (name, stock) => showShop('Elder Glen', name, 'Leave payment in the box on the counter.', stock.filter(([item]) => !!ITEMS[item])),
    herbs: (name) => herbalism.openStation(name),
    guild: { wall: () => guildHook.wall?.('glen'), map: () => guildHook.map?.('glen'), ladder: () => guildHook.ladder?.('glen'), quartermaster: () => guildHook.quartermaster?.('glen') },
  }, realm.overworldInteractables, () => player.pos, () => realm.mode === 'overworld' && !player.mounted);
  const underRoof = () => realm.mode === 'overworld' && !!homes?.indoors(player.pos);
  // Lightbinders gather Radiance under the open sky by day.
  skillRt.env = () => ({ daylight: realm.mode === 'overworld' && time.hour >= 6 && time.hour < 19 && weather.p.rain < 0.5 && !underRoof() });
  // ---- Farm life and landmarks (World Expansion phase 3) ----------------------
  const countItem = (id: string) => player.equip.items.filter((i) => i.def.id === id).reduce((n, i) => n + i.qty, 0);
  const takeItem = (id: string, n: number) => {
    for (const it of [...player.equip.items]) {
      if (n <= 0) break;
      if (it.def.id !== id) continue;
      const k = Math.min(n, it.qty);
      it.qty -= k;
      n -= k;
      if (it.qty <= 0) player.equip.items.splice(player.equip.items.indexOf(it), 1);
    }
    events.emit('equipmentChanged', {});
  };
  const giveItem = (id: string, n: number) => {
    player.equip.add(id, n);
    hud.toast(`+${n} ${ITEMS[id].name}`);
    events.emit('equipmentChanged', {});
  };
  const gameHours = () => time.day * 24 + time.hour;
  const farmLife = new FarmLife(r.scene, player, time, fx, (m) => hud.toast(m), world.mats, orchards);
  const landmarks = buildGlenLandmarks(r.scene, world.mats, giveItem, gameHours);
  guild.inventory = { count: countItem, take: takeItem };
  // ---- The road network and foraging (phase 4) ----------------------------------------
  const roads = buildRoadFurniture(r.scene, world.mats, (who, title, text) => dialogue.show(who, title, text, [{ label: 'Turn back.', run: () => dialogue.close() }]));
  const foraging = new Foraging(r.scene, giveItem, gameHours, () => time.hour);
  foraging.fromJSON(saveData?.world?.forage);
  // Herbalism content: gather bursts and night motes, herbalist's tools, thorns that sting (never fatal), rare-find toasts.
  foraging.fx = fx;
  foraging.has = (id) => countItem(id) > 0;
  foraging.hurt = (n) => { if (player.hp > n + 1) player.takeDamage(n); };
  foraging.toast = (m) => hud.toast(m);
  // Beast reagents: wolf fangs, slime gel, venom sacs, bone dust, ember ash (picked up by walking over them).
  const reagentDrops = new ReagentDrops({
    scene: r.scene, fx, give: giveItem, groundAt: heightAt, toast: (m) => hud.toast(m),
    isBeast: (id) => slimes.slimes.some((b) => b.id === id),
  });
  population.fromJSON(saveData?.world?.wilds);
  // The quest log (quests/questLog.ts): guild contracts today, the reworked story's quests next.
  const quests = new QuestLog({
    count: countItem,
    take: takeItem,
    give: giveItem,
    gold: (n) => player.prog.addGold(n),
    xp: (n) => player.prog.addXp(n),
    guildRep: (n) => guild.addRep(n),
    toast: (m) => hud.toast(m),
    npcPos: () => null,
    hour: () => time.hour,
    itemName: (id) => ITEMS[id]?.name ?? id,
  });
  // ---- Herbalism: alchemy tables, recipes, elixir buffs, blade oils and thrown flasks ----
  const herbalism = new Herbalism(r.scene, player, fx, {
    toast: (m) => hud.toast(m),
    signal: (id, n) => { quests.signal(id, n); },
    lightning: (a, b) => skillRt.vfx.lightning(a, b, 'wind'),
    save: () => save(),
  });
  herbalism.fromJSON(saveData?.world?.herbalism);
  herbalism.onToggle = (open) => {
    if (open) dialogue.close();
    input.uiMode = open || inv.open || skills.open || mapUI.open || dialogue.open || shopUI.open;
    if (open) input.exitLock();
    else if (!dialogue.open && !shopUI.open && !inv.open && !skills.open) input.requestLock();
  };
  // Brewing at a crafting station is Herbalism practice too.
  arms.practice.herbalism = (n) => herbalism.addPractice(n);
  realm.overworldInteractables.push(...herbalism.interactables);
  hideHooks.push((h) => herbalism.setVisible(!h));
  // ---- Road encounters and caravans (phase 4) ------------------
  const encounters = new Encounters(r.scene, player, slimes, fx);
  encounters.enabled = PARKED.encounters && !TEST_MODE;
  encounters.onTalk = (name, title, text, shop, front) => dialogue.show(name, title, text, [
    ...(shop ? [{ label: 'Browse wares', run: () => showShop(name, title, 'Rope, rations and remedies. Road prices, but honest ones.', [['healthPotion', 24], ['manaPotion', 28], ['brambleBerries', 4], ['wheatSeed', 4], ['carrotSeed', 4]]) }] : []),
    { label: 'Any local leads?', run: () => { dialogue.close(); fieldLife?.report(front); } },
    { label: 'Safe travels.', run: () => dialogue.close() },
  ]);
  const caravans = new Caravans(r.scene, world.mats, time);
  // ---- Port Aurelle: fishing, the Academy's duels, the expedition, services (phase 5) ----
  const fishing = new Fishing(r.scene, player, () => time.hour, () => weather.p);
  fishing.fromJSON(saveData?.world?.fishing);
  fishing.onMessage = (m) => hud.toast(m);
  fishing.onCatch = (c) => {
    player.equip.add(c.id, 1);
    events.emit('equipmentChanged', {});
    quests.signal('fish-caught');
    save();
  };
  const riverSpots: FishingSpot[] = [-150, -60, 60, 200, 300].map((z) => {
    const rx = riverX(z);
    return { pos: new THREE.Vector3(rx - 9, heightAt(rx - 9, z), z), water: new THREE.Vector3(rx - 2, RIVER_LEVEL, z), kind: 'river' as const, name: 'The Elder Glen river' };
  });
  const fishingSpots = [...port.fishingSpots, ...capital.fishingSpots, ...riverSpots, ...landscapeFishingSpots()];
  realm.overworldInteractables.push(...fishingSpots.map((spot) => ({
    pos: spot.pos, radius: 2.2,
    label: () => (fishing.active ? '' : countItem('fishingRod') ? `Fish here (${spot.name})` : 'A good fishing spot — you need a rod'),
    enabled: () => !fishing.active && countItem('fishingRod') > 0,
    action: () => fishing.start(spot),
  })));
  const duel = new Duel(r.scene, encounters.bolts, player);
  let duelWin: (() => void) | null = null;
  const ringAt = PORT_SPOTS.academyRing.clone().setY(heightAt(PORT_SPOTS.academyRing.x, PORT_SPOTS.academyRing.z));
  /** A sparring bout in the Academy ring; `onWin` runs if the player wins. */
  const bout = (spec: Omit<DuelSpec, 'ring' | 'radius'>, onWin: () => void) => {
    duelWin = onWin;
    duel.start({ ...spec, ring: ringAt, radius: 9 });
    hud.toast(`${spec.name}: "Blades up. Begin!"`);
  };
  let duelLose: (() => void) | null = null;
  duel.onEnd = (won, reason) => {
    hud.toast(reason);
    const f = duelWin, l = duelLose;
    duelWin = null;
    duelLose = null;
    if (won) f?.();
    else l?.();
  };
  // The Crown checkpoint and the forest road stand open to everyone.
  roads.open('capital');
  roads.open('forest');
  // The Crown's tourney ring (the Silver Lance's lists).
  const listsAt = CAPITAL_SPOTS.lists.clone().setY(heightAt(CAPITAL_SPOTS.lists.x, CAPITAL_SPOTS.lists.z));
  // Passage north on the Iron Kettle, any day (she sails home from Kettle Cove's quay).
  const kettleHours = () => time.hour >= 6 && time.hour < 20;
  realm.overworldInteractables.push({
    pos: PORT_SPOTS.kettle.clone().setY(heightAt(PORT_SPOTS.kettle.x, PORT_SPOTS.kettle.z)), radius: 5,
    label: () => (kettleHours() ? 'Book passage on the Iron Kettle to Kettle Cove (30g)' : 'The Iron Kettle sails between 6:00 and 20:00'),
    enabled: () => !sailing.aboard && !mtn.kettle.voyaging,
    action: () => {
      if (!kettleHours()) return;
      if (player.prog.gold < 30) return hud.toast('The Kettle\'s mate: "Thirty for passage. Coal isn\'t free."');
      player.prog.addGold(-30);
      mtn.kettle.sail('north');
    },
  });
  const boats = new Boats(r.scene, player);
  // Ships: owned, hired and crewed; the helm, the deck, pirates and serpents.
  const sailing = new Sailing(r.scene, fx, player, input, cam, {
    toast: (m) => hud.toast(m),
    gold: () => player.prog.gold,
    addGold: (n) => player.prog.addGold(n),
    give: (id, n) => giveItem(id, n),
    count: (id) => countItem(id),
    take: (id, n) => takeItem(id, n),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    save: () => save(),
    bossBar: (t, name) => hud.bossBar(t, name),
    day: () => time.day,
    hours: () => time.day * 24 + time.hour,
    shake: (n) => cam.shake(n),
    waypoint: () => worldMap.pins[worldMap.pins.length - 1] ?? null,
    signal: (id) => { quests.signal(id); },
    reveal: (x, z, rr) => discovery.revealAround(x, z, rr),
    sketch: (x, z, rr) => discovery.sketchAround(x, z, rr),
    clear: () => clearAir,
    dayLengthSec: () => time.dayLengthMin * 60,
    sleep: () => {
      time.skipTo(7);
      player.hp = player.maxHp;
      player.mana = player.maxMana;
      player.stamina = player.maxStamina;
      save();
    },
    openMap: () => book.show('map'),
    wants: (id) => quests.wants(id),
    fish: spot => fishing.start(spot),
    enterCabin: ship => {
      const door:Door={pos:ship.pos.clone(),yaw:ship.yaw,kind:'cabin',shipTrophies:[...sailing.trophies].map(id=>({kraken:'The Kraken',crab:'The Crab Colossus',sirens:'The Siren Choir',wyrm:'The Storm Wyrm',oldTeeth:'Old Teeth',leviathan:'The Leviathan'} as Record<string,string>)[id]??id),name:`Cabin of the ${ship.name}`,spec:{w:10,d:12,floors:1,roof:'tile',seed:4152},returnTo:()=>{sailing.leaveCabin();return{pos:player.pos.clone(),yaw:ship.yaw};}};
      void realm.enterInterior(door,'cabin',world.mats,spells);
    },
  });
  sailing.fromJSON(saveData?.world?.sailing);
  realm.overworldInteractables.push(...sailing.interactables);
  sailing.addPorts(islands.ports);
  boats.onLaunch = (at,yaw)=>sailing.launchRowboat(at,yaw);
  boats.onFish = (spot) => fishing.start(spot);
  realm.overworldInteractables.push(...boats.interactables);
  Object.assign(crownHooks, {
    toast: (m: string) => hud.toast(m),
    bossBar: (t: { hp: number; maxHp: number; alive: boolean } | null, name?: string) => hud.bossBar(t, name),
    give: (id: string, n: number) => giveItem(id, n),
    gold: (n: number) => player.prog.addGold(n),
    heal: () => { player.hp = player.maxHp; player.stamina = player.maxStamina; },
    hour: () => time.hour,
    save: () => save(),
  });
  Object.defineProperty(crownHooks, 'flags', { get: () => worldFlags }); // (declared further down)
  realm.overworldInteractables.push(...crownRoad.interactables);
  const orcChest = baseTable([[['warPaint', 3]], [['warPaint', 2], ['orcTusk', 2]], [['blackIronCoin', 3], ['warPaint', 2]], []]);
  Object.assign(orcHooks, {
    toast: (m: string) => hud.toast(m),
    bossBar: (t: { hp: number; maxHp: number; alive: boolean } | null, name?: string) => hud.bossBar(t, name),
    card: (title: string, sub: string) => hud.regionCard(title, sub, true),
    day: () => time.day + time.hour / 24,
    hour: () => time.hour,
    gold: (n: number) => player.prog.addGold(n),
    loot: (tier: number, gold: number) => {
      const got = rollChest(orcChest, tier, 1), names = got.items.map((id) => (player.equip.add(id, 1), ITEMS[id].name));
      player.prog.addGold(gold + got.gold);
      events.emit('equipmentChanged', {});
      return [`${gold + got.gold} gold`, ...names].join(', ');
    },
    over: () => realm.progress.bossDead,
    opened: () => realm.progress.gateOpen,
    strength: () => orcCamps.strength,
    save: () => save(),
  } satisfies Partial<RaidHooks>);
  Object.defineProperty(orcHooks, 'flags', { get: () => worldFlags }); // (declared further down, like crownHooks)
  realm.cryptBarred = () => orcCamps.barred;
  realm.overworldInteractables.push(...orcCamps.interactables);
  const roadLifeImpl: Partial<RoadLifeHooks> = {
    toast: (m) => hud.toast(m),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    dialogueOpen: () => dialogue.open,
    give: (id, n) => giveItem(id, n),
    take: (id, n) => takeItem(id, n),
    count: (id) => countItem(id),
    gold: (n) => player.prog.addGold(n),
    goldNow: () => player.prog.gold,
    xp: (n) => player.prog.addXp(n),
    hour: () => time.hour,
    day: () => time.day,
    save: () => save(),
    camera: () => r.camera,
    card: (title, sub) => hud.regionCard(title, sub, true),
  };
  Object.assign(roadLifeHooks, roadLifeImpl);
  Object.defineProperty(roadLifeHooks, 'flags', { get: () => worldFlags }); // (declared further down, like crownHooks)
  realm.overworldInteractables.push(...roadLife.interactables);
  realm.overworldInteractables.push(...arms.interactables);
  realm.overworldInteractables.push(encounters.interactable);
  realm.overworldInteractables.push(...roads.interactables, foraging.interactable, ...farmLife.interactables, ...landmarks.interactables);

  // ---- Buildings you can walk into ----------------------------------------------------
  // Every placed house registered its doorstep (world/doors.ts). Stepping through
  // builds the room behind it (world/interior.ts).
  const addDoors = (list: Door[]) => {
    for (const d of list) {
      const kind: InteriorKind = d.kind ?? 'home', name = d.name ?? 'the house';
      const where = REGIONS[regionAt(d.pos.x, d.pos.z)]?.name ?? 'Elder Glen';
      realm.overworldInteractables.push({
        pos: d.pos, radius: 2.1,
        label: () => `Enter ${name}`,
        enabled: () => realm.mode === 'overworld' && !player.mounted,
        action: () => void realm.enterInterior({ ...d, kind, name }, kind, world.mats, spells, (label: string, text: string) => dialogue.show(where, label, text, [{ label: 'Back.', run: () => dialogue.close() }])),
      });
    }
  };
  addDoors(DOORS);
  // The capital registers its doors when it is built (as you come near it).
  capital.onBuilt = (doors) => addDoors(doors);
  // ---- The Sanctum Below: Edric, the Hollowed, waits under the Gravewood pedestal ----
  const sanctum = { boss: null as CorruptedBrother | null, adds: [] as Undead[], spoke: false, met: false, chest: null as THREE.Vector3 | null };
  const EDRIC_WORDS = 'I knew you\u2019d come. Sooner or later I knew you\u2019d come down here, with that key in your hand.\n\n'
    + 'She was singing. Did you hear her? She was always singing.\n\n'
    + 'You beat me once, up there in the flowers. So I came down here, where the dark things live, and I gave myself to them. All of me. For the cursed strength to beat you.\n\n'
    + 'Get up, then. For Posy.';
  const fillSanctum = (it: Interior, extras: Interactable[]) => {
    const b = it.spots.boss, c = it.spots.chest;
    sanctum.chest = c ? c.pos.clone() : null;
    if (b && !worldFlags.edricHollowedDead) {
      const lo = it.at(-it.W / 2 + 1.2, -it.D / 2 + 1.2), hi = it.at(it.W / 2 - 1.2, it.D / 2 - 1.2);
      const boss = new CorruptedBrother(b.pos.clone(), b.yaw, r.scene, fx, { x0: lo.x, x1: hi.x, z0: lo.z, z1: hi.z });
      sanctum.boss = boss;
      sanctum.spoke = false;
      boss.onSummon = (at) => {
        sanctum.adds.push(...summonEdricDead(at, r.scene, fx, it.at(0, 0).y));
      };
      boss.onPhase2 = () => hud.toast('Edric: "MORE. Give me MORE!"');
      boss.onDeath = () => {
        worldFlags.edricHollowedDead = true;
        hud.bossBar(null);
        dialogue.show('Edric, the Hollowed', 'Brother of Posy', 'The dark goes out of him like breath. For a moment he is only a boy on the stone floor.\n\n\u201cTell her\u2026 tell her I tried.\u201d', [{ label: '(Say nothing.)', run: () => dialogue.close() }]);
        save();
      };
    }
    if (c) extras.push({
      pos: c.pos, radius: 2.2,
      label: () => 'Open the chest',
      enabled: () => !!worldFlags.edricHollowedDead && !worldFlags.gwChestOpened,
      action: () => {
        worldFlags.gwChestOpened = true;
        giveItem('hollowedBlade', 1);
        giveItem('posysRibbon', 1);
        player.prog.addGold(1500);
        hud.toast('+1500 gold');
        save();
      },
    });
  };
  const clearSanctum = () => {
    sanctum.boss?.dispose();
    sanctum.boss = null;
    for (const u of sanctum.adds) u.dispose();
    sanctum.adds = [];
    sanctum.chest = null;
    hud.bossBar(null);
  };
  const updateSanctum = (dt: number) => {
    const boss = sanctum.boss;
    if (boss) {
      // His words when you come near, then the fight.
      if (!sanctum.spoke && !dialogue.open && boss.position.distanceTo(player.pos) < 16) {
        sanctum.spoke = true;
        const again = sanctum.met;
        sanctum.met = true;
        dialogue.show('Edric, the Hollowed', 'Brother of Posy', again ? 'Back again? Good. I can do this forever. Can you?' : EDRIC_WORDS, [{ label: again ? 'Draw your sword.' : '\u2026', run: () => { dialogue.close(); boss.wake(); } }]);
      }
      boss.update(dt, player);
      if (sanctum.spoke && boss.alive) hud.bossBar(boss, boss.name, boss.phases);
    }
    for (const u of sanctum.adds) u.update(dt, player, sanctum.adds);
  };
  realm.onInterior = (it) => {
    if (it.kind === 'sandbox') return [];
    const extras: Interactable[] = [];
    portLife.interior(it,extras);
    if(it.kind==='cabin') {
      if(it.spots.cabinChart)extras.push({pos:it.spots.cabinChart.pos,radius:1.8,label:()=> 'Read the ship’s charts and voyage log',enabled:()=>true,action:()=>sailing.openOrders()});
      if(it.spots.cabinChest)extras.push({pos:it.spots.cabinChest.pos,radius:1.8,label:()=> 'Open the cargo and crew ledger',enabled:()=>true,action:()=>sailing.openCabin()});
      if(it.spots.cabinBunk)extras.push({pos:it.spots.cabinBunk.pos,radius:1.8,label:()=> 'Rest in the captain’s bunk',enabled:()=>true,action:()=>sailing.restInCabin()});
    }
    it.setDaylight(1 - time.state.night, time.hour);
    const herbTable = herbalism.interiorStation(it);
    if (herbTable) extras.push(herbTable);
    if (it.kind === 'sanctum') fillSanctum(it, extras);
    return extras;
  };
  realm.onInteriorLeave = () => {
    herbalism.leaveInterior();
    clearSanctum();
  };
  // (Nobody wears a quest marker until the new cast does: head positions and ids go here.)
  const questUI = new QuestUI(quests, hud, r.camera, () => null, () => []);
  questUI.attachScene(r.scene);
  // ---- Night raids (raid/raids.ts): the horn, the watch, the waves --------------------
  const raids = new Raids({
    scene: r.scene, fx,
    toast: (m) => hud.toast(m),
    addGold: (n) => player.prog.addGold(n),
    give: (id, n) => giveItem(id, n),
    bossBar: (t, name) => hud.bossBar(t, name),
    playerPos: () => player.pos,
    outdoors: () => realm.mode === 'overworld' && !realm.interior,
    mark: (m) => (questUI.urgent = m),
  }, farm.ranges, { flock: kingsRoad.flock, paddock: kingsRoad.paddock });
  raids.fromJSON(saveData?.world?.raids);
  // ---- Field bosses (bosses/fieldBosses.ts): named beasts with territories and bounties ----
  const bosses = new FieldBosses({
    scene: r.scene, fx,
    toast: (m) => hud.toast(m),
    give: (id, n) => giveItem(id, n),
    addGold: (n) => player.prog.addGold(n),
    bossBar: (t, name) => hud.bossBar(t, name),
    outdoors: () => realm.mode === 'overworld' && !realm.interior,
    bless: (b) => {
      arms.runtime.buffs.set(b.id, { id: b.id, label: b.label, left: b.sec, m: b.m });
      hud.toast(`${b.label} for ${Math.round(b.sec / 60)} min`);
    },
  });
  for (const d of BOSS_DEFS) {
    bosses.add(d);
    // Their lairs are trampled and bare.
    if (d.clearing) GRASS_MASKS.push({ x: d.home.x, z: d.home.z, r: d.clearing * 0.7, amount: 0.8, tint: 1 });
  }
  // No grass under the mere's water; little at the bottom of the sinkhole.
  GRASS_MASKS.push({ x: DROWNED_MERE.x, z: DROWNED_MERE.z, r: DROWNED_MERE.r + 1, amount: 1, tint: 1 });
  GRASS_MASKS.push({ x: SINKHOLE.x, z: SINKHOLE.z, r: SINKHOLE.r - 2, amount: 0.7, tint: 1 });
  // Doing something to a boss (laying a hand on the White Stag).
  realm.overworldInteractables.push({
    get pos() {
      return bosses.interaction(player.pos)?.at ?? new THREE.Vector3(0, -999, 0);
    },
    radius: 3.5,
    label: () => bosses.interaction(player.pos)?.label ?? '',
    enabled: () => !!bosses.interaction(player.pos),
    action: () => bosses.interaction(player.pos)?.act(),
  });
  bosses.fromJSON(saveData?.world?.bosses);
  if (TEST_MODE) bosses.enabled = false;
  // ---- Field abilities (paths/fieldAbilities.ts): Wind Step, Glide, Lantern Soul ----
  // (and the roster's classes: paths/roster, `field` in each class)
  player.fieldAirJumps = () => (player.paths.learned('gale') || skillRt.roster.field('airJump') ? 1 : 0);
  player.fieldGlide = () => player.paths.learned('windcaller') || skillRt.roster.field('glide');
  player.fieldSwim = () => (skillRt.roster.field('swim') ? 1.6 : 1);
  // A Brawler fights bare-handed, and a fist grows heavier with the class.
  player.canFightUnarmed = () => skillRt.roster.weight('brawler') > 0;
  player.fistDamage = () => (player.paths.learned('brawler') ? 14 + player.paths.level('brawler') * 0.6 : 10);
  player.onAirJump = () => fx.add.spawn({ pos: player.pos.clone().setY(player.pos.y + 0.2), spread: 0.6, count: 14, life: [0.2, 0.45], size: [0.16, 0.02], color: 0xe8fffb, color2: 0x6fd6c6, drag: 3 });
  const lantern = { light: null as THREE.PointLight | null };
  const lanternSoul = () => {
    const dark = realm.mode === 'dungeon' || (realm.mode === 'overworld' && time.state.night > 0.55);
    const want = (player.paths.learned('lightbinder') || skillRt.roster.field('light')) && dark && !player.dead;
    if (want && !lantern.light) lantern.light = spells.borrowLight(lantern);
    if (!want && lantern.light) (spells.returnLight(lantern.light), (lantern.light = null));
    if (lantern.light) {
      lantern.light.position.set(player.pos.x, player.pos.y + 2.4, player.pos.z);
      lantern.light.color.set(0xfff0c0);
      lantern.light.intensity = 3.2;
      lantern.light.distance = 14;
      lantern.light.decay = 1.4;
    }
  };
  guild.bounties = () => bosses.bounties();
  guild.onBounty = (id) => bosses.hear(id);
  // ---- The Adventurer's Guild: halls, the Hunt Map, the trophy rack, the Quartermaster ----
  for (const d of BOSS_DEFS) NAMED_KINDS.add(d.kind);
  guild.day = () => time.day;
  guild.toast = (m) => hud.toast(m);
  // Jobs that suit a class pay a quarter more when it's how you fight (your fighting class, or a magic class you know).
  guild.classFits = (ids) => {
    const a = player.paths.active;
    if (ids.includes(a)) return DISC[a].name;
    const m = ids.find((id) => DISC[id]?.fam === 'magic' && player.paths.learned(id));
    return m ? DISC[m].name : null;
  };
  guild.huntMarks = () => carto.huntMarks();
  guild.openWall = (hall, name) => { guild.close(); carto.openWall(hall, name); };
  guild.reportFinds = () => carto.reportFinds();
  guild.unreported = () => carto.unreported();
  guild.onTrophies = (ids) => world.guildHall.setTrophies(ids);
  world.guildHall.setTrophies(guild.trophyIds);
  shopUI.discount = () => guild.discount;
  hud.guildRank = guild.guildRank;
  guild.onPromote = (rank) => {
    hud.guildRank = rank;
    hud.regionCard(`${rank}-RANK`, 'The Adventurer\'s Guild', true);
    hud.toast(`Promoted to ${rank}-rank! ${RANKS[rankIndex(rank)].perks.join(' · ')}`);
    if (!TEST_MODE) dialogue.show('The Registrar', 'Adventurer\'s Guild', `By the charter of the Crown, you are ${rank}-rank. Here: the badge. The whole hall saw it, and the whole valley will hear. ${RANKS[rankIndex(rank)].perks.join('. ')}.`, [{ label: 'Thank you.', run: () => dialogue.close() }]);
  };
  guildHook.wall = (hall) => guild.open('board', hall as HallId);
  guildHook.map = (hall) => guild.open('map', hall as HallId);
  guildHook.ladder = (hall) => guildDesk(hall as HallId);
  guildHook.board = (hall) => guild.wallLook(hall as HallId);
  guildHook.quartermaster = () => quartermaster();
  const quartermaster = () => {
    const G = guild;
    const opts = G.quartermasterStock().map((x) => {
      const locked = rankIndex(x.rank) > rankIndex(G.guildRank);
      return {
        label: `${ITEMS[x.id].name} · ${x.marks} Marks${locked ? ` (${x.rank}-rank)` : ''}`,
        run: () => {
          if (locked) return void hud.toast(`The Quartermaster only sells that to ${x.rank}-rank and above.`);
          if (!G.spendMarks(x.marks)) return void hud.toast('Not enough Guild Marks.');
          giveItem(x.id, 1);
          hud.toast(`Bought ${ITEMS[x.id].name} for ${x.marks} Marks`);
          quartermaster();
        },
      };
    });
    dialogue.show('The Quartermaster', `Guild stores · you hold ${G.marks} Marks`, 'Marks only, no coin. You earn them on the Wall; you spend them here.', [...opts, { label: 'That\'s all.', run: () => dialogue.close() }]);
  };
  /** The Registrar's ledger, by the Rank Ladder: trophies handed over, exams, your fighting classes. */
  const guildDesk = (hall: HallId, text = 'Sign for your trophies here. Exams are taken by rank, in ink.') => {
    dialogue.show('The Registrar\'s Ledger', `Adventurer's Guild · ${guild.guildRank}-rank`, text, [
      ...guild.registrarOptions((t) => guildDesk(hall, t)),
      { label: 'Read the Rank Ladder.', run: () => { dialogue.close(); guild.open('roster', hall); } },
      { label: 'Read the Quest Wall.', run: () => { dialogue.close(); guild.open('board', hall); } },
      ...(DISCIPLINES.some((d) => d.fam === 'combat' && player.paths.learned(d.id)) ? [{ label: 'Change my fighting classes.', run: () => { dialogue.close(); skills.showLoadout(); } }] : []),
      { label: 'Close the ledger.', run: () => dialogue.close() },
    ]);
  };
  let shutters = 1;
  if (TEST_MODE) raids.auto = false;
  // The Seamanship calling (N): the sea's skill tree.
  const seaPanel = new SeamanshipPanel(() => ({ level: sailing.level, xpFrac: seamanshipLevel(sailing.xp).frac, picks: sailing.picks, stats: sailing.stats, learn: (id) => sailing.learn(id) }));
  seaPanel.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open) input.requestLock();
  };
  // The book: every menu in one window, four tabs with sub-tabs (ui/menuBook.ts).
  const skillsSub = (id: 'disc' | 'attr' | 'mast' | 'atlas' | 'load', label: string, key?: string) => ({
    id: 'skills-' + id, label, key, el: () => skills.el,
    isOpen: () => skills.open && skills.tabId === id,
    open: () => { skills.setTab(id); skills.toggle(true); },
    close: () => skills.toggle(false),
  });
  const book = new MenuBook([
    {
      id: 'character', label: 'Character', key: 'I',
      subs: [
        { id: 'inventory', label: 'Gear & Bag', key: 'I', see: true, el: () => inv.el, isOpen: () => inv.open && inv.viewId === 'items', open: () => { inv.setView('items'); inv.toggle(true); }, close: () => inv.toggle(false) },
        { id: 'stats', label: 'Stats', see: true, el: () => inv.el, isOpen: () => inv.open && inv.viewId === 'stats', open: () => { inv.setView('stats'); inv.toggle(true); }, close: () => inv.toggle(false) },
      ],
    },
    {
      id: 'skills', label: 'Skills', key: 'K',
      subs: [
        skillsSub('disc', 'Disciplines', 'K'),
        skillsSub('attr', 'Attributes'),
        skillsSub('mast', 'Mastery'),
        skillsSub('load', 'Loadout'),
        skillsSub('atlas', 'Class Atlas'),
        { id: 'herbal', label: 'Herbal', key: 'O', el: () => herbalism.ui.el, isOpen: () => herbalism.isOpen, open: () => herbalism.openCodex(), close: () => herbalism.ui.close() },
        { id: 'seamanship', label: 'Seamanship', key: 'N', el: () => seaPanel.el, isOpen: () => seaPanel.open, open: () => seaPanel.toggle(true), close: () => seaPanel.toggle(false) },
      ],
    },
    {
      id: 'journal', label: 'Journal', key: 'J',
      subs: [
        { id: 'quests', label: 'Quests', key: 'J', el: () => questUI.journal, isOpen: () => questUI.open, open: () => questUI.toggle(true), close: () => questUI.toggle(false) },
        // The Wardens' Bestiary (progression/bestiary.ts): its sub-tab appears with your first kill.
        { id: 'bestiary', label: 'Bestiary', key: 'L', el: () => bestiaryUI.el, isOpen: () => bestiaryUI.open, open: () => bestiaryUI.toggle(true), close: () => bestiaryUI.toggle(false), hidden: () => !bestiary.unlocked },
        // The Almanac (ui/almanac.ts): the calendar and its festivals, and the Lost Lanterns.
        { id: 'almanac', label: 'Almanac', el: () => almanac?.el ?? null, isOpen: () => !!almanac?.open, open: () => almanac?.toggle(true), close: () => almanac?.toggle(false) },
      ],
    },
    {
      id: 'map', label: 'Map', key: 'M',
      subs: [{
        id: 'map', label: 'Map', see: true, el: () => null,
        isOpen: () => worldMap.open || mapUI.open || !!darkJourney?.view.open,
        open: () => (realm.mode === 'dark' ? darkJourney?.view.toggleMap(true) : realm.mode === 'dungeon' ? mapUI.toggle(true) : realm.mode === 'interior' ? hud.toast('Step outside to read the map.') : worldMap.toggle(true)),
        close: () => (darkJourney?.view.open ? darkJourney.view.toggleMap(false) : worldMap.open ? worldMap.toggle(false) : mapUI.toggle(false)),
      }],
    },
  ]);
  questUI.onShowOnMap = (x, z) => {
    worldMap.focus(x, z);
    book.show('map');
  };
  questUI.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open) input.requestLock();
  };
  events.on('questChanged', () => save());
  events.on('equipmentChanged', () => questUI.refresh());
  farmLife.fromJSON(saveData?.world?.farm);
  landmarks.fromJSON(saveData?.world?.landmarks);
  player.onTeleport = (p) => {
    if (realm.mode !== 'overworld') return;
    terrain.warm(p);
    wildwood.warm(p, p);
  };
  // Resume where the player left off in the overworld (v6 saves).
  const resume = saveData?.world?.pos;
  if (resume && !TEST_MODE && !sailing.aboard) {
    const old = new THREE.Vector3(resume[0], resume[1], resume[2]);
    player.teleport(inValley(old.x,old.z) ? safeResume(valley, old, (at) => homes?.doorstep(at) ?? null) : saveData?.world?.flags?.['terrain:revision'] === TERRAIN_REVISION
      ? old.setY(Math.max(old.y, heightAt(old.x, old.z)) + .2) : migrateTerrainPosition(old));
  }
  dialogue.onToggle = (open) => {
    input.uiMode = open || inv.open || skills.open || mapUI.open || shopUI.open || herbalism.isOpen;
    if (open) input.exitLock();
    else if (!shopUI.open && !herbalism.isOpen) input.requestLock();
  };
  shopUI.onToggle = (open) => {
    input.uiMode = open || inv.open || skills.open || mapUI.open || dialogue.open || herbalism.isOpen;
    if (open) input.exitLock();
    else if (!dialogue.open && !herbalism.isOpen) input.requestLock();
  };
  // Arms and Crafting: the craft page at a station.
  arms.craft.onToggle = (open) => {
    input.uiMode = open || inv.open || skills.open || mapUI.open || dialogue.open || shopUI.open;
    if (open) input.exitLock();
    else if (!dialogue.open && !shopUI.open) {
      input.requestLock();
      save();
    }
  };
  if (saveData) {
    realm.progress = saveData.dungeon;
    realm.mineProgress = saveData.mine ?? { gateOpen: false, guardianDead: false };
    realm.maps = saveData.maps;
  }
  // Exploration: fog of war, regions and places (saved), the world map and minimap.
  const discovery = new Discovery();
  if (saveData?.world?.discovery) discovery.fromJSON(saveData.world.discovery);
  else discovery.startFresh();
  const worldMap = new WorldMapUI(discovery);
  worldMap.bossMarkers = () => bosses.markers();
  worldMap.siteMarkers = () => sites.markers();
  sites.fromJSON(saveData?.world?.sites);
  if (TEST_MODE) sites.enabled = false;
  // Whatever you can do at the nearest site.
  realm.overworldInteractables.push({
    get pos() {
      return sites.action(player.pos)?.at ?? new THREE.Vector3(0, -999, 0);
    },
    radius: 4,
    label: () => sites.action(player.pos)?.label() ?? '',
    enabled: () => !!sites.action(player.pos),
    action: () => sites.action(player.pos)?.act(),
  });
  // The sea's marks: your ships, wrecks, lit lighthouses, storms, sea routes and currents.
  worldMap.seaMarkers = () => sailing.seaMarkers();
  worldMap.seaLines = () => sailing.seaLines();
  worldMap.questMarkers = () => {
    const tracked = quests.tracked ?? quests.active()[0]?.id;
    // Only the tracked quest's next steps: the map is for following a quest, not
    // for finding them (quest givers show their ❗ when you meet them).
    return quests.markers().filter((m) => m.quest === tracked).map((m) => ({ x: m.x, z: m.z, kind: 'quest' as const, label: m.label, tracked: true }));
  };
  const worldFlags: Record<string, boolean | number | string> = saveData?.world?.flags ?? {};
  encounters.warFlags = worldFlags;
  // ---- Cartography (world/cartography.ts): map pieces, charts, rumour walls, treasure ----
  const carto = new Cartography({
    discovery, map: worldMap, scene: r.scene, flags: worldFlags,
    give: (id, n = 1) => giveItem(id, n),
    has: (id) => countItem(id) > 0,
    take: (id, n = 1) => { if (countItem(id) < n) return false; takeItem(id, n); return true; },
    gold: () => player.prog.gold,
    addGold: (n) => player.prog.addGold(n),
    toast: (m) => hud.toast(m),
    card: (t, sub, region) => hud.regionCard(t, sub ?? '', true, region ? regionArt(region) : null),
    xp: (n) => player.prog.addXp(n),
    day: () => time.day,
    save: () => save(),
    bosses: () => BOSS_DEFS.map((d) => {
      const st = bosses.st(d.id);
      return { id: d.id, name: d.name, title: d.title, x: d.home.x, z: d.home.z, found: !!st.found, slain: !bosses.available(d.id), heard: !!st.heard };
    }),
  });
  carto.place(cartoAvoid, BOSS_DEFS.map((d) => ({ id: d.id, x: d.home.x, z: d.home.z })));
  realm.overworldInteractables.push(carto.interactable);
  worldFlags['pa:revision']=PORT_REVISION;
  microDiscoveries = new MicroDiscoveries(
    r.scene,
    world.mats,
    worldFlags,
    giveItem,
    (n) => player.prog.addGold(n),
    (n) => player.prog.addXp(n),
    (m) => hud.toast(m),
  );
  realm.overworldInteractables.push(...microDiscoveries.interactables);
  // ---- Port Aurelle's daily life (world/port/life.ts) ----
  const portLife=new PortLife({
    port,player,flags:worldFlags,time,
    toast:m=>hud.toast(m),card:(a,b)=>hud.regionCard(a,b,false),
    read:(title,text,opts)=>dialogue.show(title,'Port Aurelle',text,opts??[{label:'Close.',run:()=>dialogue.close()}]),
    close:()=>dialogue.close(),save:()=>save(),give:giveItem,count:countItem,take:takeItem,
    enter:door=>void realm.enterInterior(door,door.kind??'hall',world.mats,spells,(label,text)=>dialogue.show('Port Aurelle',label,text,[{label:'Close.',run:()=>dialogue.close()}])),
    duelling:()=>duel.active,bout,
    trade:(show,back)=>sailing.tradeOptions('portAurelle',show,back),
  });
  realm.overworldInteractables.push(...portLife.interactables);
  hideHooks.push(h=>portLife.setVisible(!h));

  // The Gravewood: the graveyard trap in the dead wood behind the north-east hills.
  const gravewood = new Gravewood(r.scene, world.mats, fx, {
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    save: () => save(),
    flags: worldFlags,
  });
  void gravewood.warm(r.renderer, r.camera);
  // The painted meadow on the north road, where the pedestal's key lies.
  const meadow = new FlowerMeadow(r.scene, world.mats, fx, player, {
    flags: worldFlags,
    toast: (m) => hud.toast(m),
    give: (id, n) => giveItem(id, n),
    count: (id) => countItem(id),
    save: () => save(),
  });
  realm.overworldInteractables.push(...meadow.interactables);
  hideHooks.push((h) => meadow.setVisible(!h));
  // The pedestal's keyhole, its little door and the riddle scroll; the stair down to the Sanctum Below.
  const gwKey = new GravewoodKey(gravewood, r.scene, fx, {
    flags: worldFlags,
    count: (id) => countItem(id),
    give: (id, n) => giveItem(id, n),
    take: (id, n) => takeItem(id, n),
    toast: (m) => hud.toast(m),
    read: (title, text) => dialogue.show(title, 'A brittle scroll', text, [{ label: 'Roll it up.', run: () => dialogue.close() }]),
    enterSanctum: (door) => void realm.enterInterior(door, 'sanctum', world.mats, spells, (label: string, text: string) => dialogue.show('The Sanctum Below', label, text, [{ label: 'Back.', run: () => dialogue.close() }])),
    save: () => save(),
  });
  realm.overworldInteractables.push(...gwKey.interactables);
  hideHooks.push((h) => gwKey.setVisible(!h));
  desert = new GoldenExpanse(r.scene, fx, {
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    flags: worldFlags,
    give: (id, n) => giveItem(id, n),
    save: () => save(),
  }, () => time.hour);
  realm.overworldInteractables.push(...desert.interactables);
  // Ghagrabba's houses, shops, taverns and the palace open once the city has streamed in.
  desert.onDoors = (doors) => addDoors(doors);
  // ---- The White Mountains (world/mountains): the Iron Kettle, Kettle Cove, Copperbrook, Stonegate, Frostpeak ----
  const mtn = setupMountains({
    scene: r.scene, mats: world.mats, fx, player, quests, sailing, realm, flags: worldFlags,
    wheel: () => wheels.wheel,
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    talk: (name, title, text, opts) => dialogue.show(name, title, text, opts),
    close: () => dialogue.close(),
    save: () => save(),
    give: (id, n) => giveItem(id, n),
    shake: (n) => cam.shake(n),
    storm: (on) => (weather.forced = on ? 'storm' : null),
  });
  realm.overworldInteractables.push(...mtn.mountains.interactables);
  wildwood.clearings.push(...mtn.mountains.clearings);
  const landscape = new Landscape({ scene: r.scene, flags: worldFlags, toast: text => hud.toast(text), save: () => save() });
  worldFlags['terrain:revision'] = TERRAIN_REVISION;
  realm.overworldInteractables.push(...landscape.interactables);
  wildwood.clearings.push(...landscape.clearings);
  const warmLandscape = player.onTeleport;
  player.onTeleport = p => { warmLandscape?.(p); if (realm.mode === 'overworld' && !realm.interior) landscape.warm(p); };
  // The Verdant Woods: streamed forest districts and canopy.
  const elves = new ElvenForest({
    scene: r.scene, mats: world.mats, fx, player, quests, realm, flags: worldFlags,
    day: () => time.day, hour: () => time.hour,
    toast: text => hud.toast(text), card: (name, text) => hud.regionCard(name, text, true, regionArt('verdantElves')),
    give: (id, n) => giveItem(id, n), save: () => save(),
    close: () => dialogue.close(), talk: (name, title, text, opts) => dialogue.show(name, title, text, opts),
    bossBar: (target, name) => hud.bossBar(target, name),
    rest: hour => {
      time.skipTo(hour); player.hp = player.maxHp; player.mana = player.maxMana;
      player.stamina = player.maxStamina; save();
      hud.toast(hour === 20 ? 'You wait beside the lantern until moonrise.' : 'You rest beneath the boughs until morning.');
    },
  });
  { const previous = player.onTeleport; player.onTeleport = p => { previous?.(p); if (realm.mode === 'overworld' && !realm.interior) elves.warm(); }; }
  realm.overworldInteractables.push(...elves.interactables);
  wildwood.clearings.push(...elves.clearings);
  hideHooks.push(hidden => elves.setVisible(!hidden));
  // Island interiors stream independently of their permanent harbours.
  const archipelagos = new Archipelagos({
    scene: r.scene, mats: world.mats, fx, player, quests, sailing, ports: islands.ports.filter(p => p.def.style !== 'dwarven'),
    flags: worldFlags, day: () => time.day,
    toast: (text) => hud.toast(text),
    card: (name, text, region) => hud.regionCard(name, text, true, regionArt(region)),
    give: (id, n) => giveItem(id, n), save: () => save(),
    close: () => dialogue.close(), talk: (name, title, text, opts) => dialogue.show(name, title, text, opts),
    bossBar: (target, name) => hud.bossBar(target, name),
    gold: () => player.prog.gold, addGold: (n) => player.prog.addGold(n),
    craft: (kind, name) => arms.craft.show(kind, name, 0),
    rest: () => {
      time.skipTo(7); player.hp = player.maxHp; player.mana = player.maxMana;
      player.stamina = player.maxStamina;
      save(); hud.toast('You rest at the island shelter until morning.');
    },
  });
  realm.overworldInteractables.push(...archipelagos.interactables);
  wildwood.clearings.push(...archipelagos.clearings);
  {
    const mountainRest = sailing.onCharterRest;
    sailing.onCharterRest = () => {
      if (!archipelagos.voyaging) { mountainRest?.(); return; }
      void (async () => {
        if (realm.interior) await realm.leaveInterior();
        if (sailing.inCabin) sailing.leaveCabin();
        archipelagos.skipPassage();
      })();
    };
  }
  const coldMeter = new ColdMeter();
  // ---- Ghagrabba's streets and the scrap towns ----
  const ghDeps: GhagrabbaDeps = {
    scene: r.scene, fx, player, time, desert, flags: worldFlags,
    toast: (m) => hud.toast(m),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    give: (id, n) => giveItem(id, n),
  };
  const ghLife = new GhagrabbaLife(ghDeps);
  const scrapTowns = new ScrapTowns(ghDeps);
  realm.overworldInteractables.push(...ghLife.interactables, ...scrapTowns.interactables);
  hideHooks.push((h) => { ghLife.setVisible(!h); scrapTowns.setVisible(!h); });
  // The wilds: roaming packs along the Crown Road and King's Road, and the woods bosses' lairs.
  wilds = new Wilds(r.scene, fx, world.mats, {
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name, phases) => hud.bossBar(t, name, phases),
    flags: worldFlags,
    give: (id, n) => giveItem(id, n),
    gold: (n) => player.prog.addGold(n),
    save: () => save(),
    hour: () => time.hour,
    reward: (at, xp, gold) => rewards.spawn(at, xp, gold),
  });
  wilds.enabled = !TEST_MODE;
  realm.overworldInteractables.push(...wilds.interactables);
  // ---- The Sunwheels (story/sunwheel.ts): travel between them, rest, and the way into the Dark ----
  const wheels = setupWheels({
    player, fx, flags: worldFlags,
    show: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    teleport: (to) => {
      player.teleport(to);
      cam.snapTo(to);
    },
    toast: (m) => hud.toast(m), save: () => save(),
    stoneSites: () => sites.of('stone').map((st) => ({ id: st.id, x: st.x, z: st.z, n: st.n, read: !!sites.state[st.id]?.done })),
    gravewoodCleared: () => gravewood.cleared,
    gravewoodPedestal: () => gravewood.pedestalBase,
    // The Temple of the Dawn hears of the lanterns you've relit, and blesses you for them.
    rite: (node) => (node.id !== 'temple' || !lanterns.untold ? null : {
      label: `Tell the Dawn of the lanterns you've relit (${lanterns.untold}).`,
      run: () => {
        const told = lanterns.tell(), b = told.blessed;
        const gift = b
          ? ` The Dawn's blessing on you${b > 1 ? `, ${b} times over` : ''}: +${BLESS.hp * b} health, +${BLESS.mana * b} mana, +${BLESS.stamina * b} stamina.`
          : ` ${TELL_STEP - (lanterns.told % TELL_STEP)} more, and the Dawn will bless you for them.`;
        dialogue.show('The Temple of the Dawn', 'The Sunwheel', `The wheel warms under your hand. ${told.told} more lanterns burning again.${gift}${told.titleUp ? ` They will call you ${told.title} now.` : ''}`, [{ label: 'Step back.', run: () => dialogue.close() }]);
        save();
      },
    }),
  });
  realm.overworldInteractables.push(...wheels.interactables);
  darkJourney = new DarkJourney({
    r, player, cam, realm, fx, flags: worldFlags, network: wheels.wheel, dialogue,
    toast: text => hud.toast(text), save: () => save(),
    blocked: () => !!(gravewood.trapped || sailing.aboard),
    menuOpen: () => input.uiMode,
    wildWheels: () => sites.of('stone').map(s => ({ id: 'stone:' + s.id, name: `Sunwheel Stone ${s.n + 1}`, kind: 'stone', pos: new THREE.Vector3(s.x, heightAt(s.x, s.z), s.z) })),
    prepareLiving: at => { terrain.warm(at); landscape.warm(at); terrainDressing.warm(at); archipelagos.warm(at); elves.warm(at); },
    worldDeps: {
      level: (x, z) => zoneLevel(x, z, () => 0.5),
      toast: (t) => hud.toast(t),
      read: (title, text) => dialogue.show('In the Dark', title, text, [{ label: 'Leave it.', run: () => dialogue.close() }]),
      borrowed: () => [lanterns.interactable],
      loot: (at, tier) => {
        // What the Dark's dead left behind: coin, and the stuff of the Dark itself.
        const gold = 15 * tier + Math.floor(Math.random() * 18 * tier);
        rewards.spawn(at, 25 * tier, gold);
        const pool: [string, number][] = [['shadeSmoke', 1 + Math.floor(tier / 2)], ['gloamIchor', 1], ['boneDust', 2 + tier], ['riftShard', 1]];
        const got: string[] = [];
        for (const [id, n] of pool) if (ITEMS[id] && Math.random() < 0.55) { player.equip.add(id, n); got.push(`${n} ${ITEMS[id].name}`); }
        if (tier >= 4 && ITEMS.duskElixir && Math.random() < 0.3) { player.equip.add('duskElixir', 1); got.push('a Dusk Elixir'); }
        events.emit('equipmentChanged', {});
        return [`${gold} gold`, ...got].join(', ');
      },
    },
    readyDarkLand: () => void spread(terrain.prepareDark()),
    darkLand: (on) => { terrain.setDark(on); if (on) terrain.group.visible = true; },
    clock: () => ({ hour: time.hour, night: time.state.night }),
    wardlight: (x, z) => lanterns.litNear(x, z, 7),
    explorer: () => (creative.active ? creative.focus : null),
    keepVisible: () => [player.char.root, r.sky?.mesh, fx.drops.mesh],
    mapMode: open => {
      input.releaseAll();
      input.uiMode = open || inv.open || skills.open || dialogue.open || mapUI.open || worldMap.open;
      if (open) input.exitLock(); else if (!input.uiMode) input.requestLock();
    },
  });
  darkJourney.instant = TEST_MODE;
  r.after = (gl, eye, depth) => darkJourney!.crossing.draw(gl, eye, depth);
  wildwood.clearings.push(...darkJourney.clearings);
  // ---- The Lost Lanterns (world/lostLanterns.ts): relit across the world and the Dark; told of at the Temple's Sunwheel ----
  const lanternFestival = { on: () => false };
  const lanterns = new LostLanterns({
    scene: r.scene, fx, flags: worldFlags,
    toast: (m) => hud.toast(m),
    card: (t, sub) => hud.regionCard(t, sub, true),
    inDark: () => realm.mode === 'dark',
    hasLight: () => player.paths.learned('lightbinder') || skillRt.roster.field('light') || player.equip.items.some((it) => it.def.id === 'lanternCharm' && !!player.equip.slotOf(it.uid)),
    night: () => time.state.night,
    festival: () => lanternFestival.on(),
    save: () => save(),
    mats: { stone: world.mats.stone, timber: world.mats.timber, bark: world.mats.bark },
  }, lanternSpots);
  realm.overworldInteractables.push(lanterns.interactable);
  {
    // A fully lit region: by night, its foes hit you more softly.
    const recv = player.receiveAttack.bind(player);
    player.receiveAttack = (att) => {
      const w = realm.mode === 'overworld' ? lanterns.wardAt(player.pos.x, player.pos.z) : 0;
      return recv(w ? { ...att, damage: att.damage * (1 - w) } : att);
    };
  }
  const traversalView = new TraversalView(r.scene, player, r.camera, input);
  const terrainDressing = new TerrainDressing(r.scene, (x, z, radius) => wildwood.canPlace(x, z, radius));
  {
    const previous = player.onTeleport;
    player.onTeleport = p => {
      previous?.(p);
      if (realm.mode === 'overworld' && !realm.interior) terrainDressing.warm(p);
    };
  }
  hideHooks.push(hidden => terrainDressing.setVisible(!hidden));
  fieldLife = new FrontierLife({
    scene:r.scene,mats:world.mats,player,fx,flags:worldFlags,avoid:wildwood.clearings,
    save:()=>save(),toast:text=>hud.toast(text),talk:(name,title,text,options)=>dialogue.show(name,title,text,options),close:()=>dialogue.close(),
    give:(id,n)=>giveItem(id,n),has:(id,n)=>countItem(id)>=n,take:(id,n)=>{if(countItem(id)<n)return false;takeItem(id,n);return true;},
    gold:()=>player.prog.gold,addGold:n=>player.prog.addGold(n),xp:n=>player.prog.addXp(n),ink:(x,z,radius)=>discovery.inkAround(x,z,radius),
    rumor:(id,x,z,text)=>{if(!discovery.marks.some(m=>m.rumour==='field:'+id))discovery.addMark({kind:'rumour',x:x+35,z:z-25,r:100,rumour:'field:'+id,text,glyph:'camp',color:'#876c45'});},
  });
  realm.overworldInteractables.push(...fieldLife.interactables);
  wildwood.clearings.push(...fieldLife.clearings);
  questUI.fieldNotes=()=>fieldLife?.notes()??[];
  const baseSiteMarks = worldMap.siteMarkers;
  // ---- The calendar's festivals (world/calendar.ts, world/festivals.ts) ----
  const portV = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);
  const festivals = new Festivals({
    scene: r.scene, fx, player, flags: worldFlags,
    day: () => time.day, hour: () => time.hour,
    toast: (m) => hud.toast(m), card: (t, sub) => hud.regionCard(t, sub, true),
    give: (id, n) => giveItem(id, n),
    take: (id, n) => {
      if (countItem(id) < n) return false;
      takeItem(id, n);
      return true;
    },
    count: (id) => countItem(id),
    gold: (n) => player.prog.addGold(n),
    spend: (g) => {
      if (player.prog.gold < g) return false;
      player.prog.addGold(-g);
      return true;
    },
    xp: (n) => player.prog.addXp(n),
    bless: (b) => { arms.runtime.buffs.set(b.id, { id: b.id, label: b.label, left: b.sec, m: b.m }); hud.toast(`${b.label} for ${Math.round(b.sec / 60)} min`); },
    shop: (name, title, intro, stock) => showShop(name, title, intro, stock),
    bout: (spec, ring, onWin, onLose) => {
      duelWin = onWin;
      duelLose = onLose;
      duel.start({ ...spec, ring, radius: 9 });
    },
    marketStock: (seed) => {
      const rnd = mulberry32(seed * 104729 + 17);
      const lvl = player.paths.charLevel;
      const pool = Object.values(CATALOG_ITEMS).filter((d) => (d.rarity === 'rare' || d.rarity === 'epic') && (d.lvl ?? 1) <= lvl + 10 && (CATALOG_SOURCES[d.id] ?? []).some((t) => /^(chest|drop):/.test(t)) && d.kind !== 'material');
      const out: [string, number][] = [];
      for (let i = 0; i < 6 && pool.length; i++) {
        const d = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        out.push([d.id, Math.round(priceOf(d) * 1.6)]);
      }
      return out;
    },
    lanternRumour: () => {
      let best: LanternSpot | null = null, bd = Infinity;
      for (const s of lanterns.spots) {
        if (lanterns.isLit(s.id) || worldFlags['llHint:' + s.id]) continue;
        const dd = Math.hypot(s.x - player.pos.x, s.z - player.pos.z);
        if (dd < bd) { bd = dd; best = s; }
      }
      return best ? { id: best.id, x: best.x, z: best.z, region: best.region } : null;
    },
    riverX: (z) => riverX(z),
    save: () => save(),
  }, {
    harvestFair: fairAt.clone().setY(heightAt(fairAt.x, fairAt.z)),
    lanterns: portV(riverX(40) - 8, 40),
    blackMarket: portV(PORT_SPOTS.thievesDoor.x - 12, PORT_SPOTS.thievesDoor.z - 6),
    harbourWeek: portV(PORT_SPOTS.fishMarket.x + 6, PORT_SPOTS.fishMarket.z - 2),
    tourney: portV(CAPITAL_SPOTS.lists.x + 12, CAPITAL_SPOTS.lists.z),
    dawnVigil: portV(CHAPEL.x + 2.5, CHAPEL.z - 12),
    lists: listsAt.clone(),
  });
  {
    const prevCatch = fishing.onCatch;
    fishing.onCatch = (c) => {
      prevCatch?.(c);
      festivals.onCatch(c);
    };
    // Now and then a bottle comes up with a treasure map rolled inside.
    const prevCatch2 = fishing.onCatch;
    fishing.onCatch = (c) => {
      prevCatch2?.(c);
      if (Math.random() > (c.id === 'oldBoot' ? 0.5 : 0.04)) return;
      const loose = carto.looseTreasure().filter((id) => countItem(id) === 0 && !discovery.pieces.has(id));
      if (!loose.length) return;
      giveItem(loose[Math.floor(Math.random() * loose.length)], 1);
      hud.toast('Tangled in the line: a stoppered bottle, with a map rolled up inside.');
    };
    lanternFestival.on = () => festivals.isOn('lanterns');
  }
  // Lost Lanterns a fence sold you word of: marked on the map until lit.
  // ...and every one you've relit, as a small warm mark.
  const lanternHints = () => lanterns.spots.filter((s) => (worldFlags['llHint:' + s.id] && !lanterns.isLit(s.id)) || (lanterns.isLit(s.id) && !s.dark)).map((s) => lanterns.isLit(s.id)
    ? { x: s.x, z: s.z, kind: 'siteDone' as const, glyph: '✧', color: '#ffc860', label: 'A relit lantern' }
    : { x: s.x, z: s.z, kind: 'site' as const, glyph: '✦', color: s.dark ? '#b08aff' : '#ffc860', label: `A Lost Lantern (rumoured)${s.dark ? ' - in the Dark' : ''}` });
  worldMap.siteMarkers = () => [...baseSiteMarks(), ...landscape.markers(), ...elves.markers(), ...archipelagos.markers(), ...wheels.wheel.markers(), ...festivals.markers(), ...lanternHints(), ...fieldLife?.markers()??[]];
  almanac = new Almanac({
    day: () => time.day, hour: () => time.hour, moon: () => time.moonName,
    upcoming: () => festivals.upcoming(6),
    lanterns,
  });
  almanac.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open && !questUI.open) input.requestLock();
  };

  // ---- the item catalog (items/catalog): gear effects, set bonuses, one-use items, and where it all comes from ----
  const hereRegion = () => (realm.mode === 'dungeon' ? 'cresha' : realm.interior ? regionAt(realm.interior.door.pos.x, realm.interior.door.pos.z) : regionAt(player.pos.x, player.pos.z));
  const gearRt = new GearRuntime({
    scene: r.scene, player, rt: skillRt, arms: arms.runtime, toast: (m) => hud.toast(m),
    region: hereRegion, rain: () => weather.p.rain, hour: () => time.hour, day: () => time.day, inDungeon: () => realm.mode === 'dungeon',
    gold: (n) => player.prog.addGold(n), xp: (n) => player.prog.addXp(n),
    give: (id, n) => {
      player.equip.add(id, n);
      events.emit('equipmentChanged', {});
    },
    inDark: () => hereRegion() === 'demonContinent' || gravewood.trapped || sites.sites.some((s) => (s.kind === 'darkScar' || s.kind === 'wrongCircle') && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 80),
    inTown: () => realm.mode !== 'overworld' || !!realm.interior || roadDist(player.pos.x, player.pos.z) < 25 || Math.hypot(player.pos.x, player.pos.z) < TOWN_R + 40,
    recall: () => {
      const at = wheels.wheel.respawn;
      if (!at || realm.mode !== 'overworld') return false;
      player.teleport(at);
      events.emit('wheelTravel', { to: 'the Sunwheel' });
      return true;
    },
    returnHome: () => {
      const at = realm.respawnPoint;
      if (!at || realm.mode !== 'overworld') return false;
      player.teleport(at);
      return true;
    },
    detect: () => {
      let best: (typeof sites.sites)[number] | null = null, bd = Infinity;
      for (const s of sites.sites) {
        if (sites.state[s.id]?.seen) continue;
        const dd = Math.hypot(s.x - player.pos.x, s.z - player.pos.z);
        if (dd < bd) (bd = dd), (best = s);
      }
      if (!best) return null;
      sites.st(best.id).seen = true;
      return sites.name(best);
    },
    orePing: (radius) => {
      const veins = ORE_SENSE.near?.(player.pos, radius) ?? [];
      for (const v of veins) skillRt.vfx.pillar(v.clone(), 'light', 0.6, 6);
      return veins.length;
    },
  });
  skillRt.extra = () => {
    const a = mastery.effects();
    return { m: a.m, x: { ...a.x, ...Object.fromEntries(Object.entries(gearRt.x()).map(([k, v]) => [k, (a.x[k] ?? 0) + v])) } };
  };
  skillRt.recompute();
  const catalogSources = new CatalogSources({
    give: (id, n) => {
      player.equip.add(id, n);
      events.emit('equipmentChanged', {});
    },
    toast: (m) => hud.toast(m), region: hereRegion, day: () => time.day, playerLevel: () => player.prog.level,
    playerPos: () => player.pos as unknown as { distanceTo(v: unknown): number }, flags: worldFlags, gear: gearRt,
    owns: (id) => player.equip.items.some((it) => it.def.id === id),
    // Kill loot lands on the ground where the foe fell, glowing its rarity (not at sea: it would sink).
    drop: (id, n, at, keep) => !sailing.aboard && reagentDrops.spawn(id, n, at, { loot: true, keep }),
  });
  // ---- The Wardens' Bestiary: kills by kind, revealed drops, and the hunter's edge on them ----
  const bestiary = new Bestiary(worldFlags);
  bestiary.onNews = (m) => hud.toast(m);
  bestiary.give = (id) => giveItem(id, 1);
  const bestiaryUI = new BestiaryUI(bestiary, { has: (id) => !!worldFlags['cat:' + id] || player.equip.items.some((it) => it.def.id === id) });
  bestiaryUI.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open && !questUI.open) input.requestLock();
  };
  // It begins with the first thing you kill.
  events.on('enemyDied', () => {
    if (!bestiary.unlock()) return;
    hud.toast('You start a bestiary of what you have fought. Press L to read it.');
    save();
  });
  // Locks on chests, caches and hatches: picked with lockpicks, or forced with something heavy.
  // (a Rogue's light fingers count as fifteen levels of Dungeoneering at the lock)
  const locks = new Locks(player, worldFlags, (m) => hud.toast(m), () => player.paths.level('dungeoneering') + (skillRt.roster.field('locks') ? 15 : 0));
  locks.forceAny = () => skillRt.roster.field('force');
  GEAR.locks = locks;
  locks.onToggle = (open) => {
    input.uiMode = open || inv.open || skills.open || mapUI.open || dialogue.open || shopUI.open;
    if (open) input.exitLock();
    else if (!dialogue.open && !shopUI.open) input.requestLock();
  };
  // The one-of-a-kind items: the grappling hook, summoned spirits, traps, the flask, the pot, the bell.
  const specials = new Specials({
    scene: r.scene, player, rt: skillRt, arms: arms.runtime, toast: (m) => hud.toast(m), camera: r.camera,
    castRay: (o, dir, max) => physics.castRay(o, dir, max), day: () => time.day, flags: worldFlags,
    choose: (title, text, options) => dialogue.show(title, 'One thing to let go', text, options.map((o) => ({ label: o.label, run: () => (dialogue.close(), o.run()) }))),
    calmSea: (sec) => {
      const b = sailing.beast;
      if (!b || !b.alive || b.pos.distanceTo(player.pos) > 400) return false;
      b.calmT = Math.max(b.calmT, sec);
      return true;
    },
  });
  gearRt.specials = specials;
  // The roster's classes (paths/roster/engine.ts): summoned allies, trial counts, the blood of your people.
  ROSTER_HOOKS.summon = (kind, n, sec, dmg) => void specials.allies.summon(kind, n, sec, Math.round(dmg));
  FORGE_HOOKS.summon = (kind, n, sec, dmg) => void specials.allies.summon(kind, n, sec, Math.round(dmg));
  ROSTER_HOOKS.signal = (id) => quests.signal(id);
  ROSTER_HOOKS.toast = (m) => hud.toast(m);
  ROSTER_HOOKS.origin = () => player.prog.origin;
  // The Golden Expanse wears you down: heat, thirst, the sandstorm.
  gearRt.exposure = new Exposure({
    player, arms: arms.runtime, toast: (m) => hud.toast(m), region: hereRegion, hour: () => time.hour,
    sheltered: () => realm.mode !== 'overworld' || !!realm.interior || underRoof(),
    snow: () => weather.p.snow * Math.max(0.35, weather.p.wind),
    warmSpot: () => mtn.mountains.warmAt(player.pos.x, player.pos.z),
    warmBlood: () => /dwarf|dragon/i.test(String(player.prog.origin ?? '')),
    inTown: () => inCity(player.pos.x, player.pos.z),
    storm: () => desert?.storm ?? 0, fx: () => gearRt.fx, flags: worldFlags,
  });
  // One-use items, after the arms runtime's buffs and the recipe books.
  const prevConsume = player.onConsume;
  player.onConsume = (def) => {
    prevConsume?.(def);
    gearRt.consume(def);
    sound.hero.use(['map', 'survey', 'treasure', 'plan', 'note'].includes(def.use?.kind ?? '') ? 'read' : isDrunk(def) ? 'drink' : def.stats.heal || def.stats.restoreStamina ? 'eat' : 'other');
    if (['map', 'survey', 'treasure'].includes(def.use?.kind ?? '')) carto.read(def);
    if (def.use?.kind === 'plan' || def.use?.kind === 'note') {
      if (def.use.kind === 'plan') discovery.pieces.add(def.id);
      realm.readMapItem(def.id);
    }
  };
  // Dungeon plans and delvers' notes (dungeon/plans.ts): what you've read, where you found what.
  realm.planRead = (id) => discovery.pieces.has(id);
  realm.findTaken = (id) => (worldFlags['pf:' + id] as string | undefined) || undefined;
  realm.onFindTaken = (id, spot) => { worldFlags['pf:' + id] = spot; };
  // Mastery: gear that speeds it, and the Grandmaster pieces at rank 10.
  const baseGain = mastery.gain.bind(mastery);
  mastery.gain = (id, n) => baseGain(id, n * (1 + (gearRt.fx.masteryGain ?? 0)));
  const baseRank = mastery.onRank;
  mastery.onRank = (dd, rank, perks) => {
    baseRank?.(dd, rank, perks);
    if (rank >= 10) catalogSources.reward(`master:${dd.id}`, 'all');
  };
  // (Quests from an older save that no longer exist are skipped.)
  quests.fromJSON(saveData?.world?.quests);
  // ---- Origins (feat/origins): passives, Renown, legendary abilities, flight, NPC reactions ----
  const origins = wireOrigins({ player, skillRt, fx, scene: r.scene, input, cam, hud, dialogue, shopUI, quests, realm, time, weather, gravewood, foraging });
  events.on('mapRevealed', () => worldMap.markFogDirty());
  events.on('regionEntered', ({ id, name, subtitle, first }) => {
    regionName = name;
    if (started) hud.regionCard(name, subtitle, first, regionArt(id));
    if (first) save();
  });
  events.on('placeDiscovered', ({ name }) => {
    hud.toast('Discovered: ' + name);
    player.prog.addXp(25);
    save();
  });
  let regionName = 'Elder Glen';
  const perfOverlay = new URLSearchParams(location.search).has('perf')
    ? new PerfOverlay({
      renderer: r.renderer,
      terrainTiles: () => terrain.tileCount,
      vegetationTiles: () => wildwood.tileCount,
      physicsBodies: () => physics.world.bodies.len(),
      actors: () => targets.size,
      region: () => (realm.mode === 'dungeon' ? 'dungeon' : realm.interior ? regionAt(realm.interior.door.pos.x, realm.interior.door.pos.z) : regionAt(player.pos.x, player.pos.z)),
      position: () => player.pos,
    })
    : null;
  worldMap.onToggle = (open) => {
    if (!open) carto.mapClosed();
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open) input.requestLock();
  };
  // A new save isn't written until its hero is made, so leaving the title for
  // another slot doesn't leave this one holding a hero nobody created.
  let heroMade = !!saveData || TEST_MODE || SANDBOX_MODE;
  const save = () => {
    if (TEST_MODE && !location.search.includes('save')) return;
    if (!heroMade) return;
    darkJourney?.sync();
    const at = darkJourney?.saveAnchor ?? (realm.interior ? realm.interior.door.pos : realm.mode === 'overworld' ? player.pos : null);
    const pos = at ? ([+at.x.toFixed(2), +at.y.toFixed(2), +at.z.toFixed(2)] as [number, number, number]) : saveData?.world?.pos;
    writeSave(player, realm.seed, realm.maps, realm.progress, guild.toJSON(), { discovery: discovery.toJSON(), flags: worldFlags, pos, time: time.toJSON(), weather: weather.toJSON(), quests: quests.toJSON(), herbalism: herbalism.toJSON(), farm: farmLife.toJSON(), landmarks: landmarks.toJSON(), forage: foraging.toJSON(), wilds: population.toJSON(), raids: raids.toJSON(), bosses: bosses.toJSON(), sites: sites.toJSON(), horses: saveData?.world?.horses, fishing: fishing.toJSON(), sailing: sailing.toJSON(), arms: arms.toJSON() }, realm.mineProgress);
  };
  if (saveData) guild.fromJSON(saveData.guild);
  hud.guildRank = guild.guildRank;
  // Guild contracts show in the quest log (tracker, journal, map, waypoint).
  const guildContracts = linkGuildContracts(guild, quests);
  guildContracts.restore();
  sailing.restoreVoyage();
  realm.onSave = save;
  microDiscoveries.onSave = save;
  guild.onSave = save;
  guild.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open) input.requestLock();
  };
  mapUI.onChange = save;
  events.on('progressChanged', save);
  window.addEventListener('beforeunload', save);
  setInterval(save, 30000);
  mapUI.onToggle = (open) => {
    input.uiMode = open || inv.open || skills.open;
    if (open) input.exitLock();
    else input.requestLock();
  };
  inv.onQuickDrop = (slot, uid) => hud.onSlotDrop?.(slot, uid);
  let started = TEST_MODE || SANDBOX_MODE;
  let rewardsFrom = Infinity; // reward moments start a little after the game does (nothing from the starting kit or a loaded save)
  // Paused only when the player releases the mouse with Esc; the pause
  // overlay is always visible while paused, so the game never freezes silently.
  let pausedByUser = false;
  let hadLock = false;
  // Where a saved game picks up: where you left off, or at the front gate of
  // Ghagrabba (a setting on the title card, kept in this browser/app).
  const LOAD_KEY = 'fantasy.loadInto';
  const loadInto = () => {
    try {
      return localStorage.getItem(LOAD_KEY) ?? 'saved';
    } catch {
      return 'saved';
    }
  };
  let arrived = false;
  const overlays = buildOverlays((origin) => {
    if (origin) player.prog.origin = origin;
    started = true;
    rewardsFrom = performance.now() + 4000;
    heroMade = true;
    // Only redirect returning players who explicitly chose the east gate.
    if (!arrived && !RETURNING_FROM_SANDBOX && saveData && !TEST_MODE && loadInto() === 'ghagrabba' && realm.mode === 'overworld' && !realm.interior) {
      const [gx, gz] = EAST_GATE;
      const at = new THREE.Vector3(gx + 6, heightAt(gx + 6, gz) + 0.5, gz);
      player.teleport(at);
      player.yaw = -Math.PI / 2; // facing the gate (west)
      cam.yaw = -Math.PI / 2;
      cam.snapTo(at);
      hud.toast('Ghagrabba, the east gate');
    }
    arrived = true;
    pausedByUser = false;
    input.fallbackLook = true;
    input.requestLock();
  }, player.prog.origin, {
    get on() {
      return hud.damageNumbers;
    },
    set: (on: boolean) => {
      hud.damageNumbers = on;
      writeDamageNumbers(on);
    },
  });
  input.onLockFailed = () => hud.toast('Mouse not captured: click the game to capture it');
  if (TEST_MODE || SANDBOX_MODE) overlays.start.classList.add('hidden');
  if (SANDBOX_MODE) overlays.lockOrigin();
  {
    const row = overlays.start.querySelector('.desk-row');
    const b = document.createElement('button');
    const label = () => (loadInto() === 'ghagrabba' ? 'Load into: the gate of Ghagrabba' : 'Load into: where you left off');
    b.textContent = label();
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        localStorage.setItem(LOAD_KEY, loadInto() === 'ghagrabba' ? 'saved' : 'ghagrabba');
      } catch { /* (no storage: stays as it is) */ }
      b.textContent = label();
    });
    if (saveData) row?.appendChild(b);
  }
  // ---- Origins (feat/origins): a new game opens the character creator ----
  const creator = new CharacterCreator(origins);
  overlays.creator = (begin) => creator.show(begin);
  hud.onSlotDrop = (slot, uid) => {
    const eq = player.equip, it = eq.get(uid);
    if (!it) return;
    if (it.def.kind === 'consumable' && slot < eq.quick.length) {
      eq.quick = eq.quick.map((u) => (u === uid ? null : u));
      eq.quick[slot] = uid;
    } else hud.toast('Quick slots take potions and other usables');
    hud.markHotbarDirty();
  };
  inv.onToggle = (open) => {
    if (open) skills.toggle(false);
    document.body.classList.toggle('inv-open', open);
    input.uiMode = open || skills.open;
    if (open) input.exitLock();
    else if (!skills.open) input.requestLock();
  };
  skills.onToggle = (open) => {
    if (open) inv.toggle(false);
    document.body.classList.toggle('inv-open', open);
    input.uiMode = open || inv.open;
    if (open) input.exitLock();
    else if (!inv.open) input.requestLock();
    if (!open) save();
  };
  // Settings shared by the title and pause screens (ui/titleScreen.ts, ui/pauseScreen.ts).
  const desk = (window as any).desktop as { quit(): void; toggleFullscreen(): void } | undefined;
  const menuSettings = (withLoadInto: boolean): TitleToggle[] => {
    const out: TitleToggle[] = [
      {
        label: 'Damage numbers',
        value: () => (hud.damageNumbers ? 'On' : 'Off'),
        next: () => {
          hud.damageNumbers = !hud.damageNumbers;
          writeDamageNumbers(hud.damageNumbers);
          return hud.damageNumbers ? 'On' : 'Off';
        },
      },
    ];
    if (withLoadInto)
      out.push({
        label: 'Continue at',
        value: () => (loadInto() === 'ghagrabba' ? 'Gate of Ghagrabba' : 'Where you left off'),
        next: () => {
          try {
            localStorage.setItem(LOAD_KEY, loadInto() === 'ghagrabba' ? 'saved' : 'ghagrabba');
          } catch { /* (no storage) */ }
          return loadInto() === 'ghagrabba' ? 'Gate of Ghagrabba' : 'Where you left off';
        },
      });
    if (desk) out.push({ label: 'Fullscreen', value: () => 'F11', next: () => (desk.toggleFullscreen(), 'F11') });
    return out;
  };
  const showControls = () => {
    overlays.help.style.zIndex = '500';
    overlays.help.classList.remove('hidden');
  };
  const pauseScreen = createPauseScreen({
    resume: () => overlays.start.click(),
    save: () => {
      save();
      hud.toast('Game saved');
    },
    settings: menuSettings(false),
    controls: showControls,
    extra: () =>
      SANDBOX_MODE
        ? [
            { label: 'Sandbox controls', icon: 'sandbox', run: () => (pauseScreen.hide(), overlays.start.click(), sandbox?.openControls()) },
            { label: 'Return to your adventure', sub: 'Saves the Sandbox first', icon: 'continue', run: () => (save(), travelToSandbox(false)) },
          ]
        : [{ label: 'Combat Sandbox', sub: 'Every build at full power', icon: 'sandbox', run: () => (save(), travelToSandbox(true)) }],
    toTitle: () => location.reload(),
    quit: desk ? () => desk.quit() : undefined,
  });
  const pause = () => {
    if (!started || (TEST_MODE && !SANDBOX_MODE) || inv.open || skills.open || pauseScreen.open) return;
    pausedByUser = true;
    const [d0, d1] = time.label.split(', ');
    pauseScreen.show((player.prog.look as { name?: string } | undefined)?.name || 'The world waits', [
      { label: 'Region', value: SANDBOX_MODE ? 'Sandbox' : regionName },
      { label: d0 ?? 'Day', value: d1 ?? '' },
      { label: 'Level', value: String(player.prog.level) },
      { label: 'Gold', value: player.prog.gold.toLocaleString() },
    ]);
  };
  // The save as it was at boot: a fresh game autosaves while booting (the main
  // quest begins), and that must not hide the character creator.
  if (!TEST_MODE && saveData) {
    overlays.lockOrigin();
    const cta = overlays.start.querySelector('.cta')!;
    cta.textContent = 'CLICK TO CONTINUE';
  }
  // Save slots: pick whose game this is, name a save, or start a new one.
  if (!TEST_MODE && !SANDBOX_MODE) {
    const picker = buildSavePicker(overlays.start.querySelector('.title-card')!);
    overlays.start.querySelector('.cta')!.after(picker.el);
  }
  let titleScreen: ReturnType<typeof createTitleScreen> | null = null;
  // The title screen (ui/titleScreen.ts): the first thing you see. The old start card stays as the pause screen.
  if (!TEST_MODE && !SANDBOX_MODE && !RETURNING_FROM_SANDBOX) {
    overlays.start.classList.add('hidden');
    const settings = menuSettings(!!saveData);
    titleScreen = createTitleScreen({
      begin: () => overlays.start.click(),
      sandbox: () => {
        save();
        travelToSandbox(true);
      },
      controls: showControls,
      settings,
      quit: desk ? () => desk.quit() : undefined,
    });
  }
  document.addEventListener('pointerlockchange', () => {
    if (input.locked) hadLock = true;
    // Losing a lock we had (Esc, alt-tab) pauses; a lock that never took doesn't.
    else if (hadLock && !input.uiMode && !inv.open && !mapUI.open && !dialogue.open) {
      hadLock = false;
      pause();
    }
  });
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Escape' || e.code === 'KeyM') && worldMap.open) {
      worldMap.toggle(false);
      // This press must not reach the simulation and reopen the map. (Input's
      // own listener was registered first, so the press is already queued.)
      input.consume(e.code);
      return;
    }
    if (e.code === 'Escape' && (dialogue.open || mapUI.open || inv.open || skills.open || herbalism.isOpen)) return;
    if (e.code === 'Escape' && !input.locked && !inv.open && !skills.open && !mapUI.open && !dialogue.open && !pausedByUser) pause();
  });

  const useHotbar = (i: number) => {
    const eq = player.equip;
    if (player.dead || input.uiMode) return;
    const it = eq.get(eq.quick[i]);
    if (!it) return;
    hud.pulseSlot(i);
    if (it.def.kind === 'consumable') player.drink(it.uid);
    hud.markHotbarDirty();
  };

  const techniqueLibrary = new TechniqueLibrary(techniques,
    () => started && !input.uiMode && !pausedByUser && !paused && !player.adventure.busy && !player.adventure.gliding && overlays.help.classList.contains('hidden') && !filmPlaying() && !rewardPlaying() && !player.dead && !player.vehicle && !player.swimming && !sailing.atHelm,
    open => {
      input.uiMode = open || dialogue.open || inv.open || skills.open || mapUI.open || worldMap.open || shopUI.open || questUI.open || herbalism.isOpen;
      if (open) input.exitLock();
      else if (!input.uiMode) input.requestLock();
    }, save);

  // The reward moment: a new weapon, good armour, a key item or a new discipline gets its own little scene.
  const rewardUI = new RewardUI();
  rewardUI.blocked = () => filmPlaying() || player.hp <= 0;
  rewardUI.onOpen = () => {
    input.uiMode = true;
    input.exitLock();
  };
  rewardUI.onClose = () => {
    input.uiMode = dialogue.open || inv.open || skills.open || mapUI.open || shopUI.open || questUI.open;
    if (!input.uiMode) input.requestLock();
  };
  const firstLine = (t: string) => (t.match(/^[^.!?]*[.!?]/)?.[0] ?? t).trim();
  player.equip.onGain = (inst) => {
    if (performance.now() >= rewardsFrom) audio.play(itemSound(inst.def.kind));
    if (TEST_MODE || SANDBOX_MODE || performance.now() < rewardsFrom) return;
    const caption = rewardCaption(inst.def);
    if (!caption) return;
    rewardUI.show({ caption, name: inst.def.name, sub: firstLine(inst.def.desc ?? ''), icon: () => iconFor(inst.def.id), rarity: inst.def.kind === 'key' ? 'key' : inst.def.rarity });
  };
  events.on('disciplineLearned', ({ id }) => {
    const d = DISC[id];
    if (!d || TEST_MODE || SANDBOX_MODE || performance.now() < rewardsFrom) return;
    rewardUI.show({ caption: 'New discipline', name: d.name, sub: firstLine(d.flavour), icon: classEmblemIcon(d.id, CLASS_HEX[d.color] ?? '#d9b15a', CLASS_SIGILS[d.id] ?? CLASS_SIGILS.runecraft, d.fam), rarity: 'class' });
  });

  // Boss intros: the first time a boss's bar comes up, its painted film plays and the world holds still.
  hud.onBossShown = (name) => {
    if (TEST_MODE || SANDBOX_MODE || filmPlaying()) return;
    const id = bossFilmFor(name);
    if (!id || filmSeen(id)) return;
    input.uiMode = true;
    input.exitLock();
    void playFilm(id).done.then(() => {
      input.uiMode = dialogue.open || inv.open || skills.open || mapUI.open || shopUI.open || questUI.open;
      if (!input.uiMode) input.requestLock();
    });
  };

  events.on('playerDied', () => {
    if (SANDBOX_MODE) return;
    if (darkJourney?.active) {
      const journey = darkJourney;
      setTimeout(() => { if (journey.active && player.dead) journey.recoverDeath(); }, TEST_MODE ? 4200 : 6500);
      return;
    }
    setTimeout(async () => {
      // Dying in the Sanctum Below puts you back up the stair.
      if (realm.interior?.kind === 'sanctum') await realm.leaveInterior();
      // Dying in the Gravewood's trap wakes you at its gate.
      const at = gravewood.respawnPoint ?? (realm.mode === 'overworld' && !realm.interior ? wheels.wheel.respawn : null) ?? realm.respawnPoint;
      player.respawn(at);
      cam.snapTo(at);
    }, TEST_MODE ? 4200 : 6500); // (long enough to take in the death screen)
  });

  // Nudge the player when they can afford their active class's next level.
  let couldLevel = player.paths.canInvest(player.paths.active);
  events.on('progressChanged', () => {
    const P = player.paths, can = P.canInvest(P.active);
    if (can && !couldLevel && !skills.open) hud.toast(`Enough XP to raise ${DISC[P.active].name} · press K`);
    couldLevel = can;
  });

  // ---- loop -----------------------------------------------------------------
  let hitStop = 0;
  let paused = false;
  sailing.audible = () => !paused;
  let simSteps = 0;
  player.onHitStop = (s) => (hitStop = Math.max(hitStop, s));
  // ---- Creative mode (F8): fly in first person, set the time and the weather (ui/creative.ts) ----
  let creativeWasInvulnerable = false;
  const creative = new CreativeMode({
    camera: r.camera,
    canvas: r.renderer.domElement,
    time,
    weather,
    playerPos: () => player.pos,
    land: (at, eye) => {
      terrain.warm(at);
      if (darkJourney?.active) at.copy(darkJourney.landing(eye));
      else {
        landscape.warm(at);
        terrainDressing.warm(at);
      }
      player.teleport(at);
      cam.snapTo(at);
    },
    onToggle: (on) => {
      const ui = document.getElementById('ui');
      if (ui) ui.style.visibility = on ? 'hidden' : '';
      player.char.root.visible = !on;
      if (on) creativeWasInvulnerable = player.invulnerable;
      player.invulnerable = on || creativeWasInvulnerable;
      input.releaseAll();
      player.clearCombatInput();
      input.uiMode = on;
      if (on) input.exitLock();
      else input.requestLock();
    },
    dark: () => !!darkJourney?.active,
    cross: (under) => !!darkJourney?.crossFlying(under),
    canOpen: () => (realm.mode === 'overworld' || !!darkJourney?.active) && !darkJourney?.crossing.active && !realm.interior && !realm.busy && !sailing.aboard && !player.dead,
    toast: (t) => hud.toast(t),
  });
  if (new URLSearchParams(location.search).has('creative')) setTimeout(() => creative.toggle(true), 1200);
  /** where the world streams around: you, or the ground under the creative camera */
  const streamPos = () => (creative.active ? creative.focus : player.pos);

  let acc = 0;
  let last = performance.now();
  let asleep = false;
  // Test runs on a software rasteriser (headless CI) can stall for seconds while
  // the GPU process draws, and the tests measure the world in real seconds.
  // There, draw only a few frames a second and let the simulation catch up
  // across long frames instead of slowing down.
  const CATCH_UP = LEAN_TEST;
  // For everyone else the world keeps its own time down to 8 frames a second (below
  // that it slows). If the steps themselves are what is slow, fewer are taken: catching
  // up would only make the next frame later still.
  const MAX_FRAME_MS = CATCH_UP ? 8000 : 125;
  const MAX_STEPS = CATCH_UP ? 480 : 8;
  let lastDraw = -1e9;
  let fpsAcc = 0, fpsFrames = 0;
  const renderPos = new THREE.Vector3();
  const slotActions = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8'] as const;

  /** One fixed simulation step (tests can also drive it directly: __game.stepSim). */
  const simStep = () => {
    simSteps++;
    sandbox?.update(STEP);
    if (input.wasPressed('inventory')) inv.toggle();
    if (input.wasPressed('skills')) skills.toggle();
    if (input.pressedKey('KeyN')) seaPanel.toggle();
    // L: the Wardens' Bestiary (L is the ship's lantern only when aboard).
    if (input.pressedKey('KeyL') && !sailing.aboard && !player.swimming) {
      if (!bestiary.unlocked) hud.toast('You have no bestiary yet. It begins with your first kill.');
      else if (bestiaryUI.open) bestiaryUI.toggle(false);
      else book.show('bestiary');
    }
    if (input.wasPressed('help')) overlays.toggleHelp();
    if (input.wasPressed('map')) {
      if (realm.mode === 'dark') darkJourney?.view.toggleMap();
      else if (realm.mode === 'dungeon') mapUI.toggle();
      else if (realm.mode === 'interior') hud.toast('Step outside to read the map.');
      else worldMap.toggle();
    }
    techniques.update(STEP, !sailing.atHelm);
    if(!sailing.atHelm && !player.swimming) slotActions.forEach((a, i) => input.wasPressed(a) && useHotbar(i));
    if (realm.mode === 'overworld') { updateSea(STEP,sailing.current?.pos??player.pos,weather.p); sailing.preStep(STEP); }
    if (!creative.active) player.update(STEP, input, cam);
    darkJourney?.update(STEP);
    // The Dark keeps the Lost Lanterns that were hung in it (relit, they hold the tether).
    if (realm.mode === 'dark') lanterns.update(STEP, player.pos, player.center, !player.dead);
    combat.tick(STEP); // stance, openings and wind-ups of everything that fights (combat/core.ts)
    mtn.update(STEP, realm.mode === 'overworld' && !realm.interior); // the White Mountains, and the Iron Kettle's passage
    landscape.update(STEP, streamPos(), realm.mode === 'overworld' && !realm.interior);
    terrainDressing.update(STEP, streamPos(), realm.mode === 'overworld' && !realm.interior);
    archipelagos.update(STEP, realm.mode === 'overworld' && !realm.interior);
    elves.update(STEP, realm.mode === 'overworld' && !realm.interior);
    fieldLife?.update(STEP, realm.mode === 'overworld' && !realm.interior);
    stepImpacts(STEP); // knocked foes meeting walls, fences, braziers, water (combat/impacts.ts)
    director.tick(STEP, player); // attack turns (combat/ai.ts)
    skillRt.update(STEP);
    gearRt.update(STEP); // the item catalog's gear effects (items/catalog)
    arms.update(STEP, input); // Arms and Crafting (feat/arms)
    herbalism.update(STEP);
    if (input.pressedKey('KeyO') && !sailing.aboard && !player.swimming) (herbalism.isOpen ? herbalism.ui.close() : herbalism.openCodex());
    // B on land: brew from the Herbalist's Satchel (B is the spyglass only when aboard).
    if (input.pressedKey('KeyB') && !sailing.aboard && !player.swimming && herbalism.count('herbalistSatchel') > 0) herbalism.openField();
    origins.update(STEP); // ---- Origins (feat/origins) ----
    lanternSoul(); // (Lightbinder's field ability: in the dark, above and below ground)
    if (realm.mode === 'overworld') {
      slimes.update(STEP, player);
      population.update(STEP, player, time.hour, time.day);
      if (PARKED.raids) raids.update(STEP, player, time.hour, time.day);
      if (PARKED.raids) raids.tail(STEP, player);
      bosses.update(STEP, player, time.hour, time.day);
      sites.update(STEP, player);
      drownedWalk.update(STEP, player);
      for (let n = 0; n < 4; n++) coast.state.lit[n] = !!sites.st('coastBeacon' + n).done;
      coast.state.peace = !!sites.st('saltreach0').done;
      coast.state.wreckersDown = !!sites.st('wreckers0').k?.out;
      encounters.update(STEP, time.hour, weather.p.rain);
      lanterns.update(STEP, player.pos, player.center, realm.mode === 'overworld' && !realm.interior && !player.dead);
      carto.update(STEP, player.pos, realm.mode === 'overworld' && !realm.interior && !player.dead);
      if (PARKED.festivals) festivals.update(STEP);
      crownRoad.update(STEP, player, time.state.night);
      orcCamps.update(STEP, player, time.state.night);
      orcRaids.update(STEP, player);
      roadLife.step(STEP, player);
      duel.update(STEP);
      gravewood.update(STEP, player);
      desert?.update(STEP, player);
      wilds?.update(STEP, player);
    }
    realm.update(STEP);
    afflictions.update(STEP);
    rewards.update(STEP, player.center);
    // Interaction: nearest enabled thing in reach.
    let best: (typeof realm.interactables)[number] | null = null;
    let bestD = Infinity;
    if (!player.dead && !player.act) {
      // (Distance first, then the enabled() check, which may consult quests and
      // flags: hundreds of them used to run sixty times a second.)
      const px = player.pos.x, pz = player.pos.z;
      for (const it of realm.interactables) {
        const d = Math.hypot(it.pos.x - px, it.pos.z - pz);
        if (d >= it.radius || d >= bestD) continue;
        if ((it as { level?: number }).level !== undefined && Math.abs(player.pos.y - (it.pos.y - 0.4)) > (it as { level?: number }).level!) continue;
        if (!it.enabled()) continue;
        {
          bestD = d;
          best = it;
        }
      }
    }
    hud.prompt(!player.adventure.busy && best && !sailing.spyglass ? best.label() : null);
    if (dialogue.open) hud.prompt(null);
    else if (best && input.wasPressed('interact')) best.action();
    spells.update(STEP);
    world.update(STEP);
    fx.update(STEP, r.renderer.domElement.height, r.camera.fov);
    physics.step(STEP);
    input.endStep();
  };
  if (SANDBOX_MODE) {
    const door: Door = {
      pos: new THREE.Vector3(0, 0, 10),
      yaw: Math.PI,
      kind: 'sandbox',
      name: 'Sandbox',
      spec: { w: 52, d: 52, floors: 1, roof: 'tile', seed: 5301 },
    };
    await realm.enterInterior(door, 'sandbox', world.mats);
    cam.distance = 5.5;
    cam.snapTo(player.pos);
    sandbox = new SandboxArena(r.scene, player, skillRt, realm.interior!, cam, input, fx, {
      clearEffects: () => {
        skillRt.clearPracticeEffects();
        spells.clearProjectiles();
        arms.ranged.clear();
        specials.allies.clear();
      },
      save,
      debug: () => combatDebug.toggle(),
      banner: (text) => hud.showBanner(text),
      message: (text) => hud.toast(text),
      leave: () => {
        save();
        travelToSandbox(false);
      },
      toggle: (open) => {
        paused = open;
        input.uiMode = open || inv.open || skills.open || dialogue.open;
        if (open) {
          pausedByUser = false;
          overlays.start.classList.add('hidden');
          input.exitLock();
        } else input.requestLock();
      },
    });
    if (!TEST_MODE) sandbox.openControls();
  }
  if (RETURNING_FROM_SANDBOX && saveData) overlays.start.click();

  const perf = { sim: 0, render: 0, frame: 0 };
  let toldSlow = false;
  let wasInGhagrabba = false;
  let frameDue = 0;
  const showFps = fpsCounter(() => r.scaleNow * Q.pixelRatio);
  const frame = (now: number) => {
    // Ask for the next frame first: an exception in one system is reported but
    // does not stop the game loop.
    requestAnimationFrame(frame);
    // Tests park an idle game (it would otherwise keep rendering in the background).
    if (asleep) {
      last = now;
      return;
    }
    // The player's frame rate limit: skip this one unless the next is due.
    if (G.fpsLimit) {
      if (now < frameDue - 1) return;
      frameDue = Math.max(frameDue, now - 1000 / G.fpsLimit) + 1000 / G.fpsLimit;
    }
    const t0 = performance.now();
    // rAF timestamps can precede `last` after a long stall (shader compiles), so
    // clamp at 0 as well as capping big gaps.
    const dtMs = Math.max(0, Math.min(MAX_FRAME_MS, now - last));
    last = now;
    const dt = dtMs / 1000;
    // Pause the world while the title/pause overlay is up (never in tests).
    const overlayUp = (!TEST_MODE || SANDBOX_MODE) && (!started || pausedByUser);
    // Between the worlds: the pull, and what comes up out of it (render/crossing.ts).
    darkJourney?.cross(paused || overlayUp ? 0 : dt);
    // Hit-stop is a brief slow-motion rather than a hard freeze.
    techniqueLibrary.update(dt);
    traversalView.update(dt, realm.mode === 'overworld' || realm.mode === 'dark' || realm.interior?.kind === 'sandbox');
    const timeScale = (hitStop > 0 ? 0.1 : 1) * (sandbox?.settings.speed ?? 1) * techniqueLibrary.timeScale;
    hitStop = Math.max(0, hitStop - dt);
    const simDt = dt * timeScale;
    acc += simDt;
    let steps = 0;
    if (paused || overlayUp || mapUI.open || worldMap.open || darkJourney?.view.open || (darkJourney?.active && !darkReady) || darkJourney?.crossing.holding || filmPlaying() || rewardPlaying()) acc = 0;
    const most = !CATCH_UP && perf.sim > 40 ? 4 : MAX_STEPS;
    while (acc >= STEP && steps < most) {
      acc -= STEP;
      steps++;
      simStep();
    }
    if (acc >= STEP) acc %= STEP; // (what could not be caught up is let go, but not the part of a step)
    const t1 = performance.now();

    const alpha = acc / STEP;
    if (!paused) player.present(alpha, overlayUp ? 0 : simDt);
    renderPos.copy(player.char.root.position);
    if (!paused) realm.present(alpha, overlayUp || mapUI.open ? 0 : simDt);
    if (!paused && realm.mode === 'overworld') gravewood.present(alpha, overlayUp || worldMap.open ? 0 : simDt, player, r.camera);
    if (!paused && realm.mode === 'overworld') mtn.frame(alpha, overlayUp || worldMap.open ? 0 : simDt);
    coldMeter.update(gearRt.exposure?.cold ?? 0, gearRt.exposure?.coldRate ?? 0);
    arms.frame(dt); // Arms and Crafting (feat/arms): aim camera, reticle
    if (!paused && realm.mode === 'overworld') wilds?.present(alpha, overlayUp || worldMap.open ? 0 : simDt, player);
    if (!paused) reagentDrops.update(dt, player.pos);
    cam.update(dt, renderPos, player.sprinting);
    creative.update(dt); // creative mode takes the camera after the game's own
    creatureView.camera = r.camera.position;
    creatureView.player = player;
    creatureView.night = time.hour < 5.5 || time.hour > 20.5;
    tickBoarFur(dt);
    tickSpiderFur(dt);
    tickBatFur(dt);
    tickWolfFur(dt);
    tickStagFur(dt);
    tickWightHair(dt);
    tickGoblinFur(dt);
    tickRatFur(dt);
    tickDelverFur(dt);
    tickUndeadHair(dt);
    guardArc.update(dt);
    combatDebug.update();
    telegraphs.enabled = sandbox?.settings.footprints ?? false;
    telegraphs.update();
    sandbox?.present(alpha, paused ? 0 : simDt);
    sandbox?.frame();
    trail.update(dt);
    updateSnare(player);
    r.camera.getWorldDirection(player.aimDir);
    ambient.update(dt, r.camera.position);
    // Sea simulation advances on the fixed step; rendering reads the same clock.
    ocean.update(dt, r.camera.position);
    // Time of day and weather drive the sky, light, water, grass and sound.
    const worldRunning = !SANDBOX_MODE && !darkJourney?.active && !(paused || overlayUp || mapUI.open || worldMap.open || questUI.open);
    // (the Dark keeps the living world's hours: its clock runs on while you are there)
    if (worldRunning || (darkJourney?.active && !SANDBOX_MODE && !darkJourney.crossing.holding && !paused && !overlayUp && !darkJourney.view.open && !dialogue.open)) time.update(dt);
    if (darkJourney?.active) darkJourney.light(dt);
    const here = realm.mode === 'dungeon' ? 'cresha' : realm.interior ? regionAt(realm.interior.door.pos.x, realm.interior.door.pos.z) : regionAt(player.pos.x, player.pos.z);
    weather.update(worldRunning ? dt : 0, here === 'ocean' ? 'portAurelle' : here, time.hour);
    const ts = time.state, wp = realm.mode === 'overworld' ? localWeather(weather.p, player.pos.x, player.pos.z) : weather.p;
    if (realm.mode !== 'overworld') homes?.update(0, ts.night, false);
    if (realm.mode === 'overworld') {
      r.applyTime(dt, ts, wp);
      gravewood.atmosphere(r, player.pos);
      coast.atmosphere(r, player.pos);
      desert?.atmosphere(r);
      precip.update(dt, r.camera.position, wp);
      // What the sea shows you from far off: weather standing on the water, land over the edge.
      const offing = !realm.interior && seaward(player.pos.x, player.pos.z);
      if (offing && r.sky) farLand ??= new FarLand(r.scene);
      const air = r.post?.finalMat.uniforms, light = { ...ts, haze: r.haze };
      r.offing += ((offing ? 1 : 0) - r.offing) * Math.min(1, dt * 0.6);
      farLand?.update(r.camera.position, offing, light, wp);
      clearAir = Math.max(0.04, 1 - wp.fog * 0.75 - wp.rain * 0.3);
      sailing.offshore = offing;
      seaSigns(offing, simDt, light, wp);
      // In a fog bank the sky goes too, and the sea with it.
      const bank = r.offing * Math.max(0, Math.min(1, (wp.fog - 0.55) * 0.95 + wp.rain * 0.15));
      if (air) air.uMist.value = Math.max(air.uMist.value, bank * 0.94);
      r.sky?.setMurk(bank, r.haze);
      ocean.setMurk(r.offing * (wp.fog * 0.0045 + wp.rain * 0.0012), r.haze);
      if (r.sky && (stormSky || seaState.STORMS.length)) {
        if (!stormSky) {
          stormSky = new StormSky(r.scene, r.sky.air.cloudField.value);
          stormSky.onFlash = (k) => r.lightning(k); stormSky.onThunder = (k) => sound.world.thunder(k);
        }
        stormSky.update(simDt, r.camera.position, !realm.interior, light, wp);
      }
      ocean.setConditions(wp.wind, ts.zenith, ts.horizon, wp.cloud, ts.night);
      terrain.setWet(wp.wet);
      STYLE.wet.value = wp.wet; // wet walls, roofs and stone turn dark and glossy (render/stylize.ts)
      ambient.setNight(ts.night);
      // Shutters barred during a raid: the windows go dark.
      shutters += ((raids.villageIndoors ? 0.1 : 1) - shutters) * Math.min(1, dt * 1.5);
      world.mats.glass instanceof THREE.MeshStandardMaterial && (world.mats.glass.emissiveIntensity = 0.28 + ts.night * 2.4 * shutters);
      world.mats.windowLit instanceof THREE.MeshStandardMaterial && (world.mats.windowLit.emissiveIntensity = 0.28 + ts.night * 2.4 * shutters);
      world.village.lanternMat.emissiveIntensity = 0.6 + ts.night * 2.6;
      valley.update(worldRunning ? dt : 0, streamPos(), ts.night, wp.rain, SUN_DIR, wp.wind, wp.wet);
      homes?.update(worldRunning ? dt : 0, ts.night);
      cam.roofed += ((homes?.here ? 1 : 0) - cam.roofed) * Math.min(1, dt * 3);
      farmLife.update(worldRunning ? dt : 0);
      landmarks.update(dt, ts.night, gameHours());
      foraging.update(dt, player.pos);
      kingsRoad.update(dt, ts.night);
      if (PARKED.caravans) caravans.update(dt, player.pos);
      if (worldRunning) roadLife.update(dt, player, ts.night);
      meadow.update(dt);
      if (worldRunning) {
        ghLife.update(dt);
        scrapTowns.update(dt);
      }
      // Through the walls of Ghagrabba: the city has its own card.
      const inGhagrabba = inCity(player.pos.x, player.pos.z);
      if (inGhagrabba && !wasInGhagrabba) {
        hud.regionCard('Ghagrabba', 'Gold City of the Sunborn', !worldFlags.seenGhagrabba);
        worldFlags.seenGhagrabba = true;
      }
      if (inGhagrabba) wasInGhagrabba = true;
      else if (Math.hypot(player.pos.x - SUNSPIRE.x, player.pos.z - SUNSPIRE.z) > 520) wasInGhagrabba = false;
      gwKey.update(dt);
      port.update(dt, ts.night);
      coast.update(dt, ts.night, r.camera.position, player.pos);
      portLife.update(dt,worldRunning);
      capital.update(dt, player.pos, ts.night);
      boats.update(dt);
      fishing.update(dt);
      if (worldRunning) {
        quests.update(dt, player.pos);
        guildContracts.update(dt);
      }
      questUI.update(player.pos);
      bestiaryUI.update(dt);
      // Sailing HUD is updated below for swimming indoors as well.
    }
    sound.update(dt, {
      camera: r.camera, mode: realm.mode, room: realm.interior?.kind, region: REGIONS[here], night: ts.night, hour: time.hour, weather: wp,
      dust: desert?.storm ?? 0,
      title: !started && !TEST_MODE, paused: overlayUp, film: filmPlaying(), dead: player.dead,
      inTown: Math.hypot(player.pos.x, player.pos.z) < TOWN_R + 40,
      camp: orcCamps.near(player.pos),
      feast: festivals.sittingHere(player.pos),
      raid: orcRaids.active || raids.state === 'waves' || gravewood.trapped,
      boss: hud.bossUp,
    });
    if (realm.interior) {
      realm.interior.setDaylight(1 - ts.night, time.hour);
      if (!paused) updateSanctum(dt);
    }
    worldMap.setRegionLabel(`${regionName} · ${time.label.split(', ')[1]} ${time.moonGlyph}`);
    if (realm.mode === 'overworld' || realm.mode === 'dark') terrain.update(r.camera.position, streamPos());
    if (realm.mode === 'overworld') wildwood.update(dt, r.camera.position, streamPos());
    input.endFrame();
    hud.update(dt, player.lock?.id ?? null);
    sailing.frame(dt);
    herbalism.frame(dt);
    book.update();
    mapUI.update();
    // From a deck you see further; with charts, three times as far.
    discovery.revealScale = sailing.aboard ? (sailing.perks.charts ? 3 : 1.6) : 1;
    if (realm.mode === 'overworld') discovery.update(player.pos);
    const storm = realm.mode === 'overworld' ? desert?.storm ?? 0 : 0;
    worldMap.obscured = realm.mode === 'overworld' ? Math.max(gravewood.curse, storm) : 0;
    worldMap.obscuredText = storm > gravewood.curse ? 'The sandstorm swallows the land. You cannot tell which way is which.' : 'The fog hides everything beyond the graveyard walls';
    questUI.setLost(storm > 0.35);
    worldMap.update(dt, player.pos, player.yaw, realm.mode === 'overworld' && !overlayUp);
    dialogue.update(dt);
    if (realm.mode === 'overworld') guild.update(dt, player.pos);
    darkJourney?.frame();
    physDebug?.update();
    origins.frame(paused ? 0 : dt); // ---- Origins (feat/origins) ----
    r.followShadow(creative.active ? creative.focus : renderPos);
    // (behind the title's painting nobody sees the world: draw it now and then)
    if ((!CATCH_UP && !titleScreen?.active) || now - lastDraw > 250) {
      lastDraw = now;
      const eye = r.camera.position;
      if(r.post)r.post.outdoors=realm.mode==='overworld'&&!realm.interior;
      r.render(dt, realm.mode === 'overworld' && !realm.interior ? cameraWaterLevel(eye.x,eye.z) : null);
      pumpIcons(inv.open ? 12 : 3);
    }
    perfOverlay?.update(dtMs);
    if (inv.open) preview.render();
    const t2 = performance.now();
    perf.sim = perf.sim * 0.9 + (t1 - t0) * 0.1;
    perf.render = perf.render * 0.9 + (t2 - t1) * 0.1;
    perf.frame = perf.frame * 0.9 + dtMs * 0.1;
    if (!titleScreen?.active) r.trackFrame(dtMs, now);
    showFps(dtMs);
    if (r.struggling > 9 && !toldSlow && !overlayUp) {
      // (someone who has never touched the settings is moved to a lighter preset first)
      const lighter = stepDown();
      r.struggling = 0;
      if (!lighter) toldSlow = true;
      hud.toast(lighter ? 'Graphics turned down a step, to run smoothly. Settings, Graphics can change it back.' : 'Running slowly? Pause, then Settings, Graphics has lighter options.');
    }

    fpsAcc += dtMs;
    fpsFrames++;
    if (fpsAcc > 1000) {
      (window as any).__fps = Math.round((fpsFrames * 1000) / fpsAcc);
      fpsAcc = 0;
      fpsFrames = 0;
    }
  };
  await Promise.all([gravewood.ready, loadArmourKit()]); // the mine's Living Armour
  if (saveData && !SANDBOX_MODE && !sailing.aboard) darkJourney?.restore();
  mark('npcs');
  // Compile every material's shaders up front, in parallel where the
  // browser supports it, instead of stalling the first frames one by one.
  r.followShadow(player.pos);
  cam.update(0, player.pos, false);
  await r.renderer.compileAsync(r.scene, r.camera);
  mark('shaders');
  // The towns and the country are built: plainer versions for far off, and no second copy of them in memory.
  farPlaces(r.scene);
  forgetSurvey();
  for (const o of r.scene.children) if (SETTLED.has(o.name)) settle(o);
  last = performance.now();
  requestAnimationFrame(frame);
  // Item icons render off-screen; do it once the world is up (it's behind
  // the title screen in normal play) so boot isn't held up by it.
  setOnIconsReady(() => {
    hud.markHotbarDirty();
    if (inv.open) inv.render();
    shopUI.refresh();
  });
  await loadBakedIcons();
  buildIcons(r.renderer, r.scene.environment, player.equip.items.map((i) => i.def.id));
  darkReady = true;

  if (DEBUG || TEST_MODE) {
    // Tests share one booted game per worker; resetForTest puts it back to how
    // it was at boot: player, inventory and XP, quests, flags, time, weather.
    const fresh = buildSave(player, realm.seed, {}, structuredClone(realm.progress), guild.toJSON(), { flags: {} }, { gateOpen: false, guardianDead: false });
    const startHour = time.hour, startDay = time.day;
    const resetForTest = async () => {
      darkJourney?.reset();
      techniqueLibrary.toggle(false);
      techniques.reset();
      input.releaseAll();
      dialogue.close();
      if (inv.open) inv.toggle(false);
      if (skills.open) skills.toggle(false);
      if (worldMap.open) worldMap.toggle(false);
      if (mapUI.open) mapUI.toggle(false);
      if (questUI.open) questUI.toggle(false);
      duel.stop();
      fishing.stop();
      player.vehicle = null;
      population.clear();
      drownedWalk.clear();
      raids.clear();
      raids.fromJSON({});
      bosses.clear();
      bosses.fromJSON({});
      sites.fromJSON({});
      sites.enabled = false;
      if (realm.mode === 'dungeon') await realm.leave();
      if (realm.mode === 'interior') await realm.leaveInterior();
      slimes.clear();
      encounters.clear();
      encounters.enabled = PARKED.encounters && !TEST_MODE;
      crownRoad.threats.clear();
      orcCamps.clear();
      orcRaids.clear();
      wilds?.clear();
      roadLife.clear();
      sailing.reset();
      archipelagos.reset();
      elves.reset();
      landscape.reset();
      terrainDressing.reset();
      fieldLife?.reset();
      arms.reset(); // Arms and Crafting (feat/arms)
      quests.state = {};
      quests.tracked = null;
      portLife.reset();
      for (const k of Object.keys(worldFlags)) delete worldFlags[k];
      bestiary.reload();
      lanterns.reset();
      festivals.reset();
      realm.progress = structuredClone(fresh.dungeon);
      realm.mineProgress = { gateOpen: false, guardianDead: false };
      realm.maps = {};
      guild.fromJSON(fresh.guild);
      guildContracts.restore();
      applySave(player, structuredClone(fresh));
      mastery.sync();
      herbalism.ui.close();
      herbalism.flasks.clear();
      herbalism.fromJSON(undefined);
      player.respawn(spawn.clone());
      player.invulnerable = false;
      skillRt.reset();
      time.day = startDay;
      time.skipTo(startHour);
      weather.forced = null;
      events.emit('equipmentChanged', {});
      events.emit('progressChanged', {});
    };
    (window as any).__game = {
      resetForTest, creative, techniques, techniqueLibrary, traversalView, darkJourney,
      sleep: (on: boolean) => (asleep = on),
      get stormSky() { return stormSky; }, get farLand() { return farLand; },
      THREE, r, coast, drownedWalk, orcCamps, orcRaids, input, player, cam, physics, fx, wheels, showShop, shopUI, slimes, population, raids, bosses, sites, spells, skillRt, hud, inv, skills, realm, rewards, mapUI, save, guild, dialogue, wildwood, world, discovery, worldMap, terrain, ocean, events, time, weather, farm, quests, farmLife, landmarks, questUI, foraging, roads, kingsRoad, encounters, caravans, port: { ...port, berth: PORT_SPOTS.berth }, portLife, capital, crownRoad, sailing, seaState, seaPanel, fishing, valley, homes, sound, desert, mountains: mtn, archipelagos, elves, landscape, terrainDressing, duel, book, doors: DOORS, stepSim: (n = 1) => { for (let i = 0; i < n; i++) simStep(); }, worldFlags, gravewood, boats, exportIcons: exportAllIcons, gearRt, catalogSources, locks, specials,
      microDiscoveries, fieldLife,
      arms, // Arms and Crafting (feat/arms)
      sandbox, overlays, combatDebug, telegraphs, // combat rework: the F9 overlay
      bestiary, bestiaryUI, reagentDrops, // the Wardens' Bestiary; kill loot on the ground
      graphics: { G, Q, set: setGraphics, preset: usePreset }, // core/settings.ts
      lanterns, festivals, almanac, // the Lost Lanterns; the calendar's festivals; the Almanac
      ghLife, scrapTowns,
      wilds, roadLife, herbalism, meadow, gwKey, sanctum,
      origins, creator, // ---- Origins (feat/origins) ----
      dungeons, // Dungeons Reborn (feat/dungeons)
      carto, // Cartography (docs/design/mapping.md)
      perf,
      pause: (p: boolean) => (paused = p),
      get steps() {
        return simSteps;
      },
      useHotbar,
      /** freeze the player in an action at time t (seconds) for inspection */
      pose: (id: string, t: number) => {
        paused = true;
        player.debugPose(id, t);
      },
    };
    // ---- Origins (feat/origins): tests also reset abilities, flight, forms and the hero's body ----
    const g = (window as any).__game, resetBase = g.resetForTest;
    g.resetForTest = async () => {
      await resetBase();
      await origins.resetForTest();
    };
  }
  (window as any).__ready = true;
}

if (new URLSearchParams(location.search).has('architecture')) void import('./world/architecture/lane').then(m => m.lane());
else if (new URLSearchParams(location.search).has('journey')) void import('./world/glen/journey').then(m => m.journey());
else void boot();
