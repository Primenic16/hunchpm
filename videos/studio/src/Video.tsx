// HUNCH pitch + technical videos. Haiko (left, teal) and Iiena (right, pink) talk over real screen recordings
// of the app. Every move is keyed to the real voice lengths in timing.json (built by build_timing.py).
import React from "react";
import { AbsoluteFill, Audio, Freeze, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import timing from "./timing.json";

const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["500", "700", "800"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700", "800"] });

const C = { ink: "#150b22", grape: "#2b1844", frame: "#c6a4ff", yes: "#7cf5c9", no: "#ff5ea8", lemon: "#fff36b", bar: "#fff4fb" };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.inOut(Easing.cubic);

type Vid = "pitch" | "technical";
type Line = { id: string; speaker: "haiko" | "iiena"; scene: number; text: string; start: number; dur: number };
type Win = { scene: number; start: number; end: number };
const T = timing as unknown as Record<Vid, { total: number; lines: Line[]; scenes: Win[] }> & { fps: number };

const Ctx = React.createContext<Vid>("pitch");
const useT = () => T[React.useContext(Ctx)];
const useLine = () => { const t = useT(); return (id: string) => t.lines.find((l) => l.id === id)!; };
const useScene = (n: number) => useT().scenes.find((s) => s.scene === n)!;
const speakingIn = (lines: Line[], f: number) => lines.find((l) => f >= l.start && f < l.start + l.dur) ?? null;

// ---------- brand pieces (same as the trailer) ----------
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
const Chip: React.FC<{ children: React.ReactNode; bg?: string; fg?: string; size?: number }> = ({ children, bg = C.grape, fg = C.bar, size = 24 }) => (
  <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: size, background: bg, color: fg, borderRadius: 12, padding: "8px 16px", letterSpacing: 1, whiteSpace: "nowrap" }}>{children}</span>
);
const Card: React.FC<{ children: React.ReactNode; width: number; style?: React.CSSProperties }> = ({ children, width, style }) => (
  <div style={{ width, background: C.ink, border: `6px solid ${C.frame}`, borderRadius: 40, padding: 44, boxShadow: "0 30px 80px rgba(0,0,0,.55)", ...style }}>{children}</div>
);

// ---------- the girls + captions ----------
const MIRROR = new Set(["iiena-02-tongue-wink", "iiena-21-thinking", "iiena-04-arms-crossed", "iiena-18-ticket", "iiena-01-smirk"]);
const HFACES = ["haiko-03-point-wink", "haiko-02-thumbs-up", "haiko-21-determined", "haiko-01-cheer", "haiko-17-ticket", "haiko-07-jump"];
const IFACES = ["iiena-01-smirk", "iiena-21-thinking", "iiena-09-point-laugh", "iiena-04-arms-crossed", "iiena-02-tongue-wink", "iiena-08-shrug-told-you", "iiena-18-ticket"];

const Girl: React.FC<{ who: "haiko" | "iiena"; height?: number }> = ({ who, height = 340 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useT();
  const first = t.lines[0].start;
  const mine = t.lines.filter((l) => l.speaker === who);
  const idx = Math.max(0, mine.findIndex((l, i) => f >= l.start && (i === mine.length - 1 || f < mine[i + 1].start)));
  const set = who === "haiko" ? HFACES : IFACES;
  const src = set[idx % set.length];
  const flip = MIRROR.has(src);
  const sp = spring({ frame: f - first + 8, fps, config: { damping: 11, stiffness: 120 } });
  const talking = speakingIn(t.lines, f)?.speaker === who;
  const bob = talking ? 1 + Math.sin(f * 0.55) * 0.012 : 1;
  const left = who === "haiko";
  return (
    <div style={{
      position: "absolute", bottom: -14, [left ? "left" : "right"]: 18, height,
      transform: `translateY(${(1 - sp) * 500}px) scale(${(talking ? 1.04 : 0.94) * bob}) rotate(${talking ? (left ? 2 : -2) : 0}deg)`,
      transformOrigin: left ? "bottom left" : "bottom right",
      filter: `brightness(${talking ? 1 : 0.7}) drop-shadow(0 14px 30px rgba(0,0,0,.5))`,
    }}>
      <Img src={flip ? staticFile(`img/left/${src}.webp`) : staticFile(`img/${src}.webp`)} style={{ height: "100%" }} />
    </div>
  );
};

const Caption: React.FC = () => {
  const f = useCurrentFrame();
  const l = speakingIn(useT().lines, f);
  if (!l) return null;
  const words = l.text.split(" ");
  const shown = Math.ceil(interpolate(f - l.start, [0, l.dur * 0.85], [1, words.length], clamp));
  const col = l.speaker === "haiko" ? C.yes : C.no;
  const pop = interpolate(f - l.start, [0, 6], [0.92, 1], clamp);
  return (
    <div style={{ position: "absolute", bottom: 30, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
      <div style={{ transform: `scale(${pop})`, maxWidth: 1180, background: "rgba(21,11,34,.94)", border: `4px solid ${col}`, borderRadius: 26, padding: "14px 30px", display: "flex", gap: 18, alignItems: "center", boxShadow: "0 12px 40px rgba(0,0,0,.45)" }}>
        <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 24, color: C.ink, background: col, borderRadius: 12, padding: "6px 14px", whiteSpace: "nowrap" }}>{l.speaker === "haiko" ? "HAIKO" : "IIENA"}</span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 38, color: C.bar, lineHeight: 1.15 }}>
          {words.map((w, i) => <span key={i} style={{ opacity: i < shown ? 1 : 0.2 }}>{w} </span>)}
        </span>
      </div>
    </div>
  );
};

