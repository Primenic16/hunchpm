// The Hunch engine: the part of HUNCH no other prediction market has.
//
// 1. Hunch Check (in the bet slip): before you bet, say what YOU think the chance is.
//    HUNCH compares it with the market's price and shows your edge, what it means over
//    10 replays, your expected value, and a stake sized like a pro would (quarter-Kelly, max 5%).
// 2. Hunch Score (in My bets): every hunch is saved with the bet. Once bets settle, HUNCH
//    scores how well-calibrated you are against the market itself (Brier score, lower = better).
// 3. Tilt Guard: chasing losses, rapid-fire betting or a huge share of your bankroll on one
//    pick, and Iiena steps in and offers a cool-off. You can always override it.
import { useEffect, useMemo, useState } from "react";
import type { BetRecord } from "./bets";
import { sfx } from "./sfx";

const FACE = {
  haiko: "/mascots/stickers-v2/haiko/haiko-21-determined.webp",
  iiena: "/mascots/stickers-v2/iiena-left/iiena-21-thinking.webp",
};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const money = (n: number) => `${n < 0 ? "-" : "+"}$${Math.abs(n).toFixed(2)}`;

/** Pro stake for a hunch: quarter-Kelly, never more than 5% of the bankroll. 0 = no edge, don't bet. */
export function kellyStake(hunch: number, mult: number, bankroll: number) {
  if (mult <= 1 || bankroll <= 0) return 0;
  const f = (hunch * mult - 1) / (mult - 1); // full Kelly fraction for a bet paying `mult` per $1
  if (f <= 0) return 0;
  return Math.max(1, Math.floor(bankroll * Math.min(0.05, f / 4)));
}

