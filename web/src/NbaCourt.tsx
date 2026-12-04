import { useEffect, useMemo, useState } from "react";
import { teamStyle } from "./teams";
import type { WorldItem } from "./solana";
import { sfx } from "./sfx";

// ---------- feed types (server/nba.cjs) ----------
export interface NbaItem extends WorldItem { type: string; line: number | null; open: boolean; stat?: string; label?: string }
interface Injury { name: string; short: string; status: string; note: string; date: string }
interface Team { name: string; full?: string; abbr?: string; logo?: string | null; conf?: string; w?: number; l?: number; pct?: number; streak?: string; diff?: string; injuries: Injury[]; out?: number }
interface Ladder { lines: NbaItem[]; main: number }
interface Game {
  slug: string; title: string; start: number; bettable: boolean; away: Team; home: Team; vol: number;
  score: { state: string; detail: string; away: number; home: number } | null;
  moneyline: NbaItem; spread: Ladder | null; total: Ladder | null;
  props: { player: string; list: NbaItem[] }[]; extras: NbaItem[];
}
interface Feed {
  games: Game[]; futures: { title: string; slug: string; vol: number; list: NbaItem[] }[];
  standings: (Team & { out: number })[]; injuries: { team: string; abbr: string; logo: string | null; players: Injury[] }[];
  opened: Record<string, string>;
}