// ---------- a framed screen playing a real recording, with a camera that zooms to what matters ----------
const LEN: Record<string, number> = { board: 496, hunchcheck: 535, report: 1210, score: 332, scout: 606, share: 302, sharpest: 340, tilt: 334 };
type Key = [number, number, number, number]; // [frame relative to clip start, focus x 0-1, focus y 0-1, zoom]

const Clip: React.FC<{ name: string; len: number; skip: number }> = ({ name, len, skip }) => {
  const f = useCurrentFrame();
  const last = len - skip - 2;
  return (
    <Freeze frame={last} active={f >= last}>
      <OffthreadVideo src={staticFile(`footage/${name}.mp4`)} startFrom={skip} muted style={{ width: "100%", height: "100%" }} />
    </Freeze>
  );
};

const Screen: React.FC<{ name: string; from: number; to: number; keys: Key[]; skip?: number; box?: { x: number; y: number; w: number } }> = ({ name, from, to, keys, skip = 0, box = { x: 240, y: 26, w: 1440 } }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < from || f >= to) return null;
  const r = f - from;
  const W = box.w, H = (box.w * 9) / 16;
  const ks = keys.length ? keys : [[0, 0.5, 0.5, 1] as Key];
  const at = (i: 1 | 2 | 3) => (ks.length === 1 ? ks[0][i] : interpolate(r, ks.map((k) => k[0]), ks.map((k) => k[i]), { ...clamp, easing: ease }));
  const z = at(3), fx = at(1), fy = at(2);
  const cx = Math.min(1 - 0.5 / z, Math.max(0.5 / z, fx)), cy = Math.min(1 - 0.5 / z, Math.max(0.5 / z, fy));
  const inn = spring({ frame: r, fps, config: { damping: 14 } });
  return (
    <div style={{ position: "absolute", left: box.x, top: box.y, width: W, height: H, borderRadius: 26, border: `6px solid ${C.frame}`, overflow: "hidden", background: "#000",
      boxShadow: "0 30px 80px rgba(0,0,0,.6)", transform: `scale(${0.94 + inn * 0.06})`, opacity: Math.min(1, inn * 1.4) }}>
      <div style={{ position: "absolute", width: W, height: H, transformOrigin: "0 0", transform: `translate(${(0.5 - cx * z) * W}px, ${(0.5 - cy * z) * H}px) scale(${z})` }}>
        <Sequence from={from} layout="none"><Clip name={name} len={LEN[name]} skip={skip} /></Sequence>
      </div>
    </div>
  );
};

// small helpers for scenes
const useIn = (at: number, damping = 12) => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return spring({ frame: f - at, fps, config: { damping } }); };
const Title: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 96, color = C.bar }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, color, lineHeight: 1.02, textAlign: "center" }}>{children}</div>
);
const Stack: React.FC<{ children: React.ReactNode; top?: number }> = ({ children, top = 120 }) => (
  <AbsoluteFill style={{ alignItems: "center", paddingTop: top, gap: 30 }}>{children}</AbsoluteFill>
);
const Row: React.FC<{ on: boolean; done?: boolean; col?: string; children: React.ReactNode; at: number; w?: number }> = ({ on, done, col = C.frame, children, at, w = 1100 }) => {
  const s = useIn(at, 13);
  return (
    <div style={{ width: w, opacity: Math.min(1, s) * (on ? 1 : done ? 0.75 : 0.35), transform: `translateX(${(1 - Math.min(1, s)) * 200}px) scale(${on ? 1.03 : 1})`,
      background: on ? "rgba(43,24,68,.98)" : C.ink, border: `5px solid ${on ? col : C.grape}`, borderRadius: 24, padding: "18px 28px", boxShadow: on ? `0 0 40px ${col}55` : "none",
      fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.bar, display: "flex", alignItems: "center", gap: 18 }}>{children}</div>
  );
};

