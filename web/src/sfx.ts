// Tiny procedural sound engine: no audio files, all Web Audio.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = (() => { try { return localStorage.getItem("hunch-muted") === "1"; } catch { return false; } })();

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = "square", vol = 0.5, slideTo?: number, delay = 0) {
  if (muted) return;
  const c = ac();
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.3, hp = 1200, delay = 0) {
  if (muted) return;
  const c = ac();
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master!);
  src.start(t);
}

export const sfx = {
  click: () => { tone(880, 0.05, "square", 0.25, 660); noise(0.02, 0.15, 3000); },
  hover: () => tone(1320, 0.025, "sine", 0.08),
  pick: (yes: boolean) => { try { window.dispatchEvent(new CustomEvent("hunch:pick", { detail: { yes } })); } catch {} tone(yes ? 523 : 392, 0.08, "square", 0.3); tone(yes ? 784 : 587, 0.12, "square", 0.25, undefined, 0.07); },
  chip: () => { tone(1568, 0.04, "triangle", 0.3); tone(2093, 0.06, "triangle", 0.2, undefined, 0.03); },
  whoosh: () => noise(0.25, 0.25, 600),
  charge: () => tone(220, 0.5, "sawtooth", 0.15, 880),
  stamp: () => { tone(110, 0.18, "square", 0.5, 55); noise(0.12, 0.5, 200); },
  coin: () => { tone(988, 0.08, "square", 0.3); tone(1319, 0.25, "square", 0.3, undefined, 0.08); },
  levelUp: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, "square", 0.3, undefined, i * 0.09)),
  error: () => { tone(196, 0.15, "sawtooth", 0.3); tone(147, 0.25, "sawtooth", 0.3, undefined, 0.12); },
  tick: () => tone(2400, 0.015, "square", 0.06),
  isMuted: () => muted,
  setMuted: (m: boolean) => { muted = m; try { localStorage.setItem("hunch-muted", m ? "1" : "0"); } catch {} },
};
