import type { Hull } from './hull';
import { audio } from '../audio/engine';

// What a small boat sounds like (docs/design/sailing.md §5), all synthesised: water
// hissing past the planks and rising to a rush on the plane, the breeze, canvas
// flogging when she's lost the wind, ropes taking the strain; knocks, slams and
// the boom going over. It leaves through the game's mixer (audio/engine.ts), as
// part of the world, so the volume sliders and the pause hush it like the rest.

interface Voice { filter: BiquadFilterNode; gain: GainNode }
export class BoatSound {
  private c: AudioContext | null = null; private out: GainNode | null = null; private noise: AudioBuffer | null = null;
  private wash: Voice | null = null; private rush: Voice | null = null; private wind: Voice | null = null;
  private flapT = 0; private creakT = 1; private lapT = 0.5;
  volume = 1;

  private start() {
    const to = audio.out('world');
    if (!to || this.c) return !!to;
    try {
      const c = (this.c = to.c), out = (this.out = c.createGain());
      out.gain.value = 0; out.connect(to.o);
      const b = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = b.getChannelData(0);
      let low = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; low += (w - low) * 0.12; d[i] = low * 1.6 + w * 0.3; }
      const voice = (type: BiquadFilterType, f: number, q: number): Voice => {
        const s = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
        s.buffer = b; s.loop = true; filter.type = type; filter.frequency.value = f; filter.Q.value = q; gain.gain.value = 0;
        s.connect(filter).connect(gain).connect(out); s.start(0, Math.random() * 2); return { filter, gain };
      };
      this.wash = voice('bandpass', 520, 0.5); this.rush = voice('highpass', 1500, 0.3); this.wind = voice('bandpass', 330, 0.8);
      return true;
    } catch { return false; }
  }
  private set(v: Voice, gain: number, f: number) { const t = this.c!.currentTime; v.gain.gain.setTargetAtTime(gain, t, 0.12); v.filter.frequency.setTargetAtTime(f, t, 0.15); }

  /** One noisy knock: a burst through a filter that falls as it dies. */
  private hit(gain: number, f0: number, f1: number, len: number, type: BiquadFilterType = 'bandpass', q = 0.8, at = 0) {
    const c = this.c; if (!c || !this.out || gain < 0.002) return;
    const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2); s.stop(t + len + 0.02);
  }
  private tone(gain: number, f0: number, f1: number, len: number, type: OscillatorType = 'sine') {
    const c = this.c; if (!c || !this.out) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }

  update(dt: number, boat: Hull | null, audible: boolean) {
    if (!boat || !audible) { if (this.c && this.out) this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.2); return; }
    if (!this.start() || !this.c) return;
    this.out!.gain.setTargetAtTime(0.55 * this.volume, this.c.currentTime, 0.2);
    const v = Math.abs(boat.speed), air = boat.airSpeed;
    this.set(this.wash!, Math.min(0.34, v * 0.055), 380 + v * 95);
    this.set(this.rush!, Math.min(0.1, Math.max(0, v - 2.6) * 0.016 + boat.planing * 0.03), 1900 - v * 60);
    this.set(this.wind!, Math.min(0.13, Math.max(0, air - 2) * 0.011), 240 + air * 24);
    const flog = boat.hoist * (1 - boat.fill) * Math.min(1, air / 7);
    this.flapT -= dt;
    if (flog > 0.12 && this.flapT <= 0) { this.flapT = 0.06 + Math.random() * 0.16 / (0.4 + flog); this.hit(0.3 * flog * (0.5 + Math.random() * 0.5), 900 + Math.random() * 700, 180, 0.07 + Math.random() * 0.05); }
    this.creakT -= dt;
    if (this.creakT <= 0) { this.creakT = 1.2 + Math.random() * 3.2; const strain = Math.min(1, boat.load / 700) + boat.lines.reduce((a, l) => a + l.tension, 0) * 0.3; if (strain > 0.25) { const f = 150 + Math.random() * 90; this.tone(0.018 * strain, f, f * (0.72 + Math.random() * 0.5), 0.16 + Math.random() * 0.2, 'sawtooth'); } }
    this.lapT -= dt;
    if (this.lapT <= 0) { this.lapT = 0.7 + Math.random() * 1.6; if (v < 2.2) this.hit(0.06 + Math.random() * 0.05, 700 + Math.random() * 500, 260, 0.16); }
  }
  play(e: string, k: number) {
    if (!this.c) return;
    if (e === 'slam') { this.hit(Math.min(0.5, k * 0.16), 420, 90, 0.3, 'lowpass', 0.6); this.hit(Math.min(0.24, k * 0.08), 2600, 900, 0.4, 'highpass', 0.3, 0.03); }
    else if (e === 'gybe') { this.hit(Math.min(0.7, 0.25 * k), 1300, 120, 0.22); this.tone(Math.min(0.4, 0.18 * k), 120, 48, 0.25); }
    else if (e === 'tack') this.hit(0.18, 1000, 200, 0.2);
    else if (e === 'bump') { this.tone(Math.min(0.5, 0.2 + k * 0.12), 150, 52, 0.2); this.hit(Math.min(0.5, 0.16 + k * 0.12), 900, 160, 0.16); if (k > 2) this.hit(0.3, 2600, 400, 0.3, 'bandpass', 1.4, 0.03); }
    else if (e === 'ground') this.hit(0.4, 700, 160, 0.7, 'lowpass', 0.5);
    else if (e === 'rope') { this.hit(0.16, 1800, 500, 0.14); this.hit(0.12, 600, 200, 0.12, 'bandpass', 0.8, 0.28); }
    else if (e === 'fill') this.hit(0.22, 500, 140, 0.24, 'lowpass', 0.6);
    else if (e === 'oar') this.hit(0.1, 900, 260, 0.26);
  }
}
