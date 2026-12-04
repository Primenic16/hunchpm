// NBA court feed: Polymarket NBA markets grouped per game, plus ESPN's free
// standings / scoreboard / injuries. Cached; the browser gets one slim JSON.
const GAMMA = "https://gamma-api.polymarket.com";
const ESPN = "https://site.api.espn.com/apis";
const nowS = () => Math.floor(Date.now() / 1000);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

const PROP_TYPES = { points: "Points", rebounds: "Rebounds", assists: "Assists", threes: "3-Pointers", steals: "Steals", blocks: "Blocks" };
const isProp = (t) => !!PROP_TYPES[t];
const fmtLine = (x) => (x > 0 ? `+${x}` : String(x));
/** Side names that carry the line, so a slip reads "Knicks -3.5" or "Over 27.5". */
function sidesFor(type, raw, line) {
  if (line == null) return raw;
  if (isProp(type) || /totals/.test(type)) return [`Over ${line}`, `Under ${line}`];
  if (/spreads/.test(type) && raw.length === 2) return [`${raw[0]} ${fmtLine(line)}`, `${raw[1]} ${fmtLine(-line)}`];
  return raw;
}

async function getJson(url) {
  const r = await fetch(url, { headers: { "accept-encoding": "gzip" } });
  if (!r.ok) throw new Error(`${url.split("?")[0]} ${r.status}`);
  return r.json();
}

/** One Polymarket market reshaped like a WORLD item, so the bet slip can use it as is. */
function item(m, e) {
  const raw = parse(m.outcomes, []);
  const prices = parse(m.outcomePrices, []).map(Number);
  const type = m.sportsMarketType || "";
  return {
    polyId: String(m.id), q: m.question, event: e.title, tag: "SPORTS", sport: "NBA",
    sides: sidesFor(type, raw, m.line ?? null), price: prices[0], type, line: m.line ?? null,
    endTs: Math.floor(Date.parse(m.gameStartTime ? m.gameStartTime.replace(" ", "T").replace("+00", "Z") : m.endDate) / 1000) || Math.floor(Date.parse(m.endDate) / 1000),
    image: null, vol24: Number(m.volume24hr || 0), slug: e.slug, open: !m.closed && m.acceptingOrders !== false,
    gap: Number(m.bestAsk ?? 1) - Number(m.bestBid ?? 0), // buy/sell gap: wide = nobody really trades this line
  };
}
const live = (i) => i.open && i.price > 0.02 && i.price < 0.98;
/** A line with a real two-sided book. Untraded lines sit at a fake 50% with a 1c bid / 99c ask. */
const real = (max) => (i) => live(i) && i.gap <= max;
/** The line the crowd splits closest to 50/50: the "main" line. */
const mainIdx = (list) => list.reduce((b, x, i) => (Math.abs(x.price - 0.5) < Math.abs(list[b].price - 0.5) ? i : b), 0);
function ladder(list) {
  const l = list.filter(real(0.15)).sort((a, b) => a.line - b.line);
  return l.length ? { lines: l, main: mainIdx(l) } : null;
}

async function loadPoly() {
  let events = [];
  for (let o = 0; o < 1000; o += 100) {
    const page = await getJson(`${GAMMA}/events?active=true&closed=false&limit=100&offset=${o}&tag_slug=nba`);
    events = events.concat(page);
    if (page.length < 100) break;
  }
  return events;
}

