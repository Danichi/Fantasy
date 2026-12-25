import * as THREE from 'three';
import { DARK_U } from '../../render/darkSky';
import { TILE } from '../terrainHeight';
import { darkGL, darkTex, SCANS } from './surfaces';

// The ground of the Dark: the living land's own shape, burned. Ash and grit
// lie on the level, plates of black vein-shot rock show through wherever the
// land tips, scree gathers under them, and what grass there was is straw.
// Water leaves a wide dark margin.

/** Places the ground is told about: x, z, radius, how trodden (0 wild .. 1 swept bare). */
export const DARK_PLACES = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.001, 0)) };
const trodden = new Map<string, [number, number, number, number][]>();
/** What a place asks of the ground round it (as above). The ground heeds the six nearest you. */
export function treadGround(place: string, spots: [number, number, number, number][]) {
  trodden.set(place, spots);
}
export function nearestTrodden(eye: THREE.Vector3) {
  const all = [...trodden.values()].flat().map((s) => [Math.hypot(s[0] - eye.x, s[1] - eye.z) - s[2], s] as const).sort((a, b) => a[0] - b[0]);
  DARK_PLACES.value.forEach((v, i) => { const s = all[i]?.[1]; if (s) v.set(...s); else v.set(0, 0, 0.001, 0); });
}
/** A round hole in the land (a shaft goes down there): x, z, radius. */
export const DARK_HOLE = { value: new THREE.Vector3(0, 0, 0) };

/** A sea bed gone dry: x, z, radius, and the height its mud comes up to. */
export const DRY_BED = { value: new THREE.Vector4(0, 0, 0.001, -100) };
const DRIED = /* glsl */ `
      float bedIn=1.-smoothstep(gDry.z-14.,gDry.z,distance(p,gDry.xy));
      if(bedIn>.004){
        // Under the old sea nothing ever grew: silt, not straw.
        vec3 silt=mix(vec3(.128,.108,.100),vec3(.215,.186,.170),smoothstep(.3,.7,broad*.5+fine*.5))*mix(1.,grL,.8);
        float flat_=smoothstep(.10,.03,slope+(fine-.5)*.05);
        col=mix(col,silt,bedIn*flat_*.86);
        float low=bedIn*flat_*(1.-smoothstep(gDry.w-1.4,gDry.w+.6,vDW.y+(broad-.5)*1.6));
        if(low>.004){
          // Mud, dried and split; salt where the last of the water stood; ripples the tide left.
          float near_=1.-smoothstep(26.,95.,dist); vec3 c1=mudCell(p*.62+broad*.8), c2=mudCell(p*2.1+fine);
          float w1=mix(.055,.11,broad), split=max(1.-smoothstep(w1*.35,w1,c1.x),(1.-smoothstep(.03,.10,c2.x))*.6*smoothstep(.35,.6,fine));
          float salt=smoothstep(.50,.66,dF(P*.052+31.)*.7+fine*.36)*(1.-trod*.6);
          vec3 mud=mix(vec3(.082,.068,.064),vec3(.165,.139,.127),c1.z*.55+broad*.45)*mix(1.,grL,.55);
          mud=mix(mud,vec3(.395,.352,.322)*mix(1.,grL,.35),salt*(.55+.45*smoothstep(.05,.3,c1.x)));
          mud*=1.-split*mix(.25,.88,near_);
          col=mix(col,mud,low);
          float rp=sin(p.x*5.2+p.y*2.1+dF(P*.21)*22.)*(1.-salt)*smoothstep(.45,.6,1.-broad);
          tilt=n1.xy*.55*near_+n2.xy*.4*mid+vec2(.83,.33)*rp*.20*near_;
          dn=normalize(mix(dn,normalize(N+vec3(tilt.x,0.,tilt.y)+vec3(c2.y-.5,0.,c1.y-.5)*.16*near_),low));
          dRough=mix(dRough,mix(.96,.78,salt),low);
        }
      }`;
const MUD = /* glsl */ `
      uniform vec4 gDry;
      // How far to the nearest split, and two numbers of its own for each plate.
      vec2 mudP(vec2 i){ return fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3))))*43758.5453); }
      vec3 mudCell(vec2 q){ vec2 i=floor(q),f=fract(q); float a=9.,b=9.; vec2 id=vec2(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)),h=mudP(i+o),d=o+h*.86-f; float l=dot(d,d); if(l<a){ b=a; a=l; id=h; } else if(l<b) b=l; }
        return vec3(sqrt(b)-sqrt(a),id); }`;
