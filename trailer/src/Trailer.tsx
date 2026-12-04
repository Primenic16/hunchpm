// HUNCH trailer: Haiko (YES) and Iiena (NO) explain the app in ~45 s. Timeline comes from timing.json
// (built from the real voice lengths by make_timing.py), so every move lands on the words.
import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import timing from "./timing.json";

const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["500", "700", "800"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700", "800"] });

const C = { ink: "#150b22", grape: "#2b1844", frame: "#c6a4ff", yes: "#7cf5c9", no: "#ff5ea8", lemon: "#fff36b", bar: "#fff4fb" };
type Line = (typeof timing.lines)[number];
const LINES = timing.lines as Line[];
const line = (id: string) => LINES.find((l) => l.id === id)!;
const sceneWin = (n: number) => timing.scenes.find((s) => s.scene === n)!;
const img = (n: string) => staticFile(`img/${n}.webp`);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The line being spoken at frame f (or null between lines). */
const speaking = (f: number) => LINES.find((l) => f >= l.start && f < l.start + l.dur) ?? null;

// which face each girl wears during each line
const FACES: Record<string, { haiko: string; iiena: string }> = {
  t01: { haiko: "haiko-01-cheer", iiena: "iiena-01-smirk" },
  t02: { haiko: "haiko-01-cheer", iiena: "iiena-02-tongue-wink" },
  t03: { haiko: "haiko-03-point-wink", iiena: "iiena-21-thinking" },
  t04: { haiko: "haiko-03-point-wink", iiena: "iiena-04-arms-crossed" },
  h01: { haiko: "haiko-03-point-wink", iiena: "iiena-21-thinking" },
  h02: { haiko: "haiko-02-thumbs-up", iiena: "iiena-09-point-laugh" },
  t05: { haiko: "haiko-21-determined", iiena: "iiena-08-shrug-told-you" },
  t06: { haiko: "haiko-21-determined", iiena: "iiena-09-point-laugh" },
  t07: { haiko: "haiko-17-ticket", iiena: "iiena-18-ticket" },
  t08: { haiko: "haiko-07-jump", iiena: "iiena-18-ticket" },
};
/** Face for a girl at frame f: the latest line of the scene that has started (else the scene's first line). */
const faceAt = (who: "haiko" | "iiena", f: number, scene: number) => {
  const ls = LINES.filter((l) => l.scene === scene);
  const cur = [...ls].reverse().find((l) => f >= l.start) ?? ls[0];
  return FACES[cur.id]?.[who];
};

// ---------- pieces ----------
const LEAN = Math.tan((9 * Math.PI) / 180);
const pts = (p: number[][]) => p.map(([x, y]) => `${(x - (y - 60) * LEAN).toFixed(1)},${y}`).join(" ");
const Logo: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 120 120">
    <rect x="5" y="5" width="110" height="110" rx="30" fill={C.ink} stroke={C.frame} strokeWidth="6" />
    <g strokeLinejoin="round" strokeWidth="5">
      <polygon points={pts([[40, 53], [80, 53], [80, 67], [40, 67]])} fill={C.bar} stroke={C.bar} />
      <polygon points={pts([[26, 96], [26, 47], [15, 47], [34, 18], [53, 47], [42, 47], [42, 96]])} fill={C.yes} stroke={C.yes} />
      <polygon points={pts([[78, 24], [78, 73], [67, 73], [86, 102], [105, 73], [94, 73], [94, 24]])} fill={C.no} stroke={C.no} />
    </g>
  </svg>
);

const Word: React.FC<{ px: number; color?: string }> = ({ px, color = C.bar }) => (
  <div style={{ position: "relative", display: "inline-block" }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: px, color, transform: "skewX(-10deg)", letterSpacing: -px * 0.02, lineHeight: 1 }}>HUNCH</div>
    <div style={{ position: "absolute", left: px * 0.06, right: -px * 0.05, bottom: -px * 0.1, height: px * 0.11, background: C.frame, borderRadius: 99, transform: "skewX(-10deg) rotate(-2deg)" }} />
    <div style={{ position: "absolute", right: -px * 0.22, top: -px * 0.08, fontSize: px * 0.32, color: C.lemon }}>✦</div>
  </div>
);

