# HUNCH intro (10 s): original anime-pop track + pop sounds, synthesised from scratch.
# No samples, nothing downloaded, so it is ours to use anywhere (royalty free by construction).
# 150 BPM, so one beat = 12 video frames at 30 fps. "Royal road" chords (IV-V-iii-vi), the classic anime-opening move.
# Timeline in beats: 0-2 riser | 2-14 groove (girls + flying letters) | 12-14 build | 14 SLAM (logo) | 14-22 chorus | 22 final chord.
import os, wave
import numpy as np
from scipy.signal import butter, lfilter

SR = 44100
BPM = 150
B = 60 / BPM                     # seconds per beat
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "public", "intro")
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(11)

def save(name, x, peak=0.89):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1: x = np.stack([x, x], 1)
    x = x / (np.abs(x).max() or 1) * peak
    with wave.open(os.path.join(out, name), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())

def lp(x, fc, o=2): b, a = butter(o, min(fc, SR / 2 - 100) / (SR / 2)); return lfilter(b, a, x)
def hp(x, fc, o=2): b, a = butter(o, fc / (SR / 2), "high"); return lfilter(b, a, x)
def bp(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], "band"); return lfilter(b, a, x)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def adsr(n, a=.005, d=.1, s=.6, r=.08):
    t = np.arange(n) / SR; L = n / SR
    e = np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = np.clip((L - t) / r, 0, 1)
    return e * rel
def saw(f, n, ph=0.0):
    t = np.arange(n) / SR
    return 2 * ((t * f + ph) % 1) - 1
def sq(f, n, duty=.5):
    t = np.arange(n) / SR
    return np.where((t * f) % 1 < duty, 1.0, -1.0)

TOTAL = 11.6
N = int(TOTAL * SR)
L = np.zeros(N); R = np.zeros(N)       # stereo bus
duck = np.ones(N)                       # sidechain from the kick

def put(x, t, gl=1.0, gr=None):
    gr = gl if gr is None else gr
    i = int(t * SR)
    if i >= N: return
    x = x[: N - i]
    L[i:i + len(x)] += x * gl; R[i:i + len(x)] += x * gr

pads = np.zeros(N); bass = np.zeros(N)  # buses that get ducked

def putbus(bus, x, t):
    i = int(t * SR)
    if i >= N: return
    x = x[: N - i]; bus[i:i + len(x)] += x

# ---------- drums ----------
def kick():
    n = int(SR * .4); t = np.arange(n) / SR
    f = 46 + 140 * np.exp(-t * 32)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .2)
    x[:60] += np.linspace(1, 0, 60) * .6
    return np.tanh(x * 1.6)
def clap():
    n = int(SR * .3); x = np.zeros(n)
    for d in (0, .009, .019):
        k = int(d * SR); e = np.exp(-np.arange(n - k) / SR / .05)
        x[k:] += rng.standard_normal(n - k) * e
    return bp(x, 900, 5000) * 1.4
def hat(open_=False):
    n = int(SR * (.18 if open_ else .05)); x = hp(rng.standard_normal(n), 7000)
    return x * np.exp(-np.arange(n) / SR / (.06 if open_ else .015))
def snare():
    n = int(SR * .2); t = np.arange(n) / SR
    return (hp(rng.standard_normal(n), 1500) * .8 + np.sin(2 * np.pi * 190 * t) * .5) * np.exp(-t / .07)
def crash():
    n = int(SR * 2.2); x = hp(rng.standard_normal(n), 4000)
    return x * np.exp(-np.arange(n) / SR / .7)
def boom():
    n = int(SR * 1.6); t = np.arange(n) / SR
    f = 30 + 90 * np.exp(-t * 6)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .55)
    x += lp(rng.standard_normal(n), 900) * np.exp(-t / .12) * .7
    return np.tanh(x * 1.8)

def kick_at(t, g=1.0):
    put(kick() * g, t)
    i = int(t * SR); n = int(SR * .22)
    if i < N:
        n = min(n, N - i)
        duck[i:i + n] = np.minimum(duck[i:i + n], 1 - .75 * np.exp(-np.arange(n) / SR / .07))

beat = lambda b: b * B

