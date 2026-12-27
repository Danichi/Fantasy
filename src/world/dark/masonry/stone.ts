import * as THREE from 'three';
import { darkSurface } from '../surfaces';

/** The shaft that glows: x, z, radius, height of the light at its foot. */
/** 0 looking down into the shaft from its brink .. 1 standing at the bottom of it */
export const SHAFT_DOWN = { value: 0 };
export const SHAFT = { value: new THREE.Vector4(0, 0, 0.001, -100) };

// Dressed stone in two casts: pale crusted limestone above the old tide line,
// near-black below it, with a broken edge between and black tears run down
// from every ledge. (Vertex colour: tint; alpha: the line's height / 64 m.)
/** Great walls seen whole: a hundred metres off, the tears run together into broad stains, and it is the courses you see. */
const FAR_TEAR = /* glsl */ `float awa=smoothstep(42.,125.,dDist); tear=mix(tear,smoothstep(.46,.80,dN(vec3(vDW.x*.42,vDW.y*.030,vDW.z*.42))*.7+dN(vec3(vDW.x*1.3,vDW.y*.07,vDW.z*1.3))*.38)*flank*.9,awa);`;
const FAR_WALL = /* glsl */ `if(awa>.01){ float cy=vDW.y/1.55, row=floor(cy), fy=fract(cy), px=fwidth(cy), k=awa*flank*(1.-smoothstep(.35,.9,px));
    col*=mix(1.,mix(.74,1.20,smoothstep(.28,.72,dN(vec3(vDW.x*.55,row*5.7+.5,vDW.z*.55)))),k);
    col*=1.-k*.42*(1.-smoothstep(.05,.09+px,min(fy,1.-fy))); }`;
const STONE = /* glsl */ `
{ float tide=vColor.a*SPAN+LOW, n1=dF(vDW*.55+3.), n2=dN(vDW*5.3);
  float up=smoothstep(-.13,.13,vDW.y-tide+(n1-.5)*1.7+(n2-.5)*.30);
  float flank=1.-smoothstep(.25,.7,abs(dBase.y));
  float tear=smoothstep(.50,.80,dN(vec3(vDW.x*2.9,vDW.y*.16,vDW.z*2.9))*.72+dN(vec3(vDW.x*9.,vDW.y*.34,vDW.z*9.))*.36)*flank;
  FAR_TEAR
  float bed=dN(vec3(vDW.x*.6,vDW.y*6.5,vDW.z*.6)+n1*3.);
  vec3 grain=mix(vec3(1.),dHue,.82)*(.80+.40*n2);
  vec3 pale=mix(vec3(.255,.224,.192),vec3(.385,.350,.306),smoothstep(.3,.7,n1))*mix(.86,1.08,bed);
  pale=mix(pale,vec3(.105,.088,.080),tear*.72);
  vec3 black=mix(vec3(.026,.025,.029),vec3(.062,.057,.060),smoothstep(.3,.75,n1*.6+n2*.4));
  black=mix(black,vec3(.13,.118,.108),smoothstep(.62,.80,dN(vec3(vDW.x*3.3,vDW.y*.22,vDW.z*3.3)))*flank*.55);
  col=mix(black,pale,up)*grain;
  FAR_WALL
  // Dirt in the joints. (Across a worn arris the normal blends from one face to the next and comes up short: that is the joint.)
  float seam=smoothstep(.015,.22,1.-length(vDN));
  col*=1.-seam*mix(.62,.30,smoothstep(.2,.8,dn.y));
  // Crusts of lichen, thickest on what faces up.
  if(dDist<70.){ vec2 li=dLichen(vDW)*smoothstep(-.5,.6,dBase.y+.12)*(1.-smoothstep(45.,70.,dDist))*mix(.55,1.,up);
    col=mix(col,vec3(.40,.415,.36)*(.55+.5*dL),li.x*.60); col=mix(col,vec3(.43,.20,.050)*(.6+.5*dL),li.y*.62); }
  // Ash lies along every top.
  float ash=smoothstep(.62,.95,dn.y)*smoothstep(.34,.62,dF(vDW*1.1+7.)+.10);
  col=mix(col,vec3(.128,.114,.108)*(.75+.35*dL),ash*.5);
  dRough=mix(mix(.70,.93,up),.98,ash);
  VEIN
  // Violet, coming up the shaft.
  vec2 sh=vDW.xz-gShaft.xy; float sd=length(sh);
  if(sd<gShaft.z){ float up1=max(0.,vDW.y-gShaft.w); vec3 in1=vec3(-sh/max(sd,.01),0.);
    float facing=clamp(dot(dn,normalize(vec3(-sh.x,-max(up1,1.)*.9,-sh.y)))*.6+.5,0.,1.);
    dGlow+=vec3(.25,.060,.60)*exp(-up1*.21)*facing*(.4+.6*dL)*(up>.5?1.3:.75)*(.9+.1*sin(dkTime*.7))*(1.-gDown*.88);
    // (once you are down there it is firelight, from the fire)
    vec3 to=vec3(-sh.x,gShaft.w+1.9-vDW.y,-sh.y); float d2=dot(to,to);
    dGlow+=gDown*vec3(.30,.105,.86)*col*4.2*max(0.,dot(dn,to)/sqrt(d2)*.85+.15)/(1.+d2*.045)*(.86+.14*sin(dkTime*9.)*sin(dkTime*5.3+1.)); }
}`;

