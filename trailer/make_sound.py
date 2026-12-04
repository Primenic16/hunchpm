# Music bed + sound effects for the trailer, synthesised from scratch (no samples, nothing downloaded).
# Upbeat 120 BPM pop loop: four-on-the-floor kick, claps, offbeat hats, a bouncy bass and a bright chord stab.
import os, json, wave
import numpy as np

SR = 44100
here = os.path.dirname(os.path.abspath(__file__))
pub = os.path.join(here, "public")
os.makedirs(os.path.join(pub, "sfx"), exist_ok=True)
rng = np.random.default_rng(7)

def save(path, x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1: x = np.stack([x, x], 1)
    peak = np.abs(x).max() or 1
    x = x / peak * 0.89                       # about -1 dBFS peak
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())

def env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)

def kick(n=int(SR * .35)):
    t = np.arange(n) / SR
    f = 50 + 110 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .002, .16)

def clap(n=int(SR * .25)):
    x = rng.standard_normal(n) * env(n, .001, .06)
    # three quick hits = handclap
    for d in (0.008, 0.017):
        k = int(d * SR); x[k:] += rng.standard_normal(n - k) * env(n - k, .001, .05) * .7
    return np.convolve(x, np.ones(6) / 6, "same") - np.convolve(x, np.ones(60) / 60, "same")

def hat(n=int(SR * .06)):
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(4) / 4, "same")
    return x * env(n, .0005, .018)

def note(freq, n, kind="saw", a=.005, d=.25):
    t = np.arange(n) / SR
    if kind == "saw":
        x = sum(np.sin(2 * np.pi * freq * k * t) / k for k in range(1, 9))
    else:
        x = np.sin(2 * np.pi * freq * t) + .3 * np.sin(4 * np.pi * freq * t)
    return x * env(n, a, d)

def hz(m): return 440 * 2 ** ((m - 69) / 12)

def music(seconds):
    bpm = 120; beat = 60 / bpm; bar = beat * 4
    n = int(seconds * SR) + SR
    L = np.zeros(n); R = np.zeros(n)
    prog = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]]   # Am7 Fmaj7 Cmaj7 G7: bright, a little cheeky
    bass = [45, 41, 36, 43]
    bars = int(seconds / bar) + 1
    def add(x, at, pan=0.0, g=1.0):
        i = int(at * SR)
        if i >= n: return                                              # note starts past the end
        j = min(n, i + len(x)); x = x[: j - i] * g
        L[i:j] += x * (1 - max(0, pan)); R[i:j] += x * (1 + min(0, pan))
    for b in range(bars):
        t0 = b * bar; ch = prog[b % 4]
        intro = b < 1
        for k in range(4):
            if not intro: add(kick(), t0 + k * beat, 0, 1.0)
            add(hat(), t0 + k * beat + beat / 2, .3, .35)
            if k in (1, 3) and not intro: add(clap(), t0 + k * beat, -.1, .55)
        for s in (0, 1.5, 2.5, 3.5):                                   # syncopated bass
            add(note(hz(bass[b % 4]), int(SR * .3), "sine", .004, .18), t0 + s * beat, 0, .55)
        for s in (0, 0.75, 2, 2.75):                                   # chord stabs, spread wide
            for i, m in enumerate(ch):
                add(note(hz(m + 12), int(SR * .22), "saw", .004, .09), t0 + s * beat, (-.5, .5, -.25, .25)[i], .09)
        if b % 2 == 1:                                                  # little sparkle run every other bar
            for i, m in enumerate([76, 79, 81, 84]):
                add(note(hz(m), int(SR * .2), "sine", .002, .1), t0 + 3 * beat + i * beat / 4, (.6, -.6)[i % 2], .12)
    x = np.stack([L, R], 1)[: int(seconds * SR)]
    return np.tanh(x * 1.4) / 1.4

def whoosh(n=int(SR * .45)):
    x = rng.standard_normal(n)
    t = np.arange(n) / n
    out = np.zeros(n); w = 0.02
    cut = 0.02 + 0.25 * np.sin(np.pi * t)                              # filter opens then closes
    for i in range(n):
        w += cut[i] * (x[i] - w); out[i] = w
    return out * np.sin(np.pi * t) ** 2

def pop(n=int(SR * .18)):
    t = np.arange(n) / SR
    f = 380 + 900 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .001, .05)

def stamp(n=int(SR * .5)):
    return kick(n) * 1.2 + clap(n) * .6 + rng.standard_normal(n) * env(n, .001, .02) * .3

def chime(n=int(SR * .9)):
    x = np.zeros(n)
    for i, m in enumerate([72, 76, 79, 84]):
        k = int(i * .07 * SR); x[k:] += note(hz(m), n - k, "sine", .002, .35)
    return x

timing_path = os.path.join(here, "src", "timing.json")
tm = json.load(open(timing_path))
fps = tm["fps"]
save(os.path.join(pub, "music.wav"), music(tm["total"] / fps + 1))
for name, fn in {"whoosh": whoosh, "pop": pop, "stamp": stamp, "chime": chime}.items():
    save(os.path.join(pub, "sfx", name + ".wav"), fn())

# cue list: whoosh on every scene change, pop when each girl first appears, stamp on SETTLED, chime on the end card
L = {l["id"]: l for l in tm["lines"]}
sfx = [{"at": 0, "file": "pop", "vol": .5}]
for s in tm["scenes"][1:]: sfx.append({"at": max(0, s["from"] - 6), "file": "whoosh", "vol": .55})
sfx += [{"at": L["t01"]["start"] - 6, "file": "pop", "vol": .45}, {"at": L["t02"]["start"] - 6, "file": "pop", "vol": .45},
        {"at": L["t06"]["start"] + 4, "file": "stamp", "vol": .6}, {"at": L["t08"]["start"] + 6, "file": "whoosh", "vol": .5},
        {"at": L["t10"]["start"] + L["t10"]["dur"] + 10, "file": "chime", "vol": .55}]
tm["music"] = True; tm["sfx"] = sfx
json.dump(tm, open(timing_path, "w"), indent=1)
print("music s", round(tm["total"] / fps, 1), "sfx cues", len(sfx))
