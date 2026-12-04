// HUNCH intro sting, 10 s, 1920x1080 @ 30 fps. Music is 150 BPM, so one beat = 12 frames.
// Beats:  0-24 riser + speed lines | 24 Haiko bursts in | 48 Iiena bursts in | 72 VS clash
//         96-120 letters H U N C H fly in (one pop each) | 156-168 arrow legs fly | 168 SLAM: logo built
//         170-190 frame draws | 192 sparkle | 198 tagline | 204-300 girls cheer, logo holds.
// Rule: when both girls are on screen they face each other (Haiko left facing right, Iiena right facing left).
import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing, random } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";

const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["800"] });

const C = { ink: "#150b22", grape: "#2b1844", frame: "#c6a4ff", yes: "#7cf5c9", no: "#ff5ea8", lemon: "#fff36b", bar: "#fff4fb" };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const BEAT = 12, ONE = 24;               // first downbeat at frame 24
export const INTRO_FRAMES = 300;

/** 1 on every beat, decaying to 0 before the next one (after the first downbeat). */
const pulse = (f: number) => (f < ONE ? 0 : Math.exp(-(((f - ONE) % BEAT) / BEAT) * 5));
const sp = (f: number, at: number, fps: number, damping = 12, stiffness = 140) => spring({ frame: f - at, fps, config: { damping, stiffness } });

// ---------- final lockup layout (logo left, word right, centred together) ----------
const LOGO = 300, GAP = 44, WORD_PX = 230, WORD_W = 800;    // WORD_W = measured width of HUNCH at WORD_PX
const LOCK_W = LOGO + GAP + WORD_W, LOCK_Y = 420;
const LOGO_CX = 960 - LOCK_W / 2 + LOGO / 2;
const WORD_CX = 960 - LOCK_W / 2 + LOGO + GAP + WORD_W / 2;

// ---------- background ----------
const Backdrop: React.FC = () => {
  const f = useCurrentFrame();
  const split = interpolate(f, [20, 30, 88, 100], [0, 1, 1, 0.35], clamp);
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `repeating-linear-gradient(-35deg, ${C.grape} 0 46px, ${C.ink} 46px 92px)`, opacity: 0.5, transform: `translateX(${(f * 2.2) % 112}px) scale(1.25)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 18% 70%, rgba(124,245,201,${0.32 * split}), transparent 45%), radial-gradient(circle at 82% 70%, rgba(255,94,168,${0.32 * split}), transparent 45%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 40%, rgba(198,164,255,${0.14 + pulse(f) * 0.08}), transparent 60%)` }} />
    </AbsoluteFill>
  );
};