export function courtStone(veins = 0.8, span: readonly [number, number] = [0, 64]) {
  const own = span[0] !== 0; // (a place with great walls)
  return darkSurface({
    scan: 'rock', tile: 2.3, tint: 0xffffff, bump: 1.15, rough: 0.9, pars: 'uniform vec4 gShaft; uniform float gDown;', uniforms: { gShaft: SHAFT, gDown: SHAFT_DOWN },
    extra: STONE.replace('FAR_TEAR', own ? FAR_TEAR : '').replace('FAR_WALL', own ? FAR_WALL : '').replace('SPAN', span[1].toFixed(1)).replace('LOW', `(${span[0].toFixed(1)})`).replace('VEIN', `{ float vn=dVein(vDW+11.,.011)*smoothstep(.55,.70,dN(vDW*.12+40.))*(1.-smoothstep(60.,150.,dDist)); col*=1.-.75*vn; dGlow+=vec3(.20,.09,1.)*vn*${veins.toFixed(2)}; }`),
    mat: { vertexColors: true },
  });
}

/** Ash blown against the feet of things. */
export function ashDrift() {
  return darkSurface({ scan: 'gravel', tile: 3.1, tint: new THREE.Color(0.085, 0.078, 0.076), tint2: new THREE.Color(0.135, 0.121, 0.114), bump: 0.8, rough: 0.98, mat: { vertexColors: true } });
}

/** Grain, turned to stone where it lay. */
export function stoneGrain() {
  return darkSurface({
    scan: 'gravel', tile: 0.62, tint: new THREE.Color(0.27, 0.205, 0.135), tint2: new THREE.Color(0.17, 0.135, 0.10), bump: 1.5, rough: 0.8,
    extra: `{ float g=dN(vDW*vec3(34.,48.,34.)); col*=.62+.7*g; float ash=smoothstep(.75,.98,dn.y)*smoothstep(.5,.66,dF(vDW*1.3)); col=mix(col,vec3(.12,.108,.102),ash*.7); }`,
    mat: { vertexColors: true },
  });
}

