import { useState } from "react";
import { sfx } from "./sfx";

/** Sports in the order fans look for them. Keys match the server's sportOf(). */
export const SPORT_GROUPS: { title: string; items: { key: string; label: string; icon: string }[] }[] = [
  {
    title: "Sports",
    items: [
      { key: "SOCCER", label: "Soccer", icon: "⚽" }, { key: "NBA", label: "NBA", icon: "🏀" }, { key: "NFL", label: "NFL", icon: "🏈" },
      { key: "NCAAF", label: "College Football", icon: "🏟️" }, { key: "NCAAB", label: "College Hoops", icon: "🎓" },
      { key: "NHL", label: "NHL", icon: "🏒" }, { key: "MLB", label: "MLB", icon: "⚾" }, { key: "UFC", label: "UFC & Boxing", icon: "🥊" },
      { key: "TENNIS", label: "Tennis", icon: "🎾" }, { key: "F1", label: "F1", icon: "🏎️" }, { key: "GOLF", label: "Golf", icon: "⛳" },
      { key: "CRICKET", label: "Cricket", icon: "🏏" }, { key: "BASKETBALL", label: "World Hoops", icon: "🌐" },
      { key: "HOCKEY", label: "World Hockey", icon: "🥅" }, { key: "TABLE TENNIS", label: "Table Tennis", icon: "🏓" },
      { key: "OTHER SPORTS", label: "Other sports", icon: "🏅" },
    ],
  },
  {
    title: "Esports",
    items: [
      { key: "CS2", label: "Counter-Strike 2", icon: "💣" }, { key: "VALORANT", label: "Valorant", icon: "🎯" },
      { key: "LOL", label: "League of Legends", icon: "🧙" }, { key: "DOTA2", label: "Dota 2", icon: "🐉" },
      { key: "ESPORTS", label: "More esports", icon: "🎮" },
    ],
  },
];

/** Leagues inside a sport, in order. Keys match the server's leagueOf(). `code` is a short country/competition badge. */
export const LEAGUES: Record<string, { key: string; label: string; code: string }[]> = {
  SOCCER: [
    { key: "EPL", label: "Premier League", code: "ENG" }, { key: "LALIGA", label: "La Liga", code: "ESP" },
    { key: "SERIEA", label: "Serie A", code: "ITA" }, { key: "BUNDESLIGA", label: "Bundesliga", code: "GER" },
    { key: "LIGUE1", label: "Ligue 1", code: "FRA" }, { key: "UCL", label: "Champions League", code: "UCL" },
    { key: "UEL", label: "Europa League", code: "UEL" }, { key: "UECL", label: "Conference League", code: "UECL" },
    { key: "MLS", label: "MLS", code: "USA" }, { key: "LIGAMX", label: "Liga MX", code: "MEX" },
    { key: "EREDIVISIE", label: "Eredivisie", code: "NED" }, { key: "PRIMEIRA", label: "Primeira Liga", code: "POR" },
    { key: "CHAMPIONSHIP", label: "Championship", code: "ENG" }, { key: "SCOTLAND", label: "Scottish Prem", code: "SCO" },
    { key: "SUPERLIG", label: "Süper Lig", code: "TUR" }, { key: "SAUDI", label: "Saudi Pro League", code: "KSA" },
    { key: "BRAZIL", label: "Brasileirão", code: "BRA" }, { key: "ARGENTINA", label: "Argentina", code: "ARG" },
    { key: "SOUTHAM", label: "South America", code: "SAM" }, { key: "INTL", label: "International", code: "INT" },
    { key: "SECOND", label: "Second divisions", code: "2ND" }, { key: "OTHER", label: "Other leagues", code: "···" },
  ],
  TENNIS: [{ key: "ATP", label: "ATP (men)", code: "ATP" }, { key: "WTA", label: "WTA (women)", code: "WTA" }, { key: "OTHER", label: "Other", code: "···" }],
  BASKETBALL: [
    { key: "EUROLEAGUE", label: "EuroLeague", code: "EUR" }, { key: "SPAIN", label: "Liga ACB", code: "ESP" },
    { key: "TURKEY", label: "Turkey BSL", code: "TUR" }, { key: "OTHER", label: "Other leagues", code: "···" },
  ],
  HOCKEY: [{ key: "AHL", label: "AHL", code: "AHL" }, { key: "OTHER", label: "Other leagues", code: "···" }],
};
export const leagueLabel = (sport?: string | null, league?: string | null) => LEAGUES[sport ?? ""]?.find((l) => l.key === league)?.label ?? null;