// ======================= PITCH =======================
const P1: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame();
  const a = useIn(L("p01").start - 4, 10), b = useIn(L("p02").start + 10), c = useIn(L("p03").start, 9);
  return (
    <Stack top={150}>
      <div style={{ transform: `scale(${a}) rotate(${(1 - a) * -8}deg)` }}><Title size={130}>Most people <span style={{ color: C.no }}>bet blind.</span></Title></div>
      <div style={{ opacity: b, transform: `translateY(${(1 - b) * 40}px)`, display: "flex", gap: 22, marginTop: 30 }}>
        <Chip size={34}>👀 see a price</Chip><Chip size={34}>💭 get a feeling</Chip><Chip size={34} bg={C.lemon} fg={C.ink}>👆 tap</Chip>
      </div>
      {f >= L("p03").start && (
        <div style={{ transform: `scale(${c})`, marginTop: 30, fontFamily: MONO, fontWeight: 800, fontSize: 54, color: C.no }}>lose → bet bigger → lose again 📉</div>
      )}
    </Stack>
  );
};
const P2: React.FC = () => {
  const L = useLine(); const w = useScene(2);
  const a = useIn(w.start, 9), m = useIn(L("p05").start, 10);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 160 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 44, transform: `scale(${a})` }}><Logo size={230} /><Word px={210} /></div>
      <div style={{ marginTop: 50, fontFamily: DISPLAY, fontWeight: 700, fontSize: 50, color: C.frame }}>A prediction market that teaches you to read the odds</div>
      <div style={{ marginTop: 34, transform: `scale(${m})` }}><Chip size={44} bg={C.lemon} fg={C.ink}>Know what you're betting on</Chip></div>
    </AbsoluteFill>
  );
};
const P3: React.FC = () => { const w = useScene(3); return <Screen name="board" from={w.start} to={w.end} keys={[[0, 0.5, 0.5, 1], [w.end - w.start, 0.42, 0.42, 1.25]]} skip={30} />; };
const P4: React.FC = () => {
  const w = useScene(4); const L = useLine();
  const s = w.start;
  return <Screen name="hunchcheck" from={s} to={w.end} skip={20} keys={[[0, 0.5, 0.5, 1], [40, 0.5, 0.5, 1], [80, 0.87, 0.5, 2.0], [L("p09").start - s, 0.87, 0.55, 2.0], [L("p10").start - s, 0.87, 0.5, 2.0]]} />;
};
const P5: React.FC = () => { const w = useScene(5); return <Screen name="tilt" from={w.start} to={w.end} skip={10} keys={[[0, 0.5, 0.5, 1], [40, 0.5, 0.5, 1], [85, 0.87, 0.55, 1.9]]} />; };
const P6: React.FC = () => {
  const w = useScene(6); const L = useLine(); const sw = L("p16").start - 6;
  return (<>
    <Screen name="score" from={w.start} to={sw} skip={10} keys={[[0, 0.5, 0.5, 1], [60, 0.5, 0.5, 1], [100, 0.85, 0.4, 1.7]]} />
    <Screen name="sharpest" from={sw} to={w.end} skip={10} keys={[[0, 0.5, 0.5, 1], [60, 0.5, 0.5, 1], [100, 0.85, 0.35, 1.7]]} />
  </>);
};
const P7: React.FC = () => { const w = useScene(7); return <Screen name="share" from={w.start} to={w.end} skip={150} keys={[[0, 0.5, 0.5, 1.1], [70, 0.5, 0.5, 1.6]]} />; };
// the real game report: tonight's Grizzlies at Trail Blazers, slip -> research -> Haiko -> Iiena -> lineups -> form
const P8: React.FC = () => {
  const w = useScene(8); const L = useLine(); const s = w.start;
  const k = (id: string, d = 0) => L(id).start - s + d;
  const badge = useIn(s + 20, 10);
  return (<>
    <Screen name="report" from={s} to={w.end} skip={180} keys={[
      [0, 0.5, 0.5, 1], [50, 0.5, 0.5, 1], [90, 0.86, 0.45, 1.6], [200, 0.86, 0.3, 1.6],
      [k("p20a", 0), 0.86, 0.5, 1.6], [k("p20a", 80), 0.86, 0.35, 1.6], [k("p20b", 0), 0.86, 0.4, 1.6], [k("p20b", 50), 0.86, 0.6, 1.6]]} />
    <div style={{ position: "absolute", left: 270, top: 50, transform: `scale(${badge}) rotate(-3deg)` }}><Chip size={30} bg={C.lemon} fg={C.ink}>● LIVE DATA · TONIGHT · ESPN + POLYMARKET</Chip></div>
  </>);
};
const P9: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame();
  const a = L("p21"), b = L("p22");
  const step = f >= b.start ? 3 : f >= a.start + a.dur * 0.62 ? 2 : f >= a.start + a.dur * 0.3 ? 1 : 0;
  return (
    <Stack top={110}>
      <div style={{ display: "flex", gap: 16, marginBottom: 10 }}><Chip size={30} bg={C.frame} fg={C.ink}>◎ SOLANA DEVNET</Chip></div>
      <Row at={a.start} on={step === 0 || step === 1} done={step > 1} col={C.yes}>🏊 Real pm-AMM pools, one per market</Row>
      <Row at={a.start + 8} on={step === 1} done={step > 1} col={C.yes}>📈 Real prices that move with every bet</Row>
      <Row at={a.start + 16} on={step === 2} done={step > 2} col={C.lemon}>🤖 A robot ref settles every market</Row>
      <Row at={b.start} on={step === 3} col={C.no}>⚠️ Thin pool? We warn you before your bet moves the price</Row>
    </Stack>
  );
};
const EndCard: React.FC<{ at: number; sub: string; extra?: React.ReactNode }> = ({ at, sub, extra }) => {
  const c = useIn(at, 11); const f = useCurrentFrame();
  const pulse = (o: number) => 1 + Math.max(0, Math.sin((f - at) * 0.18 + o)) * 0.06;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 170 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, transform: `scale(${c})`, opacity: Math.min(1, c) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}><Logo size={170} /><Word px={160} /></div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 50, color: C.bar }}>{sub}</div>
        <div style={{ display: "flex", gap: 26 }}>
          <div style={{ transform: `scale(${pulse(0)})`, background: C.yes, color: C.ink, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, borderRadius: 24, padding: "12px 54px", boxShadow: "0 10px 0 rgba(0,0,0,.35)" }}>YES</div>
          <div style={{ transform: `scale(${pulse(Math.PI)})`, background: C.no, color: C.ink, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, borderRadius: 24, padding: "12px 54px", boxShadow: "0 10px 0 rgba(0,0,0,.35)" }}>NO</div>
        </div>
        <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 42, color: C.ink, background: C.frame, borderRadius: 18, padding: "12px 30px" }}>hunchpm.xyz</div>
        {extra}
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 26, color: C.frame, letterSpacing: 1 }}>Solana RPC powered by Helius</div>
      </div>
    </AbsoluteFill>
  );
};
const P10: React.FC = () => { const w = useScene(10); return <EndCard at={w.start} sub="Free to play on Solana devnet, right now" />; };