/** What `paint` says: x flowstone, y violet light, z trodden dust, w the canyon's red beds. */
const LAND = /* glsl */ `
      float steep=mix(smoothstep(.10,.45,slope),smoothstep(.03,.2,slope),vPaint.w);
      if(vPaint.w>.004){
        // Beds: thin hard pale ones, thick red-brown ones, a few near black.
        float y=vDW.y+dF(vec3(p.x*.02,0.,p.y*.02))*7.+(fine-.5)*1.1+floor(dN(vec3(p.x*.026,1.,p.y*.026))*4.)*2.3; // (faulted: the beds don't run true for long)
        float b1=dN(vec3(y*.55,3.,1.)), b2=dN(vec3(y*1.9,8.,4.)), b3=dN(vec3(y*5.2,2.,9.));
        vec3 w3=dBlend(N); float face=dot(mix(dTri(gRock,vDW*.047,w3),dTri(gRock,vDW.yzx*.19,w3.yzx),.5)/.16,vec3(.2126,.7152,.0722)), grit=dot(dTri(gSlate,vDW*.23,w3)/.045,vec3(.2126,.7152,.0722));
        vec3 bc=mix(vec3(.115,.062,.047),vec3(.245,.128,.086),smoothstep(.3,.7,b1));
        bc=mix(bc,vec3(.36,.245,.185),smoothstep(.62,.74,b2)*.8); bc=mix(bc,vec3(.045,.032,.032),smoothstep(.68,.8,1.-b2)*.75);
        bc*=mix(.72,1.22,b3)*mix(1.,face,.7)*mix(1.,grit,.22);
        bc*=mix(1.,.5,smoothstep(.55,.8,dN(vec3(vDW.x*.9,vDW.y*.07,vDW.z*.9)))*steep*.8);
        col=mix(col,bc,vPaint.w*steep);
        // (broken in flats, not worn round: each face of the rock keeps its own plane)
        vec3 plane=normalize(cross(dFdx(vDW),dFdy(vDW))); plane*=sign(dot(plane,N)+1e-5); plane=normalize(mix(N,plane,.7*(1.-smoothstep(60.,160.,dist))));
        dn=normalize(mix(dn,normalize(dTriN(gRockN,vDW*.19,plane,w3,1.25)+(dTriN(gSlateN,vDW*.31,plane,w3,.8)-plane)+(dTriN(gRockN,vDW*.047,plane,w3,.8)-plane)),vPaint.w*steep));
        // Its floor: dust and broken scree, warmer than the ash outside.
        col=mix(col,col*vec3(1.42,1.12,.98)+vec3(.012,.004,.0),vPaint.w*(1.-steep)*.8);
        dRough=mix(dRough,.93,vPaint.w);
      }
      if(vPaint.x>.004){
        // Flowstone: pale, sheeted, streaked down its hanging face, black where nothing has run for an age.
        vec3 w3=dBlend(N);
        float drip=dN(vec3(vDW.x*2.3,vDW.y*mix(.11,1.6,WORN),vDW.z*2.3)), thin=dN(vec3(vDW.x*7.,vDW.y*.3+4.,vDW.z*7.)), sheet=dF(vec3(vDW.x*.35,vDW.y*1.4,vDW.z*.35));
        float gr1=dot(dTri(gRock,vDW*.19,w3)/.16,vec3(.2126,.7152,.0722));
        vec3 fc=mix(vec3(.205,.180,.158),vec3(.43,.385,.335),smoothstep(.25,.75,sheet*.5+drip*.5));
        fc=mix(fc,vec3(.30,.195,.125),smoothstep(.55,.8,dN(vec3(vDW.x*1.1+9.,vDW.y*.09,vDW.z*1.1)))*.55);
        fc*=mix(1.,gr1,.55)*mix(1.,.62+.6*thin,steep*(1.-WORN));
        float soot=smoothstep(.36,.62,1.-drip*.65-thin*.3+(1.-vPaint.x)*.55-.12-WORN*.3)*steep;
        fc=mix(fc,vec3(.040,.037,.043)*mix(1.,gr1,.6),soot*.93);
        float k=smoothstep(.12,.55,vPaint.x+(fine-.5)*.4);
        col=mix(col,fc,k);
        dn=normalize(mix(dn,normalize(dTriN(gRockN,vDW*.19,N,w3,1.)+vec3(thin-.5,0.,drip-.5)*.5*steep),k));
        dRough=mix(dRough,mix(.72,.42,soot),k);
      }
      if(vPaint.z>.004){
        float tr=smoothstep(.12,.7,vPaint.z+(fine-.5)*.35);
        vec3 dust=mix(vec3(.190,.128,.098),vec3(.31,.225,.172),broad*.6+fine*.4)*mix(1.,grL,.75);
        col=mix(col,dust,tr*.8); dRough=mix(dRough,.98,tr); dn=normalize(mix(dn,normalize(N+vec3(tilt.x,0.,tilt.y)*.55),tr*.7));
      }
      if(vPaint.y>.004){
        float br=dF(vec3(vDW.x*.5,vDW.y*.5-dkTime*.25,vDW.z*.5)), vn=smoothstep(.09,0.,abs(dN(vDW*.62+3.)-.5));
        dGlow+=vec3(.23,.085,1.)*(vPaint.y*vPaint.y*(.10+.5*br*br)+vn*smoothstep(.2,.7,vPaint.y)*.9);
      }`;