/** Everything that isn't sport: Polymarket's world tags. */
const WORLD_ITEMS = [
  { key: "POLITICS", label: "Politics", icon: "🏛️" }, { key: "CRYPTO", label: "Crypto", icon: "🪙" },
  { key: "WORLD", label: "World news", icon: "🌍" }, { key: "TECH", label: "Tech & science", icon: "💻" },
  { key: "CULTURE", label: "Culture", icon: "🎬" }, { key: "OTHER", label: "Everything else", icon: "✨" },
];

export type Filter = "ALL" | "PULSE" | "DEV" | "META" | "WORLD" | "SETTLED" | "SPORTS" | "NBA" | "TROLL";
export interface NavState { filter: Filter; sport: string; league: string; wtag: string }

export function SideNav({ nav, go, search, setSearch, sports, leagues, tags, originals, everything }: {
  nav: NavState; go: (n: Partial<NavState>) => void; search: string; setSearch: (s: string) => void;
  sports: Record<string, number>; leagues: Record<string, Record<string, number>>; tags: Record<string, number>;
  originals: Record<string, number>; everything: number;
}) {
  const pick = (n: Partial<NavState>) => { sfx.click(); go(n); };
  // a sport's league list folds up: closed by default, open while you're in that sport, the arrow overrides both
  const [unfold, setUnfold] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem("hunch-nav-unfold") || "{}"); } catch { return {}; } });
  const toggle = (k: string, now: boolean) => {
    sfx.chip();
    setUnfold((u) => { const n = { ...u, [k]: !now }; try { localStorage.setItem("hunch-nav-unfold", JSON.stringify(n)); } catch {} return n; });
  };
  const n = (v?: number) => (v ? v.toLocaleString() : "");
  const on = (f: Filter, extra = true) => nav.filter === f && extra;
  const allSports = Object.values(sports).reduce((a, b) => a + b, 0);

  return (
    <aside className="side-nav" aria-label="Browse markets">
      <input className="search side-search" placeholder="Search markets…" value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className="sn-group">
        <button className={`sn-item ${on("ALL") ? "on" : ""}`} onClick={() => pick({ filter: "ALL" })}><span className="sn-ic">✦</span><span className="sn-name">All markets</span><span className="sn-n">{n(everything)}</span></button>
      </div>

      <div className="sn-group">
        <div className="sn-title">HUNCH originals</div>
        <button className={`sn-item ${on("PULSE") ? "on" : ""}`} onClick={() => pick({ filter: "PULSE" })}><span className="sn-ic">⚡</span><span className="sn-name">Pulse · live chain</span><span className="sn-n">{n(originals.PULSE)}</span></button>
        <button className={`sn-item ${on("DEV") ? "on" : ""}`} onClick={() => pick({ filter: "DEV" })}><span className="sn-ic">🛠️</span><span className="sn-name">Dev · GitHub</span><span className="sn-n">{n(originals.DEV)}</span></button>
        <button className={`sn-item ${on("META") ? "on" : ""}`} onClick={() => pick({ filter: "META" })}><span className="sn-ic">🏆</span><span className="sn-name">Meta · hackathon</span><span className="sn-n">{n(originals.META)}</span></button>
        <button className={`sn-item ${on("TROLL") ? "on" : ""}`} onClick={() => pick({ filter: "TROLL" })}><span className="sn-ic">🧌</span><span className="sn-name">Troll · for the memes</span><span className="sn-n">{n(originals.TROLL)}</span></button>
        <button className={`sn-item ${on("SETTLED") ? "on" : ""}`} onClick={() => pick({ filter: "SETTLED" })}><span className="sn-ic">✅</span><span className="sn-name">Settled</span><span className="sn-n">{n(originals.SETTLED)}</span></button>
      </div>

      {SPORT_GROUPS.filter((g, gi) => gi === 0 || g.items.some((s) => sports[s.key])).map((g, gi) => (
        <div className="sn-group" key={g.title}>
          <div className="sn-title">
            {g.title}
            {gi === 0 && <button className={`sn-all ${on("SPORTS", nav.sport === "ALL") ? "on" : ""}`} onClick={() => pick({ filter: "SPORTS", sport: "ALL", league: "" })}>All {n(allSports)}</button>}
          </div>
          {g.items.filter((s) => sports[s.key] || s.key === "NBA").map((s) => {
            const isNba = s.key === "NBA";
            const active = isNba ? nav.filter === "NBA" : nav.filter === "SPORTS" && nav.sport === s.key;
            const subs = LEAGUES[s.key]?.filter((l) => leagues[s.key]?.[l.key]);
            const foldable = !!subs && subs.length > 1;
            const open = foldable && (unfold[s.key] ?? active);
            return (
              <div key={s.key} className={`sn-sport ${open ? "open" : ""}`}>
                <div className="sn-row">
                  <button className={`sn-item ${active && !nav.league ? "on" : ""} ${active ? "in" : ""}`}
                    onClick={() => pick(isNba ? { filter: "NBA" } : { filter: "SPORTS", sport: s.key, league: "" })}>
                    <span className="sn-ic">{s.icon}</span><span className="sn-name">{s.label}{isNba && <small> · court</small>}</span><span className="sn-n">{n(sports[s.key])}</span>
                  </button>
                  {foldable && (
                    <button className={`sn-fold ${open ? "open" : ""}`} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${s.label} leagues`} onClick={() => toggle(s.key, open)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                  )}
                </div>
                {open && (
                  <div className="sn-leagues">
                    {subs!.map((l) => (
                      <button key={l.key} className={`sn-league ${active && nav.league === l.key ? "on" : ""}`} onClick={() => pick({ filter: "SPORTS", sport: s.key, league: l.key })}>
                        <span className="sn-code">{l.code}</span><span className="sn-name">{l.label}</span><span className="sn-n">{n(leagues[s.key]?.[l.key])}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {WORLD_ITEMS.some((w) => tags[w.key]) && <div className="sn-group">
        <div className="sn-title">Everything else</div>
        {WORLD_ITEMS.filter((w) => tags[w.key]).map((w) => (
          <button key={w.key} className={`sn-item ${on("WORLD", nav.wtag === w.key) ? "on" : ""}`} onClick={() => pick({ filter: "WORLD", wtag: w.key })}>
            <span className="sn-ic">{w.icon}</span><span className="sn-name">{w.label}</span><span className="sn-n">{n(tags[w.key])}</span>
          </button>
        ))}
      </div>}
    </aside>
  );
}

/** Phones and small screens: the same leagues as a chip row under the sport chips. */
export function LeagueChips({ sport, league, counts, onPick }: { sport: string; league: string; counts: Record<string, number>; onPick: (l: string) => void }) {
  const subs = LEAGUES[sport]?.filter((l) => counts[l.key]);
  if (!subs || subs.length < 2) return null;
  return (
    <div className="subtags leagues">
      <button className={`subtag ${!league ? "on" : ""}`} onClick={() => { sfx.chip(); onPick(""); }}>All leagues</button>
      {subs.map((l) => (
        <button key={l.key} className={`subtag ${league === l.key ? "on" : ""}`} onClick={() => { sfx.chip(); onPick(l.key); }}>
          <span className="sn-code">{l.code}</span> {l.label} <span className="n">{counts[l.key]}</span>
        </button>
      ))}
    </div>
  );
}
