import * as THREE from 'three';
import { darkSurface } from '../surfaces';

/** The shaft that glows: x, z, radius, height of the light at its foot. */
export const SHAFT = { value: new THREE.Vector4(0, 0, 0.001, -100) };

// Dressed stone in two casts: pale crusted limestone above the old tide line,
// near-black below it, with a broken edge between and black tears run down
// from every ledge. (Vertex colour: tint; alpha: the line's height / 64 m.)
const STONE = /* glsl */ `
{ float tide=vColor.a*64., n1=dF(vDW*.55+3.), n2=dN(vDW*5.3);
  float up=smoothstep(-.13,.13,vDW.y-tide+(n1-.5)*1.7+(n2-.5)*.30);
  float flank=1.-smoothstep(.25,.7,abs(dBase.y));
  float tear=smoothstep(.50,.80,dN(vec3(vDW.x*2.9,vDW.y*.16,vDW.z*2.9))*.72+dN(vec3(vDW.x*9.,vDW.y*.34,vDW.z*9.))*.36)*flank;
  float bed=dN(vec3(vDW.x*.6,vDW.y*6.5,vDW.z*.6)+n1*3.);
  vec3 grain=mix(vec3(1.),dHue,.82)*(.80+.40*n2);
  vec3 pale=mix(vec3(.255,.224,.192),vec3(.385,.350,.306),smoothstep(.3,.7,n1))*mix(.86,1.08,bed);
  pale=mix(pale,vec3(.105,.088,.080),tear*.72);
  vec3 black=mix(vec3(.026,.025,.029),vec3(.062,.057,.060),smoothstep(.3,.75,n1*.6+n2*.4));
  black=mix(black,vec3(.13,.118,.108),smoothstep(.62,.80,dN(vec3(vDW.x*3.3,vDW.y*.22,vDW.z*3.3)))*flank*.55);
  col=mix(black,pale,up)*grain;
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
    dGlow+=vec3(.25,.060,.60)*exp(-up1*.21)*facing*(.4+.6*dL)*(up>.5?1.3:.75)*(.9+.1*sin(dkTime*.7)); }
}`;

export function courtStone(veins = 0.8) {
  return darkSurface({
    scan: 'rock', tile: 2.3, tint: 0xffffff, bump: 1.15, rough: 0.9, pars: 'uniform vec4 gShaft;', uniforms: { gShaft: SHAFT },
    extra: STONE.replace('VEIN', `{ float vn=dVein(vDW+11.,.011)*smoothstep(.55,.70,dN(vDW*.12+40.))*(1.-smoothstep(60.,150.,dDist)); col*=1.-.75*vn; dGlow+=vec3(.20,.09,1.)*vn*${veins.toFixed(2)}; }`),
    mat: { vertexColors: true },
  });
}

/** Ash blown against the feet of things. */
export function ashDrift() {
  return darkSurface({ scan: 'gravel', tile: 3.1, tint: new THREE.Color(0.085, 0.078, 0.076), tint2: new THREE.Color(0.135, 0.121, 0.114), bump: 0.8, rough: 0.98, mat: { vertexColors: true } });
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
    uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 q; varying float a; attribute float dim; void main(){ q=position.xz; a=dim; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float t; varying vec2 q; varying float a;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float r=length(q); float s=n(q*.5+t*.13)*.6+n(q*1.3-t*.21)*.4;
        float core=exp(-r*1.15)*3.2*step(.9,a); float e=(1.-smoothstep(4.,9.2,r))*(.25+s*.9)*a;
        gl_FragColor=vec4(vec3(.36,.085,.92)*e*.55+vec3(1.15,.62,1.8)*core,1.); }`,
  });
  return m;
}