/** Bronze a long age in the ash: green crust, brown where it was handled. */
export function oldBronze() {
  return darkSurface({
    scan: 'rock', tile: 0.7, tint: new THREE.Color(0.15, 0.235, 0.185), tint2: new THREE.Color(0.23, 0.145, 0.08), bump: 0.7, rough: 0.55,
    extra: `{ float w=smoothstep(.46,.66,dF(vDW*3.3)); col=mix(col,vec3(.24,.36,.29)*(.6+.5*dL),w*.7); dRough=mix(.42,.86,w); float ash=smoothstep(.7,.95,dn.y)*smoothstep(.45,.6,dF(vDW*1.9)); col=mix(col,vec3(.12,.108,.102),ash*.8); }`,
    mat: { vertexColors: true, metalness: 0.3 },
  });
}

/** The Sunwheels: old gold over bronze, kept bright by the hands that reach for it. */
export function wheelBronze() {
  return darkSurface({
    scan: 'rock', tile: 0.9, tint: new THREE.Color(0.40, 0.225, 0.075), tint2: new THREE.Color(0.17, 0.10, 0.05), bump: 0.5, rough: 0.45,
    extra: `{ float w=smoothstep(.50,.68,dF(vDW*4.1)); col=mix(col,vec3(.13,.17,.13)*(.6+.5*dL),w*.75); dRough=mix(.34,.85,w); dGlow+=vec3(1.,.42,.10)*.020*(1.-w)*(.8+.2*sin(dkTime*.9)); }`,
    mat: { metalness: 0.45 },
  });
}

/** What burns at the bottom of the shaft. */
export function shaftLight() {
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, down: SHAFT_DOWN }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 q; varying float a; attribute float dim; void main(){ q=position.xz; a=dim; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float t, down; varying vec2 q; varying float a;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float r=length(q); float s=n(q*.5+t*.13)*.6+n(q*1.3-t*.21)*.4, ground=step(.9,a);
        // (from above, a boiling glow; from beside it, only what lies on the floor)
        float core=exp(-r*1.15)*mix(3.2,.9,down)*ground; float e=(1.-smoothstep(mix(4.,1.2,down),mix(9.2,5.5,down),r))*(.25+s*.9)*a*mix(1.,ground*.22,down);
        gl_FragColor=vec4(vec3(.36,.085,.92)*e*.55+vec3(1.15,.62,1.8)*core,1.); }`,
  });
  return m;
}
/** The fire itself: tongues of violet standing in the ring of stones, always turned to you. */
export function shaftFire() {
  const n = 5, pos: number[] = [], q: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) { pos.push(Math.cos(i * 2.4) * 0.75 * (i ? 1 : 0), 0, Math.sin(i * 2.4) * 0.75 * (i ? 1 : 0)); q.push(x, y, i); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('q', new THREE.Float32BufferAttribute(q, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 5);
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 q; varying vec3 v; void main(){ v=q; vec4 w=modelMatrix*vec4(position,1.); vec3 e=cameraPosition-w.xyz; vec3 r=normalize(vec3(e.z,0.,-e.x)+1e-5);
      float big=q.z<.5?1.:.55+.12*q.z; w.xyz+=r*q.x*1.5*big; w.y+=q.y*4.6*big; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float t; varying vec3 v;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=v.xy; float s=v.z*17.;
        float a=n(vec2(p.x*1.6+s,p.y*2.2-t*1.7)), b=n(vec2(p.x*4.+s,p.y*4.6-t*3.1));
        p.x+=(a-.5)*1.1*p.y+(b-.5)*.35*p.y;
        float w=.62*pow(1.-p.y,.75)*(.35+smoothstep(0.,.18,p.y)*.75), d=1.-smoothstep(w*.25,w,abs(p.x));
        float f=d*(1.-smoothstep(.55,1.,p.y+(b-.5)*.5))*smoothstep(-.02,.05,p.y);
        gl_FragColor=vec4(vec3(.24,.06,.95)*f*(.38+.4*a)+vec3(.95,.62,1.5)*pow(f*(.55+.6*b),4.)*(1.-p.y)*.9,1.); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'shaft-fire';
  mesh.renderOrder = 6;
  return mesh;
}
