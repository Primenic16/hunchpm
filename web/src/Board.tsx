// The market board (2026-11-23 re-layout, design/REDESIGN_PLAN.md): left menu with dropdowns, "Live & up next" tiles,
// versus rows with team logos + team-colour buttons, 3-way soccer rows, plain yes/no question rows.
// Rows hold only what you need to pick a side; everything else lives in the bet slip.
import { useState, type CSSProperties } from "react";
import { sfx } from "./sfx";
import type { LiveMarket, WorldItem } from "./solana";
import { teamColors } from "./teams";
import { SPORT_GROUPS, LEAGUES, leagueLabel } from "./SideNav";
import type { Topic } from "./prefs";

export type Side = "yes" | "no";
type Team = { name: string; logo: string | null; alt?: string | null; color: string | null };
export type Sel = { id: string; side: Side } | null; // the market + side open in the slip (gets a yellow ring)

const pct = (p: number) => `${Math.round(p * 100)}%`;
/** The other side of a price, rounded so the two sides always add up to 100%. */
const other = (p: number) => (100 - Math.round(p * 100)) / 100;
const normName = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// ---------- colour: pick the team colour that stands out on our dark panel ----------
function lum(hex: string) {
  const h = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const PANEL_L = lum("#211235")!;
const ratio = (l: number) => (Math.max(l, PANEL_L) + 0.05) / (Math.min(l, PANEL_L) + 0.05);
/** --c fill, --t text; `dark` = needs a light outline to read on the panel. */
function paint(colors: (string | null | undefined)[]): { style: CSSProperties; dark: boolean } {
  let best: { c: string; l: number } | null = null;
  for (const c of colors) {
    const l = c ? lum(c) : null;
    if (l === null || !c) continue;
    if (!best || ratio(l) > ratio(best.l)) best = { c, l };
  }
  if (!best) return { style: {}, dark: false };
  return { style: { ["--c" as any]: best.c, ["--t" as any]: best.l > 0.33 ? "#150b22" : "#ffffff" }, dark: ratio(best.l) < 1.7 };
}
function teamPaint(sport: string | null | undefined, t: Team) {
  const local = teamColors(sport, t.name);
  return paint(local ? [local[0], local[1]] : [t.color]);
}
const HASH = ["#6b4fd8", "#1f8f6f", "#c2410c", "#2563eb", "#be185d", "#0e7490", "#7c3aed", "#15803d"];
function initials(name: string) {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (w.length >= 2) return (w[0][0] + w[1][0]).toUpperCase();
  return (w[0] ?? "?").slice(0, 3).toUpperCase();
}

export function TeamBadge({ t, sport, big = false }: { t: Team; sport?: string | null; big?: boolean }) {
  const [bad, setBad] = useState(0); // 0 = logo, 1 = second logo, 2 = initials
  const cls = big ? "tb big" : "tb";
  const src = bad === 0 ? t.logo : bad === 1 ? t.alt : null;
  if (src) return <img className={`${cls} tb-img`} src={encodeURI(decodeURI(src))} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad((b) => (b === 0 && t.alt ? 1 : 2))} />;
  const col = teamColors(sport, t.name)?.[0] ?? t.color ?? HASH[[...t.name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % HASH.length];
  const p = paint([col]);
  return <span className={`${cls} tb-mono`} style={{ background: col, color: (p.style as any)["--t"] ?? "#fff" }} aria-hidden>{initials(t.name)}</span>;
}

// ---------- rows ----------
export type Row =
  | { k: "vs"; key: string; start: number; sport: string | null; league: string | null; vs: Team[]; w: WorldItem; idx: [number, number] }
  | { k: "three"; key: string; start: number; sport: string | null; league: string | null; vs: Team[]; home?: WorldItem; draw?: WorldItem; away?: WorldItem }
  | { k: "q"; key: string; w: WorldItem };

/** World items -> rows: one row per match (games first, in the server's order), then yes/no questions. */
export function buildRows(items: WorldItem[]): Row[] {
  const games: Row[] = [], qs: Row[] = [];
  const byEvent = new Map<string, WorldItem[]>();
  for (const w of items) if (w.kind === "game" && w.vs?.length === 2) { const a = byEvent.get(w.event); if (a) a.push(w); else byEvent.set(w.event, [w]); }
  const done = new Set<string>();
  for (const w of items) {
    const list = w.kind === "game" && w.vs?.length === 2 ? byEvent.get(w.event)! : null;
    if (!list) { qs.push({ k: "q", key: w.polyId, w }); continue; }
    if (done.has(w.event)) continue;
    const picks = list.filter((x) => x.pick);
    const vs = w.vs!;
    if (picks.length) {
      const find = (n: string) => picks.find((x) => x.pick && normName(x.pick) === normName(n));
      const home = find(vs[0].name), away = find(vs[1].name), draw = picks.find((x) => x.pick === "Draw");
      if (home || away) { done.add(w.event); games.push({ k: "three", key: w.event, start: w.start ?? 0, sport: w.sport ?? null, league: w.league ?? null, vs, home, draw, away }); continue; }
    }
    const main = list.find((x) => x.tier === 0 && x.mtype !== "child_moneyline" && x.sides[0] !== "Yes") ?? list.find((x) => x.tier === 0 && x.sides[0] !== "Yes");
    if (main) {
      done.add(w.event);
      const i0 = main.sides.findIndex((s) => normName(s) === normName(vs[0].name));
      const idx: [number, number] = i0 === 1 ? [1, 0] : [0, 1];
      games.push({ k: "vs", key: main.polyId, start: main.start ?? 0, sport: main.sport ?? null, league: main.league ?? null, vs, w: main, idx });
      continue;
    }
    qs.push({ k: "q", key: w.polyId, w }); // a line or prop with no match-winner on this page: plain question
  }
  return [...games, ...qs];
}

export function dayLabel(ts: number, now: number) {
  if (!ts) return "Upcoming";
  const d = new Date(ts * 1000), t = new Date(now * 1000);
  const days = Math.round((new Date(d.toDateString()).getTime() - new Date(t.toDateString()).getTime()) / 86400000);
  if (ts <= now) return "Live now";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}
const isLive = (start: number, now: number) => !!start && start <= now && now < start + 4 * 3600;
const timeOf = (ts: number) => new Date(ts * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

function sportTag(sport: string | null, league: string | null) {
  const s = SPORT_GROUPS.flatMap((g) => g.items).find((x) => x.key === sport);
  const l = league && league !== "OTHER" ? leagueLabel(sport, league) : null;
  return l ?? s?.label ?? sport ?? "";
}

function Ob({ label, p, paintOf, on, onClick, cls = "" }: { label: string; p: number; paintOf?: { style: CSSProperties; dark: boolean }; on: boolean; onClick: () => void; cls?: string }) {
  return (
    <button className={`ob ${cls} ${paintOf?.dark ? "dark" : ""} ${on ? "sel" : ""}`} style={paintOf?.style} onMouseEnter={sfx.hover} onClick={onClick} title={`${label} ${pct(p)}`}>
      <span>{label}</span><b>{pct(p)}</b>
    </button>
  );
}

export function GameRow({ r, now, sel, onPick, detailed }: { r: Extract<Row, { k: "vs" | "three" }>; now: number; sel: Sel; onPick: (w: WorldItem, side: Side) => void; detailed: boolean }) {
  const live = isLive(r.start, now);
  const when = (
    <div className="when">
      {live ? <span className="lv">● LIVE</span> : <span>{r.start ? timeOf(r.start) : ""}</span>}
      <span className="lg">{sportTag(r.sport, r.league)}</span>
    </div>
  );
  const teams = (bar?: { p: number }) => (
    <div className="teams">
      <div className="team"><TeamBadge t={r.vs[0]} sport={r.sport} /><span className="tn">{r.vs[0].name}</span></div>
      {bar && <div className="hbar" style={{ ["--l" as any]: (teamPaint(r.sport, r.vs[0]).style as any)["--c"] ?? "var(--yes)", ["--r" as any]: (teamPaint(r.sport, r.vs[1]).style as any)["--c"] ?? "var(--no)", ["--p" as any]: `${bar.p * 100}%` }} />}
      <div className="team"><TeamBadge t={r.vs[1]} sport={r.sport} /><span className="tn">{r.vs[1].name}</span></div>
    </div>
  );
  if (r.k === "vs") {
    const w = r.w;
    const pOf = (i: number) => (r.idx[i] === 0 ? w.price : other(w.price));
    const sideOf = (i: number): Side => (r.idx[i] === 0 ? "yes" : "no");
    return (
      <div className="row vsrow">
        {when}
        {teams({ p: pOf(0) })}
        <div className="btns">
          {[0, 1].map((i) => (
            <Ob key={i} label={r.vs[i].name} p={pOf(i)} paintOf={teamPaint(r.sport, r.vs[i])} on={sel?.id === w.polyId && sel.side === sideOf(i)} onClick={() => onPick(w, sideOf(i))} />
          ))}
        </div>
        {detailed && <div className="vol">${Math.round(w.vol24 / 1000)}K today</div>}
      </div>
    );
  }
  const cells: [WorldItem | undefined, string, ReturnType<typeof paint> | undefined][] = [
    [r.home, r.vs[0].name, teamPaint(r.sport, r.vs[0])], [r.draw, "Draw", undefined], [r.away, r.vs[1].name, teamPaint(r.sport, r.vs[1])],
  ];
  return (
    <div className="row vsrow">
      {when}
      {teams()}
      <div className="btns three">
        {cells.map(([w, label, pt]) => w
          ? <Ob key={label} label={label} p={w.price} paintOf={pt} cls={label === "Draw" ? "draw" : ""} on={sel?.id === w.polyId} onClick={() => onPick(w, "yes")} />
          : <span key={label} className="ob ghost-ob" aria-hidden>{label === "Draw" ? "Draw" : ""}<b>–</b></span>)}
      </div>
      {detailed && <div className="vol">${Math.round(((r.home?.vol24 ?? 0) + (r.draw?.vol24 ?? 0) + (r.away?.vol24 ?? 0)) / 1000)}K today</div>}
    </div>
  );
}

/** Our own markets have no picture: a category badge instead of a blank square. */
const CAT_IC = { PULSE: "⚡", DEV: "</>", META: "🏆", TROLL: "🃏", WORLD: "🌐" } as const;

/** A yes/no question (world market or one of ours). Mint/pink: these aren't teams. */
export function QRow({ m, now, sel, onPick, held, meta }: { m: LiveMarket; now: number; sel: Sel; onPick: (side: Side) => void; held?: { yes: number; no: number }; meta?: string }) {
  const settled = m.onchainResolved || m.resolved;
  const yesWon = m.onchainResolved ? m.winningSide === 1 : m.receipt?.yes;
  const id = m.polyId || m.pda || m.key;
  const names = m.sides ?? ["Yes", "No"];
  const holding = !!held && (held.yes > 0.0001 || held.no > 0.0001);
  const left = m.endTs - now;
  return (
    <div className={`row qrow ${settled ? "settled" : ""}`}>
      <div className="q">
        {m.image ? <img src={m.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /> : <span className={`q-ic cat-${(m.cat || "WORLD").toLowerCase()}`} aria-hidden>{CAT_IC[m.cat as keyof typeof CAT_IC] ?? "✦"}</span>}
        <span className="q-t">{m.q}{(meta || holding) && <small>{meta}{meta && holding ? " · " : ""}{holding ? "🎟️ you hold tickets" : ""}</small>}</span>
      </div>
      {settled ? (
        <div className={`ko-mini ${yesWon ? "yes" : "no"}`}>{names[yesWon ? 0 : 1]} won</div>
      ) : (
        <div className="btns yn">
          <Ob label={names[0]} p={m.price} cls="yes" on={sel?.id === id && sel.side === "yes"} onClick={() => left > 0 && onPick("yes")} />
          <Ob label={names[1]} p={other(m.price)} cls="no" on={sel?.id === id && sel.side === "no"} onClick={() => left > 0 && onPick("no")} />
        </div>
      )}
    </div>
  );
}

/** "Live & up next": three big match tiles at the top of home. */
export function LiveTiles({ rows, now, sel, onPick }: { rows: Extract<Row, { k: "vs" | "three" }>[]; now: number; sel: Sel; onPick: (w: WorldItem, side: Side) => void }) {
  if (!rows.length) return null;
  return (
    <div className="tiles">
      {rows.slice(0, 3).map((r) => {
        const live = isLive(r.start, now);
        const pt = r.vs.map((t) => teamPaint(r.sport, t));
        return (
          <div className="tile" key={r.key}>
            <div className="tile-top"><span>{sportTag(r.sport, r.league)}</span>{live ? <span className="lv">● LIVE</span> : <span>{dayLabel(r.start, now) === "Today" ? "Today" : new Date(r.start * 1000).toLocaleDateString(undefined, { weekday: "short" })} {timeOf(r.start)}</span>}</div>
            <div className="vs">
              <div className="t"><TeamBadge t={r.vs[0]} sport={r.sport} big /><span>{r.vs[0].name}</span></div>
              <div className="v">VS</div>
              <div className="t"><TeamBadge t={r.vs[1]} sport={r.sport} big /><span>{r.vs[1].name}</span></div>
            </div>
            {r.k === "vs" ? (
              <div className="two">
                {[0, 1].map((i) => {
                  const side: Side = r.idx[i] === 0 ? "yes" : "no";
                  const p = r.idx[i] === 0 ? r.w.price : other(r.w.price);
                  return <Ob key={i} label={r.vs[i].name} p={p} paintOf={pt[i]} cls="pct-only" on={sel?.id === r.w.polyId && sel.side === side} onClick={() => onPick(r.w, side)} />;
                })}
              </div>
            ) : (
              <div className="btns three">
                {([[r.home, r.vs[0].name, pt[0]], [r.draw, "Draw", undefined], [r.away, r.vs[1].name, pt[1]]] as const).map(([w, label, p]) => w
                  ? <Ob key={label} label={label} p={w.price} paintOf={p} cls={label === "Draw" ? "draw pct-only" : "pct-only"} on={sel?.id === w.polyId} onClick={() => onPick(w, "yes")} />
                  : <span key={label} className="ob ghost-ob" aria-hidden><b>–</b></span>)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- left menu ----------
export interface MenuNav { filter: string; sport: string; league: string; wtag: string }
const WORLD = [
  { key: "POLITICS", label: "Politics", icon: "🏛️" }, { key: "CRYPTO", label: "Crypto", icon: "🪙" }, { key: "WORLD", label: "World", icon: "🌍" },
  { key: "TECH", label: "Tech & science", icon: "💻" }, { key: "CULTURE", label: "Culture", icon: "🎬" }, { key: "OTHER", label: "Everything else", icon: "✨" },
];
const ORIGINALS = [
  { key: "PULSE", label: "Pulse · live chain", icon: "⚡" }, { key: "DEV", label: "Dev · GitHub", icon: "🛠️" },
  { key: "META", label: "Meta · hackathon", icon: "🏆" }, { key: "TROLL", label: "Troll · memes", icon: "🧌" }, { key: "SETTLED", label: "Settled", icon: "✅" },
];
function Chev({ on }: { on: boolean }) { return <span className={`chev ${on ? "open" : ""}`} aria-hidden>▸</span>; }
const short = (v?: number) => (!v ? "" : v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));

export function MarketMenu({ nav, go, picks, topicOn, goTopic, sports, leagues, tags, originals, home }: {
  nav: MenuNav; go: (n: Partial<MenuNav>) => void; picks: Topic[]; topicOn: (t: Topic) => boolean; goTopic: (t: Topic) => void;
  sports: Record<string, number>; leagues: Record<string, Record<string, number>>; tags: Record<string, number>;
  originals: Record<string, number>; home: "FORYOU" | "ALL";
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem("hunch-menu-open") || "{}"); } catch { return {}; } });
  const fold = (k: string, now: boolean) => {
    sfx.chip();
    setOpen((o) => { const n = { ...o, [k]: !now }; try { localStorage.setItem("hunch-menu-open", JSON.stringify(n)); } catch {} return n; });
  };
  const pick = (n: Partial<MenuNav>) => { sfx.click(); go(n); };
  const inSport = (k: string) => nav.filter === "SPORTS" && nav.sport === k;
  const sum = (keys: string[]) => keys.reduce((a, k) => a + (sports[k] ?? 0), 0);
  const groups = SPORT_GROUPS.map((g) => ({ ...g, items: g.items.filter((s) => sports[s.key]) })).filter((g) => g.items.length);
  const groupOpen = (title: string) => open[title] ?? (title === "Sports" || groups.find((g) => g.title === title)?.items.some((s) => inSport(s.key)) || false);

  return (
    <nav className="menu" aria-label="Markets">
      {home === "FORYOU" && <button className={`mi ${nav.filter === "FORYOU" ? "on" : ""}`} onClick={() => pick({ filter: "FORYOU" })}><span className="ic">✦</span>For you</button>}
      <button className={`mi ${nav.filter === "LIVE" ? "on" : ""}`} onClick={() => pick({ filter: "LIVE" })}><span className="ic"><span className="live-dot" /></span>Live &amp; up next</button>
      <button className={`mi ${nav.filter === "ALL" ? "on" : ""}`} onClick={() => pick({ filter: "ALL" })}><span className="ic">🔥</span>Trending</button>
      <button className={`mi ${nav.filter === "ENDING" ? "on" : ""}`} onClick={() => pick({ filter: "ENDING" })}><span className="ic">⏳</span>Ending soon</button>

      {picks.length > 0 && <>
        <div className="sep" /><div className="pin">Your picks</div>
        {picks.map((t) => <button key={t.key} className={`mi ${topicOn(t) ? "on" : ""}`} onClick={() => goTopic(t)}><span className="ic">{t.icon}</span>{t.label}</button>)}
      </>}
      <div className="sep" />

      {groups.map((g) => {
        const gOpen = groupOpen(g.title);
        return (
          <div key={g.title} className="mgroup">
            <button className="mi" aria-expanded={gOpen} onClick={() => fold(g.title, gOpen)}><Chev on={gOpen} />{g.title}<span className="n">{short(sum(g.items.map((s) => s.key)))}</span></button>
            {gOpen && <>
              {g.title === "Sports" && <button className={`mi sub ${inSport("ALL") ? "on" : ""}`} onClick={() => pick({ filter: "SPORTS", sport: "ALL", league: "" })}><span className="ic">🏆</span>All sports</button>}
              {g.items.map((s) => {
                const subs = LEAGUES[s.key]?.filter((l) => leagues[s.key]?.[l.key]);
                const foldable = !!subs && subs.length > 1;
                const sOpen = foldable && (open[s.key] ?? inSport(s.key));
                return (
                  <div key={s.key}>
                    <div className="mi-row">
                      <button className={`mi sub ${inSport(s.key) && !nav.league ? "on" : ""}`} onClick={() => pick({ filter: "SPORTS", sport: s.key, league: "" })}>
                        <span className="ic">{s.icon}</span>{s.label}<span className="n">{short(sports[s.key])}</span>
                      </button>
                      {foldable && <button className="mi-fold" aria-expanded={sOpen} aria-label={`${sOpen ? "Hide" : "Show"} ${s.label} leagues`} onClick={() => fold(s.key, sOpen)}><Chev on={sOpen} /></button>}
                    </div>
                    {sOpen && subs!.map((l) => (
                      <button key={l.key} className={`mi subsub ${inSport(s.key) && nav.league === l.key ? "on" : ""}`} onClick={() => pick({ filter: "SPORTS", sport: s.key, league: l.key })}>
                        {l.label}<span className="n">{short(leagues[s.key]?.[l.key])}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </>}
          </div>
        );
      })}

      {WORLD.filter((w) => tags[w.key]).map((w) => (
        <button key={w.key} className={`mi ${nav.filter === "WORLD" && nav.wtag === w.key ? "on" : ""}`} onClick={() => pick({ filter: "WORLD", wtag: w.key })}>
          <span className="ic">{w.icon}</span>{w.label}<span className="n">{short(tags[w.key])}</span>
        </button>
      ))}

      <div className="sep" />
      {(() => {
        const oOpen = open.ORIG ?? ["HUNCH", ...ORIGINALS.map((o) => o.key)].includes(nav.filter);
        return <>
          <div className="mi-row">
            <button className={`mi ${nav.filter === "HUNCH" ? "on" : ""}`} onClick={() => pick({ filter: "HUNCH" })}><span className="ic">🤖</span>HUNCH originals<span className="n">{short((originals.PULSE ?? 0) + (originals.DEV ?? 0) + (originals.META ?? 0) + (originals.TROLL ?? 0))}</span></button>
            <button className="mi-fold" aria-expanded={oOpen} aria-label={`${oOpen ? "Hide" : "Show"} HUNCH original kinds`} onClick={() => fold("ORIG", oOpen)}><Chev on={oOpen} /></button>
          </div>
          {oOpen && ORIGINALS.map((o) => (
            <button key={o.key} className={`mi sub ${nav.filter === o.key ? "on" : ""}`} onClick={() => pick({ filter: o.key })}><span className="ic">{o.icon}</span>{o.label}<span className="n">{short(originals[o.key])}</span></button>
          ))}
        </>;
      })()}
    </nav>
  );
}

/** Empty slip: the two hosts face each other until you pick a side. */
export function SlipEmpty() {
  return (
    <div className="slip-empty">
      <div className="se-duo">
        <img src="/mascots/stickers-v2/haiko/haiko-22-wave.webp" alt="Haiko" />
        <img src="/mascots/stickers-v2/iiena-left/iiena-21-thinking.webp" alt="Iiena" />
      </div>
      <b>Pick a side</b>
      <p>Tap a team or Yes / No. Haiko and Iiena tell you what matters, then Hunch Check shows if your read beats the market.</p>
    </div>
  );
}
