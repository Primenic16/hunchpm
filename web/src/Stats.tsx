// Bet analytics: how you're really doing. Return on what you bet, where you leak money,
// favourites vs underdogs, and whether your stake sizes fit your bankroll.
import { useEffect, useState } from "react";

interface Row { key: string; label: string; n: number; wins: number; staked: number; pnl: number; roi: number }
interface Stats {
  settled: number; open: number; wins: number; winRate: number; staked: number; pnl: number; roi: number; openStake: number;
  combos: { n: number; settled: number; won: number; pnl: number };
  byCat: Row[]; byOdds: Row[];
  money: { bankroll: number; avgStake: number; maxStake: number; avgPct: number; bigBets: number; bets: number };
  streak: { n: number; win: boolean } | null;
  best: { q: string; pnl: number } | null; worst: { q: string; pnl: number } | null;
  tips: { kind: "leak" | "edge" | "money" | "info"; text: string }[];
}

const money = (n: number) => `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}%`;
const TIP_ICON = { leak: "🩸", edge: "🎯", money: "💼", info: "💡" } as const;

export function StatsView({ wallet, onFind }: { wallet: string; onFind: () => void }) {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    const go = () => fetch(`/api/stats?wallet=${wallet}`).then((r) => r.json()).then((j) => { if (!dead) { if (j.error) setErr(j.error); else setS(j); } }).catch(() => !dead && setErr("Couldn't load your stats"));
    go(); const t = setInterval(go, 60_000); return () => { dead = true; clearInterval(t); };
  }, [wallet]);

  if (err) return <div className="slip-err">{err}</div>;
  if (!s) return <div className="rs-loading">Crunching your bets…</div>;
  if (s.settled + s.open + s.combos.n === 0) {
    return <div className="bag-empty"><div className="empty-face">📈</div><p>Your stats show up after your first bet: return, leaks, and how you size your bets.</p><button className="btn" onClick={onFind}>Find a market</button></div>;
  }
  const maxAbs = Math.max(1, ...s.byCat.map((c) => Math.abs(c.pnl)));
  const sizeOk = s.money.avgPct <= 0.05;

  return (
    <div className="stats">
      <div className="st-kpis">
        <div><dt>Profit</dt><dd className={s.pnl + s.combos.pnl >= 0 ? "up" : "down"}>{money(s.pnl + s.combos.pnl)}</dd></div>
        <div><dt>Return</dt><dd className={s.roi >= 0 ? "up" : "down"}>{s.staked ? pct(s.roi) : "-"}</dd></div>
        <div><dt>Win rate</dt><dd>{s.settled ? `${Math.round(s.winRate * 100)}%` : "-"}</dd></div>
        <div><dt>Streak</dt><dd className={s.streak ? (s.streak.win ? "up" : "down") : ""}>{s.streak ? `${s.streak.n}${s.streak.win ? "W" : "L"}` : "-"}</dd></div>
      </div>
      <p className="st-sub">{s.settled} finished bet{s.settled === 1 ? "" : "s"} · {s.open} still open (${s.openStake.toFixed(2)} in play){s.combos.n ? ` · ${s.combos.won}/${s.combos.settled} combos hit` : ""}</p>

      <h4 className="st-h">What to fix</h4>
      <ul className="st-tips">
        {s.tips.map((t, i) => <li key={i} className={t.kind}><span>{TIP_ICON[t.kind]}</span><p>{t.text}</p></li>)}
      </ul>

      {s.byCat.length > 0 && <>
        <h4 className="st-h">Where you win and lose</h4>
        <ul className="st-bars">
          {s.byCat.map((c) => (
            <li key={c.key}>
              <span className="sb-name">{c.label}<small>{c.wins}/{c.n} won · {pct(c.roi)}</small></span>
              <span className="sb-track"><span className={`sb-fill ${c.pnl >= 0 ? "up" : "down"}`} style={{ width: `${(Math.abs(c.pnl) / maxAbs) * 50}%` }} /></span>
              <span className={`sb-val ${c.pnl >= 0 ? "up" : "down"}`}>{money(c.pnl)}</span>
            </li>
          ))}
        </ul>
      </>}

      <h4 className="st-h">Favourites vs underdogs</h4>
      <div className="st-odds">
        {s.byOdds.map((o) => (
          <div key={o.key} className={o.n ? (o.pnl >= 0 ? "up" : "down") : "none"}>
            <b>{o.label}</b>
            <span>{o.n ? `${o.wins}/${o.n} won` : "no bets yet"}</span>
            <em>{o.n ? `${pct(o.roi)} · ${money(o.pnl)}` : "-"}</em>
          </div>
        ))}
      </div>

      <h4 className="st-h">Money management</h4>
      <div className="st-money">
        <div className="mm-meter">
          <div className="mm-track"><span className="mm-safe" /><span className="mm-dot" style={{ left: `${Math.min(100, (s.money.avgPct / 0.2) * 100)}%` }} /></div>
          <div className="mm-scale"><span>0%</span><span>5% (pro max)</span><span>20%+</span></div>
        </div>
        <p className={sizeOk ? "ok" : "warn"}>
          Your average bet is <b>${s.money.avgStake.toFixed(2)}</b>, that's <b>{(s.money.avgPct * 100).toFixed(1)}%</b> of your ${s.money.bankroll.toFixed(0)} bankroll.
          {sizeOk ? " Nice and steady." : " Pros stay between 1% and 5% per bet, so one bad night can't wipe them out."}
        </p>
        <dl className="mm-facts">
          <div><dt>Biggest bet</dt><dd>${s.money.maxStake.toFixed(2)}</dd></div>
          <div><dt>Bets over 10%</dt><dd className={s.money.bigBets ? "down" : ""}>{s.money.bigBets}</dd></div>
          <div><dt>Best call</dt><dd className="up" title={s.best?.q}>{s.best ? money(s.best.pnl) : "-"}</dd></div>
          <div><dt>Worst call</dt><dd className="down" title={s.worst?.q}>{s.worst ? money(s.worst.pnl) : "-"}</dd></div>
        </dl>
      </div>
      <small className="rs-fine">Counted from your trades on-chain. A bet counts here once it's settled or you cash it out.</small>
    </div>
  );
}