/** Anime speed lines bursting from a point; redrawn every 2 frames so they flicker. */
const SpeedLines: React.FC<{ strength: number; cx?: number; cy?: number }> = ({ strength, cx = 960, cy = 540 }) => {
  const f = useCurrentFrame();
  if (strength <= 0.01) return null;
  const seed = Math.floor(f / 2);
  const lines = Array.from({ length: 70 }, (_, i) => {
    const a = (i / 70) * Math.PI * 2 + random(`a${i}-${seed}`) * 0.08;
    const r0 = 330 + random(`r${i}-${seed}`) * 260;
    const r1 = 1400;
    const w = 2 + random(`w${i}-${seed}`) * 9;
    return { a, r0, r1, w };
  });
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: strength }}>
      {lines.map((l, i) => {
        const x0 = cx + Math.cos(l.a) * l.r0, y0 = cy + Math.sin(l.a) * l.r0;
        const x1 = cx + Math.cos(l.a - 0.012) * l.r1, y1 = cy + Math.sin(l.a - 0.012) * l.r1;
        const x2 = cx + Math.cos(l.a + 0.012) * l.r1, y2 = cy + Math.sin(l.a + 0.012) * l.r1;
        return <polygon key={i} points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`} fill={i % 3 === 0 ? C.frame : C.bar} opacity={0.18 + (l.w / 11) * 0.4} />;
      })}
    </svg>
  );
};

// ---------- the girls ----------
type Pose = { at: number; src: string };
const poseAt = (poses: Pose[], f: number) => [...poses].reverse().find((p) => f >= p.at) ?? poses[0];

/** A girl that bursts in, hops on every pose change, bobs on the beat, then shrinks to her corner. */
const Girl: React.FC<{ who: "haiko" | "iiena"; poses: Pose[]; enter: number }> = ({ who, poses, enter }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < enter - 2) return null;
  const left = who === "haiko";
  const inn = sp(f, enter, fps, 10, 120);
  const toCorner = interpolate(f, [88, 100], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const height = interpolate(toCorner, [0, 1], [680, 470]);
  const side = interpolate(toCorner, [0, 1], [150, 30]);
  const p = poseAt(poses, f);
  const since = f - p.at;
  const hop = since >= 0 && since < 14 ? Math.sin((since / 14) * Math.PI) * 60 : 0;           // little jump on each new pose
  const squash = since >= 0 && since < 8 ? 1 - Math.sin((since / 8) * Math.PI) * 0.07 : 1;     // squash on the landing
  const bob = pulse(f) * 10;
  const tilt = Math.sin(f * 0.21 + (left ? 0 : 2)) * 2.2;
  const offX = (1 - inn) * (left ? -1100 : 1100);
  return (
    <div style={{
      position: "absolute", bottom: -24, [left ? "left" : "right"]: side, height,
      transform: `translateX(${offX}px) translateY(${-hop - bob}px) rotate(${(1 - inn) * (left ? -25 : 25) + tilt}deg) scaleX(${2 - squash}) scaleY(${squash})`,
      transformOrigin: "bottom center",
      filter: "drop-shadow(0 16px 34px rgba(0,0,0,.55))",
    }}>
      <Img src={staticFile(`img/${p.src}.webp`)} style={{ height: "100%" }} />
    </div>
  );
};

/** Anime-style character name plate that slashes in from one side. */
const Plate: React.FC<{ from: number; to: number; side: "left" | "right"; name: string; tag: string; color: string; y: number }> = ({ from, to, side, name, tag, color, y }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < from || f > to + 10) return null;
  const inn = sp(f, from, fps, 14, 170);
  const out = interpolate(f, [to, to + 10], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const dir = side === "left" ? -1 : 1;
  const x = (1 - inn) * dir * 1400 + out * dir * 1400;
  const letters = name.split("");
  return (
    <div style={{ position: "absolute", top: y, [side]: -60, width: 1180, height: 170, transform: `translateX(${x}px) skewX(-14deg)`, background: color, borderRadius: 18,
      display: "flex", alignItems: "center", justifyContent: side === "left" ? "flex-end" : "flex-start", padding: "0 90px", gap: 26, boxShadow: "0 14px 0 rgba(0,0,0,.35)" }}>
      {side === "right" && <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 34, color: C.ink, background: C.bar, borderRadius: 10, padding: "6px 14px" }}>{tag}</span>}
      <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 130, color: C.ink, letterSpacing: -2, lineHeight: 1 }}>
        {letters.map((ch, i) => {
          const s = sp(f, from + 3 + i * 2, fps, 9, 200);
          return <span key={i} style={{ display: "inline-block", transform: `translateY(${(1 - s) * 80}px) scale(${0.4 + s * 0.6})`, opacity: s }}>{ch}</span>;
        })}
      </span>
      {side === "left" && <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 34, color: C.ink, background: C.bar, borderRadius: 10, padding: "6px 14px" }}>{tag}</span>}
    </div>
  );
};

/** VS clash between the two girls. */
const Clash: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < 72 || f > 98) return null;
  const s = sp(f, 72, fps, 8, 220);
  const out = interpolate(f, [88, 98], [1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 300, display: "flex", justifyContent: "center", opacity: out }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 260, color: C.lemon, transform: `scale(${1 + 2 * Math.max(0, 1 - s) + (s > 1 ? (s - 1) * 0.6 : 0)}) rotate(-8deg)`, WebkitTextStroke: `10px ${C.ink}`, paintOrder: "stroke", textShadow: `10px 12px 0 ${C.no}, -10px -6px 0 ${C.yes}` }}>VS</div>
    </div>
  );
};

// ---------- flying letters ----------
const WORD = "HUNCH".split("");
const LAND = [96, 102, 108, 114, 120];                    // eighth notes: one pop each
const FROM = [[-1300, -700, -540], [0, 900, 420], [1300, -700, 600], [-1400, 200, -400], [1400, 300, 500]]; // dx, dy, spin deg
const SHADOW = [C.yes, C.no, C.lemon, C.frame, C.yes];
const FLY = 11;                                            // frames in the air

const Letters: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < LAND[0] - FLY) return null;
  // centre stage while flying, then glide into the lockup spot beside the logo
  const move = interpolate(f, [144, 162], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const scale = interpolate(move, [0, 1], [1.25, 1]);
  const cx = interpolate(move, [0, 1], [960, WORD_CX]);
  const cy = interpolate(move, [0, 1], [470, LOCK_Y]);
  const swoosh = interpolate(f, [184, 196], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const spark = sp(f, 192, fps, 7, 180);
  return (
    <div style={{ position: "absolute", left: cx, top: cy, transform: `translate(-50%, -50%) scale(${scale})` }}>
      <div style={{ position: "relative", whiteSpace: "nowrap", fontFamily: DISPLAY, fontWeight: 800, fontSize: WORD_PX, lineHeight: 1, color: C.bar, letterSpacing: -WORD_PX * 0.02, transform: "skewX(-10deg)" }}>
        {WORD.map((ch, i) => {
          const t0 = LAND[i] - FLY;
          const k = interpolate(f, [t0, LAND[i]], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
          const [dx, dy, rot] = FROM[i];
          const landed = f - LAND[i];
          const squash = landed >= 0 && landed < 9 ? 1 - Math.sin((landed / 9) * Math.PI) * 0.22 : 1;
          // letters do a little Mexican wave on the beat once all have landed (stops before the logo build)
          const wave = f >= 124 && f < 156 ? Math.max(0, Math.sin(((f - 124) / BEAT) * Math.PI * 2 - i * 0.9)) * 26 : 0;
          const style = (g: number): React.CSSProperties => ({
            position: g === 0 ? "relative" : "absolute", left: 0, top: 0, display: "inline-block",
            transform: `translate(${dx * (1 - k) * (1 + g * 0.12)}px, ${dy * (1 - k) * (1 + g * 0.12) - wave}px) rotate(${rot * (1 - k)}deg) scale(${(1 + (1 - k) * 1.6) * (2 - squash)}, ${(1 + (1 - k) * 1.6) * squash})`,
            transformOrigin: "50% 90%",
            opacity: g === 0 ? (f >= t0 ? 1 : 0) : (k < 1 && f >= t0 ? 0.28 / g : 0),
            textShadow: `0 ${Math.round(WORD_PX * 0.05)}px 0 ${SHADOW[i]}`,
          });
          return (
            <span key={i} style={{ position: "relative", display: "inline-block" }}>
              <span style={style(0)}>{ch}</span>
              <span style={style(1)}>{ch}</span>
              <span style={style(2)}>{ch}</span>
            </span>
          );
        })}
        <div style={{ position: "absolute", left: WORD_PX * 0.06, right: -WORD_PX * 0.05, bottom: -WORD_PX * 0.12, height: WORD_PX * 0.11, background: C.frame, borderRadius: 99, transform: `rotate(-2deg) scaleX(${swoosh})`, transformOrigin: "left center" }} />
        <div style={{ position: "absolute", right: -WORD_PX * 0.26, top: -WORD_PX * 0.12, fontSize: WORD_PX * 0.34, color: C.lemon, transform: `scale(${f >= 192 ? spark * (1 + pulse(f) * 0.15) : 0}) rotate(${(1 - spark) * 180 + f * 1.5}deg)` }}>✦</div>
      </div>
    </div>
  );
};

// ---------- logo build ----------
const LEAN = Math.tan((9 * Math.PI) / 180);
const pts = (p: number[][]) => p.map(([x, y]) => `${(x - (y - 60) * LEAN).toFixed(1)},${y}`).join(" ");
const YES_LEG = pts([[26, 96], [26, 47], [15, 47], [34, 18], [53, 47], [42, 47], [42, 96]]);
const NO_LEG = pts([[78, 24], [78, 73], [67, 73], [86, 102], [105, 73], [94, 73], [94, 24]]);
const BAR = pts([[40, 53], [80, 53], [80, 67], [40, 67]]);
const SLAM = 168;

const LogoBuild: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < 150) return null;
  const yes = interpolate(f, [156, 166], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) });   // 1 = far away
  const no = interpolate(f, [160, SLAM], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) });
  const bar = f >= SLAM ? sp(f, SLAM, fps, 9, 260) : 0;
  const draw = interpolate(f, [170, 190], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const beatPop = f >= 204 ? 1 + pulse(f) * 0.035 : 1;
  const ghost = (pt: string, col: string, dy: number, g: number) => (
    <polygon points={pt} fill={col} stroke={col} transform={`translate(0 ${dy * (1 + g * 0.25)})`} opacity={g === 0 ? 1 : dy === 0 ? 0 : 0.3 / g} />
  );
  return (
    <div style={{ position: "absolute", left: LOGO_CX - LOGO / 2, top: LOCK_Y - LOGO / 2, width: LOGO, height: LOGO, transform: `scale(${beatPop})` }}>
      <svg width={LOGO} height={LOGO} viewBox="0 0 120 120" style={{ overflow: "visible" }}>
        <rect x="5" y="5" width="110" height="110" rx="30" fill={C.ink} opacity={draw} />
        <rect x="5" y="5" width="110" height="110" rx="30" fill="none" stroke={C.frame} strokeWidth="6" strokeDasharray="389" strokeDashoffset={389 * (1 - draw)} strokeLinecap="round" />
        <g strokeLinejoin="round" strokeWidth="5">
          <g transform={`translate(60 60) scale(${bar} 1) translate(-60 -60)`}><polygon points={BAR} fill={C.bar} stroke={C.bar} /></g>
          {[2, 1, 0].map((g) => <React.Fragment key={`y${g}`}>{f >= 156 && ghost(YES_LEG, C.yes, yes * 700, g)}</React.Fragment>)}
          {[2, 1, 0].map((g) => <React.Fragment key={`n${g}`}>{f >= 160 && ghost(NO_LEG, C.no, -no * 700, g)}</React.Fragment>)}
        </g>
      </svg>
    </div>
  );
};

/** Impact: white flash + lavender shockwave ring at the slam. */
const Impact: React.FC<{ at: number; x: number; y: number }> = ({ at, x, y }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < 0 || t > 22) return null;
  const ring = interpolate(t, [0, 22], [0.2, 4.2], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <>
      <AbsoluteFill style={{ background: C.bar, opacity: interpolate(t, [0, 7], [0.75, 0], clamp) }} />
      <div style={{ position: "absolute", left: x - 200, top: y - 200, width: 400, height: 400, borderRadius: "50%", border: `${interpolate(t, [0, 22], [40, 2], clamp)}px solid ${C.frame}`, transform: `scale(${ring})`, opacity: interpolate(t, [8, 22], [1, 0], clamp) }} />
    </>
  );
};

const Tagline: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < 198) return null;
  const words = ["Know", "what", "you're", "betting", "on."];
  return (
    <div style={{ position: "absolute", top: 600, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 18, fontFamily: DISPLAY, fontWeight: 800, fontSize: 64 }}>
      {words.map((w, i) => {
        const s = sp(f, 198 + i * 3, fps, 10, 190);
        return <span key={i} style={{ display: "inline-block", color: w === "betting" ? C.lemon : C.bar, transform: `translateY(${(1 - s) * 60}px) scale(${0.5 + s * 0.5})`, opacity: s }}>{w}</span>;
      })}
    </div>
  );
};

// ---------- whole intro ----------
const HAIKO: Pose[] = [
  { at: 24, src: "haiko-07-jump" }, { at: 40, src: "haiko-01-cheer" }, { at: 72, src: "haiko-21-determined" },
  { at: 100, src: "haiko-03-point-wink" }, { at: SLAM, src: "haiko-07-jump" }, { at: 204, src: "haiko-01-cheer" }, { at: 240, src: "haiko-02-thumbs-up" },
];
// Iiena only uses left-facing art (the img/left set is her own art turned, badge kept readable; never CSS-mirror her)
const IIENA: Pose[] = [
  { at: 48, src: "left/iiena-02-tongue-wink" }, { at: 62, src: "left/iiena-01-smirk" }, { at: 72, src: "left/iiena-04-arms-crossed" },
  { at: 100, src: "left/iiena-21-thinking" }, { at: SLAM, src: "iiena-09-point-laugh" }, { at: 216, src: "iiena-08-shrug-told-you" }, { at: 252, src: "left/iiena-01-smirk" },
];

const SFX: { at: number; file: string; vol: number }[] = [
  { at: 20, file: "sfx/whoosh", vol: 0.6 }, { at: 24, file: "intro/bloop", vol: 0.8 }, { at: 26, file: "sfx/whoosh", vol: 0.35 },
  { at: 44, file: "sfx/whoosh", vol: 0.6 }, { at: 48, file: "intro/bloop", vol: 0.8 }, { at: 50, file: "sfx/whoosh", vol: 0.35 },
  { at: 72, file: "intro/clash", vol: 0.75 }, { at: 86, file: "sfx/whoosh", vol: 0.45 },
  ...LAND.map((at, i) => ({ at, file: `intro/pop${i + 1}`, vol: 0.85 })),
  ...LAND.map((at) => ({ at: at - 8, file: "sfx/whoosh", vol: 0.18 })),
  { at: 154, file: "sfx/whoosh", vol: 0.55 }, { at: 158, file: "sfx/whoosh", vol: 0.55 },
  { at: SLAM, file: "sfx/stamp", vol: 0.8 }, { at: 192, file: "sfx/chime", vol: 0.55 },
  ...[198, 201, 204, 207, 210].map((at) => ({ at, file: "sfx/pop", vol: 0.3 })),
  { at: 204, file: "intro/pop3", vol: 0.4 }, { at: 216, file: "intro/pop4", vol: 0.4 }, { at: 240, file: "intro/pop5", vol: 0.4 }, { at: 252, file: "intro/pop2", vol: 0.4 },
];

export const Intro: React.FC<{ end?: number }> = ({ end = INTRO_FRAMES }) => {
  const f = useCurrentFrame();
  const shake = (at: number, amt: number) => (f >= at && f < at + 10 ? Math.sin(f * 4.3) * amt * (1 - (f - at) / 10) : 0);
  const sx = shake(72, 18) + shake(SLAM, 26) + LAND.reduce((s, a) => s + shake(a, 5), 0);
  const sy = shake(72 + 1, 12) + shake(SLAM + 1, 18);
  const push = interpolate(f, [0, INTRO_FRAMES], [1, 1.05]);
  const lines = interpolate(f, [0, 8, 20, 24, 30, 70, 76, 96], [0, 0.5, 0.9, 1, 0.45, 0.4, 1, 0], clamp) + (f >= SLAM && f < SLAM + 18 ? interpolate(f, [SLAM, SLAM + 18], [1, 0]) : 0);
  const fadeIn = interpolate(f, [0, 6], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <AbsoluteFill style={{ opacity: fadeIn, transform: `translate(${sx}px, ${sy}px) scale(${push})` }}>
        <Backdrop />
        <SpeedLines strength={lines} cy={f >= SLAM ? LOCK_Y : 540} cx={f >= SLAM ? LOGO_CX : 960} />
        <Plate from={26} to={66} side="left" name="HAIKO" tag="TEAM YES" color={C.yes} y={40} />
        <Plate from={50} to={66} side="right" name="IIENA" tag="TEAM NO" color={C.no} y={225} />
        <Girl who="haiko" poses={HAIKO} enter={24} />
        <Girl who="iiena" poses={IIENA} enter={48} />
        <Clash />
        <Letters />
        <LogoBuild />
        <Tagline />
        <Impact at={72} x={960} y={420} />
        <Impact at={SLAM} x={LOGO_CX} y={LOCK_Y} />
      </AbsoluteFill>
      <Audio src={staticFile("intro/music.wav")} volume={(fr) => interpolate(fr, [end - 20, end], [0.62, 0], clamp)} />
      {SFX.map((s, i) => (
        <Sequence key={i} from={s.at} durationInFrames={60}><Audio src={staticFile(`${s.file}.wav`)} volume={s.vol} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