const Backdrop: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `repeating-linear-gradient(-35deg, ${C.grape} 0 46px, ${C.ink} 46px 92px)`, opacity: 0.55, transform: `translateX(${(f * 1.6) % 112}px) scale(1.2)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, rgba(198,164,255,.22), transparent 62%)` }} />
    </AbsoluteFill>
  );
};

// Rule: when both are on screen they face each other (Haiko left facing right, Iiena right facing left).
// These redrawn Iiena stickers face right, so they get mirrored on her side.
const MIRROR = new Set(["iiena-02-tongue-wink", "iiena-21-thinking", "iiena-04-arms-crossed", "iiena-18-ticket", "iiena-01-smirk"]);

/** A sticker girl in a bottom corner: springs in, bobs and brightens while she talks. */
const Girl: React.FC<{ who: "haiko" | "iiena"; src: string; enter: number; height?: number }> = ({ who, src, enter, height = 600 }) => {
  const flip = MIRROR.has(src);
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sp = spring({ frame: f - enter, fps, config: { damping: 11, stiffness: 120 } });
  const cur = speaking(f);
  const talking = cur?.speaker === who;
  const bob = talking ? 1 + Math.sin(f * 0.55) * 0.012 : 1;
  const left = who === "haiko";
  const lean = talking ? (left ? 2 : -2) : 0;
  return (
    <div style={{
      position: "absolute", bottom: -20, [left ? "left" : "right"]: 40, height,
      transform: `translateY(${(1 - sp) * 700}px) scale(${(talking ? 1.04 : 0.95) * bob}) rotate(${lean}deg)`,
      transformOrigin: left ? "bottom left" : "bottom right",
      filter: `brightness(${talking ? 1 : 0.72}) drop-shadow(0 14px 30px rgba(0,0,0,.5))`,
      transition: "none",
    }}>
      <Img src={flip ? staticFile(`img/left/${src}.webp`) : img(src)} style={{ height: "100%" }} />
    </div>
  );
};

/** Big caption bar with the speaker's name; words reveal as she says them. */
const Caption: React.FC = () => {
  const f = useCurrentFrame();
  const l = speaking(f);
  if (!l) return null;
  const words = l.text.split(" ");
  const shown = Math.ceil(interpolate(f - l.start, [0, l.dur * 0.8], [1, words.length], clamp));
  const col = l.speaker === "haiko" ? C.yes : C.no;
  const pop = interpolate(f - l.start, [0, 6], [0.9, 1], clamp);
  return (
    <div style={{ position: "absolute", bottom: 48, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
      <div style={{ transform: `scale(${pop})`, maxWidth: 1060, background: "rgba(21,11,34,.92)", border: `4px solid ${col}`, borderRadius: 28, padding: "18px 34px", display: "flex", gap: 20, alignItems: "center", boxShadow: "0 12px 40px rgba(0,0,0,.45)" }}>
        <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 26, color: C.ink, background: col, borderRadius: 12, padding: "6px 14px", whiteSpace: "nowrap" }}>{l.speaker === "haiko" ? "HAIKO" : "IIENA"}</span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 44, color: C.bar, lineHeight: 1.15 }}>
          {words.map((w, i) => <span key={i} style={{ opacity: i < shown ? 1 : 0.18 }}>{w} </span>)}
        </span>
      </div>
    </div>
  );
};

const Chip: React.FC<{ children: React.ReactNode; bg?: string; fg?: string }> = ({ children, bg = C.grape, fg = C.bar }) => (
  <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 24, background: bg, color: fg, borderRadius: 12, padding: "8px 16px", letterSpacing: 1 }}>{children}</span>
);

