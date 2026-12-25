// The standing crops. Three depths, one colour rule (`cropGL`), so nothing
// changes as you walk up to it:
//   near    stalks with ears and leaves, cabbages with ribs: real geometry in drilled rows
//   middle  plainer plants, thinner with distance and each a little wider to make up for it
//   far     the crop's own surface: a sheet over the field with its rows, tramlines,
//           ripe and green patches and the wind going over it
// Under standing corn the sheet sinks into the ground around the walker, who
// then sees between the stalks. Everything is opaque: no cut-outs, no blending.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { onGraphics, Q } from '../../core/settings';
import { beforeView } from '../../render/view';
import { physics } from '../../physics/physics';
import { Scatter } from '../scatter';
import { heightAt, surveyHeightAt } from '../terrainHeight';
import { roadCoverage } from '../roadNetwork';
import { windGL } from './air.js';
import { FLOWERS, bloom } from './beckMeadow';
import { cabbage, cornClump, cornTuft, flaxClump, haycock, posy, pumpkin, rootTop, stook, stubbleTuft } from './cropModels';
import { CROPS, TALL, fieldAt, fields, inset, isCorn, type Crop } from './cropland';
import { inCountry } from './country';
import { countrySoil, facet, fieldTime } from './fields';
import { inValley, valleyHeight, valleyRoad } from './layout.js';

const { floor, ceil, min, max, hypot, sin, PI } = Math;
/** The one that walks: stalks lean out of the way. */
const walker = { value: new T.Vector3(0, -999, 0) };
const REACH = 88, SINK = [13, 24];