# ---------- chords: 2 beats each ----------
FMAJ7, G, EM7, AM7 = [53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 62], [57, 60, 64, 67]
CADD9 = [48, 55, 60, 64, 67, 74]
prog = [(2, FMAJ7, 41), (4, G, 43), (6, EM7, 40), (8, AM7, 45), (10, FMAJ7, 41), (12, G, 43),
        (14, FMAJ7, 41), (16, G, 43), (18, EM7, 40), (20, AM7, 45)]

def supersaw(m, dur, bright=3500):
    n = int(dur * SR); x = np.zeros(n)
    for k, c in enumerate((-14, -7, 0, 7, 14)):
        x += saw(mtof(m) * 2 ** (c / 1200), n, ph=k * .21)
    return lp(x / 5, bright) * adsr(n, .01, .3, .7, .1)

def stab(m, dur=B * .35):
    n = int(dur * SR); x = saw(mtof(m), n) + saw(mtof(m) * 1.004, n)
    return lp(x, 4200) * adsr(n, .002, .06, .3, .04)

def pluck(m, dur=B * .3):
    n = int(dur * SR); t = np.arange(n) / SR
    return lp(saw(mtof(m), n), 6000) * np.exp(-t / .08)

def lead(m, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    vib = 1 + .006 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - .08) / .1, 0, 1)
    f = mtof(m) * vib; ph = np.cumsum(f) / SR
    x = np.where(ph % 1 < .5, 1.0, -1.0) * .55 + (2 * (ph * 1.003 % 1) - 1) * .45
    return lp(x, 5200) * adsr(n, .006, .12, .75, .05)

for b0, ch, root in prog:
    t0 = beat(b0); chorus = b0 >= 14
    # bass: pumping eighth notes, octave jump on the "and"
    for k in range(4):
        m = root + (12 if k % 2 else 0)
        n = int(B * .45 * SR); x = lp(saw(mtof(m), n), 900 if not chorus else 1300) * adsr(n, .003, .08, .6, .03)
        putbus(bass, x * .55, t0 + k * B / 2)
    if chorus:   # wide supersaw pad holding the chord
        for m in ch: putbus(pads, supersaw(m + 12, 2 * B) * .22, t0)
        # 16th-note pluck arp over two octaves
        arp = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[3] + 24, ch[2] + 24, ch[1] + 24, ch[0] + 36, ch[2] + 24]
        for k, m in enumerate(arp):
            put(pluck(m) * .16, t0 + k * B / 4, .7, 1.0)
    else:        # offbeat chord stabs (eurobeat bounce)
        for k in range(4):
            for m in ch: putbus(pads, stab(m + 12) * .13, t0 + k * B / 2 + B / 4)

# lead melody, eighth notes (4 per chord)
MEL = {2: [76, 74, 72, 69], 4: [74, 76, 79, 76], 6: [79, 76, 74, 71], 8: [72, 74, 76, 76],
       10: [77, 76, 74, 72], 12: [74, 76, 79, 81],
       14: [81, 79, 76, 77], 16: [79, 81, 83, 86], 18: [83, 79, 76, 79], 20: [81, 84, 81, 76]}
for b0, notes in MEL.items():
    gain = .24 if b0 >= 14 else .17
    for k, m in enumerate(notes):
        hold = 2 if (b0 == 8 and k == 3) else 1           # small held note to breathe
        if b0 == 8 and k == 2: hold = 2
        if b0 == 8 and k == 3: continue
        x = lead(m, B / 2 * hold * .92)
        put(x * gain, beat(b0) + k * B / 2, 1.0, .8)
        if b0 >= 14: put(lead(m - 12, B / 2 * .92) * gain * .5, beat(b0) + k * B / 2, .8, 1.0)

# drums
for b in range(2, 22):
    if not (13 <= b < 14):                     # drop the kick for one beat before the slam
        kick_at(beat(b))
    if b % 2 == 1 and b < 12: put(clap() * .5, beat(b))
    if b >= 14 and b % 2 == 1: put(clap() * .55, beat(b))
    put(hat(open_=True) * .12, beat(b) + B / 2, .8, 1)
    for s in range(4):
        if s != 2: put(hat() * .07, beat(b) + s * B / 4, 1, .7)