/** The material for the near tiles, for the far sheet (which gives way where tiles are), and for the rock laid over them (landform/), which carries its own `paint`. */
export function darkGround(far?: { coverage: THREE.Texture; rect: THREE.Vector4 }, land: false | 'rock' | 'boulder' = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.userData.styleSoftness = 0;
  m.name = 'dark-ground';
  const T = (k: keyof typeof SCANS) => ({ a: { value: darkTex(SCANS[k][0]) }, n: { value: darkTex(SCANS[k][1], true) } });
  const slate = T('slate'), gravel = T('gravel'), litter = T('litter'), rock = T('rock');
  const uniforms: Record<string, THREE.IUniform> = {
    ...DARK_U, gSlate: slate.a, gSlateN: slate.n, gGrav: gravel.a, gGravN: gravel.n, gLit: litter.a, gLitN: litter.n, gRock: rock.a, gRockN: rock.n,
    gPlaces: DARK_PLACES, gHole: DARK_HOLE, gDry: DRY_BED,
    ...(far ? { gCover: { value: far.coverage }, gRect: { value: far.rect } } : {}),
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vDW, vDN; ${land ? 'attribute vec4 paint; varying vec4 vPaint;' : far ? '' : 'attribute float flooded;'} varying float vWet;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvDW=(modelMatrix*vec4(transformed,1.)).xyz; vDN=normal; vWet=${far || land ? '0.' : 'flooded'}; ${land ? 'vPaint=paint;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vDW, vDN; varying float vWet; ${land ? 'varying vec4 vPaint;' : ''}
      uniform sampler2D gSlate,gSlateN,gGrav,gGravN,gLit,gLitN,gRock,gRockN;
      uniform vec4 gPlaces[6]; uniform vec3 gHole;
      ${far ? 'uniform sampler2D gCover; uniform vec4 gRect;' : ''}
      ${darkGL}
      float dRough=1.; vec3 dn, dGlow=vec3(0.);
      const mat2 TURN=mat2(.809,.588,-.588,.809);
      vec3 lay(vec4 a){ return a.xyz*2.-1.; }${MUD}`)
      .replace('#include <map_fragment>', `
      ${far ? `{ vec2 tile=floor(vDW.xz/${TILE.toFixed(1)})-gRect.xy;
        if(all(greaterThanEqual(tile,vec2(0.)))&&all(lessThan(tile,gRect.zw))&&texture2D(gCover,(tile+.5)/gRect.zw).r>.5)discard; }` : ''}
      ${land ? '' : 'if(gHole.z>0. && distance(vDW.xz,gHole.xy)<gHole.z) discard;'}
      vec3 N=normalize(vDN); vec2 p=vDW.xz;
      ${land ? '' : `// At the lip of a sheer step the smoothed normal is far from how either face lies, and what's laid on by it would smear: go by the face.
      { vec3 f=normalize(cross(dFdx(vDW),dFdy(vDW))); f*=sign(dot(f,N)+1e-5); N=normalize(mix(N,f,smoothstep(.94,.82,dot(f,N)))); }`}
      float dist=length(vViewPosition), close=1.-smoothstep(24.,90.,dist), mid=1.-smoothstep(120.,420.,dist);
      vec3 P=vec3(p.x,0.,p.y);
      float big=dF(P*.018), broad=dF(P*.071+5.), fine=dF(P*.37+11.);
      float trod=0.;
      for(int i=0;i<6;i++){ vec4 g=gPlaces[i]; trod=max(trod,g.w*(1.-smoothstep(g.z*.72,g.z,distance(p,g.xy)+(broad-.5)*9.))); }
      // Ash and grit, sampled at two sizes and turned so the tile never shows.
      vec3 gr=mix(texture2D(gGrav,p*.31).rgb,texture2D(gGrav,TURN*p*.083+.37).rgb,.42)/.2;
      float grL=dot(gr,vec3(.2126,.7152,.0722));
      vec3 ash=mix(vec3(.070,.064,.063),vec3(.148,.133,.125),smoothstep(.3,.7,broad*.6+fine*.4))*mix(vec3(1.),mix(vec3(grL),gr,.3),.95);
      vec3 n1=lay(texture2D(gGravN,p*.31)), n2=lay(texture2D(gGravN,TURN*p*.083+.37));
      vec2 tilt=n1.xy*.95*close+n2.xy*.7*mid;
      // Old litter and straw grass, in drifts.
      vec3 li=mix(texture2D(gLit,TURN*p*.27).rgb,texture2D(gLit,p*.093).rgb,.35)/.13;
      float liL=dot(li,vec3(.2126,.7152,.0722));
      float straw=smoothstep(.47,.62,big*.55+fine*.45+.04)*(1.-trod)*smoothstep(.90,.975,N.y);
      vec3 strawC=mix(vec3(.098,.068,.042),vec3(.182,.130,.076),fine)*mix(1.,liL,.85);
      float litK=straw*smoothstep(.25,.75,.5+.5*(liL-grL));
      vec3 col=mix(ash,strawC,straw*.45+litK*.5);
      tilt=mix(tilt,lay(texture2D(gLitN,TURN*p*.27)).xy*1.1*close+n2.xy*.5*mid,straw*.7);
      dn=normalize(N+vec3(tilt.x,0.,tilt.y));
      dRough=.97;
      // Black rock, coming up through it: always where the land tips, and in plates on the level.
      float slope=1.-N.y;
      float plate=smoothstep(.585,.64,broad*.6+big*.25+fine*.17+slope*2.4-trod*.25);
      float crag=max(plate,smoothstep(.045,.15,slope+(fine-.5)*.09));
      if(crag>.004){
        vec3 w=dBlend(N), q=vDW*.17;
        vec3 sl=dTri(gSlate,q,w)/.045, rk=dTri(gRock,vDW*.071,w)/.16;
        float sL=dot(sl,vec3(.2126,.7152,.0722)), rL=dot(rk,vec3(.2126,.7152,.0722));
        // Beds of paler stone through the black, following the lie of the rock.
        float bed=vDW.y*.55+vDW.x*.05+vDW.z*.035+dF(vDW*.11)*3.2+dF(vDW*.017)*9.;
        float pale=smoothstep(.30,.78,dN(vec3(bed,2.,5.))*.75+fine*.3)*smoothstep(.02,.12,slope+.04)*mix(1.,.28,smoothstep(70.,260.,dist));
        vec3 rc=mix(vec3(.050,.046,.052)*mix(vec3(1.),sl,.8),vec3(.225,.195,.180)*mix(1.,sL,.25),pale)*mix(1.,rL,.55);
        rc=mix(rc,vec3(.098,.085,.082)*mix(1.,rL,.6),smoothstep(60.,240.,dist)*.72);
        vec3 rn=dTriN(gSlateN,q,N,w,1.15); rn=normalize(rn+(dTriN(gRockN,vDW*.071,N,w,1.3)-N)*.9);
        // Ash settles in the rock's own hollows: the edge between them is broken, never a line.
        float edge=smoothstep(.28,.72,crag+(rL*.5+sL*.18-.55)*.55*step(crag,.985));
        col=mix(col,rc,edge); dn=normalize(mix(dn,rn,edge)); dRough=mix(dRough,mix(.62,.86,pale),edge);
        float vn=dVein(vDW,.009)*smoothstep(.75,1.,edge)*smoothstep(.55,.9,crag)*(1.-smoothstep(90.,200.,dist));
        col*=1.-.7*vn; dGlow+=vec3(.20,.10,1.)*vn*.95;
      }
      ${DRIED}
      ${land ? LAND.replaceAll('WORN', land === 'boulder' ? '1.' : '0.') : ''}
      // Wet margins: dark, slick, with standing films in the dips.
      if(vWet>.004){ float wet=smoothstep(.02,.75,vWet+(fine-.5)*.3);
        col*=mix(1.,.34,wet); dRough=mix(dRough,.24,wet*smoothstep(.45,.6,1.-fine)); dn=normalize(mix(dn,N,wet*.55)); }
      col*=mix(.80,1.14,big);
      // Far off, the dead forest is a dark nap on the hills.
      col=mix(col,vec3(.046,.030,.031),smoothstep(240.,620.,dist)*.55*smoothstep(.35,.6,broad));
      diffuseColor.rgb*=col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=dRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(dn,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => 'dark-ground' + (far ? '-far' : land ? '-' + land : '');
  return m;
}
