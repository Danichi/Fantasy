import * as T from 'three';
import { mulberry32 } from '../../core/math';

// One repeat covers 3.8 m. The smooth base coat wraps, while fractures and
// overlapping strokes stay inside a margin so the tile never cuts a crack.
function coat() {
  const n = 1024,
    rng = mulberry32(347),
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#888';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 2700; i++) {
    const x = 70 + rng() * 884,
      y = 70 + rng() * 884,
      r = 4 + rng() ** 2 * 56;
    c.save();
    c.translate(x, y);
    c.rotate(rng() * 3.14);
    c.beginPath();
    c.ellipse(0, 0, r, r * (0.15 + rng() * 0.45), 0, 0, Math.PI * 2);
    c.fillStyle = rng() < 0.52 ? '#fafafa19' : '#26180914';
    c.fill();
    c.strokeStyle = '#fff2';
    c.lineWidth = 0.85;
    c.stroke();
    c.restore();
  }
  function split(x: number, y: number, a: number, l: number, branch: boolean) {
    const p = new Path2D();
    p.moveTo(x, y);
    for (let j = 0; j < l; j++) {
      const b = a + (rng() - 0.5) * 1.86;
      x += Math.sin(b) * 5;
      y += Math.cos(b) * 5;
      if (x < 5 || x > 1019 || y < 5 || y > 1019) break;
      p.lineTo(x, y);
      if (branch && rng() < 0.096) split(x, y, a + 1.16, 5 + rng() * 10, false);
    }
    c.save();
    c.translate(1, 1);
    c.strokeStyle = '#ffffff88';
    c.lineWidth = 2;
    c.stroke(p);
    c.restore();
    c.strokeStyle = '#28190f3a';
    c.lineWidth = 4;
    c.stroke(p);
    c.strokeStyle = '#120a05bc';
    c.lineWidth = branch ? 1.45 : 0.75;
    c.stroke(p);
  }
  for (let j = 0; j < 11; j++) split(80 + rng() * 860, 50 + rng() * 800, rng() * 3 - 1.5, 16 + rng() * 32, true);
  for (let j = 0; j < 25000; j++) {
    c.fillStyle = rng() < 0.5 ? '#fff5' : '#22170762';
    c.fillRect(rng() * n, rng() * n, 1 + rng(), 1);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
// Old mineral paint. The sloping border and flowering sprigs fit the four timber bays.
function herbPanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 768;
  const c = canvas.getContext('2d')!;
  c.translate(768, 768);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, -1);
    c.strokeStyle = '#9e4430';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(0, 29);
    c.lineTo(684, 29);
    c.lineTo(14, 699);
    c.stroke();
    for (let x = 40; x < 645; x += 32) {
      c.fillStyle = '#945529';
      c.beginPath();
      c.moveTo(x, 38);
      c.lineTo(x + 9, 46);
      c.lineTo(x, 54);
      c.lineTo(x - 9, 46);
      c.fill();
    }
    for (let j = 0; j < 2; j++) {
      c.save();
      c.translate(117 + 226 * j, 64);
      c.scale(1, j ? 0.56 : 1);
      c.strokeStyle = '#526137';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-57, 182, 43, 244, 0, 431);
      c.stroke();
      for (let i = 0; i < 10; i++) {
        const h = 18 + i * 38,
          dir = i % 2 ? 1 : -1;
        c.save();
        c.translate(-14 * Math.sin(h / 68), h);
        c.scale(dir, 1);
        c.fillStyle = i % 3 ? '#465b35' : '#69703c';
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(8, 43, 76, 56);
        c.quadraticCurveTo(60, 7, 0, 0);
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = '#bb9e57';
        c.beginPath();
        c.moveTo(1, 2);
        c.lineTo(59, 43);
        c.stroke();
        c.restore();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.beginPath();
        c.fillStyle = '#a93426';
        c.ellipse(Math.cos(a) * 26, 440 + Math.sin(a) * 26, 24, 10, a, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#b67325';
      c.beginPath();
      c.arc(0, 440, 14, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function limewash(m: T.MeshStandardMaterial, key: string) {
  const mural = key === 'herbalist';
  let paint: T.Texture | undefined;

  let relief: T.Texture | undefined;
  m.normalScale.setScalar(1.65);
  m.onBeforeCompile = (s) => {
    if (mural) s.uniforms.paint = { value: (paint ??= herbPanel()) };
    s.uniforms.lime = { value: (relief ??= coat()) };
    s.vertexShader =
      'varying vec2 motif; varying vec2 panel;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
 motif=position.xy+vec2(.5,0.);
 vec3 localWall=(instanceMatrix*vec4(position,1.)).xyz;
 vec3 face=abs(mat3(instanceMatrix)*normal);
 panel=face.y>max(face.x,face.z)?localWall.xz:face.x>face.z?localWall.zy:localWall.xy;
 panel.x+=floor(dot(localWall,normalize(face))+.5)*.63;
 vMapUv=vNormalMapUv=vRoughnessMapUv=panel/1.48;`,
      );
    s.fragmentShader =
      (mural ? 'uniform sampler2D paint;' : '') +
      'varying vec2 motif;uniform sampler2D lime; varying vec2 panel;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
 float patina=texture2D(lime,panel/3.8).r-.52;
 float stain=texture2D(lime,panel*vec2(.95,.22)+.38).r-.52;
 float above=${key === 'wall' ? 'mod(panel.y,3.35)' : 'motif.y*1.9+.53'};
 float damp=1.-smoothstep(.52,.91,above+stain*.56);
 float soot=smoothstep(2.86,3.23,above+patina*.32);
 ${
   mural
     ? `vec4 ink=texture2D(paint,motif);
 diffuseColor.rgb*=mix(vec3(1.),ink.rgb,ink.a*clamp(.82-patina*1.6-stain*.9,.12,.97));`
     : ''
 }
 diffuseColor.rgb*=clamp(1.36+patina*1.62+stain*.78,.35,1.96);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.38,.27),clamp(damp+soot*.76,0.,1.));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
 vec2 slope=vec2(dFdx(patina),dFdy(patina));
 normal=normalize(normal-vec3(slope*.88,0.));`,
        );
  };
}
