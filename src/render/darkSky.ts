import * as THREE from 'three';
import { G } from '../core/settings';

// The sky of the Dark (docs/design/explorable-dark.md). It keeps the living
// world's hours: by day a crimson overcast with a small pale sun low in it, by
// night nothing at all - black, no stars, no moon - but one vast burning red
// sun. The sun never sets here. It only swells and dims, swinging slowly back
// and forth over the north-west, so the land is always lit from low down.

/** Shared by everything drawn in the Dark (sky, ground, trees, stone, water). */
export const DARK_U = {
  /** 0 the Dark's day .. 1 its night */
  dkNight: { value: 0 },
  dkSun: { value: new THREE.Vector3(-0.55, 0.16, -0.82).normalize() },
  dkTime: { value: 0 },
};

const DEG = Math.PI / 180;
/** Where the Dark's sun hangs at an hour: it swings, it never sets. */
export function darkSunDir(hour: number, night: number, out = new THREE.Vector3()) {
  const swing = Math.sin(((hour - 6) / 24) * Math.PI * 2); // out by noon, back by midnight
  const az = (-124 + swing * 20) * DEG; // (atan2(z, x): -90 is north, 180 west)
  const elev = THREE.MathUtils.lerp(9.5 + swing * 1.5, 19, night) * DEG;
  return out.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)).normalize();
}

export const darkSkyGL = /* glsl */ `
uniform float dkNight, dkTime;
uniform vec3 dkSun;
float skH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float skN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(skH(i),skH(i+vec2(1,0)),f.x),mix(skH(i+vec2(0,1)),skH(i+vec2(1,1)),f.x),f.y); }
float skF(vec2 p,int n){ float a=.5,s=0.,w=0.; for(int i=0;i<n;i++){ s+=a*skN(p); w+=a; a*=.52; p=mat2(1.62,1.18,-1.18,1.62)*p+vec2(3.1,7.7); } return s/w; }
float skH3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float skN3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(skH3(i),skH3(i+vec3(1,0,0)),f.x),mix(skH3(i+vec3(0,1,0)),skH3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(skH3(i+vec3(0,0,1)),skH3(i+vec3(1,0,1)),f.x),mix(skH3(i+vec3(0,1,1)),skH3(i+vec3(1,1,1)),f.x),f.y),f.z); }

// Deck of cloud on a flat ceiling: billows overhead, drawn out into bars toward the horizon.
float skDeck(vec2 p,int n){
  vec2 warp=vec2(skN(p*.7+4.),skN(p*.7+19.))-.5;
  return skF(p+warp*1.1,n);
}
/** The crimson day, without its sun. */
vec3 crimsonSky(vec3 d,int n){
  float y=max(d.y,0.);
  vec2 flatD=normalize(d.xz+1e-5), flatS=normalize(dkSun.xz);
  float side=.5+.5*dot(flatD,flatS), g=max(dot(d,dkSun),0.);
  vec3 col=mix(vec3(.235,.040,.040),vec3(.150,.020,.026),smoothstep(0.,.22,y));
  col=mix(col,vec3(.052,.011,.018),smoothstep(.16,.85,y));
  col*=mix(.40,1.12,side*side);
  col+=vec3(1.,.13,.085)*pow(g,9.)*.13+vec3(1.,.24,.13)*pow(g,90.)*.24;
  // Two decks. The high one is thin and lit clean through; the low one is thick and dark, with smouldering rims.
  vec2 wind=vec2(dkTime*.0021,-dkTime*.0013);
  float away=1.-smoothstep(0.,.07,y); // (bars melt into the dust before they can crowd the skyline)
  vec2 hi=d.xz/(y+.20)*.92+wind*.6+11.;
  float wisps=smoothstep(.36,.80,skDeck(hi*vec2(1.,1.5),n))*(1.-away);
  vec3 lit=mix(vec3(.130,.020,.026),vec3(.56,.090,.068),pow(side,3.)*(1.-smoothstep(.1,.75,y)*.55));
  col=mix(col,lit,wisps*.55);
  vec2 lo=d.xz/(y+.26)*1.30-wind;
  float cover=mix(.47,.40,smoothstep(.05,.6,y))+.05*(1.-side);
  float b=skDeck(lo,n);
  float body=smoothstep(cover,cover+.30,b);
  float ahead=skDeck(lo+flatS*.24,max(2,n-2)); // the way to the sun: is it open?
  float rim=clamp((b-ahead)*3.4+.26,0.,1.)*(1.-smoothstep(.45,1.,body)*.8);
  vec3 thick=mix(vec3(.020,.0065,.0105),vec3(.062,.014,.019),skN(lo*2.7));
  thick=mix(thick,lit*.9,rim*mix(.30,.9,side*side));
  col=mix(col,thick,body*mix(.35,.90,smoothstep(.015,.22,y)));
  // Dust along the skyline.
  col=mix(col,mix(vec3(.085,.020,.026),vec3(.335,.062,.050),pow(side,3.)),(1.-smoothstep(0.,.13,y))*.66);
  return col;
}
/** The sun: a pale coin by day, a boiling red star by night. rgb, and how much it covers. */
vec4 darkSun(vec3 d){
  float R=mix(.0165,.098,smoothstep(.12,1.,dkNight));
  float ang=acos(clamp(dot(d,dkSun),-1.,1.));
  if(ang>R*7.+.2)return vec4(0.);
  vec3 ux=normalize(cross(vec3(0,1,0),dkSun)), uy=cross(dkSun,ux);
  vec2 q=vec2(dot(d,ux),dot(d,uy))/R;
  float r=ang/R;
  float seethe=skN3(vec3(normalize(q+1e-5)*4.6,dkTime*.05))-.5+.5*(skN3(vec3(normalize(q+1e-5)*13.,dkTime*.09+7.))-.5);
  float rr=r-seethe*.05*dkNight;
  float disc=1.-smoothstep(mix(.94,.90,dkNight),mix(1.05,1.03,dkNight),rr);
  float mu=sqrt(max(0.,1.-min(1.,rr*rr)));
  // Granulation on the ball of it: coarse cells, fine grain, both slowly turning over.
  vec3 s=vec3(q,mu*1.2);
  float cells=skN3(s*3.1+vec3(0,0,dkTime*.021))*.42+skN3(s*7.3-vec3(dkTime*.03,0,0))*.31+skN3(s*17.+dkTime*.04)*.18+skN3(s*39.)*.09;
  float hot=smoothstep(.22,.82,cells)*mix(.5,1.,mu);
  vec3 star=mix(vec3(1.05,.030,.004),vec3(1.75,.235,.030),hot*smoothstep(0.,.7,mu));
  star=mix(vec3(.86,.016,.002),star,smoothstep(.0,.5,mu));
  vec3 coin=mix(vec3(1.9,.72,.36),vec3(2.7,1.65,1.02),mu);
  vec3 face=mix(coin,star,smoothstep(.15,.8,dkNight));
  float out1=max(0.,rr-.93);
  vec3 halo=vec3(1.,.028,.003)*(exp(-out1*5.6)*.72+exp(-out1*1.9)*.085)*dkNight;
  halo*=1.-smoothstep(2.6,5.4,r);
  return vec4(mix(halo,face,disc),disc);
}
vec3 darkSkyColour(vec3 d,int n){
  vec3 col=dkNight<.995?crimsonSky(d,n)*pow(1.-dkNight,1.6):vec3(0.);
  // At night only the skyline under the sun keeps a breath of red.
  vec2 fd=normalize(d.xz+1e-5);
  col+=vec3(.055,.006,.002)*dkNight*pow(max(0.,dot(fd,normalize(dkSun.xz))),6.)*exp(-max(d.y,0.)*13.);
  vec4 s=darkSun(d);
  // By day bars of cloud cross the sun's face.
  float bar=smoothstep(.50,.66,skF(vec2(d.x-d.z,d.y*9.)*13.+dkTime*.004,3))*(1.-dkNight);
  s.rgb=mix(s.rgb,vec3(.34,.055,.042),bar*.8*s.a);
  return mix(col+s.rgb*(1.-s.a),s.rgb,s.a);
}`;

