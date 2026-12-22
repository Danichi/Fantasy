import { test, expect } from '@playwright/test';

test('Elder Glen approaches, camp clearings and flooded cuts', async ({ page }) => {
  await page.goto('/src/world/worldMap.ts');
  const report = await page.evaluate(async () => {
    const root = '/src/world/';
    await (await import(root + 'worldMap.ts')).loadWorldMap();
    const {worldHeightFn: h} = await import(root + 'terrainHeight.ts');
    const {fenPools, quarryLake, campShelves, quarryTrack} = await import(root + 'glen/hinterland.ts');
    const grades = (line:number[][]) => {
      let max = 0;
      for (let i=1; i<line.length; i++){
        const [x,z]=line[i-1], dx=line[i][0]-x, dz=line[i][1]-z;
        const d=Math.hypot(dx,dz), n=Math.ceil(d/2);
        let prev=h(x,z);
        for(let k=1;k<=n;k++){
          const next=h(x+dx*k/n,z+dz*k/n);
          max=Math.max(max,Math.abs(next-prev)*n/d);
          prev=next;
        }
      }
      return max;
    };
    return {
      rise:h(-33,-430)-h(0,-318),
      camps:campShelves.map(({x,z,r}:any)=>{
        const samples=Array.from({length:20},(_,i)=>h(x+.8*r*Math.cos(i),z+.8*r*Math.sin(i)));
        return Math.max(...samples)-Math.min(...samples);
      }),
      depth:[quarryLake,...fenPools].map(p=>p.level-h(...p.at)),
      dry:h(-180,-262)-quarryLake.level,
      roads:[grades([[0,-150],[0,-318]]),grades([[-14,184],[-8,320],[12,500]]),grades(quarryTrack)],
    };
  });
  console.log(report);
  expect(report.rise).toBeGreaterThan(85);
  expect(Math.max(...report.camps)).toBeLessThan(1);
  expect(Math.min(...report.depth)).toBeGreaterThan(1);
  expect(report.dry).toBeGreaterThan(2);
  expect(Math.max(...report.roads)).toBeLessThan(.55);
});
