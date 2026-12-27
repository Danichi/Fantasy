// The Lavender Mile's own crops: lavender by the thousand either side of the
// road over the brow, and vines on wires below it. Real stems near by, plainer
// bushes further off, one crowd for all of them (world/scatter.ts).
import * as T from 'three';
import { Scatter } from '../scatter';
import { heightAt } from '../terrainHeight';
import { swaying } from '../glen/beckMeadow';
import { lavender, vine } from '../glen/cropModels';
import { lavenderRows } from './figures';

export function lavenderMile(parent: T.Object3D) {
  const crowd = new Scatter('Lavender Mile', 40, 24), soft = swaying('1.', 0.16), firm = swaying('1.', 0.03), o = new T.Object3D();
  crowd.kind(0, { name: 'Lavender', material: soft, reach: 760, shadowFrom: 9, tiers: [{ geometry: lavender(0) }, { geometry: lavender(1), within: 62 }, { geometry: lavender(2), within: 17 }] });
  crowd.kind(1, { name: 'Vines', material: firm, reach: 760, shadowFrom: 1, tiers: [{ geometry: vine(0) }, { geometry: vine(1), within: 60 }, { geometry: vine(2), within: 18 }] });
  for (const p of lavenderRows()) {
    const s = 0.86 + 0.34 * p.r, lean = (d: number, e: number) => (heightAt(p.x + d, p.z + e) - heightAt(p.x - d, p.z - e)) / 2;
    o.position.set(p.x, heightAt(p.x, p.z) - 0.05, p.z);
    o.quaternion.setFromUnitVectors(o.up, new T.Vector3(-lean(1, 0) * 0.8, 1, -lean(0, 1) * 0.8).normalize()).multiply(new T.Quaternion().setFromAxisAngle(o.up, p.yaw + Math.PI / 2 + 0.16 * (p.r - 0.5) + (p.r > 0.5 ? Math.PI : 0)));
    o.scale.set(p.kind === 'vine' ? 1 : s, s, s);
    o.updateMatrix();
    const k = 0.84 + 0.3 * ((p.r * 7) % 1);
    crowd.add(p.kind === 'vine' ? 1 : 0, o.matrix.clone(), new T.Color(k, k * (0.96 + 0.08 * p.r), k));
  }
  parent.add(crowd.build().group);
}