const Card: React.FC<{ children: React.ReactNode; width: number; style?: React.CSSProperties }> = ({ children, width, style }) => (
  <div style={{ width, background: C.ink, border: `6px solid ${C.frame}`, borderRadius: 40, padding: 44, boxShadow: "0 30px 80px rgba(0,0,0,.55)", ...style }}>{children}</div>
);

const PickBtn: React.FC<{ side: "yes" | "no"; label: string; glow: number }> = ({ side, label, glow }) => {
  const col = side === "yes" ? C.yes : C.no;
  return (
    <div style={{ flex: 1, background: col, color: C.ink, fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, textAlign: "center", padding: "26px 0", borderRadius: 26,
      boxShadow: `0 10px 0 rgba(0,0,0,.35), 0 0 ${glow * 60}px ${glow * 18}px ${col}`, transform: `scale(${1 + glow * 0.07}) translateY(${-glow * 6}px)` }}>{label}</div>
  );
};

// ---------- scenes (frames are absolute: each scene reads the global frame) ----------
const S1: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spring({ frame: f, fps, config: { damping: 9, stiffness: 140 } });
  const b = spring({ frame: f - 8, fps, config: { damping: 14 } });
  const shrink = interpolate(f, [line("t01").start - 10, line("t01").start + 10], [1, 0.78], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 44, transform: `scale(${shrink}) translateY(${(1 - shrink) * -500}px)` }}>
        <div style={{ transform: `scale(${a}) rotate(${(1 - a) * -40}deg)` }}><Logo size={250} /></div>
        <div style={{ opacity: b, transform: `translateX(${(1 - b) * 80}px)` }}><Word px={230} /></div>
      </div>
      <div style={{ position: "absolute", top: 600, fontFamily: DISPLAY, fontWeight: 700, fontSize: 52, color: C.frame, opacity: interpolate(f, [16, 28], [0, 1], clamp) * interpolate(f, [line("t01").start - 10, line("t01").start], [1, 0], clamp) }}>
        Know what you're betting on
      </div>
      <Girl who="haiko" src={faceAt("haiko", f, 1)} enter={line("t01").start - 6} />
      <Girl who="iiena" src={faceAt("iiena", f, 1)} enter={line("t02").start - 6} />
    </AbsoluteFill>
  );
};

const S2: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const w = sceneWin(2);
  const drop = spring({ frame: f - w.from - 4, fps, config: { damping: 12 } });
  const t4 = line("t04");
  const yesGlow = interpolate(f, [t4.start, t4.start + 8, t4.start + t4.dur * 0.42, t4.start + t4.dur * 0.5], [0, 1, 1, 0], clamp);
  const noGlow = interpolate(f, [t4.start + t4.dur * 0.45, t4.start + t4.dur * 0.55, t4.start + t4.dur, t4.start + t4.dur + 10], [0, 1, 1, 0.3], clamp);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 110 }}>
      <div style={{ transform: `translateY(${(1 - drop) * -900}px) rotate(${(1 - drop) * 6}deg)` }}>
        <Card width={980}>
          <div style={{ display: "flex", gap: 12, marginBottom: 26 }}><Chip>NBA</Chip><Chip bg={C.no} fg={C.ink}>● LIVE</Chip></div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 76, color: C.bar, lineHeight: 1.05, marginBottom: 40 }}>Will the Pistons beat the Celtics?</div>
          <div style={{ display: "flex", gap: 26 }}>
            <PickBtn side="yes" label="YES 54%" glow={yesGlow} />
            <PickBtn side="no" label="NO 46%" glow={noGlow} />
          </div>
        </Card>
      </div>
      <Girl who="haiko" src={faceAt("haiko", f, 2)} enter={w.from} height={560} />
      <Girl who="iiena" src={faceAt("iiena", f, 2)} enter={w.from + 4} height={560} />
    </AbsoluteFill>
  );
};

