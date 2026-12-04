// Free, fresh game facts for the girls' pre-bet chat, straight from ESPN's public feeds, for every league ESPN covers
// with team schedules: each team's last 10, the last 5 meetings with scores, rest / back-to-back, injuries, lineup state.
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";

// HUNCH sport / league -> ESPN path. Leagues ESPN has no team schedules for (tennis, UFC, F1, esports...) are left out.
const PATHS = {
  NBA: "basketball/nba", NFL: "football/nfl", NHL: "hockey/nhl", MLB: "baseball/mlb",
  NCAAF: "football/college-football", NCAAB: "basketball/mens-college-basketball",
  EPL: "soccer/eng.1", LALIGA: "soccer/esp.1", SERIEA: "soccer/ita.1", BUNDESLIGA: "soccer/ger.1", LIGUE1: "soccer/fra.1",
  UCL: "soccer/uefa.champions", UEL: "soccer/uefa.europa", UECL: "soccer/uefa.europa.conf", MLS: "soccer/usa.1",
  LIGAMX: "soccer/mex.1", EREDIVISIE: "soccer/ned.1", PRIMEIRA: "soccer/por.1", CHAMPIONSHIP: "soccer/eng.2",
  SCOTLAND: "soccer/sco.1", SUPERLIG: "soccer/tur.1", SAUDI: "soccer/ksa.1", BRAZIL: "soccer/bra.1", ARGENTINA: "soccer/arg.1",
};
const pathFor = (sport, league) => PATHS[league] || PATHS[sport] || null;
const isSoccer = (p) => p.startsWith("soccer/");

const cache = new Map(); // url -> { at, data }
async function getJson(url, ttl = 10 * 60_000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`espn ${r.status}`);
  const data = await r.json();
  cache.set(url, { at: Date.now(), data });
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return data;
}

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(fc|cf|afc|sc|the)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
function nameHit(team, text) {
  const t = ` ${norm(text)} `;
  return [team.displayName, team.shortDisplayName, team.name, team.location].filter(Boolean).some((n) => { const k = norm(n); return k.length > 2 && t.includes(` ${k} `); });
}
const ymd = (ts) => new Date(ts).toISOString().slice(0, 10).replace(/-/g, "");

/** Find the ESPN game for a market: same league, kickoff within a day, both team names in the title. */
async function findGame(path, title, kickTs) {
  const days = kickTs ? [kickTs * 1000, kickTs * 1000 - 86400_000, kickTs * 1000 + 86400_000] : [Date.now(), Date.now() + 86400_000];
  for (const d of days) {
    const sb = await getJson(`${ESPN}/${path}/scoreboard?dates=${ymd(d)}`, 5 * 60_000).catch(() => null);
    for (const e of sb?.events || []) {
      const cs = e.competitions?.[0]?.competitors || [];
      if (cs.length === 2 && cs.every((c) => nameHit(c.team, title))) {
        const side = (ha) => cs.find((c) => c.homeAway === ha)?.team;
        return { id: e.id, ts: Date.parse(e.date), away: side("away"), home: side("home"), state: e.status?.type?.state };
      }
    }
  }
  return null;
}