// ---------------- 1. Hunch Check ----------------
export function HunchCheck({ odds, sideLabel, side, hunch, setHunch, stake, setStake, mult, bankroll, disabled }: {
  odds: number; sideLabel: string; side: "yes" | "no";
  hunch: number | null; setHunch: (h: number | null) => void;
  stake: number; setStake: (n: number) => void; mult: number; bankroll: number; disabled?: boolean;
}) {
  // same rounding as the side buttons: the NO side is 100 minus the rounded YES price, so the numbers always match
  const mPct = clamp(side === "no" ? 100 - Math.round((1 - odds) * 100) : Math.round(odds * 100), 1, 99);
  const hPct = hunch === null ? mPct : clamp(Math.round(hunch * 100), 1, 99);
  const touched = hunch !== null;
  const edge = hPct - mPct;
  const h = hPct / 100;
  const ev = stake * (h * mult - 1);
  const pro = kellyStake(h, mult, bankroll);
  const mTen = Math.round(mPct / 10), yTen = Math.round(h * 10);
  const who = !touched || edge > 0 ? "haiko" : "iiena";
  const say = !touched
    ? `Drag the slider to what YOU think. Right now you'd pay ${mPct}% for ${sideLabel}.`
    : edge >= 5 ? `You see ${edge} points the market missed. That's a real hunch.`
    : edge > 0 ? `Thin edge, ${edge} point${edge === 1 ? "" : "s"}. If you play, play small.`
    : edge === 0 ? "You agree with the market. No edge, so this one's just for fun."
    : `You think ${hPct}%, but you'd pay ${mPct}%. That's ${-edge} points too expensive. Skip it, or take the other side.`;

  return (
    <div className={`hunch ${side} ${touched ? "set" : ""}`}>
      <div className="hc-head">
        <span className="hc-title">HUNCH CHECK</span>
        <span className="hc-sub">what do <em>you</em> think?</span>
        {touched && <button className="hc-reset" onClick={() => { sfx.chip(); setHunch(null); }} disabled={disabled}>reset</button>}
      </div>

      <div className="hc-slider">
        <div className="hc-nums">
          <span><small>Market</small><b className="mono">{mPct}%</b></span>
          {touched ? <span className={`hc-edge ${edge > 0 ? "up" : edge < 0 ? "down" : ""}`}>{edge > 0 ? "+" : ""}{edge} pts edge</span> : <span className="hc-hint">drag ↔</span>}
          <span className="r"><small>You</small><b className="mono">{hPct}%</b></span>
        </div>
        <div className="hc-track">
          <input type="range" min={1} max={99} value={hPct} disabled={disabled} aria-label={`Your chance for ${sideLabel}`}
            style={{ ["--h" as string]: `${hPct}%`, ["--m" as string]: `${mPct}%` }}
            onChange={(e) => setHunch(Number(e.target.value) / 100)}
            onPointerUp={() => sfx.chip()} />
          <i className="hc-mark" style={{ left: `calc(${mPct}% + ${(50 - mPct) * 0.16}px)` }} aria-hidden />
        </div>
      </div>

      <div className="hc-ten" aria-label={`Played 10 times: market says ${sideLabel} wins ${mTen}, you say ${yTen}`}>
        <span className="hc-ten-l">Play it 10×</span>
        <span className="hc-pips">
          {Array.from({ length: 10 }, (_, i) => {
            const k = i < Math.min(mTen, yTen) ? "both" : i < yTen ? "you" : i < mTen ? "mkt" : "";
            return <i key={i} className={k} />;
          })}
        </span>
        <span className="hc-ten-r mono">{touched ? `${(hPct / 10).toFixed(1)} vs ${(mPct / 10).toFixed(1)}` : `${(mPct / 10).toFixed(1)} wins`}</span>
      </div>

      <div className={`hc-say ${who}`}>
        <img src={FACE[who]} alt="" />
        <p>{say}</p>
      </div>

      {touched && (
        <div className="hc-out">
          <div><small>Expected value</small><b className={`mono ${ev >= 0 ? "up" : "down"}`}>{money(ev)}</b></div>
          <div><small>Pro stake</small><b className="mono">{pro > 0 ? `$${pro}` : "skip"}</b></div>
          <button className="btn small ghost" disabled={disabled || pro <= 0 || pro === stake} onClick={() => { sfx.coin(); setStake(pro); }}
            title="Quarter-Kelly: the bet size pros use, capped at 5% of your coins">
            {pro <= 0 ? "No edge" : pro === stake ? "✓ Sized" : `Use $${pro}`}
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------- 2. Hunch Score ----------------
export type Settled = "WON" | "LOST" | "OPEN" | "CASHED OUT";

export function HunchScore({ bets, statusOf }: { bets: BetRecord[]; statusOf: (b: BetRecord) => Settled }) {
  const s = useMemo(() => {
    const withH = bets.filter((b) => typeof b.hunch === "number");
    const done = withH.map((b) => ({ b, st: statusOf(b) })).filter((x) => x.st === "WON" || x.st === "LOST");
    const o = (x: { st: Settled }) => (x.st === "WON" ? 1 : 0);
    const you = done.length ? done.reduce((a, x) => a + (x.b.hunch! - o(x)) ** 2, 0) / done.length : null;
    const mkt = done.length ? done.reduce((a, x) => a + (x.b.odds - o(x)) ** 2, 0) / done.length : null;
    const edges = withH.map((b) => b.hunch! - b.odds);
    const avgEdge = edges.length ? edges.reduce((a, e) => a + e, 0) / edges.length : 0;
    return { logged: withH.length, done, you, mkt, avgEdge, open: withH.length - done.length };
  }, [bets, statusOf]);

  const skill = s.you !== null && s.mkt ? (s.mkt - s.you) / s.mkt : null; // >0: your hunches beat the market's prices
  const need = 3;
  const verdict = skill === null ? null
    : s.done.length < need ? `Early read after ${s.done.length} settled. Scores firm up at ${need}.`
    : skill > 0.05 ? "Your hunches beat the market's prices. Trust them, and size them properly."
    : skill > -0.05 ? "You're about as sharp as the market. Bet only where you see a clear edge."
    : "The market's prices beat your hunches so far. Bet smaller until your score turns.";

  return (
    <section className="hscore">
      <div className="hs-top">
        <div>
          <span className="hs-k">HUNCH SCORE</span>
          <h4>How good are your hunches?</h4>
        </div>
        <div className={`hs-big mono ${skill === null ? "" : skill >= 0 ? "up" : "down"}`}>
          {skill === null ? "--" : `${skill >= 0 ? "+" : ""}${Math.round(skill * 100)}`}
          <small>{skill === null ? "no score yet" : "vs market"}</small>
        </div>
      </div>
      {s.logged === 0 ? (
        <p className="hs-empty">Set a hunch on your next bet with the Hunch Check slider. Once it settles, HUNCH scores your read against the market's own odds.</p>
      ) : (
        <>
          <dl className="hs-kpis">
            <div><dt>Hunches</dt><dd className="mono">{s.logged}</dd></div>
            <div><dt>Settled</dt><dd className="mono">{s.done.length}</dd></div>
            <div><dt>Avg edge you saw</dt><dd className={`mono ${s.avgEdge >= 0 ? "up" : "down"}`}>{s.avgEdge >= 0 ? "+" : ""}{Math.round(s.avgEdge * 100)} pts</dd></div>
            <div><dt>Your error / market</dt><dd className="mono">{s.you === null ? "--" : `${s.you.toFixed(2)} / ${s.mkt!.toFixed(2)}`}</dd></div>
          </dl>
          <p className="hs-verdict">{verdict ?? `${s.open} hunch${s.open === 1 ? "" : "es"} waiting to settle. Your score appears after the first result.`}</p>
          <ul className="hs-log">
            {bets.filter((b) => typeof b.hunch === "number").slice(0, 5).map((b) => {
              const st = statusOf(b);
              return (
                <li key={b.id}>
                  <span className="hl-q">{b.sideLabel} <small>{b.q}</small></span>
                  <span className="hl-n mono">you {Math.round(b.hunch! * 100)}% · mkt {Math.round(b.odds * 100)}%</span>
                  <span className={`hl-st ${st === "WON" ? "up" : st === "LOST" ? "down" : ""}`}>{st}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <small className="rs-fine">Brier score: the average of (your chance − what happened)². 0 is perfect. The market gets the same test with the price you paid.</small>
    </section>
  );
}

// ---------------- 3. Tilt Guard ----------------
const COOL_KEY = "hunch-cooloff-until";
export type Tilt = { kind: "chase" | "rapid" | "allin"; text: string } | null;

/** Looks at your recent bets and this stake. Returns why you might be on tilt, or null. */
export function tiltOf(bets: BetRecord[], statusOf: (b: BetRecord) => Settled, stake: number, bankroll: number): Tilt {
  const now = Date.now();
  if (bankroll > 0 && stake >= bankroll * 0.25 && stake >= 20)
    return { kind: "allin", text: `That's ${Math.round((stake / bankroll) * 100)}% of everything you've got on one pick. Pros keep it under 5%.` };
  const recent = bets.filter((b) => now - b.at < 10 * 60_000);
  if (recent.length >= 3) return { kind: "rapid", text: `${recent.length} bets in the last 10 minutes. Fast betting is how good nights go bad.` };
  const settled = bets.map((b) => statusOf(b)).filter((s) => s === "WON" || s === "LOST");
  const lossRun = settled.findIndex((s) => s !== "LOST");
  const losses = lossRun === -1 ? settled.length : lossRun;
  const avg = bets.length ? bets.slice(0, 10).reduce((a, b) => a + b.stake, 0) / Math.min(10, bets.length) : 0;
  if (losses >= 2 && avg > 0 && stake >= avg * 2)
    return { kind: "chase", text: `${losses} losses in a row, and this bet is ${(stake / avg).toFixed(1)}× your usual size. That's chasing.` };
  return null;
}

export function coolLeft(): number {
  try { return Math.max(0, Number(localStorage.getItem(COOL_KEY) || 0) - Date.now()); } catch { return 0; }
}
export function startCool(mins = 10) { try { localStorage.setItem(COOL_KEY, String(Date.now() + mins * 60_000)); } catch {} }
export function endCool() { try { localStorage.removeItem(COOL_KEY); } catch {} }

export function useCoolOff() {
  const [left, setLeft] = useState(coolLeft);
  useEffect(() => { const i = setInterval(() => setLeft(coolLeft()), 1000); return () => clearInterval(i); }, []);
  return { left, start: () => { startCool(); setLeft(coolLeft()); }, end: () => { endCool(); setLeft(0); } };
}

export function TiltGuard({ tilt, onCool, onIgnore }: { tilt: NonNullable<Tilt>; onCool: () => void; onIgnore: () => void }) {
  return (
    <div className={`tilt ${tilt.kind}`} role="alert">
      <img src={FACE.iiena} alt="" />
      <div>
        <b>Iiena · tilt check</b>
        <p>{tilt.text}</p>
        <div className="tilt-btns">
          <button className="btn small warn" onClick={() => { sfx.whoosh(); onCool(); }}>Cool off 10 min</button>
          <button className="btn small ghost" onClick={() => { sfx.click(); onIgnore(); }}>I'm sure</button>
        </div>
      </div>
    </div>
  );
}

export function CoolOff({ left, onEnd }: { left: number; onEnd: () => void }) {
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="cool">
      <b className="mono">{m}:{String(s).padStart(2, "0")}</b>
      <p>Cooling off. Betting reopens when the clock runs out. Research and combos still work.</p>
      <button className="hc-reset" onClick={() => { if (confirm("End your cool-off early?")) { sfx.click(); onEnd(); } }}>end early</button>
    </div>
  );
}

// ---------- 4. The Sharpest board (leaderboard): ranked by how good your hunches are, not by money ----------
type SharpRow = { wallet: string; handle: string | null; verified: boolean; avatar: string | null; n: number; open: number; skill: number | null; rank?: number };
export function SharpBoard({ wallet }: { wallet: string }) {
  const [d, setD] = useState<{ rows: SharpRow[]; me: SharpRow | null; players: number } | null>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let dead = false;
    const go = () => fetch(`/api/hunchboard?wallet=${wallet}`).then((r) => r.json()).then((j) => { if (!dead && j.rows) setD(j); }).catch(() => {});
    go(); const t = setInterval(go, 60_000); return () => { dead = true; clearInterval(t); };
  }, [wallet]);
  const name = (r: SharpRow) => r.handle ? `@${r.handle}` : `${r.wallet.slice(0, 4)}…${r.wallet.slice(-4)}`;
  const sk = (r: SharpRow) => r.skill === null ? "--" : `${r.skill >= 0 ? "+" : ""}${Math.round(r.skill * 100)}`;
  return (
    <section className="sharp">
      <button className="sharp-head" aria-expanded={open} onClick={() => { sfx.chip(); setOpen((o) => !o); }}>
        <span className="hs-k">THE SHARPEST</span>
        <b>Ranked by how good your hunches are, not by money</b>
        <i>{open ? "▴" : "▾"}</i>
      </button>
      {open && (!d ? <p className="sharp-empty">Loading…</p> : d.rows.length === 0 ? (
        <p className="sharp-empty">No hunch has settled yet. Set one with the Hunch Check slider on your next bet: the first sharp caller tops this board.{d.me?.open ? ` You have ${d.me.open} hunch${d.me.open === 1 ? "" : "es"} waiting.` : ""}</p>
      ) : (
        <ol className="sharp-list">
          {d.rows.slice(0, 10).map((r) => (
            <li key={r.wallet} className={r.wallet === wallet ? "mine" : ""}>
              <span className="sl-r mono">#{r.rank}</span>
              <span className="sl-n">{r.avatar && <img src={r.avatar} alt="" />}{name(r)}{r.n < 3 && <small>provisional</small>}</span>
              <span className="sl-c mono">{r.n} settled</span>
              <span className={`sl-s mono ${(r.skill ?? 0) >= 0 ? "up" : "down"}`}>{sk(r)}</span>
            </li>
          ))}
        </ol>
      ))}
      {open && <small className="rs-fine">Score = how much smaller your Brier error is than the market's, on the same settled picks. Above 0 means you call it better than the crowd.</small>}
    </section>
  );
}

// ---------- 5. "New" banner on home, so first-time visitors (and judges) find the Hunch engine ----------
const NEW_KEY = "hunch-new-engine-v1";
export function HunchNews({ onTry }: { onTry: (() => void) | null }) {
  const [hide, setHide] = useState(() => { try { return localStorage.getItem(NEW_KEY) === "1"; } catch { return false; } });
  if (hide) return null;
  const close = () => { sfx.click(); setHide(true); try { localStorage.setItem(NEW_KEY, "1"); } catch {} };
  return (
    <section className="hnews" aria-label="New on HUNCH">
      <img src={FACE.haiko} alt="" />
      <div className="hn-t">
        <span className="hs-k">NEW · ONLY ON HUNCH</span>
        <b>Tell us your odds. We'll tell you if you're sharp.</b>
        <p><em>Hunch Check</em> shows your edge and sizes your bet like a pro. <em>Hunch Score</em> grades your calls against the market. <em>Tilt Guard</em> stops you chasing losses.</p>
      </div>
      <div className="hn-b">
        {onTry && <button className="btn yes small" onClick={() => { sfx.whoosh(); onTry(); }}>Try it</button>}
        <button className="hc-reset" onClick={close}>got it</button>
      </div>
    </section>
  );
}
