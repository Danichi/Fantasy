import { sfx } from '../../audio/sfx';

// A splash for Ghagrabba's wells, synthesised (no sample file).

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { c: ctx, o: out! };
}

const audible = (v: number) => sfx.enabled && v > 0.01;

function env(g: GainNode, t0: number, peak: number, attack: number, release: number) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + release);
}

function noise(c: AudioContext, t0: number, dur: number) {
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.start(t0, Math.random());
  s.stop(t0 + dur);
  return s;
}

export const desertAudio = {
  /** A splash (a bucket, a coin in the Great Well). */
  splash(vol: number) {
    if (!audible(vol)) return;
    const { c, o } = audio();
    const t = c.currentTime + 0.01;
    const n = noise(c, t, 0.5);
    const lp = c.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1200, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const g = c.createGain();
    env(g, t, 0.3 * vol, 0.01, 0.4);
    n.connect(lp).connect(g).connect(o);
  },
};
