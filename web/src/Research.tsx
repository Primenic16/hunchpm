import { useEffect, useState } from "react";
import { sfx } from "./sfx";
import type { LiveMarket } from "./solana";
import { SlipTalk } from "./Talk";

interface LPlayer { pos: string; name: string; status?: string; replaces?: string }
interface LTeam { name: string; short: string; logo: string | null; confirmed: boolean; players: LPlayer[]; missing: string[]; color: string | null }
interface Lineups { kickoff: string; away: LTeam; home: LTeam }

interface Team { name: string; short: string; logo: string | null; record: string | null; streak: string | null; diff: string | null; injuries: { name: string; status: string; note: string }[] }
interface Facts {
  kind: string; q: string; sides: string[]; price: number | null; rules: string; source: string | null; endTs: number | null;
  volume: number | null; vol24: number | null; liquidity: number | null; move: { h1: number; d1: number; w1: number } | null;
  history: [number, number][]; game: { league: string; away: Team | null; home: Team | null } | null;
}
interface Brief { model: string; at: number; summary: string; forA: string[]; forB: string[]; watch: string; raw: string; sources: { title: string; url: string }[] }
interface Res { facts: Facts; ai: Brief | null; aiNote: string | null; aiReady: boolean }

const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`);
const pts = (d: number) => `${d > 0 ? "▲" : d < 0 ? "▼" : "•"} ${Math.abs(d * 100).toFixed(1)}`;
const tagKind = (s: string) => (/out/i.test(s) ? "out" : /doubt/i.test(s) ? "doubt" : /question/i.test(s) ? "quest" : /probable/i.test(s) ? "prob" : "dtd");
const SEV: Record<string, number> = { out: 0, doubt: 1, quest: 2, prob: 3, dtd: 4 };

async function fetchResearch(m: LiveMarket, ai: boolean): Promise<Res> {
  const polyId = m.polyId || (m.truth?.kind === "polymarket" ? m.truth.polyId : undefined);
  const r = await fetch("/api/research", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ polyId, pda: m.pda || undefined, ai }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `research ${r.status}`);
  return j;
}

/** Right-side drawer: the whole picture on one market, so nobody has to leave the page to research a bet. */
export function ResearchPanel({ m, side = "yes", onClose, onBet }: { m: LiveMarket; side?: "yes" | "no"; onClose: () => void; onBet: (side: "yes" | "no") => void }) {
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [girl, setGirl] = useState<"yes" | "no">(side);
  const [lu, setLu] = useState<Lineups | null>(null);
  useEffect(() => {
    if (!m.sport) return;
    fetch("/api/lineups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sport: m.sport, league: m.league, title: `${m.blurb || ""} ${m.q}`, kickoff: m.kickoff }) })
      .then((r) => r.json()).then((j) => setLu(j?.lineups ?? null)).catch(() => {});
  }, [m.key]);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => { fetchResearch(m, false).then(setRes).catch((e) => setErr(String(e.message ?? e))); }, [m.key]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const f = res?.facts;
  const sides = (f?.sides?.length ? f.sides : m.sides ?? ["YES", "NO"]) as string[];
  const price = f?.price ?? m.price;

  return (
    <div className="overlay right" onClick={onClose}>
      <aside className="bag research" onClick={(e) => e.stopPropagation()} aria-label="Research">
        <div className="bag-head">
          <h2>🔎 Research</h2>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="rs-q">{m.q}</div>

        {err && <div className="slip-err">{err}</div>}
        {!res && !err && <div className="rs-loading">Pulling the full picture…</div>}

        {f && (
          <>
            {/* odds now + how they moved */}
            <section className="rs-card">
              <div className="rs-odds">
                <div className="y"><small>{sides[0]}</small><b>{Math.round(price * 100)}%</b></div>
                <div className="n"><small>{sides[1]}</small><b>{100 - Math.round(price * 100)}%</b></div>
              </div>
              <div className="rs-tug"><i style={{ width: `${Math.round(price * 100)}%` }} /></div>
              {f.history.length > 2 && <Spark h={f.history} />}
              {f.move && (
                <>
                  <div className="rs-sub">How {/s$/i.test(sides[0]) ? `${sides[0]}'` : `${sides[0]}'s`} odds moved</div>
                  <div className="rs-stats moves">
                    {([["Last hour", f.move.h1], ["Last 24h", f.move.d1], ["Last 7 days", f.move.w1]] as const).map(([l, v]) => (
                      <div key={l}><dt>{l}</dt><dd className={v > 0 ? "up" : v < 0 ? "down" : ""}>{pts(v)}<small> pts</small></dd></div>
                    ))}
                  </div>
                </>
              )}
              {f.volume != null && (
                <div className="rs-stats money">
                  <div><dt>Traded</dt><dd>{money(f.volume)}</dd></div>
                  <div><dt>Last 24h</dt><dd>{money(f.vol24 ?? 0)}</dd></div>
                  <div><dt>Liquidity</dt><dd>{money(f.liquidity ?? 0)}</dd></div>
                </div>
              )}
            </section>

            {/* the girls explain it: green side = Haiko, red side = Iiena */}
            <section className="rs-card rs-girls">
              <div className="rs-girl-pick" role="tablist">
                <button role="tab" aria-selected={girl === "yes"} className={`y ${girl === "yes" ? "on" : ""}`} onClick={() => { sfx.click(); setGirl("yes"); }}>{sides[0]}</button>
                <button role="tab" aria-selected={girl === "no"} className={`n ${girl === "no" ? "on" : ""}`} onClick={() => { sfx.click(); setGirl("no"); }}>{sides[1]}</button>
              </div>
              <SlipTalk m={m} side={girl} expanded />
            </section>

            {/* starting lineups: official once posted, else ESPN's depth chart with injured starters swapped out */}
            {lu && (
              <section className="rs-card">
                <div className="rs-h"><span>📋 Lineups</span><small>{lu.away.confirmed && lu.home.confirmed ? "Official · ESPN" : "Expected · ESPN depth chart"}</small></div>
                <div className="rs-teams rs-lu-teams">
                  {[lu.away, lu.home].map((t, i) => (
                    <div key={i} className="rs-team rs-lineup" style={t.color ? { boxShadow: `inset 3px 0 0 ${t.color}` } : undefined}>
                      <div className="rs-team-top">
                        {t.logo && <img src={t.logo} alt="" width={26} height={26} />}
                        <div><b>{t.short}</b><small>{i ? "Home" : "Away"} · {t.confirmed ? "official" : "expected"}</small></div>
                      </div>
                      <ul className="rs-lu">
                        {t.players.map((p) => (
                          <li key={p.pos + p.name}><span className="lu-pos">{p.pos}</span><span className="lu-name">{p.name}{p.replaces && <small> for {p.replaces}</small>}</span>{p.status && <span className={`inj-chip ${tagKind(p.status)}`}>{p.status === "Day-To-Day" ? "DTD" : p.status}</span>}</li>
                        ))}
                      </ul>
                      {t.missing.length > 0 && <p className="lu-miss">Missing: {t.missing.join(", ")}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* both teams: form + injury tags */}
            {f.game && (
              <section className="rs-card">
                <div className="rs-h"><span>🏀 Form and injuries</span><small>ESPN</small></div>
                <div className="rs-teams">
                  {[f.game.away, f.game.home].map((t, i) => t && (
                    <div key={i} className="rs-team">
                      <div className="rs-team-top">
                        {t.logo && <img src={t.logo} alt="" width={30} height={30} />}
                        <div><b>{t.short}</b><small>{i ? "Home" : "Away"}</small></div>
                      </div>
                      <div className="rs-form">
                        <span><dt>Record</dt><dd>{t.record ?? "?"}</dd></span>
                        <span><dt>Streak</dt><dd className={/^W/.test(t.streak ?? "") ? "up" : /^L/.test(t.streak ?? "") ? "down" : ""}>{t.streak ?? "?"}</dd></span>
                        <span><dt>Pt diff</dt><dd>{t.diff ?? "?"}</dd></span>
                      </div>
                      <ul className="rs-inj">
                        {[...t.injuries].sort((a, b) => SEV[tagKind(a.status)] - SEV[tagKind(b.status)]).map((x) => (
                          <li key={x.name} title={x.note}><span className={`inj-chip ${tagKind(x.status)}`}>{x.status === "Day-To-Day" ? "DTD" : x.status}</span>{x.name}</li>
                        ))}
                        {!t.injuries.length && <li className="muted">No injuries listed</li>}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* how it settles */}
            {f.rules && (
              <section className="rs-card">
                <div className="rs-h"><span>📜 How it settles</span>{f.source && /^https?:/.test(f.source) && <a href={f.source} target="_blank" rel="noreferrer">source ↗</a>}</div>
                <p className={`rs-rules ${rulesOpen ? "open" : ""}`}>{f.rules}</p>
                {f.rules.length > 260 && <button className="rs-more" onClick={() => { sfx.click(); setRulesOpen((o) => !o); }}>{rulesOpen ? "Show less ▲" : "Read the full rules ▼"}</button>}
              </section>
            )}
          </>
        )}

        <div className="rs-bet">
          <button className="btn yes" onClick={() => onBet("yes")}>Back {sides[0]}</button>
          <button className="btn no" onClick={() => onBet("no")}>Back {sides[1]}</button>
        </div>
      </aside>
    </div>
  );
}

function Spark({ h }: { h: [number, number][] }) {
  const W = 320, H = 70;
  const t0 = h[0][0], t1 = h[h.length - 1][0];
  const ps = h.map((p) => p[1]);
  const lo = Math.max(0, Math.min(...ps) - 0.03), hi = Math.min(1, Math.max(...ps) + 0.03);
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = (p: number) => H - ((p - lo) / Math.max(0.01, hi - lo)) * H;
  const d = h.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  return (
    <div className="rs-spark">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Odds over the last week">
        <path d={`${d} L${W},${H} L0,${H} Z`} className="area" />
        <path d={d} className="line" />
      </svg>
      <div className="rs-spark-lbl"><span>7 days ago</span><span>now</span></div>
    </div>
  );
}