async function loadEspn() {
  const [st, sb, inj] = await Promise.all([
    getJson(`${ESPN}/v2/sports/basketball/nba/standings`).catch(() => null),
    getJson(`${ESPN}/site/v2/sports/basketball/nba/scoreboard`).catch(() => null),
    getJson(`${ESPN}/site/v2/sports/basketball/nba/injuries`).catch(() => null),
  ]);
  const teams = {}; // by short name ("Knicks")
  for (const conf of st?.children || []) {
    for (const en of conf.standings?.entries || []) {
      const s = Object.fromEntries((en.stats || []).map((x) => [x.name, x]));
      const t = en.team;
      teams[t.name] = {
        id: t.id, name: t.name, full: t.displayName, abbr: t.abbreviation, logo: t.logos?.[0]?.href || null,
        conf: conf.name.startsWith("East") ? "East" : "West",
        w: s.wins?.value ?? 0, l: s.losses?.value ?? 0, pct: s.winPercent?.value ?? 0,
        streak: s.streak?.displayValue || "", diff: s.differential?.displayValue || "", injuries: [],
      };
    }
  }
  const byFull = Object.fromEntries(Object.values(teams).map((t) => [t.full, t]));
  // ESPN's feed only says Out or Day-To-Day; the game tag (probable / questionable / doubtful) lives in the
  // reporter note, e.g. "downgraded from questionable to doubtful". The last tag named in a fresh note wins.
  const gameTag = (x) => {
    if (/^out$/i.test(x.status || "")) return "Out";
    const note = x.shortComment || "";
    const fresh = x.date && Date.now() - new Date(x.date).getTime() < 48 * 3600_000;
    const tags = [...note.matchAll(/\b(probable|questionable|doubtful)\b/gi)].map((m) => m[1].toLowerCase());
    if (fresh && tags.length) { const t = tags[tags.length - 1]; return t[0].toUpperCase() + t.slice(1); }
    return x.status || "";
  };
  for (const tm of inj?.injuries || []) {
    const t = byFull[tm.displayName];
    if (!t) continue;
    t.injuries = (tm.injuries || []).map((x) => ({
      name: x.athlete?.displayName || "?", short: x.athlete?.shortName || "", status: gameTag(x), espn: x.status || "", note: x.shortComment || "", date: x.date || "",
    }));
  }
  const scores = {}; // "Bucks|76ers" (away|home) -> live state
  for (const ev of sb?.events || []) {
    const c = ev.competitions?.[0];
    const home = c?.competitors?.find((x) => x.homeAway === "home"), away = c?.competitors?.find((x) => x.homeAway === "away");
    if (!home || !away) continue;
    scores[`${away.team.name}|${home.team.name}`] = {
      eventId: ev.id, state: ev.status?.type?.state, // pre | in | post
      detail: ev.status?.type?.shortDetail || "", away: Number(away.score || 0), home: Number(home.score || 0),
    };
  }
  lastEspn = { teams, scores };
  return { teams, scores };
}
let lastEspn = { teams: {}, scores: {} };

function build(events, espn) {
  const now = nowS();
  const games = [], futures = [];
  for (const e of events) {
    const labels = (e.tags || []).map((t) => t.label);
    const ms = (e.markets || []).filter((m) => !m.closed);
    if (labels.includes("Games")) {
      const items = ms.map((m) => item(m, e));
      const ml = items.find((i) => i.type === "moneyline");
      if (!ml) continue;
      const [awayName, homeName] = e.title.split(/\s+vs\.?\s+/i);
      const score = espn.scores[`${awayName}|${homeName}`] || null;
      const start = ml.endTs;
      if (start < now - 5 * 3600 || score?.state === "post") continue; // finished
      if (!(ml.price > 0.01 && ml.price < 0.99) && score?.state !== "in") continue;
      const of = (t) => items.filter((i) => i.type === t);
      const props = {};
      for (const t of Object.keys(PROP_TYPES)) {
        const groups = {};
        for (const i of of(t).filter(real(0.12))) (groups[i.q.split(":")[0]] ||= []).push(i);
        for (const [player, list] of Object.entries(groups)) {
          const main = list[mainIdx(list)];
          (props[player] ||= []).push({ stat: PROP_TYPES[t], line: main.line, ...main });
        }
      }
      const teamTotals = {};
      for (const i of of("team_totals").filter(real(0.15))) (teamTotals[i.q.split(" Team Total")[0]] ||= []).push(i);
      const pick = (l) => (l && l.length ? l[mainIdx(l)] : null);
      const extras = [
        of("first_half_moneyline").find(live),
        pick(of("first_half_spreads").filter(real(0.15))),
        pick(of("first_half_totals").filter(real(0.15))),
        ...Object.values(teamTotals).map(pick),
        of("basketball_game_overtime").find(live),
        of("basketball_team_to_score_first").find(live),
      ].filter(Boolean);
      games.push({
        slug: e.slug, title: e.title, start, bettable: start > now + 600 && ml.open,
        away: espn.teams[awayName] || { name: awayName, injuries: [] }, home: espn.teams[homeName] || { name: homeName, injuries: [] },
        score, vol: Number(e.volume24hr || 0),
        moneyline: ml, spread: ladder(of("spreads")), total: ladder(of("totals")),
        props: Object.entries(props).map(([player, list]) => ({ player, list })).sort((a, b) => b.list.length - a.list.length),
        extras,
      });
    } else {
      const list = ms.map((m) => ({ ...item(m, e), label: m.groupItemTitle || m.question })).filter(live).sort((a, b) => b.price - a.price).slice(0, 10);
      if (list.length) futures.push({ title: e.title.replace(/^NBA:\s*/, ""), slug: e.slug, vol: Number(e.volume24hr || 0), list });
    }
  }
  games.sort((a, b) => a.start - b.start);
  futures.sort((a, b) => b.vol - a.vol);
  const standings = Object.values(espn.teams).map(({ injuries, ...t }) => ({ ...t, out: injuries.filter((x) => /out/i.test(x.status)).length })).sort((a, b) => b.pct - a.pct || b.w - a.w);
  const injuries = Object.values(espn.teams).filter((t) => t.injuries.length).map((t) => ({ team: t.name, abbr: t.abbr, logo: t.logo, players: t.injuries })).sort((a, b) => a.team.localeCompare(b.team));
  return { at: Date.now(), games, futures, standings, injuries };
}