const VERT = /* glsl */ `varying vec3 dir; void main(){ dir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;

export class DarkSky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private capture = new THREE.Scene();
  private pmrem?: THREE.PMREMGenerator;
  private target?: THREE.WebGLRenderTarget;
  private capturedNight = -1;
  constructor() {
    const mat = (octaves: number) =>
      new THREE.ShaderMaterial({
        uniforms: DARK_U,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: VERT,
        fragmentShader: `varying vec3 dir; ${darkSkyGL}
        void main(){ gl_FragColor=vec4(darkSkyColour(normalize(dir),${octaves}),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), mat(G.clouds === 'low' ? 4 : 6));
    this.mesh.name = 'dark-sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.capture.add(new THREE.Mesh(this.mesh.geometry, mat(3)));
  }
  /** The sky as light on things. Recaptured only when the hour has moved it far enough to see. */
  environment(renderer: THREE.WebGLRenderer) {
    const n = DARK_U.dkNight.value;
    if (this.target && Math.abs(n - this.capturedNight) < 0.04) return this.target.texture;
    this.capturedNight = n;
    this.pmrem ??= new THREE.PMREMGenerator(renderer);
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const old = this.target;
    this.target = this.pmrem.fromScene(this.capture, 0.03, 1, 2000, { size: 128 });
    renderer.toneMapping = tone;
    old?.dispose();
    return this.target.texture;
  }
  update(camera: THREE.Camera) {
    this.mesh.position.copy(camera.position);
  }
}
