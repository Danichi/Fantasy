import * as THREE from 'three';
import type { Equipment } from '../items/equipment';
import type { RigLayer } from './rigLayer';
import type { ActiveAction } from './activeAction';

/** The flask in your left hand while you drink (whatever was in that hand waits at your side). */
export class DrinkProp {
  private flask: THREE.Group | null = null;
  private stowed: THREE.Object3D | null = null;

  private build() {
    const g = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshStandardMaterial({ color: 0xb8402a, emissive: 0x401008, roughness: 0.25 }));
    glass.position.y = 0.05;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0xcdb98a, roughness: 0.5 }));
    neck.position.y = 0.125;
    g.add(glass, neck);
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  show(eq: Equipment, rig: RigLayer, a: ActiveAction | null, at: number) {
    if (a?.def.id !== 'drink') {
      if (this.flask?.visible) this.hide();
      return;
    }
    if (!this.flask) this.flask = this.build();
    const hand = rig.hands.Left.socket;
    if (this.flask.parent !== hand) hand.add(this.flask);
    this.flask.visible = at > 0.12 && at < a.def.dur - 0.12;
    const off = eq.model('off');
    if (off?.visible) {
      off.visible = false;
      this.stowed = off;
    }
  }

  hide() {
    if (this.flask) this.flask.visible = false;
    if (this.stowed) this.stowed.visible = true;
    this.stowed = null;
  }
}
