import * as THREE from 'three';
import type { WorldMats } from './buildings';
import { buildShip } from './cityKit';
import { heightAt } from './terrainHeight';
import type { FX } from '../fx/particles';
import type { FishingSpot } from './fishing';
import { AURELLE, PORT_CIRCLE, PORT_ORIGIN, toLocal } from './portCity';
import { beforeView } from '../render/view';
import { PortKit } from './port/kit';
import { Mason } from './port/build/mason';
import { PortYard } from './port/build/context';
import { buildAcademy } from './port/build/academy';
import { buildCastle } from './port/build/castle';
import { buildExchange } from './port/build/exchange';
import { buildGate } from './port/build/gate';
import { buildHarbour } from './port/build/harbour';
import { buildLighthouse } from './port/build/lighthouse';
import { buildBasin } from './port/build/basin';
import { buildTown } from './port/build/town';
import { buildGreenery } from './port/build/greenery';
import { buildCliffs } from './port/build/cliffs';
import { buildDressing } from './port/build/dressing';
import { buildPaving } from './port/build/paving';
import { stampCity } from './port/greens';
import { forgetCover } from './groundCover';

// Port Aurelle, raised from the plan in portCity.ts. Each quarter is its own
// file under port/build and lays its stones through one Mason, so the whole
// city shares a dozen materials. This file only gathers them and keeps the
// parts other systems hold on to: doors, fishing spots, landmarks, and the
// scenery that quests switch on and off.

export const forgeAt = new THREE.Vector3(AURELLE.forge[0], 0, AURELLE.forge[1]);
export const PORT_SPOTS = Object.fromEntries(
  Object.entries(AURELLE).map(([key, [x, z]]) => [key, new THREE.Vector3(x, 0, z)]),
) as Record<keyof typeof AURELLE, THREE.Vector3>;
export interface PortAurelle {
  fishingSpots: FishingSpot[];
  clearings: [number, number, number][];
  kit: PortKit;
  city: Mason;
  /** milliseconds each quarter took to raise */
  timings: Record<string, number>;
  landmarks: Map<string, THREE.Object3D>;
  stateGroups: Map<string, THREE.Group>;
  update(dt: number, night: number): void;
  dispose(): void;
}
const QUARTERS = { paving: buildPaving, gate: buildGate, exchange: buildExchange, academy: buildAcademy, castle: buildCastle, harbour: buildHarbour, lighthouse: buildLighthouse, basin: buildBasin, town: buildTown, greenery: buildGreenery, cliffs: buildCliffs, dressing: buildDressing };
export type PortQuarter = keyof typeof QUARTERS;

/** `only` raises just the named quarters (the preview page uses it while one is being worked on). */
export function buildPortAurelle(scene: THREE.Scene, mats: WorldMats, _fx: FX | null, only?: readonly PortQuarter[]): PortAurelle {
  const kit = new PortKit(scene, mats), m = new Mason(), y = new PortYard(m, kit, mats);
  if (new URLSearchParams(location.search).has('bakeport')) m.charts!.sink = { at: new Float32Array(6 << 20), lamps: [], panes: [], size: 0 }; // (tools/bake-port.mjs)
  kit.root.add(m.root);
  scene.add(m.grove!.crowd.group);
  forgeAt.set(AURELLE.forge[0], heightAt(...AURELLE.forge) + 1, AURELLE.forge[1]);
  for (const name of ['memorial', 'room', 'expedition', 'festival', 'returnedCrew', 'kitchen', 'repairs', 'warehouseFamilies', 'warehouseSchool']) {
    const g = new THREE.Group();
    g.name = name;
    g.visible = false;
    m.root.add(g);
    y.stateGroups.set(name, g);
  }
  for (const [name, build] of Object.entries(QUARTERS)) if (!only || only.includes(name as PortQuarter)) { const t0 = performance.now(); m.charts!.open(name); build(y); y.timings[name] = Math.round(performance.now() - t0); }
  m.charts!.open('stories');
  dressStories(y, kit);
  y.clearings.push([PORT_CIRCLE.x, PORT_CIRCLE.z, PORT_CIRCLE.r]);
  m.charts!.close();
  stampCity(m.finish());
  forgetCover();
  if (m.charts!.sink) Object.assign(window, { portBake: m });
  else void m.light.load(m.charts!.pages, m.charts!.rows);
  const unlook = beforeView((eye) => m.look(eye));
  kit.finish();
  let t = 0;
  return {
    fishingSpots: y.fishing,
    clearings: y.clearings,
    kit,
    city: m,
    timings: y.timings,
    landmarks: y.landmarks,
    stateGroups: y.stateGroups,
    update(dt, night) {
      t += dt;
      kit.update(t, night);
      m.update(night);
      for (const f of y.moving) f(t, night, dt);
    },
    dispose() {
      unlook();
      y.dispose();
      m.dispose();
      kit.dispose();
    },
  };
}