const S3: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const w = sceneWin(3);
  const t5 = line("t05"), t6 = line("t06");
  const inn = spring({ frame: f - w.from - 2, fps, config: { damping: 13 } });
  const pct = interpolate(f, [t5.start, t5.start + t5.dur * 0.35, t5.start + t5.dur * 0.7, t6.start], [54, 61, 57, 58], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const bets = [
    { at: t5.start + 10, txt: "+$40 YES", col: C.yes, x: 150 },
    { at: t5.start + t5.dur * 0.45, txt: "+$25 NO", col: C.no, x: 640 },
    { at: t5.start + t5.dur * 0.7, txt: "+$12 YES", col: C.yes, x: 380 },
  ];
  const stamp = spring({ frame: f - t6.start - 4, fps, config: { damping: 8, stiffness: 200 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 130 }}>
      <div style={{ transform: `scale(${0.6 + inn * 0.4})`, opacity: inn, position: "relative" }}>
        <Card width={1000}>
          <div style={{ display: "flex", gap: 12, marginBottom: 30 }}><Chip bg={C.frame} fg={C.ink}>◎ SOLANA</Chip><Chip>REAL ON-CHAIN ODDS</Chip></div>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontWeight: 800, fontSize: 40, color: C.bar, marginBottom: 16 }}>
            <span style={{ color: C.yes }}>PISTONS {pct.toFixed(0)}%</span><span style={{ color: C.no }}>CELTICS {(100 - pct).toFixed(0)}%</span>
          </div>
          <div style={{ height: 70, borderRadius: 20, background: C.no, border: `5px solid ${C.bar}`, overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(${C.yes}, #4fd6a8)`, borderRight: `5px solid ${C.bar}` }} />
          </div>
          <div style={{ height: 90, position: "relative" }}>
            {bets.map((b, i) => {
              const k = interpolate(f - b.at, [0, 8, 30, 40], [0, 1, 1, 0], clamp);
              return <div key={i} style={{ position: "absolute", left: b.x, top: 20 - (f - b.at) * 0.6, opacity: k, fontFamily: MONO, fontWeight: 800, fontSize: 34, color: b.col }}>{b.txt}</div>;
            })}
          </div>
        </Card>
        {f >= t6.start && (
          <div style={{ position: "absolute", right: -60, top: -40, transform: `scale(${3 - stamp * 2}) rotate(-10deg)`, opacity: Math.min(1, stamp * 1.5),
            border: `8px solid ${C.lemon}`, color: C.lemon, background: "rgba(21,11,34,.85)", borderRadius: 24, padding: "14px 30px", fontFamily: DISPLAY, fontWeight: 800, fontSize: 64 }}>
            🤖 SETTLED ✓
          </div>
        )}
      </div>
      <Girl who="haiko" src={faceAt("haiko", f, 3)} enter={w.from} height={560} />
      <Girl who="iiena" src={faceAt("iiena", f, 3)} enter={w.from + 4} height={560} />
    </AbsoluteFill>
  );
};

const S4: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const w = sceneWin(4);
  const t7 = line("t07"), t8 = line("t08");
  const legs = [
    { q: "Pistons beat the Celtics", side: "YES", p: "54%", col: C.yes },
    { q: "Bitcoin above $120k", side: "NO", p: "39%", col: C.no },
    { q: "T1 win Worlds", side: "YES", p: "62%", col: C.yes },
  ];
  const merge = spring({ frame: f - (t7.start + t7.dur - 6), fps, config: { damping: 14 } });
  const slip = spring({ frame: f - t8.start - 6, fps, config: { damping: 13, stiffness: 90 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 120 }}>
      <div style={{ position: "relative", width: 900, height: 600, transform: `translateX(${-slip * 470}px) translateY(${slip * 40}px) scale(${1 - slip * 0.32})` }}>
        {legs.map((l, i) => {
          const s = spring({ frame: f - (t7.start + i * 9), fps, config: { damping: 12 } });
          const y = i * 130 * (1 - merge) + merge * 20;
          return (
            <div key={i} style={{ position: "absolute", left: 0, right: 0, top: y, transform: `translateX(${(1 - s) * (i % 2 ? 1200 : -1200)}px) rotate(${merge * (i - 1) * 3}deg)`,
              background: C.ink, border: `5px solid ${l.col}`, borderRadius: 26, padding: "24px 30px", display: "flex", alignItems: "center", gap: 20, boxShadow: "0 16px 40px rgba(0,0,0,.45)" }}>
              <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 30, background: l.col, color: C.ink, borderRadius: 12, padding: "6px 14px" }}>{l.side}</span>
              <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 44, color: C.bar, flex: 1 }}>{l.q}</span>
              <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 36, color: l.col }}>{l.p}</span>
            </div>
          );
        })}
        <div style={{ position: "absolute", left: 0, right: 0, top: 190, opacity: merge, transform: `scale(${0.7 + merge * 0.3})`, textAlign: "center" }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, color: C.ink, background: C.lemon, borderRadius: 30, padding: "12px 40px", boxShadow: "0 12px 0 rgba(0,0,0,.35)" }}>COMBO · x4.2</span>
        </div>
      </div>
      {f >= t8.start && (
        <Img src={staticFile("img/slip.png")} style={{ position: "absolute", height: 700, left: 1010, top: 60 + (1 - slip) * 1000,
          transform: `rotate(${6 - slip * 10}deg)`, borderRadius: 24, boxShadow: "0 30px 80px rgba(0,0,0,.6)" }} />
      )}
      <Girl who="haiko" src={faceAt("haiko", f, 4)} enter={w.from} height={540} />
      <Girl who="iiena" src={faceAt("iiena", f, 4)} enter={w.from + 4} height={540 - slip * 90} />
    </AbsoluteFill>
  );
};