let cache = { at: 0, data: null };
let loading = null;
function nbaData() {
  if (Date.now() - cache.at > 120_000 && !loading) {
    loading = Promise.all([loadPoly(), loadEspn()])
      .then(([ev, es]) => { cache = { at: Date.now(), data: build(ev, es) }; })
      .catch((e) => { console.error("nba feed:", e.message); })
      .finally(() => { loading = null; });
  }
  return cache.data ? Promise.resolve(cache.data) : (loading || Promise.resolve()).then(() => cache.data);
}
/** For openWorld: is this Polymarket id an NBA market we know? */
function nbaLookup(polyId) {
  const d = cache.data;
  if (!d) return null;
  for (const g of d.games) {
    for (const i of [g.moneyline, ...(g.spread?.lines || []), ...(g.total?.lines || []), ...g.extras, ...g.props.flatMap((p) => p.list)]) if (i.polyId === polyId) return i;
  }
  for (const f of d.futures) for (const i of f.list) if (i.polyId === polyId) return i;
  return null;
}

// ---------- lineups: ESPN depth chart (projected) or the box score (confirmed once the game starts) ----------
const POS = ["pg", "sg", "sf", "pf", "c"];
const depthCache = new Map(); // team id -> { at, data }
async function depth(teamId) {
  const hit = depthCache.get(teamId);
  if (hit && Date.now() - hit.at < 20 * 60_000) return hit.data;
  const d = await getJson(`${ESPN}/site/v2/sports/basketball/nba/teams/${teamId}/depthcharts`);
  const p = d.depthchart?.[0]?.positions || {};
  const used = new Set();
  const starters = [];
  for (const k of POS) {
    const list = (p[k]?.athletes || []).map((a) => ({ id: a.id, name: a.displayName, status: a.injuries?.[0]?.status || "" }));
    const first = list[0];
    const pick = list.find((a) => !/out/i.test(a.status) && !used.has(a.id));
    if (!pick) continue;
    used.add(pick.id);
    starters.push({ pos: k.toUpperCase(), ...pick, replaces: first && first.id !== pick.id && /out/i.test(first.status) ? first.name : null });
  }
  const bench = [];
  for (const k of POS) for (const a of p[k]?.athletes || []) {
    if (used.has(a.id)) continue;
    used.add(a.id);
    bench.push({ id: a.id, name: a.displayName, status: a.injuries?.[0]?.status || "" });
  }
  const data = { starters, bench };
  depthCache.set(teamId, { at: Date.now(), data });
  return data;
}
async function confirmed(eventId) {
  const s = await getJson(`${ESPN}/site/v2/sports/basketball/nba/summary?event=${eventId}`);
  const out = {};
  for (const team of s.boxscore?.players || []) {
    const ath = team.statistics?.[0]?.athletes || [];
    const starters = ath.filter((a) => a.starter).map((a) => ({ id: a.athlete.id, name: a.athlete.displayName, pos: a.athlete.position?.abbreviation || "", status: "" }));
    const bench = ath.filter((a) => !a.starter).map((a) => ({ id: a.athlete.id, name: a.athlete.displayName, status: a.didNotPlay ? "DNP" : "" }));
    if (starters.length) out[team.team.name] = { starters, bench };
  }
  return out;
}
/** GET /api/lineup?away=Trail Blazers&home=Knicks */
async function lineup(q = {}) {
  if (!lastEspn.teams[q.away]) await nbaData();
  const away = lastEspn.teams[q.away], home = lastEspn.teams[q.home];
  if (!away?.id || !home?.id) return { status: 404, body: { error: "unknown teams" } };
  const sc = lastEspn.scores[`${q.away}|${q.home}`];
  if (sc?.eventId && sc.state !== "pre") {
    const c = await confirmed(sc.eventId).catch(() => ({}));
    if (c[q.away] && c[q.home]) return { status: 200, body: { confirmed: true, away: c[q.away], home: c[q.home] } };
  }
  const [a, h] = await Promise.all([depth(away.id), depth(home.id)]);
  // put the injury report's game tag (Probable / Questionable / Doubtful / Out) on each player
  const tag = (lu, team) => {
    const by = new Map((team.injuries || []).map((x) => [x.name, x.status]));
    const fix = (p) => ({ ...p, status: by.get(p.name) || p.status });
    return { starters: lu.starters.map(fix), bench: lu.bench.map(fix) };
  };
  return { status: 200, body: { confirmed: false, away: tag(a, away), home: tag(h, home) } };
}

module.exports = { lineup, nbaData, nbaLookup, isProp, sidesFor };