// ======================= TECHNICAL =======================
const X1: React.FC = () => {
  const w = useScene(1); const a = useIn(w.start, 10), b = useIn(w.start + 12);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 170 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 36, transform: `scale(${a})` }}><Logo size={170} /><Word px={160} /></div>
      <div style={{ marginTop: 40, opacity: b, display: "flex", gap: 18 }}><Chip size={36} bg={C.lemon} fg={C.ink}>TECHNICAL TOUR</Chip><Chip size={36}>how it's built · how the math works</Chip></div>
    </AbsoluteFill>
  );
};
const Box: React.FC<{ x: number; y: number; w: number; h?: number; on: boolean; seen: boolean; col?: string; title: string; sub: string }> = ({ x, y, w, h = 130, on, seen, col = C.frame, title, sub }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box", borderRadius: 24, padding: "16px 22px", background: on ? "rgba(43,24,68,.98)" : C.ink,
    border: `5px solid ${on ? col : C.grape}`, boxShadow: on ? `0 0 46px ${col}66` : "0 10px 30px rgba(0,0,0,.4)", opacity: seen ? 1 : 0.3, transform: `scale(${on ? 1.04 : 1})` }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 36, color: on ? col : C.bar }}>{title}</div>
    <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 21, color: C.frame, marginTop: 6 }}>{sub}</div>
  </div>
);
const X2: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame();
  const cur = ["x02", "x03", "x04", "x05", "x06", "x07"].filter((id) => f >= L(id).start).pop() ?? "x02";
  const on = (...ids: string[]) => ids.includes(cur);
  const seen = (id: string) => f >= L(id).start;
  const line = (x1: number, y1: number, x2: number, y2: number, lit: boolean) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={lit ? C.lemon : C.grape} strokeWidth={6} strokeDasharray="14 10" strokeDashoffset={-f * 1.5} />;
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {line(960, 215, 960, 330, seen("x03"))}
        {[330, 720, 1110, 1500].map((x, i) => line(960, 470, x + 160, 560, seen(["x05", "x06", "x06", "x07"][i])))}
        {line(420, 470, 300, 560, seen("x09") || false)}
      </svg>
      <Box x={640} y={80} w={640} on={on("x02")} seen title="React 19 + Vite" sub="one app · one slip · every market" col={C.yes} />
      <Box x={560} y={330} w={800} h={140} on={on("x03", "x04")} seen={seen("x03")} title="web/server router" sub="same routes in Vite dev + one Vercel function" col={C.lemon} />
      <Box x={330} y={560} w={330} on={on("x05")} seen={seen("x05")} title="Upstash Redis" sub="bets · scores · boards" />
      <Box x={720} y={560} w={330} on={on("x06")} seen={seen("x06")} title="Polymarket" sub="gamma + CLOB prices" />
      <Box x={1110} y={560} w={330} on={on("x06")} seen={seen("x06")} title="ESPN" sub="form · injuries · lineups" />
      <Box x={1500} y={560} w={330} on={on("x07")} seen={seen("x07")} title="Gemini ✦" sub="talk → facts fallback" col={C.no} />
      <Box x={90} y={560} w={200} on={false} seen={seen("x02")} title="◎ Solana" sub="pm-AMM devnet" />
    </AbsoluteFill>
  );
};
const X3: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame();
  const ids = ["x08", "x09", "x10", "x11", "x12"];
  const cur = ids.filter((id) => f >= L(id).start).pop() ?? "x08";
  const i = ids.indexOf(cur);
  const rows = [["1", "Fill the slip", "side · stake · your hunch", C.yes], ["2", "First bet opens a pm-AMM pool", "Solana devnet · program GV1F…N16y", C.frame], ["3", "Your bet is a swap into the pool", "price moves with every trade", C.lemon], ["4", "Robot ref settles the pool", "reads the real result · pays winners", C.yes], ["⚠", "Thin pool warning", "if 1 − payout × price > 15%", C.no]] as const;
  return (
    <Stack top={70}>
      <Chip size={30} bg={C.frame} fg={C.ink}>A BET, STEP BY STEP</Chip>
      {rows.map((r, k) => (
        <Row key={k} at={L("x08").start + k * 6} on={k === i} done={k < i} col={r[3]} w={1180}>
          <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 36, background: r[3], color: C.ink, borderRadius: 14, padding: "4px 18px" }}>{r[0]}</span>
          <span style={{ flex: 1 }}>{r[1]}</span><span style={{ fontFamily: MONO, fontSize: 22, color: C.frame }}>{r[2]}</span>
        </Row>
      ))}
    </Stack>
  );
};
const Formula: React.FC<{ on: boolean; at: number; label: string; children: React.ReactNode; col?: string }> = ({ on, at, label, children, col = C.lemon }) => {
  const s = useIn(at, 12);
  return (
    <div style={{ opacity: Math.min(1, s) * (on ? 1 : 0.45), transform: `translateY(${(1 - Math.min(1, s)) * 40}px)`, background: on ? "rgba(43,24,68,.98)" : C.ink,
      border: `5px solid ${on ? col : C.grape}`, borderRadius: 22, padding: "14px 22px" }}>
      <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 20, color: col }}>{label}</div>
      <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 32, color: C.bar, marginTop: 4 }}>{children}</div>
    </div>
  );
};
const Split: React.FC<{ left: React.ReactNode; right: React.ReactNode }> = ({ left, right }) => (
  <AbsoluteFill><div style={{ position: "absolute", left: 60, top: 40, width: 720, display: "flex", flexDirection: "column", gap: 18 }}>{left}</div>{right}</AbsoluteFill>
);
const SBOX = { x: 820, y: 60, w: 1060 };
const X4: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame(); const w = useScene(4);
  const cur = ["x13", "x14", "x15", "x16", "x17"].filter((id) => f >= L(id).start).pop();
  return (
    <Split
      left={<>
        <Chip size={28} bg={C.yes} fg={C.ink}>HUNCH CHECK · KELLY</Chip>
        <Formula at={L("x14").start} on={cur === "x14"} label="KELLY FRACTION">f = (h·m − 1) / (m − 1)</Formula>
        <Formula at={L("x15").start} on={cur === "x15"} label="STAKE" col={C.yes}>bankroll × min(5%, f / 4)</Formula>
        <Formula at={L("x16").start} on={cur === "x16"} label="EXPECTED VALUE" col={C.frame}>EV = stake × (h·m − 1)</Formula>
        <Formula at={L("x17").start} on={cur === "x17"} label="EXAMPLE · market 64% · you 76% · m = 1.52" col={C.no}>$10 × (0.76 × 1.52 − 1) = +$1.55</Formula>
      </>}
      right={<Screen name="hunchcheck" from={w.start} to={w.end} skip={20} box={SBOX} keys={[[0, 0.5, 0.5, 1], [50, 0.87, 0.5, 2.0]]} />}
    />
  );
};
const X5: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame(); const w = useScene(5);
  const cur = ["x18", "x19", "x20", "x21", "x22"].filter((id) => f >= L(id).start).pop();
  const sw = L("x22").start - 6;
  return (
    <Split
      left={<>
        <Chip size={28} bg={C.no} fg={C.ink}>HUNCH SCORE · BRIER</Chip>
        <Formula at={L("x19").start} on={cur === "x19"} label="YOUR BRIER (lower is better)">B = avg (hunch − outcome)²</Formula>
        <Formula at={L("x20").start} on={cur === "x20"} label="SKILL VS THE MARKET" col={C.yes}>skill = (B_mkt − B_you) / B_mkt</Formula>
        <Formula at={L("x21").start} on={cur === "x21"} label="FIRMS UP AFTER 3 SETTLED" col={C.frame}>sharper · even · behind</Formula>
        <Formula at={L("x22").start} on={cur === "x22"} label="THE SHARPEST BOARD" col={C.no}>ranks skill, not size</Formula>
      </>}
      right={<>
        <Screen name="score" from={w.start} to={sw} skip={10} box={SBOX} keys={[[0, 0.5, 0.5, 1], [60, 0.85, 0.4, 1.7]]} />
        <Screen name="sharpest" from={sw} to={w.end} skip={10} box={SBOX} keys={[[0, 0.5, 0.5, 1], [60, 0.85, 0.35, 1.7]]} />
      </>}
    />
  );
};
const X6: React.FC = () => {
  const L = useLine(); const f = useCurrentFrame(); const w = useScene(6);
  const a = L("x24"), b = L("x25");
  const cur = f >= b.start + b.dur * 0.55 ? 3 : f >= b.start ? 2 : f >= a.start + a.dur * 0.5 ? 1 : f >= a.start ? 0 : -1;
  return (
    <Split
      left={<>
        <Chip size={28} bg={C.lemon} fg={C.ink}>TILT GUARD · 3 RULES</Chip>
        <Formula at={a.start} on={cur === 0} label="ALL IN" col={C.no}>≥ 25% of bankroll on one pick</Formula>
        <Formula at={a.start + a.dur * 0.5} on={cur === 1} label="RAPID FIRE" col={C.lemon}>3 bets in 10 minutes</Formula>
        <Formula at={b.start} on={cur === 2} label="CHASING" col={C.frame}>2 losses, then 2× your usual stake</Formula>
        <Formula at={b.start + b.dur * 0.55} on={cur === 3} label="COOL OFF" col={C.yes}>betting locked for 10 minutes</Formula>
      </>}
      right={<Screen name="tilt" from={w.start} to={w.end} skip={10} box={SBOX} keys={[[0, 0.5, 0.5, 1], [60, 0.87, 0.55, 1.9]]} />}
    />
  );
};
const X7: React.FC = () => {
  const L = useLine(); const w = useScene(7); const s = w.start; const sw = L("x27").start - 6;
  return (<>
    <Screen name="report" from={s} to={sw} skip={600} keys={[[0, 0.86, 0.3, 1.6], [L("x26b").start - s, 0.86, 0.4, 1.6], [L("x26b").start - s + 100, 0.86, 0.5, 1.6]]} />
    <Screen name="share" from={sw} to={w.end} skip={150} keys={[[0, 0.5, 0.5, 1.1], [60, 0.5, 0.5, 1.6]]} />
  </>);
};
const X8: React.FC = () => {
  const w = useScene(8);
  return <EndCard at={w.start} sub="Open a market · drag Hunch Check · type 300 to meet Tilt Guard" extra={<Chip size={30}>github.com/Primenic16/hunchpm</Chip>} />;
};

