import { raise } from './tools/bake-port.mjs';
setTimeout(()=>process.exit(1),60000);
const r=await raise('?bakeport'), c=r.port.city.charts; let from=0; const t=c.sink.at;
for(const p of c.pages){let n=0;for(let i=from*2048;i<(from+p.rows)*2048;i++)if(t[i*6+3]||t[i*6+4]||t[i*6+5])n++;console.log(p.name,p.rows,(n/1e3).toFixed(0)+'k',(n/p.rows/20.48).toFixed(0)+'%');from+=p.rows}
const by={};let tris=0;for(const o of r.port.city.root.children){if(!o.geometry?.index)continue;const k=o.name.slice(5).split('|'),q=k[0]+' '+(k[3]??'');const n=o.geometry.index.count/3;tris+=n;(by[q]??=[0,0])[0]++;by[q][1]+=n}
console.log(tris,by);
process.exit(0)
