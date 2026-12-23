// weld + simplify to a working proxy (only used to compute weights): node proxy.mjs <tris>
import { createRequire } from 'node:module'; import fs from 'node:fs'; const req = createRequire(new URL('../../package.json', import.meta.url)); const { MeshoptSimplifier: S } = await import(req.resolve('meshoptimizer')); await S.ready;
const rd = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const P = rd('pos.f32', Float32Array), I = rd('idx.u32', Uint32Array); const m = new Map(), re = new Uint32Array(P.length / 3); const W = [];
for (let i = 0; i < re.length; i++) { const k = P[3 * i] + ',' + P[3 * i + 1] + ',' + P[3 * i + 2]; let j = m.get(k); if (j === undefined) { j = W.length / 3; m.set(k, j); W.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } re[i] = j; }
const w = new Float32Array(W); let t = []; for (let i = 0; i < I.length; i += 3) { const a = re[I[i]], b = re[I[i + 1]], c = re[I[i + 2]]; if (a !== b && b !== c && a !== c) t.push(a, b, c); }
const [idx, err] = S.simplify(new Uint32Array(t), w, 3, +process.argv[2] * 3, 0.02, []); const used = new Map(), Q = []; const J = idx.map(v => { if (!used.has(v)) { used.set(v, Q.length / 3); Q.push(w[3 * v], w[3 * v + 1], w[3 * v + 2]); } return used.get(v); });
fs.writeFileSync('px_pos.f32', Buffer.from(new Float32Array(Q).buffer)); fs.writeFileSync('px_idx.u32', Buffer.from(new Uint32Array(J).buffer)); fs.writeFileSync('px_src.u32', Buffer.from(new Uint32Array(used.keys()).buffer)); fs.writeFileSync('weld.u32', Buffer.from(re.buffer));
console.log('proxy verts', Q.length / 3, 'tris', J.length / 3, 'err', err);
