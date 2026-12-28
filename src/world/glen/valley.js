import { Q as bladeQuality, onGraphics } from '../../core/settings';
import { Scatter } from '../scatter';
import { thinned } from '../thinned';
import { grassSnow, grassSnowGL } from '../../render/grassSnow';
import { shoreGrowth } from './environment';
import { trackGL, trackUniforms } from './tracks';
import { grassLightVertex, grassLightFragment } from './grassLight';
import {cover} from './woodlot';
import {grassScale} from './habitat';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inCountry, sheetGL, coastTintGL } from './country';
import { wildTintGL } from './wildTint';
import { Turf } from './turf';
import { coverOver, landReady } from '../groundCover';
import { worldNoise } from '../../render/noise';
import { strandAt } from '../coast/land';
import { GROUND_ORDER } from '../../render/view';
import { apronGL, fieldMap, fieldNight, fieldIndex, grainAt, countrySoil, facet } from './fields';
import { heightAt } from '../terrainHeight';
import { countryside } from './countryside';
import { dug, fieldAt } from './cropland';
import { ABBEY, DOOR, GUILD, MILL_LIGHTS, ROSE, abbeyWindows, guildWindows, windowsOf } from './homes/plan';
const V = T.Vector3,
  M = T.Matrix4,
  Q = T.Quaternion,
  pi = Math.PI,
  H = pi / 2,
  tau = 2 * pi,
  { sin, cos, abs, sqrt, min, max, pow, exp, hypot } = Math;
import { createLayout, inValley } from './layout.js';
import { windGL, skyGL } from './air.js';