const SCENES: Record<Vid, Record<number, React.FC>> = {
  pitch: { 1: P1, 2: P2, 3: P3, 4: P4, 5: P5, 6: P6, 7: P7, 8: P8, 9: P9, 10: P10 },
  technical: { 1: X1, 2: X2, 3: X3, 4: X4, 5: X5, 6: X6, 7: X7, 8: X8 },
};

const Scene: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const f = useCurrentFrame();
  if (f < from - 2 || f >= to) return null;
  const o = Math.min(interpolate(f, [from - 2, from + 8], [0, 1], clamp), interpolate(f, [to - 8, to], [1, 0], clamp));
  const x = interpolate(f, [from - 2, from + 10], [60, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  return <AbsoluteFill style={{ opacity: o, transform: `translateX(${x}px)` }}>{children}</AbsoluteFill>;
};

const Body: React.FC<{ vid: Vid }> = ({ vid }) => {
  const t = T[vid];
  const first = t.lines[0].start;
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Backdrop />
      {t.scenes.map((s) => { const S = SCENES[vid][s.scene]; return <Scene key={s.scene} from={s.start} to={s.end}><S /></Scene>; })}
      <Girl who="haiko" />
      <Girl who="iiena" />
      <Caption />
      {t.lines.map((l) => (
        <Sequence key={l.id} from={l.start} durationInFrames={l.dur + 12}><Audio src={staticFile(`voice/${l.id}.wav`)} volume={1} /></Sequence>
      ))}
      {t.scenes.slice(1).map((s) => (
        <Sequence key={`w${s.scene}`} from={s.start - 4} durationInFrames={40}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.22} /></Sequence>
      ))}
      <Sequence from={Math.max(0, first - 20)}>
        <Audio src={staticFile("music.wav")} loop volume={(f) => {
          const g = f + Math.max(0, first - 20);
          const talking = t.lines.some((l) => g >= l.start - 4 && g < l.start + l.dur + 4);
          const fadeIn = interpolate(f, [0, 20], [0, 1], clamp);
          const fadeOut = interpolate(g, [t.total - 50, t.total], [1, 0], clamp);
          return (talking ? 0.09 : 0.26) * fadeIn * fadeOut;
        }} />
      </Sequence>
      {vid === "pitch" && (
        <Sequence from={0} durationInFrames={first}>
          <AbsoluteFill><OffthreadVideo src={staticFile("intro.mp4")} style={{ width: "100%", height: "100%" }} /></AbsoluteFill>
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

export const Pitch: React.FC = () => <Ctx.Provider value="pitch"><Body vid="pitch" /></Ctx.Provider>;
export const Technical: React.FC = () => <Ctx.Provider value="technical"><Body vid="technical" /></Ctx.Provider>;

// ======================= DEMO (straight product walkthrough, real recordings) =======================
type Step = { name: string; skip: number; title: string; sub: string; keys: Key[] };
const STEPS: Step[] = [
  { name: "board", skip: 0, title: "Browse real markets", sub: "Live Polymarket games and questions: NBA, soccer, esports, crypto", keys: [[0, 0.5, 0.5, 1], [200, 0.5, 0.5, 1], [480, 0.42, 0.42, 1.25]] },
  { name: "scout", skip: 0, title: "Pick a side", sub: "Tap a team and the Battle Ticket opens, with Haiko and Iiena's take", keys: [[0, 0.5, 0.5, 1], [250, 0.5, 0.5, 1], [330, 0.86, 0.45, 1.6]] },
  { name: "hunchcheck", skip: 20, title: "Hunch Check", sub: "Drag your own chance. See your edge against the crowd before you bet", keys: [[0, 0.5, 0.5, 1], [40, 0.5, 0.5, 1], [80, 0.87, 0.5, 2.0]] },
  { name: "report", skip: 180, title: "AI game report", sub: "Form, injuries, ESPN lineups and price history. Real facts, written by Gemini", keys: [[0, 0.5, 0.5, 1], [60, 0.5, 0.5, 1], [100, 0.86, 0.4, 1.6], [330, 0.86, 0.35, 1.6], [480, 0.86, 0.4, 1.6], [630, 0.86, 0.5, 1.6], [870, 0.86, 0.6, 1.6]] },
  { name: "tilt", skip: 10, title: "Tilt Guard", sub: "Bet too much of your bankroll and Hunch steps in before you do", keys: [[0, 0.5, 0.5, 1], [40, 0.5, 0.5, 1], [85, 0.87, 0.55, 1.9]] },
  { name: "share", skip: 150, title: "Your slip", sub: "Every bet is a real trade on a Solana devnet pool, ready to share", keys: [[0, 0.5, 0.5, 1.1], [70, 0.5, 0.5, 1.6]] },
  { name: "score", skip: 10, title: "Portfolio", sub: "Open positions, cash out, and your record", keys: [[0, 0.5, 0.5, 1], [60, 0.5, 0.5, 1], [100, 0.85, 0.4, 1.7]] },
  { name: "sharpest", skip: 10, title: "Sharpest board", sub: "Ranked by how good your hunches are, not how much you bet", keys: [[0, 0.5, 0.5, 1], [60, 0.5, 0.5, 1], [100, 0.85, 0.35, 1.7]] },
];
const D_INTRO = 105, D_OUTRO = 165;
const stepLen = (s: Step) => LEN[s.name] - s.skip - 2;
const D_PLAN = (() => { let at = D_INTRO; return STEPS.map((s) => { const p = { ...s, from: at, to: at + stepLen(s) }; at += stepLen(s); return p; }); })();
export const DEMO_TOTAL = D_PLAN[D_PLAN.length - 1].to + D_OUTRO;

const StepBar: React.FC<{ i: number; from: number }> = ({ i, from }) => {
  const s = useIn(from + 4, 13); const st = STEPS[i];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 26, display: "flex", justifyContent: "center" }}>
      <div style={{ opacity: Math.min(1, s), transform: `translateY(${(1 - Math.min(1, s)) * 40}px)`, display: "flex", alignItems: "center", gap: 22, background: "rgba(21,11,34,.95)", border: `4px solid ${C.frame}`, borderRadius: 26, padding: "12px 28px", boxShadow: "0 12px 40px rgba(0,0,0,.5)" }}>
        <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 30, color: C.ink, background: C.lemon, borderRadius: 14, padding: "4px 16px" }}>{i + 1}/{STEPS.length}</span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: C.bar, whiteSpace: "nowrap" }}>{st.title}</span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 30, color: C.frame }}>{st.sub}</span>
      </div>
    </div>
  );
};