const cropGL = `
float cropHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float cropNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(cropHash(i),cropHash(i+vec2(1.,0.)),f.x),mix(cropHash(i+vec2(0.,1.)),cropHash(i+1.),f.x),f.y);}
// Ripeness: gold on the dry shoulders, still green where the ground holds water.
vec3 cornHue(vec2 p,float kind,float tone){
 float slow=cropNoise(p*.043+tone*17.),mid=cropNoise(p*.19+4.);
 vec3 ripe=kind<.5?mix(vec3(.60,.335,.082),vec3(.76,.50,.165),mid):mix(vec3(.66,.47,.19),vec3(.80,.63,.32),mid);
 vec3 green=kind<.5?vec3(.40,.385,.085):vec3(.50,.50,.17);
 return mix(ripe,green,.62*smoothstep(.52,.86,slow+.22*(mid-.5)))*(.84+.3*slow);
}
vec3 flaxHue(vec2 p){float m=cropNoise(p*.24),s=cropNoise(p*.05+9.);
 return mix(vec3(.13,.21,.062),mix(vec3(.17,.255,.60),vec3(.29,.37,.74),m),.30+.42*smoothstep(.2,.75,s*.7+m*.4));}
`;
// Leaves let the low sun through: seen against the light they glow.
const throughGL = (thin: string) => T.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float dotNL=mix(.62,1.,saturate(dot(geometryNormal,directLight.direction)))*smoothstep(-.12,.3,dot(cropUp,directLight.direction));
   dotNL+=${thin}*pow(saturate(dot(-geometryViewDir,directLight.direction)),3.);`);

/** Plants that stand in one crop: near and mid kinds share it, `corn` ones take their colour from the field. */
function plantMaterial(corn: boolean, flex: number) {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.name = corn ? 'Corn' : 'Greens';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { clock: fieldTime, walker });
    sh.vertexShader = windGL + cropGL + `uniform float clock;uniform vec3 walker;
      attribute vec4 root,trait;attribute vec4 bank;attribute vec3 color;attribute float side;varying vec3 vCrop;varying vec3 cropUp;varying float vThin;
      ` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `float cs=cos(trait.x),sn=sin(trait.x);mat2 turn=mat2(cs,sn,-sn,cs);
        vec3 objectNormal=normal;objectNormal.xz=turn*normal.xz;objectNormal=normalize(objectNormal+vec3(-bank.x,0.,-bank.y)*.6);`)
      .replace('#include <begin_vertex>', `
        vec2 sight=root.xz-cameraPosition.xz;float away=length(sight);
        // bank.z: this one's place in the thinning; trait.w: 1 near, -1 middle distance; bank.w: reach
        float keep=trait.w>0.?1.:min(1.,20./max(away,1.));
        float fade=trait.w>0.?1.-smoothstep(bank.w*(.70+.2*bank.z),bank.w*(.8+.2*bank.z),away)
          :smoothstep(bank.w*(.66+.2*bank.z),bank.w*(.76+.2*bank.z),away)*smoothstep(-.1,.02,keep-bank.z)*(1.-smoothstep(${(REACH * 0.72).toFixed(1)},${REACH.toFixed(1)},away));
        float tall=root.w*fade;
        vec3 transformed=position;transformed.xz=turn*position.xz;
        transformed.xz+=vec2(sight.y,-sight.x)/max(away,.01)*side*(1.+away*.028)*(trait.w>0.?1.:inversesqrt(keep));
        float high=position.y;
        transformed.xz*=mix(1.,root.w,.5)*(fade<.01?0.:1.);transformed.y*=tall;
        transformed.y+=dot(transformed.xz,bank.xy);
        transformed+=root.xyz;`)
      .replace('#include <project_vertex>', `
        vec3 wind=breeze(root.xz,clock);
        vec2 lean=(wind.xy+.05*sin(clock*5.1+root.x*3.7+root.z*2.9))*${flex.toFixed(2)};
        vec2 off=root.xz-walker.xz;float near=1.-smoothstep(.25,.95,length(off));
        lean+=near*step(abs(root.y-walker.y),2.)*off/max(.12,length(off))*.75;
        transformed.xz+=lean*high*high*tall;transformed.y-=dot(lean,lean)*.42*high*high*tall;
        #if ${corn ? 1 : 0}
          float tone=trait.z;vec3 hue=trait.y>5.5?flaxHue(root.xz):cornHue(root.xz,trait.y,0.);
          hue=mix(hue,vec3(.20,.34,.065),clamp(-trait.y,0.,1.)); // (below nought: not yet ripe)
          vec3 straw=mix(hue*vec3(.86,.93,.80),vec3(.27,.24,.075),.5*(1.-smoothstep(.1,.75,high)));
          vCrop=mix(straw,mix(hue*vec3(.72,.98,.70),hue*1.1,smoothstep(.45,1.,color.r)),step(.25,color.r))*color.g*(.86+.28*tone);
          vCrop*=mix(.30,1.,smoothstep(.0,.72,high))*(.90+.30*wind.z*high);
        #else
          vCrop=color*(.8+.4*trait.z)*mix(${flex > 0.5 ? '.7' : '.6'},1.,smoothstep(.0,.30,position.y*root.w/${flex > 0.5 ? '1.4' : '1.'}));
        #endif
        vThin=${corn ? 'smoothstep(.2,.9,high)' : '.55'};cropUp=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        vec4 mvPosition=viewMatrix*vec4(transformed,1.);gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', '#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0\nvec4 worldPosition=vec4(transformed,1.);\n#endif');
    sh.fragmentShader = 'varying vec3 vCrop;varying vec3 cropUp;varying float vThin;\n' + sh.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', throughGL('.85*vThin'))
      .replace('#include <color_fragment>', 'diffuseColor.rgb*=vCrop;')
      // Lit alike whichever side is seen, like the grass they stand in.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'crop' + corn + flex;
  return m;
}