type Pick = (item: NbaItem, side: "yes" | "no") => void;
const pc = (p: number) => `${Math.round(p * 100)}%`;
const pcNo = (p: number) => `${100 - Math.round(p * 100)}%`;
const day = (ts: number) => new Date(ts * 1000).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const tip = (ts: number) => new Date(ts * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
// injury report game tags, worst first: Out > Doubtful > Questionable > Probable > Day-To-Day
const shortStatus = (s: string) => (s === "Day-To-Day" ? "DTD" : s);
const statusKind = (s: string) => (/out/i.test(s) ? "out" : /doubt/i.test(s) ? "doubt" : /question/i.test(s) ? "quest" : /probable/i.test(s) ? "prob" : /day/i.test(s) ? "dtd" : "ok");
const SEVERITY: Record<string, number> = { out: 0, doubt: 1, quest: 2, prob: 3, dtd: 4, ok: 5 };
const bySeverity = <T extends { status: string }>(a: T, b: T) => SEVERITY[statusKind(a.status)] - SEVERITY[statusKind(b.status)];
const STATUS_HELP: Record<string, string> = {
  out: "Out: will not play", doubt: "Doubtful: about 25% chance to play", quest: "Questionable: about 50/50 to play",
  prob: "Probable: about 75%+ chance to play", dtd: "Day-to-day: no game tag yet",
};
function StatusLegend() {
  return (
    <div className="status-legend">
      {(["out", "doubt", "quest", "prob", "dtd"] as const).map((k) => (
        <span key={k} className={`inj-chip ${k}`} title={STATUS_HELP[k]}>{STATUS_HELP[k].split(":")[0]}<small>{STATUS_HELP[k].split(":")[1]}</small></span>
      ))}
    </div>
  );
}

function Logo({ t, size = 44 }: { t: Team; size?: number }) {
  return t.logo
    ? <img className="nba-logo" src={t.logo} alt="" width={size} height={size} loading="lazy" />
    : <span className="nba-logo ph" style={{ width: size, height: size }}>{t.name.slice(0, 2)}</span>;
}

/** A pressable odds button: side name on top, crowd % below. */
function Odd({ label, p, on, disabled, onClick, tone }: { label: string; p: number; on?: boolean; disabled?: boolean; onClick: () => void; tone: "yes" | "no" | "neutral" }) {
  return (
    <button className={`odd ${tone} ${on ? "on" : ""}`} disabled={disabled} onMouseEnter={sfx.hover} onClick={() => { sfx.pick(tone !== "no"); onClick(); }}>
      <span className="odd-label">{label}</span>
      <span className="odd-p">{tone === "no" ? `${100 - Math.round((1 - p) * 100)}%` : pc(p)}</span>
    </button>
  );
}

function LadderRow({ name, ladder, disabled, onPick }: { name: string; ladder: Ladder; disabled: boolean; onPick: Pick }) {
  const [i, setI] = useState(ladder.main);
  const it = ladder.lines[Math.min(i, ladder.lines.length - 1)];
  const step = (d: number) => { sfx.tick(); setI((x) => Math.max(0, Math.min(ladder.lines.length - 1, x + d))); };
  return (
    <div className="bet-row">
      <div className="bet-name">
        {name}
        <span className="stepper">
          <button aria-label="Lower line" disabled={i <= 0} onClick={() => step(-1)}>‹</button>
          <b>{it.line}</b>
          <button aria-label="Higher line" disabled={i >= ladder.lines.length - 1} onClick={() => step(1)}>›</button>
        </span>
      </div>
      <Odd tone="yes" label={it.sides[0]} p={it.price} disabled={disabled} onClick={() => onPick(it, "yes")} />
      <Odd tone="no" label={it.sides[1]} p={1 - it.price} disabled={disabled} onClick={() => onPick(it, "no")} />
    </div>
  );
}

function InjuryChips({ t, max = 3 }: { t: Team; max?: number }) {
  const hurt = t.injuries.filter((x) => statusKind(x.status) !== "ok").sort(bySeverity);
  if (!hurt.length) return null;
  return (
    <div className="inj-chips">
      <span className="inj-team">{t.abbr ?? t.name}</span>
      {hurt.slice(0, max).map((x) => (
        <span key={x.name} className={`inj-chip ${statusKind(x.status)}`} title={`${STATUS_HELP[statusKind(x.status)] ?? x.status}. ${x.note}`}>{x.short || x.name} · {shortStatus(x.status)}</span>
      ))}
      {hurt.length > max && <span className="inj-more">+{hurt.length - max}</span>}
    </div>
  );
}

function PropRows({ props, disabled, onPick, limit }: { props: Game["props"]; disabled: boolean; onPick: Pick; limit?: number }) {
  return (
    <div className="props">
      {props.slice(0, limit ?? props.length).map((p) => (
        <div key={p.player} className="prop-player">
          <div className="prop-name">{p.player}</div>
          <div className="prop-stats">
            {p.list.map((it) => (
              <div key={it.polyId} className="prop-stat">
                <span className="prop-k">{it.stat} <b>{it.line}</b></span>
                <button className="mini yes" disabled={disabled} onClick={() => { sfx.pick(true); onPick(it, "yes"); }}>O {pc(it.price)}</button>
                <button className="mini no" disabled={disabled} onClick={() => { sfx.pick(false); onPick(it, "no"); }}>U {pcNo(it.price)}</button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- lineups ----------
interface LPlayer { id: string; name: string; pos?: string; status: string; replaces?: string | null }
interface LTeam { starters: LPlayer[]; bench: LPlayer[] }
const headshot = (id: string) => `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`;


function Lineups({ g }: { g: Game }) {
  const [data, setData] = useState<{ confirmed: boolean; away: LTeam; home: LTeam } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const qs = new URLSearchParams({ away: g.away.name, home: g.home.name });
    fetch(`/api/lineup?${qs}`).then(async (r) => { const j = await r.json(); if (r.ok) setData(j); else setErr(j.error ?? "No lineup yet"); }).catch(() => setErr("No lineup yet"));
  }, [g.away.name, g.home.name]);
  if (err) return <div className="lineups-note">{err}</div>;
  if (!data) return <div className="lineups-note">Loading lineups…</div>;
  const side = (t: Team, l: LTeam) => (
    <div className="lu-team">
      <div className="lu-head"><Logo t={t} size={24} /><b>{t.name}</b></div>
      {l.starters.map((p) => (
        <div key={p.id} className={`lu-row ${statusKind(p.status)}`} title={p.replaces ? `Starts for ${p.replaces} (out)` : ""}>
          <img className="lu-face" src={headshot(p.id)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
          <span className="lu-pos">{p.pos}</span>
          <span className="lu-name">{p.name}{p.replaces && <small>for {p.replaces.split(" ").slice(-1)[0]}</small>}</span>
          {p.status && <span className={`inj-chip ${statusKind(p.status)}`}>{shortStatus(p.status)}</span>}
        </div>
      ))}
      <div className="lu-bench">
        <span>Bench</span>
        {l.bench.slice(0, 7).map((p) => <span key={p.id} className={`lu-b ${statusKind(p.status)}`}>{p.name.split(" ").slice(-1)[0]}{p.status ? ` · ${shortStatus(p.status)}` : ""}</span>)}
      </div>
    </div>
  );
  return (
    <div className="lineups">
      <div className={`lu-badge ${data.confirmed ? "ok" : ""}`}>{data.confirmed ? "✅ Confirmed starters" : "📋 Projected starters · ESPN depth chart, injuries applied"}</div>
      <div className="lu-grid">{side(g.away, data.away)}{side(g.home, data.home)}</div>
    </div>
  );
}

function GameCard({ g, onPick, now }: { g: Game; onPick: Pick; now: number }) {
  const [open, setOpen] = useState<"" | "props" | "more" | "lineups">("");
  const live = g.score?.state === "in" || (!g.bettable && g.start <= now);
  const locked = !g.bettable;
  const ml = g.moneyline;
  const team = teamStyle("NBA", [g.away.name, g.home.name]); // Topps-style border: away colours left, home right
  return (
    <article className={`nba-game ${live ? "is-live" : ""} ${team ? "topps" : ""}`} style={team ?? undefined}>
      <header className="matchup">
        <div className="team away">
          <Logo t={g.away} />
          <div><b>{g.away.name}</b><small>{g.away.w != null ? `${g.away.w}-${g.away.l}` : ""}</small></div>
        </div>
        <div className="mid">
          {live && g.score ? (
            <><div className="score">{g.score.away}<i>–</i>{g.score.home}</div><span className="live-pill"><i /> {g.score.detail}</span></>
          ) : (
            <><div className="tip">{tip(g.start)}</div><small>{day(g.start)}</small></>
          )}
        </div>
        <div className="team home">
          <div><b>{g.home.name}</b><small>{g.home.w != null ? `${g.home.w}-${g.home.l}` : ""}</small></div>
          <Logo t={g.home} />
        </div>
      </header>

      <div className="tug" aria-label={`${g.away.name} ${pc(ml.price)}, ${g.home.name} ${pcNo(ml.price)}`}>
        <div className="tug-a" style={{ width: `${Math.max(4, ml.price * 100)}%` }} />
        <div className="tug-b" />
      </div>

      <div className="bets">
        <div className="bet-row">
          <div className="bet-name">Winner</div>
          <Odd tone="yes" label={ml.sides[0]} p={ml.price} disabled={locked} onClick={() => onPick(ml, "yes")} />
          <Odd tone="no" label={ml.sides[1]} p={1 - ml.price} disabled={locked} onClick={() => onPick(ml, "no")} />
        </div>
        {g.spread && <LadderRow name="Spread" ladder={g.spread} disabled={locked} onPick={onPick} />}
        {g.total && <LadderRow name="Total" ladder={g.total} disabled={locked} onPick={onPick} />}
      </div>

      {(g.away.injuries.length > 0 || g.home.injuries.length > 0) && (
        <div className="inj-strip"><span className="inj-ico">🩹</span><InjuryChips t={g.away} /><InjuryChips t={g.home} /></div>
      )}

      <footer className="game-foot">
        {locked && <span className="locked">{live ? "Tipped off · betting closed" : "Betting closed"}</span>}
        <button className={`subtag ${open === "lineups" ? "on" : ""}`} onClick={() => { sfx.chip(); setOpen(open === "lineups" ? "" : "lineups"); }}>👥 Lineups</button>
        {g.props.length > 0 && (
          <button className={`subtag ${open === "props" ? "on" : ""}`} onClick={() => { sfx.chip(); setOpen(open === "props" ? "" : "props"); }}>🎯 Player props · {g.props.length}</button>
        )}
        {g.extras.length > 0 && (
          <button className={`subtag ${open === "more" ? "on" : ""}`} onClick={() => { sfx.chip(); setOpen(open === "more" ? "" : "more"); }}>➕ More bets · {g.extras.length}</button>
        )}
      </footer>
      {open === "lineups" && <Lineups g={g} />}
      {open === "props" && <PropRows props={g.props} disabled={locked} onPick={onPick} />}
      {open === "more" && (
        <div className="extras">
          {g.extras.map((it) => (
            <div key={it.polyId} className="bet-row">
              <div className="bet-name small">{it.q.replace(`${g.title}: `, "")}</div>
              <Odd tone="yes" label={it.sides[0]} p={it.price} disabled={locked} onClick={() => onPick(it, "yes")} />
              <Odd tone="no" label={it.sides[1]} p={1 - it.price} disabled={locked} onClick={() => onPick(it, "no")} />
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

type Tab = "games" | "props" | "futures" | "injuries" | "standings";

export function NbaCourt({ onPick, now }: { onPick: Pick; now: number }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("games");
  const [dayKey, setDayKey] = useState<string>("");
  const [conf, setConf] = useState<"ALL" | "East" | "West">("ALL");
  const [q, setQ] = useState("");

  useEffect(() => {
    let dead = false;
    const go = () => fetch("/api/nba").then(async (r) => {
      const j = await r.json();
      if (dead) return;
      if (!r.ok) { setErr(j.error ?? "NBA feed is down"); setTimeout(go, 4000); return; }
      setErr(null); setFeed(j);
    }).catch(() => !dead && setErr("NBA feed is down"));
    go();
    const i = setInterval(go, 60_000);
    return () => { dead = true; clearInterval(i); };
  }, []);

  const pick: Pick = (item, side) => onPick({ ...item, pda: feed?.opened[item.polyId] ?? null }, side);

  // started games get their own "Live" chip; the rest are grouped by local day
  const isLive = (g: Game) => !g.bettable && (g.score?.state === "in" || g.start <= now);
  const days = useMemo(() => {
    const m = new Map<string, number>();
    const liveN = (feed?.games ?? []).filter(isLive).length;
    for (const g of feed?.games ?? []) if (!isLive(g)) { const k = day(g.start); m.set(k, (m.get(k) ?? 0) + 1); }
    const list = [...m.entries()].slice(0, 8);
    return liveN ? [["🔴 Live", liveN] as [string, number], ...list] : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);
  const activeDay = dayKey || days.find(([k]) => k !== "🔴 Live")?.[0] || days[0]?.[0] || "";
  const games = (feed?.games ?? []).filter((g) => (activeDay === "🔴 Live" ? isLive(g) : !isLive(g) && day(g.start) === activeDay));
  const needle = q.trim().toLowerCase();

  const tabs: [Tab, string][] = [["games", "🏀 Games"], ["props", "🎯 Player props"], ["futures", "🏆 Futures"], ["injuries", "🩹 Injury report"], ["standings", "📈 Win % board"]];

  return (
    <section className="court">
      <div className="court-head">
        <div>
          <h2>NBA Court</h2>
          <p>Every NBA line on one floor: winners, spreads, totals and player props, with injuries and standings live from ESPN.</p>
        </div>
        <div className="court-tabs">
          {tabs.map(([k, label]) => (
            <button key={k} className={`tab ${tab === k ? "on" : ""}`} onClick={() => { sfx.click(); setTab(k); }}>{label}</button>
          ))}
        </div>
      </div>

      {!feed && !err && <div className="court-grid">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="card skeleton" />)}</div>}
      {err && !feed && <div className="empty"><div className="empty-face">(・_・;)</div><h3>{err}</h3><p>Retrying…</p></div>}

      {feed && tab === "games" && (
        <>
          <div className="day-strip">
            {days.map(([k, n]) => (
              <button key={k} className={`subtag ${activeDay === k ? "on" : ""}`} onClick={() => { sfx.chip(); setDayKey(k); }}>{k} <span className="n">{n}</span></button>
            ))}
          </div>
          <div className="court-grid">
            {games.map((g) => <GameCard key={g.slug} g={g} onPick={pick} now={now} />)}
          </div>
        </>
      )}

      {feed && tab === "props" && (
        <>
          <div className="day-strip"><input className="search" placeholder="Find a player…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="court-grid wide">
            {feed.games.filter((g) => g.bettable && g.props.length).map((g) => {
              const props = g.props.filter((p) => !needle || p.player.toLowerCase().includes(needle));
              if (!props.length) return null;
              return (
                <article key={g.slug} className="nba-game">
                  <div className="props-head"><Logo t={g.away} size={28} /><b>{g.title}</b><Logo t={g.home} size={28} /><small>{day(g.start)} · {tip(g.start)}</small></div>
                  <PropRows props={props} disabled={false} onPick={pick} />
                </article>
              );
            })}
          </div>
        </>
      )}

      {feed && tab === "futures" && (
        <div className="court-grid">
          {feed.futures.slice(0, 12).map((f) => (
            <article key={f.slug} className="nba-game future">
              <h3>{f.title}</h3>
              {f.list.slice(0, 8).map((it) => (
                <div key={it.polyId} className="fut-row">
                  <span className="fut-name">{it.label}</span>
                  <span className="fut-bar"><i style={{ width: `${Math.max(2, it.price * 100)}%` }} /></span>
                  <button className="mini yes" onClick={() => { sfx.pick(true); pick(it, "yes"); }}>{pc(it.price)}</button>
                </div>
              ))}
            </article>
          ))}
        </div>
      )}

      {feed && tab === "injuries" && (
        <>
          <div className="day-strip"><input className="search" placeholder="Find a team or player…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <StatusLegend />
          <div className="court-grid">
            {feed.injuries.filter((t) => !needle || t.team.toLowerCase().includes(needle) || t.players.some((p) => p.name.toLowerCase().includes(needle))).map((t) => (
              <article key={t.team} className="nba-game inj-card">
                <div className="props-head"><Logo t={{ name: t.team, logo: t.logo, injuries: [] }} size={32} /><b>{t.team}</b><small>{t.players.length} listed</small></div>
                {[...t.players].sort(bySeverity).map((p) => (
                  <div key={p.name} className="inj-row" title={p.note}>
                    <span className={`inj-status ${statusKind(p.status)}`} title={STATUS_HELP[statusKind(p.status)]}>{p.status}</span>
                    <div><b>{p.name}</b><small>{p.note}</small></div>
                  </div>
                ))}
              </article>
            ))}
          </div>
        </>
      )}

      {feed && tab === "standings" && (
        <>
          <div className="day-strip">
            {(["ALL", "East", "West"] as const).map((c) => (
              <button key={c} className={`subtag ${conf === c ? "on" : ""}`} onClick={() => { sfx.chip(); setConf(c); }}>{c === "ALL" ? "League" : c}</button>
            ))}
          </div>
          <div className="board-table">
            {feed.standings.filter((t) => conf === "ALL" || t.conf === conf).map((t, i) => (
              <div key={t.name} className={`board-row ${i < 3 ? `top top${i + 1}` : ""}`}>
                <span className="rank">{i + 1}</span>
                <Logo t={t} size={30} />
                <span className="b-name"><b>{t.name}</b><small>{t.conf}</small></span>
                <span className="b-rec">{t.w}-{t.l}</span>
                <span className="b-bar"><i style={{ width: `${(t.pct ?? 0) * 100}%` }} /></span>
                <span className="b-pct">{((t.pct ?? 0) * 100).toFixed(1)}%</span>
                <span className={`b-streak ${t.streak?.startsWith("W") ? "w" : "l"}`}>{t.streak}</span>
                <span className="b-out" title="Players out">{t.out ? `🩹${t.out}` : ""}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