const S5: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const w = sceneWin(5);
  const t9 = line("t09"), t10 = line("t10");
  const end = t10.start + t10.dur + 4;
  const duoIn = spring({ frame: f - w.from, fps, config: { damping: 11 } });
  const shake = f >= t10.start && f < t10.start + 12 ? Math.sin(f * 3) * 6 : 0;
  const duoOut = interpolate(f, [end, end + 12], [0, 1], clamp);
  const card = spring({ frame: f - end - 6, fps, config: { damping: 12 } });
  const pulse = (o: number) => 1 + Math.max(0, Math.sin((f - end) * 0.18 + o)) * 0.06;
  const duo = f < t10.start ? "duo-03-high-five" : "duo-01-head-to-head";
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Img src={img(duo)} style={{ position: "absolute", height: 760, top: 150, transform: `translateY(${(1 - duoIn) * 900 + duoOut * 1100}px) translateX(${shake}px) scale(${0.85 + duoIn * 0.15})` }} />
      {f >= t9.start && f < t10.start && (
        <div style={{ position: "absolute", top: 36, fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, color: C.lemon, transform: `rotate(-4deg) scale(${spring({ frame: f - t9.start, fps, config: { damping: 9 } })})` }}>FREE TO PLAY</div>
      )}
      {f >= end && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, transform: `scale(${card})`, opacity: card }}>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}><Logo size={190} /><Word px={180} /></div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 56, color: C.bar }}>Play free on Solana devnet</div>
          <div style={{ display: "flex", gap: 28 }}>
            <div style={{ transform: `scale(${pulse(0)})`, background: C.yes, color: C.ink, fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, borderRadius: 26, padding: "16px 60px", boxShadow: "0 10px 0 rgba(0,0,0,.35)" }}>YES</div>
            <div style={{ transform: `scale(${pulse(Math.PI)})`, background: C.no, color: C.ink, fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, borderRadius: 26, padding: "16px 60px", boxShadow: "0 10px 0 rgba(0,0,0,.35)" }}>NO</div>
          </div>
          <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 44, color: C.ink, background: C.frame, borderRadius: 18, padding: "12px 30px" }}>hunch-two-alpha.vercel.app</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// Scene 6 (plays after scene 2): Haiko and Iiena are your AI agents and help before every bet.