// Private staging scene for the depth pass. Gameplay owns the renderer, clock, camera and input.
export async function makeValley(renderer, fast) {
  const {
    r,
    pick,
    sat,
    lerp,
    sm,
    hash,
    noise,
    river,
    width,
    road,
    lots,
    pads,
    oakX,
    oakZ,
    springX,
    springZ,
    court,
    green,
    sq,
    bucket,
    wallsAt,
    assign,
    terrace,
    height,
    field,
    reset,
    aside,
  } = createLayout();
  const hot = [],
    gates = [],
    stalls = [],
    orchard = [];
  const scene = new T.Scene();

  function action(x, z, name, id, range = 2.35) {
    hot.push({ x, z, name, id, range });
  }
  function segment(x, z, X, Z, t = 0.14) {
    let a = Math.atan2(z - Z, X - x);
    block((x + X) / 2, (z + Z) / 2, hypot(X - x, Z - z), t, a);
  }

  const images = {},
    jobs = [];
  function tex(k) {
    if (images[k]) return images[k];
    let ready, fail;
    jobs.push(
      new Promise((res, rej) => {
        ready = res;
        fail = rej;
      }),
    );
    let t = (images[k] = new T.TextureLoader().load('/assets/elder-glen/' + k + '.webp', ready, undefined, fail));
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  const sun = new V(),
    lightCam = new T.OrthographicCamera(-146, 146, 149, -149, 1, 600);
  const S = fast ? 2048 : 4096,
    shadow = new T.WebGLRenderTarget(S, S, { depthTexture: new T.DepthTexture(S, S, T.UnsignedIntType) });
  const val = (value) => ({ value }),
    common = {
      inside: val(false),
      bounds: val(new T.Vector2()),
      night: val(0),
      rain: val(0),
      reflecting: val(false),
      hasMirror: val(false),
      sun: val(sun),
      sunTone: val(new T.Color(1, 1, 1)),
      skyTone: val(new T.Color(1, 1, 1)),
      clock: val(0),
      sky: val(tex('sky')),
      mat: val(new M()),
      depth: val(shadow.depthTexture),
      baking: val(false),
    };
  // Houses whose rooms are there to be looked into: their panes are clear (homes/live.ts).
  common.liveAt = val(Array.from({ length: 6 }, () => new T.Vector4()));
  common.liveBox = val(Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)));
  const plainTone = new T.Color(1, 1, 1);
  // Shared air flow. Bands drift across the pasture and break into smaller eddies.

  const mats = {};
  function material(key) {
    if (mats[key]) return mats[key];
    let mask = key.startsWith('tree'),
      solid = key === 'leaf' || key === 'apple' || key === 'plain' || key === 'pastry' || key === 'ember' || key === 'glass',
      ground = key === 'land',
      water = key === 'water',
      detail = !solid && !mask && !ground && !water && key !== 'banner' && key !== 'sign' && key !== 'arms';
    let definitions = {};
    if (key === 'apple') definitions.APPLE = 1;
    if (key === 'ember') definitions.FIRE = 1;
    if (key === 'banner') definitions.FLAG = 1;
    if (key === 'leaf') definitions.LEAF = 1;
    if (key === 'bark') definitions.BARK = 1;
    if (mask) definitions.CUT = 1;
    if (key === 'pastry') definitions.CRUST = 1;
    if (ground) definitions.LAND = 1;
    if (water) definitions.WATER = 1;
    if (detail) definitions.BUMP = 1;
    if (key === 'tile' || key === 'slate') definitions.ROOF = 1;
    if (key === 'p') definitions.LIME = 1;
    if (key === 'w' || key === 'o') definitions.TIMBER = 1;
    if (key === 'p' || key === 's' || key === 'w' || key === 'o') definitions.AGE = 1;
    if (key === 'glass') definitions.GLASS = 1;
    if (solid) definitions.PLAIN = 1;
    if (key.startsWith('tree')) definitions.TREE = 1;
    return (mats[key] = new T.ShaderMaterial({
      defines: definitions,
      side: T.DoubleSide,
      uniforms: {
        ...common,
        tCountry: fieldMap,
        base: val(tex(ground ? 'grass' : solid || water ? 'rock' : key)),
        normalTex: val(tex(detail ? key + 'n' : 'grassn')),
        dirt: val(tex('road')),
        stones: val(tex('paving')),
        straw: val(tex('straw')),
      },
      vertexShader:
        windGL +
        `attribute vec3 tint;varying vec3 P,N,C;varying vec2 tc; uniform float clock;
 void main(){vec4 p=vec4(position,1.);vec3 n=normal;C=tint;
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
 #endif
 #ifdef USE_INSTANCING_COLOR
 C=instanceColor;
 #endif
 P=(modelMatrix*p).xyz;N=normalize(mat3(modelMatrix)*n);tc=uv;
 #ifdef FLAG
 float drape=1.-uv.y;
 P.z+=drape*(.12+.103*sin(5.*P.x-3.*clock+drape*7.));
 P.x+=.085*drape*breeze(P.xz,clock).x;
 #endif
 #ifdef LEAF
 vec3 origin=instanceMatrix[3].xyz;
 vec3 air=breeze(origin.xz,clock);
 float flex=position.y*.7+.25*length(position.xz);
 P.xz+=air.xy*(.009+.135*flex);
 P.y+=.031*flex*sin(origin.x*6.+origin.z*2.+clock*3.);
 if(uv.x>=0.)P.xz+=uv.y*.008*vec2(cos(P.z*12.-clock*5.),sin(P.x*11.+clock*4.));
 #endif
 #ifdef CUT
 vec3 air=breeze(P.xz,clock);
 #ifdef TREE
 P.xz+=air.xy*.33*uv.y*uv.y;
 #else
 P.xz+=air.xy*.19*uv.y+vec2(.023,.014)*uv.y*sin(P.x+P.z*1.4+clock*3.15);
 #endif
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader:
        windGL +
        skyGL +
        `
 varying vec3 P,N,C;varying vec2 tc;
 uniform vec3 sun,sunTone,skyTone;uniform mat4 mat;uniform float clock;uniform bool baking,reflecting,hasMirror;uniform sampler2D reflectedView;uniform vec2 screen;
 #ifdef GLASS
 uniform vec4 liveAt[6],liveBox[6];
 #endif
 uniform sampler2D occlusion,depth,base,normalTex,dirt,stones,straw;
 #ifdef LAND
 ${apronGL}
 #endif
 float shadowAt(vec3 n){
 vec3 s=(mat*vec4(P+n*.046,1.)).xyz*.5+.5;
 if(max(abs(s.x-.5),abs(s.y-.5))>.499)return 1.;
 vec2 st=s.xy*${S}.-.5,f=fract(st),q=(floor(st)+.5)/${S}.;
 vec2 a=vec2(1./${S}.,0.);
 float t=s.z-.00009;
 return mix(mix(step(t,texture2D(depth,q).r),step(t,texture2D(depth,q+a).r),f.x),mix(step(t,texture2D(depth,q+a.yx).r),step(t,texture2D(depth,q+a.xx).r),f.x),f.y);
 }
 void main(){
 if(reflecting&&P.y<.02)discard;vec3 n=normalize(N);vec3 delta=P-cameraPosition;float dist=length(delta);vec3 ray=normalize(delta);
 vec4 raw=texture2D(base,tc);
 #ifdef CUT
 if(raw.a<.39)discard;
 #endif
 if(baking){gl_FragColor=vec4(1.);return;}
 vec3 col=raw.rgb*C;
 #ifdef PLAIN
 col=C;
 #endif
 #ifdef LAND
 float path=C.x,grain=C.y,area=C.z;
 vec3 soil=texture2D(dirt,P.xz*.39).rgb*vec3(1.73,1.85,1.89);
 vec3 pave=texture2D(stones,P.xz*.27).rgb*vec3(1.22,1.16,1.07);
 float variation=texture2D(base,P.xz*.034).g;
 float g=texture2D(dirt,P.xz*.11).r;
 vec3 turf=raw.rgb*vec3(.97,1.32,.64)*(.68+variation*.67);
 vec3 wind=breeze(P.xz,clock);
 float lush=sward(P.xz);
 vec3 baseTone=mix(vec3(.14,.365,.157),vec3(.485,.572,.174),lush);
 vec3 meadow=mix(baseTone,vec3(.574,.393,.125)+.093*lush,grain);
 float furrow=.5+.5*sin(.46*P.z+P.x*3.65+.16*sin(P.z*.52));
 meadow*=.626+.54*variation+.36*raw.g;
 meadow*=1.-.21*grain*pow(furrow,5.);
 meadow+=vec3(.106,.089,.047)*wind.z*(.6+.4*lush);
 turf=mix(meadow,turf,smoothstep(115.,274.,length(P.xz)));
 col=mix(turf,mix(soil,pave,smoothstep(.0,1.,area)),smoothstep(.05,.85,path+g*.4-.1));
 vec3 bed=texture2D(stones,P.xz*.27).rgb;
 float wear=texture2D(dirt,P.xz*.043).r;
 col*=.74+.4*g+.27*wear;
 col*=1.+(texture2D(dirt,P.xz*2.9).g-.45)*.34;
 col=mix(col,col*vec3(.59,.69,.42),area*(1.-smoothstep(.14,.38,bed.r))*smoothstep(.33,.64,wear));
 col*=texture2D(occlusion,vec2((P.x+140.)/320.,(185.-P.z)/320.)).r;
 float wild=smoothstep(78.,242.,length(P.xz));
 float broad=texture2D(base,P.xz*.0037).g;
 col*=mix(vec3(1.),vec3(.73,.8,.65)+broad*.44,wild);
 col=mix(col,col*vec3(.41,.67,.56),smoothstep(38.,74.,P.y)*wild);
 n=normalize(n+(texture2D(normalTex,tc).xzy*2.-1.)*.32);
 #endif
 #ifdef BUMP
 vec3 d1=dFdx(P),d2=dFdy(P);vec2 u=dFdx(tc),v=dFdy(tc);
 vec3 a=cross(d2,n),b=cross(n,d1),T=a*u.x+b*v.x,B=a*u.y+b*v.y;
 vec2 nm=texture2D(normalTex,tc).xy*2.-1.;
 #ifdef LIME
 nm*=.38;
 #endif
 n=normalize(n+(nm.x*T+nm.y*B)*.86*inversesqrt(max(1.e-17,max(dot(T,T),dot(B,B)))));
 #endif
 #ifdef AGE
 vec2 surfaceUV=vec2(P.x*.63+P.z*.7,P.y);
 float stain=texture2D(dirt,surfaceUV*.28).g*.65+texture2D(dirt,surfaceUV*1.83).g*.35;
 col*=.76+.51*stain;
 if(!inside)col*=mix(vec3(.62,.71,.52),vec3(1.),smoothstep(3.82,4.45,P.y+.29*stain));
 #endif
 #ifdef LIME
 vec2 pos=vec2(P.x+P.z,P.y);
 float scars=texture2D(dirt,pos*.17).g;
 float wear=texture2D(dirt,pos*.49).r;
 float ash=texture2D(dirt,pos*2.).g;
 vec3 chalk=vec3(.644+.07*ash+.114*wear+.134*scars);
 col=mix(col,C*chalk,(.79+.184*smoothstep(.28,.69,wear+scars*.65)));
 #endif
 #ifdef TIMBER
 col=col*1.48+.108*C;
 #endif
 #ifdef ROOF
 float chip=texture2D(dirt,P.xz*.36).r;
 col=mix(col,vec3(dot(col,vec3(.36,.57,.07))),.19);
 col*=.68+.66*chip;
 float age=texture2D(dirt,P.xz*.107).g;
 col=mix(col,col*vec3(.69,.929,.48),smoothstep(.49,.73,chip*age+.21*age));

 #endif
 #ifdef CRUST
 vec2 dough=vec2(P.x+P.y*.54,P.z+P.y*.5);
 float crust=texture2D(dirt,dough*4.).g;
 float fleck=texture2D(dirt,dough*14.).g;
 col*=.42+.41*crust+.25*fleck;
 col=mix(col,vec3(.87,.73,.58),.44*smoothstep(.5,.78,fleck));
 #endif
 float sh=inside?0.:shadowAt(n)*(1.-rain*.78);
 float direct=max(.0,dot(n,sun));
 #ifdef CUT
 direct=.54+.31*abs(dot(n,sun));
 #endif
 #ifdef TREE
 sh=1.;direct=.42;col*=vec3(.66,.76,.69);
 #endif
 vec3 ambient=vec3(.697,.708,.753)*skyTone*(.83+.25*n.y);
 col*=ambient+vec3(.98,.846,.606)*sunTone*sh*direct;
 if(!inside)col*=mix(1.,.94,sh);
 #ifdef LEAF
 float face=abs(dot(n,sun));
 float amber=pow(max(0.,dot(ray,sun)),3.);
 float light=mix(.43,1.,sh);
 if(tc.x<0.)col=vec3(.24,.171,.095)*light;
 else{
 float rib=1.-smoothstep(.008,.043,abs(tc.x-.5));
 float veins=smoothstep(.93,1.,cos((tc.y-abs(tc.x-.5)*.49)*42.));
 col=C*(.58+.39*face+.15*n.y)*mix(vec3(.49,.589,.596),vec3(1.084,1.039,.928),sh);
 col+=vec3(.16,.165,.043)*light*tc.y+.15*light*C*(rib+.26*veins);
 col+=vec3(.37,.28,.056)*amber*light*(.39+face);
 col*=.918+.112*sin(P.x*4.+P.z*3.+P.y*5.);
 col+=C*.066*pow(1.-abs(dot(ray,n)),3.);
 }
 #endif
 #ifdef APPLE
 float flecks=texture2D(dirt,tc*2.).r;
 col=mix(col,vec3(.89,.63,.16),.17*smoothstep(.12,.92,tc.y+.25*flecks));
 float blush=.27*sin(79.*tc.x+sin(tc.y*6.))+flecks;
 col*=.79+.385*flecks;
 col+=vec3(.106,.039,.008)*smoothstep(.36,.79,blush);
 col+=vec3(.154,.111,.059)*smoothstep(.781,.84,flecks);
 col+=vec3(.113,.125,.141)*pow(1.-abs(dot(ray,n)),3.);
 col+=.31*sh*pow(max(0.,dot(n,normalize(sun-ray))),21.);
 #endif
 #ifdef BARK
 float moss=texture2D(dirt,P.xz*.67+P.y*.54).g;
 float shade=(1.-smoothstep(.39,.72,moss))*(1.-sh*.71);
 col=mix(col,col*vec3(.71,1.08,.46),.72*shade);
 col*=.95+.23*texture2D(dirt,P.zy*1.7).r;
 #endif
 #ifdef WATER
 vec2 t=P.xz*vec2(.12,.48);
 vec2 ripple=texture2D(normalTex,t+clock*.024).xy+texture2D(normalTex,t*.49-clock*.021).yx-1.;
 n=normalize(vec3(ripple.x*.13,1.,ripple.y*.17));
 vec3 reflected=reflect(ray,n);
 float fres=pow(1.-abs(dot(n,ray)),3.);
 col=mix(vec3(.097,.221,.221),atmosphere(reflected)*vec3(.65,.81,.94),.19+.76*fres);
 col+=vec3(.96,.74,.46)*pow(max(0.,dot(reflected,normalize(vec3(.15,.19,-1.)))),240.)*.68;
 if(hasMirror){
 vec2 ruv=gl_FragCoord.xy/screen;ruv.y=1.-ruv.y;
 vec3 mirrorColor=texture2D(reflectedView,clamp(ruv+ripple*.054,.002,.998)).rgb;
 col=mix(col,mirrorColor,.35+.53*fres);
 }
 col*=.56+.44*sh;
 #endif
 #ifdef GLASS
 float clear=0.;
 for(int i=0;i<6;i++){
 vec4 box=liveBox[i];
 vec2 q=P.xz-liveAt[i].xy;
 q=abs(vec2(q.x*liveAt[i].z-q.y*liveAt[i].w,q.x*liveAt[i].w+q.y*liveAt[i].z));
 if(q.x<box.x&&q.y<box.y&&P.y<box.z)clear=max(clear,box.w);
 }
 vec2 pane=abs(fract(vec2(tc.x+tc.y*.61,tc.x-tc.y*.61)*5.)-.5);
 vec2 diamond=vec2(tc.x+tc.y*.61,tc.x-tc.y*.61)*5.;
 float patina=fract(sin(dot(floor(diamond+.5),vec2(25.24,71.56)))*1873.);
 vec3 R=reflect(ray,normalize(n+.035*vec3(patina-.5,.5-patina,.0)));
 float metal=1.-smoothstep(.014,.048+min(.136,fwidth(diamond.x)*.181),min(pane.x,pane.y));
 if(clear>0.&&metal<.5&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<clear)discard;
 float warm=texture2D(dirt,P.xy*.61+P.zy*.22).r;
 vec3 glaze=mix(vec3(.168,.132,.096)*(.62+warm),atmosphere(R)*vec3(.48,.52,.57),smoothstep(-.63,.33,R.y));
 glaze+=vec3(.18,.121,.048)*smoothstep(.32,.74,warm)*(1.-smoothstep(.1,.45,abs(tc.x-.45)));
 col=mix(glaze*(.77+.39*patina),vec3(.054,.045,.034)+.054*patina,metal);
 #endif
 float ridge=smoothstep(130.,470.,dist);
 col*=mix(vec3(1.),vec3(.72,.8,1.),ridge);
 float shaft=(.5+.5*sin((ray.x-ray.y*.91)*71.))*.32+.35+.27*sin((ray.x-ray.y*.91)*23.);
 col+=vec3(.135,.117,.069)*shaft*smoothstep(89.,254.,dist)*exp(-abs(ray.x-ray.y*.91-.117)*6.);
 float haze=1.-exp(-dist*(.00036+.00000056*dist));
 vec3 fog=mix(vec3(.456,.584,.704),vec3(.89,.812,.696),pow(max(0.,dot(ray,normalize(vec3(.15,.13,-1.)))),12.));
 col=mix(col,fog,haze);
 col+=vec3(.085,.06,.025)*pow(max(0.,dot(ray,normalize(vec3(.15,.14,-1.)))),23.)*smoothstep(56.,214.,dist);
 if(inside){
 float heat=1./(1.+.51*pow(distance(P,vec3(0.,1.,1.-bounds.y)),2.));
 float lamp=1./(1.+.38*pow(distance(abs(P),vec3(bounds.x*.51,2.55,0.)),2.));
 vec2 edges=bounds-abs(P.xz);
 float shade=clamp(min(min(edges.x,edges.y)+P.y,edges.x+edges.y),0.,.6);
 float wrap=.55+.46*max(0.,dot(n,normalize(vec3(.6,.86,.4))));
 col*=vec3(.98,.89,.81)+vec3(.79,.56,.36)*lamp+vec3(2.36,1.26,.42)*heat*(1.+.07*sin(clock*18.))+.35*shade;
 #ifdef PLAIN
 col*=wrap;
 #else
 col*=.73+.36*wrap;
 #endif
 col+=vec3(.021,.015,.009);
 }else{
 if(night>.002){
 vec4 diff=abs(P.x-vec4(-14.87,1.48,9.23,26.05));
 float x=min(min(diff.x,diff.y),min(diff.z,diff.w));
 float z=abs(abs(P.z-.95)-12.53);
 float lamp=1.-smoothstep(.5,5.4,length(vec3(x,P.y-6.58,z)));
 col=mix(col,col*vec3(.35,.47,.68)+vec3(.33,.174,.043)*lamp*lamp,night);
 }
 col=mix(col,vec3(.41,.5,.55)*(1.-.64*night),rain*(.065+.52*smoothstep(8.,145.,dist)));
 }
 #ifdef LAND
 float edge=apron(P.xz);
 if(edge>-52.)col=mix(col,pasture(P,night,clock),smoothstep(-52.,-3.,edge));
 col*=1.-.25*rain;
 col+=rain*vec3(.17,.2,.24)*smoothstep(.07,.64,1.-abs(dot(ray,n)))*smoothstep(.26,.64,wear);
 #endif
 #ifdef GLASS
 col=mix(col,vec3(1.,.685,.286)*(.76+.21*sin(P.y)),night*smoothstep(.011,.059,min(pane.x,pane.y)));
 if(inside)col+=vec3(.86,.747,.52)*(1.-night)*smoothstep(.014,.04,min(pane.x,pane.y));
 #endif
 #ifdef FIRE
 col=C*(inside?1.23+.126*sin(clock*11.+P.x*17.):.51+night);
 #endif
 gl_FragColor=sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.));
 #include <colorspace_fragment>
 }`,
    }));
  }
  const details = [];
  let detailReach = 0;
  const loose = [];
  const batches = {},
    palette = new Map();
  function color(c) {
    if (typeof c !== 'string') return c;
    if (!palette.has(c)) palette.set(c, new T.Color('#' + c).convertLinearToSRGB());
    return palette.get(c);
  }
  function tint(c, a) {
    return color(c).clone().multiplyScalar(a);
  }
  const cube = new T.BoxGeometry(),
    plane = new T.PlaneGeometry(),
    up = new V(0, 1, 0),
    white = 'ffffff';
  let frame = new M();
  function local(x, y, z, angle, fn) {
    let old = frame;
    frame = old.clone().multiply(new M().makeRotationY(angle).setPosition(x, y, z));
    fn();
    frame = old;
  }
  const euler = (a = 0, b = 0, c = 0) => new Q().setFromEuler(new T.Euler(b, a, c, 'YXZ'));
  // A dormer ends where it meets its roof, so nothing of it hangs in the room below. The roof's
  // height at z is `top - slope * z`, seen from the dormer.
  let cut = null;
  function meeting(top, slope, fn) {
    cut = { top, slope };
    fn();
    cut = null;
  }
  function put(k, g, x, y, z, w, h, d, c, q = new Q(), repeat = 0) {
    let a = (batches[k] ??= { v: [], n: [], uv: [], c: [], i: [] }),
      base = a.v.length / 3,
      { position: p, normal: n, uv: u } = g.attributes;
    let own = new M().compose(new V(x, y, z), q, new V(w, h, d)),
      mat = frame.clone().multiply(own),
      nn = new T.Matrix3().getNormalMatrix(mat),
      v = new V(),
      o = new V(),
      cc = color(c),
      j0 = r(),
      j1 = r();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (cut) {
        v.applyMatrix4(own);
        v.z = max(v.z, (cut.top - v.y) / cut.slope);
        v.applyMatrix4(frame);
      } else v.applyMatrix4(mat);
      o.fromBufferAttribute(n, i).applyMatrix3(nn).normalize();
      a.v.push(...v);
      a.n.push(...o);
      a.c.push(...cc);
      let U = u.getX(i),
        W = u.getY(i);
      if (repeat) {
        let f = Math.floor(i / 4);
        U *= (f < 2 ? d : w) / repeat;
        W *= (f === 2 || f === 3 ? d : h) / repeat;
        if (k === 'w' && w > h) [U, W] = [W, U];
        if (k === 'w' || k === 'rock' || k === 's') {
          U += j0;
          W += j1;
        }
      }
      a.uv.push(U, W);
    }
    if (g.index) for (let i of g.index.array) a.i.push(base + i);
    else for (let i = 0; i < p.count; i++) a.i.push(base + i);
  }
  function box(k, x, y, z, w, h, d, c = white, a = 0, t = 0, u = 0, s = 3) {
    put(k, cube, x, y, z, w, h, d, c, euler(a, t, u), k === 'plain' || k === 'banner' ? 0 : s);
  }
  function beam(x, y, z, X, Y, Z, w, d, c = '855536', k = 'w') {
    let v = new V(X - x, Y - y, Z - z);
    put(k, cube, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, w, v.length(), d, c, new Q().setFromUnitVectors(up, v.normalize()), 2.2);
  }
  // The four sides of a box as walls with openings in them, and nothing else: no top, no
  // floor, and hollow behind. `open(side)` lists what is cut out as [left, right, bottom, top].
  // Rolls the dice as one box would. `ledge`: the box stands out this far, and its top is seen.
  function skin(k, w, h, d, y, c, open, s = 3, ledge = 0) {
    let a = (batches[k] ??= { v: [], n: [], uv: [], c: [], i: [] }),
      cc = color(c),
      drift = k === 's' || k === 'w',
      j0 = r(),
      j1 = r(),
      v = new V(),
      n = new V();
    for (let side = 0; side < 4; side++) {
      let W = side % 2 ? d : w,
        Z = (side % 2 ? w : d) / 2,
        mat = frame.clone().multiply(new M().makeRotationY(side * H)),
        turn = new T.Matrix3().getNormalMatrix(mat),
        lo = y - h / 2,
        hi = y + h / 2,
        holes = open(side).map(([a, b, e, f]) => [max(-W / 2, a), min(W / 2, b), max(lo, e), min(hi, f)]).filter((q) => q[1] > q[0] && q[3] > q[2]);
      let quad = (x0, x1, y0, y1, flat = 0) => {
        if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return;
        let base = a.v.length / 3;
        n.set(0, flat ? 1 : 0, flat ? 0 : 1).applyMatrix3(turn).normalize();
        for (let [x, q] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
          if (flat) v.set(x, hi, Z - (q - y0));
          else v.set(x, q, Z);
          v.applyMatrix4(mat);
          a.v.push(v.x, v.y, v.z);
          a.n.push(n.x, n.y, n.z);
          a.uv.push((x + W / 2) / s + (drift ? j0 : 0), (q - lo) / s + (drift ? j1 : 0));
          a.c.push(...cc);
        }
        a.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      let cuts = [-W / 2, W / 2, ...holes.flatMap((q) => [q[0], q[1]])].sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) {
        let mid = (cuts[i] + cuts[i + 1]) / 2,
          at = lo,
          topped = true;
        for (let q of holes.filter((q) => q[0] < mid && q[1] > mid).sort((p, q) => p[2] - q[2])) {
          quad(cuts[i], cuts[i + 1], at, q[2]);
          at = q[3];
          if (at >= hi) topped = false;
        }
        quad(cuts[i], cuts[i + 1], at, hi);
        if (ledge && topped) quad(cuts[i], cuts[i + 1], hi, hi + ledge, 1);
      }
    }
  }
  function flush() {
    for (let k in batches) {
      let a = batches[k],
        g = new T.BufferGeometry();
      for (let [key, arr, size] of [
        ['position', a.v, 3],
        ['normal', a.n, 3],
        ['uv', a.uv, 2],
        ['tint', a.c, 3],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(arr, size));
      g.setIndex(a.i);
      let obj = new T.Mesh(g, material(k));
      scene.add(obj);
      if (detailReach) {
        g.computeBoundingSphere();
        details.push({ obj, sphere: g.boundingSphere, reach: detailReach });
      } else loose.push([k, obj]);
      delete batches[k];
    }
  }
  // Everything built so far went in house by house. Weld it into one mesh per
  // material and square of ground, so the village is dozens of draws, not hundreds.
  function weld() {
    if (stones.i.length) {
      batches.rock = { ...stones };
      flush();
      for (let k in stones) stones[k] = [];
    }
    const spot = new V(),
      byKind = new Map();
    for (let [k, obj] of loose) {
      if (obj.parent !== scene) continue; // (a gate's boards, which swing)
      if (!byKind.has(k)) byKind.set(k, []);
      byKind.get(k).push(obj);
    }
    loose.length = 0;
    for (let [k, list] of byKind) {
      if (list.length < 2 && k !== 'rock') continue;
      // (the river's rocks in smaller squares, so only those near by are drawn in full)
      const cell = k === 'rock' ? 40 : 110;
      // Every square shares the one set of points, so from afar they can go in a single draw.
      let bins = new Map(),
        all = { v: [], n: [], uv: [], c: [] };
      for (let { geometry: g } of list) {
        let p = g.attributes.position.array,
          index = g.index.array,
          base = all.v.length / 3;
        for (let i = 0; i < index.length; i += 3) {
          let a = index[i] * 3,
            b = index[i + 1] * 3,
            c = index[i + 2] * 3;
          let id = Math.floor((p[a] + p[b] + p[c]) / 3 / cell) * 1000 + Math.floor((p[a + 2] + p[b + 2] + p[c + 2]) / 3 / cell);
          let bin = bins.get(id);
          if (!bin) bins.set(id, (bin = { i: [], box: new T.Box3() }));
          for (let j = 0; j < 3; j++) {
            let v = index[i + j];
            bin.i.push(base + v);
            bin.box.expandByPoint(spot.fromArray(p, v * 3));
          }
        }
        for (let x of p) all.v.push(x);
        for (let x of g.attributes.normal.array) all.n.push(x);
        for (let x of g.attributes.uv.array) all.uv.push(x);
        for (let x of g.attributes.tint.array) all.c.push(x);
      }
      for (let obj of list) {
        scene.remove(obj);
        obj.geometry.dispose();
      }
      let points = {
        position: new T.Float32BufferAttribute(all.v, 3),
        normal: new T.Float32BufferAttribute(all.n, 3),
        uv: new T.Float32BufferAttribute(all.uv, 2),
        tint: new T.Float32BufferAttribute(all.c, 3),
      };
      for (let a of bins.values()) {
        let g = new T.BufferGeometry();
        for (let name in points) g.setAttribute(name, points[name]);
        g.setIndex(a.i);
        g.boundingBox = a.box;
        g.boundingSphere = a.box.getBoundingSphere(new T.Sphere());
        let m = new T.Mesh(g, material(k));
        m.name = 'village ' + k;
        scene.add(m);
      }
    }
  }
  function grid(k, x0, z0, x1, z1, nx, nz, func) {
    let g = new T.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-H).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    let p = g.attributes.position,
      colors = [];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        z = p.getZ(i),
        [y, a, b, c] = func(x, z);
      p.setY(i, y);
      g.attributes.uv.setXY(i, x / 4, z / 4);
      colors.push(a, b, c);
    }
    g.computeVertexNormals();
    g.setAttribute('tint', new T.Float32BufferAttribute(colors, 3));
    let o = new T.Mesh(g, material(k));
    if (k !== 'land') {
      scene.add(o);
      return o;
    }
    // Index the original terrain in cullable sections. Adjacent sections share
    // vertex attributes and normals. Meadow roots still sample the original grid.
    const stride = nx + 1,
      step = 74;
    for (let z = 0; z < nz; z += step)
      for (let x = 0; x < nx; x += step) {
        let tile = new T.BufferGeometry(),
          indices = [],
          bounds = new T.Box3(),
          v = new V();
        for (let [name, a] of Object.entries(g.attributes)) tile.setAttribute(name, a);
        let hi = min(z + step, nz),
          right = min(x + step, nx);
        for (let j = z; j <= hi; j++)
          for (let i = x; i <= right; i++) {
            let n = j * stride + i;
            bounds.expandByPoint(v.fromBufferAttribute(p, n));
            if (j < hi && i < right) indices.push(n, n + stride, n + 1, n + stride, n + stride + 1, n + 1);
          }
        tile.setIndex(indices);
        tile.userData.keep = true; // (meadow roots read it: render/settled.ts)
        tile.boundingBox = bounds;
        tile.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
        const land = new T.Mesh(tile, o.material);
        land.renderOrder = GROUND_ORDER; // (after what stands on it: render/view.ts)
        scene.add(land);
      }
    return o;
  }
  function land(x, z) {
    let y = height(x, z),
      a = abs(x - river(z)) - width(z),
      far = sm(110, 180, hypot(x, z)),
      v = road(x, z);
    let square = min(green(x, z), court(x, z) / 5.55) * 12;
    let trail = max(sm(0.75, -0.55, v), sm(12.6, 11.4, square), sm(2, 0.1, a));
    let grain = fieldAt(x, z) ? ({ wheat: 0.35, barley: 0.35, stubble: 0.35, hay: 0.3 }[fieldAt(x, z).crop] ?? 0) : far * sm(0.41, 0.7, noise(x * 0.048, z * 0.043)) * 0.89;
    if (z > 84) {
      let factor = sm(84, 129, z);
      trail = sm(0.5, -0.22, v + 0.57 * factor) * (1 - 0.85 * sm(-1.16, -1.92, v));
    }
    return [y, trail, grain, sm(1.49, 0.85, square / 12)];
  }
  const landSurface = grid('land', -174, -145, 178, 184, 559, 526, land);
  let water = grid('water', -174, -145, 178, 184, 1, 1, () => [0, 1, 1, 1]);
  const wood = '71432b',
    dark = '432822',
    stone = 'd9c9ab',
    black = '241e1c',
    houses = [],
    obstacles = [];
  const collisionGrid = new Map();
  function block(x, z, w, d, a = 0, top) {
    let b = [x, z, w / 2, d / 2, cos(a), sin(a), top];
    obstacles.push(b);
    assign(collisionGrid, x, z, hypot(w, d) * 0.5 + 3, b);
  }
  function wallTri(w, h, z, y, c) {
    let g = new T.BufferGeometry();
    for (let [k, v, l] of [
      ['position', [-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0], 3],
      ['uv', [0, 0, w / 3, 0, w / 6, h / 3], 2],
      ['normal', [0, 0, 1, 0, 0, 1, 0, 0, 1], 3],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(v, l));
    put('p', g, 0, y, z, 1, 1, 1, c);
  }
  function roof(w, d, y, h, t, c, hero = false) {
    let a = Math.atan2(h, d * 0.5),
      L = hypot(h, d * 0.5),
      edge = t === 'straw' ? 0.43 : 0.176;
    for (let s of [-1, 1]) {
      box(t, 0, y + h * 0.5, s * d * 0.25, w + 0.88, edge, L + 0.74, c, 0, a * s, 0, t === 'tile' ? 3.6 : 3.85);
      beam(-w / 2 - 0.4, y - 0.235, s * (d / 2 + 0.22), w / 2 + 0.4, y - 0.235, s * (d / 2 + 0.22), 0.185, 0.21, wood);
      local((s * w) / 2, y, 0, s * H, () => {
        wallTri(d, h, 0, 0, 'f1d6a6');
        for (let b of [-1, 1]) {
          beam(0, h, 0.12, (b * d) / 2, 0, 0.12, 0.18, 0.18, dark);
          beam(0, 0, 0.11, b * d * 0.27, h * 0.455, 0.11, 0.13, 0.13, wood);
        }
        box('w', 0, h * 0.5, 0.084, 0.19, h, 0.16, wood);
      });
    }
    box('w', 0, y + h + 0.15, 0, w + 1.04, 0.22, 0.28, wood);
    if (hero)
      for (let s of [-1, 1])
        for (let j = -2; j <= 2; j++)
          local(j * w * 0.179, y + 0.91, s * (d * 0.5 - 0.4), s < 0 ? pi : 0, () => {
            meeting((0.4 * h) / (d / 2) - 0.91, h / (d / 2), () => box('p', 0, 0.81, -0.82, 1.55, 1.79, 2.19, 'e5d2b3'));
            wallTri(1.68, 1, 0.286, 1.63, 'ecd3a8');
            box('plain', 0, 0.86, 0.29, 1, 1.44, 0.05, black);
            for (let a of [-1, 1]) {
              meeting((0.4 * h) / (d / 2) - 0.91, h / (d / 2), () => box('slate', a * 0.51, 2.05, -1.03, 1.55, 0.15, 3.15, 'a4b6c6', 0, 0, -a * 0.88));
              box('w', 0.59 * a, 0.8, 0.36, 0.14, 1.71, 0.1, wood);
            }
            box('w', 0, 0.8, 0.36, 0.065, 1.5, 0.09, wood);
          });
  }
  function windowAt(x, y, z, w, h, shutters = false) {
    // (a frame with nothing behind the glass but the room: see homes/)
    aside(() => {
      for (let s of [-1, 1]) {
        box('w', x + s * (w / 2 + 0.05), y, z, 0.11, h + 0.21, 0.148, dark);
        box('w', x, y + s * (h / 2 + 0.05), z, w, 0.11, 0.148, dark);
      }
    });
    r();
    r();
    box('glass', x, y, z + 0.087, w, h, 0.04, '292d30', 0, 0, 0, 1);

    box('w', x, y, z + 0.14, 0.069, h, 0.1, wood);
    box('w', x, y + 0.025, z + 0.14, w, 0.072, 0.1, wood);
    box('s', x, y - h / 2 - 0.125, z + 0.125, w + 0.43, 0.154, 0.39);
    if (shutters) {
      box('o', x, y + h * 0.5 + 0.092, z + 0.194, w + 0.38, 0.118, 0.246, 'a47548');
      for (let b of [-1, 1]) box('o', x + b * (w * 0.5 + 0.044), y, z + 0.121, 0.075, h + 0.229, 0.114, wood);
    }
    if (shutters)
      for (let s of [-1, 1]) {
        let X = x + s * (w * 0.72 + 0.1);
        box('o', X, y, z + 0.103, w * 0.4, h, 0.098, pick(['77513a', '4c675e', '785035', '875445']));
        for (let a of [-1, 1]) {
          box('w', X, y + h * 0.34 * a, z + 0.17, w * 0.4, 0.09, 0.06, wood);
          box('plain', X, y + h * 0.34 * a, z + 0.207, w * 0.356, 0.036, 0.02, '362b21');
        }
        beam(X - w * s * 0.151, y - h * 0.294, z + 0.169, X + w * s * 0.151, y + h * 0.292, z + 0.169, 0.056, 0.038, wood);
      }
  }
  function arch(x, y, z, R, Ht, d, c, m = 's', count = 15) {
    for (let i = 0; i < count; i++) {
      let a = ((i + 0.5) * pi) / count,
        t = R + 0.151;
      box(m, x + cos(a) * t, y + Ht + sin(a) * t, z, 0.32, (t * pi) / count + 0.016, d, i % 2 ? c : tint(c, 0.89), 0, 0, a);
    }
    for (let a of [-1, 1]) box(m, x + a * (R + 0.15), y + Ht * 0.5, z, 0.32, Ht, d, c);
  }
  // The leaf itself hangs apart, on its hinges (homes/doors.ts); here are its posts, lintel and step.
  const leaves = [];
  function hang(id, x, z, w, h, c, flip = false) {
    let at = new V(x - (flip ? -w : w) / 2, 0.155, z).applyMatrix4(frame),
      out = new V(0, 0, 1).transformDirection(frame);
    leaves.push({ id, x: at.x, y: at.y, z: at.z, yaw: Math.atan2(out.x, out.z), w, h: h - 0.155, tint: color(c), flip });
  }
  const skip = (n) => {
    while (n--) r();
  };
  function door(x, z, w = 1.42, h = 2.28) {
    skip(2);
    for (let s of [-1, 1]) {
      box('w', x + s * w * 0.53, h / 2, z + 0.167, 0.143, h, 0.2, dark);
      skip(4);
    }
    box('w', x, h + 0.06, z + 0.173, w + 0.39, 0.217, 0.22, wood);
    box('s', x, 0.068, z + 0.35, w + 0.48, 0.17, 0.82);
  }
  function plaque(id, x, y, z, w, a = 0) {
    let g = new T.PlaneGeometry(w, (w * 160) / 384),
      uv = g.attributes.uv;
    for (let i = 0; i < 4; i++)
      uv.setXY(i, ((id % 4) + 0.01 + 0.98 * uv.getX(i)) / 4, (4 - Math.floor(id / 4) + 0.01 + 0.98 * uv.getY(i)) / 5);
    put('sign', g, x, y, z, 1, 1, 1, white, euler(a));
  }
  // Carpenter's work. Dimension the full trusses from the pitch of each roof.
  function fascia(w, d, y, rise, t, paint, mode) {
    let pitch = Math.atan2(rise, d * 0.5),
      L = hypot(rise, d * 0.5);
    for (let side of [-1, 1]) {
      local(side * w * 0.5, y, 0, side * H, () => {
        let Z = 0.479;
        for (let q of [-1, 1]) {
          beam(0, rise + 0.12, Z, q * (0.5 * d + 0.32), -0.29, Z, 0.195, 0.166, wood);
          beam(0, rise + 0.043, Z + 0.092, q * (0.5 * d + 0.34), -0.396, Z + 0.092, 0.058, 0.038, paint);
          beam(0, rise * 0.59, 0.14, q * 0.198 * d, 0, 0.14, 0.112, 0.108, dark);
          for (let j = 0; j < 4; j++) {
            let X = q * d * (j + 1) * 0.104;
            box('w', X, 0.031, 0.282, 0.167, 0.25, 0.51, wood);
          }
        }
        box('o', 0, 0.058, 0.199, d + 0.34, 0.23, 0.519, '8d6243');
        if (mode % 3 !== 2) {
          let R = min(0.71, rise * 0.196);
          box('o', 0, rise * 0.39, 0.175, R * 1.8, R * 2.12, 0.147, wood);
          windowAt(0, rise * 0.39, 0.253, R * 1.41, R * 1.51);
        } else {
          for (let j = 0; j < 5; j++) box('w', 0, 0.46 + j * 0.193, 0.174, 1.48 - j * 0.114, 0.145, 0.14, wood, 0, 0.42);
        }
        if (mode % 3 === 0) {
          for (let a of [-1, 1]) {
            beam(a * 0.39, rise + 0.61, 0.493, -a * 0.57, rise - 0.54, 0.493, 0.133, 0.122, wood);
            box('o', a * 0.398, rise + 0.57, 0.497, 0.138, 0.217, 0.174, paint, 0, 0, -a * 0.64);
          }
        }
      });
      let over = d * 0.5 + 0.242;
      for (let j = 0; j <= Math.ceil(w / 0.69); j++) {
        let x = (j / Math.ceil(w / 0.69) - 0.5) * w;
        box('o', x, y - 0.202, side * over, 0.142, 0.176, 0.677, 'a6754b', 0, pitch * 0.46 * side);
      }
      if (t === 'straw') {
        for (let j = 0; j < 3; j++)
          box(
            t,
            0,
            y - 0.277 + j * 0.101,
            side * (d * 0.5 + 0.295 - j * 0.067),
            w + 0.85,
            0.24,
            0.224,
            'c8a466',
            0,
            pitch * side,
          );
      }
    }
    // Overlapping curved ridge caps, with individual lipped ends
    let count = Math.ceil(w / 0.54),
      g = new T.CylinderGeometry(0.179, 0.19, 1, 9, 1, true, -H, H * 2);
    for (let j = 0; j < count; j++)
      put(
        t,
        g,
        ((j + 0.5 - count * 0.5) * (w + 0.98)) / count,
        y + rise + 0.113,
        0,
        1,
        (w + 0.98) / count + 0.017,
        1,
        t === 'slate' ? 'b8bfca' : t === 'tile' ? 'bd836a' : 'ceab6d',
        euler(0, -H, H),
      );
  }
  function jetty(W, Z, h, mode, paint) {
    // The upper frame projects past the sill and is carried on projecting joists.
    box('w', 0, 2.92, Z + 0.145, W + 0.47, 0.27, 0.478, '99613c');
    box('o', 0, 3.051, Z + 0.25, W + 0.48, 0.083, 0.313, paint);
    box('w', 0, h - 0.161, Z, W + 0.35, 0.124, 0.3, wood);
    let n = Math.ceil(W / 0.728);
    for (let j = 0; j <= n; j++) {
      let X = W * (j / n - 0.5);
      box('o', X, 2.746, Z + 0.141, 0.174, 0.179, 0.503, '986639');
      if (j % 2 === 0) beam(X, 2.465, Z, X, 2.752, Z + 0.33, 0.116, 0.124, wood);
    }
    if (mode === 0 || mode === 3) {
      for (let a of [-1, 1]) {
        for (let i = 1; i < 4; i++) box('w', a * W * i * 0.042, 4.404, Z, 0.086, 2.581, 0.161, '73452c');
        for (let i = 0; i < 3; i++) box('o', a * W * (i + 1) * 0.042, 4.4, Z + 0.095, 0.079, 0.145, 0.043, paint, 0, 0, 0.785);
      }
    } else if (mode === 2) {
      for (let a of [-1, 1]) for (let t of [-1, 1]) beam(0, 4.38 + t * 0.96, Z, a * W * 0.128, 4.38, Z, 0.107, 0.112, paint);
    }
  }
  function oriel(X, Y, Z, W, paint) {
    local(X, Y, Z, 0, () => {
      // (a bay you can stand in from the room behind)
      skip(2);
      aside(() => {
        for (let j of [-1, 1]) box('p', j * (W / 2 + 0.09), 0, 0.209, 0.07, 1.59, 0.55, 'fae1aa');
        for (let [y, t] of [[-0.69, 0.21], [0.71, 0.17]]) box('p', 0, y, 0.209, W + 0.248, t, 0.55, 'fae1aa');
        box('p', 0, 0, 0.45, 0.17, 1.4, 0.06, 'fae1aa');
        for (let j of [-1, 1]) box('p', j * (W * 0.5 + 0.04), 0, 0.45, 0.16, 1.4, 0.06, 'fae1aa');
      });
      box('w', 0, -0.808, 0.315, W + 0.52, 0.18, 0.847, wood);
      for (let j of [-1, 1]) {
        box('o', j * (W * 0.5 + 0.126), 0, 0.497, 0.151, 1.74, 0.145, paint);
        windowAt(j * W * 0.272, 0.023, 0.495, W * 0.417, 1.186);
        beam(j * 0.399, -1.31, 0.072, j * 0.399, -0.834, 0.591, 0.14, 0.12, wood);
      }
      box('slate', 0, 0.998, 0.358, W + 0.652, 0.178, 1.065, '96acae', 0, 0.344);
      box('o', 0, 0.835, 0.754, W + 0.64, 0.093, 0.152, paint);
    });
  }
  function threshold(lot, Z) {
    let { color: c, id, type } = lot;
    hang(id, 0, Z + 0.1, DOOR.w, DOOR.h, c);
    skip(7 * 6);
    for (let s of [-1, 1]) {
      box('w', s * 0.807, 1.182, Z + 0.178, 0.207, 2.406, 0.241, '774b31');
      box('o', s * 0.742, 1.166, Z + 0.306, 0.044, 2.311, 0.048, 'bd8e5b');
      box('s', s * 0.816, 0.179, Z + 0.223, 0.296, 0.358, 0.34, 'dcd2b7');
      box('w', s * 0.814, 2.153, Z + 0.178, 0.343, 0.207, 0.381, wood);
      beam(s * 0.677, 2.066, Z + 0.246, s * 0.431, 2.305, Z + 0.246, 0.103, 0.097, wood);
      skip(4);
    }
    box('w', 0, 2.325, Z + 0.143, 2.004, 0.173, 0.355, wood);
    box('o', 0, 2.451, Z + 0.197, 2.142, 0.092, 0.387, c);
    skip(2);
    box('s', 0, 0.022, Z + 0.57, 2.12, 0.091, 0.92, 'd1c4aa');
  }

  function cottage(x, z, w, d, a, t = 'tile', floors = 2) {
    if (x === -18 && z === 21) {
      x = -54;
      z = 74;
      floors = 1;
      t = 'straw';
    }
    if (x === -7 && z === 27) {
      x = -63;
      z = 68;
      floors = 1;
    }
    if (x === -3 && z === 48) {
      x = -11;
      z = 52;
      floors = 1;
      t = 'straw';
    }
    let lot = lots[houses.length],
      paint = lot.color,
      y = height(x, z),
      h = 2.9 * floors,
      c = pick(['fff0cf', 'd4b99b', 'ead7b5', 'e8bc8d', 'ffe8bf']),
      rc = t === 'tile' ? pick(['cd8966', 'cd9b81', 'edb991', 'a38475', 'c29b87']) : t === 'straw' ? 'f7c779' : '8190a1';
    let mode = lot.id % 5;
    let reverse = [0, 3, 6, 8, 9, 71].includes(lot.id) || (lot.id > 11 && mode === 0);
    lot.reverse = reverse;
    c = ['ffe3b1', 'd1ceb0', 'e8bc89', 'ecd49f', 'f3d0b4', 'f6e6bd', 'ceb6a0'][lot.id % 7];
    if (t === 'tile') rc = ['c9957c', '945c48', 'd39463', 'ad8574', 'd4a373', 'b2735a'][lot.id % 6];
    block(x, z, w + 0.2, d + 0.2, a);
    obstacles.at(-1).hollow = lot.id;
    houses.push([x, z, w, d]);
    local(x, y, z, a, () => {
      let ways = windowsOf(lot);
      let open = (side) => [
        ...ways.filter((q) => q.side === side).map((q) => [q.at - q.w / 2 - 0.02, q.at + q.w / 2 + 0.02, q.y0 - 0.02, q.y1 + 0.02]),
        ...(side ? [] : [[-DOOR.w / 2, DOOR.w / 2, -1, DOOR.h]]),
      ];
      skin(mode === 1 || mode === 3 ? 'brick' : 's', w + 0.195, 3.05, d + 0.195, -0.284, stone, open);
      skin('s', w + 0.296, 0.395, d + 0.296, 0.18, stone, open, 3, 0.05);
      skin('p', w + 0.22, h - 1.12, d + 0.22, (h + 1.12) / 2, c, open);
      for (let s of [-1, 1]) for (let b of [-1, 1]) box('w', (s * w) / 2, h / 2, (b * d) / 2, 0.31, h + 0.3, 0.31, dark);
      for (let i = 0; i < 4; i++)
        local(0, 0, 0, i * H, () => {
          let W = i % 2 ? d : w,
            Z = (i % 2 ? w : d) / 2 + 0.12;
          for (let j of [1.14, 2.89, h]) {
            if (i || j !== 1.14) {
              box('w', 0, j, Z, W + 0.36, 0.173, 0.19, wood);
              continue;
            }
            // (the rail stops at the door posts)
            let e = (W + 0.36) / 2;
            aside(() => {
              for (let s of [-1, 1]) box('w', (s * (e + 0.8)) / 2, j, Z, e - 0.8, 0.173, 0.19, wood);
            });
            skip(2);
          }
          if (floors > 1) jetty(W, Z, h, mode, paint);
          if (i === 0) {
            door(0, Z);
            threshold(lot, Z);
            box('w', -1.39, 1.72, Z + 0.105, 0.95, 0.44, 0.13, dark);
            plaque(lot.type, -1.39, 1.72, Z + 0.176, 0.9);
            if (lot.id % 3 !== 1) {
              let W = lot.id % 3 === 0 ? w * 0.52 : 1.38;
              for (let sign of [-1, 1]) {
                let point = new V(sign * W, 0, Z + 1.24).applyMatrix4(frame);
                block(point.x, point.z, 0.14, 0.14, a);
                box('o', W * sign, 1.32, Z + 1.24, 0.145, 2.71, 0.14, paint);
                beam(W * sign, 2, Z + 1.24, (W - 0.52) * sign, 2.56, Z + 1.24, 0.115, 0.11, wood);
              }
              box('w', 0, 2.55, Z + 1.23, 2 * W + 0.27, 0.18, 0.18, dark);
              if (floors === 2 && lot.id % 3 === 0) {
                for (let j = 0; j <= 20; j++) box('o', (j / 10 - 1) * W, 3.34, Z + 1.45, 0.065, 0.96, 0.079, paint);
                box('w', 0, 3.81, Z + 1.45, 2 * W + 0.17, 0.12, 0.13, dark);
                box('o', 0, 2.8, Z + 0.73, W * 2 + 0.41, 0.19, 1.66, wood);
              } else box(t, 0, 2.87, Z + 0.74, W * 2 + 0.48, 0.153, 1.81, rc, 0, 0.257);
            }
          }
          for (let s of [-1, 1]) {
            windowAt(s * W * 0.311, 1.83, Z, 0.85, 1.132, i === 0);
            if (floors > 1) {
              if (i === 0 && [1, 4, 7, 13, 19].includes(lot.type)) oriel(s * W * 0.264, 4.355, Z, 1.462, paint);
              else windowAt(s * W * 0.245, 4.33, Z, mode === 2 ? 1.31 : 1.02, 1.43, i === 0);
              box('w', s * W * 0.39, 4.31, Z, 0.15, 2.87, 0.152, dark);
              beam(s * W * 0.394, 3.02, Z, s * W * 0.49, 5.54, Z, 0.128, 0.14, wood);
            }
          }
          if (floors > 1) box('w', 0, 4.42, Z, 0.154, 2.94, 0.17, wood);
        });
      let span = reverse ? w : d,
        run = reverse ? d : w,
        rise = span * r(0.425, 0.598);
      lot.rise = rise;
      local(0, 0, 0, reverse ? H : 0, () => {
        roof(run, span, h + 0.12, rise, t, rc);
        fascia(run, span, h + 0.12, rise, t, paint, mode);
      });

      if (!reverse && lot.id % 3 === 1 && w > 8.1 && t === 'tile') {
        lot.dormers = true;
        for (let side of [-1, 1])
          local(0, h + 0.46, side * (d * 0.5 - 0.42), side === 1 ? 0 : pi, () => {
            const pitch = rise / (d / 2);
            meeting(0.42 * pitch - 0.34, pitch, () => box('p', 0, 0.47, -0.47, 1.24, 1.28, 1.86, c));
            wallTri(1.26, 0.76, 0.46, 1.09, c);
            meeting(0.42 * pitch - 0.34, pitch, () => {
              for (let sign of [-1, 1]) box('tile', sign * 0.38, 1.42, -0.69, 1.25, 0.13, 2.56, rc, 0, 0, -sign * 0.83);
            });
            windowAt(0, 0.54, 0.47, 0.58, 0.76);
          });
      }
      // (the stack stands over the hearth, which is on the gable wall: homes/bones.ts)
      let X = reverse ? 0 : (r(-1, 1) < 0 ? -1 : 1) * (w / 2 - 0.62),
        Y = h + rise,
        back = reverse ? -(d / 2 - 0.62) : 0;
      lot.flue = [X, back];
      local(0, 0, back, 0, () => {
        box('brick', X, Y + 0.44, 0, 0.77, 2.48, 0.84, 'dd9c73', 0, 0, 0, 2.3);
        for (let j of [1.19, 1.36]) box('brick', X, Y + j, 0, 0.891, 0.13, 0.96, 'c3896a');
        for (let j of [-1, 1])
          put('s', new T.CylinderGeometry(0.154, 0.205, 0.55, 10, 1, true), X + 0.21 * j, Y + 1.96, 0, 1, 1, 1, 'b56645');
        box('s', X, Y + 1.63, 0, 0.94, 0.29, 1.06);
        if (r() < 0.27 || lot.type === 0 || lot.type === 4) {
          let p = new V(X, Y + 2.18, 0).applyMatrix4(frame);
          smoke.push(p);
        }
      });
    });
  }
  const smoke = [];
  function steeple(x, z, y, w, h, rise, church) {
    local(x, y, z, 0, () => {
      box('s', 0, (h - 4.75) * 0.5, 0, w, h + 1.35, w, 'f6e6c6');
      let R = w * 0.29;
      for (let j = 0; j < 4; j++)
        local(0, 0, 0, j * H, () => {
          let Z = w * 0.5;
          for (let Y of [h - 7, h - 3.16, h + 0.16]) box('s', 0, Y, Z, w + 0.55, 0.32, 0.51);
          for (let s of [-1, 1]) box('s', s * (w * 0.5 - 0.26), h * 0.5, Z, 0.59, h, 0.45, 'dcc5a1');
          arch(0, h - 3.18, Z - 0.11, R, 3.09 - R, 0.43, stone);
          for (let i = 1; i <= 3; i++) windowAt(0, ((h - 5) * i) / 4, Z, 0.59, 1.51);
        });
      box('w', 0, h - 0.624, 0, w - 0.3, 0.235, 0.272, wood);
      turned(
        [
          [0.034, -0.025],
          [0.697, -0.025],
          [0.774, 0],
          [0.779, 0.06],
          [0.61, 0.233],
          [0.518, 0.439],
          [0.42, 1.09],
          [0.344, 1.193],
          [0.178, 1.267],
          [0.138, 1.414],
          [0, 1.43],
        ],
        'plain',
        0,
        h - 2.286,
        0,
        'bc8841',
        28,
      );
      turned(
        [
          [0, -0.22],
          [0.08, -0.187],
          [0.124, -0.089],
          [0.067, 0.009],
          [0.061, 0.2],
        ],
        'plain',
        0,
        h - 2.286,
        0,
        '58412e',
      );
      for (let i = 0; i < (church ? 8 : 4); i++) {
        let a = (i * tau) / (church ? 8 : 4) + pi / 4;
        beam(0.845 * w * sin(a), h + 0.355, 0.845 * w * cos(a), 0, h + rise + 0.344, 0, 0.119, 0.119, '736349', 'o');
      }
      turned(
        [
          [0, 0],
          [0.19, 0.05],
          [0.25, 0.16],
          [0.216, 0.31],
          [0.078, 0.456],
          [0, 0.92],
        ],
        'plain',
        0,
        h + rise + 0.14,
        0,
        'd5aa56',
      );
      box('s', 0, h + 0.29, 0, w + 0.77, 0.25, w + 0.77);
      put(
        'slate',
        new T.ConeGeometry(w * 0.845, rise, church ? 8 : 4),
        0,
        h + 0.33 + rise * 0.5,
        0,
        1,
        1,
        1,
        '7489a1',
        euler(pi / 4),
      );
      beam(0, h + rise, 0, 0, h + rise + 2, 0, 0.11, 0.11, wood);
      if (!church) {
        // The two edges of adjacent strips share the same sampled fold.
        for (let j = 0; j < 22; j++) {
          let g = new T.PlaneGeometry(1, 1),
            p = g.attributes.position;
          for (let i = 0; i < 4; i++) {
            let t = (j + (i % 2)) / 22,
              f = 0.17 * sin(t * 11);
            p.setXYZ(i, -t * 3.05, 1.428 - t * 0.86 + 0.11 * sin(9 * t) + (0.5 - (i >> 1)) * (1 - t) * 0.84, f + t * 1.39);
          }
          g.computeVertexNormals();
          put('plain', g, 0, h + rise, 0, 1, 1, 1, j % 8 === 0 ? 'd9a635' : '163560');
        }
      }
    });
  }
  // Stone tracery and timber arcades distinguish the town's two civic buildings.
  function rose(y, z, radius) {
    local(0, y, z, 0, () => {
      put('plain', new T.CircleGeometry(radius, 48), 0, 0, 0, 1, 1, 1, '243742');
      for (let k of [1, 0.89, 0.256])
        put('s', new T.TorusGeometry(radius * k, radius * 0.056, 7, 36), 0, 0, 0.083, 1, 1, 1, stone);
      let loop = new T.TorusGeometry(0.213 * radius, 0.032 * radius, 6, 18);
      for (let j = 0; j < 12; j++) {
        let a = (tau * j) / 12,
          b = a + pi / 12;
        let X = 0.583 * radius * cos(a),
          Y = 0.583 * radius * sin(a);
        put(
          'plain',
          new T.CircleGeometry(0.201 * radius, 16),
          X,
          Y,
          0.037,
          1,
          1.36,
          1,
          j % 2 ? '813c31' : '2f6374',
          euler(0, 0, a - H),
        );
        put('s', loop, X, Y, 0.11, 1, 1.36, 1, stone, euler(0, 0, a - H));
        beam(
          0.243 * radius * cos(b),
          0.243 * radius * sin(b),
          0.125,
          0.89 * radius * cos(b),
          0.89 * radius * sin(b),
          0.125,
          0.063 * radius,
          0.071 * radius,
          stone,
          's',
        );
      }
      put('plain', new T.CircleGeometry(radius * 0.196, 24), 0, 0, 0.136, 1, 1, 1, 'b58949');
    });
  }
  function guildBalustrade() {
    for (let s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        let X = s * (2.26 + 4.52 * j);
        for (let [y, w, d] of [
          [0.779, 0.72, 0.98],
          [2.021, 0.89, 1.16],
          [2.17, 1.03, 1.32],
          [4.342, 0.71, 1.34],
          [4.683, 0.87, 1.34],
        ])
          box('s', X, y, 8.68, w, 0.178, d, stone);
        box('s', X, 1.04, 8.68, 0.621, 1.86, 0.985, 'e1ceb2');
      }
    }
    for (let j = -2; j <= 2; j++) {
      let X = j * 4.52;
      arch(X, 0, 9.091, 1.882, 2.11, 0.227, stone, 's', 23);
      box('s', X, 4.055, 9.21, 0.38, 0.56, 0.24, stone);
      for (let i = -4; i <= 4; i++) {
        box('o', X + 0.456 * i, 5.168, 9.035, 0.089, 0.894, 0.117, wood);
        box('o', X + 0.456 * i, 5.181, 9.035, 0.119, 0.172, 0.143, '956142');
      }
      for (let s of [-1, 1]) beam(X, 4.773, 8.97, X + s * 2.08, 5.576, 8.97, 0.112, 0.118, wood);
    }
    for (let y of [4.763, 5.625]) box('w', 0, y, 9.037, 23.14, 0.169, 0.192, '89583a');
    for (let i = -12; i <= 12; i++) {
      let X = 0.9 * i;
      box('w', X, 9.36, 7.12, 0.163, 0.183, 0.701, wood);
      beam(X, 8.949, 6.9, X, 9.32, 7.415, 0.13, 0.113, wood);
    }
  }
  function abbeyFront() {
    for (let s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        let X = s * (2.179 + j * 2.204);
        box('s', X, 4.142, 13.27, 0.581, 8.614, 0.875, stone);
        for (let y of [1.12, 5.315, 8.46]) box('brick', X, y, 13.27, 0.78, 0.222, 1.073, stone);
        box('slate', X, 8.784, 13.24, 0.917, 0.189, 1.302, '91a0a7', 0, 0.419);
      }
      for (let j of [3.34, 5.55, 7.71]) {
        local(j * s, 0, 13.044, 0, () => {
          windowAt(0, 5.168, 0, 0.998, 4.879);
          arch(0, 2.384, 0.238, 0.628, 5.235, 0.34, stone);
        });
      }
    }
    door(0, 13, 2.776, 3.591);
    for (let s of [false, true]) hang(210 + s, s ? ABBEY.door.w / 4 : -ABBEY.door.w / 4, 13.1, ABBEY.door.w / 2, ABBEY.door.h, '5c4030', s);
    for (let j = 0; j < 3; j++) arch(0, 0, 13.305 + j * 0.167, 1.447 + 0.198 * j, 3.61, 0.431, stone, 's', 21);
    for (let y of [4.71, 8.598]) box('s', 0, y, 13.142, 18.56, 0.21, 0.517, stone);
    rose(6.811, 13.505, 1.54);
  }
  function guildCloth(X) {
    let g = new T.PlaneGeometry(2.3, 4.69, 24, 32),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let u = p.getX(i),
        v = p.getY(i),
        t = 0.5 - v / 4.69;
      p.setXYZ(i, u, v + t ** 10 * abs(u) * 0.412, 0.093 * sin(u * 8 + t * 1.29) * (0.38 + t) + 0.152 * t * sin(t * 5 + u));
    }
    g.computeVertexNormals();
    put('banner', g, X, 4.23, 9.52, 1, 1, 1, white);
    for (let k of [-1, 1]) box('o', X + k * 0.91, 6.677, 9.44, 0.12, 0.16, 0.382, 'b58e45');
  }

  const hy = height(-24, -3);
  local(-24, hy, -3, -0.14, () => {
    block(-24, -3, 23.6, 13.6, -0.14);
    obstacles.at(-1).hollow = 200;
    let ways = guildWindows(),
      open = (side) => [
        ...ways.filter((q) => q.side === side).map((q) => [q.at - q.w / 2 - 0.02, q.at + q.w / 2 + 0.02, q.y0 - 0.02, q.y1 + 0.02]),
        ...(side ? [] : [[-GUILD.door.w / 2, GUILD.door.w / 2, -1, GUILD.door.h]]),
      ];
    skin('s', 23, 6.42, 13, 1.38, stone, open);
    skin('p', 23.7, 5.12, 13.7, 7.11, 'f2dcb9', open);
    // (the upper storey stands out over the lower: its underside)
    aside(() => {
      for (let s of [-1, 1]) {
        box('w', 0, 4.57, s * 6.67, 23.7, 0.06, 0.4, wood);
        box('w', s * 11.67, 4.57, 0, 0.4, 0.06, 13.1, wood);
      }
    });
    for (let i = 0; i < 4; i++)
      local(0, 0, 0, i * H, () => {
        let W = i % 2 ? 13.76 : 23.8,
          Z = i % 2 ? 11.88 : 6.86,
          count = i % 2 ? 4 : 7;
        for (let y of [4.38, 4.7, 6, 9.49]) box('w', 0, y, Z, W + 0.17, 0.235, 0.34, wood);
        for (let j = 0; j <= count; j++) {
          let X = W * (j / count - 0.5);
          box('w', X, 7, Z, 0.219, 5.49, 0.24, dark);
          if (j < count) {
            beam(X, 6.03, Z, X + (W / count) * 0.36, 4.8, Z, 0.166, 0.164, wood);
            beam(X + W / count, 6.03, Z, X + (W / count) * 0.64, 4.8, Z, 0.166, 0.164, wood);
            windowAt(X + (W / count) * 0.5, 7.74, Z, 1.44, 2.4);
            for (let a of [0, 1])
              beam(X + (a * W) / count, 9.45, Z, X + ((a ? 0.76 : 0.24) * W) / count, 6.14, Z, 0.17, 0.19, dark);
          }
        }
        // (two of the back ones are only walls: the Quest Wall and the tower stand behind them)
        if (i) for (let j = -1; j <= 1; j++) if (i !== 2 || j > 0) windowAt(j * W * 0.3, 2.56, Z - 0.278, 1.32, 2.11);
      });
    roof(23.7, 13.7, 9.62, 6.71, 'slate', '8193ad', true);
    for (let j = -2; j <= 2; j++) {
      arch(j * 4.52, 0, 8.68, 2, 2.11, 0.92, stone);
      box('s', j * 4.52, 4.46, 8.68, 4.56, 0.6, 1.23, stone);
      if (!j) {
        door(0, 6.58, 3.29, 3.8);
        for (let s of [false, true]) hang(200 + s, s ? GUILD.door.w / 4 : -GUILD.door.w / 4, 6.68, GUILD.door.w / 2, GUILD.door.h, '6b4a30', s);
      }
      else windowAt(j * 4.52, 2.46, 6.61, 1.68, 2.26);
    }
    for (let s of [-1, 1]) {
      let X = s * 6.78;
      guildCloth(X);
      box('w', X, 6.64, 9.52, 2.93, 0.104, 0.12, 'dcac56');
      for (let j = 0; j < 3; j++) {
        let v = new V(s * (j + 0.5) * 4.52, 0, 8.69).applyMatrix4(frame);
        block(v.x, v.z, 0.931, 1.35, -0.14);
      }
      for (let j = 0; j < 3; j++) box('s', s * (j + 1) * 4.52 - 2.26 * s, 0.19, 8.69, 0.931, 0.42, 1.35);
    }
    guildBalustrade();
    box('s', 0, 0.035, 8.28, 22.72, 0.135, 3.92);
  });
  steeple(-13.4, -9, hy, 4.97, 21.9, 5.13, false);
  block(-13.4, -9, 5, 5);
  const cy = height(-56, -52);
  local(-56, cy, -52, 0.11, () => {
    box('brick', 0, -0.172, 13.091, 18.58, 0.714, 0.708, stone);
    box('s', 0, 0.031, 13.78, 5.7, 0.206, 1.57, stone);
    box('s', 0, -0.062, 14.72, 6.081, 0.221, 0.41, stone);
    let ways = abbeyWindows();
    skin('s', 18, 14, 26, 2, 'e4c9aa', (side) => [
      ...ways.filter((q) => q.side === side).map((q) => [q.at - q.w / 2 - 0.02, q.at + q.w / 2 + 0.02, q.y0 - 0.02, q.y1 + 0.02]),
      ...(side ? [] : [[-ABBEY.door.w / 2, ABBEY.door.w / 2, -1, ABBEY.door.h], [-ROSE.r * 0.71, ROSE.r * 0.71, ROSE.y - ROSE.r * 0.71, ROSE.y + ROSE.r * 0.71]]),
    ]);
    // Tall lights between the buttresses, all down the nave.
    aside(() => {
      for (let q of ways)
        if (q.side)
          local(0, 0, 0, q.side * H, () => {
            windowAt(q.at, (q.y0 + q.y1) / 2, 9.02, q.w, q.y1 - q.y0);
            arch(q.at, q.y0 - 0.1, 9.1, q.w / 2 + 0.06, q.y1 - q.y0 + 0.1, 0.3, stone);
            box('s', q.at, q.y0 - 0.2, 9.16, q.w + 0.6, 0.2, 0.44, stone);
          });
    });
    roof(18, 26, 9, 7.16, 'slate', '7e8ca2');
    abbeyFront();
    for (let a of [-1, 1]) for (let j = -2; j <= 2; j++) box('s', a * 9.4, 4.15, j * 5, 0.8, 10, 1);
  });
  block(-56, -52, 20, 27.52, 0.11);
  obstacles.at(-1).hollow = 210;
  for (let x of [-62, -50]) steeple(x, -42, cy, 3.88, 16.6, 10.51, true);
  for (let lot of lots) {
    const { x, z, w, d, a, roof: t, floors } = lot;
    cottage(x, z, w, d, a, t, floors);
    if (lot.id % 10 === 9) flush();
  }
  flush();
  reset(1594308086);
  const deck = (x) => 4.93 - 0.007 * (x - 64) ** 2;
  for (let j = -1; j <= 1; j++) {
    let X = 64 + 8.46 * j;
    arch(X, -0.85, 12, 3.92, 1, 5.88, 'ebe0c5', 's', 31);
    for (let i = -15; i <= 15; i++) {
      let dx = i * 0.272,
        h = deck(X + dx) - 0.11,
        base = 0.1 + sqrt(max(0, 4.08 ** 2 - dx * dx));
      box('s', X + dx, (base + h) * 0.5, 12, 0.29, h - base, 5.88, stone);
    }
  }
  for (let s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      let x = 64 + s * (4.23 + 8.46 * i);
      box('s', x, 1, 12, 1.35, 4.88, 6.42, stone);
    }
  for (let j = -15; j <= 15; j++) {
    let x = 64 + j,
      y = deck(x);
    box('paving', x, y - 0.078, 12, 1.09, 0.28, 5.78, white, 0, 0, -0.014 * j);
    for (let a of [-1, 1]) {
      box('s', x, y + 0.36, 12 + a * 2.71, 1.035, 0.79, 0.42, stone);
      box('s', x, y + 0.802, 12 + a * 2.71, 1.035, 0.13, 0.52);
      if (j % 5 === 0) {
        box('s', x, y + 0.57, 12 + a * 2.71, 0.66, 1.29, 0.64);
        box('s', x, y + 1.24, 12 + a * 2.71, 0.78, 0.16, 0.78);
      }
    }
  }
  const mx = 106,
    mz = -43,
    my = height(mx, mz);
  // The mill's round wall opens for its door, which stands in a squared stone porch.
  function millway(g) {
    let p = g.attributes.position, keep = [];
    for (let i = 0, n = g.index.array; i < n.length; i += 3) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < 3; j++) (x += p.getX(n[i + j]) / 3), (y += p.getY(n[i + j]) / 3), (z += p.getZ(n[i + j]) / 3);
      if (z > 0 && abs(x) < 0.86 && y + 4.59 < 2.6 && hypot(x, z) > 2.5) continue;
      let to = Math.atan2(x, z);
      if (y + 4.59 > MILL_LIGHTS.y0 - 0.12 && y + 4.59 < MILL_LIGHTS.y1 + 0.12 && MILL_LIGHTS.turns.some((q) => abs(Math.sin((q - to) / 2)) * 8.4 < MILL_LIGHTS.w / 2 + 0.1)) continue;
      if (abs(y) < 6.4) keep.push(n[i], n[i + 1], n[i + 2]);
    }
    g.setIndex(keep);
    put('p', g, 0, 4.59, 0, 1, 1, 1, 'f3dfbb');
    door(0, 4.5);
    aside(() => {
      for (let s of [-1, 1]) box('s', s * 0.95, 1.1, 4.12, 0.4, 2.9, 0.98, stone);
      box('s', 0, 2.54, 4.12, 2.3, 0.44, 0.98, stone);
      box('slate', 0, 2.86, 4.1, 2.7, 0.14, 1.4, '6b6d76', 0, 0.2);
      // (the hill falls away here: steps up to the sill)
      for (let i = 0; i < 6; i++) box('s', 0, 0.12 - i * 0.165 - 0.6, 4.95 + i * 0.32, 2.1 + i * 0.05, 1.2, 0.34, stone);
    });
    // Four lights round its foot, each in a surround of stone.
    aside(() => {
      let { w, y0, y1 } = MILL_LIGHTS, m = (y0 + y1) / 2;
      for (let q of MILL_LIGHTS.turns)
        local(0, 0, 0, q, () => {
          for (let s of [-1, 1]) box('s', s * (w / 2 + 0.17), m, 4.05, 0.32, y1 - y0 + 0.36, 0.62, stone);
          box('s', 0, y1 + 0.13, 4.05, w + 0.1, 0.26, 0.62, stone);
          box('s', 0, y0 - 0.13, 4.1, w + 0.1, 0.26, 0.66, stone);
          windowAt(0, m, 4.2, w, y1 - y0);
        });
    });
    hang(220, 0, 4.6, DOOR.w, DOOR.h, '4c5a5e');
  }
  local(mx, my, mz, 0, () => {
    let g = new T.CylinderGeometry(2.72, 4.72, 13, 96, 60);
    let uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 3);
    put('slate', new T.ConeGeometry(3.58, 4.1, 18), 0, 13, 0, 1, 1, 1, '6b6d76');
    millway(g);
    for (let y of [4.8, 8.1]) windowAt(0, y, 4.21 - y * 0.132, 0.65, 1.23);
  });
  block(mx, mz, 8.2, 8.2);
  obstacles.at(-1).hollow = 220;
  flush();
  let mill = new T.Group(),
    sails = [];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 14; i++) {
      function sail(x, y, w, h, c) {
        let g = new T.BoxGeometry(w, h, 0.12);
        g.translate(x, y, 0);
        g.rotateZ(j * H);
        let col = color(c);
        g.setAttribute('tint', new T.Float32BufferAttribute(Array.from({ length: 24 }, () => col.toArray()).flat(), 3));
        sails.push(g);
      }
      if (!i) {
        sail(0, 4.64, 0.22, 9.24, wood);
        sail(1.37, 5.8, 0.11, 6.93, wood);
        sail(0.671, 5.74, 0.71, 6.91, 'dac28e');
      }
      sail(0.7, 2.41 + i * 0.52, 1.54, 0.093, wood);
    }
  mill.add(new T.Mesh(mergeGeometries(sails), material('plain')));
  mill.position.set(mx, my + 10, mz + 4.42);
  mill.rotation.z = 0.78;
  scene.add(mill);

  const fruit = new T.IcosahedronGeometry(1, 1);
  const pippin = new T.SphereGeometry(1, 14, 12);
  {
    let p = pippin.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      let lobe = cos(5 * Math.atan2(x, z)),
        w = (1 + 0.146 * y) * (1 + 0.031 * lobe);
      p.setXYZ(i, x * w, y * (1 - 0.229 * pow(abs(y), 15)) + 0.029 * lobe * (1 - y * y), z * w);
    }
    pippin.computeVertexNormals();
  }

  const groups = new Map();
  function inst(k, g, x, y, z, w, h, d, c, q = new Q()) {
    let a = groups.get(g);
    if (!a) {
      a = new Map();
      groups.set(g, a);
    }
    // (no stone comes up through a floor and no bough hangs in a room)
    if ((k === 'rock' || k === 'leaf') && wallsAt(x, z).e < (k === 'rock' ? 0.15 : sprays.includes(g) ? w * 0.9 : -0.1)) return;
    if (!a.has(k)) a.set(k, []);
    a.get(k).push([new M().compose(new V(x, y, z), q, new V(w, h, d)), color(c)]);
  }
  const stones = { v: [], n: [], uv: [], c: [], i: [] };
  function setStone(g, m, c) {
    let { position: p, normal: n, uv: u } = g.attributes,
      nn = new T.Matrix3().setFromMatrix4(m),
      base = stones.v.length / 3,
      v = new V();
    for (let i = 0; i < p.count; i++) {
      stones.v.push(...v.fromBufferAttribute(p, i).applyMatrix4(m));
      stones.n.push(...v.fromBufferAttribute(n, i).applyMatrix3(nn).normalize());
      stones.uv.push(u.getX(i), u.getY(i));
      stones.c.push(...c);
      if (!g.index) stones.i.push(base + i);
    }
    if (g.index) for (let i of g.index.array) stones.i.push(base + i);
  }
  // Every small thing in the village that there are many of: one crowd, so only
  // those in sight and big enough to see are drawn, plainer the smaller they look.
  const pieces = new Scatter('Village pieces', 24, 0),
    pieceKinds = new Map();
  function done() {
    for (let [g, variants] of groups)
      for (let [k, list] of variants) {
        // (rocks come in many shapes with a few copies of each: as crowds they would be a draw for every shape)
        if (k === 'rock') {
          let less = thinned(g, 0.4),
            pebble = thinned(g, 0.2);
          for (let [m, c] of list) {
            let wide = m.getMaxScaleOnAxis();
            setStone(wide > 0.7 ? g : wide > 0.1 ? less : pebble, m, c);
          }
          continue;
        }
        let id = pieceKinds.get(g)?.get(k);
        if (id === undefined) {
          id = pieceKinds.size * 100 + (pieceKinds.get(g)?.size ?? 0);
          if (!pieceKinds.has(g)) pieceKinds.set(g, new Map());
          pieceKinds.get(g).set(k, id);
          let round = g.type === 'SphereGeometry' || g === fruit;
          let kind = { name: 'Village ' + k + ' pieces', material: material(k), reach: 1400, shadowFrom: 99 };
          if (g.userData.ivy) pieces.kind(id, { ...kind, reach: 84, tiers: [{ geometry: farBough, every: 2 }, { geometry: lowBough, within: 45 }, { geometry: g, within: 12 }] });
          else {
            let n = (g.index ?? g.attributes.position).count / 3;
            pieces.kind(id, {
              ...kind,
              reach: round ? (g === pippin ? 47 : 62) : 1400,
              size: 1,
              tiers: g === twig ? [{ geometry: stick }, { geometry: g, within: 40 }] : n < 40 ? [{ geometry: g }] : [{ geometry: thinned(g, 0.12) }, { geometry: thinned(g, 0.4), within: 120 }, { geometry: g, within: 48 }],
            });
          }
        }
        for (let [m, c] of list) pieces.add(id, m, c);
      }
    groups.clear();
  }
  const shapes = [];
  for (let j = 0; j < 13; j++) {
    let g = new T.IcosahedronGeometry(1, 2),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      let u = 0.88 + noise(3 * x + z + j, 4 * y + x) * 0.28 + noise(10 * x - 3 * y, 9 * z) * 0.089;
      let f = (x) => Math.sign(x) * pow(abs(x), 0.68) * u;
      p.setXYZ(i, f(x) + 0.154 * y, f(y) + 0.12 * z, f(z) + 0.12 * x);
    }
    g.computeVertexNormals();
    shapes.push(g);
  }
  function rock(x, y, z, w, h, d) {
    inst(
      'rock',
      pick(shapes),
      x,
      y,
      z,
      w,
      h,
      d,
      tint(pick(['c9c8b6', 'd8c8a9', '93937c', 'aba590']), r(1.21, 1.67)),
      euler(r(-0.33, 0.33), r(-0.18, 0.18), r(-0.24, 0.24)),
    );
  }
  for (let j = 0; j < 32; j++) {
    let x = -0.37 - j * 0.61,
      z = 140 - j * 0.175 + sin(j * 0.6) * 0.1;
    for (let k = 0; k < 3; k++)
      rock(
        x + r(-0.099, 0.099),
        height(x, z) + 0.09 + k * 0.243,
        z + r(-0.18, 0.18),
        r(0.33, 0.47),
        r(0.14, 0.205),
        r(0.24, 0.39),
      );
    block(x, z, 0.57, 0.47);
  }
  for (let i = 0; i < 990; i++) {
    let z = r(-100, 132),
      x = river(z) + pick([-1, 1]) * (width(z) + r(-1.28, 3.46));
    if (abs(z - 12) < 5.4) continue;
    let w = r(0.13, 1.19);
    if (w > 0.65) block(x, z, w * 1.36, w * 1.26);
    rock(x, height(x, z) - w * 0.27, z, w, 0.71 * w, w * 0.86);
  }
  for (let i = 0; i < 780; i++) {
    let z = r(101, 151),
      x = r(-6, 6),
      w = r(0.014, 0.094);
    if (road(x, z) < 0.56) rock(x, height(x, z) + 0.006, z, w, 0.39 * w, 0.72 * w);
  }
  function fence(x, z, X, Z) {
    let n = Math.ceil(hypot(X - x, Z - z) / 2.62);
    for (let j = 0; j <= n; j++) {
      let a = lerp(x, X, j / n),
        b = lerp(z, Z, j / n),
        y = height(a, b);
      box('w', a, y + 0.53, b, 0.159, r(1.24, 1.57), 0.149, '966c48', r(-0.25, 0.28), r(-0.06, 0.06), r(-0.07, 0.07));
      if (j) {
        let u = a - (X - x) / n,
          v = b - (Z - z) / n;
        segment(u, v, a, b);
        for (let k of [0.42, 0.98]) beam(u, height(u, v) + k, v, a, y + k, b, 0.106, 0.134, '9e6f46');
      }
    }
  }
  fence(4.49, 148, 15.23, 77);
  fence(15.23, 77, 24, 77);
  fence(26.4, 77, 58, 78);
  fence(-7, 123, -17, 122);
  fence(-19.4, 122, -45, 119);
  fence(-25, 86, -53, 84);
  fence(19, 66, 49, 70);
  flush();
  reset(2549948109);
  function branch(points, sizes) {
    let curve = new T.CatmullRomCurve3(points.map((p) => new V(...p))),
      seg = (points.length - 1) * 6,
      sides = sizes[0] > 0.5 ? 18 : 10,
      g = new T.TubeGeometry(curve, seg, 1, sides),
      p = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i <= seg; i++) {
      let v = curve.getPointAt(i / seg),
        k = curve.getUtoTmapping(i / seg) * (sizes.length - 1),
        j = min(sizes.length - 2, Math.floor(k)),
        size = lerp(sizes[j], sizes[j + 1], k - j);
      for (let b = 0; b <= sides; b++) {
        let idx = i * (sides + 1) + b,
          t = new V()
            .fromBufferAttribute(p, idx)
            .sub(v)
            .multiplyScalar(size * (1 + 0.079 * sin((b * tau * 4) / sides + i * 0.23)))
            .add(v);
        p.setXYZ(idx, ...t);
        uv.setXY(idx, (b / sides) * max(0.48, Math.round(sizes[0] * 2.2)), ((curve.getLength() * i) / seg) * 0.526);
      }
    }
    g.computeVertexNormals();
    put('bark', g, 0, 0, 0, 1, 1, 1, 'c1ae94');
  }
  // Each spray is a curved woody shoot with spirals of branching stems.
  // Leaf midribs control the camber and the droop of the tip.
  function shoot(leaves, kind, coarse = false, mid = false) {
    let pos = [],
      tex = [],
      idx = [],
      rand = 0;
    const rand01 = () => hash(++rand, kind * 359 + leaves),
      f = (lo, hi) => lerp(lo, hi, rand01());
    function vertex(p, u, v) {
      pos.push(...p);
      tex.push(u, v);
      return pos.length / 3 - 1;
    }
    function stem(a, b, w) {
      let axis = b.clone().sub(a).normalize(),
        u = axis
          .clone()
          .cross(new V(0, 0, 1))
          .normalize(),
        v = u.clone().cross(axis);
      let j = pos.length / 3;
      for (let k = 0; k < 3; k++) {
        let n = u
          .clone()
          .multiplyScalar(cos((k * tau) / 3))
          .addScaledVector(v, sin((k * tau) / 3));
        vertex(a.clone().addScaledVector(n, w), -0.4, 0);
        vertex(b.clone().addScaledVector(n, w * 0.49), -0.4, 1);
        let i = j + 2 * k,
          l = j + ((2 * k + 2) % 6);
        idx.push(i, i + 1, l, i + 1, l, l + 1);
      }
    }
    function leaf(o, D, length, span) {
      let face = new V(f(-0.9, 0.9), f(0.41, 1), f(-0.74, 0.74)),
        U = D.clone().cross(face).normalize(),
        N = U.clone().cross(D).normalize();
      const at = (t, side, lift, u) =>
        vertex(
          o
            .clone()
            .addScaledVector(D, length * t)
            .addScaledVector(U, side * span)
            .addScaledVector(N, length * lift),
          u,
          t,
        );
      let j = at(0, 0, 0, 0.5);
      at(0.43, -0.93, 0.077, 0);
      if (coarse || mid) {
        at(1, 0, -0.1, 0.5);
        at(0.49, 1, 0.088, 1);
        idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
        return;
      }
      at(0.48, 0, 0.157, 0.5);
      at(0.46, 1, 0.066, 1);
      at(0.76, -0.64, 0.027, 0.08);
      at(0.73, 0.71, 0.058, 0.92);
      at(1, 0, -0.142, 0.5);
      for (let i of [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 5, 3, 4, 6, 2, 2, 6, 5]) idx.push(j + i);
    }
    let forks = coarse ? 8 : 12;
    for (let i = 0; i < forks; i++) {
      let t = i / forks,
        a = i * 2.398 + f(-0.29, 0.29);
      let R = f(0.31, 0.65) * sqrt(1 - 0.76 * t),
        o = new V(0, t * 0.81, 0),
        end = new V(R * cos(a), t * 0.81 + f(0.07, 0.39), R * sin(a));
      if (!coarse && !mid) {
        stem(o, new V(0, ((i + 1) / forks) * 0.81, 0), 0.014 - 0.009 * t);
        stem(o, end, 0.007);
      }
      for (let j = 0; j < leaves; j++) {
        let q = 0.11 + (0.89 * (j + rand01())) / leaves,
          p = o.clone().lerp(end, q);
        let b = a + f(0.58, 1.4) * (j % 2 ? 1 : -1),
          D = new V(cos(b), f(-0.82, 0.89), sin(b)).normalize();
        let L = (coarse ? (leaves < 5 ? 0.341 : 0.246) : kind === 0 ? 0.108 : kind === 3 ? 0.119 : 0.146) * f(0.71, 1.33);
        leaf(p, D, L, L * (kind === 1 ? 0.367 : kind === 2 ? 0.219 : 0.319));
      }
    }
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const ivyShoot = shoot(5, 1);
  ivyShoot.userData.ivy = true;
  const sprays = [shoot(12, 0), shoot(10, 1), shoot(14, 2)],
    distantSpray = shoot(9, 0, true);
  // The intermediate mesh preserves each individual leaf position and orientation.
  const mids = new Map(sprays.map((g, i) => [g, shoot([12, 10, 14][i], i, false, true)]));
  const woodShoot = shoot(9, 3);
  const twig = new T.CylinderGeometry(0.39, 1, 1, 6, 1, true),
    stick = new T.CylinderGeometry(0.39, 1, 1, 3, 1, true);
  function limb(p, q, radius) {
    let seg = q.clone().sub(p),
      mid = q.clone().lerp(p, 0.5);
    inst(
      'bark',
      twig,
      ...mid,
      radius,
      seg.length() + radius * 0.36,
      radius,
      'c8b396',
      new Q().setFromUnitVectors(up, seg.normalize()),
    );
  }
  // The trees' sprays, all of them, sorted by distance as the camera moves.
  const lowBough = shoot(3, 0, true),
    farBough = shoot(2, 0, true).scale(1.55, 1.55, 1.55),
    boughs = new Scatter('Village boughs', 26, 0);
  {
    let kind = (id, tiers) => boughs.kind(id, { name: 'Boughs', material: material('leaf'), reach: 1400, shadowFrom: 99, tiers });
    let far = { geometry: farBough, every: 3 },
      low = { geometry: lowBough, within: 112 };
    sprays.forEach((g, i) => kind(i, [far, low, { geometry: distantSpray, within: 52 }, { geometry: mids.get(g), within: 30 }, { geometry: g, within: 13 }]));
    kind(3, [far, low, { geometry: distantSpray, within: 56 }, { geometry: woodShoot, within: 11 }]);
  }
  function leafFlush() {
    for (let [i, g] of [...sprays, distantSpray].entries()) {
      let variants = groups.get(g);
      if (!variants) continue;
      for (let list of variants.values()) for (let [m, c] of list) boughs.add(i, m, c);
      groups.delete(g);
    }
  }
  function tree(x, z, h, type = 0) {
    // (a tree that has a house on it moves out to the yard)
    let by = wallsAt(x, z);
    if (by.e < 1) {
      let { q, u, v } = by,
        side = q.w / 2 - abs(u) < q.d / 2 - abs(v),
        U = side ? Math.sign(u) * (q.w / 2 + 1.8) : u,
        V = side ? v : Math.sign(v) * (q.d / 2 + 1.8);
      x = q.x + U * cos(q.a) + V * sin(q.a);
      z = q.z - U * sin(q.a) + V * cos(q.a);
    }
    let y = height(x, z),
      s = h / 14,
      elder = h > 18,
      apple = type === 1;
    block(x, z, s * 1.68, s * 1.68, 0, h * 0.57);
    if (apple) orchard.push(new V(x, y, z));
    let barkScale = elder ? 0.951 : apple ? 0.77 : 0.82;
    let axis = r(0, tau),
      D = new V(cos(axis), 0, sin(axis)),
      base = new V(x, y, z);
    const point = (u, v, w) => new V(x + h * u, y + h * v, z + h * w);
    const shift = (p, a, d, b) => p.clone().add(new V(cos(a) * d * h, b * h, sin(a) * d * h));
    const tintLeaf = apple ? '8ca644' : pick(['879f44', '91a94b', '86a944', '769551', 'a6ac4c']);
    const crown = (p, a, k, l) =>
      inst(
        'leaf',
        sprays[apple ? 1 : 2 * (type === 2 && x === 44)],
        ...p,
        k,
        k * r(0.89, 1.18),
        k,
        tint(tintLeaf, l),
        euler(H - a, r(0.38, 2.24), r(-0.89, 0.89)),
      );
    let shoulder = point(0.028 * D.x, 0.233, 0.028 * D.z),
      neck = point(-0.012 * D.x, 0.39, -0.012 * D.z),
      head = point(0.061 * D.x, 0.622, 0.061 * D.z);
    const woodCurve = (points, widths) =>
      branch(
        points.map((v) => v.toArray()),
        widths.map((w) => w * s * barkScale),
      );
    woodCurve([point(0, -0.038, 0), point(0, 0.09, 0), shoulder, neck, head], [1.52, 1.04, 0.798, 0.57, 0.24]);
    for (let i = 0; i < (elder ? 14 : 7); i++) {
      let a = i * 2.397 + r(-0.1, 0.1),
        end = shift(base, a, r(0.123, 0.232), 0);
      end.y = height(end.x, end.z) - 0.107 * s;
      let knee = shift(base, a, 0.073, 0.028);
      woodCurve(
        [shift(base, a, 0.034, r(0.064, 0.13)), knee, shift(base, a + 0.054, 0.11, 0.017), end],
        [0.396, 0.34, 0.196, 0.021],
      );
    }
    // Low, twisting limbs carry distinct fans of foliage separated by skylight.
    let n = elder ? 15 : apple ? 6 + Math.floor(hash(Math.floor(z * 49), 5) * 4) : 10;
    for (let i = 0; i < n; i++) {
      let t = i / (n - 1),
        a = axis + i * 2.4 + r(-0.28, 0.28),
        b = r(-0.6, 0.6);
      let root = i < 3 ? shoulder.clone().lerp(neck, t) : neck.clone().lerp(head, t * 0.87);
      if (i === n - 1) root = head;
      let reach =
        (apple ? 0.35 + 0.185 * hash(Math.floor(x * 39), 3) : elder ? 0.422 : 0.361) * sqrt(1 - 0.84 * t) * r(0.79, 1.09);
      if (elder && cos(a) < -0.69) reach *= 0.78;
      let end = shift(base, a, reach, 0.41 + t * 0.467 + r(-0.038, 0.046));
      let elbow = root.clone().lerp(end, 0.38);
      elbow.y += r(0.009, 0.07) * h;
      let knuckle = shift(root.clone().lerp(end, 0.695), a + H, 0.09 * b, r(-0.042, 0.027));
      woodCurve([root, elbow, knuckle, end], [0.446 - 0.17 * t, 0.298 - 0.097 * t, 0.153, 0.055]);
      let fans = elder ? 6 : apple ? 3 : 4;
      for (let j = 0; j < fans; j++) {
        let from = j === 0 ? elbow : j === 1 ? knuckle : end;
        let A = a + (j % 2 ? -1 : 1) * r(0.38, 1.81),
          L = r(0.074, 0.16);
        let fork = shift(from, A, L * 0.63, r(0.033, 0.079)),
          tip = shift(fork, A + 0.45, L * 0.47, r(-0.02, 0.082));
        limb(from, fork, 0.102 * s);
        limb(fork, tip, 0.056 * s);
        let K = elder ? 1.39 : apple ? 0.644 : 1.134;
        for (let k = 0; k < (elder ? 6 : 4); k++) {
          let dir = A + 2.399 * k,
            source = k === 0 ? fork : tip;
          let tip2 = shift(source, dir, r(0.035, 0.098), r(-0.044, 0.077));
          limb(source, tip2, 0.033 * s);
          let size = K * r(0.73, 1.08) * (apple ? 1 : h / 13);
          let shade = r(0.68, 1.17) * (0.746 + (0.357 * (tip2.y - y)) / h);
          crown(tip2, dir, size, shade);
          if ((k + j) % 4 !== 1) crown(tip2, dir + 2.24, size * 0.814, shade * 0.926);
          if (apple && k % 2) {
            let P = tip2.clone().add(new V(0, -0.136, 0));
            limb(tip2, P, 0.008);
            inst('apple', pippin, ...P, 0.066, 0.073, 0.069, pick(['bb4423', 'c75e2a', '8c221b', 'eaa344']));
          }
        }
      }
    }
    if (elder) {
      for (let j = 0; j < 4; j++) {
        let a = j * 1.762 + 0.3;
        let p = shift(base, a, 0.054, 0.091 + 0.036 * j);
        put('bark', new T.TorusGeometry(0.182, 0.074, 7, 19), ...p, 1, 1.6, 1, 'b29b79', euler(H - a, 0.19, 0.27));
      }
    }
    flush();
  }
  tree(oakX, oakZ, 19.5, 0);
  tree(-6.15, 139.45, 10.1, 0);
  tree(-11, 145, 12.4, 0);
  tree(-14.10852280087769, 115.55700500821695, 3.8782175560621543, 1);
  tree(-12.882281090747565, 108.33955935500562, 3.5261504390719347, 1);
  tree(-14.107579304985702, 101.62950462000444, 3.5951281898375598, 1);
  tree(-19.723170057553798, 116.8320862101391, 4.138967846187297, 1);
  tree(-19.0128499494493, 109.21002884833142, 3.639338830546476, 1);
  tree(-18.893010852541774, 101.18280884847044, 3.4597585669695397, 1);
  tree(-25.90323751527816, 116.04701756546274, 3.9518645879067478, 1);
  tree(-25.55436089882627, 108.69701714646071, 4.2198565041949045, 1);
  tree(-24.948348270878196, 100.66655241688713, 3.5874196764221415, 1);
  tree(-32.54735511509702, 116.19917908497155, 3.298695881932508, 1);
  tree(-32.47441375549883, 109.71576426150277, 4.240064216377213, 1);
  tree(-32.58113123910502, 102.59636466894298, 3.945763512237463, 1);
  tree(-19, 33, 9.141001716256142, 2);
  tree(-34, 8, 7.124046087730676, 2);
  tree(44, 2, 10.318512364290655, 2);
  tree(41, 28, 9.409326347988099, 2);
  tree(72, 3, 8.60390049777925, 2);
  tree(87, 24, 11.73610362270847, 2);
  tree(-47, -26, 7.082983394153416, 2);
  tree(-52, 34, 6.411516533698887, 2);
  tree(21, 42, 10.69916757568717, 2);
  tree(-11, 60, 10.33509710105136, 2);
  leafFlush();
  done();
  reset(543582015);

  const blocked = (x, z, t = 0.26) =>
    bucket(collisionGrid, x, z).some(
      ([a, b, w, d, c, s]) => abs((x - a) * c - (z - b) * s) < w + t && abs((x - a) * s + (z - b) * c) < d + t,
    );
  function grove(x, z, h) {
    if (!inValley(x, z)) return;
    let y = height(x, z);
    if (
      (abs(x - 64) < 22 && abs(z - 12) < 21) ||
      (x > 23 && x < 97 && z > 12 && z < 116) ||
      y < 0.7 ||
      field(x, z) ||
      (abs(x - mx) < 15 && abs(z - mz) < 16)
    )
      return;
    if (z < -125 && abs(x - river(z)) < 30) return;
    if (sq(x, z) < 1.27 || (x < -35 && x > -85 && z < -28 && z > -75)) return;
    if (hypot(x, z) < 193 && (road(x, z) < 1.46 || hypot(x, z) < 22 || blocked(x, z, 1.16) || (z > 49 && abs(x) < 29))) return;
    // These trees keep their bifurcating woody framework throughout the playable area.
    let near = abs(x) < 196 && abs(z) < 202,
      sown = fieldAt(x, z, 2);
    if (hypot(x, z) < 128) {
      if (!sown) block(x, z, h * 0.084, h * 0.084, 0, h * 0.5);
      r();
      r();
    }
    let k = 'tree' + ~~r(0, 5),
      c = tint('fffcdf', r(0.72, 1.27)),
      w = h * r(0.8, 1.36),
      a = r(-0.17, 0.17),
      b = r(-0.17, 0.17);

    if (sown) return; // (after its rolls, so the rest of the trees stand where they did)
    if (hypot(x, z) >= 128) block(x, z, h * 0.078, h * 0.078, 0, h * 0.5);
    let key = Math.floor(x * 743 + z * 1171),
      variety = key % 4,
      shape = variety === 1 ? 0.71 : 1;
    let tone = ['819e46', 'a3ad51', '74923e', '68874f', '96af5c'][abs(key) % 5];
    let pt = (a, d, t) => new V(x + d * h * cos(a), y + t * h, z + d * h * sin(a));
    let foot = pt(0, 0, -0.04),
      heart = pt(key, 0.026, 0.338),
      fork = pt(key + 1, 0.048, 0.639);
    limb(foot, heart, h * 0.048);
    limb(heart, fork, h * 0.029);
    for (let j = 0; j < 11; j++) {
      let u = j / 11,
        A = key + 2.398 * j,
        l = shape * (0.294 - 0.18 * u) * (0.79 + 0.42 * hash(j, key));
      let end = pt(A, l, 0.482 + 0.386 * u + hash(j, key + 17) * 0.112);
      let start = j < 6 ? heart : fork;
      limb(start, end, h * 0.017);
      for (let f = 0; f < 3; f++) {
        let d = A + f * 2.323,
          size = h * (0.239 + 0.098 * hash(j * 3 + f, key + 41));
        inst(
          'woodland',
          distantSpray,
          ...end,
          size,
          size,
          size,
          tint(tone, 0.682 + u * 0.35 + 0.17 * hash(j, key + 13 * f)),
          euler(d, 0.32 + 1.72 * hash(j + f, key), 0.47 * cos(j)),
        );
      }
    }
  }

  for (let j = 0; j < 6200; j++) {
    let x = r(-510, 510),
      z = r(-540, 403);
    if (noise(x * 0.023, z * 0.024) > 0.56 && hypot(x, z) > 110) grove(x, z, r(4.3, 12.7));
  }
  for (let j = 0; j < 1400; j++) {
    let x = r(-156, 165),
      z = r(-174, 95);
    grove(x, z, r(2.56, 8.78));
  }
  for (let j = 0; j < 260; j++) {
    let z = r(-163, 77);
    grove(river(z) + pick([-1, 1]) * (width(z) + r(2, 8)), z, r(2.2, 5.4));
  }
  // The meadow has its own deterministic seed stream.
  leafFlush();
  reset(1638949570);
  done();
  const petal = new T.SphereGeometry(1, 6, 4),
    bell = new T.CylinderGeometry(0.026, 0.055, 0.113, 8, 3, true);
  for (let i = 0; i < bell.attributes.position.count; i++) {
    let p = bell.attributes.position,
      u = p.getY(i);
    p.setY(i, u - 0.4 * p.getZ(i));
    p.setZ(i, p.getZ(i) + 5 * u * u);
  }
  bell.computeVertexNormals();
  function fox(x, z, h) {
    let y = height(x, z),
      c = pick(['c565a7', 'e196c5', 'f2e8ce', 'aa6aaa']);
    beam(x, y, z, x + 0.08 * h, y + h, z, 0.012, 0.014, '73943c', 'plain');
    for (let j = 0; j < 18; j++) {
      let a = j * 2.43,
        t = j / 18,
        l = h * (1 - 0.61 * t),
        X = x + 0.08 * h + sin(a) * 0.056 * l,
        Y = y + h * (0.41 + 0.58 * t),
        Z = z + cos(a) * 0.056 * l;
      inst('plain', bell, X, Y, Z, l, l, l, tint(c, 0.86 + t * 0.21), euler(a, -0.93));
      inst('plain', petal, X, Y + 0.027 * l, Z - 0.009 * l, 0.03 * l, 0.046 * l, 0.031 * l, c);
    }
    for (let j = 0; j < 8; j++)
      inst(
        'plain',
        petal,
        x + sin(j) * 0.08,
        y + 0.15 * h,
        z + cos(j) * 0.08,
        0.041 * h,
        0.168 * h,
        0.016 * h,
        '537238',
        euler(j, 0.83),
      );
  }
  for (let j = 0; j < 37; j++) {
    let x = r(-4.9, -0.24),
      z = r(140.4, 144.4);
    if (road(x, z) > -0.14) fox(x, z, r(0.39, 1.06));
  }
  for (let j = 0; j < 83; j++) {
    let x = r(-7, 8),
      z = r(124, 143);
    if (road(x, z) > 0.04) fox(x, z, r(0.21, 0.59));
  }
  flush();
  done();
  // The old oak leans over the viewpoint.
  let ay = height(-4.1, 139.9);
  branch(
    [
      [-4.2, ay - 0.2, 139.8],
      [-4.37, ay + 1.95, 139.7],
      [-4.08, ay + 2.79, 139.61],
      [-3.21, ay + 3.46, 139.08],
      [-1.81, ay + 4.17, 138.56],
      [0.74, ay + 4.63, 138.16],
    ],
    [0.68, 0.49, 0.412, 0.327, 0.18, 0.043],
  );
  for (let i = 0; i < 14; i++) {
    let x = -3.82 + i * 0.286,
      y = ay + 3.12 + 1.56 * sm(-4, 0.14, x),
      z = 139.4 - (x + 4) * 0.3;
    let X = x + r(-1.6, 0.54),
      Y = y + r(0.02, 1.73),
      Z = z + r(-1.7, 1);
    branch(
      [
        [x, y, z],
        [lerp(x, X, 0.42), y + 0.28, z - 0.21],
        [X, Y, Z],
      ],
      [0.093, 0.054, 0.013],
    );
    for (let b = 0; b < 7; b++)
      inst(
        'leaf',
        sprays[0],
        X,
        Y,
        Z,
        r(0.69, 1.23),
        r(0.73, 1.44),
        1,
        tint('9fb953', r(0.62, 1.02)),
        euler(r(-3, 3), r(-1.6, 1.6), r(-1.5, 1.5)),
      );
  }
  for (let i = 0; i < 135; i++) {
    let x = r(-8.1, -0.58),
      z = 140 + (x + 0.68) * 0.287 + r(-0.28, 0.42);
    inst(
      'leaf',
      ivyShoot,
      x,
      height(x, z) + r(0.22, 0.61),
      z,
      r(0.27, 0.69),
      r(0.23, 0.45),
      0.48,
      tint('7a9949', r(0.62, 1.03)),
      euler(r(-2.87, 2.87), r(-1.6, 1.1)),
    );
  }
  reset(1258509210);

  // Preserve the parcel decoration stream independently of the grain field.
  for (let n = 0; n < 118; n++) {
    let x = r(6.7, 40),
      z = r(97, 142);
    if (field(x, z)) for (let k = 0; k < 12; k++) r();
  }
  for (let [x, z, w, d] of houses) {
    let y = height(x, z);
    for (let i = 0; i < 6; i++) {
      let X = x + r(-w * 0.65, w * 0.65),
        Z = z + d * 0.57 + r(0.27, 0.98);
      if (sq(X, Z) < 1.02) continue;
      if (road(X, Z) < 0.79 || blocked(X, Z, 0.14)) continue;
      let Y = height(X, Z);
      for (let k = 0; k < 6; k++)
        inst(
          'leaf',
          ivyShoot,
          X + r(-0.41, 0.41),
          Y - 0.054,
          Z + r(-0.24, 0.24),
          0.879,
          0.951,
          0.812,
          k % 3 ? '7f9b4b' : '698434',
          euler(r(-1.5, 1.5), r(-0.51, 0.47)),
        );
      for (let b = 0; b < 6; b++)
        inst(
          'plain',
          fruit,
          X + r(-0.43, 0.43),
          Y + r(0.55, 0.86),
          Z + r(-0.32, 0.32),
          0.052,
          0.044,
          0.056,
          pick(['efda93', 'cf5961', 'bb578d']),
        );
    }
  }
  for (let x of [oakX - 4.7, oakX, oakX + 4.7])
    for (let z of [oakZ - 5.3, oakZ + 5.3]) {
      if (blocked(x, z, 1)) continue;
      local(x, height(x, z), z, r(-0.42, 0.42), () => {
        box('o', 0, 0.5, 0, 2.56, 0.16, 0.56, '936341');
        for (let s of [-1, 1]) box('w', s * 0.97, 0.24, 0, 0.19, 0.52, 0.46, wood);
      });
      block(x, z, 2.41, 0.6, 0, 0.58);
      action(x, z, 'rest', null, 1.56);
    }

  flush();
  done();
  // Public market. Goods and furniture share a local coordinate frame.
  const wares = [
    'Hearth loaf',
    'Indigo linen',
    'Split oak',
    'Russet apple',
    'Pear',
    'Clay jug',
    'Chestnut leather',
    'Madder yarn',
    'Lavender',
    'Cask',
    'Honey candle',
    'Wool',
    'Cider',
    'Ledger',
    'Trout',
    'Cheese',
    'Oats',
    'Slate',
    'Hide',
    'Sea glass',
  ];
  const hues =
    'ce873d 395e83 b47741 b0361d acc348 a85533 915133 b15756 896393 895836 f7ce73 cabca6 537141 804331 9ba9a7 eeba57 d6bd89 636362 885240 437872'.split(
      ' ',
    );
  const orb = new T.SphereGeometry(1, 12, 8);
  function turned(profile, k, x, y, z, c, n = 18) {
    put(
      k,
      new T.LatheGeometry(
        profile.map(([a, b]) => new T.Vector2(a, b)),
        n,
      ),
      x,
      y,
      z,
      1,
      1,
      1,
      c,
    );
  }
  function bread(x, y, z) {
    let kind = ~~r(0, 3);
    function loaf(X, Z, width, depth, h, turn) {
      local(X, y, Z, turn, () => {
        let g = new T.SphereGeometry(1, 22, 14),
          p = g.attributes.position;
        for (let j = 0; j < p.count; j++) {
          let a = p.getX(j),
            b = p.getY(j),
            c = p.getZ(j);
          let k = 1 + 0.038 * sin(13 * a + 4 * b) * sin(11 * c);
          p.setXYZ(j, a * width * k, max(0.001, (0.34 + b * 0.68) * h * k), c * depth * k);
        }
        g.computeVertexNormals();
        put('pastry', g, 0, 0, 0, 1, 1, 1, tint(pick(['dd9a4c', 'b97032', 'c78642', 'd79b59']), r(0.82, 1.1)));
        for (let i = -1; i <= 1; i++) {
          let u = i * 0.387;
          let points = [];
          for (let j = -4; j <= 4; j++) {
            let t = j * 0.143,
              a = u + t * 0.21;
            points.push(new V(a * width, h * (0.363 + 0.686 * sqrt(max(0, 1 - a * a - t * t))), depth * t));
          }
          put('pastry', new T.TubeGeometry(new T.CatmullRomCurve3(points), 9, 0.012, 5), 0, 0, 0, 1, 1, 1, 'f3ce83');
        }
      });
    }
    if (kind === 1) for (let j of [-1, 1]) loaf(x + j * 0.203, z, 0.205, 0.279, 0.251, r(-0.17, 0.17));
    else if (kind === 0) for (let j of [-1, 0, 1]) loaf(x, z + 0.206 * j, 0.391, 0.105, 0.141, r(-0.07, 0.07));
    else
      for (let j = -1; j <= 1; j++) for (let i of [-1, 1]) loaf(x + j * 0.267, z + i * 0.154, 0.13, 0.157, 0.144, r(-1.32, 1.32));
  }

  function display(id, x, y, z) {
    let c = hues[id];
    for (let j = -1; j <= 1; j++) box('o', x, y - 0.04, z + j * 0.24, 0.91, 0.07, 0.235, wood);
    for (let j of [-1, 1]) box('o', x + j * 0.445, y + 0.028, z, 0.043, 0.16, 0.74, wood);
    if ([3, 4, 16].includes(id)) {
      for (let j = 0; j < 27; j++) {
        let u = x + ((j % 5) - 2) * 0.153 + r(-0.018, 0.018),
          v = y + 0.08 + Math.floor(j / 15) * 0.133,
          b = z + ((Math.floor(j / 5) % 3) - 1) * 0.177;
        put('plain', petal, u, v, b, 0.083, id === 4 ? 0.103 : 0.081, 0.086, tint(c, r(0.65, 1.33)));
        box('w', u, v + 0.083, b, 0.012, 0.05, 0.013, wood, 0, 0.32);
      }
    } else if ([5, 12, 19, 10].includes(id)) {
      for (let j = -1; j <= 1; j++) {
        let X = x + j * 0.271;
        if (id === 10) {
          for (let k = -1; k <= 1; k++)
            turned(
              [
                [0.06, 0],
                [0.06, 0.23 + j * 0.052],
                [0, 0.23 + j * 0.052],
              ],
              'plain',
              X,
              y,
              z + k * 0.142,
              c,
              10,
            );
          continue;
        }
        turned(
          [
            [0.079, 0],
            [0.126, 0.105],
            [0.115, 0.246],
            [0.049, 0.335],
            [0.042, 0.45],
            [0.057, 0.46],
            [0.056, 0.49],
            [0.034, 0.49],
            [0.034, 0.42],
          ],
          'plain',
          X,
          y,
          z,
          tint(c, r(0.67, 1.15)),
        );
        turned(
          [
            [0.127, 0.088],
            [0.13, 0.115],
            [0.123, 0.215],
          ],
          'plain',
          X,
          y,
          z,
          'efcd91',
        );
        turned(
          [
            [0.129, 0.093],
            [0.131, 0.106],
          ],
          'plain',
          X,
          y,
          z,
          '774f2c',
        );
        turned(
          [
            [0.125, 0.196],
            [0.126, 0.211],
          ],
          'plain',
          X,
          y,
          z,
          '774f2c',
        );
        put('plain', orb, X, y + 0.147, z + 0.128, 0.038, 0.036, 0.006, '932e1e');
        if (id === 12)
          turned(
            [
              [0.036, 0.49],
              [0.038, 0.528],
              [0, 0.528],
            ],
            'o',
            X,
            y,
            z,
            'd8ac77',
          );
        if (id === 5) put('plain', new T.TorusGeometry(0.081, 0.018, 5, 14), X + 0.12, y + 0.26, z, 1, 1.42, 1, c);
      }
    } else if (id === 8) {
      for (let j = 0; j < 33; j++) {
        let X = x + r(-0.37, 0.37),
          Z = z + r(-0.24, 0.24),
          h = r(0.18, 0.5);
        beam(x, y, z, X, y + h, Z, 0.011, 0.011, '617033', 'plain');
        put('plain', petal, X, y + h, Z, 0.039, 0.093, 0.047, tint(c, r(0.7, 1.3)));
      }
    } else if (id === 0) {
      bread(x, y, z);
    } else if (id === 14) {
      for (let j = -1; j <= 1; j++) {
        let Z = z + j * 0.209;
        put('plain', orb, x, y + 0.097, Z, 0.327, 0.105, 0.114, tint(c, r(0.72, 1.21)));
        {
          put('plain', petal, x + 0.327, y + 0.11, Z, 0.075, 0.012, 0.092, c);
          put('plain', petal, x - 0.235, y + 0.16, Z, 0.017, 0.013, 0.017, black);
        }
      }
    } else if (id === 15 || id === 9) {
      turned(
        id === 15
          ? [
              [0.31, 0],
              [0.315, 0.13],
              [0.3, 0.154],
              [0, 0.154],
            ]
          : [
              [0.26, 0],
              [0.32, 0.45],
              [0.26, 0.84],
              [0, 0.84],
            ],
        'o',
        x,
        y,
        z,
        c,
      );
      if (id === 9)
        for (let h of [0.1, 0.68])
          turned(
            [
              [0.285, h],
              [0.294, h + 0.056],
            ],
            'plain',
            x,
            y,
            z,
            black,
          );
    } else
      for (let j = 0; j < 4; j++)
        local(x, y + 0.044 + j * 0.087, z, r(-0.14, 0.14), () => {
          box(id === 2 ? 'o' : 'plain', 0, 0, 0, 0.72, 0.076, 0.49, tint(c, r(0.62, 1.24)));
          box('plain', 0.21, 0, 0, 0.043, 0.081, 0.5, 'dba951');
          if (id === 13) box('plain', 0, 0, 0.245, 0.69, 0.055, 0.015, 'efdaab');
        });
  }
  const awnings = ['8f3423', '365e57', '506089', '98672c', '903f37', '566328'];
  function stall(x, z, a, id) {
    let y = height(x, z),
      c = awnings[stalls.length % 6];
    stalls.push({ x, z, id });
    block(x, z, 4.06, 2.2, a);
    local(x, y, z, a, () => {
      for (let s of [-1, 1])
        for (let q of [-1, 1]) {
          box('w', s * 1.91, 1.31, q, 0.103, 2.79, 0.1, wood);
          beam(s * 1.91, 1.92, q, s * 1.43, 2.41, q, 0.081, 0.08, wood);
        }
      for (let q of [-1, 1]) box('w', 0, 2.42, q, 4.38, 0.12, 0.12, dark);
      box('w', 0, 3.05, 0, 4.45, 0.13, 0.12, wood);
      for (let j = 0; j < 12; j++) {
        let X = (j - 5.5) * 0.37,
          C = j % 2 ? 'f1d69f' : c;
        let cloth = new T.PlaneGeometry(0.371, 2.68, 4, 16),
          p = cloth.attributes.position;
        for (let i = 0; i < p.count; i++) {
          let u = p.getX(i),
            v = p.getY(i);
          p.setXYZ(i, u, 3.117 - 0.56 * abs(v) - 0.135 * sin(abs(v) * 2.56) + 0.03 * cos(u * 16), v);
        }
        cloth.computeVertexNormals();
        put('plain', cloth, X, 0, 0, 1, 1, 1, C);
        for (let q of [-1, 1]) {
          let trim = new T.PlaneGeometry(0.371, 0.39, 10, 3),
            p = trim.attributes.position;
          for (let i = 0; i < p.count; i++) {
            let u = p.getX(i),
              v = p.getY(i) - 0.195;
            p.setXYZ(i, u, v * (1 - 0.44 * (u / 0.186) ** 2), q * 0.028 * cos(u * 16));
          }
          trim.computeVertexNormals();
          put('plain', trim, X, 2.456, 1.34 * q, 1, 1, 1, C);
        }
      }
      box('o', 0, 0.41, 0.52, 3.65, 0.83, 0.87, wood);
      for (let j = -8; j <= 8; j++) box('o', j * 0.206, 0.41, 0.986, 0.195, 0.78, 0.07, tint('aa7043', r(0.75, 1.26)));
      for (let j = -1; j <= 1; j++) display(id, j * 1.13, 0.92, 0.57);
      box('w', 0, 1.23, -0.8, 3.76, 0.1, 0.42, wood);
      for (let j of [-1, 1]) display(id, j, 1.36, -0.8);
    });
    action(x + sin(a) * 1.21, z + cos(a) * 1.21, 'market', id, 2.61);
  }
  detailReach = 62;
  for (let [i, x] of [-13, -6.5, 0, 12, 18.5, 25].entries()) {
    stall(x, -17, 0.04 * sin(i), [10, 13, 8, 3, 0, 4][i]);
    stall(x, 19, pi + 0.05 * cos(i), [9, 14, 5, 15, 1, 12][i]);
  }
  flush();
  detailReach = 0;
  local(springX, terrace, springZ, 0, () => {
    turned(
      [
        [2.5, -0.31],
        [2.5, 0.13],
        [2.22, 0.14],
        [2.22, 0.29],
        [2, 0.34],
        [2, 0.81],
        [2.11, 0.84],
        [2.11, 0.98],
        [1.8, 0.98],
        [1.8, 0.35],
      ],
      's',
      0,
      0,
      0,
      stone,
      48,
    );
    turned(
      [
        [1.84, 0.81],
        [0, 0.81],
      ],
      'plain',
      0,
      0,
      0,
      '548e86',
      48,
    );
    turned(
      [
        [0.64, 0.71],
        [0.65, 1],
        [0.39, 1.23],
        [0.28, 1.92],
        [0.45, 2.13],
        [1.04, 2.42],
        [1.07, 2.57],
        [0.19, 2.57],
        [0.16, 2.94],
        [0, 3.13],
      ],
      's',
      0,
      0,
      0,
      'e0c9a4',
      32,
    );
    for (let j = 0; j < 10; j++)
      local(0, 0, 0, (j * tau) / 10, () => {
        let arc = new T.CatmullRomCurve3(
          [
            [0, 2.55, 1],
            [0, 2.55, 1.19],
            [0, 2.07, 1.39],
            [0, 0.81, 1.62],
          ].map((p) => new V(...p)),
        );
        put('plain', new T.TubeGeometry(arc, 14, 0.024, 6), 0, 0, 0, 1, 1, 1, 'bce4e2');
        for (let n = 0; n < 6; n++)
          put('plain', petal, r(-0.14, 0.14), 0.825, r(1.55, 1.71), 0.033, r(0.02, 0.12), 0.04, 'd2f5f0');
        put('plain', orb, 0, 0.593, 2.01, 0.108, 0.161, 0.053, 'a57947');
      });
  });
  block(springX, springZ, 4.58, 4.58, 0, 1.65);
  action(springX, springZ, 'spring', null, 3.8);
  local(-11, height(-11, 0), 0, 0, () => {
    for (let q of [-1, 1]) box('w', q * 0.72, 1.59, 0, 0.22, 3.39, 0.25, wood);
    box('o', 0, 3.1, 0, 2, 0.24, 0.35, dark);
    turned(
      [
        [0.58, 0],
        [0.47, 0.119],
        [0.31, 0.53],
        [0.29, 0.69],
        [0.14, 0.81],
        [0.11, 1],
      ],
      'plain',
      0,
      1.98,
      0,
      'c39648',
      32,
    );
    put('plain', orb, 0, 1.97, 0, 0.13, 0.189, 0.13, black);
    beam(0, 1.91, 0, 0, 0.94, 0, 0.042, 0.043, 'cfb894');
  });
  block(-11, 0, 1.77, 0.55);
  action(-11, 0, 'bell', null);
  flush();
  detailReach = 39;
  for (let lot of lots) {
    let { x, y, z, a, w, d, type, id } = lot;

    if (id % 3 === 1 && id > 11) continue;
    let X = (id % 2 ? -1 : 1) * w * 0.302,
      Z = d / 2 + 1.01;
    local(x, y, z, a, () => {
      box('o', X, 0.69, Z, 1.22, 0.096, 0.81, wood);
      for (let q of [-1, 1]) box('w', X + q * 0.474, 0.32, Z, 0.11, 0.69, 0.64, dark);
      display(type, X, 0.82, Z);
    });
    block(x + X * cos(a) + Z * sin(a), z - X * sin(a) + Z * cos(a), 1.23, 0.83, a);
    flush();
  }
  flush();

  detailReach = 0;
  const movable = new T.Group();
  scene.add(movable);
  function gateHit(g, x, z, a = g.group.rotation.y) {
    let u = x - g.x,
      v = z - g.z;
    return abs(u * cos(a) - v * sin(a) - 1.2) < 1.43 && abs(v * cos(a) + u * sin(a)) < 0.34;
  }
  for (let [x, z] of [
    [24, 77],
    [-19.4, 122],
  ]) {
    let group = new T.Group(),
      index = scene.children.length;
    for (let i = 0; i < 6; i++) box('o', 0.16 + i * 0.409, 0.695, 0, 0.148, 1.22, 0.072, wood);
    for (let y of [0.23, 1.073]) box('w', 1.2, y, 0.06, 2.25, 0.131, 0.12, '9f6842');
    beam(0.11, 0.22, -0.08, 2.29, 1.11, -0.08, 0.104, 0.097, wood);
    flush();
    group.add(...scene.children.slice(index));
    group.position.set(x, height(x, z), z);
    let gate = { x, z, group, open: false };
    gates.push(gate);
    movable.add(group);
    action(x + 1.2, z, 'gate', gates.length - 1);
  }
  let drops = [];
  for (let j = 0; j < 2350; j++) {
    let x = r(-16, 16),
      y = r(-6, 13),
      z = r(-16, 16);
    drops.push(x, y, z, x + 0.03, y - 0.31, z + 0.01);
  }

  const droplet = new M(),
    springY = terrace;
  let mist = new T.InstancedMesh(petal, new T.MeshBasicMaterial({ color: 0xcde3dc }), 96);
  mist.frustumCulled = false;
  movable.add(mist);
  function updateOutdoor(ms, dt, p) {
    for (let { obj, sphere, reach } of details) obj.visible = sphere.distanceToPoint(p) < reach * min(1.2, 0.45 + 0.55 * bladeQuality.detail);
    meadow(p, dt);

    for (let g of gates) {
      let a = lerp(g.group.rotation.y, g.open ? (g.flip ? -1 : 1) * H : 0, min(1, dt * 6));
      if (!gateHit(g, p.x, p.z, a)) g.group.rotation.y = a;
      else if (abs(a) < 0.34 && g.open) g.flip = !g.flip;
    }
    mist.visible = court(p.x, p.z) < 45;
    if (!mist.visible) return;
    for (let i = 0; i < 96; i++) {
      let u = (i * 0.319 + ms * 0.00157) % 1,
        a = ((i % 10) * tau) / 10 + 0.032 * sin(i * 95),
        d = 1 + 0.71 * u;
      mist.setMatrixAt(
        i,
        droplet
          .makeScale(0.018, 0.032 + 0.049 * u, 0.018)
          .setPosition(springX + sin(a) * d, springY + 2.62 - 1.8 * u * u, springZ + cos(a) * d),
      );
    }
    mist.instanceMatrix.needsUpdate = true;
  }

  // Tiled cross-gables, bargeboards and carved ridge finials.
  for (let lot of lots) {
    let { x, z, y, id, roof: t, w, d, a, floors, color: c } = lot,
      h = floors * 2.9;
    local(x, y, z, a, () => {
      let Z = d / 2 + 0.23;
      if (!lot.reverse && id % 3 !== 1) {
        let X = w * (id % 2 ? 0.208 : -0.2),
          W = w * 0.198,
          Ht = min(d * 0.314, W * 1.28);
        local(X, h + 0.06, Z, 0, () => {
          wallTri(2 * W, Ht, 0.051, 0, 'ebd6ad');
          let A = Math.atan2(Ht, W),
            L = hypot(Ht, W);
          for (let s of [-1, 1]) {
            box(
              t,
              s * W * 0.5,
              Ht * 0.5,
              -d * 0.163,
              L + 0.41,
              0.172,
              d * 0.408,
              t === 'slate' ? '8b9da7' : t === 'tile' ? 'ba8a72' : 'e5ca98',
              0,
              0,
              -s * A,
            );
            beam(0, Ht + 0.17, 0.438, W * s * 1.12, -0.15, 0.438, 0.15, 0.14, dark);
            beam(0, Ht * 0.74, 0.096, W * s * 0.635, 0.045, 0.096, 0.117, 0.11, c);
            for (let i = 1; i < 6; i++)
              box('o', (s * W * i) / 5, Ht * (1 - i / 5) - 0.026, 0.38, 0.122, 0.21, 0.11, c, 0, 0, s * 0.33);
          }
          box('w', 0, Ht * 0.5, 0.11, 0.18, Ht, 0.17, dark);
          box('w', 0, Ht + 0.06, -d * 0.16, 0.14, 0.16, d * 0.43, dark);
          if (Ht > 1.8) windowAt(0, 0.751, 0.156, 0.61, 0.837);
          turned(
            [
              [0.081, 0],
              [0.086, 0.13],
              [0.035, 0.18],
              [0.079, 0.34],
              [0, 0.54],
            ],
            'plain',
            0,
            Ht + 0.079,
            0.398,
            'bc8949',
          );
        });
      }
      for (let s of [-1, 1]) {
        let U = s * (w / 2 - 0.15);
        for (let j = 0; j < 5; j++) box('s', U, 0.27 + j * 0.477, Z - 0.165, j % 2 ? 0.45 : 0.72, 0.439, 0.33, 'c2ab8f');
        if (floors === 2) {
          let W = w * 0.112;
          for (let k of [-1, 1]) beam(s * 0.24 * w, 3.09, Z, s * 0.24 * w + W * k, 3.55, Z, 0.098, 0.101, c);
          box('o', w * s * 0.24, 3.347, Z + 0.021, 0.082, 0.69, 0.083, c);
          if (id % 3 === 1) beam(0, 5.65, Z, s * w * 0.167, 4.96, Z, 0.16, 0.129, c);
        }
      }
    });
    if (id % 13 === 12) flush();
  }
  flush();
  const lampSites = [];
  function lantern(x, y, z) {
    lampSites.push(new V(x,y,z).applyMatrix4(frame));
    local(x, y, z, 0, () => {
      box('ember', 0, 0, 0, 0.291, 0.47, 0.29, 'ffbc55');
      for (let s of [-1, 1]) for (let b of [-1, 1]) box('plain', s * 0.148, 0, b * 0.148, 0.033, 0.49, 0.033, black);
      box('plain', 0, -0.246, 0, 0.371, 0.067, 0.37, black);
      put('plain', new T.ConeGeometry(0.331, 0.241, 4), 0, 0.35, 0, 1, 1, 1, '493b30', euler(0.785));
      put('plain', new T.TorusGeometry(0.077, 0.016, 6, 12), 0, 0.507, 0, 1, 1, 1, black);
    });
  }
  for (let z of [-14.58, 16.48]) {
    for (let x of [-15.42, 0.931, 8.68, 25.5]) {
      let y = height(x, z);
      box('o', x, y + 2.4, z, 0.158, 4.86, 0.16, wood);
      box('s', x, y + 0.256, z, 0.52, 0.56, 0.56, stone);
      box('w', x, y + 3.186, z, 1.39, 0.122, 0.123, wood);
      beam(x, y + 2.51, z, x + 0.53, y + 3.195, z, 0.104, 0.107, wood);
      lantern(x + 0.548, y + 2.587, z);
      block(x, z, 0.5, 0.5);
    }
    for (let [start, end] of [
      [-15.42, 0.931],
      [0.931, 8.68],
      [8.68, 25.5],
    ]) {
      let count = Math.floor((end - start) / 0.69),
        last;
      for (let i = 0; i <= count; i++) {
        let u = i / count,
          x = lerp(start, end, u),
          y = 4 + 4.63 - 1.17 * sin(pi * u);
        if (last) beam(last.x, last.y, z, x, y, z, 0.024, 0.026, dark);
        last = { x, y };
        if (i === 0 || i === count) continue;
        let g = new T.PlaneGeometry(0.486, 0.78, 5, 5),
          p = g.attributes.position;
        for (let j = 0; j < p.count; j++) {
          let v = p.getY(j) + 0.39,
            b = p.getX(j);
          p.setXYZ(
            j,
            b * (0.052 + (0.948 * v) / 0.78) + 0.115 * (0.78 - v),
            v - 0.78,
            0.062 * cos(b * 13 + i) * v + 0.142 * sin(v * 6 + i),
          );
        }
        g.computeVertexNormals();
        put('plain', g, x, y, z, 1, r(0.72, 1.16), 1, ['953128', 'e5b558', '315960', 'e0d1ac'][i % 4]);
      }
    }
  }
  // Circular paving apron with alternating spokes and a border of fieldstone.
  for (let j = 0; j < 3; j++) {
    let radius = 2.65 + 0.42 * j,
      n = 42 + 6 * j;
    for (let i = 0; i < n; i++) {
      let a = (tau * (i + 0.42 * j)) / n,
        x = springX + radius * sin(a),
        z = springZ + radius * cos(a);
      box('s', x, height(x, z) - 0.026, z, 0.38, 0.107, 0.387, i % 3 === 0 ? '9e7863' : 'd8c09b', a);
    }
  }
  for (let i = 0; i < 48; i++) {
    let a = (i * tau) / 48,
      x = oakX + 3.17 * sin(a),
      z = oakZ + 3.17 * cos(a);
    box('s', x, height(x, z) + 0.126, z, 0.397, 0.335, 0.41, tint(stone, r(0.8, 1.09)), a);
    block(x, z, 0.38, 0.41, a, 0.3);
    for (let j = 0; j < 4; j++) {
      let X = x - sin(a) * r(0.31, 0.78),
        Z = z - cos(a) * r(0.31, 0.78);
      inst(
        'leaf',
        ivyShoot,
        X,
        height(X, Z) - 0.022,
        Z,
        0.442,
        0.56,
        0.442,
        j % 3 ? '73982f' : 'a3b74a',
        euler(a + j, r(-0.44, 0.12)),
      );
      if (j === 1) fox(X, Z, r(0.36, 0.73));
    }
  }
  const planters = [];
  for (let [x, z] of [
    [-9, -9],
    [-9, 9],
    [20, -5],
    [20, 5],
    [28, -8],
    [27, 14],
    [-17, 9],
    [-31, 8],
  ]) {
    if (blocked(x, z, 0.85) || road(x, z) < 0) continue;
    let y = height(x, z);
    block(x, z, 1.09, 1.09);
    planters.push(new V(x,y,z));
    turned(
      [
        [0.33, -0.14],
        [0.499, 0.78],
        [0.561, 0.83],
        [0.56, 0.94],
        [0.46, 0.94],
        [0.45, 0.78],
        [0, 0.78],
      ],
      'o',
      x,
      y,
      z,
      '996241',
    );
    for (let h of [0.177, 0.68])
      turned(
        [
          [0.407 + h * 0.18, 0],
          [0.419 + h * 0.18, 0.065],
        ],
        'plain',
        x,
        y + h,
        z,
        black,
      );
    for (let j = 0; j < 34; j++) {
      let a = j * 2.4,
        X = x + 0.41 * cos(a),
        Z = z + 0.41 * sin(a),
        Y = y + 1 + r(-0.13, 0.26);
      inst('leaf', ivyShoot, X, Y - 0.211, Z, 0.413, 0.462, 0.423, j % 2 ? '729133' : '4a7736', euler(a, r(-0.51, 0.28)));
      for (let k = 0; k < 5; k++)
        inst(
          'plain',
          petal,
          X + 0.064 * cos(k * 1.257),
          Y + 0.172,
          Z + 0.064 * sin(k * 1.257),
          0.057,
          0.037,
          0.064,
          j % 3 ? 'c85438' : 'f6cc87',
        );
    }
  }
  flush();
  done();

  // The root of each tuft sits on the exact triangle used by the landscape.
  // Progressive layers share the same positions across quality levels.
  const meadowGroup = new T.Group(),
    sections = [16, 8, 8, 8, 16];
  const footTrail = Array.from({ length: 6 }, () => new T.Vector3(9999, 9999, 0));
  const meadowUniforms = { uNoise: val(worldNoise()), snowLoad: grassSnow, ...common, ...trackUniforms, tCountry: fieldMap, steps: val(footTrail), low: val(0), walker: val(new V()), power: val(1) };
  const grassVertex = trackGL + grassLightVertex + sheetGL + coastTintGL +
    windGL + grassSnowGL + wildTintGL +
    `
uniform mat4 mat;
uniform sampler2D depth;
uniform sampler2D tCountry;
uniform float clock,night,rain,low,power;
uniform vec3 walker,steps[6],sun;
attribute vec4 roots,traits;
attribute vec3 growth;
varying vec3 bladeColour;
void main(){
 vec2 root=roots.xz;
 float h=roots.w;
 float phase=traits.x*6.283185;
 // Two and over: beyond the painted country (the whole part says what land it is).
 float wild=step(1.5,traits.y),land=floor(traits.y-2.)/30.;
 float randomShade=fract(traits.y);
 float range=length(root-walker.xz);
 float nearQuality=1.-low*.33;
 float fade=1.-smoothstep(.64,1.,range/(growth.z*nearQuality));
 if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);bladeColour=vec3(0.);return;}
 float s=sin(phase),c=cos(phase);
 mat2 rot=mat2(c,s,-s,c);
 float along=uv.y;
 float high=position.y;
 vec2 forward=rot*growth.xy;
 vec2 spread=rot*position.xz;
 vec2 base=root+spread;
 float ground=roots.y+dot(spread,traits.zw);
 float broad=sward(root);
 float seed=sin(phase*9.+growth.x*23.);
 vec3 wind=breeze(base,clock);
 float flutter=sin(4.7*base.x+2.1*base.y-clock*6.2+seed)*.041;
 vec2 tilt=wind.xy*power*(1.+rain*.38)+vec2(flutter,.54*flutter);
 tilt+=forward*(.78+.24*seed);
 float press=0.;
 vec2 away=vec2(0.);
 if(range<9.){
   for(int j=0;j<6;j++){
    vec3 u=steps[j],v=steps[min(5,j+1)];
    vec2 seg=v.xy-u.xy;
    float alongStep=clamp(dot(base-u.xy,seg)/(.0001+dot(seg,seg)),0.,1.);
    vec2 offset=base-mix(u.xy,v.xy,alongStep);
    float radius=length(offset);
    float contact=(1.-smoothstep(.11,.76,radius))*mix(u.z,v.z,alongStep);
    if(contact>press){press=contact;away=offset/max(.06,radius);}
   }
 }
 float trailPressure=compression(base);
 if(trailPressure>press)away=normalize(forward+.001);
 press=max(press,trailPressure);
 tilt=mix(tilt,away*1.44,press);
 float lean=dot(tilt,tilt);
 float curvature=inversesqrt(1.+lean*1.23);
 vec2 bend=tilt*curvature;
 float tip=high*along;
 float loft=high*(1.-(1.-curvature)*along)*(1.-.74*press)*(1.-rain*.23);
 float load=drift(base);
 float lift=h*fade*(1.-.58*load);
 float width=(1.+.014*min(25.,range))*(1.+.21*low);
 width*=mix(.45,1.,smoothstep(2.,16.,range))+.31*(1.-step(25.,growth.z));
 // Short turf on the moor grows broad, or the earth shows between.
 float heath=smoothstep(1720.,2170.,root.x)*(1.-wild)*(1.-smoothstep(.10,.34,h));
 width*=1.+1.1*heath;
 vec2 view=walker.xz-base;
 vec2 eye=view*inversesqrt(.001+dot(view,view));
 vec2 lateral=vec2(eye.y,-eye.x);
 vec2 axis=normalize(vec2(forward.y,-forward.x)+.001);
 if(dot(axis,lateral)<0.)axis=-axis;
 vec2 edge=mix(lateral,axis,.45);
 vec2 point=base+bend*tip*lift;
 #if defined(BLOSSOM) || defined(EAR)
 point+=rot*normal.xz*fade;
 #else
 point+=edge*uv.x*width*fade;
 #endif
 vec3 world=vec3(point.x,ground+loft*lift,point.y);
 #if defined(BLOSSOM) || defined(EAR)
 world.y+=normal.y*fade;
 #endif
 // Receive the static landscape shadow while the tips move through it.
 vec3 st=(mat*vec4(base.x,ground+.29*h+.045,base.y,1.)).xyz*.5+.5;
 float light=1.;
 if(max(abs(st.x-.5),abs(st.y-.5))<.499)
 light=step(st.z-.00022,texture2D(depth,st.xy).r);
 light*=1.-.63*rain;
 float glint=pow(max(0.,dot(eye,normalize(sun.xz))),3.);
 float gloss=wind.z*(.47+.53*glint);
 float tint=clamp(.79*broad+.21*randomShade+.067*seed,0.,1.);
 vec3 hue=mix(vec3(.19,.455,.229),vec3(.68,.759,.258),tint);
 vec3 bottom=mix(vec3(.067,.176,.093),hue*.43,.48);
 vec3 top=hue+vec3(.129,.089,.026)+vec3(.17,.129,.074)*glint;
 top+=vec3(.195,.18,.131)*gloss;
 bottom=mix(bottom,hue*.74,heath*.8);
 vec3 colour=mix(bottom,top,smoothstep(-.08,1.07,along));
 float moor=smoothstep(1720.,2170.,root.x)*(1.-wild);
 float gold=sere(root);
 float heather=moor*(1.-.9*gold)*smoothstep(.70,1.44,sin(.42*root.x+sin(root.y*.77))+cos(.63*root.y+.12*root.x)+.39*randomShade);
 colour=mix(colour,colour*vec3(.88,.86,1.24),moor);
 colour=mix(colour,vec3(.57,.283,.533)*(.62+.48*seed),heather*smoothstep(.57,.93,along));
 colour=mix(colour,vec3(.72,.60,.25)*(.34+.86*along)*(.78+.4*seed),gold*(.30+.5*broad));
 if(wild>.5)colour=wildGrass(root,land,along,randomShade)+vec3(.12,.1,.05)*(gloss+glint)*along;
 colour*=.82+.24*randomShade+.07*seed+.055*dot(eye,normalize(forward+.001));
 colour+=vec3(.017,.029,.016)*along;
 #ifdef EAR
 if(uv.x>0.)colour=mix(vec3(.684,.474,.195),vec3(1.,.889,.52),uv.x*.83)+.09*seed;
 #endif
 #ifdef BLOSSOM
 if(uv.x>0.){
  float colony=sin(root.x*.87+root.y*.48)+.6*cos(root.y*1.15)+.44*randomShade;
  vec3 petal=colony<-.34?vec3(.66,.56,.98):colony<.27?vec3(.99,.326,.189):colony<.77?vec3(1.,.763,.17):vec3(1.,.981,.832);
  petal=mix(petal,vec3(.892,.52,.893),moor*.84);
  colour=uv.x>1.01?vec3(.86,.43,.045):petal*(.61+.44*uv.x);
 }
 #endif
 colour*=mix(vec3(.46,.57,.614),vec3(1.04,1.015,.974),light);
 // Filter the same irradiance map as distant clumps and the ground.
 float county=smoothstep(0.,8.,max(abs(root.x-2.)-175.,abs(root.y-19.5)-163.5));
 vec2 fieldUV=landUV(root);
 vec4 survey=wild>.5?vec4(0.,0.,0.,1.):texture2D(tCountry,fieldUV);
 float openness=survey.a;
 grassLight(world,openness,county*woodShade(survey));
 float shelter=county*(1.-openness);
 colour*=mix(vec3(1.),vec3(.32,.53,.59),shelter);
 colour=frosted(colour,load,along,light);
 colour*=1.-.3*press;
 colour*=mix(1.,.94,light);
 colour*=mix(vec3(1.),vec3(.27,.395,.59),night);
 float fog=1.-exp(-.00153*range);
 bladeColour=mix(colour,vec3(.638,.683,.715)*(1.-night*.71),fog+.17*rain*smoothstep(7.,42.,range));
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
  const grassFragment = grassLightFragment + `varying vec3 bladeColour;
void main(){gl_FragColor=sRGBTransferEOTF(vec4(filterGrass(max(bladeColour,vec3(0.))),${bladeQuality.post?'0.':'1.'}));
 #include <colorspace_fragment>
 }`;
  function pastureMaterial(defines) {
    return new T.ShaderMaterial({
      defines,
      lights: true,
      uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.lights), ...meadowUniforms },
      vertexShader: grassVertex,
      fragmentShader: grassFragment,
      side: T.DoubleSide,
    });
  }
  const grassShader = pastureMaterial({}),
    earShader = pastureMaterial({ EAR: 1 }),
    flowerShader = pastureMaterial({ BLOSSOM: 1 });
  // Templates are shared by every tile. Position encodes spread and height.
  // The extra normal attribute holds offsets for each floret or grain.
  function plantTemplate(kind, segments, range, spread, size) {
    let pos = [],
      growth = [],
      uv = [],
      offset = [],
      idx = [];
    const vertex = (x, h, z, lateral, t, u, v, X = 0, Y = 0, Z = 0) => {
      let i = pos.length / 3;
      pos.push(x, h, z);
      growth.push(u, v, range);
      uv.push(lateral, t);
      offset.push(X, Y, Z);
      return i;
    };
    if (kind === 'leaf') {
      for (let k = 0; k < 6; k++) {
        let a = k * 2.4,
          b = a + 0.71,
          rad = spread * (0.48 + 0.52 * hash(k, 34));
        let x = rad * cos(a),
          z = rad * sin(a),
          L = 0.68 + 0.47 * hash(k, 16);
        let u = 0.41 * cos(b),
          v = 0.41 * sin(b),
          n = pos.length / 3;
        for (let j = 0; j < segments; j++) {
          let t = j / segments,
            w = size * (1 - t * t * 0.86) * (0.81 + 0.33 * hash(k, 12));
          for (let side of [-1, 1]) vertex(x, L * t, z, w * side, t, u, v);
          if (j) {
            let i = n + 2 * j;
            idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
          }
        }
        let top = vertex(x, L, z, 0, 1, u, v);
        idx.push(top - 2, top - 1, top);
      }
    } else {
      let flower = kind === 'flower',
        u = 0.18,
        v = -0.13;
      function vert(t, x, y, z, C = 0) {
        return vertex(0, t, 0, C, t, u, v, x, y, z);
      }
      for (let axis of [0, 1])
        for (let j = 0; j <= 2; j++) {
          let t = j / 2,
            w = 0.004 * (1 - 0.4 * t),
            n = pos.length / 3;
          for (let s of [-1, 1]) vert(t, axis ? 0 : s * w, 0, axis ? s * w : 0);
          if (j) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
        }
      if (flower) {
        for (let k = 0; k < 7; k++) {
          let a = (k * tau) / 7,
            x = cos(a),
            z = sin(a),
            Y = sin(4 * a) * 0.009;
          let p = vert(1, 0, 0, 0, 0.17);
          for (let s of [-1, 1]) vert(1, x * 0.037 - z * s * 0.016, 0.011 + Y, z * 0.037 + x * s * 0.016, 0.84);
          vert(1, x * 0.056, 0.015 + Y, z * 0.056, 1);
          idx.push(p, p + 1, p + 2, p + 1, p + 2, p + 3);
          let a2 = a + tau / 7;
          let m = vert(1, 0, 0.017, 0, 2);
          vert(1, x * 0.016, 0.007, z * 0.016, 2);
          vert(1, 0.016 * cos(a2), 0.007, 0.016 * sin(a2), 2);
          idx.push(m, m + 1, m + 2);
        }
      } else
        for (let j = 0; j < 13; j++) {
          let a = j * 2.4,
            t = 0.823 + j * 0.014,
            x = cos(a),
            z = sin(a);
          let n = vert(t, 0, 0, 0, 0.43);
          for (let s of [-1, 1]) vert(t, x * 0.018 - z * s * 0.007, 0.03 + 0.012 * s, z * 0.018 + x * s * 0.007, s < 0 ? 0.75 : 1);
          idx.push(n, n + 1, n + 2);
        }
    }
    const g = new T.BufferGeometry();
    for (let [k, a, n] of [
      ['position', pos, 3],
      ['uv', uv, 2],
      ['growth', growth, 3],
      ['normal', offset, 3],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    g.setIndex(idx);
    return g;
  }
  const layers = [
    [plantTemplate('leaf', 1, 52, 0.267, 0.043), grassShader, 4.1, 52],
    [plantTemplate('leaf', 2, 23, 0.16, 0.022), grassShader, 10, 23],
    [plantTemplate('leaf', 3, 10.8, 0.109, 0.0135), grassShader, 20, 10.8],
    [plantTemplate('ear', 0, 19, 0, 0), earShader, 9.45, 19],
    [plantTemplate('flower', 0, 30, 0, 0), flowerShader, 4.9, 30],
  ];
  const patches = layers.map(([model, material], l) => new Turf(meadowGroup, 'Meadow ' + ['tufts, far', 'tufts', 'blades', 'ears', 'flowers'][l], model, material, ['roots', 'traits'], 3 + l));
  // Each kind thins toward the end of its reach, where the coarser one already stands.
  for (const [l, thin] of [[0, 0.35], [1, 0.4], [2, 0.45]]) patches[l].share = (d) => 1 - thin * sm(0.25, 0.95, d / (layers[l][3] * bladeQuality.grassReach + 0.01));
  // Ground coordinates follow PlaneGeometry's fixed diagonal even on steep slopes.
  function soil(x, z) {
    let { position, tint } = landSurface.geometry.attributes;
    let X = ((x + 174) * 559) / 352,
      Z = ((z + 145) * 526) / 329,
      i = Math.floor(X),
      j = Math.floor(Z);
    if (i < 0 || i >= 559 || j < 0 || j >= 526) return;
    let dx = X - i,
      dz = Z - j,
      index = i + j * 560,
      sign = 1;
    if (dx + dz > 1) {
      index += 561;
      dx = 1 - dx;
      dz = 1 - dz;
      sign = -1;
    }
    let a = position.getY(index),
      b = position.getY(index + sign) - a,
      c = position.getY(index + 560 * sign) - a;
    let y = a + b * dx + c * dz,
      trail = tint.getX(index) * (1 - dx - dz) + tint.getX(index + sign) * dx + tint.getX(index + 560 * sign) * dz;
    return [y, (sign * b * 559) / 352, (sign * c * 526) / 329, trail];
  }
  function growTile({ x, z, id }, level) {
    let section = sections[level],
      density = layers[level][2];
    let base = ((x * 1000 + z) / section) * 997 + level * 13,
      roots = [],
      traits = [],
      low = Infinity,
      high = -Infinity;
    const count = Math.ceil(section * section * density * bladeQuality.grassShare);
    let beyond = null;
    for (let i = 0; i < count; i++) {
      let key = i * 29;
      let X = x + hash(base, key) * section,
        Z = z + hash(key + 53, base) * section;
      const town = inValley(X, Z);
      if (!town && !inCountry(X, Z)) {
        // Other lands: the world map says what stands there (groundCover.ts).
        const [grass, bloom, land] = (beyond ??= coverOver(x, z, section))(X, Z);
        const roll = hash(key + 41, base + 77), pick = hash(base + 65, key), shade = hash(key + 21, base + 3);
        if (roll >= grass * 0.85 || (level === 3 && pick > 0.2 * (1 - land)) || (level === 4 && pick > bloom * sm(0.5, 0.74, noise(X * 0.14, Z * 0.14 + 91) * 0.6 + noise(X * 0.52 + 24, Z * 0.52 - 4) * 0.4))) continue;
        if (fieldAt(X, Z)) continue;
        const [y, u, v] = facet(X, Z, heightAt);
        if (abs(u) + abs(v) > 1.5) continue;
        const tall = (0.3 + 0.36 * noise(X * 0.098 + 8, Z * 0.098) + 0.16 * noise(X * 0.351, Z * 0.351)) * (0.83 + 0.23 * pick);
        const kind = land < 0.18 ? 1 : land < 0.5 ? 0.72 : land < 0.84 ? 1.2 : 0.85;
        roots.push(X, y - 0.029, Z, tall * kind * (0.55 + 0.45 * grass) * (level > 2 ? 1.18 : 1));
        traits.push(hash(key + 91, base + 22), 2 + Math.round(land * 30) + 0.99 * shade, u, v);
        low = min(low, y);
        high = max(high, y);
        continue;
      }
      if ((!town && !county) || green(X, Z) < 1.022 || court(X, Z) < 5.6 || (abs(X - 64) < 16 && abs(Z - 12) < 3.43) || dug(X, Z)) continue;
      // Sown ground belongs to the crops (glen/crops.ts); only a mown hayfield keeps its grass.
      const sown = fieldAt(X, Z);
      if ((sown && (sown.crop !== 'hay' || level > 2)) || (!town && grainAt(fieldIndex(X, Z)))) continue;
      if (level === 3 && hash(key + 65, base + 89) > 0.33) continue;
      let ground = town ? soil(X,Z) : countrySoil(X,Z,heightAt);
      if (!ground) continue;
      let [y, u, v, trail, sunlight] = ground;
      const shadeDensity = town ? 0 : cover(X,Z);
      if(shadeDensity > 0 && hash(key+173,base+619) < sm(.13,.87,shadeDensity)) continue;
      if (!town && y < 4.2 && X > 2470 && strandAt(X, Z, y) > 0.3 + 0.6 * hash(key + 41, base + 77)) continue;
      if ((y < (town ? 0.3 : 0.68) && X > -700) || trail > 0.88 || abs(u) + abs(v) > 1.32 || blocked(X, Z, 0.029)) continue;
      const bankGrowth = town ? 1 : shoreGrowth(X, Z);
      if (bankGrowth < 1 && hash(key + 707, base + 219) >= bankGrowth) continue;
      let colour = hash(key + 21, base + 3);
      let leaf = hash(base + 65, key),
        patch = noise(X * 0.351, Z * 0.351),
        lush = noise(X * 0.098 + 8, Z * 0.098);
      let margin = sm(0.81, 0.042, trail + (0.5 - patch) * 0.247);
      if (Z > 84 && X > -13 && X < 18) margin *= 0.175 + 0.825 * sm(-0.89, 0.012, road(X, Z));
      let tall = (0.331 + 0.41 * lush + 0.18 * patch) * (0.83 + 0.23 * leaf);
      let h = margin * tall * lerp(0.55, 1, sm(1.04, 1.74, sq(X, Z)));
      if(!town) h*=grassScale(X,Z,Math.hypot(u,v),trail,sunlight)*(1-.73*shadeDensity)*(.18+.82*bankGrowth);
      let cut = sown ? 1 : town ? upkeep(X, Z) : 0;
      h = lerp(h, margin * (0.139 + 0.042 * patch + 0.026 * leaf), cut);
      if (level === 3) {
        if (h < 0.2 || leaf > sm(0.31, 0.83, patch) * 0.71) continue;
        h *= 1.16 + 0.12 * colour;
      } else if (level === 4) {
        let bed = noise(X * 0.52 + 24, Z * 0.52 - 4) * 0.58 + noise(X * 0.14, Z * 0.14 + 91) * 0.42;
        if (h < 0.256 || leaf > sm(0.525, 0.793, bed) * 0.95) continue;
        h *= 1.1 + 0.27 * colour;
      }
      if (h < 0.065) continue;
      let phase = hash(key + 91, base + 22);
      roots.push(X, y - 0.029, Z, h);
      traits.push(phase, 0.999 * colour, u, v);
      low = min(low, y);
      high = max(high, y);
    }
    const tufts = [];
    for (let i = 0; i < roots.length; i += 4) for (const list of [roots, traits]) for (let k = 0; k < 4; k++) tufts.push(list[i + k]);
    patches[level].set(id, tufts, x + section / 2, roots.length ? (low + high) / 2 + 0.5 : 0, z + section / 2, roots.length ? hypot(section * 0.7072 + 1.55, (high - low) * 0.5 + 1.21) : 1);
  }
  let meadowKey,
    stepTime = 0;
  // Trim only settled land and door verges. Keep stalks, orchard and hills wild.
  function upkeep(x, z) {
    let town = sm(1.12, 0.77, Math.hypot((x - 4) / 88, (z + 4) / 69));
    let edge = sm(8, 3, court(x, z));
    for (let lot of bucket(pads, x, z)) {
      let dx = x - lot.x,
        dz = z - lot.z,
        c = cos(lot.a),
        s = sin(lot.a);
      let wall = max(abs(dx * c - dz * s) - lot.w * 0.5, abs(dx * s + dz * c) - lot.d * 0.5);
      edge = max(edge, sm(7.1, 1.45, wall));
    }
    return max(edge, town);
  }
  function meadow(p, dt) {
    let x = p.x,
      z = p.z;
    meadowUniforms.walker.value.copy(p);
    const ratio = bladeQuality.grassReach;
    meadowUniforms.low.value = (1 - ratio) / 0.33;
    meadowUniforms.power.value = 1 + 0.23 * sin(0.33 * common.clock.value) + 0.12 * sin(0.79 * common.clock.value);
    let prev = footTrail[0];
    let leap = hypot(x - prev.x, z - prev.y) > 3;
    if (leap) for (let tip of footTrail) tip.set(x, z, 0);
    stepTime += dt;
    if (stepTime > 0.13) {
      for (let j = 5; j > 0; j--) footTrail[j].copy(footTrail[j - 1]);
      stepTime = 0;
    }
    for (let j = 1; j <= 5; j++) footTrail[j].z = max(0, footTrail[j].z - dt * 1.29);
    prev.set(x, z, p.y-heightAt(x,z)<2.65 ? 1 : 0);
    let a = Math.floor(x / 2),
      b = Math.floor(z / 2),
      key = a * 1000 + b;
    if (key !== meadowKey) {
      let first = leap || meadowKey === undefined;
      meadowKey = key;
      wanted.length = 0;
      if (ratio > 0 && bladeQuality.grassShare > 0)
        for (let l = 0; l < layers.length; l++) {
          let section = sections[l],
            reach = layers[l][3] * ratio,
            radius = section * 0.7072 + 2.9,
            tiles = patches[l],
            span = Math.ceil((reach + radius) / section);
          tiles.reach = reach;
          for (let id of [...tiles.keys()]) {
            // (squares are numbered i * 8192 + j)
            let i = Math.round(id / 8192), j = id - i * 8192;
            if (hypot((i + 0.5) * section - x, (j + 0.5) * section - z) - radius > reach + 8) tiles.delete(id);
          }
          let left = Math.floor(x / section),
            top = Math.floor(z / section);
          for (let i = left - span; i <= left + span; i++)
            for (let j = top - span; j <= top + span; j++) {
              let id = i * 8192 + j,
                X = i * section,
                Z = j * section,
                d = hypot(X + section / 2 - x, Z + section / 2 - z) - radius;
              if (d < reach && !tiles.has(id)) wanted.push({ l, id, x: X, z: Z, d });
            }
        }
      wanted.sort((a, b) => b.d - a.d);
      if (first) while (wanted.length) sow(wanted.pop());
    }
    // New ground is sown a little each frame, nearest first, so running never stalls.
    for (let t0 = performance.now(); wanted.length && performance.now() - t0 < 1.5; ) sow(wanted.pop());
  }
  const wanted = [];
  function sow(square) {
    // (ground whose heights are still on their way waits for the next look round)
    if (landReady(square.x, square.z, sections[square.l])) growTile(square, square.l);
    else meadowKey = NaN;
  }
  onGraphics((changed) => {
    if (!changed.has('grass')) return;
    for (let tiles of patches) tiles.clear();
    meadowKey = undefined;
  });

  function contactMap() {
    let c = document.createElement('canvas');
    c.width = c.height = 2048;
    let g = c.getContext('2d');
    g.fillStyle = 'white';
    g.fillRect(0, 0, 2048, 2048);
    g.setTransform(6.4, 0, 0, -6.4, 896, 1184);
    for (let [x, z, w, d, a, b] of obstacles) {
      g.save();
      g.translate(x, z);
      g.rotate(-Math.atan2(b, a));
      for (let j = 1; j < 14; j++) {
        if (w < 0.21 && d < 0.21 && j > 3) break;
        let k = j * 0.155;
        g.fillStyle = 'rgba(0,0,0,' + 0.162 / (1 + k * 2) + ')';
        g.fillRect(-w - k, -d - k, 2 * (w + k), 2 * (d + k));
      }
      g.restore();
    }
    let t = new T.CanvasTexture(c);
    t.flipY = false;
    return t;
  }
  mats.land.uniforms.occlusion = val(contactMap());
  const hazePuffs = new T.BufferGeometry(),
    puff = [];
  for (let p of smoke) for (let j = 0; j < 14; j++) puff.push(...p);
  hazePuffs.setAttribute('position', new T.Float32BufferAttribute(puff, 3));
  let vapour = new T.Points(
    hazePuffs,
    new T.ShaderMaterial({
      uniforms: common,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float clock;varying float f;void main(){
 f=fract(float(gl_VertexID%14)/14.+clock*.057);vec3 p=position+vec3(-f*f*5.+sin(f*9.)*.24,9.*f,1.43*f);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=clamp((1.+f*4.)*900./gl_Position.w,1.,130.);}`,
      fragmentShader: `varying float f;void main(){gl_FragColor=vec4(.93,.87,.76,.15*(1.-f)*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));}`,
    }),
  );
  vapour.frustumCulled = false;
  scene.add(vapour);

  // A shop's street mark hangs from two wrought links. Turn the same
  // painted panel toward both approaches so the trade reads from the lane.
  const links = new T.TorusGeometry(0.052, 0.011, 5, 12),
    ring = new T.TorusGeometry(0.072, 0.015, 6, 16);
  function tradeMark(id, x, y, z, a) {
    local(x, y, z, a, () => {
      for (let side of [-1, 1])
        local(0, 0, 0, side === 1 ? 0 : pi, () => {
          let emblem = new T.PlaneGeometry(0.69, 0.69),
            uv = emblem.attributes.uv;
          for (let j = 0; j < 4; j++)
            uv.setXY(j, ((id % 4) + 0.008 + 0.984 * uv.getX(j)) / 4, (4 - Math.floor(id / 4) + 0.008 + 0.984 * uv.getY(j)) / 5);
          put('arms', emblem, 0, 0, 0.053, 1, 1, 1, white);
        });
      box('o', 0, 0, 0, 0.758, 0.758, 0.101, 'c99751');
      for (let j of [-1, 1]) {
        box('plain', 0, 0.371 * j, 0, 0.79, 0.028, 0.121, '765332');
        box('plain', j * 0.372, 0, 0, 0.025, 0.736, 0.12, '916037');
        for (let k = 0; k < 3; k++)
          put('plain', links, j * 0.247, 0.412 + 0.066 * k, 0, 1, 1, 1, '483c2e', euler(k === 1 ? 1.11 : 0));
      }
    });
  }
  const flowerHead = (() => {
    let p = [],
      uv = [],
      idx = [];
    for (let j = 0; j < 7; j++) {
      let a = j * 2.399,
        n = p.length / 3;
      for (let [u, v, h] of [
        [0, 0, 0.025],
        [0.68, -0.31, 0.14],
        [0.68, 0.31, 0.14],
        [1, 0, 0.51],
      ]) {
        p.push(u * cos(a) - v * sin(a), h, u * sin(a) + v * cos(a));
        uv.push(u, h);
      }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  function floralBox(x, y, z, c) {
    box('o', x, y, z, 1.34, 0.264, 0.444, 'ac7145');
    box('o', x, y + 0.127, z, 1.42, 0.051, 0.49, 'd2a47a');
    for (let s of [-1, 1]) {
      box('plain', x + 0.496 * s, y, z + 0.229, 0.046, 0.279, 0.028, '453123');
      beam(x + 0.496 * s, y - 0.461, z - 0.25, x + 0.496 * s, y - 0.125, z + 0.092, 0.063, 0.067, wood);
    }
    for (let j = 0; j < 14; j++) {
      let p = new V(x + r(-0.569, 0.569), y + 0.17, z + r(-0.154, 0.144)).applyMatrix4(frame);
      let w = r(0.159, 0.322);
      inst('leaf', ivyShoot, ...p, w, w, w, pick(['5d802e', '6e9237', '567536']), euler(r(-3, 3), r(-1.01, 1.07)));
      for (let i = 0; i < 3; i++) {
        let X = p.x + r(-0.061, 0.061),
          Z = p.z + r(-0.061, 0.061),
          Y = p.y + w * 0.695 + r(-0.05, 0.068),
          L = r(0.039, 0.084);
        inst('plain', flowerHead, X, Y, Z, L, L, L, tint(c, r(0.88, 1.21)), euler(i, r(-1.42, 1.42), r(-1.3, 1.3)));
        inst('plain', petal, X, Y + 0.013, Z, 0.014, 0.015, 0.014, 'ffc45a');
      }
    }
  }
  function creeper(x, y, z, w, l) {
    let prev;
    for (let j = 0; j <= l; j++) {
      let a = j / l,
        X = x + w * a + 0.066 * sin(j * 0.7),
        Z = z + 0.035 * cos(2.4 * j),
        Y = y - 0.052 * j - 0.124 * sin(a * 5);
      if (prev) beam(...prev, X, Y, Z, 0.016, 0.017, '5d532b');
      prev = [X, Y, Z];
      let p = new V(X, Y, Z).applyMatrix4(frame),
        L = r(0.207, 0.439);
      inst('leaf', ivyShoot, ...p, L, L, L, pick(['526a22', '778d32', '839a41', '657c26']), euler(j * 0.65, 2.6, r(-1.36, 1.36)));
    }
  }
  for (let lot of lots) {
    let { id, type, x, y, z, a, w, d, color: c, floors } = lot;
    local(x, y, z, a, () => {
      let Z = d * 0.5 + 0.12;
      if (id % 3 !== 1 || type === 8)
        for (let sign of [-1, 1]) {
          floralBox(sign * w * 0.311, 1.054, Z + 0.332, pick(['f8d3a5', 'e65e41', 'edca57', 'a87cc2', 'd94944']));
        }
      if (id % 3 === 0 && floors === 2) {
        for (let sign of [-1, 1]) {
          let X = sign * w * 0.366;
          floralBox(X, 3.522, Z + 1.697, type === 0 ? 'd14428' : 'f5cb65');
        }
      }
      if (id % 4 !== 2) {
        let sign = id % 2 ? 1 : -1,
          X = sign * (w * 0.5 - 0.087);
        creeper(X, 2.585, Z + 0.24, -0.191 * sign, 32);
        if (floors > 1) {
          creeper(X, 5.61, Z + 0.197, -0.194 * sign, 38);
          creeper(X, 5.665, Z + 0.225, -w * 0.28 * sign, 16);
        }
      }
      let bracket = id % 3 === 1 || floors === 1 ? 2.71 : 2.516;
      let X = 1.303;
      beam(X, bracket, Z - 0.055, X, bracket, Z + 1.304, 0.065, 0.076, '36291e');
      beam(X, bracket - 0.449, Z - 0.038, X, bracket, Z + 0.469, 0.055, 0.057, '34291e');
      put('plain', ring, X, bracket - 0.139, Z + 0.242, 1.64, 1.69, 1.36, '624222', euler(H));
      tradeMark(type, X, bracket - 0.554, Z + 0.849, H);
      if (id % 3 === 2 || id % 3 === 0) {
        let U = id % 3 === 2 ? -1.385 : -w * 0.52;
        box('w', U, 2.414, Z + 1.486, 0.067, 0.069, 0.487, wood);
        lantern(U, 1.837, Z + 1.659);
      }
    });
    if (id % 7 === 6) flush();
  }
  flush();
  done();

  for (let s of [-1, 1])
    for (let j = 0; j < 4; j++) {
      let x = -24 + (j === 0 ? 6.85 : j === 1 ? 11.19 : j === 2 ? 2.22 : 9.01) * s,
        z = 8.45 - 0.14 * (x + 24),
        y = height(x, z);
      if (j === 3) continue;
      box('plain', x, y + 2.85, z, 0.21, 0.429, 0.201, 'e7ae53');
      for (let a of [-1, 1]) box('w', x, y + 2.85 + 0.23 * a, z, 0.29, 0.062, 0.264, wood);
    }

  flush();
  done();

  await Promise.all(jobs);
  const group = new T.Group(), village = new T.Group();
  let county;
  function connect(clearings) {
    county = countryside(group, clearings, fast);
  }
  group.name = 'Elder Glen';
  group.userData.lampSites = lampSites;
  group.userData.planters = planters;
  const viewport = new T.Vector2();
  mats.water.uniforms.reflectedView = val(tex('sky'));
  mats.water.uniforms.screen = val(viewport);
  // Cache the depth pass until the sun or moon moves by about six degrees.
  const bakedLight = new V();
  const focus = new V(0, 4, 41);
  function bake(light) {
    bakedLight.copy(light);
    lightCam.position.copy(light).multiplyScalar(310).add(focus);
    lightCam.lookAt(focus);
    lightCam.updateMatrixWorld();
    common.mat.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse);
    const target = renderer.getRenderTarget();
    movable.visible = vapour.visible = water.visible = mill.visible = false;
    common.depth.value = null;
    common.baking.value = true;
    renderer.setRenderTarget(shadow);
    try {
      boughs.withAll(() => pieces.withAll(() => renderer.render(village, lightCam), 9), 1);
    } finally {
      renderer.setRenderTarget(target);
      common.depth.value = shadow.depthTexture;
      common.baking.value = false;
      movable.visible = vapour.visible = water.visible = mill.visible = true;
    }
  }
  weld();
  boughs.build();
  pieces.build();
  scene.add(boughs.group, pieces.group);
  village.add(...scene.children.slice());
  group.add(village, meadowGroup);
  let clock = 0;
  function update(dt, player, night, rain, light, wind, moisture = rain) {
    const near = Math.abs(player.x) < 1020 && Math.abs(player.z) < 1020;
    village.visible = near;
    // (the turf goes everywhere; what is built and planted here, only so far)
    group.visible = true;
    county?.update(dt, player, night, rain, light, moisture, wind, near || (player.x > -1850 && player.x < 3770 && player.z > -2600 && player.z < 1760));
    renderer.getDrawingBufferSize(viewport);
    clock += dt;
    common.clock.value = clock;
    common.night.value = fieldNight.value = night;
    common.rain.value = rain;
    common.sun.value.copy(light);
    // The village is painted by its own light: warm it and cool its shade as the sun sinks.
    const low = (1 - T.MathUtils.smoothstep(light.y, 0.2, 0.68)) * (1 - night);
    common.sunTone.value.setRGB(1.07 + 0.2 * low, 1.03 - 0.05 * low, 0.98 - 0.36 * low);
    common.skyTone.value.setRGB(0.9 - 0.2 * low, 0.94 - 0.17 * low, 1.0 - 0.07 * low).lerp(plainTone, night);
    if (!near) {
      meadow(player, dt);
      return;
    }
    if (light.dot(bakedLight) < 0.994) bake(light);
    if (!group.userData.jammed) mill.rotation.z -= dt * (0.19 + 0.17 * wind);
    updateOutdoor(clock * 1000, dt, player);
  }
  return { group, obstacles, gates, orchard, lots, hot, update, deck, upkeep, wares, connect, waterMaterial: mats.water, leaves, material, live: { at: common.liveAt.value, box: common.liveBox.value } };
}