/** The field's own surface. Colour is worked out for each pixel from where it is in the rows. */
function sheetMaterial() {
  const m = new T.MeshLambertMaterial();
  m.name = 'Field';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { clock: fieldTime });
    sh.vertexShader = windGL + `uniform float clock;attribute vec4 plot;attribute vec2 rows;varying vec4 vPlot;varying vec3 vRow;varying vec2 vAt;varying vec3 cropUp;varying float vGust;\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed=position;float kind=plot.x,tall=plot.y,into=plot.z;
        float away=distance(position.xz,cameraPosition.xz);vec3 wind=breeze(position.xz,clock);
        bool stands=kind<1.5||(kind>5.5&&kind<6.5);
        float up=stands?tall*.74*smoothstep(${SINK[0].toFixed(1)},${SINK[1].toFixed(1)},away)*smoothstep(-.2,.9,into):0.;
        // (seen from above, the corn never sinks far: there is no looking between stalks from there)
        transformed.y+=stands?up+.05*(1.-up/tall)+up*.05*wind.z:tall;
        transformed.y+=away*.00035;
        vPlot=plot;vRow=vec3(rows,up/max(.01,tall));vAt=position.xz;vGust=wind.z;cropUp=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);`);
    sh.fragmentShader = cropGL + `varying vec4 vPlot;varying vec3 vRow;varying vec2 vAt;varying vec3 cropUp;varying float vGust;
      float ridge(float x){return .5+.5*cos(6.28318*x);}
      ` + sh.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', throughGL('.22'))
      .replace('#include <color_fragment>', `
        float kind=vPlot.x,into=vPlot.z,tone=vPlot.w;
        float grain=cropNoise(vAt*7.),clod=cropNoise(vAt*2.3),wide=cropNoise(vAt*.31);
        if(into<.12+.5*(clod-.5)+.24*(grain-.5))discard;
        vec2 rc=vRow.xy;float px=length(vec2(length(dFdx(vAt)),length(dFdy(vAt))));
        float fine=1.-smoothstep(.06,.28,px),mid=1.-smoothstep(.22,1.1,px);
        // Two wheel marks every ten metres, where the cart goes in for the thistles.
        float lane=abs(abs(fract(rc.y/10.)*10.-5.)-.8);
        // Close to, the surface has sunk to the ground: shaded earth and dropped straw between the stalks.
        vec3 floor_=mix(vec3(.105,.074,.040),vec3(.175,.128,.072),clod*.55+grain*.45);
        floor_=mix(floor_,vec3(.40,.31,.14),.55*step(.70,cropNoise(vec2(rc.x*5.+clod*4.,rc.y*21.))));
        vec3 c;
        if(kind<1.5){
          c=cornHue(vAt,kind,0.);
          float heads=cropNoise(vec2(rc.x*3.1,rc.y*8.))*.6+grain*.4;
          c*=mix(.86,.60+.56*heads,fine)*(1.-.16*mid*(1.-ridge(rc.y*2.)));
          c*=.90+.24*vGust+.10*(wide-.5);
          c=mix(c,vec3(.23,.19,.07),.62*mix(.3,1.,mid)*(1.-smoothstep(.12,.34,lane)));
          c=mix(floor_,c*mix(.6,1.,smoothstep(.3,.75,vRow.z)),smoothstep(.04,.42,vRow.z));
          // Poppies along the plough's turn.
          float red=step(.80,cropNoise(vAt*3.7+8.))*(1.-smoothstep(.6,2.6,into))*smoothstep(.35,.6,cropNoise(vAt*.12));
          c=mix(c,vec3(.62,.05,.02),red*.75);
        }else if(kind<2.5){
          c=mix(vec3(.47,.335,.13),vec3(.66,.50,.24),wide)*(.72+.5*grain);
          vec3 earth=mix(vec3(.20,.135,.072),vec3(.27,.19,.10),clod);
          c=mix(c,earth,mix(.34,smoothstep(.35,.8,1.-ridge(rc.y*4.)+.5*(clod-.5)),fine));
          c*=1.+.12*(ridge(rc.y/3.4)-.5);
          c=mix(c,vec3(.22,.27,.07),.4*smoothstep(.62,.85,cropNoise(vAt*.5+3.)));
        }else if(kind<3.5){
          float swath=ridge(rc.y/3.2),wisp=cropNoise(vec2(rc.x*2.,rc.y*9.));
          c=mix(vec3(.225,.275,.060),vec3(.355,.355,.105),swath*.65+.35*wide)*(.74+.5*grain);
          c=mix(c,vec3(.56,.47,.20)*(.7+.5*wisp),mix(.2,1.,mid)*smoothstep(.72,.98,swath+.25*(clod-.5))*.8);
        }else{
          float gap=kind<4.5?.8:kind<5.5?.6:1.8,step_=kind<4.5?.6:kind<5.5?.24:1.4;
          float hill=ridge(rc.y/gap);
          vec3 earth=mix(vec3(.105,.066,.037),vec3(.205,.137,.080),clod*.6+.4*grain)*mix(1.,.62+.62*hill,mid);
          vec2 cell=vec2(fract(rc.x/step_)-.5,fract(rc.y/gap+.5)-.5)*vec2(step_,gap);
          float r=length(cell)+.10*(grain-.5),leaf=kind<4.5?.30:kind<5.5?.21:.62;
          vec3 green=kind<4.5?vec3(.19,.31,.155):kind<5.5?vec3(.155,.27,.055):vec3(.135,.225,.05);
          green*=.72+.5*clod;
          // Up close the plants themselves stand here, so the paint only shades their feet.
          float close=smoothstep(26.,60.,length(vViewPosition));
          float cover_=mix(kind<4.5?.62:.55,1.-smoothstep(leaf*.7,leaf,r),mid);
          if(kind>5.5)cover_*=smoothstep(.25,.5,cropNoise(vAt*.8));
          c=mix(earth*mix(1.,.62,(1.-close)*(1.-smoothstep(leaf*.5,leaf*1.2,r))),green,cover_*close*.94);
          if(kind>5.5)c=mix(c,vec3(.62,.21,.03),close*step(.86,cropNoise(vAt*2.1+30.))*mix(.5,1.,mid));
        }
        if(kind>5.5&&kind<6.5){c=flaxHue(vAt)*(.62+.6*mix(.5,grain,fine))*(.9+.2*vGust);c=mix(floor_,c*mix(.6,1.,smoothstep(.3,.75,vRow.z)),smoothstep(.04,.42,vRow.z));}
        diffuseColor.rgb*=c*(.9+.2*tone);`);
  };
  return m;
}

