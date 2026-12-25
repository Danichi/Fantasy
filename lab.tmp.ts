import './src/render/stylize';
import * as T from 'three';
import { physics } from './src/physics/physics';
import * as fieldsMod from './src/world/glen/fields';
import { crops } from './src/world/glen/crops';
import { farmstead } from './src/world/glen/farmstead';
import { surveyHeightAt } from './src/world/terrainHeight';
import { inValley, valleyHeight, valleyRoad } from './src/world/glen/layout.js';
import { fieldAt } from './src/world/glen/cropland';
import { openView, closeView } from './src/render/view';
(async () => {
  await physics.init();
  const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(1280, 720); document.body.append(R.domElement);
  R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true;
  const s = new T.Scene(); s.background = new T.Color(0xa9d3ec); s.fog = new T.Fog(0xa9d3ec, 140, 850);
  const sun = new T.DirectionalLight(0xfff1d6, 3.6), hemi = new T.HemisphereLight(0xa9c7ee, 0x6d6a4a, 0.95); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  s.add(sun, sun.target, hemi);
  const f = fieldsMod.prepareFields(); f.finish();
  const root = new T.Group(); s.add(root); const step = crops(root); farmstead(root);
  const g0 = (x: number, z: number) => (inValley(x, z) ? valleyHeight(x, z) : surveyHeightAt(x, z)), done = new Set<string>();
  const ground = (cx: number, cz: number) => { const k = Math.round(cx / 60) + ',' + Math.round(cz / 60); if (done.has(k)) return; done.add(k);
    const n = 130, S = 2, g = new T.BufferGeometry(), p: number[] = [], c: number[] = [], ix: number[] = [], x0 = Math.round(cx / 2 - n / 2) * 2, z0 = Math.round(cz / 2 - n / 2) * 2;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + i * S, z = z0 + j * S; p.push(x, g0(x, z), z); const w = inValley(x, z) && valleyRoad(x, z) < 0.4 ? [0.4, 0.3, 0.2] : fieldAt(x, z) ? [0.42, 0.26, 0.08] : [0.16, 0.24, 0.05]; c.push(...w); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = true; s.add(m); };
  const cam = new T.PerspectiveCamera(60, 16 / 9, 0.1, 1500);
  (window as any).lab = async (x: number, z: number, dy: number, tx: number, tz: number, ty: number, hour: number) => {
    ground(tx, tz); ground(x, z);
    cam.position.set(x, g0(x, z) + dy, z); cam.lookAt(tx, g0(tx, tz) + ty, tz); cam.updateMatrixWorld();
    const late = hour > 15; sun.color.set(late ? 0xffc27a : 0xfff1d6); sun.intensity = late ? 3 : 3.6;
    const dir = late ? new T.Vector3(-0.9, 0.34, 0.25) : new T.Vector3(0.55, 0.75, 0.35); sun.target.position.set(tx, g0(tx, tz), tz); sun.position.copy(sun.target.position).addScaledVector(dir.normalize(), 160); sun.target.updateMatrixWorld();
    const p = new T.Vector3(x + (x - tx) * 0.02, g0(x, z), z); for (let i = 0; i < 700; i++) step(p);
    fieldsMod.fieldTime.value = 7;
    R.info.autoReset = true; openView(s, cam, false); R.render(s, cam); closeView(s);
    const list: any = {}; root.traverse((o: any) => { if (o.isMesh && o.visible && o.geometry.instanceCount > 0 && isFinite(o.geometry.instanceCount)) list[o.name] = [o.geometry.instanceCount, Math.round((o.geometry.instanceCount * o.geometry.attributes.position.count) / 3000) + 'k']; });
    return JSON.stringify({ tris: R.info.render.triangles, calls: R.info.render.calls, list });
  };
  (window as any).labReady = 1;
})();