export const Demo: React.FC = () => {
  const f = useCurrentFrame();
  const a = useIn(6, 10);
  const box = { x: 200, y: 22, w: 1520 };
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Backdrop />
      {f < D_INTRO + 6 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: interpolate(f, [D_INTRO - 12, D_INTRO + 6], [1, 0], clamp) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 40, transform: `scale(${a})` }}><Logo size={190} /><Word px={170} /></div>
          <div style={{ marginTop: 46, fontFamily: DISPLAY, fontWeight: 700, fontSize: 52, color: C.bar, opacity: Math.min(1, a) }}>Product demo · the real app on Solana devnet</div>
          <div style={{ marginTop: 26, opacity: Math.min(1, a) }}><Chip size={36} bg={C.frame} fg={C.ink}>hunchpm.xyz</Chip></div>
          <div style={{ marginTop: 22, fontFamily: MONO, fontWeight: 700, fontSize: 26, color: C.frame, opacity: Math.min(1, a) }}>Solana RPC powered by Helius</div>
        </AbsoluteFill>
      )}
      {D_PLAN.map((p, i) => (
        <React.Fragment key={p.name}>
          <Screen name={p.name} from={p.from} to={p.to} skip={p.skip} keys={p.keys} box={box} />
          {f >= p.from && f < p.to && <StepBar i={i} from={p.from} />}
        </React.Fragment>
      ))}
      {D_PLAN.slice(1).map((p) => (
        <Sequence key={`w${p.name}`} from={p.from - 4} durationInFrames={40}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.2} /></Sequence>
      ))}
      {f >= D_PLAN[D_PLAN.length - 1].to && <EndCard at={D_PLAN[D_PLAN.length - 1].to} sub="Free to play on Solana devnet, right now" extra={<Chip size={30}>github.com/Primenic16/hunchpm</Chip>} />}
      <Audio src={staticFile("music.wav")} loop volume={(g) => 0.24 * interpolate(g, [0, 20], [0, 1], clamp) * interpolate(g, [DEMO_TOTAL - 50, DEMO_TOTAL], [1, 0], clamp)} />
    </AbsoluteFill>
  );
};
