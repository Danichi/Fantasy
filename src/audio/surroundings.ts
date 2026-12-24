// What is around the listener that makes a sound of its own: the nearest sea,
// the nearest running water, trees and height. Looked at a few times a second.
import { SEA_LEVEL, RELIEF, macroElevAt, macroReady, reliefAt } from '../world/worldMap';
import { heightAt, riverX } from '../world/terrainHeight';
import { WATERCOURSES } from '../world/landscape/layout';
import { soundPlace } from './places';

export class Surroundings {
  sea = { near: 0, x: 0, z: 0 };
  river = { near: 0, x: 0, z: 0 };
  woods = 0;
  height = 0;
  private t = 0;

  constructor() {
    // Water that drops steeply roars.
    for (const w of WATERCOURSES)
      for (let i = 1; i < w.knots.length; i++) {
        const [ax, az, ay] = w.knots[i - 1], [bx, bz, by] = w.knots[i], run = Math.hypot(bx - ax, bz - az), drop = ay - by;
        if (drop < 6 || drop / run < 0.35) continue;
        // (a point every 40 m down it, so it is never far from one)
        for (let d = 20; d < run + 20; d += 40) {
          const k = Math.min(1, d / run);
          soundPlace({ bed: 'waterfall', at: { x: ax + (bx - ax) * k, y: ay - drop * k, z: az + (bz - az) * k }, gain: Math.min(0.55, 0.25 + drop / 200), radius: 75 });
        }
      }
  }

  update(dt: number, p: { x: number; y: number; z: number }) {
    if ((this.t -= dt) > 0 || !macroReady()) return;
    this.t = 0.35;
    this.lookForSea(p);
    this.lookForRiver(p);
    let trees = 0;
    for (const [dx, dz] of [[0, 0], [35, 0], [-35, 0], [0, 35], [0, -35]]) if (reliefAt(p.x + dx, p.z + dz) === RELIEF.forest) trees++;
    this.woods = trees / 5;
    this.height = Math.max(0, Math.min(1, (p.y - 60) / 260));
  }
  private lookForSea(p: { x: number; y: number; z: number }) {
    let near = 0, sx = 0, sz = 0;
    for (const r of [0, 25, 60, 120, 220]) {
      const k = 1 - r / 260;
      let any = false;
      for (let a = 0; a < 8; a++) {
        const x = p.x + Math.cos((a * Math.PI) / 4) * r, z = p.z + Math.sin((a * Math.PI) / 4) * r;
        if (macroElevAt(x, z) > SEA_LEVEL || heightAt(x, z) > SEA_LEVEL) continue;
        any = true;
        sx += (x - p.x) * k;
        sz += (z - p.z) * k;
        if (!r) break;
      }
      if (any && !near) near = k;
    }
    // (from a cliff top it is further off than the map says)
    const up = Math.max(0, p.y - SEA_LEVEL - 4);
    this.sea = { near: near * near * Math.max(0.15, 1 - up / 90), x: p.x + sx, z: p.z + sz };
  }
  private lookForRiver(p: { x: number; y: number; z: number }) {
    let best = 1e9, bx = 0, bz = 0, loud = 1;
    const see = (x: number, z: number, edge: number, l: number) => {
      const d = Math.max(0, Math.hypot(x - p.x, z - p.z) - edge) / l;
      if (d < best) (best = d), (bx = x), (bz = z), (loud = l);
    };
    if (Math.abs(p.z) < 460) for (let dz = -24; dz <= 24; dz += 8) see(riverX(p.z + dz), p.z + dz, 6, 1);
    for (const w of WATERCOURSES)
      for (let i = 1; i < w.knots.length; i++) {
        const [ax, az] = w.knots[i - 1], [bx2, bz2] = w.knots[i], vx = bx2 - ax, vz = bz2 - az;
        const k = Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz || 1)));
        see(ax + vx * k, az + vz * k, w.width, 0.6 + Math.min(1, w.current) * 0.8);
      }
    const near = Math.max(0, 1 - best / 55) ** 2 * Math.min(1, loud);
    this.river = { near, x: bx, z: bz };
  }
}
