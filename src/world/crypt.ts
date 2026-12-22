import * as THREE from 'three';
import {finish} from './glen/masonry';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRYPT, heightAt } from './terrain';
import { physics } from '../physics/physics';
import { worldUV, type WorldMats } from './buildings';
import type { FX } from '../fx/particles';

// The crypt entrance under the Scar: an ashlar front let into the foot of the
// cliff, ringed voussoirs, a sealed oak door and the bronze Sunwheel above it.
// Battered wing walls hold the hillside back from a sunken forecourt. The
// dungeon trigger sits in the recess.

export function buildCrypt(scene: THREE.Scene, m: WorldMats, fx: FX) {
  const gz = CRYPT.y + 3;
  const baseY = heightAt(CRYPT.x, CRYPT.y + 10) - 0.06;
  // Mossy grey ashlar, darker than the bridge.
  const stone = finish('s',0xa3aaa4);
  const parts: THREE.BufferGeometry[] = [];
  const W = 11, H = 8.5, D = 3.2, doorW = 3.4, doorH = 4.6;

  // Facade with an arched doorway.
  const face = new THREE.Shape();
  face.moveTo(-W / 2, 0);
  face.lineTo(W / 2, 0);
  face.lineTo(W / 2, H * 0.82);
  face.lineTo(W * 0.3, H);
  face.lineTo(-W * 0.3, H);
  face.lineTo(-W / 2, H * 0.82);
  face.closePath();
  const door = new THREE.Path();
  door.moveTo(-doorW / 2, 0.05);
  door.lineTo(-doorW / 2, doorH - doorW / 2);
  door.absarc(0, doorH - doorW / 2, doorW / 2, Math.PI, 0, true);
  door.lineTo(doorW / 2, 0.05);
  door.closePath();
  face.holes.push(door);
  const facade = new THREE.ExtrudeGeometry(face, { depth: D, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 });
  facade.translate(0, 0, -D);
  parts.push(worldUV(facade, 2.5));
  // Individual radial voussoirs and matching courses on the jambs.
  const spring = doorH-doorW/2;
  for(let course=0;course<4;course++){
    const inner=doorW/2+.394*course, outer=inner+.384;
    const count=15+course*2, depth=1.35-.23*course;
    for(let i=0;i<count;i++){
      const a=Math.PI*i/count+.003,b=Math.PI*(i+1)/count-.003;
      const wedge=new THREE.Shape();
      wedge.absarc(0,0,outer,a,b,false);
      wedge.absarc(0,0,inner,b,a,true);
      wedge.closePath();
      const key=i===(count-1)/2;
      const brick=new THREE.ExtrudeGeometry(wedge,{depth:depth+(key ? .12 : 0)+.018*Math.sin(i*4),bevelThickness:.023,bevelSize:.009,bevelSegments:2,curveSegments:4});
      parts.push(worldUV(brick.translate(0,spring,0),1.6));
    }
    for(const sign of [-1,1])for(let j=0;j<7;j++){
      const g=new RoundedBoxGeometry(.389,spring/7-.012,depth,1,.024);
      parts.push(worldUV(g.translate(sign*(inner+outer)/2,(j+.5)*spring/7,depth/2),1.7));
    }
  }
  for(let i=0;i<5;i++){
    const slab=new RoundedBoxGeometry(4.4+i*.54,.25,1.14,2,.05);
    parts.push(worldUV(slab.translate(0,.18-i*.047,1.28+i*1.07),2.1));
  }
  // Wing walls step down as they splay outwards. Their backs stand in the hill.
  for (const sx of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const h = 7.1 - i * 0.98, x = sx * (W / 2 + 0.7 + i * 1.62), z = -1.1 + i * 0.34;
      for (let y = -0.6; y < h; y += 0.62) {
        const w = 1.66, push = 0.05 * Math.sin(i * 7.1 + y * 5.3), top = Math.min(0.6, h - y);
        for (const half of [0, 1]) {
          const cut = 0.42 + 0.17 * Math.sin(i * 3.7 + y * 9.1);
          const bw = w * (half ? 1 - cut : cut);
          const g = new RoundedBoxGeometry(bw - 0.025, top - 0.02, 1.3, 1, 0.035);
          g.translate(x + sx * (half ? (w * cut) / 2 : -(w * (1 - cut)) / 2), y + top / 2, z + push + (h - y) * -0.045);
          parts.push(worldUV(g, 1.9));
        }
      }
      const cope = new RoundedBoxGeometry(1.8, 0.24, 1.62, 1, 0.05);
      parts.push(worldUV(cope.translate(x, h + 0.13, z - 0.02), 1.7));
    }
  // A dressed cornice and three buttress offsets on the main front.
  for (const [w, y, z] of [[W * 0.66, H + 0.06, 0.1], [W + 0.3, H * 0.62, 0.02]] as const) {
    const course = new RoundedBoxGeometry(w, 0.3, 0.62, 1, 0.05);
    parts.push(worldUV(course.translate(0, y, z), 1.8));
  }
  const clean = parts.map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(clean)!, stone);
  mesh.castShadow = mesh.receiveShadow = true;

  // Darkness beyond the door: a short tunnel that fades to black.
  const tunnel = new THREE.Mesh(
    new THREE.BoxGeometry(doorW - 0.1, doorH, 9),
    new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 1, side: THREE.BackSide, envMapIntensity: 0 }),
  );
  tunnel.position.set(0, doorH / 2, -D - 4.4);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  // Darkness that thickens a couple of metres inside the doorway.
  const shade = document.createElement('canvas');
  shade.width = 4;
  shade.height = 64;
  const sg = shade.getContext('2d')!;
  const grad = sg.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0.95)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 4, 64);
  const gloom = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false }));
  gloom.position.set(0, doorH / 2, -D - 1.2);
  back.position.set(0, doorH / 2, -D - 8.8);

  // Raised ribs of the same solar seal found at the standing stones.
  const seal=new THREE.Group();
  const bronze=new THREE.MeshStandardMaterial({color:0xad854e,metalness:.55,roughness:.59});
  for(const radius of [1.07,.31,.23])seal.add(new THREE.Mesh(new THREE.TorusGeometry(radius,.052,8,64),bronze));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const ray=new THREE.Mesh(new RoundedBoxGeometry(.079,.74,.09,1,.016),bronze);
    ray.rotation.z=-a;ray.position.set(.69*Math.sin(a),.69*Math.cos(a),0);seal.add(ray);
  }
  seal.position.set(0,7.05,.23);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(3.43,4.69,.15),finish('w',0x563e30));
  leaf.position.set(0,2.32,-.38);
  const lock=seal.clone();
  lock.position.set(0,2.45,-.23);lock.scale.setScalar(.78);
  // Braziers.
  const brazierMat = m.stone;
  const braziers: THREE.Vector3[] = [];
  const group = new THREE.Group();

  for (const sx of [-1, 1]) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.28, 0.5, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide }));
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.2, 8), brazierMat);
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.1, 0.3) }));
    const x = sx * 4.2;
    stand.position.set(x, 0.6, 3.2);
    bowl.position.set(x, 1.35, 3.2);
    coals.position.set(x, 1.45, 3.2);
    group.add(stand, bowl, coals);
    braziers.push(new THREE.Vector3(x, 1.5, 3.2));
  }
  group.add(mesh, tunnel, back, gloom, seal, leaf, lock);
  group.position.set(CRYPT.x, baseY, gz);
  scene.add(group);
  group.updateMatrixWorld(true);

  const world = braziers.map((b) => b.clone().applyMatrix4(group.matrixWorld));

  // Collision: the facade either side of the door, and the (for now) sealed tunnel.
  const addBox = (x: number, y: number, z: number, hx: number, hy: number, hz: number) =>
    physics.addBox(new THREE.Vector3(CRYPT.x + x, baseY + y, gz + z), new THREE.Vector3(hx, hy, hz));
  const side = (W - doorW) / 4;
  addBox(-(doorW / 2 + side), H / 2, -D / 2, side, H / 2, D / 2 + 0.1);
  addBox(doorW / 2 + side, H / 2, -D / 2, side, H / 2, D / 2 + 0.1);
  addBox(0, doorH + (H - doorH) / 2, -D / 2, doorW / 2, (H - doorH) / 2, D / 2);
  addBox(0, doorH / 2, -.52, doorW / 2, doorH / 2, 0.3); // sealed until the dungeon opens
  for (const sx of [-1, 1]) {
    addBox(sx * (doorW / 2 + 1.1), H * 0.4, 0.5, 0.5, H * 0.4, 0.5);
    for (let i = 0; i < 6; i++) addBox(sx * (W / 2 + 0.7 + i * 1.62), (7.1 - i * 0.98) / 2, -1.1 + i * 0.34, 0.83, (7.1 - i * 0.98) / 2, 0.68);
  }


  return {
    /** the doorway (world position) */
    door: new THREE.Vector3(CRYPT.x, baseY, gz + 4.8),
    update(dt: number) {


      for (const b of world) {
        if (Math.random() < dt * 30) fx.add.spawn({ pos: b, vel: new THREE.Vector3(0, 1.8, 0), spread: 0.35, count: 1, life: [0.35, 0.7], size: [0.4, 0.06], color: 0xffc060, color2: 0xff2a00, jitter: 0.35 });
      }
      // Faint mist drifting out of the doorway.
      if (Math.random() < dt * 4) fx.alpha.spawn({ pos: new THREE.Vector3(CRYPT.x, baseY + 0.6, gz - 1), vel: new THREE.Vector3(0, 0.1, 0.6), spread: 0.4, count: 1, life: [2, 3.5], size: [0.8, 2.2], color: 0x8fa6b8, alpha: 0.18, jitter: 1.4 });
    },
  };
}