// A bet-brief card (what the app's research drawer shows): lineups, injuries, odds moves, Gemini brief.
const ODDS7 = [52, 50, 53, 51, 54, 53, 55, 54, 57, 56, 59, 61];
const S6: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const w = sceneWin(6);
  const h1 = line("h01"), h2 = line("h02");
  const drop = spring({ frame: f - w.from - 4, fps, config: { damping: 12 } });
  const badge = spring({ frame: f - (h1.start + h1.dur * 0.45), fps, config: { damping: 8, stiffness: 190 } });
  const rows = [
    { at: h2.start + 2, k: "LINEUPS", v: "Starting 5 confirmed ✓", col: C.yes },
    { at: h2.start + h2.dur * 0.2, k: "INJURIES", v: "2 OUT · 1 QUESTIONABLE", col: C.no },
    { at: h2.start + h2.dur * 0.42, k: "ODDS MOVE", v: "54% → 61% in 24h ▲", col: C.lemon },
  ];
  const chart = interpolate(f, [w.from + 14, rows[2].at + 6], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const CW = 380, CH = 190;
  const ptsChart = ODDS7.map((v, i) => `${(i / (ODDS7.length - 1)) * CW},${CH - ((v - 48) / 15) * CH}`).join(" ");
  const len = 700;
  const hot = f >= rows[2].at;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 96 }}>
      <div style={{ position: "relative", transform: `translateY(${(1 - drop) * -900}px) rotate(${(1 - drop) * -5}deg)` }}>
        <Card width={1040} style={{ padding: 38 }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 18 }}>
            <Chip>🔎 BET BRIEF</Chip><Chip bg={C.frame} fg={C.ink}>✦ POWERED BY GEMINI</Chip>
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 60, color: C.bar, lineHeight: 1.05, marginBottom: 26 }}>Pistons vs Celtics</div>
          <div style={{ display: "flex", gap: 34, alignItems: "flex-start" }}>
            <div style={{ width: CW, background: C.grape, borderRadius: 22, padding: 18 }}>
              <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 22, color: C.frame, marginBottom: 8 }}>ODDS · 7 DAYS</div>
              <svg width={CW} height={CH} style={{ overflow: "visible" }}>
                <polyline points={ptsChart} fill="none" stroke={hot ? C.lemon : C.yes} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round"
                  strokeDasharray={len} strokeDashoffset={len * (1 - chart)} />
                {chart > 0.98 && <circle cx={CW} cy={CH - ((61 - 48) / 15) * CH} r={11 + Math.max(0, Math.sin(f * 0.3)) * 5} fill={C.lemon} />}
              </svg>
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
              {rows.map((r, i) => {
                const s = spring({ frame: f - r.at, fps, config: { damping: 11, stiffness: 170 } });
                if (f < r.at) {   // loading bar while the agents "research": shimmering placeholder
                  const sh = (f * 14 + i * 120) % 900 - 300;
                  return (
                    <div key={i} style={{ height: 86, borderRadius: 18, border: `4px dashed ${C.grape}`, position: "relative", overflow: "hidden", background: C.ink }}>
                      <div style={{ position: "absolute", top: 18, left: 20, width: 120, height: 16, borderRadius: 8, background: C.grape }} />
                      <div style={{ position: "absolute", top: 46, left: 20, width: 300 - i * 50, height: 20, borderRadius: 10, background: C.grape }} />
                      <div style={{ position: "absolute", top: 0, bottom: 0, left: sh, width: 160, background: "linear-gradient(90deg, transparent, rgba(198,164,255,.25), transparent)" }} />
                      {i === 0 && <div style={{ position: "absolute", right: 18, top: 28, fontFamily: MONO, fontWeight: 800, fontSize: 20, color: C.frame, opacity: 0.6 + Math.sin(f * 0.3) * 0.4 }}>agents researching…</div>}
                    </div>
                  );
                }
                return (
                  <div key={i} style={{ opacity: Math.min(1, s), transform: `translateX(${(1 - s) * 260}px) scale(${0.85 + Math.min(1, s) * 0.15})`,
                    background: C.ink, border: `4px solid ${r.col}`, borderRadius: 18, padding: "14px 20px" }}>
                    <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 22, color: r.col }}>{r.k}</div>
                    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 36, color: C.bar }}>{r.v}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
        {f >= h1.start + h1.dur * 0.45 && (
          <div style={{ position: "absolute", right: -70, top: -46, transform: `scale(${Math.max(0, 2.4 - badge * 1.4)}) rotate(8deg)`, opacity: Math.min(1, badge * 1.6),
            background: C.lemon, color: C.ink, borderRadius: 22, padding: "12px 26px", fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, boxShadow: "0 10px 0 rgba(0,0,0,.35)", whiteSpace: "nowrap" }}>
            🤖 2 AI AGENTS · EVERY BET
          </div>
        )}
      </div>
      <Girl who="haiko" src={faceAt("haiko", f, 6)} enter={w.from} height={540} />
      <Girl who="iiena" src={faceAt("iiena", f, 6)} enter={w.from + 4} height={540} />
    </AbsoluteFill>
  );
};

