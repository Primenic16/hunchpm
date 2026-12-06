import { useEffect, useState } from "react";
import { sfx } from "./sfx";
import type { WorldItem } from "./solana";

type Team = { name: string; logo?: string | null; w?: number; l?: number };
export type RailGame = { start: number; bettable: boolean; moneyline: WorldItem; away: Team; home: Team };
type Row = { wallet: string; handle: string | null; points: number; rank: number; boost: number };

const tip = (ts: number) => {
  const d = new Date(ts * 1000);
  const today = new Date().toDateString() === d.toDateString();
  return `${today ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" })} ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};

/** Third hero column on wide screens: the next NBA games with one-tap odds, and the top of the points board. */
export function HeroRail({ games, now, wallet, onPick, onAllGames, onBoard }: {
  games: RailGame[]; now: number; wallet: string;
  onPick: (g: RailGame, side: "yes" | "no") => void; onAllGames: () => void; onBoard: () => void;
}) {
  const [top, setTop] = useState<Row[] | null>(null);
  const [me, setMe] = useState<Row | null>(null);
  useEffect(() => {
    const load = () => fetch(`/api/leaderboard?wallet=${wallet}`).then((r) => r.json()).then((j) => { setTop((j.points || []).slice(0, 3)); setMe(j.me?.points ?? null); }).catch(() => setTop([]));
    load(); const t = setInterval(load, 3_600_000); return () => clearInterval(t);
  }, [wallet]);

  const next = games.filter((g) => g.bettable && g.start > now - 3 * 3600).sort((a, b) => a.start - b.start).slice(0, 4);

  return (
    <aside className="hero-rail">
      <section className="rail-card">
        <div className="rail-h"><span>🏀 Next up · NBA</span><button onClick={() => { sfx.click(); onAllGames(); }}>All games ›</button></div>
        {next.length === 0 && <p className="rail-empty">No games on the board right now.</p>}
        {next.map((g) => {
          const p = Math.round(g.moneyline.price * 100);
          const live = g.start <= now;
          return (
            <div key={g.moneyline.polyId} className="rail-game">
              <div className="rg-time">{live ? <span className="live-dot">LIVE</span> : tip(g.start)}</div>
              {/* away = sides[0], home = sides[1] on Polymarket's game markets */}
              <button className="rg-side y" onClick={() => { sfx.pick(true); onPick(g, "yes"); }} title={`Back ${g.away.name}`}>
                {g.away.logo ? <img src={g.away.logo} alt="" width={22} height={22} /> : <span className="rg-ph">{g.away.name.slice(0, 2)}</span>}
                <span className="rg-name">{g.away.name}<small>{g.away.w != null ? `${g.away.w}-${g.away.l}` : ""}</small></span>
                <b>{p}%</b>
              </button>
              <button className="rg-side n" onClick={() => { sfx.pick(false); onPick(g, "no"); }} title={`Back ${g.home.name}`}>
                {g.home.logo ? <img src={g.home.logo} alt="" width={22} height={22} /> : <span className="rg-ph">{g.home.name.slice(0, 2)}</span>}
                <span className="rg-name">{g.home.name}<small>{g.home.w != null ? `${g.home.w}-${g.home.l}` : ""}</small></span>
                <b>{100 - p}%</b>
              </button>
            </div>
          );
        })}
      </section>

      <section className="rail-card">
        <div className="rail-h"><span>🏆 Top supporters</span><button onClick={() => { sfx.whoosh(); onBoard(); }}>Board ›</button></div>
        <p className="rail-prize">$1,000 shared between supporters if HUNCH wins the hackathon</p>
        {top === null && <p className="rail-empty">Loading…</p>}
        {top?.length === 0 && <p className="rail-empty">Empty board. First bet takes #1.</p>}
        <ol className="rail-board">
          {top?.map((r) => (
            <li key={r.wallet} className={r.wallet === wallet ? "mine" : ""}>
              <span className="rb-rank">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : `#${r.rank}`}</span>
              <span className="rb-who">{r.handle ? `@${r.handle}` : `${r.wallet.slice(0, 4)}…${r.wallet.slice(-4)}`}{r.boost > 1 && <small> 🔥x{r.boost}</small>}</span>
              <b>{r.points.toLocaleString()}</b>
            </li>
          ))}
        </ol>
        {me && me.rank > 5 && <div className="rail-me">You: #{me.rank} · {me.points.toLocaleString()} pts</div>}
      </section>
    </aside>
  );
}