/** What each crop is planted with. `gap`: metres along the row; `reach`: how far the full model stands. */
interface Stand { model: number; gap: number; row: number; reach: number; tall: number; from?: number }
const NEAR_CORN = 15, STRIDE = 12, CELL = 8;
const enum M { Wheat, Barley, Tuft, Stubble, Cabbage, CabbageFar, Root, RootFar, Flax, Pumpkin, PumpkinFar, Posy }
const STANDS: Record<Crop, Stand[]> = {
  wheat: [{ model: M.Wheat, gap: 0.24, row: 0.25, reach: NEAR_CORN, tall: 0.98 }, { model: M.Tuft, gap: 0.5, row: 0.5, reach: REACH, from: NEAR_CORN, tall: 0.98 }],
  barley: [{ model: M.Barley, gap: 0.24, row: 0.25, reach: NEAR_CORN, tall: 0.88 }, { model: M.Tuft, gap: 0.5, row: 0.5, reach: REACH, from: NEAR_CORN, tall: 0.86 }],
  flax: [{ model: M.Flax, gap: 0.26, row: 0.24, reach: NEAR_CORN, tall: 0.62 }, { model: M.Tuft, gap: 0.5, row: 0.5, reach: REACH, from: NEAR_CORN, tall: 0.58 }],
  stubble: [{ model: M.Stubble, gap: 0.46, row: 0.25, reach: 24, tall: 0.15 }],
  hay: [],
  cabbage: [{ model: M.Cabbage, gap: 0.6, row: 0.8, reach: 20, tall: 1 }, { model: M.CabbageFar, gap: 0.6, row: 0.8, reach: REACH, from: 20, tall: 1 }],
  roots: [{ model: M.Root, gap: 0.24, row: 0.6, reach: 18, tall: 1 }, { model: M.RootFar, gap: 0.24, row: 0.6, reach: REACH, from: 18, tall: 1 }],
  pumpkin: [{ model: M.Pumpkin, gap: 1.4, row: 1.8, reach: 26, tall: 1 }, { model: M.PumpkinFar, gap: 1.4, row: 1.8, reach: REACH, from: 26, tall: 1 }],
};
const FAR_MODELS = new Set<number>([M.Tuft, M.CabbageFar, M.RootFar, M.PumpkinFar]);

/** Ground under a crop: height, and how it slopes. The village keeps its own finer survey. */
function lie(x: number, z: number): [y: number, dx: number, dz: number, wear: number] {
  if (inValley(x, z)) {
    const y = valleyHeight(x, z);
    return [y, (valleyHeight(x + 0.6, z) - y) / 0.6, (valleyHeight(x, z + 0.6) - y) / 0.6, valleyRoad(x, z) < 0.5 ? 1 : 0];
  }
  if (!inCountry(x, z)) return [...facet(x, z, heightAt), roadCoverage(x, z)];
  const [y, dx, dz, wear] = countrySoil(x, z, surveyHeightAt);
  return [y, dx, dz, wear];
}
const hash = (a: number, b: number) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