/** Scenery the city's stories reveal: owned apart so a reload shows the same outcome. */
function dressStories(y: PortYard, kit: PortKit) {
  const prop = (group: string, geo: THREE.BufferGeometry, mat: THREE.Material, place: readonly [number, number], dx: number, dy: number, dz: number) => {
    const o = new THREE.Mesh(geo, mat), [u, v] = toLocal(...place);
    o.position.set(u + dx, heightAt(place[0] + dx, place[1] + dz) + dy, v + dz);
    o.castShadow = true;
    y.stateGroups.get(group)!.add(o);
    return o;
  };
  const crate = () => new THREE.BoxGeometry(0.8, 0.8, 0.8);
  prop('kitchen', new THREE.BoxGeometry(4, 0.15, 1.2), y.mats.planks, AURELLE.kitchen, 0, 0.8, -3);
  for (let i = 0; i < 6; i++) prop('kitchen', new THREE.CylinderGeometry(0.16, 0.12, 0.1, 10), kit.cream, AURELLE.kitchen, -1.5 + i * 0.6, 0.93, -2.8);
  for (let i = 0; i < 4; i++) prop('repairs', new THREE.BoxGeometry(0.25, 1.2, 1), kit.teal, AURELLE.forgeOffice, -4 + i * 2, 0.6, 5);
  for (let i = 0; i < 6; i++) prop('warehouseFamilies', crate(), y.mats.planks, AURELLE.warehouse, 4 + (i % 3), 0.4 + Math.floor(i / 3) * 0.8, 6);
  const boat = buildShip('fishing', 0x3a7d89).group, [bu, bv] = toLocal(...AURELLE.warehouse);
  boat.scale.setScalar(0.35);
  boat.position.set(bu + 5, heightAt(...AURELLE.warehouse) + 0.6, bv + 6);
  y.stateGroups.get('warehouseSchool')!.add(boat);
  prop('memorial', new THREE.BoxGeometry(2.4, 1.3, 0.2), kit.brass, AURELLE.memorial, 0, 1.4, 0);
  prop('room', new THREE.PlaneGeometry(1.2, 1.8), kit.teal, AURELLE.room, 0, 6, 0);
  for (let i = 0; i < 6; i++) prop('expedition', crate(), y.mats.planks, AURELLE.berth, -2 + (i % 3), 0.45, Math.floor(i / 3));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    prop('festival', new THREE.PlaneGeometry(0.8, 1.6), i % 2 ? kit.teal : kit.brass, AURELLE.fountain, Math.cos(a) * 26, 5.5, Math.sin(a) * 20);
  }
  if (!y.landmarks.has('traffic')) {
    // A scheduled arrival works up the roads to the pier head (port/life.ts moves it).
    const traffic = buildShip('merchant', 0x78624f).group;
    traffic.position.set(420, -0.5, 60);
    m0(y).add(traffic);
    y.landmarks.set('traffic', traffic);
  }
  // Stand-ins, so the preview can raise one quarter without the others.
  for (const name of ['lens', 'beam', 'wreck', 'warehouseSign']) if (!y.landmarks.has(name)) {
    const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
    o.visible = false;
    m0(y).add(o);
    y.landmarks.set(name, o);
  }
  void PORT_ORIGIN;
}
const m0 = (y: PortYard) => y.m.root;
