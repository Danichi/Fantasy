#!/usr/bin/env python3
"""Builds the game's sounds (recipe.py) out of the recordings they came from.

  python3 -I tools/audio/build.py <packs folder> <music folder> [group ...]

The packs are not in the repository (1 GB): CREDITS.md lists where each came from.
Every effect is cut to its sound, filtered, layered, levelled by how loud it is
heard (not by its peak) and written as mono Ogg Vorbis to public/assets/audio/sfx;
the names, variants and lengths go to src/audio/bank.json. Needs numpy and ffmpeg.
"""
import json, os, re, subprocess, sys, concurrent.futures as cf
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); SR = 44100
exec(open(os.path.join(HERE, 'recipe.py')).read())
OUT = os.path.join(ROOT, 'public/assets/audio')

def index(packs):
    """'pack/sub/name' without the ending -> file, the best copy of each"""
    best = {'flac': 0, 'wav': 1, 'aif': 2, 'ogg': 3, 'mp3': 4}; out = {}
    for d, _, fs in os.walk(packs):
        for f in sorted(fs):
            stem, _, ext = f.rpartition('.')
            if ext.lower() not in best or stem.startswith('._') or stem == 'preview': continue
            k = os.path.relpath(os.path.join(d, stem), packs)
            k = re.sub(r'(?i)(/|__)(flac|wav|ogg|mp3)(/|__)', r'\1', k); p = os.path.join(d, f)
            if k not in out or best[ext.lower()] < best[out[k].rpartition('.')[2].lower()]: out[k] = p
    return out

def find(ix, spec):
    pack, _, rest = spec.partition(':'); pick = None; cut = None
    m = re.search(r'#([\d,*]+)$', rest)
    if m: pick, rest = m[1], rest[:m.start()]
    m = re.search(r'@([\d.]+)-([\d.]+)$', rest)
    if m: cut, rest = (float(m[1]), float(m[2])), rest[:m.start()]
    rx = re.compile(rest); seen = set(); hits = []
    for k in sorted(ix):
        folder, _, name = k.partition('/')
        if not (folder + '/').startswith(pack) : continue
        base = os.path.basename(name)
        if rx.match(base) or rx.match(name) or rx.match(base.split('__')[-1]):
            if re.sub(r'_0$', '', base) in seen: continue
            seen.add(re.sub(r'_0$', '', base)); hits.append(ix[k])
    return hits, pick, cut