/** The far surface of every field, cut to the lie of the land; one mesh for each neighbourhood. */
function sheets(root: T.Group) {
  const material = sheetMaterial(), blocks = new Map<string, { pos: number[]; nor: number[]; plot: number[]; rows: number[]; idx: number[] }>();
  for (const f of fields) {
    const id = floor((f.x0 + f.x1) / 2 / 220) + ',' + floor((f.z0 + f.z1) / 2 / 220), kind = CROPS.indexOf(f.crop);
    let b = blocks.get(id);
    if (!b) blocks.set(id, (b = { pos: [], nor: [], plot: [], rows: [], idx: [] }));
    const tall = isCorn(f.crop) || f.crop === 'flax' ? TALL[f.crop] : 0.055, step = inValley((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) ? 1.5 : 2;
    const x0 = floor(f.x0 / step) * step, z0 = floor(f.z0 / step) * step, nx = ceil((f.x1 - x0) / step) + 1, nz = ceil((f.z1 - z0) / step) + 1, at = new Int32Array(nx * nz).fill(-1), deep = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) deep[j * nx + i] = inset(f, x0 + i * step, z0 + j * step);
    const point = (i: number, j: number) => {
      const k = j * nx + i;
      if (at[k] >= 0) return at[k];
      const x = x0 + i * step, z = z0 + j * step, [y, dx, dz, wear] = lie(x, z), l = hypot(dx, 1, dz);
      b!.pos.push(x, y, z);
      b!.nor.push(-dx / l, 1 / l, -dz / l);
      b!.plot.push(kind, tall, wear > 0.4 ? min(deep[k], -0.5) : deep[k], f.tone);
      b!.rows.push(x * f.row[0] + z * f.row[1], z * f.row[0] - x * f.row[1]);
      return (at[k] = b!.pos.length / 3 - 1);
    };
    // (the same diagonal as the ground: fields.ts countrySoil)
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      if (max(deep[k], deep[k + 1], deep[k + nx], deep[k + nx + 1]) <= 0) continue;
      const a = point(i, j), c = point(i + 1, j), d = point(i, j + 1), e = point(i + 1, j + 1);
      b.idx.push(a, d, c, c, d, e);
    }
  }
  for (const b of blocks.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('plot', new T.Float32BufferAttribute(b.plot, 4));
    g.setAttribute('rows', new T.Float32BufferAttribute(b.rows, 2));
    g.setIndex(b.idx);
    const mesh = new T.Mesh(g, material);
    mesh.name = 'Fields';
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

/** Stooks on the cut fields and cocks on the hay: solid, and drawn for the whole country at once. */
function gathered(root: T.Group) {
  const heaps = new Scatter('Stooks and haycocks', 64), material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), o = new T.Object3D(), r = mulberry32(4471);
  heaps.kind(0, { name: 'Stooks', material, reach: 520, shadowFrom: 0, tiers: [{ geometry: stook(0) }, { geometry: stook(1), within: 70 }, { geometry: stook(2), within: 26 }] });
  heaps.kind(1, { name: 'Haycocks', material, reach: 620, shadowFrom: 0, tiers: [{ geometry: haycock(0) }, { geometry: haycock(1), within: 80 }, { geometry: haycock(2), within: 30 }] });
  for (const f of fields) {
    if (f.crop !== 'stubble' && f.crop !== 'hay') continue;
    const cock = f.crop === 'hay', along = cock ? 11 : 7.5, across = cock ? 12.8 : 11;
    const [u, v] = f.row, far = hypot(f.x1 - f.x0, f.z1 - f.z0) / 2, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    for (let i = -ceil(far / along); i <= far / along; i++) for (let j = -ceil(far / across); j <= far / across; j++) {
      const a = (i + 0.3 * (r() - 0.5) + (j % 2 ? 0.5 : 0)) * along, c = (j + 0.12 * (r() - 0.5)) * across, x = cx + a * u - c * v, z = cz + a * v + c * u, turn = r(), size = r(), skip = r();
      if (skip < 0.12 || inset(f, x, z) < 2.6) continue;
      const [y, dx, dz, wear] = lie(x, z);
      if (wear > 0.1 || hypot(dx, dz) > 0.45) continue;
      const k = cock ? 0.85 + 0.45 * size : 0.94 + 0.16 * size;
      o.position.set(x, y - 0.03, z);
      o.quaternion.setFromUnitVectors(o.up, new T.Vector3(-dx * 0.7, 1, -dz * 0.7).normalize()).multiply(new T.Quaternion().setFromAxisAngle(o.up, -Math.atan2(v, u) + (cock ? turn * 6.28 : 0.3 * (turn - 0.5))));
      o.scale.set(k * 1.05, k * 1.15, k * 1.05);
      o.updateMatrix();
      heaps.add(cock ? 1 : 0, o.matrix.clone(), new T.Color().setScalar(0.88 + 0.22 * turn));
      physics.addCylinder(new T.Vector3(x, y + 0.6, z), 0.6, cock ? 0.7 * k : 0.55);
    }
  }
  root.add(heaps.build().group);
}