/** Pops for the bet-brief rows + the AI-agents badge (scene 6). */
const briefPops = () => {
  const h1 = line("h01"), h2 = line("h02");
  return [h1.start + h1.dur * 0.45, h2.start + 2, h2.start + h2.dur * 0.2, h2.start + h2.dur * 0.42].map(Math.round);
};

const SCENES: Record<number, React.FC> = { 1: S1, 2: S2, 3: S3, 4: S4, 5: S5, 6: S6 };

/** Scene wrapper: quick fade + slide so cuts feel snappy. Children read the global frame. */
const Win: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const f = useCurrentFrame();
  if (f < from || f >= to) return null;
  const o = Math.min(interpolate(f, [from, from + 8], [0, 1], clamp), interpolate(f, [to - 8, to], [1, 0], clamp));
  const x = interpolate(f, [from, from + 10], [60, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  return <AbsoluteFill style={{ opacity: from === 0 ? Math.min(1, o + 1) : o, transform: `translateX(${from === 0 ? 0 : x}px)` }}>{children}</AbsoluteFill>;
};

export const Trailer: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Backdrop />
    {timing.scenes.map((s) => { const S = SCENES[s.scene]; return <Win key={s.scene} from={s.from} to={s.to}><S /></Win>; })}
    <Caption />
    {LINES.filter((l) => l.audio).map((l) => (
      <Sequence key={l.id} from={l.start} durationInFrames={l.dur + 10}><Audio src={staticFile(`voice/${l.id}.wav`)} /></Sequence>
    ))}
    {(timing as any).music && <Audio src={staticFile("music.wav")} volume={(f) => {
      const talking = LINES.some((l) => f >= l.start - 3 && f < l.start + l.dur + 3);
      const fadeOut = interpolate(f, [timing.total - 45, timing.total], [1, 0], clamp);
      return (talking ? 0.16 : 0.42) * fadeOut;
    }} />}
    {briefPops().map((at, i) => (
      <Sequence key={`bp${i}`} from={at} durationInFrames={30}><Audio src={staticFile(`intro/pop${i + 2}.wav`)} volume={0.55} /></Sequence>
    ))}
    {(timing as any).sfx?.map((s: { at: number; file: string; vol: number }, i: number) => (
      <Sequence key={i} from={s.at} durationInFrames={60}><Audio src={staticFile(`sfx/${s.file}.wav`)} volume={s.vol} /></Sequence>
    ))}
  </AbsoluteFill>
);