CACHE = {}
def load(p, sr=SR, secs=120, ch=1):
    if (p, secs, ch) in CACHE: return CACHE[p, secs, ch]
    r = subprocess.run(['ffmpeg', '-v', 'error', '-t', str(secs), '-i', p, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32).astype(np.float64)
    if ch == 2: x = x.reshape(-1, 2)
    if len(x) < SR * 20: CACHE[p, secs, ch] = x
    return x

def level(x, w=int(SR * .01)):
    n = max(1, len(x) // w); x = x[:n * w] if len(x) >= w else np.pad(x, (0, w - len(x)))
    return 20 * np.log10(np.sqrt((x.reshape(-1, w) ** 2).mean(1)) + 1e-9)

def events(x):
    d = level(x); on = d > d.max() - 30; ev = []; i = 0
    while i < len(d):
        if not on[i]: i += 1; continue
        j = i; q = 0
        while j < len(d) and q < 13: q = 0 if on[j] else q + 1; j += 1
        if (j - q - i) * .01 >= .05: ev.append((max(0, int((i - 1) * .01 * SR)), int((j - q + 4) * .01 * SR)))
        i = j
    return [x[a:b] for a, b in ev]

def filt(x, lp=None, hp=None):
    if not lp and not hp or len(x) < 8: return x
    n = len(x); X = np.fft.rfft(x, n * 2); f = np.fft.rfftfreq(n * 2, 1 / SR)
    if lp: X = X / np.sqrt(1 + (f / lp) ** 6)
    if hp: X = X / np.sqrt(1 + (hp / np.maximum(f, 1)) ** 6)
    return np.fft.irfft(X)[:n]

def boxed(x, k):
    """moving average, only where the window fits"""
    c = np.cumsum(np.concatenate([[0.], x])); return np.maximum((c[k:] - c[:-k]) / k, 0)

def heard(x):
    """loudness of the strongest tenth of a second, weighted the way ears hear it (dB)"""
    n = max(len(x), 4096); X = np.fft.rfft(x, n); f = np.fft.rfftfreq(n, 1 / SR)
    w = np.sqrt((f ** 2 / (f ** 2 + 90 ** 2)) ** 2) * (1 + .58 * f ** 2 / (f ** 2 + 1500 ** 2)) / np.sqrt(1 + (f / 11000) ** 4)
    y = np.fft.irfft(X * w, n)[:len(x)]; k = min(len(y), int(SR * .1)); e = boxed(y ** 2, k)
    return 10 * np.log10(e.max() + 1e-12)

def trim(x):
    d = level(x, int(SR * .003)); on = np.nonzero(d > d.max() - 40)[0]
    if not len(on): return x
    return x[max(0, int((on[0] - 1) * .003 * SR)):int((on[-1] + 4) * .003 * SR)]

def speed(x, sp):
    return x if sp == 1 else np.interp(np.arange(0, len(x) - 1, sp), np.arange(len(x)), x)

def shape(x, mx, fade):
    if mx and len(x) > mx * SR: x = x[:int(mx * SR)]; fade = max(fade or 0, min(.18, mx * .35))
    x = x.copy(); a = min(len(x), int(.0015 * SR)); x[:a] *= np.linspace(0, 1, a)
    r = min(len(x), int((fade or .015) * SR)); x[-r:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, r)); return x

def norm(x, db=-15.):
    k = min(len(x), int(SR * .1)); low = 10 * np.log10(boxed(x ** 2, k).max() + 1e-12)  # (deep sounds: no louder than small speakers can stand)
    x = x * 10 ** (min(db - heard(x), db + 3 - low) / 20); pk = np.abs(x).max()
    if pk > .89:  # a gentle limiter: rounds the sharpest peaks instead of turning the sound down
        t = .6; a = np.abs(x); y = np.where(a > t, t + (.89 - t) * np.tanh((a - t) / (.89 - t)), a); x = np.sign(x) * y
    return x

def clips(ix, spec):
    hits, pick, cut = find(ix, spec); out = []
    for p in hits:
        x = load(p)
        if len(x) < 200: continue
        if cut: x = x[int(cut[0] * SR):int(cut[1] * SR)]
        if pick:
            ev = events(x); out += ev if pick == '*' else [ev[int(i) - 1] for i in pick.split(',') if int(i) <= len(ev)]
        else: out.append(x)
    return out, len(hits)

def effect(ix, key, r):
    warn = []; base = []
    for s in r['src']:
        c, n = clips(ix, s)
        if not c: warn.append(f'{key}: nothing for {s}')
        base += c
    base = base[:r.get('n', 10)]; lay = []
    for s, db, at in r.get('mix', []):
        c, _ = clips(ix, s)
        if not c: warn.append(f'{key}: nothing for layer {s}')
        else: lay.append((c, db, at))
    out = []
    for i, x in enumerate(base):
        sp = r.get('sp', 1); x = trim(filt(speed(x, sp), r.get('lp'), r.get('hp', 55))); x = shape(x, r.get('max'), r.get('fade')); h = heard(x)
        for c, db, at in lay:
            y = trim(speed(c[i % len(c)], sp)); y = shape(y, r.get('max'), r.get('fade')); y = y * 10 ** ((h + db - heard(y)) / 20)
            a = int(abs(at) * SR)
            if at < 0: x = np.concatenate([np.zeros(a), x])  # (a layer that comes first)
            a = max(0, int(at * SR)); z = np.zeros(max(len(x), a + len(y))); z[:len(x)] += x; z[a:a + len(y)] += y; x = z
        out.append(norm(shape(x, None, None), -15 + r.get('amp', 0)))
    return out, warn

def loop(x, secs, fold):
    """a seamless loop: the piece after the end is faded in over the start"""
    n = int(secs * SR); f = int(fold * SR); n = min(n, len(x) - f)
    y = x[:n].copy(); t = np.linspace(0, np.pi / 2, f); y[:f] = x[:f] * np.sin(t) + x[n:n + f] * np.cos(t); return y

def even(x, k=1.5):
    """evens out slow swells so that a bed neither jumps nor sinks"""
    w = int(k * SR); e = np.sqrt(boxed(np.pad(x ** 2, (w // 2, w - w // 2 - 1), 'reflect'), w)); m = np.median(e) + 1e-9
    return x * np.clip(m / (e + m * .15), .35, 2.2) ** .7

def bed(ix, key, r):
    warn = []; F = min(3., r['secs'] * .2); N = int((r['secs'] + F) * SR); z = np.zeros(N)
    for s, db in r['layers']:
        hits, _, _ = find(ix, s); xs = [load(p) for p in hits]; xs = [x for x in xs if len(x) > SR]
        if not xs: warn.append(f'bed {key}: nothing for {s}'); continue
        for j, x in enumerate(xs[:3]):
            x = x / (np.sqrt((x ** 2).mean()) + 1e-9)
            while len(x) < N + SR:  # short takes are joined to themselves until long enough
                f = min(int(1.5 * SR), len(x) // 4); t = np.linspace(0, np.pi / 2, f); m = xs[(j + 1) % len(xs)] if len(xs) > 1 else x
                m = m / (np.sqrt((m ** 2).mean()) + 1e-9); f = min(f, len(m) // 4); t = np.linspace(0, np.pi / 2, f)
                x = np.concatenate([x[:-f], x[-f:] * np.cos(t) + m[:f] * np.sin(t), m[f:]])
            z += x[:N] * 10 ** (db / 20)
    return finish(z, r, F), warn
def finish(z, r, F=2.):
    z = even(filt(z, r.get('lp'), r.get('hp') or 35)); y = loop(z, r['secs'], F); y = y * 10 ** ((-24 - bedloud(y)) / 20)
    pk = np.abs(y).max(); return np.tanh(y / .8) * .8 if pk > .75 else y
def bedloud(y):
    k = int(SR); return np.median([heard(y[i:i + k]) for i in range(0, max(1, len(y) - k), k)])

# ---- made here: what no recording had ----
R = np.random.default_rng(7)
def pink(n):
    f = np.fft.rfftfreq(n, 1 / SR); X = (R.normal(size=len(f)) + 1j * R.normal(size=len(f))) / np.sqrt(np.maximum(f, 20)); x = np.fft.irfft(X, n); return x / x.std()
def curve(n, pts): return np.interp(np.linspace(0, 1, n), [p[0] for p in pts], [p[1] for p in pts])
def soft(x, s):
    k = max(3, int(s * SR)); w = np.hanning(k); y = np.pad(x, k, 'edge'); L = len(y) + k
    return np.fft.irfft(np.fft.rfft(y, L) * np.fft.rfft(w / w.sum(), L), L)[k + k // 2:][:len(x)]
def space(x, secs, wet, lp=2500, gap=.05):
    n = int(secs * SR); ir = filt(R.normal(size=n), lp, 150) * np.exp(-np.linspace(0, 6.5, n)); ir[:int(.01 * SR)] = 0
    for d, g in [(gap, .5), (gap * 2.3, .35), (gap * 4.1, .22)]: ir[min(n - 1, int(d * SR))] += g * 30
    ir /= np.sqrt((ir ** 2).sum()); L = len(x) + n; y = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L); z = np.zeros(L); z[:len(x)] = x; return z + y * wet
def voice(f0, amps, formants, vib=(5.2, .006), breath=.02, tilt=-9):
    """a throat: harmonics of a moving pitch, coloured by the mouth's resonances"""
    n = len(f0); t = np.arange(n) / SR; jit = soft(R.normal(size=n), .03); jit /= jit.std() + 1e-9
    f = f0 * (1 + vib[1] * np.sin(2 * np.pi * vib[0] * t + 2 * soft(R.normal(size=n), .3) * 30) + .0025 * jit); ph = 2 * np.pi * np.cumsum(f) / SR; x = np.zeros(n)
    for h in range(1, 13):
        fr = f * h; g = 10 ** (tilt * np.log2(h) / 20) * sum(a / (1 + ((fr - c) / b) ** 2) for c, b, a in formants); x += np.where(fr < 9000, g, 0) * np.sin(ph * h + h)
    return (x / (np.abs(x).max() + 1e-9) + breath * filt(pink(n), 3500, 400)) * amps
def howl(base, secs, bend):
    n = int(secs * SR); f = soft(curve(n, [(0, .56), (.07, .78), (.16, 1), (.45, 1.02), (.62, bend), (.85, bend * .93), (1, .6)]), .12) * base
    a = soft(curve(n, [(0, 0), (.05, .35), (.16, .9), (.55, 1), (.8, .75), (.95, .25), (1, 0)]), .1)
    return space(voice(f, a, [(base * 1.05, base * .6, 1), (1050, 260, .45), (2300, 500, .12)], breath=.03), 2.6, .75, 2200, .12)
def hoot(base, long):
    def h(s, g, up=1.): n = int(s * SR); return voice(soft(curve(n, [(0, .93), (.3, up), (1, .94)]), .03) * base, g * soft(curve(n, [(0, 0), (.15, 1), (.7, .85), (1, 0)]), .03), [(base, base * .5, 1)], (6.5, .012), .03, -22)
    gap = lambda s: np.zeros(int(s * SR)); q = lambda s, g: h(s, g, 1.02)
    x = np.concatenate([q(.75, 1), gap(1.5), q(.12, .4), gap(.16), q(.13, .55), gap(.05), h(1.15, 1, 1.05)] if long else [q(.32, .8), gap(.28), q(.2, .9), gap(.12), q(.62, 1)])
    return space(x, 1.8, .6, 1800, .1)
def horn(notes, base):
    out = []
    for r, s in notes:
        n = int(s * SR); f = soft(curve(n, [(0, .9), (.08, 1), (.9, 1), (1, .93)]), .04) * base * r; a = soft(curve(n, [(0, 0), (.1, .8), (.4, 1), (.9, .9), (1, 0)]), .06)
        x = sum(voice(f * d, a, [(330, 200, 1), (750, 260, .8), (1500, 500, .35)], (4.5, .004), .05, -3.2) for d in (1, 1.004, .5)); out += [np.tanh(x * 1.6), np.zeros(int(.12 * SR))]
    return space(np.concatenate(out), 2.4, .5, 1600, .14)
def waves(secs):
    n = int((secs + 3) * SR); z = pink(n) * .1; t = 0.
    while t < secs + 3:
        d = R.uniform(4.5, 7.5); m = int(d * SR); e = soft(curve(m, [(0, 0), (.35, .5), (.45, 1), (.6, .55), (1, 0)]), .25); w = filt(pink(m), 900, 60) * .7 + filt(pink(m), 5000, 900) * np.roll(e, int(.35 * SR)) * .9
        a = int(t * SR); k = min(m, n - a); z[a:a + k] += (w * e)[:k] * R.uniform(.55, 1); t += R.uniform(2.6, 4.6)
    return z
def fall(secs): n = int((secs + 3) * SR); w = soft(R.normal(size=n), .4); w /= w.std(); return filt(pink(n), 2600, 60) * (1 + .12 * w) + filt(pink(n), 7000, 1500) * .5
def made(ix):
    few = lambda s: clips(ix, s)[0]
    return {
        'wolf.howl': [howl(395, 4.2, .88), howl(350, 5.0, .82), howl(440, 3.4, .9), howl(320, 4.6, .94)],
        'owl': [hoot(370, True), hoot(410, False), hoot(345, True)],
        'war.horn': [horn([(1, .8), (1, 2.3)], 110), horn([(1, .55), (1.5, .5), (1, 2.6)], 98)],
        'raid.horn': [horn([(1, .5), (1, .5), (1.335, 1.9)], 147)],
    }
def madebeds(ix):
    crowd = load(find(ix, 'crowd-shout:')[0][0]); crowd = crowd / crowd.std(); n = len(crowd)
    talk = crowd + .8 * np.roll(crowd, n // 3)[::1] + .7 * np.roll(speed(crowd, .93)[:n] if len(speed(crowd, .93)) >= n else np.resize(speed(crowd, .93), n), n // 2)
    tav = filt(talk, 1500, 160); inn = tav.copy()
    for c in clips(ix, ONE + 'dishes_0[1-4]')[0] * 4 + clips(ix, TINY + 'wood-bowl-spoon')[0] * 3:
        a = int(R.uniform(1, n / SR - 3) * SR); c = c / (np.abs(c).max() + 1e-9) * R.uniform(.6, 1.6); inn[a:a + len(c)] += c[:n - a]
    return {'sea': finish(waves(42), dict(secs=42), 3), 'waterfall': finish(fall(20), dict(secs=20), 3), 'market': finish(np.concatenate([tav, tav])[:int(27 * SR)], dict(secs=24, lp=2600), 3), 'tavern': finish(np.concatenate([inn, inn])[:int(27 * SR)], dict(secs=24, lp=4000), 3)}

def write(path, x, q, ch=1, sr=SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), path], input=x.astype(np.float32).tobytes(), check=True)

def song(a):
    key, src, secs = a; out = os.path.join(OUT, 'music', key + '.ogg'); os.makedirs(os.path.dirname(out), exist_ok=True)
    x = load(src, secs=secs or 900, ch=2)
    # level by the middle of what is heard, so quiet and loud pieces sit together
    k = SR; h = [heard(x[i:i + k].mean(1)) for i in range(0, len(x) - k, k)]; g = 10 ** ((-19 - np.percentile(h, 75)) / 20); x = x * g; pk = np.abs(x).max()
    if pk > .92: x = np.tanh(x / .92) * .92
    a = int(.05 * SR); x[:a] *= np.linspace(0, 1, a)[:, None]
    if secs: f = int(4 * SR); x[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    write(out, x, 1.5, 2); return key, round(len(x) / SR, 1)

def work(a):
    packs, kind, key = a; ix = index(packs) if not CACHE.get('ix') else CACHE['ix']; CACHE['ix'] = ix
    if kind == 'sfx': return kind, key, *effect(ix, key, SFX[key])
    if kind == 'bed': y, w = bed(ix, key, BEDS[key]); return kind, key, [y], w

if __name__ == '__main__':
    packs, music, *only = sys.argv[1:]; want = lambda k: not only or k.split('.')[0] in only or k in only
    ix = index(packs); bankfile = os.path.join(ROOT, 'src/audio/bank.json'); bank = json.load(open(bankfile)) if os.path.exists(bankfile) and only else dict(sfx={}, beds={}, music={})
    if music == '-' and not only and os.path.exists(bankfile): bank['music'] = json.load(open(bankfile))['music']
    jobs = [(packs, 'sfx', k) for k in SFX if want(k)] + [(packs, 'bed', k) for k in BEDS if want(k) or 'beds' in only]; done = []
    with cf.ProcessPoolExecutor(4) as ex:
        done = list(ex.map(work, jobs, chunksize=4))
        if music != '-' and (not only or 'music' in only):
            have = [(k, os.path.join(music, t + '.mp3'), s) for k, (t, s) in MUSIC.items()]
            for k, s in ex.map(song, [h for h in have if os.path.exists(h[1])]): bank['music'][k] = s
            for k, p, _ in have:
                if not os.path.exists(p): print('no music file for', k)
    done += [('sfx', k, [norm(shape(y, None, .05)) for y in v], []) for k, v in made(ix).items() if want(k)]
    if not only or 'beds' in only: done += [('bed', k, [v], []) for k, v in madebeds(ix).items()]
    for kind, key, xs, warn in done:
        for w in warn: print('!', w)
        if kind == 'sfx':
            g, _, n = key.partition('.'); name = f"{g}/{n or g}"
            for i in range(len(xs), 20):  # (takes an earlier build had and this one does not)
                old = os.path.join(OUT, 'sfx', f'{name}-{i + 1}.ogg')
                if os.path.exists(old): os.remove(old)
            for i, x in enumerate(xs): write(os.path.join(OUT, 'sfx', f'{name}-{i + 1}.ogg'), x, 2)
            bank['sfx'][key] = [round(len(x) / SR, 2) for x in xs]
        else: write(os.path.join(OUT, 'beds', key + '.ogg'), xs[0], 1); bank['beds'][key] = round(len(xs[0]) / SR, 2)
    json.dump({k: dict(sorted(v.items())) for k, v in bank.items()}, open(bankfile, 'w'), separators=(',', ':')); print({k: len(v) for k, v in bank.items()}, 'clips', sum(len(v) for v in bank['sfx'].values()))
