import { cameraWaterLevel } from './world/waterLevel';
import { services as valleyServices, safeResume } from './world/glen/district';
import { inValley } from './world/glen/layout.js';
import { RESIDENTS_ENABLED } from './npc/availability';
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
import { ACADEMY_TRIAL, ACADEMY_RIVAL, type DuelStyle } from './combat/tiers';
// Fonts are bundled so the game works offline (desktop build).
import { combat } from './combat/core';
import { director } from './combat/ai';
import { combatFeedback } from './combat/feedback';
import { TrainingYard } from './combat/trainingYard';
import { EAST_GATE } from './world/desert/ghagrabbaPlaces';
import { Lessons } from './story/lessons';
import { lessonHook, mentorMemory } from './paths/mentors';
import { NAMED_KINDS, RANKS, rankIndex } from './guild/ranks';
import type { HallId } from './guild/contracts';
import type { StationKind } from './crafting/recipes';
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
import { Player } from './player/player';
import { ThirdPersonCamera } from './player/camera';
import { DEBUG, TEST_MODE, LEAN_TEST, Q, quality } from './core/settings';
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
import { Music } from './audio/music';
import { Ambient } from './world/ambient';
import { WorldTime } from './world/worldTime';
import { Fauna } from './world/fauna';
import { FarmLife } from './world/farmLife';
import { buildRoadFurniture } from './world/roadNetwork';
import { Foraging } from './world/foraging';
import { buildKingsRoad } from './world/kingsRoad';
import { buildTiles, prefetchTiles } from './world/tilePool';
import { Horses } from './world/horses';
import { Encounters } from './world/encounters';
import { Caravans } from './world/caravans';
import { setupRoadQuests } from './quests/roadQuests';
import { setupClassTrials } from './quests/classTrials';
import { rumours, greetingFor, storyGreeting, topicsFor } from './npc/townTalk';
import { setupSocial } from './social/wiring';
import { setupTrouble } from './social/trouble';
import { setupRequests } from './social/requests';
import { RepPanel } from './ui/repPanel';
import { PERSONAL_QUESTS } from './social/personalQuests';
import { buildPortAurelle, PORT_SPOTS } from './world/portAurelle';
import { Fishing, type FishingSpot } from './world/fishing';
import { Duel } from './combat/duel';
import { buildCharacter, type Look } from './npc/charBuilder';
import { DOORS, type Door, type InteriorKind } from './world/doors';
import { guildHook, type Interior } from './world/interior';
import type { DialogueOption } from './ui/dialogue';
import type { Interactable } from './dungeon/instance';
import { setupAcademy } from './quests/academy';
import { setupLowerCity, SALLOW_LOOK, NIX_LOOK } from './quests/lowerCity';
import { Rat } from './enemies/vermin';
import { Boats } from './world/boats';
import { RiverLife } from './world/riverLife';
import { PORT_QUESTS } from './quests/portQuests';
import { SEA_QUESTS } from './quests/seaQuests';
import { RIVER_LEVEL, DROWNED_MERE, SINKHOLE, roadDist, TOWN_R } from './world/terrainHeight';
import { GearRuntime } from './items/catalog/gearRuntime';
import { Locks } from './items/catalog/locks';
import { Specials } from './items/catalog/specials';
import { Exposure } from './items/catalog/exposure';
import { GEAR } from './items/catalog/hooks';
import { CatalogSources } from './items/catalog/sources';
import { ORE_SENSE } from './world/gatheringNodes';
import { road, distanceAlong, roadLength } from './world/roadNetwork';
import { buildGlenLandmarks, LANDMARK_CLEARINGS } from './world/glenLandmarks';
import { QuestLog } from './quests/questLog';
import { setupElderGlenQuests } from './quests/elderGlenQuests';
import { setupMainQuest } from './quests/mainQuest';
import { setupMainStory, migrateMainQuest } from './story/wiring';
import { linkGuildContracts } from './quests/guildContracts';
import { setupGlenMoreQuests } from './quests/glenMoreQuests';
import { GoldenExpanse } from './world/desert/goldenExpanse';
import { Wilds, WILDS_CLEARINGS } from './world/wilds/wilds';
import { inCity } from './world/desert/cityGrid';
import { GhagrabbaLife, ghagrabbaHerds } from './world/desert/ghagrabbaLife';
import { OutcastSands } from './world/desert/outcastSands';
import { GhagrabbaSideHooks } from './world/desert/ghagrabbaSideHooks';
import { ScrapTowns, scrapTownFolk } from './world/desert/scrapTowns';
import type { GhagrabbaDeps } from './world/desert/ghagrabbaTypes';
import { GHAGRABBA_SIDE_QUESTS } from './quests/ghagrabbaSide';
import { chainOutcast } from './quests/ghagrabbaMain';
import { SUNSPIRE } from './world/desert/desertLayout';
import { WILDS_QUESTS } from './quests/wildsQuests';
import { buildRoadLife, stubHooks as roadLifeStubHooks, type RoadLifeHooks } from './world/roadLife';
import { setupRoadLifeQuests } from './quests/roadLifeQuests';
import { Herbalism } from './herbalism/herbalism';
import { setupHerbalismQuests } from './quests/herbalismQuests';
import type { NpcSpec } from './npc/npc';
import { ReagentDrops } from './world/herbs/reagentDrops';
import { buildHerbFolk } from './world/herbs/herbFolk';
import { buildHiddenTeachers } from './world/hiddenTeachers';
import { RoadToRiches, MEADOW_CLEARING } from './world/roadToRiches';
import { GravewoodKey } from './world/gravewoodKey';
import { CorruptedBrother, summonEdricDead } from './enemies/corruptedBrother';
import { Undead } from './enemies/undead';
import { sunspireResidents } from './world/desert/sunspireFolk';
import { setupDesertQuests } from './quests/desertQuests';
import { PALACE_SEATS } from './world/desert/sunspireFolk';
import { CITY_SHOPS } from './world/desert/cityGrid';
import { CAMP_INFO } from './world/desert/desertLayout';
import { RoyalCapital, CAPITAL_SPOTS } from './world/royalCapital';
import { capitalResidents } from './world/capitalFolk';
import { CAPITAL_QUESTS } from './quests/capitalQuests';
import { buildCrownRoad, type CrownRoadHooks } from './world/crownRoad';
import { OrcCamps, ORC_CAMP_CLEARINGS } from './world/glen/orcCamps';
import { CROWN_ROAD_QUESTS } from './quests/crownRoadQuests';
import { QuestUI } from './ui/questUI';
import { MenuBook } from './ui/menuBook';
import { Bestiary } from './progression/bestiary';
import { BestiaryUI } from './ui/bestiaryUI';
import { ITEMS } from './items/itemDefs';
import { Weather } from './world/weather';
import { Precipitation } from './world/precipitation';
import { Ambience } from './audio/ambience';
import { sfx } from './audio/sfx';
import { NpcManager } from './npc/npcManager';
import { REGIONS } from './world/regionDefinitions';
import { Discovery } from './world/discovery';
import { Cartography } from './world/cartography';
import { WorldMapUI } from './ui/worldMap';
import { PerfOverlay } from './ui/perfOverlay';
import { regionAt, reliefAt, RELIEF } from './world/worldMap';
import { targets } from './combat/targets';
import { Ocean } from './world/sea/ocean';
import * as seaState from './world/sea/seaState';
const { updateSea } = seaState;
import { Sailing, harbourFolk, HARBOUR_SAILORS, seamanshipLevel } from './world/sea/sailing';
import { SeamanshipPanel } from './ui/seamanshipPanel';
import { buildIslandPorts } from './world/sea/islandPorts';
import { GroundWindow } from './world/groundWindow';
import { SkillsUI } from './ui/skills';
import { DISC, DISCIPLINES } from './paths/data';
import { ROSTER_HOOKS } from './paths/roster/engine';
import { mentorOptions, ascendHook } from './paths/mentors';
import { classRemark } from './npc/classRemarks';
import { styleOfColor } from './paths/roster/engine';
import { SkillRuntime } from './paths/skills';
import { skillIcon } from './ui/skillTree';
import { CharPreview } from './ui/charPreview';
import { events } from './core/events';
import { buildWorld } from './world/props';
import { FrontierRegion } from './world/frontier';
import { Grass } from './world/grass';
import { River } from './world/water';
import { Foliage } from './world/foliage';
import { StylizedNature } from './world/stylizedNature';
import { DarkRealm } from './world/darkRealm';
import { DarkJourney } from './world/dark/journey';
import { Flowers } from './world/flowers';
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
import { ThreatWarn } from './ui/threatWarn';
import { setupMountains } from './world/mountains/wiring';
import { Archipelagos } from './world/islands/archipelagos';
import { ElvenForest } from './world/elves/elvenForest';
import { ColdMeter } from './ui/coldMeter';
import { stepImpacts } from './combat/impacts';
import { scanThreats } from './combat/flow';
import { Raids } from './raid/raids';
import { FieldBosses } from './bosses/fieldBosses';
import { GRASS_MASKS } from './world/groundWindow';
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
import { Town, NPCS } from './npc/town';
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
import { ShopUI } from './ui/shopUI';
import { setupArms } from './crafting/arms'; // Arms and Crafting (feat/arms)
import { withArms } from './items/armsShops';
// ---- Origins (feat/origins) ----
import { prepareHero } from './origins/hero';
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
    setupLoadout(player.equip, TEST_MODE); // (a new game starts with nothing; tests start armed)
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
  creatureView.fur = !LEAN_TEST && Q.msaa;
  const spells = new Spells(r.scene, fx, player);
  const skillRt = new SkillRuntime(r.scene, player, fx, spells);
  // Mastery: earned by doing, with perks at every rank (paths/mastery.ts).
  const mastery = new Mastery(player.paths);
  wireMastery(mastery, player.paths);
  skillRt.extra = () => mastery.effects();
  skillRt.recompute();
  const world = await buildWorld(r.scene, r.renderer, fx);
  mark('world');
  const ground = new GroundWindow(terrain.splat);
  ground.prime(spawn);
  const grass = new Grass(r.scene, ground);
  grass.setSunDir(SUN_DIR);
  mark('grass');
  const river = new River(r.scene, world.valley.waterMaterial);
  mark('river');
  // Heights along the roads and across the port, computed in parallel first.
  await prefetchTiles(buildTiles());
  mark('tilePrefetch');
  const { farm, orchards, valley } = world;
  ground.prime(spawn);
  mark('dressing');
  const kingsRoad = buildKingsRoad(r.scene, world.mats, fx);
  mark('kingsRoad');
  // The Crown Road to the capital: its outpost, hamlet, inn, camps and barrow (hooks wired once the HUD exists).
  const crownHooks: CrownRoadHooks = { toast: () => {}, bossBar: () => {}, flags: {}, give: () => {}, gold: () => {}, heal: () => {}, hour: () => 12, save: () => {} };
  const crownRoad = buildCrownRoad(r.scene, world.mats, fx, slimes, crownHooks);
  valley.connect([...kingsRoad.clearings, ...crownRoad.clearings]);
  const orcCamps = new OrcCamps(r.scene, world.mats, fx, crownHooks);
  mark('crownRoad');
  // Road life on the roads into the capital: travellers, wayside stops, road events (hooks filled in below).
  const roadLifeHooks: RoadLifeHooks = roadLifeStubHooks();
  const roadLife = buildRoadLife(r.scene, world.mats, fx, roadLifeHooks);
  mark('roadLife');
  const port = buildPortAurelle(r.scene, world.mats, fx);
  // The island harbours across the Grand Ocean.
  const islands = buildIslandPorts(r.scene, world.mats);
  mark('port');
  // The Royal Capital: its skyline now, the city itself streamed in as you come near.
  const capital = new RoyalCapital(r.scene, world.mats, fx);
  mark('capital');
  const stylizedNature = new StylizedNature(r.scene, r.renderer, world.village);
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
    rest: () => { player.hp = player.maxHp; player.restoreArmour(); player.stamina = player.maxStamina; player.mana = player.maxMana; save(); hud.toast('You rest by the fire a while. Your wounds feel better, and your progress is saved.'); },
    sleep: () => { time.skipTo(7); player.hp = player.maxHp; player.restoreArmour(); player.stamina = player.maxStamina; player.mana = player.maxMana; save(); hud.toast('You sleep by the fire until morning.'); },
    save: () => save(),
    reveal: (x, z, rr) => discovery.revealAround(x, z, rr),
    bless: (b) => { arms.runtime.buffs.set(b.id, { id: b.id, label: b.label, left: b.sec, m: b.m }); hud.toast(`${b.label} for ${Math.round(b.sec / 60)} min`); },
    hour: () => time.hour,
    day: () => time.day,
    talk: (name, title, text, options) => dialogue.show(name, title, text, options.map((o) => ({ label: o.label, run: () => { dialogue.close(); o.run(); } }))),
    level: (x, z) => zoneLevel(x, z, () => 0.5),
    wheel: (id, quiet) => main.touchStone(id, quiet),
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
  });
  {
    const avoid: [number, number, number][] = [...WILDS_CLEARINGS, ...roadLife.clearings, MEADOW_CLEARING, ...farm.clearings, ...LANDMARK_CLEARINGS, ...ORC_CAMP_CLEARINGS, ...kingsRoad.clearings, ...port.clearings, ...capital.clearings, ...crownRoad.clearings, Gravewood.clearing, MINE_CLEARING, ...BOSS_DEFS.map((d) => [d.home.x, d.home.z, d.home.r + 30] as [number, number, number]), ...population.dens.map((d) => [d.x, d.z, 12] as [number, number, number])];
    const ms = sites.place([...BATCH5, ...BATCH1, ...BATCH2, ...BATCH3, ...BATCH4], avoid.filter(([x, z]) => !DISCOVERY_BOSSES.some((d) => d.home.x === x && d.home.z === z)));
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
  stylizedNature.clearings = [...lanternSpots.map((l) => [l.x, l.z, l.style === 'tall' || l.style === 'nook' ? 3.2 : 2.2] as [number, number, number]), ...sites.clearings, [DROWNED_MERE.x, DROWNED_MERE.z, DROWNED_MERE.r + 14], [SINKHOLE.x, SINKHOLE.z, SINKHOLE.r + 8], ...WILDS_CLEARINGS, ...roadLife.clearings, MEADOW_CLEARING, ...farm.clearings, ...LANDMARK_CLEARINGS, ...ORC_CAMP_CLEARINGS, ...kingsRoad.clearings, ...port.clearings, ...islands.clearings, ...capital.clearings, ...crownRoad.clearings, Gravewood.clearing, MINE_CLEARING, ...BOSS_DEFS.filter((d) => d.clearing).map((d) => [d.home.x, d.home.z, d.clearing!] as [number, number, number]), ...population.dens.map((d) => [d.x, d.z, 8] as [number, number, number])];
  await stylizedNature.ready;
  mark('natureLoad');
  stylizedNature.warm(spawn, spawn);
  const foliage = stylizedNature.loaded ? null : new Foliage(r.scene, r.renderer);
  mark('foliage');
  mark('stylizedNature');
  const flowers = new Flowers(r.scene, ground);
  const ambient = new Ambient(r.scene, world.village.flowerSpots);
  const ocean = new Ocean(r.scene, SUN_DIR);
  // Living world: clock, weather, rain and snow, ambience, townsfolk.
  const time = new WorldTime();
  time.fromJSON(saveData?.world?.time);
  const weather = new Weather(20260929);
  weather.fromJSON(saveData?.world?.weather);
  const precip = new Precipitation(r.scene,r.post?.indirect);
  const ambience = new Ambience();
  events.on('footstep', ({ at, surface, weight }) => {
    if (realm?.mode === 'dungeon') return ambience.footstep('stone', false, false, weight);
    if (realm?.mode === 'interior') return ambience.footstep(['home', 'tavern', 'shop', 'library', 'cabin'].includes(realm.interior?.kind ?? '') ? 'wood' : 'stone', false, false, weight);
    const rel = reliefAt(at.x, at.z);
    ambience.footstep(surface, rel === RELIEF.snow || weather.p.snow > 0.5, weather.p.wet > 0.3, weight);
  });
  weather.onLightning = (s) => {
    r.lightning(s);
    ambience.thunderClap(s);
  };
  const npcs = new NpcManager(r.scene, time, r.renderer);
  // The Golden Expanse (desert, far west-south-west); built once the save and quests exist.
  let desert: GoldenExpanse | null = null;
  let wilds: Wilds | null = null;
  /** Systems built after the realm that hide with the overworld. */
  const hideHooks: ((hidden: boolean) => void)[] = [];
  if (RESIDENTS_ENABLED) {
    npcs.addSettlement(port.settlement);
    for (const rec of port.records) npcs.add(rec);
    // The harbour's shipwright, crew broker, and sailors looking for a berth.
    const hf = harbourFolk((x, z) => new THREE.Vector3(x, heightAt(x, z), z));
    for (const pl of hf.places) port.settlement.places.set(pl.id, pl);
    for (const rec of hf.records) npcs.add(rec);
    // The Royal Capital: the court, the orders, the envoys and the townsfolk.
    const capFolk = capitalResidents();
    npcs.addSettlement(capFolk.settlement);
    for (const rec of capFolk.records) npcs.add(rec);
    for (const k of [...kingsRoad.settlements, ...crownRoad.settlements, ...roadLife.settlements]) {
      npcs.addSettlement(k.settlement);
      for (const rec of k.records) npcs.add(rec);
    }
    // The Golden Expanse: Ghagrabba's citizens and court, and the scavengers outside its walls.
    for (const s of islands.settlements) npcs.addSettlement(s);
    for (const rec of islands.records) npcs.add(rec);
    const desertFolk = sunspireResidents();
    for (const s of desertFolk.settlements) npcs.addSettlement(s);
    for (const rec of desertFolk.records) npcs.add(rec);
    // The scrap towns' people, out in the deep Expanse.
    const scrapFolk = scrapTownFolk();
    for (const s of scrapFolk.settlements) npcs.addSettlement(s);
    for (const rec of scrapFolk.records) npcs.add(rec);
  }
  // Livestock in their pens and pastures; wild deer and foxes stream per tile.
  const fauna = new Fauna(r.scene);
  fauna.addHerd('cow', 7, farm.ranges.cows);
  fauna.addHerd('bull', 1, farm.ranges.cows);
  fauna.addHerd('sheep', 12, farm.ranges.sheep);
  fauna.addHerd('alpaca', 2, farm.ranges.sheep);
  for (const h of crownRoad.herds) fauna.addHerd(h.species, h.count, h.range);
  for (const h of roadLife.herds) fauna.addHerd(h.species, h.count, h.range);
  for (const h of ghagrabbaHerds()) fauna.addHerd(h.species, h.count, h.range);
  fauna.addHerd('horse', 3, farm.ranges.horses);
  fauna.addHerd('horse_white', 1, farm.ranges.horses);
  fauna.addHerd('donkey', 1, farm.ranges.horses);
  fauna.addHerd('pig', 5, farm.ranges.pigs);
  fauna.addHerd('chicken', 7, farm.ranges.chickens);
  fauna.addHerd('chick', 4, farm.ranges.chickens);
  fauna.addHerd('dog', 2, farm.ranges.dogs);
  fauna.addHerd('shiba', 1, farm.ranges.dogs);
  fauna.addHerd('horse', 3, kingsRoad.paddock);
  fauna.addHerd('horse_white', 1, kingsRoad.paddock);
  fauna.addHerd('sheep', 6, kingsRoad.flock);
  fauna.addHerd('sheep', 6, { center: new THREE.Vector3(600, 0, 34), radius: 22 });
  fauna.addHerd('cat', 3, { center: new THREE.Vector3(0, 0, -4), radius: 45 });
  fauna.addHerd('pigeon', 8, { center: new THREE.Vector3(0, 0, -4), radius: 14 });
  // A busier village and countryside: hens scratching in the lanes, pigeons on
  // the market, farm dogs in the fields, a sheepdog with the flock, deer
  // grazing at the edge of the wheat.
  fauna.addHerd('pigeon', 6, { center: new THREE.Vector3(0, 0, 6), radius: 10 });
  fauna.addHerd('chicken', 5, { center: new THREE.Vector3(-30, 0, 40), radius: 9 });
  fauna.addHerd('chicken', 4, { center: new THREE.Vector3(12, 0, 130), radius: 7 });
  fauna.addHerd('chick', 3, { center: new THREE.Vector3(12, 0, 130), radius: 5 });
  fauna.addHerd('cat', 2, { center: new THREE.Vector3(-20, 0, 20), radius: 30 });
  fauna.addHerd('dog', 1, { center: new THREE.Vector3(0, 0, 165), radius: 45 });
  fauna.addHerd('husky', 1, farm.ranges.sheep);
  fauna.addHerd('cow', 3, farm.ranges.cows);
  fauna.addHerd('pig', 2, farm.ranges.pigs);
  fauna.addHerd('deer', 3, { center: new THREE.Vector3(-120, 0, 235), radius: 22 });
  fauna.addHerd('deer', 2, { center: new THREE.Vector3(140, 0, -200), radius: 20 });
  void ocean;
  mark('flowers');
  const rewards = new Rewards(r.scene, player.prog);
  events.on('enemyDied', ({ at, kind, level }) => {
    const [xp, gold] = XP_FOR_KIND[kind] ?? [10, 2];
    const k = level ? levelScale(level).xp : 1;
    rewards.spawn(at, Math.round(xp * k), Math.round(gold * k));
  });
  events.on('bossSlam', ({ at }) => cam.shake(Math.max(0.15, 0.6 - at.distanceTo(player.pos) * 0.04)));
  events.on('levelUp', () => {
    player.hp = player.maxHp;
    player.restoreArmour();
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
  // Combat rework: tells, impacts, parries, breaks and finishers seen and heard (combat/feedback.ts).
  combatFeedback(fx, player, (t) => hud.showBanner(t));
  const telegraphs = new CombatTelegraphs(r.scene, player);
  const combatDebug = new CombatDebug(r.scene, player); // F9
  const trail = new WeaponTrail(r.scene, player);
  // Where a raised shield covers, and a crosshair to aim it.
  const guardArc = new GuardArc(r.scene, player);
  const threatWarn = new ThreatWarn(() => cam.forward(), () => player.pos);
  hud.resource = () => skillRt.resources();
  skillRt.notify = (m) => hud.toast(m);
  const techniques = new Techniques(player, skillRt, input, message => hud.toast(message));
  hud.skillSlot = (ref) => {
    const sk = SkillRuntime.parse(ref);
    if (!sk?.def) return null;
    const def = sk.def;
    const cost = def.mana ? `${skillRt.manaCost(def)}` : def.flow ? `${def.flow}F` : def.stamina ? `${def.stamina}` : '';
    const why = skillRt.blocked(ref);
    return {
      svg: skillIcon(sk.d.id, sk.d.color, sk.n.name, skillRt.rankOf(sk.d.id, sk.n.id)),
      name: `${sk.n.name} (${sk.d.name})`,
      cost,
      cd: def.cd > 0 ? skillRt.cooldown(sk.key) / def.cd : 0,
      ready: !why || why === 'busy',
    };
  };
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
  let frontier!: FrontierRegion;
  let microDiscoveries!: MicroDiscoveries;
  let fieldLife: FrontierLife | undefined;
  let darkJourney: DarkJourney | undefined;
  let darkReady = false;
  const realm = new Realm(r, player, cam, fx, hud, mapUI, {
    hide: (h) => {
      darkJourney?.setLivingVisible(!h);
      valley.group.visible = !h;
      terrain.group.visible = !h;
      grass.mesh.visible = !h;
      ambient.setVisible(!h);
      ocean.setVisible(!h);
      precip.setVisible(!h);
      npcs.setVisible(!h);
      fauna.setVisible(!h);
      questUI?.setVisible(!h);
      foraging?.setVisible(!h);
      arms.gathering.setVisible(!h); // Arms and Crafting: ore veins and timber
      horses?.setVisible(!h);
      riverLife?.setVisible(!h);
      caravans?.setVisible(!h);
      desert?.setVisible(!h);
      wilds?.setVisible(!h);
      roadLife.setVisible(!h);
      for (const f of hideHooks) f(h);
      encounters?.setVisible(!h);
      flowers.mesh.visible = !h;
      river.mesh.visible = !h;
      foliage?.setVisible(!h);
      stylizedNature.setVisible(!h && stylizedNature.loaded);
      gravewood.setVisible(!h);
      microDiscoveries?.setVisible(!h);
      fieldLife?.setVisible(!h);
      town.setVisible(!h);
    },
    clearEnemies: () => { slimes.clear(); frontier?.dispose(); encounters?.clear(); roadLife.clear(); wilds?.clear(); },
    enemiesEnabled: (on) => (slimes.enabled = on && !TEST_MODE),
  }, rewards, world.crypt.door, world.mineDoor);
  // ---- Dungeons Reborn (feat/dungeons): Hollow Ridge Caves and the Drowned Shrine open onto the world ----
  const dungeons = setupDungeonEntrances(r.scene, world.mats, realm);
  const dialogue = new DialogueUI();
  dialogue.paging = !TEST_MODE; // tests go straight to the replies
  const town = new Town(r.scene, r.camera, dialogue, player);
  const shopUI = new ShopUI(player);
  town.shopUI = shopUI;
  town.mentorOptions = (spec, say) => mentorOptions(player.paths, spec, say, (m) => hud.toast(m), trials);
  frontier = new FrontierRegion(
    r.scene, player, fx, dialogue, world.mats,
    (msg) => hud.toast(msg),
    () => town.guild.open('board'),
  );
  realm.overworldInteractables.push(...town.interactables(), ...frontier.interactables);
  realm.overworldInteractables.push(...valleyServices(valley, {
    bell: () => {sfx.harbourBell(.12); hud.toast('The Market Bell carries across the Glen.');},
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
      town.showShop('Market ledger',name,'Leave payment in the strongbox.',stock.length?stock:[['trailRation',5]]);
    }
  }));
  // Services offered by townsfolk (beds, shops, stables), keyed by NPC id.
  type FolkShow = (t: string, opts: { label: string; run: () => void }[]) => void;
  const folkServices = new Map<string, (show: FolkShow, back: () => void) => { label: string; run: () => void }[]>();
  folkServices.set('hester', (show, back) => [
    {
      label: 'Rent a bed until morning — 12g',
      run: () => {
        if (player.prog.gold < 12) return show('Twelve silver for a bed, love. Come back with coin.', [{ label: 'Back.', run: back }]);
        player.prog.addGold(-12);
        time.skipTo(7);
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        player.stamina = player.maxStamina;
        save();
        show('You sleep like a stone and wake to birdsong and the smell of bacon. It is seven in the morning.', [{ label: 'Good morning.', run: () => dialogue.close() }]);
      },
    },
    {
      label: 'A bowl of hot stew — 4g',
      run: () => {
        if (player.prog.gold < 4) return show('Four coppers for the stew.', [{ label: 'Back.', run: back }]);
        player.prog.addGold(-4);
        player.hp = Math.min(player.maxHp, player.hp + 45);
        player.stamina = player.maxStamina;
        show('Thick with barley and Millbrook lamb. You feel it all the way down.', [{ label: 'Thanks.', run: back }]);
      },
    },
  ]);
  folkServices.set('zarek', () => [{
    label: 'Browse exotic wares',
    run: () => town.showShop('Zarek the Wanderer', 'Travelling Merchant', 'From the dunes of the Golden Expanse to the vineyards of Valoria: everything has a price, and my prices are fair.', [
      ['healthPotion', 22], ['manaPotion', 26], ['honeycomb', 14], ['duskbloom', 40], ['emberroot', 20], ['silverthistle', 16], ['pumpkinSeed', 5], ['ringSage', 230], ['bloodthirst', 720], ['estoc', 420],
    ], { buyRate: { default: 0.45 } }),
  }]);
  // The Golden Expanse's merchants.
  folkServices.set('hassun', () => [{
    label: 'Browse the Grand Bazaar',
    run: () => town.showShop('Bazaar Master Hassun', 'Merchant Prince of the Grand Bazaar', 'Sunsteel and sun-silk, glass and gold. Everything in Ghagrabba is gilded — even the bargains.', [
      ['khopesh', 260], ['sunsteelScimitar', 640], ['sunGuardShield', 210], ['falchion', 230], ['greaterHealthPotion', 70], ['greaterManaPotion', 75], ['sunSilk', 130],
    ], { wants: [['sharkTooth', 45], ['duneGlass', 38], ['scrapMetal', 7], ['sunSilk', 60]], buyRate: { default: 0.4 } }),
  }]);
  folkServices.set('rusk', () => [{
    label: 'Trade at the Rust Market',
    run: () => town.showShop('Old Rusk', 'Scrap Boss of the Rust Market', 'Buy, sell, or move along. Scrap\'s scrap — but good scrap\'s a living.', [
      ['scrapCleaver', 55], ['buckler', 110], ['healthPotion', 18], ['manaPotion', 22], ['shortsword', 40],
    ], { wants: [['scrapMetal', 10], ['sharkTooth', 32], ['duneGlass', 26]], buyRate: { default: 0.3 } }),
  }]);
  folkServices.set('ptah', () => [{
    label: 'Buy dune glass',
    run: () => town.showShop('Glassmaker Ptahmose', 'Master of the Furnace Street', 'Lightning glass from the deep dunes. I melt it, I blow it, and sometimes I sell it as it is.', [
      ['duneGlass', 65], ['greaterManaPotion', 70],
    ], { wants: [['duneGlass', 36], ['scrapMetal', 8]], buyRate: { default: 0.35 } }),
  }]);
  // Ghagrabba's shops (each keeper meets you inside their shop) and the village traders.
  const DESERT_STOCK: Record<string, [string, number][]> = {
    'gh-smith': [['khopesh', 260], ['sunsteelScimitar', 640], ['falchion', 230], ['claymore', 360], ['estoc', 420]],
    'gh-armour': [['sunGuardShield', 210], ['towerShield', 180], ['buckler', 115], ['breastplate', 190], ['ironHelm', 64], ['gauntlets', 55], ['greaves', 105]],
    'gh-apoth': [['healthPotion', 22], ['greaterHealthPotion', 70], ['manaPotion', 26], ['greaterManaPotion', 75]],
    'gh-spice': [['honeycomb', 14], ['emberroot', 22], ['duskbloom', 42], ['wildGarlic', 6], ['healthPotion', 22]],
    'gh-silk': [['sunSilk', 130], ['wayfarerCloak', 110], ['warriorBelt', 90]],
    'gh-jewel': [['luckyCharm', 160], ['ringSage', 240], ['duneGlass', 70]],
    'gh-scribe': [['fireball', 170], ['healingLight', 185], ['greaterManaPotion', 75]],
    'gh-food': [['apple', 6], ['pear', 6], ['honeycomb', 14], ['milk', 8], ['healthPotion', 22]],
  };
  for (const [id, name, shop] of CITY_SHOPS) {
    folkServices.set(id, () => [{
      label: `Browse ${shop}`,
      run: () => town.showShop(name, shop, 'Gold in, goods out. In Ghagrabba everything is for sale, and nothing is cheap.', DESERT_STOCK[id] ?? [['healthPotion', 22]], { wants: [['sharkTooth', 40], ['duneGlass', 34], ['sunSilk', 60], ['scrapMetal', 6]], buyRate: { default: 0.4 } }),
    }]);
  }
  CAMP_INFO.forEach((c, k) => {
    if (!c.friendly) return;
    folkServices.set('vtrader-' + k, () => [{
      label: 'Trade scrap and water',
      run: () => town.showShop('Village Trader', c.name, 'Scrap for water, water for scrap. Simple trade.', [['healthPotion', 18], ['manaPotion', 22], ['scrapCleaver', 55], ['shortsword', 40], ['honeycomb', 12]], { wants: [['scrapMetal', 11], ['sharkTooth', 34], ['duneGlass', 28]], buyRate: { default: 0.3 } }),
    }]);
  });
  // Lightbinders gather Radiance under the open sky by day.
  skillRt.env = () => ({ daylight: realm.mode === 'overworld' && time.hour >= 6 && time.hour < 19 && weather.p.rain < 0.5 });
  // ---- The NPC overhaul: personalities, reputation, conversations, speech bubbles ----
  const social = setupSocial({
    npcs, townSpecs: NPCS, dialogue, shopUI, camera: r.camera,
    townHeads: () => town.npcs.map((n) => ({ id: n.spec.id, head: n.head, visible: n.root.visible })),
    hour: () => time.hour, day: () => time.day, rain: () => weather.p.rain > 0.4,
    gold: () => player.prog.gold, addGold: (n) => player.prog.addGold(n), level: () => player.prog.level,
    items: () => player.equip.items.filter((i) => i.def.kind !== 'key' && i.def.kind !== 'spell' && player.equip.slotOf(i.uid) === undefined).map((i) => ({ id: i.def.id, name: i.def.name, kind: i.def.kind, qty: i.qty })),
    take: (id, n) => takeItem(id, n), give: (id, n) => giveItem(id, n), toast: (m) => hud.toast(m),
    weaponOut: () => !!player.act || player.blocking || !!player.lock,
    playerPos: () => player.pos,
    save: saveData?.world?.social,
    // Elder Glen's hard year lasts until the Night of Bells is won.
    hard: () => quests.status('mq-bells') !== 'done',
    // What you are, and whose lands these are: a few people remark on it when you first meet.
    origin: () => player.prog.origin,
    faction: () => origins.factionNow(),
    activityOf: (id) => npcs.activityOf(id),
  });
  town.converse = (spec) => social.talk(spec);
  // Good deeds travel too: raids beaten back, beasts slain.
  events.on('raidEnded', ({ won }) => {
    if (!won) return;
    const site = raids.save.lastSite ?? 'glen';
    social.rep.act('raidDefended', { community: site === 'glen' ? 'elderGlen' : 'roads', text: site === 'glen' ? 'you stood with the Watch when the wolves came' : 'you helped drive off a night raid on the King\'s Road' });
    social.rep.shift('watch', 30);
  });
  events.on('deed', ({ id, label }) => {
    if (!id.startsWith('boss:')) return;
    social.rep.act('bossSlain', { community: 'roads', text: 'you ' + label.charAt(0).toLowerCase() + label.slice(1) });
    social.rep.shift('elderGlen', 25);
    social.rep.shift('guild', 30);
  });
  // Townsfolk: one interactable that follows whoever is nearest.
  const folkTalk = {
    pos: new THREE.Vector3(0, -999, 0),
    radius: 2.4,
    npc: null as ReturnType<typeof npcs.nearest>,
    label() {
      return this.npc ? `Talk to ${this.npc.rec.name}` : '';
    },
    enabled() {
      return !!this.npc;
    },
    action() {
      const n = this.npc;
      if (!n) return;
      npcs.engaged = n; // stops and faces you until the conversation ends
      const title = n.rec.title ?? n.rec.job.charAt(0).toUpperCase() + n.rec.job.slice(1) + ' of Elder Glen';
      const back = () => folkTalk.action();
      const show = (t: string, opts: { label: string; run: () => void }[]) => dialogue.show(n.rec.name, title, t, opts);
      const ctx = { ...talkCtx(), met: true };
      social.talk({
        id: n.rec.id, name: n.rec.name, title,
        // Their own words the first time you meet; a story beat after that, if they have one.
        intro: greetingFor(n.rec.id, npcs.lineFor(n), { ...ctx, met: false }, 0),
        // (or, now and then, a word about how you fight: npc/classRemarks.ts)
        story: storyGreeting(n.rec.id, ctx) ?? classRemark(n.rec.id, player.paths.active, time.day) ?? undefined,
        services: [
          ...(requests.prepare(n.rec.id), quests.options(n.rec.id, show, back)),
          ...story.optionsFor(n.rec.id),
          ...(folkServices.get(n.rec.id)?.(show, back) ?? []),
          ...town.sellOptions(n.rec.id, n.rec.name, title, back),
        ],
        topics: topicsFor(n.rec.id, ctx),
        news: () => {
          // Everyone has heard something; ask again for something else.
          const news = rumours({ ...talkCtx(), met: true }, n.rec.settlement === 'elderGlen');
          const k = folkNews.get(n.rec.id) ?? n.seed % news.length;
          folkNews.set(n.rec.id, k + 1);
          bosses.heard(news[k % news.length]);
          return news[k % news.length];
        },
        back,
      });
    },
  };
  realm.overworldInteractables.push(folkTalk);
  // ---- Farm life, landmarks and quests (World Expansion phase 3) ----------------------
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
  const farmLife = new FarmLife(r.scene, player, time, fauna, fx, (m) => hud.toast(m), world.mats, orchards,
    [[4, 150, 72, 38], [-48, 211, 72, 46], [145, 208, 76, 44]]);
  const livestock = farmLife.livestockInteractable();
  const landmarks = buildGlenLandmarks(r.scene, world.mats, giveItem, gameHours);
  town.guild.inventory = { count: countItem, take: takeItem };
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
  // Wenna Thistledown, the wandering herbalist camped by the Crown Road (Herbalism's mentor).
  const herbFolk = buildHerbFolk(r.scene, {
    shop: (who, title, intro, stock, wants) => town.showShop(who, title, intro, stock, { wants }),
    day: () => time.day,
    has: (id) => countItem(id) > 0,
    gathered: (id) => foraging.gatheredCount(id),
  });
  npcs.addSettlement(herbFolk.settlement);
  for (const rec of herbFolk.records) npcs.add(rec);
  hideHooks.push((h) => herbFolk.setVisible(!h));
  population.fromJSON(saveData?.world?.wilds);
  const serviceNpc = (id: string) => town.npcs.find((n) => n.spec.id === id) ?? null;
  const quests = new QuestLog({
    count: countItem,
    take: takeItem,
    give: giveItem,
    gold: (n) => player.prog.addGold(n),
    xp: (n) => player.prog.addXp(n),
    guildRep: (n) => town.guild.addRep(n),
    toast: (m) => hud.toast(m),
    npcPos: (id) => serviceNpc(id)?.pos ?? npcs.find(id)?.pos ?? roadLife.npcPos(id) ?? null,
    npcAway: (id) => (serviceNpc(id) ? null : npcs.whereabouts(id)),
    npcName: (id) => serviceNpc(id)?.spec.name ?? (npcs.find(id)?.rec as { name?: string } | undefined)?.name ?? id,
    hour: () => time.hour,
    itemName: (id) => ITEMS[id]?.name ?? id,
  });
  const glenQuests = setupElderGlenQuests({
    quests, scene: r.scene, fx, player, time, fauna, cowRange: farm.ranges.cows, farm, npcs, beasts: slimes,
    count: countItem, take: takeItem, give: giveItem, toast: (m) => hud.toast(m),
  });
  social.hookQuests(quests);
  quests.add(...PERSONAL_QUESTS);
  // Favours: people who like you ask for a hand now and then (NPC overhaul).
  const requests = setupRequests(social, quests, () => time.day, saveData?.world?.requests);
  town.questOptions = (id, show, back) => {
    requests.prepare(id);
    return [...quests.options(id, show, back), ...story.optionsFor(id)];
  };
  // ---- Herbalism: alchemy tables, recipes, elixir buffs, blade oils and thrown flasks ----
  const herbalism = new Herbalism(r.scene, player, fx, {
    toast: (m) => hud.toast(m),
    signal: (id, n) => { quests.signal(id, n); },
    wants: (id) => quests.wants(id),
    shop: (who, title, intro, stock, wants) => town.showShop(who, title, intro, stock, { wants, buyRate: { default: 0.35 } }),
    mentor: (say) => mentorOptions(player.paths, { id: 'wenna' } as NpcSpec, say, (m) => hud.toast(m)),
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
  setupHerbalismQuests(quests, herbalism);
  // Brewing at a crafting station is Herbalism practice too.
  arms.practice.herbalism = (n) => herbalism.addPractice(n);
  realm.overworldInteractables.push(...herbalism.interactables);
  hideHooks.push((h) => herbalism.setVisible(!h));
  // What townsfolk know: the hour, the weather, the story so far, your classes.
  const talkCtx = () => ({
    hour: time.hour, rain: weather.p.rain > 0.4, done: (id: string) => quests.isDone(id), active: (id: string) => quests.isActive(id),
    learned: (id: string) => player.paths.learned(id), activeClass: player.paths.active, level: player.prog.level,
    raid: raids.save.last !== undefined && (raids.save.lastSite ?? 'glen') === 'glen' ? { ago: time.day - raids.save.last, won: !!raids.save.lastWon, lost: raids.save.lastLost ?? 0, gloam: raids.save.lastKind === 'gloam', defended: raids.save.defended ?? 0 } : null,
    bossNews: bosses.rumours(),
  });
  town.talkCtx = talkCtx;
  const folkNews = new Map<string, number>();
  town.questDone = (id) => quests.isDone(id);
  const glenMore = setupGlenMoreQuests({ quests, scene: r.scene, fx, beasts: slimes, toast: (m) => hud.toast(m) });
  // Classes are learned through mentors' trials (Kaela, Magus Orren, Brother Aldous).
  const trials = setupClassTrials({ quests, paths: player.paths, toast: (m) => hud.toast(m) });
  for (const id of ['aldous', 'ilse']) folkServices.set(id, (show, back) => mentorOptions(player.paths, { id }, (t) => show(t, [{ label: 'Go on.', run: back }]), (m) => hud.toast(m), trials));
  // Corvin's trial counts blows turned aside; Ilse's counts strikes in rhythm.
  events.on('blockImpact', ({ guardBroken }) => !guardBroken && quests.signal('trial-boundary'));
  events.on('parrySuccess', () => quests.signal('trial-boundary'));
  const lessonBeat = { fn: () => {} };
  skillRt.cc.onBeat = () => {
    quests.signal('trial-cross');
    lessonBeat.fn();
  };
  const mainQuest = setupMainQuest(quests, { grukkDead: () => realm.progress.bossDead, gravewoodCleared: () => gravewood.cleared, test: TEST_MODE, opening: () => {} });
  // ---- Road encounters, caravans and the King's Road quests (phase 4) ------------------
  const encounters = new Encounters(r.scene, player, slimes, fx);
  encounters.enabled = RESIDENTS_ENABLED && !TEST_MODE;
  encounters.onTalk = (name, title, text, shop, front) => dialogue.show(name, title, text, [
    ...(shop ? [{ label: 'Browse wares', run: () => town.showShop(name, title, 'Rope, rations and remedies. Road prices, but honest ones.', [['healthPotion', 24], ['manaPotion', 28], ['brambleBerries', 4], ['wheatSeed', 4], ['carrotSeed', 4]]) }] : []),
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
  fishing.onToggle = (on) => { if (on && player.mounted) horses.dismount(); };
  const sellFish = () => {
    const gold = fishing.sellAll(countItem, takeItem);
    if (gold) player.prog.addGold(gold);
    return gold;
  };
  const riverSpots: FishingSpot[] = [-150, -60, 60, 200, 300].map((z) => {
    const rx = riverX(z);
    return { pos: new THREE.Vector3(rx - 9, heightAt(rx - 9, z), z), water: new THREE.Vector3(rx - 2, RIVER_LEVEL, z), kind: 'river' as const, name: 'The Elder Glen river' };
  });
  const fishingSpots = [...port.fishingSpots, ...capital.fishingSpots, ...riverSpots, ...landscapeFishingSpots()];
  realm.overworldInteractables.push(...fishingSpots.map((spot) => ({
    pos: spot.pos, radius: 2.2,
    label: () => (fishing.active ? '' : countItem('fishingRod') ? `Fish here (${spot.name})` : 'A good fishing spot — you need a rod (Dockmaster Mira)'),
    enabled: () => !fishing.active && countItem('fishingRod') > 0,
    action: () => fishing.start(spot),
  })));
  const duel = new Duel(r.scene, encounters.bolts, player);
  // Trouble: townsfolk can be struck, crimes are seen, the Watch comes (NPC overhaul).
  npcs.absent = (id) => !social.people.present(id);
  const trouble = setupTrouble({
    social, npcs, player, scene: r.scene, bolts: encounters.bolts, dialogue, hour: () => time.hour, toast: (m) => hud.toast(m),
    townNpcs: () => town.npcs.filter((n) => n.spec.id !== 'guild').map((n) => ({ id: n.spec.id, name: n.spec.name, pos: n.pos, visible: n.root.visible })),
    serve: (days) => {
      for (let i = 0; i < days; i++) time.skipTo(8);
      player.hp = player.maxHp;
    },
    settlementAt: (p) => {
      for (const s of npcs.settlements.values()) if (Math.hypot(s.center.x - p.x, s.center.z - p.z) < s.radius) return s.id;
      return undefined;
    },
    truce: () => !!npcs.raidOn || realm.mode !== 'overworld',
  });
  let duelWin: (() => void) | null = null;
  const ringAt = PORT_SPOTS.academyRing.clone().setY(heightAt(PORT_SPOTS.academyRing.x, PORT_SPOTS.academyRing.z));
  /** A sparring bout in the Academy ring; `onWin` runs if the player wins. */
  const bout = (spec: { name: string; look: Look; hp: number; damage?: number; pace?: number;level?:number;style?:DuelStyle }, onWin: () => void) => {
    if (player.mounted) horses.dismount();
    portLife.drills.stop();
    duelWin = onWin;
    duel.start({ ...spec, ring: ringAt, radius: 9 });
    hud.toast(`${spec.name}: "Blades up. Begin!"`);
  };
  const startDuel = (who: 'hadrik' | 'dorian') => {
    const rec = npcs.find(who)?.rec;
    bout({ name: rec?.name ?? (who === 'hadrik' ? 'Ser Hadrik Vane' : 'Cadet Dorian Vale'), look: rec!.look, ...(who === 'hadrik' ? ACADEMY_TRIAL : ACADEMY_RIVAL) }, () => quests.signal(who === 'hadrik' ? 'trial-won' : 'rival-won'));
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
  quests.add(...PORT_QUESTS);
  quests.add(...SEA_QUESTS);
  quests.add(...CAPITAL_QUESTS, ...CROWN_ROAD_QUESTS);
  quests.add(...WILDS_QUESTS);
  // The Crown checkpoint lifts its barrier for anyone registered at the Academy (on load too).
  quests.hooks.set('academy-trial:done', () => roads.open('capital'));
  // The Crown's tourney: a bout with Ser Gawen in the Silver Lance's ring.
  const listsAt = CAPITAL_SPOTS.lists.clone().setY(heightAt(CAPITAL_SPOTS.lists.x, CAPITAL_SPOTS.lists.z));
  const startTourney = () => {
    const rec = npcs.find('gawen')?.rec;
    if (player.mounted) horses.dismount();
    portLife.drills.stop();
    duelWin = () => quests.signal('tourney-won');
    duel.start({ name: rec?.name ?? 'Ser Gawen Ashby', look: rec!.look, hp: 340, damage: 15, pace: 0.95, ring: listsAt, radius: 9 });
    hud.toast('Grand Marshal Hart: "For Crown and Lance. Begin!"');
  };
  quests.hooks.set('duel:gawen', startTourney);
  realm.overworldInteractables.push({
    pos: listsAt, radius: 10,
    label: () => (!duel.active && quests.wants('tourney-won') ? 'Step into the tourney ring (Ser Gawen)' : ''),
    enabled: () => !duel.active && quests.wants('tourney-won'),
    action: startTourney,
  });
  quests.hooks.set('duel:hadrik', () => startDuel('hadrik'));
  quests.hooks.set('duel:dorian', () => startDuel('dorian'));
  quests.hooks.set('fishing:rod', () => {
    if (!countItem('fishingRod')) giveItem('fishingRod', 1);
  });
  quests.hooks.set('dwarves:sailing', () => {
    const d = Number(worldFlags.expeditionDay ?? 0);
    if (d < time.day + 1) worldFlags.expeditionDay = time.day + 3;
    hud.toast(`The Iron Kettle sails on day ${worldFlags.expeditionDay} at 8:00.`);
  });
  realm.overworldInteractables.push(
    {
      pos: ringAt, radius: 10,
      label: () => {
        if (duel.active) return '';
        if (quests.wants('trial-won')) return 'Step into the ring (Ser Hadrik)';
        if (quests.wants('rival-won')) return 'Step into the ring (Dorian Vale)';
        const b = academy.nextBout();
        return b.ok ? `Ladder bout: ${b.rung!.name}` : '';
      },
      enabled: () => !duel.active && (quests.wants('trial-won') || quests.wants('rival-won') || academy.nextBout().ok),
      action: () => (quests.wants('trial-won') ? startDuel('hadrik') : quests.wants('rival-won') ? startDuel('dorian') : academy.fight()),
    },
    {
      pos: PORT_SPOTS.berth.clone().setY(1), radius: 5,
      label: () => {
        if (sailing.aboard || mtn.kettle.voyaging) return '';
        // After the expedition: passage on the Kettle, any day.
        if (quests.isDone('dwarf-expedition')) return time.hour >= 6 && time.hour < 20 ? 'Book passage on the Iron Kettle to Kettle Cove (30g)' : 'The Iron Kettle sails between 6:00 and 20:00';
        if (!quests.wants('expedition-sails')) return '';
        const d = Number(worldFlags.expeditionDay);
        return time.day === d && time.hour >= 7.5 && time.hour < 10.5 ? 'Board the Iron Kettle' : `The Iron Kettle sails on day ${d} at 8:00 (today is day ${time.day})`;
      },
      enabled: () => !sailing.aboard && !mtn.kettle.voyaging && ((quests.isDone('dwarf-expedition') && time.hour >= 6 && time.hour < 20) || (quests.wants('expedition-sails') && time.day === Number(worldFlags.expeditionDay) && time.hour >= 7.5 && time.hour < 10.5)),
      action: () => {
        if (quests.isDone('dwarf-expedition')) {
          if (player.prog.gold < 30) return hud.toast('The Kettle\'s mate: "Thirty for passage. Coal isn\'t free."');
          player.prog.addGold(-30);
          mtn.sailNorth();
          return;
        }
        quests.signal('expedition-sails');
        dialogue.show('Bruni Stonevein', 'Dwarven Expedition Leader', 'There you are! Stow your pack below and grab a rope. North to the White Mountains, and may the stone be kind to us.', [{ label: 'Cast off.', run: () => { dialogue.close(); mtn.sailNorth(); } }]);
      },
    },
  );
  // Port services.
  const shop = (id: string, intro: string, stock: [string, number][]) => {
    const rec = npcs.find(id)?.rec;
    town.showShop(rec?.name ?? id, rec?.title ?? '', intro, stock);
  };
  folkServices.set('nell', () => [{
    label: 'Sell my fish (by weight)',
    run: () => {
      const g = sellFish();
      dialogue.show('Old Nell Crabbe', 'Fish Market', g ? `Lovely fat fish. ${g} gold, and not a copper less.` : 'You\'ve nothing I can sell, dearie. Catch something first!', [{ label: 'Farewell.', run: () => dialogue.close() }]);
    },
  }]);
  folkServices.set('guildmaster', (show, back) => guildDesk('port', show, back));
  const riverLife = new RiverLife(r.scene, fx);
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
    dismount: () => { if (player.mounted) horses.dismount(); },
    fish: spot => fishing.start(spot),
    enterCabin: ship => {
      const door:Door={pos:ship.pos.clone(),yaw:ship.yaw,kind:'cabin',shipTrophies:[...sailing.trophies].map(id=>({kraken:'The Kraken',crab:'The Crab Colossus',sirens:'The Siren Choir',wyrm:'The Storm Wyrm',oldTeeth:'Old Teeth',leviathan:'The Leviathan'} as Record<string,string>)[id]??id),name:`Cabin of the ${ship.name}`,spec:{w:10,d:12,floors:1,roof:'tile',seed:4152},returnTo:()=>{sailing.leaveCabin();return{pos:player.pos.clone(),yaw:ship.yaw};}};
      void realm.enterInterior(door,'cabin',world.mats,spells);
    },
  });
  sailing.fromJSON(saveData?.world?.sailing);
  realm.overworldInteractables.push(...sailing.interactables);
  folkServices.set('shipwright', (show, back) => sailing.shipwrightOptions(show, back));
  folkServices.set('rigby', (show, back) => sailing.brokerOptions(show, back));
  folkServices.set('tallow', (show, back) => [...sailing.harbourOptions(show, back), ...sailing.tradeOptions('portAurelle', show, back)]);
  sailing.addPorts(islands.ports);
  for (const ip of islands.ports) {
    folkServices.set(ip.harbourmaster, (show, back) => sailing.harbourOptions(show, back, ip.def.id));
    folkServices.set(ip.trader, (show, back) => sailing.tradeOptions(ip.def.id, show, back));
  }
  // Sea quests put ships and monsters on the water while their stage is current.
  for (const [hook, tag] of [['sea:serpentHunt', 'serpentHunt'], ['sea:btScout', 'btScout'], ['sea:btFlag', 'btFlag']] as const) quests.hooks.set(hook, () => sailing.story.add(tag));
  for (const c of HARBOUR_SAILORS) folkServices.set(c.id, (show, back) => sailing.sailorOptions(c.id, show, back));
  boats.onLaunch = (at,yaw)=>sailing.launchRowboat(at,yaw);
  boats.onFish = (spot) => fishing.start(spot);
  realm.overworldInteractables.push(...boats.interactables);
  folkServices.set('mira', (show, back) => [
    ...sailing.miraOptions(show, back),
    { label: 'Buy a fishing rod — 20g', run: () => { if (player.prog.gold >= 20) { player.prog.addGold(-20); giveItem('fishingRod', 1); } dialogue.close(); } },
    {label:'Hire a rowing boat — 5g',run:()=>sailing.hireRowboat()},
    {label:'Sailing guide, training and coastal work',run:()=>sailing.openOrders()},
  ]);
  folkServices.set('ragna', () => [{ label: 'Browse Port steel', run: () => shop('ragna', 'Aurelle-folded steel. Heavier purse, lighter grave.', withArms('ragna', [['knightSword', 110], ['kiteShield', 90], ['armingSword', 55], ['roundShield', 50]])) }]);
  folkServices.set('quill', () => [{ label: 'Browse fine draughts', run: () => shop('quill', 'Twice the strength of a village draught. Half the taste.', withArms('quill', [['healthPotion', 18], ['manaPotion', 22], ['greaterHealthPotion', 55], ['greaterManaPotion', 60]])) }]);
  folkServices.set('sabeth', () => [{ label: 'Browse rings and charms', run: () => shop('sabeth', 'Every ring is a promise. Choose yours.', [['ringSage', 200]]) }]);
  folkServices.set('bruni', (show, back) => [
    { label: "Buy a miner's lantern — 35g", run: () => { if (player.prog.gold >= 35) { player.prog.addGold(-35); giveItem('minersLantern', 1); } dialogue.close(); } },
    // Bruni teaches Jewelcrafting: the stones her people find in every seam.
    ...mentorOptions(player.paths, { id: 'bruni' }, (t) => show(t, [{ label: 'Go on.', run: back }]), (m) => hud.toast(m), trials),
  ]);
  folkServices.set('bess', (show, back) => [{
    label: 'A room for the night — 15g',
    run: () => {
      if (player.prog.gold < 15) return show('Fifteen, sailor. The rats are free, the bed is not.', [{ label: 'Back.', run: back }]);
      player.prog.addGold(-15);
      time.skipTo(7);
      player.hp = player.maxHp;
      player.mana = player.maxMana;
      player.stamina = player.maxStamina;
      save();
      show('You sleep to the creak of ropes and the cry of gulls. It is seven in the morning.', [{ label: 'Good morning.', run: () => dialogue.close() }]);
    },
  }]);
  // ---- The Royal Capital's services ----------------------------------------------------
  folkServices.set('grandmaster', (show, back) => guildDesk('capital', show, back));
  folkServices.set('armourer', () => [{ label: 'Browse royal armour', run: () => shop('armourer', 'Fitted by appointment. Today is your appointment.', [['ironHelm', 70], ['pauldrons', 85], ['breastplate', 170], ['gauntlets', 60], ['greaves', 95], ['sabatons', 60], ['kiteShield', 95], ['towerShield', 150]]) }]);
  folkServices.set('bladesmith', () => [{ label: 'Browse capital blades', run: () => shop('bladesmith', 'Every edge here was folded under the royal charter.', withArms('bladesmith', [['knightSword', 115], ['bastardSword', 150], ['claymore', 280], ['estoc', 260], ['frostbite', 340], ['emberbrand', 340]])) }]);
  folkServices.set('capAlchemist', () => [{ label: 'Browse court draughts', run: () => shop('capAlchemist', 'Brewed to the Collegium\u2019s own recipes.', withArms('capAlchemist', [['healthPotion', 16], ['manaPotion', 20], ['greaterHealthPotion', 50], ['greaterManaPotion', 55]])) }]);
  folkServices.set('capJeweller', () => [{ label: 'Browse court jewellery', run: () => shop('capJeweller', 'Garnets, gold, and a little protective enchantment.', [['garnetAmulet', 260], ['ringVigor', 220], ['ringSage', 200], ['warriorBelt', 180]]) }]);
  folkServices.set('archmage', (show, back) => [
    { label: 'Study at the Collegium (spell tomes)', run: () => shop('archmage', 'The first grammar of magic: fire, and its opposite.', withArms('archmage', [['fireball', 140], ['healingLight', 155], ['manaPotion', 22], ['greaterManaPotion', 60]])) },
    // The Archmage teaches wind (and frost after it).
    ...mentorOptions(player.paths, { id: 'archmage' }, (t) => show(t, [{ label: 'Go on.', run: back }]), (m) => hud.toast(m), trials),
  ]);
  folkServices.set('cartographer', (show) => [{
    label: 'Look at her maps and charts',
    run: () => {
      town.showShop('Ysolde Penwright', 'Royal Cartographer', 'One piece of every region\'s map I hold myself; the rest are out there, in satchels and cairns and the hoards of things best left alone. Old charts for those who don\'t mind a little history. Survey sheets for those who walk.', carto.shopStock());
    },
  }, {
    label: 'Show her your Full Charts',
    run: () => {
      const r = carto.showCharts();
      if (!r.n) return show('A Full Chart is every piece of a region, put together. Bring me one and I\'ll copy it for the Crown, and pay you for the loan. Three hundred a chart.', [{ label: 'I\'ll find them.', run: () => dialogue.close() }]);
      save();
      show(`She spreads them out, measures, copies, and counts out ${r.paid} gold. "${r.n > 1 ? 'Beautiful work, all of it.' : 'Beautiful work.'} The Crown thanks you."`, [{ label: 'Thank you.', run: () => dialogue.close() }]);
    },
  }, {
    label: 'Ask about map pieces',
    run: () => show('"Every region\'s map was torn up and scattered after the Fall: surveyors died with them in their satchels, and the beasts took the rest. I keep one piece of each. Read a piece and its land goes onto your map in ink; walk somewhere without one and all you\'ll have is your own pencil sketch. Climb high, and you\'ll sketch further. The guild halls keep rumour maps, too, but they won\'t put anything on yours: copy it yourself, or pay their clerk."', [{ label: 'Thank you.', run: () => dialogue.close() }]),
  }]);
  folkServices.set('ferrywoman', (show, back) => [...sailing.ferryOptions(show, back), ...sailing.tradeOptions('crownQuay', show, back), ...sailing.harbourOptions(show, back, 'crownQuay').filter((o) => /Guild|Deliver/.test(o.label)), {
    label: 'Buy a fishing rod \u2014 25g',
    run: () => {
      if (player.prog.gold < 25) return show('Twenty-five, dear. Rods don\u2019t grow on the riverbank. Well. Willow does. Not good willow.', [{ label: 'Farewell.', run: () => dialogue.close() }]);
      player.prog.addGold(-25);
      giveItem('fishingRod', 1);
      show('Cast where the current slows, under the arches. The pike sulk there.', [{ label: 'Thank you.', run: () => dialogue.close() }]);
    },
  }]);
  folkServices.set('stagKeeper', (show, back) => [{
    label: 'A room for the night \u2014 20g',
    run: () => {
      if (player.prog.gold < 20) return show('Twenty, friend. The Stag\u2019s feather beds are royal; so\u2019s the price.', [{ label: 'Back.', run: back }]);
      player.prog.addGold(-20);
      time.skipTo(7);
      player.hp = player.maxHp;
      player.mana = player.maxMana;
      player.stamina = player.maxStamina;
      save();
      show('You sleep under a gilded stag\u2019s antlers and wake to the palace bells. It is seven in the morning.', [{ label: 'Good morning.', run: () => dialogue.close() }]);
    },
  }]);
  const roadQuests = setupRoadQuests({
    quests, scene: r.scene, player, mats: world.mats, encounters, beasts: slimes, toast: (m) => hud.toast(m),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts), close: () => dialogue.close(),
  });
  // ---- Horses and coaches -------------------------------------------------------------
  const horses = new Horses(r.scene, player, (m) => hud.toast(m));
  horses.fromJSON(saveData?.world?.horses, new THREE.Vector3(52, 0, -34));
  horses.onChange = () => save();
  const glenYard = new THREE.Vector3(52, 0, -34);
  const kr = road('kings');
  const stops = [
    { id: 'elderGlen', name: 'Elder Glen', pos: glenYard, along: 0 },
    { id: 'waystation', name: "The Wayfarer's Rest", pos: kingsRoad.stableYard, along: distanceAlong(kr, kingsRoad.stableYard.x, kingsRoad.stableYard.z) },
    { id: 'portAurelle', name: 'Port Aurelle (West Gate)', pos: PORT_SPOTS.stable, along: distanceAlong(kr, 2690, 150) },
    // (The capital lies the other way from Elder Glen: the Logging Road, then the Crown Road.)
    { id: 'royalCapital', name: 'The Royal Capital (Crown Stables)', pos: CAPITAL_SPOTS.stable, along: -(roadLength(road('west')) + roadLength(road('capital'))) },
    { id: 'kingsmile', name: 'The Kingsmile (Crown Road)', pos: crownRoad.stableYard, along: -(roadLength(road('west')) + distanceAlong(road('capital'), crownRoad.stableYard.x, crownRoad.stableYard.z)) },
  ];
  const coachOptions = (here: string, show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) => {
    const from = stops.find((s) => s.id === here)!;
    const known = stops.filter((s) => s.id !== here && (s.id === 'elderGlen' || discovery.places.get(s.id) === 'visited'));
    if (!known.length) return [];
    return [{
      label: 'Take the coach',
      run: () => show('The coach leaves on the hour. Where to?', [
        ...known.map((to) => {
          const dist = Math.abs(to.along - from.along);
          const fare = Math.max(5, Math.round(dist / 90));
          const hours = dist / 6 / 120; // six metres a second; one game hour is two real minutes
          return {
            label: `${to.name} — ${fare}g, about ${Math.max(1, Math.round(hours * 2) / 2)} hours`,
            run: () => {
              if (player.prog.gold < fare) return show(`That's ${fare} gold, friend.`, [{ label: 'Back.', run: back }]);
              player.prog.addGold(-fare);
              if (player.mounted) horses.dismount();
              dialogue.close();
              const h = (time.hour + hours) % 24;
              time.skipTo(h);
              player.teleport(to.pos.clone().setY(heightAt(to.pos.x, to.pos.z) + 0.5));
              hud.toast(`The coach rattles into ${to.name}.`);
              save();
            },
          };
        }),
        { label: 'Not now.', run: back },
      ]),
    }];
  };
  const stableFor = (id: string, yard: THREE.Vector3, stop: string) => (show: (t: string, o: { label: string; run: () => void }[]) => void, back: () => void) =>
    [...horses.stableOptions(yard, show, back, () => player.prog.gold, (n) => player.prog.addGold(-n)), ...coachOptions(stop, show, back)];
  town.serviceOptions = (id, show, back) => [
    ...(id === 'stablemaster' ? stableFor(id, glenYard, 'elderGlen')(show, back) : []),
    ...herbalism.serviceOptions(id, show, back),
  ];
  folkServices.set('dunmore', stableFor('dunmore', kingsRoad.stableYard, 'waystation'));
  folkServices.set('hobbs', stableFor('hobbs', PORT_SPOTS.stable, 'portAurelle'));
  folkServices.set('capOstler', stableFor('capOstler', CAPITAL_SPOTS.stable, 'royalCapital'));
  folkServices.set('fenwick', stableFor('fenwick', crownRoad.stableYard, 'kingsmile'));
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
  const roadLifeImpl: Partial<RoadLifeHooks> = {
    toast: (m) => hud.toast(m),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    dialogueOpen: () => dialogue.open,
    shop: (name, title, intro, stock) => town.showShop(name, title, intro, stock),
    give: (id, n) => giveItem(id, n),
    take: (id, n) => takeItem(id, n),
    count: (id) => countItem(id),
    gold: (n) => player.prog.addGold(n),
    goldNow: () => player.prog.gold,
    xp: (n) => player.prog.addXp(n),
    hour: () => time.hour,
    day: () => time.day,
    save: () => save(),
    quests,
    camera: () => r.camera,
    spar: (spec, onWin) => {
      if (player.mounted) horses.dismount();
      duelWin = onWin;
      duel.start(spec);
      hud.toast(`${spec.name}: "Blades up. Begin!"`);
    },
    card: (title, sub) => hud.regionCard(title, sub, true),
    gateOpen: () => !!roads.gates.find((g) => g.road === 'capital')?.open,
  };
  Object.assign(roadLifeHooks, roadLifeImpl);
  Object.defineProperty(roadLifeHooks, 'flags', { get: () => worldFlags }); // (declared further down, like crownHooks)
  for (const [id, svc] of roadLife.services) folkServices.set(id, svc);
  setupRoadLifeQuests(quests, roadLife);
  if (RESIDENTS_ENABLED) realm.overworldInteractables.push(...roadLife.interactables);
  for (const [id, line] of [['tamsin', 'A bed under the eaves \u2014 10g'], ['oswin', 'A room at the Kingsmile \u2014 15g']] as [string, string][]) {
    const fee = Number(line.match(/(\d+)g/)![1]);
    folkServices.set(id, (show, back) => [{
      label: line,
      run: () => {
        if (player.prog.gold < fee) return show(`${fee} gold, traveller. Coin first, pillow after.`, [{ label: 'Back.', run: back }]);
        player.prog.addGold(-fee);
        time.skipTo(7);
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        player.stamina = player.maxStamina;
        save();
        show('You sleep soundly, the road\u2019s dangers behind a stout door. It is seven in the morning.', [{ label: 'Good morning.', run: () => dialogue.close() }]);
      },
    }]);
  }
  realm.overworldInteractables.push(...arms.interactables);
  if (RESIDENTS_ENABLED) realm.overworldInteractables.push(encounters.interactable, ...roadQuests.interactables, ...glenQuests.interactables, ...glenMore.interactables);
  realm.overworldInteractables.push(horses.interactable, ...roads.interactables, foraging.interactable, ...farmLife.interactables, livestock, ...landmarks.interactables);

  // ---- Buildings you can walk into ----------------------------------------------------
  // Every placed house registered its doorstep (world/doors.ts). Stepping through
  // builds the room behind it (world/interior.ts).
  const resolveDoor = (d: Door) => {
    const kind: InteriorKind = d.kind ?? 'home';
    const keeperName = d.keeper ? (town.npcs.find((n) => n.spec.id === d.keeper)?.spec.name ?? npcs.find(d.keeper)?.rec.name) : undefined;
    const name = d.name ?? (kind === 'shop' && keeperName ? `${keeperName.split(' ')[0]}’s shop` : 'the house');
    return { kind, name, keeper: d.keeper };
  };
  const addDoors = (list: Door[]) => {
    for (const d of list) {
      const info = resolveDoor(d);
      const where = REGIONS[regionAt(d.pos.x, d.pos.z)]?.name ?? 'Elder Glen';
      realm.overworldInteractables.push({
        pos: d.pos, radius: 2.1,
        label: () => `Enter ${info.name}`,
        enabled: () => realm.mode === 'overworld' && !player.mounted,
        action: () => void realm.enterInterior({ ...d, kind: info.kind, name: info.name, keeper: info.keeper }, info.kind, world.mats, spells, (label: string, text: string) => dialogue.show(where, label, text, [{ label: 'Back.', run: () => dialogue.close() }])),
      });
    }
  };
  addDoors(DOORS);
  // The capital registers its doors when it is built (as you come near it).
  capital.onBuilt = (doors) => addDoors(doors);
  // People inside: a borrowed town NPC (moved in, put back on the way out) or
  // characters built for the visit from resident records.
  const inside = {
    borrowed: null as null | { n: (typeof town.npcs)[number]; pos: THREE.Vector3; yaw: number; vis: boolean },
    built: [] as { root: THREE.Object3D; mixer: THREE.AnimationMixer }[],
    rats: [] as Rat[],
  };
  type Spot = { pos: THREE.Vector3; yaw: number; seated: boolean };
  /** Someone built for the visit, standing (or sitting) at `spot`, who talks when asked. */
  const lookInside = (look: Look, spot: Spot, it: Interior, extras: Interactable[], clip: string, label: string, talk: () => void) => {
    if (!RESIDENTS_ENABLED) return;
    void buildCharacter(look, ['idle', 'talk', 'sit']).then((b) => {
      if (realm.interior !== it) return; // left before they arrived
      b.root.position.copy(spot.pos);
      b.root.rotation.y = spot.yaw;
      r.scene.add(b.root);
      const acts = (b.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions;
      (acts.find((a) => a.getClip().name === clip) ?? acts[0])?.play();
      b.mixer.update(Math.random() * 3);
      inside.built.push({ root: b.root, mixer: b.mixer });
      extras.push({ pos: spot.pos, radius: 1.8, label: () => label, enabled: () => true, action: talk });
    });
  };
  const folkInside = (st: NonNullable<ReturnType<typeof npcs.find>>, spot: Spot, it: Interior, extras: Interactable[], clip: string) =>
    lookInside(st.rec.look, spot, it, extras, clip, `Talk to ${st.rec.name}`, () => {
      folkTalk.npc = st;
      folkTalk.action();
    });
  /** The undercity: the Quiet Hands in their den, and whatever the Hands' jobs put in the cistern. */
  const fillUndercity = (it: Interior, extras: Interactable[]) => {
    if (worldFlags.denKnown && it.keeperSpot) lookInside(SALLOW_LOOK, it.keeperSpot, it, extras, 'idle', 'Talk to Mother Sallow', () => lowerCity.den());
    if (worldFlags.denKnown && it.spots.nix) lookInside(NIX_LOOK, it.spots.nix, it, extras, 'idle', 'Talk to Nix the Fence', () => lowerCity.nix());
    const c = it.spots.cistern?.pos;
    if (c && quests.isActive('cistern-rats', 0)) {
      // A brood around the pool, and their mother, fat as a hound.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const at = new THREE.Vector3(c.x + Math.cos(a) * 5.5, 0, c.z - 4.7 + Math.sin(a) * 4.2);
        const rat = new Rat(at, r.scene, fx);
        rat.kind = 'cistern-rat';
        rat.hp=rat.maxHp=480;rat.hitDamage=34;rat.level=14;
        if (i === 0) {
          rat.hp=rat.maxHp=2200;rat.hitDamage=64;rat.level=19;rat.label='The Bilge Matron';
          rat.root.scale.setScalar(2.1);
          rat.radius = 0.6;
        }
        inside.rats.push(rat);
      }
    }
    const l = it.spots.ledger?.pos;
    if (l) {
      extras.push({
        pos: l, radius: 1.8,
        label: () => 'Fish out the satchel',
        enabled: () => quests.wants('satchel-found'),
        action: () => {
          quests.signal('satchel-found');
          hud.toast('You haul a dripping oilskin satchel out of the muck. The seal is still whole.');
        },
      });
    }
  };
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
    it.setDaylight(1 - time.state.night);
    const keeper = it.door.keeper==='aurelle-factor'&&quests.isDone('aurelle-false-lights')?(quests.flag('aurelle-false-lights','warehouse')==='families'?'aurelle-cook':'mira'):it.door.keeper;
    const spot = it.keeperSpot;
    const svc = keeper ? town.npcs.find((n) => n.spec.id === keeper) : undefined;
    if (svc && spot) {
      inside.borrowed = { n: svc, pos: svc.pos.clone(), yaw: svc.root.rotation.y, vis: svc.root.visible };
      svc.pos.copy(spot.pos);
      svc.root.position.copy(spot.pos);
      svc.root.rotation.y = spot.yaw;
      svc.root.visible = true;
      extras.push({ pos: spot.pos, radius: 2.4, label: () => `Talk to ${svc.spec.name}`, enabled: () => true, action: () => town.talk(svc.spec) });
    } else if (keeper && spot) {
      const st = npcs.find(keeper);
      if (st) folkInside(st, spot, it, extras, spot.seated ? 'sit' : 'idle'); // (the King sits his throne)
    }
    // Taverns and the guild have company: residents who live nearby.
    if (it.kind === 'undercity') fillUndercity(it, extras);
    // The Palace of the Sun: the royal family and their court, each in their chamber.
    if (it.kind === 'palace') {
      for (const [id, seat] of Object.entries(PALACE_SEATS)) {
        const st = npcs.find(id), spot = it.spots[seat];
        if (st && spot) folkInside(st, spot, it, extras, spot.seated ? 'sit' : id.startsWith('pguard') ? 'idle' : 'talk');
      }
    }
    const want = it.kind === 'tavern' ? (time.state.night > 0.3 ? 5 : 3) : it.kind === 'guild' || it.kind === 'undercity' ? 3 : 0;
    if (want) {
      const near = npcs.npcs
        .filter((s) => !s.rec.named && s.rec.id !== keeper && s.pos.distanceTo(it.door.pos) < 260)
        .sort((a, b) => a.seed - b.seed);
      const seats = it.seats.filter((s) => s.seated);
      for (let i = 0; i < Math.min(want, near.length, seats.length); i++) folkInside(near[i], seats[(i * 3 + it.door.spec.seed) % seats.length], it, extras, 'sit');
    }
    const herbTable = herbalism.interiorStation(it);
    if (herbTable) extras.push(herbTable);
    if (it.kind === 'sanctum') fillSanctum(it, extras);
    return extras;
  };
  realm.onInteriorLeave = () => {
    portLife.leaveInterior();
    herbalism.leaveInterior();
    clearSanctum();
    const b = inside.borrowed;
    if (b) {
      b.n.pos.copy(b.pos);
      b.n.root.position.copy(b.pos);
      b.n.root.rotation.y = b.yaw;
      b.n.root.visible = b.vis;
      inside.borrowed = null;
    }
    for (const c of inside.built) {
      c.mixer.stopAllAction();
      r.scene.remove(c.root);
    }
    inside.built = [];
    for (const rat of inside.rats) rat.dispose();
    inside.rats = [];
    folkTalk.npc = null;
  };
  const questNpcIds = [...town.npcs.map((n) => n.spec.id), ...npcs.npcs.filter((n) => n.rec.named).map((n) => n.rec.id), ...roadLife.travellerIds];
  const questUI = new QuestUI(quests, hud, r.camera, (id) => {
    const svc = serviceNpc(id);
    if (svc) return svc.root.visible ? svc.head : null;
    const f = npcs.find(id);
    if (f) return !f.hidden ? f.pos.clone().setY(f.pos.y + (f.rec.look.height ?? 1.75)) : null;
    return roadLife.npcHead(id);
  }, () => questNpcIds);
  questUI.attachScene(r.scene);
  // ---- Night raids (raid/raids.ts): the horn, the watch, the waves --------------------
  const raids = new Raids({
    scene: r.scene, fx, fauna,
    toast: (m) => hud.toast(m),
    addGold: (n) => player.prog.addGold(n),
    give: (id, n) => giveItem(id, n),
    bossBar: (t, name) => hud.bossBar(t, name),
    unlocked: () => quests.isDone('mq-stranger'),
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
  player.canFightUnarmed = () => skillRt.roster.weight('brawler') > 0 || quests.status('trial-brawler') === 'active';
  player.fistDamage = () => (player.paths.learned('brawler') ? 14 + player.paths.level('brawler') * 0.6 : 10);
  player.onAirJump = () => fx.add.spawn({ pos: player.pos.clone().setY(player.pos.y + 0.2), spread: 0.6, count: 14, life: [0.2, 0.45], size: [0.16, 0.02], color: 0xe8fffb, color2: 0x6fd6c6, drag: 3 });
  const lantern = { light: null as THREE.PointLight | null };
  const lanternSoul = () => {
    const dark = realm.mode === 'dungeon' || story.darkness > 0.5 || (realm.mode === 'overworld' && time.state.night > 0.55);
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
  town.guild.bounties = () => bosses.bounties();
  town.guild.onBounty = (id) => bosses.hear(id);
  // ---- The Adventurer's Guild: halls, the Hunt Map, the trophy rack, the Quartermaster ----
  for (const d of BOSS_DEFS) NAMED_KINDS.add(d.kind);
  town.guild.day = () => time.day;
  town.guild.toast = (m) => hud.toast(m);
  // Jobs that suit a class pay a quarter more when it's how you fight (your fighting class, or a magic class you know).
  town.guild.classFits = (ids) => {
    const a = player.paths.active;
    if (ids.includes(a)) return DISC[a].name;
    const m = ids.find((id) => DISC[id]?.fam === 'magic' && player.paths.learned(id));
    return m ? DISC[m].name : null;
  };
  town.guild.huntMarks = () => carto.huntMarks();
  town.guild.openWall = (hall, name) => { town.guild.close(); carto.openWall(hall, name); };
  town.guild.reportFinds = () => carto.reportFinds();
  town.guild.unreported = () => carto.unreported();
  town.guild.onTrophies = (ids) => world.guildHall.setTrophies(ids);
  world.guildHall.setTrophies(town.guild.trophyIds);
  shopUI.discount = () => town.guild.discount;
  hud.guildRank = town.guild.guildRank;
  town.guild.onPromote = (rank) => {
    hud.guildRank = rank;
    hud.regionCard(`${rank}-RANK`, 'The Adventurer\'s Guild', true);
    hud.toast(`Promoted to ${rank}-rank! ${RANKS[rankIndex(rank)].perks.join(' · ')}`);
    if (!TEST_MODE) dialogue.show('The Registrar', 'Adventurer\'s Guild', `By the charter of the Crown, you are ${rank}-rank. Here: the badge. The whole hall saw it, and the whole valley will hear. ${RANKS[rankIndex(rank)].perks.join('. ')}.`, [{ label: 'Thank you.', run: () => dialogue.close() }]);
  };
  guildHook.wall = (hall) => town.guild.open('board', hall as HallId);
  guildHook.map = (hall) => town.guild.open('map', hall as HallId);
  guildHook.ladder = (hall) => town.guild.open('roster', hall as HallId);
  guildHook.board = (hall) => town.guild.wallLook(hall as HallId);
  guildHook.quartermaster = () => quartermaster();
  const quartermaster = () => {
    const G = town.guild;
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
  /** A Registrar's or guildmaster's desk: the hall's wall, the trophies and exams, what your rank gives. */
  const guildDesk = (hall: HallId, show: (text: string, opts: DialogueOption[]) => void, back: () => void): DialogueOption[] => [
    ...town.guild.registrarOptions((t) => show(t, [{ label: 'Go on.', run: back }])),
    { label: 'Show me the Quest Wall.', run: () => { dialogue.close(); town.guild.open('board', hall); } },
    // Any guild hall's Registrar keeps your papers: change your fighting classes here.
    ...(DISCIPLINES.some((d) => d.fam === 'combat' && player.paths.learned(d.id)) ? [{ label: 'Change my fighting classes.', run: () => { dialogue.close(); skills.showLoadout(); } }] : []),
  ];
  folkServices.set('registrar', (show, back) => guildDesk('glen', show, back));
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
        { id: 'people', label: 'People', key: 'P', el: () => repPanel.el, isOpen: () => repPanel.open, open: () => repPanel.toggle(true), close: () => repPanel.toggle(false) },
        // The Wardens' Bestiary (progression/bestiary.ts): its sub-tab appears once Rook hands it over.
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
  const repPanel = new RepPanel(social.people, social.townName);
  repPanel.onToggle = (open) => {
    input.uiMode = open || inv.open || mapUI.open || dialogue.open || questUI.open;
    if (open) input.exitLock();
    else if (!inv.open && !mapUI.open && !dialogue.open && !questUI.open) input.requestLock();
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
  ground.prime(player.pos); // pick up the new grass masks (plot, coop, quarry)
  player.onTeleport = (p) => {
    if (realm.mode !== 'overworld') return;
    terrain.warm(p);
    ground.prime(p);
    stylizedNature.warm(p, p);
  };
  // Resume where the player left off in the overworld (v6 saves).
  const resume = saveData?.world?.pos;
  if (resume && !TEST_MODE && !sailing.aboard) {
    const old = new THREE.Vector3(resume[0], resume[1], resume[2]);
    player.teleport(inValley(old.x,old.z) ? safeResume(valley,old) : saveData?.world?.flags?.['terrain:revision'] === TERRAIN_REVISION
      ? old.setY(Math.max(old.y, heightAt(old.x, old.z)) + .2) : migrateTerrainPosition(old));
  }
  dialogue.onToggle = (open) => {
    if (!open) npcs.engaged = null;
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
  mentorMemory.flags = worldFlags; // which mentors you've asked about their other classes
  // Kaela Voss's drill yard (combat rework): a drill for each part of the fighting.
  const kaelaSpec = NPCS.find((n) => n.id === 'kaela');
  const yard = new TrainingYard(r.scene, encounters.bolts, player, new THREE.Vector3(kaelaSpec?.pos[0] ?? -13.5, 0, kaelaSpec?.pos[1] ?? 0.5), worldFlags, (m) => hud.toast(m), (n) => player.prog.addXp(n));
  yard.close = () => dialogue.close();
  const baseServices = town.serviceOptions;
  // The Glen's tradespeople let you work at their stations: ask the smith for his forge.
  const STATION_KEEPERS: Record<string, [StationKind, string, string][]> = {
    froest: [['forge', 'Can I use your forge?', 'Fröst\'s forge'], ['runestone', 'Can I use your runestone?', 'Fröst\'s runestone']],
    innkeeper: [['kitchen', 'Could I use your kitchen?', 'the Wayfarer\'s kitchen']],
    tailor: [['loom', 'Could I use your loom?', 'Vela\'s loom']],
    carpenter: [['workbench', 'Could I use your bench?', 'Bram\'s workbench']],
  };
  town.serviceOptions = (id, show, back) => [
    ...(id === 'kaela' ? [{ label: 'Teach me to fight.', run: () => yard.menu(show, back) }] : []),
    ...(STATION_KEEPERS[id] ?? []).map(([kind, label, where]) => ({ label, run: () => { dialogue.close(); arms.craft.show(kind, where, 0); } })),
    ...(baseServices?.(id, show, back) ?? []),
  ];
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
  // ---- The Academy's ranks, ladder, examination and dormitory; the Quiet Hands' den ----
  const academy = setupAcademy({
    quests, player, time, flags: worldFlags, lookOf: (id) => npcs.find(id)?.rec.look,
    close: () => dialogue.close(), toast: (m) => hud.toast(m), save: () => save(), bout,
    dormitory: PORT_SPOTS.dormitory.clone().setY(heightAt(PORT_SPOTS.dormitory.x, PORT_SPOTS.dormitory.z)),
  });
  for (const [id, opts] of academy.services) folkServices.set(id, opts);
  const trapdoor = PORT_SPOTS.thievesDoor.clone().setY(heightAt(PORT_SPOTS.thievesDoor.x, PORT_SPOTS.thievesDoor.z));
  const denDoor: Door = { pos: trapdoor, yaw: 0, spec: { w: 22, d: 44, floors: 1, roof: 'tile', seed: 4242 }, kind: 'undercity', name: 'the undercity' };
  const lowerCity = setupLowerCity({
    quests, player, flags: worldFlags,
    door: trapdoor,
    enter: () => void realm.enterInterior(denDoor, 'undercity', world.mats, spells, (label: string, text: string) => dialogue.show('Elder Glen', label, text, [{ label: 'Back.', run: () => dialogue.close() }])),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts), close: () => dialogue.close(),
    shop: (who, title, intro, stock) => town.showShop(who, title, intro, stock),
    sell: (back) => town.sellOptions('nix', 'Nix the Fence', 'Black Market of the Quiet Hands', back),
    save: () => save(),
  });
  realm.overworldInteractables.push(...academy.interactables, ...lowerCity.interactables);
  const portLife=new PortLife({
    scene:r.scene,port,player,quests,bolts:encounters.bolts,npcs,flags:worldFlags,time,
    toast:m=>hud.toast(m),card:(a,b)=>hud.regionCard(a,b,false),
    read:(title,text,opts)=>dialogue.show(title,'Port Aurelle',text,opts??[{label:'Close.',run:()=>dialogue.close()}]),
    close:()=>dialogue.close(),save:()=>save(),give:giveItem,count:countItem,take:takeItem,
    enter:door=>void realm.enterInterior(door,door.kind??'hall',world.mats,spells,(label,text)=>dialogue.show('Port Aurelle',label,text,[{label:'Close.',run:()=>dialogue.close()}])),
    craft:(kind,name)=>arms.craft.show(kind,name,0),duelling:()=>duel.active,bout,
    dismount:()=>{if(player.mounted)horses.dismount();},
    trade:(show,back)=>sailing.tradeOptions('portAurelle',show,back),
    pennant:()=>{for(const {r:record,ship}of sailing.ownedShips()){record.flag=0xd3b66e;ship?.repaint(record.hullColor,record.trim,record.sail,record.flag);}},
  });
  realm.overworldInteractables.push(...portLife.interactables);
  for(const [id,svc]of portLife.services){const prev=folkServices.get(id);folkServices.set(id,(show,back)=>[...(prev?.(show,back)??[]),...svc(show,back)]);}
  {const absent=npcs.absent;npcs.absent=id=>portLife.absent(id)??absent?.(id)??false;}
  hideHooks.push(h=>portLife.setVisible(!h));

  // The Gravewood: the graveyard trap in the dead wood south-west of the glen.
  const gravewood = new Gravewood(r.scene, world.mats, fx, {
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    save: () => save(),
    flags: worldFlags,
  });
  void gravewood.warm(r.renderer, r.camera);
  // The Road to Riches: Posy's meadow and her brother Edric, who keep the key to the pedestal.
  const riches = new RoadToRiches(r.scene, world.mats, fx, r.camera, player, {
    flags: worldFlags,
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    talk: (who, title, text, onClose) => dialogue.show(who, title, text, [{ label: 'Farewell.', run: () => { dialogue.close(); onClose?.(); } }]),
    give: (id, n) => giveItem(id, n),
    take: (id, n) => takeItem(id, n),
    count: (id) => countItem(id),
    save: () => save(),
  });
  if (RESIDENTS_ENABLED) realm.overworldInteractables.push(...riches.interactables);
  hideHooks.push((h) => riches.setVisible(!h));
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
    trade: (name) => town.showShop(name, 'Caravan Trader', 'From the coast, from the capital, from the deep dunes: whatever the turtle can carry.', [['greaterHealthPotion', 66], ['greaterManaPotion', 70], ['sunSilk', 120], ['khopesh', 250], ['sunGuardShield', 200], ['honeycomb', 12]], { wants: [['sharkTooth', 42], ['duneGlass', 36], ['scrapMetal', 8]], buyRate: { default: 0.4 } }),
  }, () => time.hour);
  realm.overworldInteractables.push(...desert.interactables);
  // Ghagrabba's houses, shops, taverns and the palace open once the city has streamed in.
  desert.onDoors = (doors) => addDoors(doors);
  const desertQuests = setupDesertQuests(quests, r.scene, fx, (id, n) => giveItem(id, n), (m) => hud.toast(m));
  realm.overworldInteractables.push(...desertQuests.interactables);
  // ---- The White Mountains (world/mountains): the Iron Kettle, Kettle Cove, Copperbrook, Stonegate, Frostpeak ----
  let storyRef: { wheel: { attune(id: string): boolean } } | null = null;
  const mtn = setupMountains({
    scene: r.scene, mats: world.mats, fx, player, quests, sailing, realm, flags: worldFlags,
    story: () => storyRef as never,
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    talk: (name, title, text, opts) => dialogue.show(name, title, text, opts),
    close: () => dialogue.close(),
    save: () => save(),
    give: (id, n) => giveItem(id, n),
    shake: (n) => cam.shake(n),
    storm: (on) => (weather.forced = on ? 'storm' : null),
    gold: () => player.prog.gold,
    addGold: (n) => player.prog.addGold(n),
    hour: () => time.hour,
    shop: (id, intro, stock) => shop(id, intro, stock),
    craft: (kind, where) => arms.craft.show(kind, where, 0),
    rest: () => {
      time.skipTo(7);
      player.hp = player.maxHp;
      player.mana = player.maxMana;
      player.stamina = player.maxStamina;
      save();
      hud.toast('You sleep by the Tin Lantern\'s chimney, warm through. It is seven in the morning.');
    },
  });
  for (const s of mtn.mountains.settlements) npcs.addSettlement(s);
  for (const rec of mtn.mountains.records) npcs.add(rec);
  realm.overworldInteractables.push(...mtn.mountains.interactables);
  stylizedNature.clearings.push(...mtn.mountains.clearings);
  for (const [id, opts] of mtn.services) {
    const prev = folkServices.get(id);
    folkServices.set(id, (show, back) => [...opts(show, back), ...(prev?.(show, back) ?? [])]);
  }
  {
    const gm = folkServices.get('guildmaster');
    folkServices.set('guildmaster', (show, back) => [
      ...(quests.wants('expedition-vouched') ? [{ label: 'Will the Guild vouch for me? Bruni Stonevein\'s expedition.', run: () => { quests.signal('expedition-vouched'); show('Stonevein? She\'s the best there is. Yes: here, the Guild\'s seal. Don\'t make us regret it.', [{ label: 'Thank you.', run: () => dialogue.close() }]); } }] : []),
      ...(gm?.(show, back) ?? []),
    ]);
  }
  { const absent = npcs.absent; npcs.absent = (id) => mtn.absent(id) ?? absent?.(id) ?? false; }
  const landscape = new Landscape({ scene: r.scene, flags: worldFlags, toast: text => hud.toast(text), save: () => save() });
  worldFlags['terrain:revision'] = TERRAIN_REVISION;
  realm.overworldInteractables.push(...landscape.interactables);
  stylizedNature.clearings.push(...landscape.clearings);
  const warmLandscape = player.onTeleport;
  player.onTeleport = p => { warmLandscape?.(p); if (realm.mode === 'overworld' && !realm.interior) landscape.warm(p); };
  // The Verdant Woods: persistent quests and people, streamed forest districts and canopy.
  const elves = new ElvenForest({
    scene: r.scene, mats: world.mats, fx, player, quests, realm, flags: worldFlags,
    day: () => time.day, hour: () => time.hour,
    toast: text => hud.toast(text), card: (name, text) => hud.regionCard(name, text, true, regionArt('verdantElves')),
    give: (id, n) => giveItem(id, n), save: () => save(),
    close: () => dialogue.close(), talk: (name, title, text, opts) => dialogue.show(name, title, text, opts),
    bossBar: (target, name) => hud.bossBar(target, name), openRoad: () => roads.open('forest'),
    rest: hour => {
      time.skipTo(hour); player.hp = player.maxHp; player.mana = player.maxMana;
      player.stamina = player.maxStamina; player.restoreArmour(); save();
      hud.toast(hour === 20 ? 'You wait beside the lantern until moonrise.' : 'You rest beneath the boughs until morning.');
    },
    craft: (kind, name) => arms.craft.show(kind, name, 0),
    trade: name => town.showShop(name, 'Verdant Forest', 'Only fallen heartwood; only freely given light.',
      [['elfTrailRation', 32], ['elfMoonDraught', 85], ['elfIronbark', 75], ['elfHeartwood', 90], ['elfSilverboughBow', 520], ['healthPotion', 35]],
      { wants: [['elfSpiritAmber', 65], ['elfMoonblossom', 30], ['elfHeartwood', 35]], buyRate: { default: 0.4 } }),
  });
  { const previous = player.onTeleport; player.onTeleport = p => { previous?.(p); if (realm.mode === 'overworld' && !realm.interior) elves.warm(); }; }
  for (const settlement of elves.settlements) npcs.addSettlement(settlement);
  for (const record of elves.records) npcs.add(record);
  realm.overworldInteractables.push(...elves.interactables);
  stylizedNature.clearings.push(...elves.clearings);
  for (const [id, options] of elves.services()) {
    const previous = folkServices.get(id);
    folkServices.set(id, (show, back) => [...options(t => show(t, [{ label: 'Go on.', run: back }]), back), ...(previous?.(show, back) ?? [])]);
  }
  for (const id of ['elf-faelan', 'elf-thessaly', 'elf-sylwen', 'elf-hermit']) {
    const previous = folkServices.get(id);
    folkServices.set(id, (show, back) => [
      ...(previous?.(show, back) ?? []),
      ...(id !== 'elf-hermit' || quests.isDone('elf-song') ? mentorOptions(player.paths, { id }, t => show(t, [{ label: 'Go on.', run: back }]), m => hud.toast(m), trials) : [
        { label: 'Teach me the Living Green.', run: () => show('Restore the First Song at the root harps, then return. Lirael keeps its quest; leaf, rain, starlight is its order.', [{ label: 'Go on.', run: back }]) },
      ]),
    ]);
  }
  { const absent = npcs.absent; npcs.absent = id => elves.absent(id) ?? absent?.(id) ?? false; }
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
      player.stamina = player.maxStamina; player.restoreArmour();
      save(); hud.toast('You rest at the island shelter until morning.');
    },
  });
  for (const settlement of archipelagos.settlements) npcs.addSettlement(settlement);
  for (const record of archipelagos.records) npcs.add(record);
  realm.overworldInteractables.push(...archipelagos.interactables);
  stylizedNature.clearings.push(...archipelagos.clearings);
  for (const [id, options] of archipelagos.services()) {
    const previous = folkServices.get(id);
    folkServices.set(id, (show, back) => [...options(show, back), ...(previous?.(show, back) ?? [])]);
  }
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
  // ---- Ghagrabba: its street life, The Outcast Sands, the side quests and the scrap towns ----
  const ghDeps: GhagrabbaDeps = {
    scene: r.scene, camera: r.camera, fx, player, quests, npcs, time, desert, flags: worldFlags,
    mode: () => realm.mode,
    toast: (m) => hud.toast(m),
    card: (title, sub) => hud.regionCard(title, sub, true),
    bossBar: (t, name) => hud.bossBar(t, name),
    talk: (who, title, text, opts) => dialogue.show(who, title, text, opts),
    close: () => dialogue.close(),
    give: (id, n) => giveItem(id, n),
    take: (id, n) => takeItem(id, n),
    count: (id) => countItem(id),
    save: () => save(),
    shop: (who, title, intro, stock) => town.showShop(who, title, intro, stock),
  };
  const ghLife = new GhagrabbaLife(ghDeps);
  const outcast = new OutcastSands(ghDeps, ghLife);
  const ghSide = new GhagrabbaSideHooks(ghDeps, ghLife);
  const scrapTowns = new ScrapTowns(ghDeps);
  quests.add(...GHAGRABBA_SIDE_QUESTS);
  chainOutcast(quests, worldFlags, (ending) => hud.regionCard(ending === 'sand' ? 'The Wells Are Open' : 'Sword of the Sun Throne', ending === 'sand' ? 'Ghagrabba belongs to everyone now' : 'The sand is quiet', true));
  realm.overworldInteractables.push(...ghLife.interactables, ...outcast.interactables, ...ghSide.interactables, ...scrapTowns.interactables);
  for (const [id, svc] of [...ghLife.services, ...scrapTowns.services]) {
    const prev = folkServices.get(id);
    folkServices.set(id, (show, back) => [...(prev?.(show, back) ?? []), ...svc(show, back)]);
  }
  hideHooks.push((h) => { ghLife.setVisible(!h); outcast.setVisible(!h); ghSide.setVisible(!h); scrapTowns.setVisible(!h); });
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
  // Wenna's own services, and every apothecary's alchemy table, herbal supplies and quest hand-ins.
  for (const [id, opts] of herbFolk.services) folkServices.set(id, (show, back) => [...opts(show, back), ...herbalism.serviceOptions(id, show, back)]);
  for (const id of ['quill', 'capAlchemist', 'gh-apoth']) {
    const prev = folkServices.get(id);
    folkServices.set(id, (show, back) => [...(prev?.(show, back) ?? []), ...herbalism.serviceOptions(id, show, back)]);
  }
  // Every other mentor out in the world teaches their classes too (the roster's mentors among them).
  {
    const already = new Set(['bruni', 'archmage', 'aldous', 'ilse', 'wenna']);
    const ids = new Set(DISCIPLINES.filter((d) => d.mentorNpc && !already.has(d.mentorNpc)).map((d) => d.mentorNpc!));
    for (const id of ids) {
      const prev = folkServices.get(id);
      folkServices.set(id, (show, back) => [...(prev?.(show, back) ?? []), ...mentorOptions(player.paths, { id }, (t) => show(t, [{ label: 'Go on.', run: back }]), (m) => hud.toast(m), trials)]);
    }
  }
  // ---- The main story: the Fifth Summon (src/story) ----
  const main = setupMainStory({
    scene: r.scene, camera: r.camera, cam, input, dialogue, player, fx, bolts: encounters.bolts, quests, flags: worldFlags,
    toast: (m) => hud.toast(m), card: (t, sub) => hud.regionCard(t, sub, true), bossBar: (t, name) => hud.bossBar(t, name),
    save: () => save(), give: (id, n) => giveItem(id, n), count: countItem, take: takeItem,
    restoreInput: () => {
      input.uiMode = dialogue.open || inv.open || skills.open || mapUI.open || shopUI.open || questUI.open || repPanel.open;
      if (!input.uiMode && started) input.requestLock();
    },
    teleport: (to) => {
      if (player.mounted) horses.dismount();
      player.teleport(to);
      cam.snapTo(to);
    },
    outdoors: () => realm.mode === 'overworld' && !realm.interior,
    test: TEST_MODE, shake: (n) => cam.shake(n),
    time, raids, rep: social.rep,
    stoneSites: () => sites.of('stone').map((st) => ({ id: st.id, x: st.x, z: st.z, n: st.n, read: !!sites.state[st.id]?.done })),
    gravewoodCleared: () => gravewood.cleared,
    gravewoodPedestal: () => gravewood.pedestalBase,
    elinRead: () => !!(sites.state.championCamp2 as { k?: { read?: boolean } } | undefined)?.k?.read,
    hollowCleared: () => !!realm.progress.kit?.hollowRidge?.boss,
    rustKnightDown: () => (bosses.state.rustKnight?.kills ?? 0) > 0,
    ready: () => started,
    buff: (id, label, sec, m) => arms.runtime.buffs.set(id, { id, label, left: sec, m }),
    saved: saveData?.world?.story,
  });
  const story = main.story;
  storyRef = story;
  // ---- The Dark beyond the Gravewood's wheel: the same land, rotted; no people, no village ----
  const darkRealm = new DarkRealm({
    scene: r.scene, fx,
    treesNear: (x, z, rr) => stylizedNature.treesNear(x, z, rr),
    say: (line) => hud.toast(line),
    hide: (h) => {
      valley.group.visible = !h;
      npcs.setVisible(!h);
      fauna.setVisible(!h);
      horses?.setVisible(!h);
      roadLife.setVisible(!h);
      caravans?.setVisible(!h);
      encounters?.setVisible(!h);
      riverLife?.setVisible(!h);
      foraging?.setVisible(!h);
      arms.gathering.setVisible(!h);
      herbFolk.setVisible(!h);
      flowers.mesh.visible = !h;
      foliage?.setVisible(!h);
      stylizedNature.setVisible(!h && stylizedNature.loaded);
      town.setVisible(!h);
    },
  });
  darkJourney = new DarkJourney({
    r, player, cam, realm, fx, flags: worldFlags, network: story.wheel, dialogue,
    toast: text => hud.toast(text), save: () => save(),
    blocked: () => !!(story.director.active || story.darkness > .1 || gravewood.trapped || sailing.aboard),
    menuOpen: () => input.uiMode,
    wildWheels: () => sites.of('stone').map(s => ({ id: 'stone:' + s.id, name: `Sunwheel Stone ${s.n + 1}`, kind: 'stone', pos: new THREE.Vector3(s.x, heightAt(s.x, s.z), s.z) })),
    prepareLiving: at => { terrain.warm(at); landscape.warm(at); terrainDressing.warm(at); archipelagos.warm(at); elves.warm(at); },
    worldDeps: {
      treesNear: (x, z, rr) => stylizedNature.treesNear(x, z, rr),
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
    landVisible: (on) => { terrain.group.visible = on; ocean.setVisible(on); river.mesh.visible = on; },
    wardlight: (x, z) => lanterns.litNear(x, z, 7),
    keepVisible: () => [player.char.root, r.sky?.mesh, fx.drops.mesh],
    mapMode: open => {
      input.releaseAll();
      input.uiMode = open || inv.open || skills.open || dialogue.open || mapUI.open || worldMap.open;
      if (open) input.exitLock(); else if (!input.uiMode) input.requestLock();
    },
  });
  stylizedNature.clearings.push(...darkJourney.clearings);
  // ---- Lessons: a mentor teaching you plays a scene and walks you through it step by step ----
  const lessons = new Lessons({
    player, dialogue, flags: worldFlags,
    scene: (name, script) => story.play(name, script),
    toast: (m) => hud.toast(m),
    give: giveItem,
    count: countItem,
    mentor: (id) => {
      const spec = NPCS.find((n) => n.id === id);
      const d = Object.values(DISC).find((x) => x.mentorNpc === id);
      const pos = serviceNpc(id)?.pos ?? npcs.find(id)?.pos ?? roadLife.npcPos(id) ?? (spec ? new THREE.Vector3(spec.pos[0], 0, spec.pos[1]) : null);
      return { name: spec?.name ?? d?.mentor.split(',')[0] ?? 'Your teacher', title: spec?.title ?? 'Mentor', pos: pos?.clone() ?? null };
    },
    teach: (id) => void player.paths.teach(id),
    learned: (id) => player.paths.learned(id),
    skillsOpen: () => skills.open,
    openSkills: (id) => skills.show(id),
    invOpen: () => inv.open,
    craftOpen: (st) => arms.craft.open && arms.craft.stationKind === st,
    openCraft: (st, where) => arms.craft.show(st as StationKind, where, 0),
    brewOpen: () => herbalism.isOpen,
    openBrew: (where) => herbalism.openStation(where),
    toYard: () => yard.lessonRing(),
    spar: (moves, postureMax) => yard.lessonSpar(moves, postureMax),
    partner: () => yard.lessonPartner,
    boundaryUp: () => skillRt.cc.domainR > 0,
    save: () => save(),
    busy: () => !!story.director.active,
    menuOpen: () => arms.craft.open || herbalism.isOpen || inv.open || skills.open,
  });
  lessonBeat.fn = () => lessons.beat();
  // (Tests learn at once, without the lesson; they can still start one by hand.)
  lessonHook.start = (d, wait) => (TEST_MODE ? false : lessons.request(d, wait));
  lessonHook.has = (id) => lessons.has(id);
  realm.overworldInteractables.push(...main.interactables);
  // ---- The Lost Lanterns (world/lostLanterns.ts): relit across the world and the Dark; told of at the Temple ----
  const lanternFestival = { on: () => false };
  const lanterns = new LostLanterns({
    scene: r.scene, fx, flags: worldFlags,
    toast: (m) => hud.toast(m),
    card: (t, sub) => hud.regionCard(t, sub, true),
    inDark: () => realm.mode === 'dark' || (realm.mode === 'overworld' && story.darkness > 0.5),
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
    const lanternTalk = (who: string) => (show: FolkShow, back: () => void) => {
      const opts: { label: string; run: () => void }[] = [];
      const untold = lanterns.untold;
      if (untold > 0) opts.push({
        label: `Tell of the lanterns you've relit (${untold}).`,
        run: () => {
          const r = lanterns.tell();
          const b = r.blessed;
          const gift = b ? ` The Dawn's blessing on you${b > 1 ? `, ${b} times over` : ''}: +${BLESS.hp * b} health, +${BLESS.mana * b} mana, +${BLESS.stamina * b} stamina.` : ` Bring word of ${TELL_STEP - (lanterns.told % TELL_STEP)} more and the Dawn will bless you for them.`;
          show(`${who === 'aldous' ? '"' : '"Child of the Dawn. '}${r.told} more lanterns burning again. I can feel the difference in the dark, you know. Every one.${gift}${r.titleUp ? ` They will call you ${r.title} now.` : ''}"`, [{ label: 'Thank you.', run: back }]);
        },
      });
      opts.push({
        label: 'What are the Lost Lanterns?',
        run: () => show(`"Before the Fall the keepers of the Dawn hung a lantern on every road and over every door. When the Dark came, they went out, and the wind and the years scattered them. They're still out there: by the roads, in the old ruins, up on the stone stacks, out on the islands. Some are in the Dark itself, if you can believe it. Relight them, and tell me when you do. Every ten, the Dawn gives something back. ${lanterns.litCount()} of ${lanterns.spots.length} burn again so far. Listen for them: an unlit lantern hums a little, like glass in the wind."`, [{ label: 'I\'ll look for them.', run: back }]),
      });
      return opts;
    };
    for (const id of ['aldous', 'priestess']) {
      const prev = folkServices.get(id), mine = lanternTalk(id);
      folkServices.set(id, (show, back) => [...(prev?.(show, back) ?? []), ...mine(show, back)]);
    }
  }
  questUI.storyRecap = () => story.state.recap();
  questUI.giverName = (id) => serviceNpc(id)?.spec.name ?? npcs.find(id)?.rec.name;
  repPanel.codex = () => story.state.codex();
  repPanel.onName = (id, power) => story.state.nameAs(id, power as never);
  const traversalView = new TraversalView(r.scene, player, r.camera, input);
  const terrainDressing = new TerrainDressing(r.scene, (x, z, radius) => stylizedNature.canPlace(x, z, radius));
  {
    const previous = player.onTeleport;
    player.onTeleport = p => {
      previous?.(p);
      if (realm.mode === 'overworld' && !realm.interior) terrainDressing.warm(p);
    };
  }
  hideHooks.push(hidden => terrainDressing.setVisible(!hidden));
  fieldLife = new FrontierLife({
    scene:r.scene,mats:world.mats,player,fx,flags:worldFlags,avoid:stylizedNature.clearings,
    save:()=>save(),toast:text=>hud.toast(text),talk:(name,title,text,options)=>dialogue.show(name,title,text,options),close:()=>dialogue.close(),
    give:(id,n)=>giveItem(id,n),has:(id,n)=>countItem(id)>=n,take:(id,n)=>{if(countItem(id)<n)return false;takeItem(id,n);return true;},
    gold:()=>player.prog.gold,addGold:n=>player.prog.addGold(n),xp:n=>player.prog.addXp(n),ink:(x,z,radius)=>discovery.inkAround(x,z,radius),
    rumor:(id,x,z,text)=>{if(!discovery.marks.some(m=>m.rumour==='field:'+id))discovery.addMark({kind:'rumour',x:x+35,z:z-25,r:100,rumour:'field:'+id,text,glyph:'camp',color:'#876c45'});},
  });
  realm.overworldInteractables.push(...fieldLife.interactables);
  stylizedNature.clearings.push(...fieldLife.clearings);
  questUI.fieldNotes=()=>fieldLife?.notes()??[];
  const baseSiteMarks = worldMap.siteMarkers;
  // The hidden teachers (paths/roster): one for each hidden class; a gateway shows you where.
  const teachers = buildHiddenTeachers(r.scene, worldFlags);
  for (const s of teachers.settlements) npcs.addSettlement(s);
  for (const rec of teachers.records) npcs.add(rec);
  hideHooks.push((h) => teachers.setVisible(!h));
  events.on('gatewayOpened', ({ id }) => {
    const where = teachers.reveal(id);
    if (!where) return;
    hud.regionCard('A Gateway Opens', where, true);
    hud.toast(where);
    save();
  });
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
    shop: (name, title, intro, stock) => town.showShop(name, title, intro, stock),
    bout: (spec, ring, onWin, onLose) => {
      if (player.mounted) horses.dismount();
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
    blackMarket: portV(PORT_SPOTS.thievesDoor.x - 2.5, PORT_SPOTS.thievesDoor.z - 3),
    harbourWeek: portV(PORT_SPOTS.fishMarket.x - 6, PORT_SPOTS.fishMarket.z - 5),
    tourney: portV(CAPITAL_SPOTS.lists.x + 12, CAPITAL_SPOTS.lists.z),
    dawnVigil: portV(CHAPEL.x + 2.5, CHAPEL.z - 12),
    lists: listsAt.clone(),
  });
  for (const s of festivals.settlements) npcs.addSettlement(s);
  for (const rec of festivals.records) npcs.add(rec);
  {
    const prevAbsent = npcs.absent;
    npcs.absent = (id) => festivals.absent(id) ?? prevAbsent?.(id) ?? false;
    for (const [id, svc] of festivals.services) {
      const prev = folkServices.get(id);
      folkServices.set(id, (show, back) => [...(prev?.(show, back) ?? []), ...svc(show, back)]);
    }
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
  worldMap.siteMarkers = () => [...baseSiteMarks(), ...landscape.markers(), ...elves.markers(), ...archipelagos.markers(), ...story.wheel.markers(), ...teachers.markers(), ...festivals.markers(), ...lanternHints(), ...fieldLife?.markers()??[]];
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
      const at = story.wheel.respawn;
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
  // Rook hands it over in "Lights on the Hill" (talking to him moves mq-crypt past its first stage);
  // a save already past that gets it on load.
  let bestiaryT = 0;
  const bestiaryTick = (dt: number) => {
    bestiaryUI.update(dt);
    if (bestiary.unlocked || (bestiaryT += dt) < 0.5) return;
    bestiaryT = 0;
    const st = quests.state['mq-crypt'];
    if (st && (st.status === 'done' || st.stage >= 1) && bestiary.unlock()) {
      hud.toast('Rook gave you the Wardens\' Bestiary. Press L to read it.');
      save();
    }
  };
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
  ROSTER_HOOKS.signal = (id) => quests.signal(id);
  ROSTER_HOOKS.toast = (m) => hud.toast(m);
  ROSTER_HOOKS.origin = () => player.prog.origin;
  // The Ascension ceremony: light rises around you, and the new path is named.
  ascendHook.ceremony = (d, a) => {
    const st = styleOfColor(d.color);
    hud.regionCard(`${d.name}: ${a.name}`, a.flavour, true);
    skillRt.vfx.pillar(player.pos.clone(), st, 1.4, 12);
    skillRt.vfx.nova(player.pos.clone(), st, 6);
    skillRt.vfx.spiral(player.pos.clone(), st, 3.2, 1.2, 40);
    save();
  };
  // The Golden Expanse wears you down: heat, thirst, the sandstorm.
  gearRt.exposure = new Exposure({
    player, arms: arms.runtime, toast: (m) => hud.toast(m), region: hereRegion, hour: () => time.hour,
    sheltered: () => realm.mode !== 'overworld' || !!realm.interior,
    snow: () => weather.p.snow * Math.max(0.35, weather.p.wind),
    warmSpot: () => mtn.mountains.warmAt(player.pos.x, player.pos.z),
    warmBlood: () => /dwarf|dragon/i.test(String(player.prog.origin ?? '')),
    inTown: () => npcs.npcs.some((n: { pos: THREE.Vector3 }) => n.pos.distanceTo(player.pos) < 30),
    storm: () => desert?.storm ?? 0, fx: () => gearRt.fx, flags: worldFlags,
  });
  // The Crown Guard fights better beside friends: the guards and the Watch close by.
  const friendly = /guard|watch|captain|soldier|knight|brannoc|crew/i;
  gearRt.friendsNear = (radius) => npcs.npcs.filter((n: { pos: THREE.Vector3; rec: { job: string } }) => friendly.test(n.rec.job) && n.pos.distanceTo(player.pos) < radius).length;
  // Shops of every kind carry the catalog's stock for their region and faction.
  const baseShop = town.showShop.bind(town);
  town.showShop = (who, title, intro, stock, extra = {}) => baseShop(who, title, intro, catalogSources.stockFor(who, title, intro, stock), extra);
  // One-use items, after the arms runtime's buffs and the recipe books.
  const prevConsume = player.onConsume;
  player.onConsume = (def) => {
    prevConsume?.(def);
    gearRt.consume(def);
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
  // Restore quests only now: every quest (Elder Glen, the road, the port) is registered
  // and the world their stage hooks touch (flags, NPCs, spawners) exists.
  migrateMainQuest(saveData?.world?.quests, !!saveData?.world?.story);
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
      vegetationTiles: () => stylizedNature.tileCount,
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
    writeSave(player, realm.seed, realm.maps, realm.progress, town.guild.toJSON(), { discovery: discovery.toJSON(), flags: worldFlags, story: story.save(), social: social.save(), requests: requests.save(), pos, time: time.toJSON(), weather: weather.toJSON(), quests: quests.toJSON(), herbalism: herbalism.toJSON(), farm: farmLife.toJSON(), landmarks: landmarks.toJSON(), forage: foraging.toJSON(), wilds: population.toJSON(), raids: raids.toJSON(), bosses: bosses.toJSON(), sites: sites.toJSON(), horses: horses.toJSON(), fishing: fishing.toJSON(), sailing: sailing.toJSON(), arms: arms.toJSON() }, realm.mineProgress);
  };
  if (saveData) town.guild.fromJSON(saveData.guild);
  hud.guildRank = town.guild.guildRank;
  // Guild contracts show in the quest log (tracker, journal, map, waypoint).
  const guildContracts = linkGuildContracts(town.guild, quests);
  guildContracts.restore();
  sailing.restoreVoyage();
  realm.onSave = save;
  microDiscoveries.onSave = save;
  // A new game starts the story (after save exists: starting a quest autosaves).
  if (RESIDENTS_ENABLED && !SANDBOX_MODE) mainQuest.begin();
  town.guild.onSave = save;
  town.guild.onToggle = (open) => {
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
  inv.onQuickDrop = (slot, uid) => hud.onSlotDrop?.('items', slot, uid);
  let started = TEST_MODE || SANDBOX_MODE;
  let rewardsFrom = Infinity; // reward moments start a little after the game does (nothing from the starting kit or a loaded save)
  // Paused only when the player releases the mouse with Esc; the pause
  // overlay is always visible while paused, so the game never freezes silently.
  let pausedByUser = false;
  let hadLock = false;
  const music = new Music();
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
      if (player.mounted) horses.dismount();
      player.teleport(at);
      player.yaw = -Math.PI / 2; // facing the gate (west)
      cam.yaw = -Math.PI / 2;
      cam.snapTo(at);
      hud.toast('Ghagrabba, the east gate');
    }
    arrived = true;
    music.start();
    ambience.start();
    pausedByUser = false;
    input.fallbackLook = true;
    input.requestLock();
  }, player.prog.origin, music, {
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
  overlays.addPauseAction(SANDBOX_MODE ? 'Sandbox controls' : 'Enter Sandbox', () => {
    if (SANDBOX_MODE) sandbox?.openControls();
    else {
      save();
      travelToSandbox(true);
    }
  });
  if (SANDBOX_MODE)
    overlays.addPauseAction('Save Sandbox & return to adventure', () => {
      save();
      travelToSandbox(false);
    });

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
    // Graphics quality: low, medium, high (it applies on a reload; the game is saved first).
    const gq = document.createElement('button');
    const NAMES: Record<string, string> = { low: 'Low', balanced: 'Balanced', medium: 'Medium', high: 'High' };
    gq.textContent = `Graphics: ${NAMES[quality]}`;
    gq.title = 'Balanced looks good and stays smooth; Low is smoothest. Changing it saves and reloads the game.';
    gq.addEventListener('click', (e) => {
      e.stopPropagation();
      const order = ['low', 'balanced', 'medium', 'high'];
      const next = order[(order.indexOf(quality) + 1) % order.length];
      try {
        localStorage.setItem('quality', next);
      } catch { /* (no storage) */ }
      if (started && !TEST_MODE) save();
      location.reload();
    });
    row?.appendChild(gq);
  }
  // ---- Origins (feat/origins): a new game opens the character creator ----
  const creator = new CharacterCreator(origins);
  overlays.creator = (begin) => creator.show(begin);
  hud.onSlotDrop = (mode, slot, ref) => {
    const eq = player.equip;
    const uid = typeof ref === 'number' ? ref : 0;
    const it = typeof ref === 'number' ? eq.get(ref) : undefined;
    if (typeof ref === 'number' && !it) return;
    // Quick items take consumables; the moveset takes spells and learned martial moves.
    if (mode === 'items' && typeof ref === 'number' && it?.def.kind === 'consumable' && slot < eq.quick.length) {
      eq.quick = eq.quick.map((u) => (u === uid ? null : u));
      eq.quick[slot] = uid;
    } else if (mode === 'moves' && typeof ref === 'number' && it?.def.kind === 'spell') {
      eq.moves = eq.moves.map((u) => (u === ref ? null : u));
      eq.moves[slot] = ref;
    } else if (mode === 'moves' && typeof ref === 'string' && ref.startsWith('skill:')) {
      eq.moves = eq.moves.map((u) => (u === ref ? null : u));
      eq.moves[slot] = ref;
    } else hud.toast(mode === 'items' ? 'Quick slots take potions and other usables' : 'The moveset takes spells and learned martial moves');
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
      { label: 'Music', value: () => (music.muted ? 'Off' : 'On'), next: () => (music.setMuted(!music.muted), music.muted ? 'Off' : 'On') },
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
  // The title screen (ui/titleScreen.ts): the first thing you see. The old start card stays as the pause screen.
  if (!TEST_MODE && !SANDBOX_MODE && !RETURNING_FROM_SANDBOX) {
    overlays.start.classList.add('hidden');
    const settings = menuSettings(!!saveData);
    createTitleScreen({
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
    if (hud.mode === 'items') {
      const it = eq.get(eq.quick[i]);
      if (!it) return;
      hud.pulseSlot(i);
      if (it.def.kind === 'consumable') player.useConsumable(it.uid);
      hud.markHotbarDirty();
    } else {
      const ref = eq.moves[i];
      if (typeof ref === 'string') {
        if (techniques.request(ref)) hud.pulseSlot(i);
        return;
      }
      if (ref == null) return;
      const it = eq.get(ref);
      if (!it) return;
      hud.pulseSlot(i);
      player.useMove(ref);
      hud.markHotbarDirty();
    }
  };

  const techniqueLibrary = new TechniqueLibrary(techniques,
    () => started && !input.uiMode && !pausedByUser && !paused && !player.adventure.busy && !player.adventure.gliding && overlays.help.classList.contains('hidden') && !filmPlaying() && !rewardPlaying() && !player.dead && !player.vehicle && !player.swimming && !sailing.atHelm,
    open => {
      input.uiMode = open || dialogue.open || inv.open || skills.open || mapUI.open || worldMap.open || shopUI.open || questUI.open || repPanel.open || herbalism.isOpen;
      if (open) input.exitLock();
      else if (!input.uiMode) input.requestLock();
    }, save, (index, ref) => {
      if (ref.startsWith('spell:')) {
        const it = player.equip.items.find(i => i.def.id === ref.slice(6));
        if (it) hud.onSlotDrop?.('moves', index, it.uid);
      } else hud.onSlotDrop?.('moves', index, ref);
      hud.toast(`Pinned to favorite ${index + 1} · Tab switches the bar`);
      save();
    });

  // The reward moment: a new weapon, good armour, a key item or a new discipline gets its own little scene.
  const rewardUI = new RewardUI();
  rewardUI.blocked = () => filmPlaying() || !!story.director.active || player.hp <= 0;
  rewardUI.onOpen = () => {
    input.uiMode = true;
    input.exitLock();
  };
  rewardUI.onClose = () => {
    input.uiMode = dialogue.open || inv.open || skills.open || mapUI.open || shopUI.open || questUI.open || repPanel.open;
    if (!input.uiMode) input.requestLock();
  };
  const firstLine = (t: string) => (t.match(/^[^.!?]*[.!?]/)?.[0] ?? t).trim();
  player.equip.onGain = (inst) => {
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
    if (TEST_MODE || SANDBOX_MODE || filmPlaying() || story.director.active) return;
    const id = bossFilmFor(name);
    if (!id || filmSeen(id)) return;
    input.uiMode = true;
    input.exitLock();
    void playFilm(id).done.then(() => {
      input.uiMode = dialogue.open || inv.open || skills.open || mapUI.open || shopUI.open || questUI.open || repPanel.open;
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
    story.playerFell(); // a story fight you fell in waits for you to come back
    setTimeout(async () => {
      // Dying in the Sanctum Below puts you back up the stair.
      if (realm.interior?.kind === 'sanctum') await realm.leaveInterior();
      // Dying in the Gravewood's trap wakes you at its gate.
      const at = gravewood.respawnPoint ?? (realm.mode === 'overworld' && !realm.interior ? story.wheel.respawn : null) ?? realm.respawnPoint;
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
  let simSteps = 0;
  player.onHitStop = (s) => (hitStop = Math.max(hitStop, s));
  // Combat rework: time slows for a moment on a perfect parry, a perfect dodge or a finisher.
  let slowT = 0, slowScale = 1;
  events.on('slowMo', ({ scale, sec }) => {
    if (TEST_MODE) return; // tests measure the world in real seconds
    slowScale = slowT > 0 ? Math.min(slowScale, scale) : scale;
    slowT = Math.max(slowT, sec);
  });

  // ---- Creative mode (F8): fly in first person, set the time and the weather (ui/creative.ts) ----
  let creativeWasInvulnerable = false;
  const creative = new CreativeMode({
    camera: r.camera,
    canvas: r.renderer.domElement,
    time,
    weather,
    playerPos: () => player.pos,
    land: (at) => {
      terrain.warm(at);
      landscape.warm(at);
      terrainDressing.warm(at);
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
    canOpen: () => realm.mode === 'overworld' && !realm.interior && !realm.busy && !sailing.aboard && !story.director.active && !player.dead,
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
  const MAX_FRAME_MS = CATCH_UP ? 8000 : 100;
  const MAX_STEPS = CATCH_UP ? 480 : 5;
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
      if (!bestiary.unlocked) hud.toast('You have no bestiary yet. The Glen Wardens keep one.');
      else if (bestiaryUI.open) bestiaryUI.toggle(false);
      else book.show('bestiary');
    }
    if (input.wasPressed('help')) overlays.toggleHelp();
    if (input.wasPressed('toggleBar') && !sailing.atHelm && !player.swimming) hud.setMode(hud.mode === 'items' ? 'moves' : 'items');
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
    combat.tick(STEP); // posture, poise and wind-ups of everything that fights (combat/core.ts)
    mtn.update(STEP, realm.mode === 'overworld' && !realm.interior); // the White Mountains, and the Iron Kettle's passage
    landscape.update(STEP, streamPos(), realm.mode === 'overworld' && !realm.interior);
    terrainDressing.update(STEP, streamPos(), realm.mode === 'overworld' && !realm.interior);
    archipelagos.update(STEP, realm.mode === 'overworld' && !realm.interior);
    elves.update(STEP, realm.mode === 'overworld' && !realm.interior);
    fieldLife?.update(STEP, realm.mode === 'overworld' && !realm.interior && story.darkness < .5);
    stepImpacts(STEP); // knocked foes meeting walls, fences, braziers, water; rolling barrels (combat/impacts.ts)
    if (!player.dead) scanThreats(STEP, player.pos, cam.forward()); // the warning flash for blows from behind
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
      if (RESIDENTS_ENABLED) raids.update(STEP, player, time.hour, time.day);
      if (RESIDENTS_ENABLED) raids.tail(STEP, player);
      bosses.update(STEP, player, time.hour, time.day);
      sites.update(STEP, player);
      npcs.raidOn = raids.hidingSettlement;
      frontier.update(STEP);
      encounters.update(STEP, time.hour, weather.p.rain);
      if (RESIDENTS_ENABLED) main.step(STEP);
      // (Indoors the overworld is hidden anyway: leave it be until you're back out.)
      if (realm.mode === 'overworld' && !realm.interior) darkRealm.update(STEP, story.darkness, player);
      lanterns.update(STEP, player.pos, player.center, realm.mode === 'overworld' && !realm.interior && !player.dead);
      carto.update(STEP, player.pos, realm.mode === 'overworld' && !realm.interior && !player.dead);
      if (RESIDENTS_ENABLED) festivals.update(STEP);
      crownRoad.update(STEP, player, time.state.night);
      orcCamps.update(STEP, player, time.state.night);
      if (RESIDENTS_ENABLED) roadLife.step(STEP, player);
      duel.update(STEP);
      yard.update(STEP);
      yard.lessonUpdate(STEP);
      lessons.update(STEP);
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
    hud.prompt(!player.adventure.busy && best ? best.label() : null);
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
    hud.setMode('moves');
    if (!TEST_MODE) sandbox.openControls();
  }
  if (RETURNING_FROM_SANDBOX && saveData) overlays.start.click();

  const perf = { sim: 0, render: 0, frame: 0 };
  let wasInGhagrabba = false;
  const frame = (now: number) => {
    // Ask for the next frame first: an exception in one system is reported but
    // does not stop the game loop.
    requestAnimationFrame(frame);
    // Tests park an idle game (it would otherwise keep rendering in the background).
    if (asleep) {
      last = now;
      return;
    }
    const t0 = performance.now();
    // rAF timestamps can precede `last` after a long stall (shader compiles), so
    // clamp at 0 as well as capping big gaps.
    const dtMs = Math.max(0, Math.min(MAX_FRAME_MS, now - last));
    last = now;
    const dt = dtMs / 1000;
    music.setZone(realm.mode === 'dungeon' || realm.mode === 'dark' || gravewood.trapped ? 'crypt' : 'village');
    music.update(dt);
    // Pause the world while the title/pause overlay is up (never in tests).
    const overlayUp = (!TEST_MODE || SANDBOX_MODE) && (!started || pausedByUser);
    // Hit-stop is a brief slow-motion rather than a hard freeze.
    techniqueLibrary.update(dt);
    traversalView.update(dt, realm.mode === 'overworld' || realm.mode === 'dark' || realm.interior?.kind === 'sandbox');
    const timeScale = (hitStop > 0 ? 0.1 : slowT > 0 ? slowScale : 1) * (sandbox?.settings.speed ?? 1) * techniqueLibrary.timeScale;
    hitStop = Math.max(0, hitStop - dt);
    slowT = Math.max(0, slowT - dt);
    const simDt = dt * timeScale;
    acc += simDt;
    let steps = 0;
    if (paused || overlayUp || mapUI.open || worldMap.open || darkJourney?.view.open || (darkJourney?.active && !darkReady) || story.director.holdWorld || filmPlaying() || rewardPlaying()) acc = 0;
    while (acc >= STEP && steps < MAX_STEPS) {
      acc -= STEP;
      steps++;
      simStep();
    }
    if (steps >= MAX_STEPS) acc = 0;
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
    threatWarn.update(dt);
    combatDebug.update();
    telegraphs.enabled = sandbox?.settings.footprints ?? false;
    telegraphs.update();
    sandbox?.present(alpha, paused ? 0 : simDt);
    sandbox?.frame();
    trail.update(dt);
    updateSnare(player);
    r.camera.getWorldDirection(player.aimDir);
    if (realm.mode === 'overworld') ground.update(r.camera.position);
    grass.update(dt, r.camera.position, creative.active ? creative.focus : renderPos);
    ambient.update(dt, r.camera.position, now / 1000);
    // Sea simulation advances on the fixed step; rendering reads the same clock.
    ocean.update(dt, r.camera.position);
    // Time of day and weather drive the sky, light, water, grass and sound.
    const worldRunning = !SANDBOX_MODE && !darkJourney?.active && !(paused || overlayUp || mapUI.open || worldMap.open || questUI.open);
    if (worldRunning) time.update(dt);
    const here = realm.mode === 'dungeon' ? 'cresha' : realm.interior ? regionAt(realm.interior.door.pos.x, realm.interior.door.pos.z) : regionAt(player.pos.x, player.pos.z);
    weather.update(worldRunning ? dt : 0, here === 'ocean' ? 'portAurelle' : here, time.hour);
    const ts = time.state, wp = weather.p;
    if (realm.mode === 'overworld') {
      r.applyTime(dt, ts, wp);
      gravewood.atmosphere(r, player.pos);
      desert?.atmosphere(r);
      precip.update(dt, r.camera.position, wp);
      ocean.setConditions(wp.wind, ts.zenith, ts.horizon, wp.cloud, ts.night);
      grass.setWind(0.45 + wp.wind * 1.35);
      terrain.setWet(wp.wet);
      STYLE.wet.value = wp.wet; // wet walls, roofs and stone turn dark and glossy (render/stylize.ts)
      ambient.setNight(ts.night);
      // Shutters barred during a raid: the windows go dark.
      shutters += ((raids.villageIndoors ? 0.1 : 1) - shutters) * Math.min(1, dt * 1.5);
      world.mats.glass instanceof THREE.MeshStandardMaterial && (world.mats.glass.emissiveIntensity = 0.28 + ts.night * 2.4 * shutters);
      world.mats.windowLit instanceof THREE.MeshStandardMaterial && (world.mats.windowLit.emissiveIntensity = 0.28 + ts.night * 2.4 * shutters);
      world.village.lanternMat.emissiveIntensity = 0.6 + ts.night * 2.6;
      npcs.raining = wp.rain > 0.45;
      if (worldRunning) npcs.update(dt, player.pos, r.camera.position, ts.night);
      valley.update(worldRunning ? dt : 0, streamPos(), ts.night, wp.rain, SUN_DIR, wp.wind, wp.wet);
      if (worldRunning) fauna.update(dt, player.pos, ts.night);
      farmLife.update(worldRunning ? dt : 0);
      livestock.update(player.pos);
      landmarks.update(dt, ts.night, gameHours());
      foraging.update(dt, player.pos);
      kingsRoad.update(dt, ts.night);
      horses.update(dt);
      if (RESIDENTS_ENABLED) caravans.update(dt, player.pos);
      if (RESIDENTS_ENABLED && worldRunning) roadLife.update(dt, player, ts.night);
      herbFolk.update(player.pos);
      teachers.update(player.pos);
      if (RESIDENTS_ENABLED) riches.update(dt);
      if (worldRunning) {
        ghLife.update(dt);
        outcast.update(dt);
        ghSide.update(dt);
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
      portLife.update(dt,worldRunning);
      capital.update(dt, player.pos, ts.night);
      boats.update(dt);
      if (worldRunning) riverLife.update(dt, player.pos, player.sprinting, ts.night);
      fishing.update(dt);
      // The expedition waits a week if you miss the tide.
      if (quests.wants('expedition-sails') && (time.day > Number(worldFlags.expeditionDay) || (time.day === Number(worldFlags.expeditionDay) && time.hour >= 10.5))) {
        worldFlags.expeditionDay = time.day + 3;
        hud.toast('You missed the Iron Kettle. She sails again in three days.');
      }
      if (worldRunning && RESIDENTS_ENABLED) roadQuests.update(dt);
      if (worldRunning) {
        quests.update(dt, player.pos);
        trials.update(dt, player.pos, time.hour);
        if (RESIDENTS_ENABLED) mainQuest.update(dt);
        guildContracts.update(dt);
        if (RESIDENTS_ENABLED) {
          glenQuests.update(dt);
          glenMore.update(dt);
        }
      }
      questUI.update(player.pos);
      bestiaryTick(dt);
      // Sailing HUD is updated below for swimming indoors as well.
      folkTalk.npc = npcs.nearest(player.pos);
      if (folkTalk.npc) folkTalk.pos.copy(folkTalk.npc.pos);
      else folkTalk.pos.set(0, -999, 0);
    }
    const riverNear = Math.max(0, 1 - Math.abs(player.pos.x - riverX(player.pos.z)) / 40) * (Math.abs(player.pos.z) < 420 ? 1 : 0);
    const def = REGIONS[here];
    const indoors = realm.mode === 'interior';
    ambience.update(dt, def?.ambience ?? 'meadow', ts.night, wp, { river: indoors || Math.abs(player.pos.z - 6) < 45 ? 0 : riverNear * 0.7 }, realm.mode === 'dungeon' || realm.mode === 'dark', indoors);
    const camRight = new THREE.Vector3().setFromMatrixColumn(r.camera.matrixWorld, 0);
    ambience.local.update(dt, player.pos.x, player.pos.z, camRight.x, camRight.z, ts.night, ambience.master, realm.mode === 'overworld' && !ambience.muted);
    if (realm.interior) {
      realm.interior.setDaylight(1 - ts.night);
      inside.borrowed?.n.update(dt, player.pos);
      for (const c of inside.built) c.mixer.update(dt);
      for (const rat of inside.rats) rat.update(dt, player);
      if (!paused) {updateSanctum(dt);portLife.updateInterior(dt);}
    }
    worldMap.setRegionLabel(`${regionName} · ${time.label.split(', ')[1]} ${time.moonGlyph}`);
    flowers.update(dt, r.camera.position);
    if (realm.mode === 'overworld' || realm.mode === 'dark') terrain.update(r.camera.position, streamPos());
    foliage?.update(dt, r.camera.position);
    if (realm.mode === 'overworld' || realm.mode === 'dark') stylizedNature.update(dt, r.camera.position, streamPos());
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
    if (realm.mode === 'overworld') town.update(dt, player.pos);
    social.barks.enabled = realm.mode === 'overworld' && !dialogue.open;
    social.update(dt);
    if (RESIDENTS_ENABLED) main.frame(dt);
    darkJourney?.frame();
    if (realm.mode === 'overworld') trouble.update(dt);
    physDebug?.update();
    origins.frame(paused ? 0 : dt); // ---- Origins (feat/origins) ----
    r.followShadow(creative.active ? creative.focus : renderPos);
    if (!CATCH_UP || now - lastDraw > 250) {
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
    r.trackFrame(dtMs, now);

    fpsAcc += dtMs;
    fpsFrames++;
    if (fpsAcc > 1000) {
      (window as any).__fps = Math.round((fpsFrames * 1000) / fpsAcc);
      fpsAcc = 0;
      fpsFrames = 0;
    }
  };
  await Promise.all([town.ready, gravewood.ready, loadArmourKit()]); // the mine's Living Armour
  if (saveData && !SANDBOX_MODE && !sailing.aboard) darkJourney?.restore();
  mark('npcs');
  // Compile every material's shaders up front, in parallel where the
  // browser supports it, instead of stalling the first frames one by one.
  r.followShadow(player.pos);
  cam.update(0, player.pos, false);
  await r.renderer.compileAsync(r.scene, r.camera);
  mark('shaders');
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
    const fresh = buildSave(player, realm.seed, {}, structuredClone(realm.progress), town.guild.toJSON(), { flags: {} }, { gateOpen: false, guardianDead: false });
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
      if (player.mounted) horses.dismount();
      player.vehicle = null;
      population.clear();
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
      encounters.enabled = RESIDENTS_ENABLED && !TEST_MODE;
      crownRoad.threats.clear();
      orcCamps.clear();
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
      social.rep.reset();
      story.reset();
      social.barks.clear();
      trouble.reset();
      requests.reset();
      portLife.reset();
      for (const k of Object.keys(worldFlags)) delete worldFlags[k];
      bestiary.reload();
      lanterns.reset();
      festivals.reset();
      realm.progress = structuredClone(fresh.dungeon);
      realm.mineProgress = { gateOpen: false, guardianDead: false };
      realm.maps = {};
      town.guild.fromJSON(fresh.guild);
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
      THREE, r, orcCamps, input, player, cam, physics, fx, social, folkTalk, trouble, requests, repPanel, story, mainStory: main, slimes, population, raids, bosses, sites, spells, skillRt, hud, inv, skills, realm, rewards, mapUI, save, town, dialogue, stylizedNature, grass, ground, world, discovery, worldMap, terrain, ocean, events, npcs, time, weather, fauna, farm, quests, farmLife, landmarks, questUI, foraging, roads, kingsRoad, horses, encounters, caravans, port: { ...port, berth: PORT_SPOTS.berth }, portLife, capital, crownRoad, sailing, seaState, seaPanel, fishing, valley, ambience, mainQuest, desert, mountains: mtn, archipelagos, elves, landscape, terrainDressing, duel, academy, lowerCity, riverLife, book, doors: DOORS, inside, stepSim: (n = 1) => { for (let i = 0; i < n; i++) simStep(); }, sellFish, worldFlags, gravewood, boats, exportIcons: exportAllIcons, gearRt, catalogSources, locks, specials,
      microDiscoveries, fieldLife,
      arms, // Arms and Crafting (feat/arms)
      sandbox, overlays, yard, combatDebug, telegraphs, // combat rework: the drill yard and the F9 overlay
      bestiary, bestiaryUI, reagentDrops, // the Wardens' Bestiary; kill loot on the ground
      lanterns, festivals, almanac, folkServices, // the Lost Lanterns; the calendar's festivals; the Almanac; townsfolk's services
      ghLife, outcast, ghSide, scrapTowns,
      wilds, roadLife, herbalism, riches, gwKey, sanctum, lessons,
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