let made: { corn: T.Material; greens: T.Material; soft: T.Material } | null = null;
const materials = () => (made ??= { corn: plantMaterial(true, 0.62), greens: plantMaterial(false, 0.12), soft: plantMaterial(false, 0.55) });

/** A garden bed of one crop, `growth` 0..1, from the same plants as the fields: a draw for the bed. */
export function gardenBed(crop: 'wheat' | 'carrot' | 'cabbage' | 'pumpkin', growth: number, at: T.Vector3, wide: number, deep: number) {
  const [model, gap, row, tall] = ({ wheat: [cornClump(false), 0.2, 0.26, 0.98], carrot: [rootTop(true, 0xe0701c, 0xe58a3a), 0.24, 0.42, 1], cabbage: [cabbage(true), 0.6, 0.75, 1], pumpkin: [pumpkin(true), 1.15, 1, 0.95] } as const)[crop];
  const g = new T.InstancedBufferGeometry(), root: number[] = [], trait: number[] = [], bank: number[] = [], r = mulberry32(crop.length * 91);
  for (const k of Object.keys(model.attributes)) g.setAttribute(k, model.attributes[k]);
  const nx = floor((wide - 0.3) / gap), nz = max(1, floor((deep - 0.2) / row));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const s = (0.22 + 0.78 * growth) * (0.88 + 0.24 * r());
    root.push(at.x + (i - (nx - 1) / 2) * gap + 0.05 * (r() - 0.5), at.y, at.z + (j - (nz - 1) / 2) * row + 0.05 * (r() - 0.5), tall * s);
    trait.push(r() * 6.28, crop === 'wheat' ? min(0, growth * 1.6 - 1.6) : 0, r(), 1);
    bank.push(0, 0, 1, 90);
  }
  for (const [name, list] of [['root', root], ['trait', trait], ['bank', bank]] as const) g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list), 4));
  g.instanceCount = root.length / 4;
  g.boundingSphere = new T.Sphere(at.clone(), hypot(wide, deep) / 2 + 0.6);
  const mesh = new T.Mesh(g, crop === 'wheat' ? materials().corn : materials().greens);
  mesh.name = 'Your ' + crop;
  mesh.receiveShadow = true;
  return mesh;
}
export function crops(parent: T.Group) {
  const root = new T.Group();
  root.name = 'Crops';
  parent.add(root);
  sheets(root);
  gathered(root);

  const { corn, greens, soft } = materials();
  const models: [T.BufferGeometry, T.Material, string][] = [
    [cornClump(false), corn, 'Wheat'], [cornClump(true), corn, 'Barley'], [cornTuft(), corn, 'Corn, distant'], [stubbleTuft(), corn, 'Stubble'],
    [cabbage(true), greens, 'Cabbages'], [cabbage(false), greens, 'Cabbages, distant'], [rootTop(true), greens, 'Roots'], [rootTop(false), greens, 'Roots, distant'],
    [flaxClump(), soft, 'Flax'], [pumpkin(true), greens, 'Pumpkins'], [pumpkin(false), greens, 'Pumpkins, distant'],
    [posy([1, 2, 1, 0, 2].map((k) => bloom(FLOWERS[k]))), soft, 'Field-edge flowers'],
  ];
  const layers = models.map(([model, material, name]) => {
    const g = new T.InstancedBufferGeometry();
    for (const k of Object.keys(model.attributes)) g.setAttribute(k, model.attributes[k]);
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    mesh.frustumCulled = false; // (sorted here)
    mesh.receiveShadow = true;
    mesh.visible = false;
    root.add(mesh);
    const layer = { mesh, g, room: 0, n: 0, data: new Float32Array(0), buffer: null as T.InstancedInterleavedBuffer | null };
    return layer;
  });
  /** Make room for `n` plants in a layer, keeping what is written. */
  function room(l: (typeof layers)[number], n: number) {
    if (n <= l.room) return;
    l.room = max(256, ceil(n * 1.4));
    const data = new Float32Array(l.room * STRIDE);
    data.set(l.data.subarray(0, l.n * STRIDE));
    l.data = data;
    l.g.dispose();
    l.buffer = new T.InstancedInterleavedBuffer(data, STRIDE).setUsage(T.DynamicDrawUsage) as T.InstancedInterleavedBuffer;
    ['root', 'trait', 'bank'].forEach((name, i) => l.g.setAttribute(name, new T.InterleavedBufferAttribute(l.buffer!, 4, i * 4)));
  }

  interface Cell { x: number; y: number; z: number; plants: Map<number, Float32Array> }
  const cells = new Map<number, Cell>(), scratch = new Map<number, number[]>();
  function grow(i: number, j: number): Cell {
    const x0 = i * CELL, z0 = j * CELL, mx = x0 + CELL / 2, mz = z0 + CELL / 2;
    scratch.clear();
    for (const f of fields) {
      if (f.x0 > x0 + CELL || f.x1 < x0 || f.z0 > z0 + CELL || f.z1 < z0) continue;
      const heart = inset(f, mx, mz), half = CELL * 0.7072;
      if (heart < -half) continue;
      const [u, v] = f.row, kind = CROPS.indexOf(f.crop), a0 = mx * u + mz * v, c0 = mz * u - mx * v;
      const put = (model: number, x: number, z: number, s: number, tall: number, seed: number, reach: number, near: number, yaw: number) => {
        const [y, dx, dz, wear] = lie(x, z);
        if (wear > 0.35) return;
        let list = scratch.get(model);
        if (!list) scratch.set(model, (list = []));
        list.push(x, y - 0.015, z, tall * s, yaw, kind, hash(seed, 7), near, dx, dz, hash(seed, 19), reach);
      };
      const share = min(1, 0.45 + 0.55 * Q.grassShare);
      for (const s of STANDS[f.crop]) {
        for (let q = ceil((c0 - half) / s.row); q <= (c0 + half) / s.row; q++) for (let p = ceil((a0 - half) / s.gap); p <= (a0 + half) / s.gap; p++) {
          const h1 = hash(p + s.model * 31, q), h2 = hash(q, p + 57);
          const loose = isCorn(f.crop) || f.crop === 'flax' || f.crop === 'stubble';
          if (loose && h1 * 0.999 > share) continue;
          const a = (p + (loose ? h1 - 0.5 : 0.16 * (h1 - 0.5))) * s.gap, c = (q + (loose ? 0.4 : 0.1) * (h2 - 0.5)) * s.row, x = a * u - c * v, z = a * v + c * u;
          if (floor(x / CELL) !== i || floor(z / CELL) !== j) continue;
          const edge = heart > half + 1 ? 9 : inset(f, x, z);
          if (edge < (loose ? 0.25 + 0.5 * h2 : 0.7)) continue;
          if (isCorn(f.crop) || f.crop === 'flax') {
            const m = (((c % 10) + 10) % 10) - 5;
            if (Math.abs(Math.abs(m) - 0.8) < 0.2) continue;
          }
          const thrift = 0.86 + 0.26 * h2, short = loose ? min(1, 0.72 + 0.2 * edge) : 1;
          put(s.model, x, z, thrift * short, s.tall, p * 13.1 + q, s.from ?? s.reach, s.from ? -1 : 1, s.model === M.Stubble ? Math.atan2(v, u) : h1 * 2 * PI);
        }
      }
      // The plough's turn, where nobody weeds.
      if (heart < half + 2.4 && f.crop !== 'hay') for (let n = 0; n < 40 * share; n++) {
        const h = hash(n + i * 3.1, j * 7.7 + n), k = hash(j + n * 5.3, i), x = x0 + h * CELL, z = z0 + k * CELL, edge = inset(f, x, z), few = isCorn(f.crop) ? 1 : 0.35;
        if (edge < -0.5 || edge > 1.9 || hash(n, i * 11 + j) > few || (hash(floor(x / 5), floor(z / 5)) < 0.3)) continue;
        put(M.Posy, x, z, 0.9 + 0.5 * k, 1, n + i, 34, 1, h * 40);
      }
    }
    const plants = new Map<number, Float32Array>();
    for (const [model, list] of scratch) {
      // In order of thinning, so a far cell copies only the front of the list.
      const n = list.length / STRIDE, order = Array.from({ length: n }, (_, q) => q), out = new Float32Array(list.length);
      if (FAR_MODELS.has(model)) order.sort((a, b) => list[a * STRIDE + 10] - list[b * STRIDE + 10]);
      order.forEach((q, to) => { for (let e = 0; e < STRIDE; e++) out[to * STRIDE + e] = list[q * STRIDE + e]; });
      plants.set(model, out);
    }
    return { x: mx, y: plants.size ? plants.values().next().value![1] : 0, z: mz, plants };
  }

  const eye = new T.Vector3(Infinity, 0, 0), look = new T.Vector3();
  let stale = true, wasA = NaN, wasB = NaN;
  const wanted: [d: number, i: number, j: number][] = [];
  const id = (i: number, j: number) => i * 8192 + j;
  beforeView((at, frustum) => {
    if (!root.parent?.visible) return;
    const n = frustum.planes[5].normal;
    if (!stale && at.distanceToSquared(eye) < 1.2 && look.dot(n) > 0.9988) return;
    stale = false;
    eye.copy(at);
    look.copy(n);
    for (const l of layers) l.n = 0;
    for (const c of cells.values()) {
      if (!c.plants.size) continue;
      const d = hypot(c.x - at.x, c.z - at.z), r = CELL * 0.7072;
      let seen = true;
      for (const p of frustum.planes) if (p.normal.x * c.x + p.normal.y * c.y + p.normal.z * c.z + p.constant < -r - 2.4 - d * 0.05) { seen = false; break; }
      if (!seen) continue;
      for (const [model, data] of c.plants) {
        const l = layers[model], edge = data[11], far = data[7] < 0;
        if (far ? d - r > REACH || d + r < edge * 0.64 : d - r > edge) continue;
        const all = data.length / STRIDE, take = far ? min(all, ceil(all * min(1, 20 / max(1, d - r) + 0.06))) : all;
        room(l, l.n + take);
        l.data.set(take === all ? data : data.subarray(0, take * STRIDE), l.n * STRIDE);
        l.n += take;
      }
    }
    for (const l of layers) {
      l.mesh.visible = l.n > 0;
      l.g.instanceCount = l.n;
      if (!l.n) continue;
      l.buffer!.clearUpdateRanges();
      l.buffer!.addUpdateRange(0, l.n * STRIDE);
      l.buffer!.needsUpdate = true;
    }
  });
  onGraphics((changed) => { if (changed.has('grass')) { cells.clear(); wasA = NaN; stale = true; } });
  return (p: T.Vector3) => {
    walker.value.copy(p);
    const a = floor(p.x / 4), b = floor(p.z / 4);
    if (a !== wasA || b !== wasB) {
      const first = Number.isNaN(wasA) || hypot(a - wasA, b - wasB) > 6;
      [wasA, wasB] = [a, b];
      wanted.length = 0;
      const span = REACH + CELL, keep = new Set<number>();
      for (let i = floor((p.x - span) / CELL); i <= (p.x + span) / CELL; i++) for (let j = floor((p.z - span) / CELL); j <= (p.z + span) / CELL; j++) {
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, d = hypot(x - p.x, z - p.z);
        if (d > span) continue;
        if (!fieldAt(x, z, CELL)) continue;
        keep.add(id(i, j));
        if (!cells.has(id(i, j))) wanted.push([d, i, j]);
      }
      for (const k of cells.keys()) if (!keep.has(k)) cells.delete(k);
      wanted.sort((m, n) => n[0] - m[0]);
      // (set down in the middle of it: what is close stands at once)
      while (first && wanted.length && wanted.at(-1)![0] < 30) { const [, i, j] = wanted.pop()!; cells.set(id(i, j), grow(i, j)); stale = true; }
    }
    for (const t = performance.now(); wanted.length && performance.now() - t < 1.6; stale = true) { const [, i, j] = wanted.pop()!; cells.set(id(i, j), grow(i, j)); }
  };
}
