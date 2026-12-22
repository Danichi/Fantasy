// Metres in the same frame as Elder Glen, including in the terrain worker.
import {smoothstep as s, fbm} from '../../core/math';
const {hypot,sin,cos,abs}=Math;
export const campShelves = [
  {id:'A',x:-66,z:-308,r:14,y:40},
  {id:'B',x:55,z:-312,r:12,y:38},
  {id:'C',x:-42,z:-259,r:15,y:24}
] as const;
export const quarryLake = {id:'lower-workings', name:'Flooded Workings',at:[-194,-304] as const,radius:24,level:18,depth:5};
export const fenPools = [
  {id:'grey-fen',name:'Grey Fen',at:[-367,264] as const,radius:18,level:1.2,depth:1.5},
  {id:'reed-hole',name:'Reed Hollow',at:[-276,317] as const,radius:14,level:1,depth:1.2}
];
export function reserved(x:number,z:number,pad=0){
  return (x<90 && x>-96 && z< -228 && z> -345 && campShelves.some(c=>hypot(x-c.x,z-c.z)<c.r+pad)) ||
    hypot(x+300,z+350)<18+pad;
}
// Surveyed centreline elevations keep the switchback off the flooded benches.
export const quarryTrack = [[-8,-225,18],[-49,-222,18],[-91,-238,20],[-124,-231,20],[-155,-246,21],[-180,-262,21],[-216,-256,24],[-242,-281,32],[-259,-320,46],[-300,-350,63]] as const;
function quarryGrade(x:number,z:number,h:number){
  let sum=0,weight=0,closest=23;
  for(let i=1;i<quarryTrack.length;i++){
    const [a,b,y]=quarryTrack[i-1], [u,v,w]=quarryTrack[i];
    const dx=u-a,dz=v-b;
    const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    const d=hypot(x-a-t*dx,z-b-t*dz);
    if(d>=23)continue;
    closest=Math.min(closest,d);
    const k=1/(1+d*d);
    sum+=k*(y+t*(w-y));weight+=k;
  }
  return weight?h+(sum/weight-h)*s(23,4,closest):h;
}
export function hinterland(x:number,z:number,h:number){
  if(x>158||x< -800||z< -710||z>760)return h;
  if(z< -202 && x> -468){
    const fade=s(-202,-262,z)*s(-710,-540,z)*s(158,75,x)*s(-468,-380,x);
    const grain=fbm(x/41,z/37,4)-.5;
    const hill=hypot((x+33+.16*(z+430))/226,(z+430)/177);
    const fold=sin(.062*x+.017*z)+.47*cos(.107*x-.044*z);
    const lip=-318+.19*x+4*fold+9*grain;
    // A broad dip slope, with a fractured scarp on its southern face.
    const shoulder=1-s(.14,1.24,hill+.036*grain);
    const rise=shoulder*(98+17*grain+3*fold);
    const crest=31+rise*(.42+.58*s(lip+19,lip-16,z));
    const foot=32+.18*(-z-318)+grain*7;
    const edge=s(1.32,.77,hill);
    const scar=s(lip+6,lip-7,z);
    let y=h+(Math.max(h,crest,foot+scar*14)-h)*edge;
    // Keep the portal and player trigger on a level shelf. The rock rises
    // behind the arch, while the last stretch of the lane climbs gently.
    const width=abs(x+.085*(z+316));
    const ramp=s(31,7,width)*s(-208,-290,z)*s(-356,-325,z);
    const grade=32-.207*Math.max(0,z+308)+s(-318,-325,z)*21+s(-325,-356,z)*32;
    y+=(grade-y)*ramp;
    const knoll=hypot((x+300)/145,(z+350)/122);
    y+=s(1,.05,knoll)*(33+grain*8);
    y+=(63-y)*s(47,12,hypot(x+300,z+350));
    for(const c of campShelves)y+=(c.y+grain*.6-y)*s(c.r+19,c.r,hypot(x-c.x,z-c.z));
    // Quarry yard and ore stay dry above the abandoned lower excavation.
    const yard=hypot(x+180,(z+262)*1.15);
    y+=(21+.5*grain-y)*s(32,13,yard);
    const pit=hypot(x+194,z+304);
    if(pit<65){
      const radius=pit+3.3*sin(.22*x+.08*z)+2*cos(.28*z-.05*x)+grain*5;
      const terrace=13+6.3*s(12,23,radius)+6*s(29,32,radius)+7*s(39,42,radius)+6*s(48,51,radius);
      y+=(terrace-y)*s(65,47,pit)*s(12,21,yard);
    }
    if(x<10&&x> -326&&z> -375)y=quarryGrade(x,z,y);
    return h+(y-h)*fade;
  }
  // Broaden the cut where the Crown Road crosses the western spur.
  if(x< -355 && x> -795 && z> -45 && z<220){
    const offset=z-(104+.20*(x+480));
    const flank=abs(offset);
    const centre=8+14*s(-620,-440,x);
    const berm=s(5,73,flank)*(20+6*sin(x*.036+offset*.041)+4*cos(.073*offset));
    h+=(centre+berm-h)*s(-355,-466,x)*s(-795,-680,x)*s(92,34,flank);
  }
  if(x< -205 && z>160 && z<532){
    const d=hypot(x+340,(z-330)*1.08);
    const bank=s(185,97,d)*s(-205,-244,x)*s(160,205,z);
    const shelf=s(63,31,d);
    const rough=fbm(x/26,z/31,3)-.5;
    let y=2.45+rough*3.5+sin(x*.09+z*.076)*.65;
    for(const p of fenPools){
      const q=hypot(x-p.at[0],z-p.at[1])/p.radius;
      y+=(p.level-p.depth+p.depth*1.5*s(.42,1.27,q)-y)*s(1.7,1.14,q);
    }
    y+=(4.3-y)*shelf;
    h+=(y-h)*bank;
  }
  if(z>184 && x> -190 && x<100){
    const open=s(240,350,z)*s(760,564,z)*s(-190,-100,x)*s(100,40,x);
    const lane=x+8-(z<320 ? .055 : .111)*(z-320);
    h+=open*(5+9*s(6,94,abs(lane))*sin(z*.029+x*.018)+6*cos(z*.017));
    const grade=11+28*s(317,184,z)+5*s(185,340,z)+2.6*sin((z-212)*.025);
    const meadow=s(184,215,z)*s(710,548,z)*s(108,24,abs(lane));
    const folds=s(4,32,abs(lane))*(1.1+2.3*sin(x/29+z/43)+1.8*cos(z/16));
    h+=(grade+folds-h)*meadow;
  }
  return h;
}