# snare build 12-14 (16ths, rising)
for k in range(8 * 2):
    put(snare() * (.12 + .3 * k / 16), beat(12) + k * B / 8)
# intro riser 0-2: filtered noise sweep + upward whistle + snare roll
n = int(beat(2) * SR); t = np.arange(n) / SR; x = rng.standard_normal(n)
sweep = np.zeros(n)
for i in range(0, n, 2048):
    c = 400 + 7000 * (i / n) ** 2
    seg = x[i:i + 2048]; sweep[i:i + len(seg)] = bp(seg, c * .7, min(c * 1.4, 18000))
whistle = np.sin(2 * np.pi * np.cumsum(300 + 1500 * (t / t[-1]) ** 2) / SR) * .25
put((sweep * .35 + whistle) * (t / t[-1]) ** 1.5, 0)
for k in range(16): put(snare() * (.05 + .25 * k / 16), k * beat(2) / 16)
# build riser 12-14
n = int(2 * B * SR); t = np.arange(n) / SR
put(hp(rng.standard_normal(n), 2000) * (t / t[-1]) ** 2 * .3, beat(12))
put(np.sin(2 * np.pi * np.cumsum(200 + 1800 * (t / t[-1]) ** 2) / SR) * (t / t[-1]) * .18, beat(12))

# hits
put(crash() * .35, beat(2)); kick_at(beat(2), 1.1)
put(crash() * .45, beat(14)); put(boom() * .9, beat(14)); kick_at(beat(14), 1.2)
put(crash() * .4, beat(22)); put(boom() * .8, beat(22)); kick_at(beat(22), 1.2)
# final chord: C add9 ringing out + a sparkle run
for m in CADD9: putbus(pads, supersaw(m + 12, 3.2, 5000) * .2 * np.exp(-np.arange(int(3.2 * SR)) / SR / 1.4), beat(22))
putbus(bass, lp(saw(mtof(36), int(2.5 * SR)), 700) * np.exp(-np.arange(int(2.5 * SR)) / SR / .9) * .5, beat(22))
for k, m in enumerate([84, 88, 91, 96, 100]):
    put(pluck(m, .5) * .14, beat(22) + .08 + k * .07, 1 - k * .15, .4 + k * .15)

# mix buses with the sidechain pump
pads *= duck; bass *= duck
L += pads * 1.0 + bass; R += pads * 1.0 + bass

# small stereo reverb (comb + allpass-ish feedback delays)
def verb(x, delays, fb=.45):
    y = np.zeros_like(x)
    for d in delays:
        k = int(d * SR); b = np.zeros(k + 1); b[0] = 1; a = np.zeros(k + 1); a[0] = 1; a[k] = -fb
        y += lfilter(b, a, x)
    return lp(y / len(delays), 6000)
wl, wr = verb(L, [.0297, .0371, .0411, .0437]), verb(R, [.0311, .0353, .0423, .0451])
L = L + wl * .18; R = R + wr * .18

mix = np.stack([L, R], 1)
mix = hp(mix.T, 28).T
fade = np.ones(N); fs = int(10.4 * SR); fade[fs:] = np.linspace(1, 0, N - fs) ** 2
mix *= fade[:, None]
mix = np.tanh(mix / np.abs(mix).max() * 1.6) / np.tanh(1.6)
save("music.wav", mix)

# ---------- pops: one per flying letter, rising pitch ----------
def pop(f0, f1, dur=.09):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (1 - np.exp(-t / .012))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .03)
    x[:40] += np.linspace(.8, 0, 40)
    return x
for i, base in enumerate([523, 587, 659, 784, 880]):          # C D E G A (pentatonic climb)
    save(f"pop{i + 1}.wav", pop(base * .6, base * 1.7))
# bloop for a girl popping in
n = int(.35 * SR); t = np.arange(n) / SR
f = 220 + 700 * (1 - np.exp(-t / .05))
x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .12) + np.sin(2 * np.pi * np.cumsum(f * 2) / SR) * np.exp(-t / .05) * .3
save("bloop.wav", x)
# VS clash: boom + bright noise burst
n = int(1.0 * SR); t = np.arange(n) / SR
x = boom()[:n] + hp(rng.standard_normal(n), 3000) * np.exp(-t / .08) * .6
save("clash.wav", x)
print("ok", out)
