// Team logos + colours for game rows (2026-11-23 redesign, design/REDESIGN_PLAN.md §4).
// Source: Polymarket's public team list (gamma /teams: name, league, logo, colour). ~51k teams, pulled once a day
// in parallel pages, kept in memory and in a temp file so a dev restart doesn't wait 16 s again.
// Matched by league + name: a name alone picks the wrong team (M80 is a Rainbow Six, CS2, Valorant... team).
const fs = require("fs");
const os = require("os");
const path = require("path");

const GAMMA = "https://gamma-api.polymarket.com";
const FILE = path.join(os.tmpdir(), "hunch-teams-v2.json");
const DAY = 24 * 3600 * 1000;

// Our sport -> Polymarket league codes. Sports not listed accept any non-esports, non-US league (soccer etc.).
const LEAGUES_OF = {
  CS2: ["csgo"], DOTA2: ["dota2"], VALORANT: ["valorant"], LOL: ["lol"],
  NBA: ["nba", "nbasl"], NFL: ["nfl"], NHL: ["nhl"], MLB: ["mlb"], UFC: ["ufc", "mma"],
};
const ESPORT = new Set(["csgo", "dota2", "valorant", "lol", "r6siege", "rl", "ow", "pubg", "mlbb", "wildrift", "kog", "cod", "sc2", "hok", "fifa", "apex"]);
const US = new Set(["nba", "nbasl", "nfl", "nhl", "mlb", "wnba", "ufc", "mma"]);
const ESPORT_SPORTS = new Set(["CS2", "DOTA2", "VALORANT", "LOL", "ESPORTS"]);

const DROP = new Set(["fc", "sc", "cf", "afc", "ac", "cd", "club", "the", "team", "esports", "gaming", "fk", "sk", "if", "bk", "ssc", "as", "us", "ca", "1945"]);
function norm(s) {
  const words = String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const kept = words.filter((w) => !DROP.has(w));
  return (kept.length ? kept : words).join(" ");
}

let index = null; // norm name -> [{ n, l, logo, c }]
let loading = null;
let loadedAt = 0;

function build(teams) {
  const m = new Map();
  const add = (k, t) => { if (!k) return; const a = m.get(k); if (a) { if (!a.includes(t)) a.push(t); } else m.set(k, [t]); };
  for (const t of teams) {
    const k = norm(t.n);
    add(k, t);
    if (US.has(t.l)) { // NBA rows say "Grizzlies", the list says "Memphis Grizzlies"
      const w = k.split(" ");
      if (w.length > 1) { add(w.slice(-1).join(" "), t); if (w.length > 2) add(w.slice(-2).join(" "), t); }
    }
  }
  return m;
}

async function pull() {
  const out = [];
  let offset = 0, done = false;
  while (!done) {
    const pages = await Promise.all(Array.from({ length: 10 }, (_, k) =>
      fetch(`${GAMMA}/teams?limit=100&offset=${offset + k * 100}`).then((r) => (r.ok ? r.json() : [])).catch(() => [])));
    for (const p of pages) for (const t of p) if (t?.name && (t.logo || t.color)) out.push({ n: t.name, l: String(t.league || "").toLowerCase(), logo: t.logo || null, c: t.color || null, a: t.abbreviation || null });
    if (pages.some((p) => !Array.isArray(p) || p.length < 100)) done = true;
    offset += 1000;
    if (offset > 120_000) done = true;
  }
  return out;
}

/** Starts (or refreshes) the team list. Resolves when an index is ready. */
function ready() {
  if (index && Date.now() - loadedAt < DAY) return Promise.resolve(index);
  if (!index) {
    try {
      const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
      if (Array.isArray(j.teams) && j.teams.length) { index = build(j.teams); loadedAt = j.at || 0; if (Date.now() - loadedAt < DAY) return Promise.resolve(index); }
    } catch {}
  }
  if (!loading) {
    loading = pull().then((teams) => {
      if (teams.length > 1000) {
        index = build(teams); loadedAt = Date.now();
        try { fs.writeFileSync(FILE, JSON.stringify({ at: loadedAt, teams })); } catch {}
      }
      return index;
    }).catch(() => index).finally(() => { loading = null; });
  }
  return index ? Promise.resolve(index) : loading;
}

// US leagues: ESPN's logos read better than Polymarket's text tiles. Polymarket abbreviation -> ESPN's, where they differ.
const ESPN_LEAGUE = { nba: "nba", nbasl: "nba", nfl: "nfl", nhl: "nhl", mlb: "mlb" };
const ESPN_FIX = {
  nba: { was: "wsh", nyk: "ny", uta: "utah", gsw: "gs", sas: "sa", nop: "no" },
  nfl: { la: "lar", was: "wsh" },
  nhl: { lak: "la", cal: "cgy", las: "vgk", mon: "mtl" },
  mlb: { cws: "chw" },
};
function espnLogo(t) {
  const lg = ESPN_LEAGUE[t.l];
  if (!lg || !t.a || !/^[a-z]{2,4}$/i.test(t.a)) return null;
  const a = t.a.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/${lg}/500/${ESPN_FIX[lg][a] || a}.png`;
}

/** Best team record for a name inside a sport, or null. */
function find(name, sport) {
  if (!index) return null;
  const list = index.get(norm(name));
  if (!list) return null;
  const want = LEAGUES_OF[sport];
  let ok;
  if (want) ok = list.filter((t) => want.includes(t.l));
  else if (ESPORT_SPORTS.has(sport)) ok = list.filter((t) => ESPORT.has(t.l));
  else ok = list.filter((t) => !ESPORT.has(t.l) && !US.has(t.l));
  if (!ok.length) return null;
  return ok.find((t) => t.l === want?.[0] && t.logo) || ok.find((t) => t.logo && t.c) || ok.find((t) => t.logo) || ok[0]; // the main league first
}

/** "Counter-Strike: NIP vs M80 (BO3) - Stage" -> ["NIP", "M80"]; null when the title isn't a match. */
function teamsOf(title) {
  let t = String(title || "").replace(/^[^:]{1,40}:\s*/, "").replace(/\s+-\s+.*$/, "").replace(/\s*\((BO|Bo)\d+\)\s*$/, "").trim();
  const parts = t.split(/\s+vs\.?\s+/i).map((s) => s.trim()).filter(Boolean);
  return parts.length === 2 ? parts : null;
}

/** Adds `vs` ([{name, logo, color}] x2) and `pick` (which outcome this market is, for 3-way soccer) to a game item. */
function decorate(item) {
  if (item.kind !== "game") return item;
  const own = item.sides[0] !== "Yes" && !/^(over|under)$/i.test(item.sides[0]) ? item.sides.map((x) => String(x).trim()) : null; // "Grizzlies"/"Hornets"
  const names = own || teamsOf(item.event);
  if (!names) return item;
  const vs = names.map((n) => {
    const t = find(n, item.sport);
    const espn = t ? espnLogo(t) : null;
    return { name: n, logo: espn || t?.logo || null, alt: espn ? t.logo || null : null, color: t?.c || null };
  });
  let pick = null;
  if (item.sides[0] === "Yes") {
    if (/end in a draw\??$/i.test(item.q)) pick = "Draw";
    else { const m = item.q.match(/^Will (.+?) win( on \d{4}-\d{2}-\d{2})?\??$/i); if (m) pick = m[1].trim(); }
  }
  return { ...item, vs, pick };
}

module.exports = { ready, decorate, teamsOf, find, norm };
