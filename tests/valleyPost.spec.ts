import { test, expect } from './fixtures';

test('An invalid HDR sample cannot spread black or coloured blocks through bloom', async ({ page }) => {
  await page.route('**/bloom.html', (r) => r.fulfill({ body: '<!DOCTYPE html>', contentType: 'text/html' }));
  await page.goto('/bloom.html');
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { Post } = await import('/src/render/post.ts' as string);
    const renderer = new T.WebGLRenderer(),
      w = 256,
      h = 144;
    renderer.setSize(w, h);
    const post = new Post(renderer, 0);
    post.setSize(w, h);
    const camera = new T.PerspectiveCamera(62, w / h, 0.1, 200),
      scene = new T.Scene();
    const index = { value: 0 };
    const plane = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { index },
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform float index;
      void main(){
        vec2 delta=abs(gl_FragCoord.xy-vec2(114.+index*8.,74.));
        vec3 c=vec3(.35,.4,.23);
        if(index>0. && max(delta.x,delta.y)<1.){
          float bad=uintBitsToFloat(index<2.?0x7fc00000u:0x7f800000u);
          c=vec3(bad,0.,bad);
        }
        gl_FragColor=vec4(c,1.);
      }`,
      }),
    );
    plane.position.z = -1;
    scene.add(plane);
    const gl = renderer.getContext(),
      data = new Uint8Array(w * h * 4);
    const counts = [];
    for (let frame = 0; frame < 4; frame++) {
      index.value = frame;
      post.render(scene, camera, new T.Vector3(1, 1, -0.3).normalize(), 1 / 60);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let failures = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) < 35) failures++;
      counts.push(failures);
    }
    renderer.dispose();
    return counts;
  });
  for (const count of result) expect(count).toBeLessThan(30);
});
