import * as T from 'three';
import { Kit, V, pi, dark, oak, gold, iron, honey } from './kit';
export function flowers(k: Kit, x: number, y: number, z: number, c: number) {
  k.put('pot', 'stone', 0xc7794c, x, y + 0.2, z, 0.48, 0.42, 0.48);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      l = 0.17 + 0.25 * k.rng(),
      dx = Math.cos(a) * l,
      dz = Math.sin(a) * l,
      h = 0.52 + k.rng() * 0.32;
    k.beam(new V(x, y + 0.36, z), new V(x + dx, y + h, z + dz), 0.011, 0x718449, 'plain');
    k.put('ball', 'plain', 0x63813f, x + dx * 0.64, y + h - 0.105, z + dz * 0.66, 0.094, 0.26, 0.044, 0.8, a);
    for (let j = 0; j < 5; j++)
      k.put(
        'ball',
        'plain',
        c,
        x + dx + Math.cos(j * 1.257) * 0.038,
        y + h,
        z + dz + Math.sin(j * 1.257) * 0.038,
        0.064,
        0.054,
        0.065,
      );
    k.put('ball', 'plain', 0xffc857, x + dx, y + h + 0.022, z + dz, 0.044, 0.044, 0.044);
  }
}

export function hearth(k: Kit, fire: T.Group, updates: ((t: number, w: number) => void)[]) {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 pos; void main(){pos=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time;varying vec2 pos;
 float hash(vec2 p){return fract(sin(dot(p,vec2(73.3,91.7)))*4165.3);}
 float n(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
 void main(){
 float h=pos.y,x=pos.x*2.-1.;
 vec2 p=vec2(x*5.,h*3.-time*2.);
 float v=n(p+vec2(.8*n(.64*p),0.))+.41*n(p*2.37)+.16*n(p*4.6);
 float f=v-.91*h-.55*x*x;
 float a=smoothstep(.14,.47,f)*(1.-smoothstep(.66,1.,h))*smoothstep(0.,.12,h)*(1.-smoothstep(.77,1.,abs(x)));
 gl_FragColor=vec4(mix(vec3(1.6,.13,.008),vec3(3.,1.45,.19),smoothstep(.34,1.,f)),a);
 }`,
  });
  for (let j = -1; j <= 1; j++) {
    const mesh = new T.Mesh(new T.PlaneGeometry(1.74, 1.14), m);
    mesh.position.set(0, 0.44, 0.13 + j * 0.13);
    mesh.rotation.y = j * 0.23;
    fire.add(mesh);
  }
  updates.push((t) => (m.uniforms.time.value = t));
  for (let i = 0; i < 44; i++)
    k.put(
      'ball',
      i % 4 ? 'metal' : 'lit',
      0x2c1b17,
      fire.position.x + 1.6 * (k.rng() - 0.5),
      0.43 + 0.13 * k.rng(),
      fire.position.z + k.rng() * 0.42,
      0.17,
      0.12,
      0.15,
    );
}
function sign(k: Kit) {
  const p = k.plot,
    z = p.d + (p.kind === 'merchant' ? 3 : p.kind === 'inn' ? 2.48 : 1.17),
    x = p.w - 1.04;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = p.kind === 'cottage' ? '#28382c' : p.kind === 'inn' ? '#582b28' : '#232629';
  c.fillRect(0, 0, 512, 512);
  c.strokeStyle = c.fillStyle = '#f8cd79';
  c.lineWidth = 8;
  c.strokeRect(12, 12, 488, 488);
  c.lineWidth = 2;
  c.strokeRect(23, 23, 466, 466);
  c.lineCap = 'round';
  c.translate(256, 200);
  c.lineWidth = 12;
  function line(...pts: number[]) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
  }
  if (p.kind === 'inn') {
    for (const s of [-1, 1]) {
      line(s * 12, 95, s * 42, 29, s * 80, 0, s * 131, -59, s * 133, -116);
      line(s * 88, -10, s * 68, -85, s * 81, -126);
      line(s * 120, -45, s * 165, -52, s * 185, -73);
      line(s * 43, 32, s * 97, 36, s * 62, 53);
    }
    line(-41, 35, -19, 117, 19, 117, 41, 35);
  } else if (p.kind === 'forge') {
    c.fill(
      new Path2D('M-174 -32 L164 -32 Q134 18 70 26 L49 87 L95 120 L-96 120 L-47 87 L-66 20 Q-161 16 -174 -32'),
    );
    line(-98, -64, 77, -111);
    line(48, -134, 62, -80);
  } else if (p.kind === 'merchant') {
    line(-72, 118, 72, 118);
    line(0, 110, 0, -132);
    line(-148, -76, 148, -76);
    for (const s of [-1, 1]) {
      const u = s * 116;
      line(u - 54, 50, u, -76, u + 54, 50, u - 54, 50);
      c.beginPath();
      c.arc(u, 50, 54, 0, pi);
      c.fill();
    }
  } else {
    line(0, 104, 0, -120);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.ellipse(s * 39, i * 48 - 98, 46, 16, s * -0.77, 0, 2 * pi);
        c.fill();
      }
  }
  c.textAlign = 'center';
  c.font = 'bold 46px Georgia, serif';
  c.fillText(
    { cottage: 'Herbalist', merchant: 'Fine Goods', forge: 'Ironworks', inn: 'Golden Stag', street: '' }[p.kind],
    0,
    221,
    414,
  );
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const panel = new T.Mesh(
    new T.BoxGeometry(0.094, 1.05, 1.05),
    new T.MeshStandardMaterial({ map, roughness: 0.63 }),
  );
  panel.position.set(x, 2.96, z);
  panel.castShadow = true;
  p.root.add(panel);
  k.box('metal', iron, x, 3.75, (p.d + z + 0.7) / 2, 0.087, 0.09, z - p.d + 0.7);
  for (const u of [-0.34, 0.34]) k.put('ring', 'metal', gold, x, 3.61, z + u, 0.14, 0.34, 0.3, 0, pi / 2);
  k.beam(new V(x, 3.69, z + 0.29), new V(x, 3.13, p.d), 0.058, iron, 'metal');
}
export function detail(k: Kit) {
  sign(k);
  if (k.plot.kind === 'inn') runner(k, 0, 0.5, 1.94, 4.46);
  if (k.plot.kind === 'merchant') runner(k, 0.43, 0.57, 1.39, 3.85);
  const p = k.plot,
    d = p.d,
    w = p.w;
  if (p.kind === 'inn') {
    // Projecting carved balcony facing the road.
    p.block(0, d + 1.66, 9.4, 0.14, 3.35, 1.12);
    for (const s of [-1, 1]) p.block(s * 4.54, d + 0.86, 0.12, 1.7, 3.35, 1.12);
    k.box('floor', oak, 0, 3.24, d + 0.86, 9.32, 0.22, 1.7);
    for (const s of [-1, 1]) {
      k.box('wood', oak, 0, 3.93 + s * 0.42, d + 1.66, 9.4, 0.119, 0.143);
      k.box('wood', oak, 4.54 * s, 3.89, d + 0.86, 0.112, 1.05, 1.65);
      for (const u of [1.86, 4.49]) {
        k.box('wood', oak, u * s, 2.17, d + 1.53, 0.219, 4.34, 0.219);
        p.block(u * s, d + 1.53, 0.23, 0.23);
        k.beam(new V(u * s, 2.29, d + 1.54), new V((u - 0.82) * s, 3.21, d + 1.54), 0.164);
      }
    }
    for (let j = -9; j <= 9; j++) {
      k.put('rod', 'wood', honey, j * 0.49, 3.94, d + 1.66, 0.094, 0.88, 0.094);
      if (j % 3 === 0) k.wheel(j * 0.49, 3.92, d + 1.74, 0.57);
    }
    for (let j = -3; j <= 3; j++) k.beam(new V(j * 1.31, 3.14, d), new V(j * 1.31, 3.14, d + 1.79), 0.154);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = -2.66 + i * 0.34,
          y = 0.927,
          z = s === 1 ? 3.85 : -3.76;
        k.put('rod', 'wall', 0xf3c783, x, y, z, 0.25, 0.065, 0.25);
        k.put('ball', 'plain', i % 2 ? 0xa83820 : 0xe2a745, x, y + 0.068, z, 0.144, 0.125, 0.132);
      }
    }
  }
  if (p.kind === 'cottage') {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const x = s * (1.32 + i * 0.55),
          z = d + 1.84;
        k.put('rod', 'bark', oak, x, 0.43, z, 0.093, 0.88 + 0.13 * k.rng(), 0.093);
        if (i < 6) flowers(k, x, 0, z - 0.39, i % 2 ? 0x76549b : 0xa8432a);
      }
      for (let j = 0; j < 9; j++)
        k.put('rod', 'bark', honey, s * 2.99, 0.087 + j * 0.07, d + 1.84, 0.066, 3.38, 0.066, 0, 0, pi / 2);
      p.block(s * 2.99, d + 1.84, 3.39, 0.14);
    }
    for (let i = 0; i < 10; i++) {
      const x = -3.65 + i * 0.24,
        z = 1.38 + 0.21 * Math.sin(i);
      k.beam(new V(x, 3.31, z), new V(x, 2.76, z), 0.014, honey);
      for (let j = 0; j < 8; j++)
        k.put(
          'ball',
          'plain',
          [0x9a8142, 0x57743a, 0x8d639a][i % 3],
          x + 0.08 * Math.sin(j * 1.5),
          2.56 + k.rng() * 0.14,
          z + 0.08 * Math.cos(j * 1.5),
          0.065,
          0.32,
          0.051,
          0.19,
          j,
        );
    }
    k.box('wood', oak, -2.54, 3.27, 1.38, 3.26, 0.17, 0.61);
    runner(k, 0, 0.16, 1.65, 3.24);
  }
  if (p.kind === 'forge') {
    for (const s of [-1, 1]) {
      const x = 1.87 + s * 0.46;
      k.box('wood', oak, x, 0.48, 2.7, 0.109, 0.95, 0.137);
    }
    k.put('rod', 'granite', 0xc3b49a, 1.87, 0.94, 2.7, 1.21, 0.23, 1.21, 0, 0, pi / 2);
    k.put('rod', 'metal', iron, 1.87, 0.94, 2.7, 0.105, 1.3, 0.105, 0, 0, pi / 2);
    p.block(1.87, 2.7, 1.18, 1.22);
    k.box('wood', oak, -w + 0.22, 1.26, 0, 0.19, 0.22, 2.5);
    for (let j = 0; j < 6; j++) {
      const z = -1 + j * 0.4;
      k.put('rod', 'wood', honey, -w + 0.39, 0.67, z, 0.055, 1.28, 0.055);
      k.box('metal', gold, -w + 0.39, 1.19, z, 0.07, 0.082, 0.32);
      k.put('round', 'metal', 0x9faeb2, -w + 0.39, 1.72, z, 0.044, 0.95, 0.124);
    }
  }
  // Ground-hugging ivy and small leaf clusters along the sunward timbers.
  for (const side of [-1, 1]) {
    const x = side * (w - 0.09),
      z = d + 0.226;
    for (let i = 0; i < 86; i++) {
      const h = i * 0.036,
        off = Math.sin(h * 4) * 0.13;
      k.put(
        'ball',
        'plain',
        i % 2 ? 0x5c7436 : 0x829640,
        x + off + 0.28 * (k.rng() - 0.5),
        h,
        z + 0.13 * k.rng(),
        0.14,
        0.217,
        0.042,
        0.52,
        k.rng() * pi,
        i,
      );
    }
  }
}

// Verge stones, fallen leaves and distant skyline are outside the building kit.
export function district(k: Kit) {
  const random = k.rng;
  for (let i = 0; i < 900; i++) {
    const s = i % 2 ? -1 : 1,
      z = random() * 48 - 29;
    const x = s * (4.04 - random() ** 3 * 2.8);
    if (i % 3 === 0) {
      const a = random() * pi;
      k.put('ball', 'plain', i % 5 ? 0xb3772f : 0xcfa445, x, 0.008, z, 0.06, 0.012, 0.147, 0.11, a, 0.14);
    } else {
      const l = 0.019 + 0.086 * random();
      k.put('ball', 'stone', i % 2 ? 0xe6ccab : 0x8e826b, x, 0.002, z, l, l * 0.39, l * 0.81, 0, random() * pi);
    }
  }
  for (let i = 0; i < 170; i++) {
    const a = random() * pi * 2,
      r = 2.6 * Math.sqrt(random());
    k.put(
      'ball',
      'plain',
      i % 3 ? 0x537532 : 0x81a34c,
      r * Math.sin(a),
      0.28,
      -21 + r * Math.cos(a),
      0.5,
      0.61,
      0.48,
    );
  }
  // Distant steeple and adjoining nave above the tree line.
  const tower = -9;
  k.box('wall', 0xfadcae, tower, 8, -57, 5.6, 22, 5.6);
  k.box('stone', 0xe9cb9b, tower, 19, -57, 6.28, 0.61, 6.28);
  for (const s of [-1, 1]) {
    k.box('wood', dark, tower + s * 2.5, 15, -54.19, 0.22, 8, 0.25);
    k.box('plain', 0x342c29, tower + s * 1.02, 16.5, -54.14, 1.24, 3.5, 0.11);
    k.put('ball', 'plain', 0x342c29, tower + s * 1.02, 18.16, -54.14, 1.24, 1.24, 0.13);
    k.box('slate', 0x91a0ab, tower + s * 1.77, 21.85, -57, 7.04, 0.29, 7.23, 0, 0, (-s * pi) / 3);
  }
  k.put('rod', 'metal', gold, tower, 25, -57, 0.16, 2.26, 0.16);
  k.put('ball', 'metal', gold, tower, 26.07, -57, 0.61, 0.61, 0.61);
  for (let i = 0; i < 34; i++) {
    const x = -155 + i * 9.2;
    k.put(
      'ball',
      'grass',
      i % 3 ? 0x9bb48a : 0xaeb395,
      x,
      -4,
      -121 + 18 * random(),
      51,
      48 + random() * 37,
      65,
      0,
      0,
      0.31 * Math.sin(i),
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (7 + i * 1.69),
        z = 15 + s * 0.36;
      k.put('ball', 'plain', 0x556e2b, x, 0.37, z, 2.04, 0.89, 1.36);
      for (let j = 0; j < 52; j++) {
        const a = 2 * pi * random();
        k.put(
          'ball',
          'plain',
          j % 4 ? 0x6f872d : 0x9caa44,
          x + Math.sin(a) * 0.89,
          0.32 + random() * 0.52,
          z + 0.66 * Math.cos(a),
          0.26,
          0.4,
          0.23,
          0.35,
          j,
        );
      }
    }
  }
}
export function eaves(k: Kit, updates: ((t: number, w: number) => void)[], rain: () => number) {
  const p = k.plot,
    w = p.w,
    d = p.d;
  const cottage = p.kind === 'cottage',
    shop = p.kind === 'merchant';
  const top = (shop ? 3 : p.kind === 'inn' ? 2 : 1) * 3.35;
  const edge = w + (cottage ? 0.88 : 0.66),
    h = top - (cottage ? 0.79 : shop ? 0.61 : 0.41);
  for (const s of [-1, 1]) {
    const x = s * edge;
    k.box('wood', oak, x, h, 0, 0.14, 0.15, d * 2 + 1.4);
    if (cottage) {
      for (let j = 0; j < 260; j++) {
        const z = k.rng() * (d * 2 + 1.4) - d - 0.7;
        k.box(
          'plain',
          j % 2 ? 0xc8975b : 0x986535,
          x,
          0.06 + h + k.rng() * 0.144,
          z,
          0.031,
          0.29 + k.rng() * 0.26,
          0.037,
          0,
          0,
          0.55 * s,
        );
      }
    } else {
      k.put('rod', 'metal', 0x6a5544, x, h - 0.02, 0, 0.17, 2 * d + 1.5, 0.17, pi / 2);
      for (const z of [-d, d]) k.beam(new V(s * w, h - 0.3, z), new V(x, h - 0.1, z), 0.091, oak);
    }
    const drops = new T.InstancedMesh(k.lib.shape('rod'), k.lib.get('glass'), 55);
    k.root.add(drops);
    drops.frustumCulled = false;
    const transform = new T.Matrix4();
    updates.push((t) => {
      drops.visible = rain() > 0.03;
      if (!drops.visible) return;
      for (let j = 0; j < 55; j++) {
        const v = (t * 1.2 + j * 0.618) % 1;
        transform
          .makeScale(0.019, 0.16 + v * 0.281, 0.019)
          .setPosition(x + s * (0.08 + 0.16 * v), h * (1 - v * v), Math.sin(j * 51) * (d + 0.61));
        drops.setMatrixAt(j, transform);
      }
      drops.instanceMatrix.needsUpdate = true;
    });
  }
}

// One woven pattern per house, with the borders aligned to the room.
export function runner(k: Kit, x: number, z: number, w: number, length: number) {
  const cloth = document.createElement('canvas');
  cloth.width = 512;
  cloth.height = 1024;
  const ctx = cloth.getContext('2d')!;
  ctx.fillStyle = k.plot.kind === 'inn' ? '#722d25' : '#37484c';
  ctx.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 6; i++) {
    const a = 7 + i * 6;
    ctx.strokeStyle = ['#38252a', '#c8934e', '#d0b274'][i % 3];
    ctx.lineWidth = i % 2 ? 2 : 5;
    ctx.strokeRect(a, a, 512 - 2 * a, 1024 - 2 * a);
  }
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 4; i++) {
      const x = 98 + i * 105,
        y = 90 + j * 105;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(pi / 4);
      for (let n = 0; n < 4; n++) {
        ctx.fillStyle = ['#291e1c', '#c28c54', '#692f23', '#d8be81'][n];
        const r = [34, 29, 24, 7][n];
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      ctx.restore();
    }
  for (let i = 0; i < 1024; i += 2) {
    ctx.fillStyle = 'rgba(10,6,4,.17)';
    ctx.fillRect(0, i, 512, 1);
  }
  const map = new T.CanvasTexture(cloth);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const rug = new T.Mesh(new T.PlaneGeometry(w, length), new T.MeshStandardMaterial({ map, roughness: 1 }));
  rug.rotation.x = -pi / 2;
  rug.position.set(x, 0.006, z);
  rug.receiveShadow = true;
  k.root.add(rug);
  for (const s of [-1, 1])
    for (let i = 0; i < 50; i++)
      k.box(
        'plain',
        0xd9bb7c,
        x + ((i - 24.5) * w) / 51,
        0.003,
        z + s * (length * 0.5 + 0.026),
        0.014,
        0.008,
        0.067 + k.rng() * 0.048,
      );
}

export function charter(k: Kit, i: number, x: number, y: number, z: number) {
  const parchment = document.createElement('canvas');
  parchment.width = 256;
  parchment.height = 320;
  const ctx = parchment.getContext('2d')!;
  ctx.fillStyle = '#ebd2a0';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#976849';
  ctx.strokeRect(12, 12, 232, 296);
  ctx.fillStyle = '#402818';
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px Georgia,serif';
  ctx.fillText(
    [
      'Watch Order',
      'Lost Hound',
      'Mill Repairs',
      'Night Patrol',
      'Caravan',
      'Harvest Fair',
      'Herbs Wanted',
      'Room Rates',
    ][i],
    128,
    117,
    216,
  );
  ctx.font = '16px Georgia,serif';
  if (i === 0) {
    ['One tempered blade', 'for the town watch', 'Eight crowns', 'on delivery'].forEach((line, n) =>
      ctx.fillText(line, 128, 158 + 27 * n),
    );
  } else for (let j = 0; j < 8; j++) ctx.fillRect(36, 150 + j * 13, 95 + k.rng() * 89, 3);
  ctx.font = 'italic 16px Georgia,serif';
  ctx.fillText('Elder Glen', 128, 287);
  const map = new T.CanvasTexture(parchment);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const page = new T.Mesh(new T.PlaneGeometry(0.377, 0.454), new T.MeshStandardMaterial({ map }));
  page.position.set(x, y, z);
  page.rotation.y = pi;
  page.rotateZ(0.08 * Math.sin(i));
  page.receiveShadow = true;
  k.root.add(page);
}
