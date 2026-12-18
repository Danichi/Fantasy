// Run with node tools/bake-lantern.mjs. Set CHROMIUM to use a system browser.
// A convex arch bay open at both ends. Its inside faces all see each other.
// Store diffuse transfer under unit exterior illumination, independent of time.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const width = 64,
  rows = 24,
  water = 32;
const radius = 18 * 0.423,
  leg = 13.6 - 2.63 - radius - 1,
  depth = 9.6;
const length = 2 * leg + Math.PI * radius;
const patches = [];
for (let j = 0; j < rows; j++) {
  const z = depth * ((j + 0.5) / rows - 0.5);
  for (let i = 0; i < width + water; i++) {
    if (i >= width) {
      const x = radius * ((2 * (i - width + 0.5)) / water - 1);
      patches.push(x, 0, z, (((2 * radius) / water) * depth) / rows, 0, 1, 0, 1);
    } else {
      const s = (length * (i + 0.5)) / width;
      const a = Math.min(Math.PI, Math.max(0, (s - leg) / radius));
      const y = Math.min(leg, s, length - s) + radius * Math.sin(a);
      patches.push(-radius * Math.cos(a), y, z, ((length / width) * depth) / rows, Math.cos(a), -Math.sin(a), 0, 0);
    }
  }
}
const code = `
struct Patch { posArea:vec4f, normalWater:vec4f }
@group(0) @binding(0) var<storage,read> faces:array<Patch>;
@group(0) @binding(1) var<storage,read> prev:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> nextLight:array<vec4f>;

@compute @workgroup_size(64)
fn solve(@builtin(global_invocation_id) id:vec3u) {
  if(id.x >= arrayLength(&faces)){return;}
  let p = faces[id.x];
  var blocked = 0.;
  var bounced = vec3f(0.);
  for(var j=0u;j<arrayLength(&faces);j++){
    let q = faces[j];
    let d = q.posArea.xyz - p.posArea.xyz;
    let r2 = max(.0001, dot(d,d));
    let f = max(0.,dot(d,p.normalWater.xyz))*max(0.,dot(-d,q.normalWater.xyz))
            * q.posArea.w / (3.14159265*r2*r2);
    blocked += f;
    let albedo = mix(vec3f(.49,.43,.34),vec3f(.07,.19,.18),q.normalWater.w);
    bounced += f*albedo*prev[j].rgb;
  }
  let open = clamp(1.-blocked,0.,1.);
  nextLight[id.x] = vec4f(vec3f(open)+bounced,open);
}`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: process.env.PW_SWIFTSHADER ? ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
});
try {
  const page = await browser.newPage();
  await page.route('http://localhost/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Lantern</title>' }),
  );
  await page.goto('http://localhost/');
  const values = await page.evaluate(
    async ({ patches, code }) => {
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw Error('WebGPU unavailable');
      const device = await adapter.requestDevice();
      const module = device.createShaderModule({ code });
      const pipeline = await device.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'solve' },
      });
      const U = GPUBufferUsage,
        size = patches.length * 2;
      const faces = device.createBuffer({ size: size * 2, usage: U.STORAGE | U.COPY_DST });
      device.queue.writeBuffer(faces, 0, new Float32Array(patches));
      const buffers = [0, 1].map(() => device.createBuffer({ size, usage: U.STORAGE | U.COPY_SRC }));
      const read = device.createBuffer({ size, usage: U.COPY_DST | U.MAP_READ });
      const enc = device.createCommandEncoder();
      // Exterior visibility followed by three diffuse returns.
      for (let i = 0; i < 4; i++) {
        const pass = enc.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(
          0,
          device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [faces, ...buffers].map((buffer, binding) => ({ binding, resource: { buffer } })),
          }),
        );
        pass.dispatchWorkgroups(Math.ceil(patches.length / 8 / 64));
        pass.end();
        buffers.reverse();
      }
      enc.copyBufferToBuffer(buffers[0], 0, read, 0, size);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      return Array.from(new Float32Array(read.getMappedRange()));
    },
    { patches, code },
  );
  const data = values.filter((_, i) => Math.floor(i / 4) % (width + water) < width);
  assert(data.every((x) => Number.isFinite(x) && x >= 0 && x <= 1.001));
  const centre = 4 * ((width * rows) / 2 + width / 2);
  assert(data[centre] > data[centre + 3] && data[centre] < data[width * 2]);
  for (let i = 0; i < data.length; i++) assert(Math.abs(data[i] - data[data.length - 4 - i + 2 * (i % 4)]) < 0.001);
  console.log('Arch crown RGB transfer and direct visibility', data.slice(centre, centre + 4));
  const bytes = Buffer.from(data.map((x) => Math.round(255 * x)));
  await writeFile(
    'src/world/glen/lanternBake.json',
    JSON.stringify({ radius, leg, depth, width, rows, rgba: bytes.toString('base64') }) + '\n',
  );
} finally {
  await browser.close();
}