/** Completed games of one team, oldest first: { ts, oppId, opp, home, us, them, win, draw } */
async function games(path, teamId, season) {
  const qs = season ? `?season=${season}${isSoccer(path) ? "" : "&seasontype=2"}` : "";
  const d = await getJson(`${ESPN}/${path}/teams/${teamId}/schedule${qs}`, season ? 24 * 3600_000 : 20 * 60_000);
  const out = [];
  for (const e of d.events || []) {
    const c = e.competitions?.[0];
    if (!c?.status?.type?.completed) continue;
    const me = c.competitors.find((x) => String(x.team.id) === String(teamId));
    const op = c.competitors.find((x) => String(x.team.id) !== String(teamId));
    if (!me || !op) continue;
    const sc = (x) => Number(typeof x.score === "object" ? x.score?.value ?? x.score?.displayValue : x.score);
    const us = sc(me), them = sc(op);
    out.push({ ts: Date.parse(e.date), oppId: String(op.team.id), opp: op.team.abbreviation || op.team.shortDisplayName, home: me.homeAway === "home", us, them, win: !!me.winner, draw: us === them });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

const day = (ts) => new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const res = (g) => (g.draw ? "D" : g.win ? "W" : "L");
const word = (g) => (g.draw ? "drew" : g.win ? "beat" : "lost to");
const line = (g) => `${word(g)} ${g.opp} ${g.us}-${g.them} (${g.home ? "home" : "away"})`;
const rec = (l) => { const w = l.filter((g) => g.win).length, dr = l.filter((g) => g.draw).length, lo = l.length - w - dr; return `won ${w}, ${dr ? `drew ${dr}, ` : ""}lost ${lo}`; };
// calendar days between two times in US Eastern (how the leagues count back-to-backs)
const etDay = (ts) => Math.floor(Date.parse(new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" })) / 86400_000);

async function injuriesAndLineup(path, eventId) {
  const s = await getJson(`${ESPN}/${path}/summary?event=${eventId}`, 10 * 60_000).catch(() => null);
  const inj = {};
  for (const t of s?.injuries || []) {
    inj[String(t.team?.id)] = (t.injuries || []).slice(0, 8).map((x) => `${x.athlete?.displayName} (${x.status || x.type?.description || "injured"})`);
  }
  // confirmed starters: soccer "rosters" once the teamsheet is out, other sports the box score once it starts
  let confirmed = (s?.rosters || []).some((r) => (r.roster || []).some((p) => p.starter));
  if (!confirmed) confirmed = (s?.boxscore?.players || []).some((t) => (t.statistics?.[0]?.athletes || []).some((a) => a.starter));
  return { inj, confirmed };
}

/** Everything the girls need for one game, or null when ESPN does not cover it. */
async function gameFacts({ sport, league, title, kickTs }) {
  const path = pathFor(sport, league);
  if (!path) return null;
  const g = await findGame(path, title, kickTs);
  if (!g?.away || !g?.home) return null;
  const yr = new Date().getUTCFullYear(), mo = new Date().getUTCMonth();
  // ESPN season labels: US leagues use the year the season ends, soccer the year it starts
  const season = isSoccer(path) ? (mo >= 6 ? yr : yr - 1) : (mo >= 8 ? yr + 1 : yr);
  const [aNow, hNow, aP1, aP2, extra] = await Promise.all([
    games(path, g.away.id), games(path, g.home.id),
    games(path, g.away.id, season - 1).catch(() => []), games(path, g.away.id, season - 2).catch(() => []),
    injuriesAndLineup(path, g.id),
  ]);
  const before = (l) => l.filter((x) => x.ts < g.ts - 3600_000); // never count this game itself
  const team = (t, all) => {
    const list = before(all);
    const last10 = list.slice(-10);
    const last = list[list.length - 1];
    const restDays = last ? etDay(g.ts) - etDay(last.ts) - 1 : null; // 0 = played yesterday
    const homeG = list.filter((x) => x.home), roadG = list.filter((x) => !x.home);
    return {
      name: t.displayName, last10: rec(last10), recent: last10.slice(-5).reverse().map(line),
      lastGame: last ? `${day(last.ts)}: ${line(last)}` : null, restDays,
      backToBack: !isSoccer(path) && restDays !== null ? restDays === 0 : null,
      homeRecord: rec(homeG), roadRecord: rec(roadG), injuries: extra.inj[String(t.id)] || [],
    };
  };
  const seen = new Set();
  const meet = before([...aP2, ...aP1, ...aNow]).filter((x) => x.oppId === String(g.home.id) && !seen.has(x.ts) && seen.add(x.ts)).slice(-5).reverse();
  const [sp, lg] = path.split("/");
  const url = sp === "soccer" ? `https://www.espn.com/soccer/match/_/gameId/${g.id}` : `https://www.espn.com/${lg}/game/_/gameId/${g.id}`;
  return {
    url, league: league || sport, kickoff: new Date(g.ts).toUTCString(), lineupConfirmed: extra.confirmed,
    away: team(g.away, aNow), home: team(g.home, hNow),
    h2h: { record: meet.length ? `in the last ${meet.length} meetings ${g.away.displayName} ${rec(meet)} against ${g.home.displayName}` : "no recent meetings found",
      games: meet.map((x) => `${day(x.ts)}: ${g.away.displayName} ${word(x)} ${g.home.displayName} ${x.us}-${x.them}`) },
  };
}


const OUT = /^(out|injured reserve|suspended|ir)/i;
/** Starting lineups for both teams: the official ones once posted (ESPN game summary), else ESPN's depth chart,
 *  where an injured starter is swapped for the next healthy player at that spot. */
async function lineups({ sport, league, title, kickTs }) {
  const path = pathFor(sport, league);
  if (!path) return null;
  const g = await findGame(path, title, kickTs);
  if (!g?.away || !g?.home) return null;
  const s = await getJson(`${ESPN}/${path}/summary?event=${g.id}`, 5 * 60_000).catch(() => null);
  const injured = {};
  for (const t of s?.injuries || []) for (const x of t.injuries || []) injured[x.athlete?.displayName] = x.status || "injured";
  const official = (teamId) => {
    const r = (s?.rosters || []).find((x) => String(x.team?.id) === String(teamId));
    let list = (r?.roster || []).filter((p) => p.starter).map((p) => ({ pos: p.position?.abbreviation || "", name: p.athlete?.displayName }));
    if (!list.length) {
      const b = (s?.boxscore?.players || []).find((x) => String(x.team?.id) === String(teamId));
      list = (b?.statistics?.[0]?.athletes || []).filter((a) => a.starter).map((a) => ({ pos: a.athlete?.position?.abbreviation || "", name: a.athlete?.displayName }));
    }
    return list;
  };
  const depth = async (teamId) => {
    const d = await getJson(`${ESPN}/${path}/teams/${teamId}/depthcharts`, 60 * 60_000).catch(() => null);
    const charts = (d?.depthchart || []).filter((c) => !/special|power play|penalty/i.test(c.name || ""));
    const used = new Set(), out = [];
    for (const c of charts) for (const [pos, v] of Object.entries(c.positions || {})) {
      const all = v.athletes || [];
      const status = (a) => a.injuries?.[0]?.status || injured[a.displayName] || "";
      const first = all[0];
      if (!first || used.has(first.displayName)) continue;
      if (OUT.test(status(first))) {
        const sub = all.find((a) => !OUT.test(status(a)) && !used.has(a.displayName));
        if (sub) { used.add(sub.displayName); out.push({ pos: pos.toUpperCase(), name: sub.displayName, status: status(sub), replaces: `${first.displayName} (${status(first)})` }); continue; }
      }
      used.add(first.displayName);
      out.push({ pos: pos.toUpperCase(), name: first.displayName, status: status(first) });
    }
    return out;
  };
  const side = async (t) => {
    const off = official(t.id);
    const players = off.length ? off.map((p) => ({ ...p, status: injured[p.name] || "" })) : await depth(t.id);
    return { name: t.displayName, short: t.abbreviation || t.shortDisplayName, logo: t.logo || null, confirmed: off.length > 0, players, color: t.color ? `#${t.color}` : null, missing: [] };
  };
  const [away, home] = await Promise.all([side(g.away), side(g.home)]);
  // injured players, split by team using the summary's injury blocks
  for (const t of s?.injuries || []) {
    const who = String(t.team?.id) === String(g.away.id) ? away : String(t.team?.id) === String(g.home.id) ? home : null;
    if (who) who.missing = (t.injuries || []).filter((x) => !who.players.some((p) => p.name === x.athlete?.displayName)).slice(0, 8).map((x) => `${x.athlete?.displayName} (${x.status || "injured"})`);
  }
  return { kickoff: new Date(g.ts).toISOString(), away, home };
}

module.exports = { gameFacts, pathFor, lineups };
