import { tracks } from './tracks';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { road, distanceAlong, pointAlong } from '../roadNetwork';
import { roadZ } from './country';
import { walkHeightAt } from '../landscape/surfaces';
import { block, finish } from './masonry';
import { StaticBatch } from '../cityKit';
import { physics } from '../../physics/physics';
const V = T.Vector3,
  pi = Math.PI;
function batchOf(g: T.Group) {
  const b = new StaticBatch(),
    out = new T.Group();
  b.addObject(g);
  b.build(out, 16);
  return out;
}
function tube(g: T.Group, points: T.Vector3[], radius: number, m: T.Material) {
  const path = new T.CatmullRomCurve3(points),
    geo = new T.TubeGeometry(path, Math.max(6, points.length * 2), radius, 6);
  g.add(new T.Mesh(geo, m));
}
function wheel() {
  const g = new T.Group(),
    wood = finish('w', 0xc69155),
    iron = finish('', 0x3b3630);
  for (const [r, t, m] of [
    [0.594, 0.061, wood],
    [0.65, 0.029, iron],
    [0.135, 0.043, iron],
  ] as const) {
    const ring = new T.Mesh(new T.TorusGeometry(r, t, 7, 32), m);
    ring.rotation.y = pi / 2;
    g.add(ring);
  }
  for (let j = 0; j < 7; j++) block(g, wood, 0, 0, 0, 0.067, 0.052, 1.15).rotation.x = (j * pi) / 7;
  const hub = new T.Mesh(new T.CylinderGeometry(0.105, 0.124, 0.29, 12), wood);
  hub.rotation.z = pi / 2;
  g.add(hub);
  return batchOf(g);
}
function body(covered: boolean, hitched = true) {
  const g = new T.Group(),
    timber = finish('w', 0xe1ac71),
    oak = finish('o', 0xbb8858),
    iron = finish('', 0x423a32),
    hide = finish('', 0x503020);
  for (const z of [-1.23, 1.23]) block(g, oak, 0, 0.67, z, 2.12, 0.155, 0.17);
  for (const s of [-1, 1]) {
    block(g, oak, s * 0.62, 0.77, 0, 0.15, 0.19, 3.65);
    for (let j = 0; j < 4; j++) block(g, timber, s * (0.867 + 0.018 * j), 1.037 + j * 0.155, 0, 0.091, 0.146, 3.65, 0.01);
    for (const z of [-1.7, -0.57, 0.57, 1.7]) {
      block(g, iron, s * 0.972, 1.245, z, 0.042, 0.796, 0.074);
      for (const y of [1.07, 1.48]) block(g, oak, s * 0.997, y, z, 0.034, 0.043, 0.043);
    }
    for (let i = 0; i < 3; i++) block(g, timber, 0, 1.04 + 0.155 * i, s * 1.78, 1.77, 0.144, 0.068);
  }
  block(g, oak, 0, 0.93, 0, 1.86, 0.12, 3.65);
  block(g, timber, 0, 1.48, 1.45, 1.77, 0.09, 0.56, 0.014);
  block(g, oak, 0, 0.85, 3.25, 0.11, 0.11, 3.55);
  for (let j = 0; j < (covered ? 3 : 5); j++)
    for (let k = 0; k < 2; k++) {
      const barrel = new T.Group();
      const shell = new T.Mesh(
        new T.LatheGeometry(
          [
            new T.Vector2(0.315, -0.435),
            new T.Vector2(0.364, -0.17),
            new T.Vector2(0.369, 0),
            new T.Vector2(0.364, 0.17),
            new T.Vector2(0.315, 0.435),
          ],
          20,
        ),
        timber,
      );
      barrel.add(shell);
      for (const y of [-0.39, -0.2, 0.2, 0.39]) {
        const hoop = new T.Mesh(new T.TorusGeometry(Math.abs(y) > 0.3 ? 0.334 : 0.366, 0.023, 5, 22), iron);
        hoop.rotation.x = pi / 2;
        hoop.position.y = y;
        barrel.add(hoop);
      }
      barrel.add(new T.Mesh(new T.CylinderGeometry(0.31, 0.31, 0.85, 20), oak));
      barrel.rotation.z = pi / 2;
      barrel.position.set(k * 0.9 - 0.45, j < 3 ? 1.365 : 2.02, (j < 3 ? j - 1 : j - 3.5) * 0.76 - 0.38);
      g.add(barrel);
    }
  if (covered) {
    const cloth = finish('linen', 0xeccea2),
      fabric = new T.PlaneGeometry(1, 1, 32, 40),
      pos = fabric.attributes.position;
    for (let j = 0; j <= 40; j++)
      for (let i = 0; i <= 32; i++) {
        const a = (pi * i) / 32,
          t = j / 40,
          slack = 0.06 * Math.sin(t * pi * 5) ** 2;
        pos.setXYZ(
          j * 33 + i,
          Math.cos(a) * (1.008 - slack + 0.018 * Math.cos(18 * a + t * 4)),
          1.54 + Math.sin(a) * (1.47 - slack + 0.021 * Math.cos(a * 23 + 3 * t)) + 0.02 * Math.sin(a * 6 + t * 23),
          -1.885 + 3.38 * t + 0.02 * Math.sin(7 * a),
        );
      }
    // An inset gathered rear panel, with a small vent through to the load.
    const panel = new T.PlaneGeometry(1, 1, 40, 9);
    for (let row = 0; row <= 9; row++)
      for (let i = 0; i <= 40; i++) {
        const a = (i * pi) / 40,
          t = row / 9,
          k = 0.26 + 0.74 * t;
        panel.attributes.position.setXYZ(
          row * 41 + i,
          k * Math.cos(a),
          1.54 + 0.21 * (1 - t) + k * 1.455 * Math.sin(a),
          -1.86 + 0.092 * Math.sin(a * 17) * Math.sin(t * pi) + 0.043 * Math.sin(a * 34) - 0.055 * t,
        );
      }
    panel.computeVertexNormals();
    g.add(new T.Mesh(panel, cloth));
    const cord = finish('', 0xa38a61);
    for (const sign of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const z = -1.84 + i * 0.666;
        tube(
          g,
          [new V(sign * 1.02, 1.56, z), new V(sign * 1.005, 1.31, z + 0.31), new V(sign * 1.02, 1.56, z + 0.65)],
          0.014,
          cord,
        );
      }
    for (let j = 0; j < 5; j++) {
      const z = 0.76 - j * 0.61;
      for (const side of [-1, 1]) {
        const end = new V(side * 1.025, 1.54, z);
        tube(g, [end, new V(side * 1.028, 1.42, z + 0.095), new V(side * 1.032, 1.54, z + 0.027)], 0.013, cord);
      }
    }
    fabric.computeVertexNormals();
    g.add(new T.Mesh(fabric, cloth));
    for (let j = 0; j <= 5; j++) {
      const z = -1.89 + j * 0.676;
      tube(
        g,
        Array.from({ length: 17 }, (_, k) => new V(Math.cos((k * pi) / 16) * 1.012, 1.54 + 1.481 * Math.sin((k * pi) / 16), z)),
        0.018,
        j % 5 ? finish('', 0xbc9562) : hide,
      );
    }
  }
  if (hitched)
    for (const side of [-1, 1]) {
      const x = side * 0.526;
      for (const k of [-1, 1]) {
        tube(g, [new V(x + k * 0.24, 0.92, 1.73), new V(x + k * 0.38, 0.865, 3), new V(x + k * 0.38, 1.03, 4.7)], 0.026, hide);
      }
      // Long reins above the draught traces, slack between the brass terrets.
      tube(g, [new V(x * 0.5, 1.61, 1.42), new V(x, 1.38, 3.33), new V(x + 0.29 * side, 1.46, 4.79)], 0.012, hide);
    }
  return batchOf(g);
}
// Soft contact in the penumbra below the axles and the two animals.
// The ordinary sun shadow still tracks the wheel spokes on higher settings.
const occlusion = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 p;void main(){float a=1.-smoothstep(.1,1.,dot(p,p));gl_FragColor=vec4(.023,.013,.008,.46*a);}`,
});
const footprint = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function undercarriage(rig: T.Group, hitched: boolean) {
  function shadow(x: number, z: number, w: number, d: number) {
    const m = new T.Mesh(footprint, occlusion);
    m.position.set(x, 0.036, z);
    m.scale.set(w, 1, d);
    rig.add(m);
  }
  shadow(0, 0, 3.68, 5.92);
  for (const s of [-1, 1]) {
    if (hitched) shadow(s * 0.52, 4.04, 1.72, 3.23);
    for (const e of [-1, 1]) shadow(s * 1.05, e * 1.23, 0.67, 1.11);
  }
}
export function parkedWagon(parent: T.Object3D, x: number, y: number, z: number, yaw: number, covered = true) {
  const rig = body(covered, false),
    rim = wheel();
  for (const s of [-1, 1])
    for (const j of [-1, 1]) {
      const w = rim.clone();
      w.position.set(s * 1.068, 0.677, j * 1.23);
      rig.add(w);
    }
  undercarriage(rig, false);
  rig.position.set(x, y, z);
  rig.rotation.y = yaw;
  parent.add(rig);
  physics.addBox(new V(x, y + 1, z), new V(1.1, 1, 1.81), rig.quaternion);
}
export function freight(root: T.Group) {
  const route = road('kings'),
    at = (x: number) => distanceAlong(route, x, roadZ(x));
  const start = at(203),
    end = at(2564),
    rim = wheel(),
    hood = body(true),
    dray = body(false);
  const horses = new GLTFLoader().loadAsync('/assets/kings-road/draught.glb');
  function make(x: number, dir: number, covered: boolean) {
    const rig = new T.Group(),
      wheels: T.Group[] = [],
      mixers: T.AnimationMixer[] = [];
    rig.name = covered ? 'Covered freight wagon' : 'Cooper’s dray';
    rig.add((covered ? hood : dray).clone());
    for (const s of [-1, 1])
      for (const j of [-1, 1]) {
        const w = rim.clone();
        w.position.set(s * 1.068, 0.677, j * 1.23);
        rig.add(w);
        wheels.push(w);
      }
    root.add(rig);
    rig.visible = false;
    let ready = false;
    void horses
      .then((model) => {
        const scale = 0.414;
        for (const s of [-1, 1]) {
          const h = clone(model.scene);
          h.scale.setScalar(scale);
          h.position.set(s * 0.526, 0.009, 4.18);
          h.traverse((o) => {
            if (o instanceof T.Mesh) {
              const base = o.material as T.MeshStandardMaterial;
              if (base.name.startsWith('Main')) {
                const hide = base.clone();
                hide.color.setHex(s < 0 ? (covered ? 0x996044 : 0x56392c) : covered ? 0x4b3129 : 0xb5825a);
                hide.roughness = 0.67;
                hide.onBeforeCompile = (shader) => {
                  shader.vertexShader =
                    'varying vec3 coat;\n' +
                    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n coat=position*40.;');
                  shader.fragmentShader =
                    'varying vec3 coat;\n' +
                    shader.fragmentShader.replace(
                      '#include <color_fragment>',
                      `#include <color_fragment>
                    float hair=fract(sin(dot(floor(coat*vec3(530.,422.,110.)),vec3(49.,12.,7.)))*2191.);
                    float dapple=sin(coat.x*74.+1.9*sin(coat.z*52.))*sin(coat.y*61.+3.*sin(coat.z*28.));
                    diffuseColor.rgb*=.79+.32*hair+.087*dapple;
                    float y=abs(coat.y);
                    diffuseColor.rgb*=.38+.62*smoothstep(.12,.64,y);
                    if(y>1.44&&abs(coat.z)>1.22)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.57,.46),1.-smoothstep(.008,.032,abs(coat.x+.005*dapple)));`,
                    );
                };
                o.material = hide;
              }
              o.frustumCulled = false;
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          rig.add(h);
          const mixer = new T.AnimationMixer(h),
            clip = model.animations.find((a) => a.name === 'Walk');
          if (clip) {
            const walk = mixer.clipAction(clip);
            walk.play();
            walk.time = s === 1 ? 0.24 : 0;
          }
          mixers.push(mixer);
        }
        undercarriage(rig, true);
        ready = true;
      })
      .catch(() => {
        rig.visible = false;
      });
    let distance = at(x),
      speed = 1.64,
      visible = false;
    let solid: ReturnType<typeof physics.addBox> | undefined;
    const target = new V(),
      orientation = new T.Quaternion(),
      up = new V(0, 1, 0);
    return (dt: number, p: T.Vector3) => {
      const sample = pointAlong(route, distance);
      // Average the tangent through a bend to avoid stepping sideways at polyline joints.
      const behind = pointAlong(route, distance - 4.5),
        ahead = pointAlong(route, distance + 4.5);
      sample.dir.set(ahead.x - behind.x, ahead.z - behind.z).normalize();
      const dx = sample.x + dir * sample.dir.y * 1.94,
        dz = sample.z - dir * sample.dir.x * 1.94;
      const near = Math.hypot(p.x - dx, p.z - dz),
        long = dir * ((p.x - dx) * sample.dir.x + (p.z - dz) * sample.dir.y);
      const stop =
        long > 0 &&
        long < 8.4 &&
        Math.abs((p.x - dx) * sample.dir.y - (p.z - dz) * sample.dir.x) < 1.77 &&
        Math.abs(p.y - rig.position.y) < 3;
      speed = T.MathUtils.damp(speed, stop ? 0 : 1.64, 5, dt);
      distance += dir * speed * dt;
      if (distance > end) distance = start;
      if (distance < start) distance = end;
      rig.visible = ready && near < 335;
      if (solid && (!rig.visible || near > 42)) {
        physics.removeStatic(solid);
        solid = undefined;
      }
      if (!rig.visible) {
        visible = false;
        return;
      }
      const h = walkHeightAt(dx, dz),
        ax = sample.dir.x * dir,
        az = sample.dir.y * dir;
      const fore = walkHeightAt(dx + ax * 3, dz + az * 3),
        aft = walkHeightAt(dx - ax * 1.25, dz - az * 1.25);
      rig.position.set(dx, h + 0.015, dz);
      orientation.setFromAxisAngle(up, Math.atan2(ax, az));
      orientation.multiply(new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -Math.atan2(fore - aft, 4.25)));
      rig.quaternion.slerp(orientation, visible ? 1 - Math.exp(-10 * dt) : 1);
      visible = true;
      for (const w of wheels) w.rotation.x += (speed * dt) / 0.677;
      for (const m of mixers) m.update((dt * speed) / 1.6);
      if(near<27){
        for(const sign of [-1,1]){
          tracks.press(dx+az*sign*1.068,dz-ax*sign*1.068,.21,1);
          tracks.press(dx+4.18*ax+az*sign*.526,dz+4.18*az-ax*sign*.526,.28,.86);
        }
      }
      if (near < 36) {
        target.set(0, 1, 1.66).applyQuaternion(rig.quaternion).add(rig.position);
        if (!solid) solid = physics.addBox(target, new V(1.09, 1, 3.49), rig.quaternion);
        else {
          solid.parent()?.setTranslation(target, false);
          solid.parent()?.setRotation(rig.quaternion, false);
        }
      }
    };
  }
  const train = [
    make(299, 1, true),
    make(305, -1, false),
    make(567, -1, true),
    make(808, 1, true),
    make(852, -1, false),
    make(1058, 1, true),
    make(1398, -1, true),
    make(1460, 1, false),
    make(1728, -1, true),
    make(1992, 1, true),
    make(2140, -1, false),
    make(2312, 1, true),
    make(2470, -1, true),
  ];
  return (dt: number, p: T.Vector3) => {
    for (const tick of train) tick(dt, p);
  };
}
