// HUNCH server routes (dev: mounted by vite.config.ts; later: Vercel functions).
// Each handler: async (input) => { status, body }.
const { PublicKey, Connection, Keypair, LAMPORTS_PER_SOL, Transaction, SystemProgram } = require("@solana/web3.js");
const { builderClient, readMarkets, writeMarkets, balances, faucet, loadBuilder, DEVNET_RPC } = require("../scripts/lib.cjs");

const { nbaData, nbaLookup, sidesFor, lineup } = require("./nba.cjs");
const teams = require("./teams.cjs");
if (!process.env.HUNCH_NO_PREFETCH) teams.ready().catch(() => {}); // start the team list (logos) as soon as the server is up
const GAMMA = "https://gamma-api.polymarket.com";
const nowS = () => Math.floor(Date.now() / 1000);
const WORLD_LIQ = Number(process.env.WORLD_LIQ || 200);

// ---------- mainnet relay (read-only, for the ticker) ----------
const READS = new Set(["getRecentPerformanceSamples", "getSlot", "getRecentPrioritizationFees"]);
async function mainnet(body) {
  if (!READS.has(body?.method)) return { status: 400, body: { error: { message: "method not allowed" } } };
  const r = await fetch(process.env.MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: body.method, params: body.params ?? [] }),
  });
  return { status: r.status, body: await r.json() };
}

// ---------- devnet relay: when a player's own internet is rate-limited by every free Solana server,
// the app sends its devnet calls through here instead (the server's address isn't blocked) ----------
const DEVNET_OK = new Set([
  "getLatestBlockhash", "getRecentBlockhash", "sendTransaction", "simulateTransaction", "getSignatureStatuses", "getTransaction",
  "getAccountInfo", "getMultipleAccounts", "getBalance", "getTokenAccountBalance", "getTokenAccountsByOwner", "getProgramAccounts",
  "getBlockHeight", "getSlot", "getEpochInfo", "getMinimumBalanceForRentExemption", "getFeeForMessage", "getSignaturesForAddress",
  "getRecentPrioritizationFees", "getVersion", "getGenesisHash", "isBlockhashValid", "getTokenSupply", "getParsedAccountInfo",
]);
async function devnet(body) {
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.length || calls.length > 20 || calls.some((c) => !DEVNET_OK.has(c?.method))) return { status: 400, body: { jsonrpc: "2.0", id: null, error: { code: -32601, message: "method not allowed" } } };
  const { rpcFetch, DEVNET_RPC } = require("../scripts/lib.cjs");
  const r = await rpcFetch(DEVNET_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

// ---------- gas station: a pinch of devnet SOL for a visitor's burner ----------
async function gas(body) {
  const to = new PublicKey(body.wallet);
  const conn = require("../scripts/lib.cjs").devnetConn();
  if ((await conn.getBalance(to)) >= 0.004 * LAMPORTS_PER_SOL) return { status: 200, body: { ok: true, skipped: "has-sol" } };
  const kp = loadBuilder();
  if ((await conn.getBalance(kp.publicKey)) < 0.05 * LAMPORTS_PER_SOL) return { status: 503, body: { error: "gas station empty" } };
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: to, lamports: 0.01 * LAMPORTS_PER_SOL }));
  return { status: 200, body: { ok: true, signature: await conn.sendTransaction(tx, [kp]) } };
}

// ---------- world feed: open Polymarket markets, reshaped for HUNCH ----------
const TAGS = [
  ["Esports", "ESPORTS"], ["Sports", "SPORTS"], ["Crypto", "CRYPTO"], ["Politics", "POLITICS"], ["Elections", "POLITICS"],
  ["Geopolitics", "WORLD"], ["World", "WORLD"], ["Tech", "TECH"], ["Science", "TECH"], ["Culture", "CULTURE"], ["Pop Culture", "CULTURE"],
];
function tagOf(event) {
  const labels = (event.tags || []).map((t) => t.label);
  for (const [k, v] of TAGS) if (labels.includes(k)) return v;
  return "OTHER";
}
// Sport of an event, from Polymarket's labels. Order matters: league before the generic sport.
const SPORTS = [
  ["NBA", ["NBA"]], ["NFL", ["NFL", "NFL (All)"]], ["NCAAF", ["CFB (All)", "NCAAF", "NCAA Football", "CFB"]],
  ["NCAAB", ["NCAA Basketball", "CWBB", "NCAA"]], ["NHL", ["NHL"]], ["MLB", ["MLB", "Baseball"]],
  ["SOCCER", ["Soccer", "EPL", "Premier League", "UCL", "MLS", "La Liga", "Bundesliga", "Serie A", "Ligue 1", "UEL", "AFC"]],
  ["TENNIS", ["Tennis"]], ["UFC", ["UFC", "mma", "Combat Sports", "Boxing"]], ["F1", ["Formula 1", "f1"]],
  ["GOLF", ["Golf", "PGA"]], ["CRICKET", ["Cricket"]], ["BASKETBALL", ["Basketball"]], ["HOCKEY", ["Hockey"]],
  ["CS2", ["counter strike 2", "Counter Strike", "CS2"]], ["VALORANT", ["Valorant"]], ["DOTA2", ["Dota 2"]],
  ["LOL", ["League of Legends", "LoL"]], ["TABLE TENNIS", ["Table Tennis"]],
];
function sportOf(event) {
  const labels = (event.tags || []).map((t) => t.label);
  for (const [k, keys] of SPORTS) if (keys.some((x) => labels.includes(x))) return k;
  if (labels.includes("Esports")) return "ESPORTS";
  if (labels.includes("Sports")) return "OTHER SPORTS";
  return null;
}
// League inside a sport, from Polymarket's labels. First match wins, so the order is the order shown on the site.
const LEAGUES = {
  SOCCER: [
    ["EPL", ["EPL", "Premier League"]], ["LALIGA", ["La Liga"]], ["SERIEA", ["Serie A"]], ["BUNDESLIGA", ["Bundesliga"]], ["LIGUE1", ["Ligue 1"]],
    ["UCL", ["UCL", "Champions League", "UCL Matchday", "UEFA Champions League"]], ["UEL", ["UEL", "UEFA Europa League", "Europa League", "UEL Matchday"]],
    ["UECL", ["Europa Conference League", "Conference League"]], ["MLS", ["MLS"]], ["LIGAMX", ["Liga MX"]], ["EREDIVISIE", ["Eredivisie"]],
    ["PRIMEIRA", ["Primeira Liga", "Taca de Portugal"]], ["CHAMPIONSHIP", ["EFL Championship", "League One"]], ["SCOTLAND", ["Scottish Premiership"]],
    ["SUPERLIG", ["Süper Lig", "Turkey 1. Lig"]], ["SAUDI", ["Saudi Professional League"]], ["BRAZIL", ["Brazil Serie A"]],
    ["ARGENTINA", ["Argentina Primera División", "Primera Nacional"]], ["SOUTHAM", ["Copa Sudamericana", "Copa Libertadores", "LigaPro Primera A", "chile primera", "peru liga 1", "Colombia Primera A", "Bolivia LFPB", "Primera División (Venezuela)", "Primera B (Chile)"]],
    ["INTL", ["UEFA Nations League", "UNL Matchday", "AFC", "Afcon", "Africa Cup of Nations", "Qualification", "World Cup", "FIFA World Cup"]],
    ["SECOND", ["La Liga 2", "Bundesliga 2", "Serie B", "Ligue 2", "Serie C", "Primera Federación"]],
  ],
  TENNIS: [["ATP", ["ATP", "ATP Finals"]], ["WTA", ["WTA"]]],
  BASKETBALL: [["EUROLEAGUE", ["EuroLeague", "Euroleague"]], ["SPAIN", ["Liga Endesa"]], ["TURKEY", ["Turkey BSL"]]],
  HOCKEY: [["AHL", ["AHL"]]],
};
function leagueOf(event, sport) {
  const list = LEAGUES[sport];
  if (!list) return null;
  const labels = (event.tags || []).map((t) => t.label);
  if (sport === "SOCCER" && labels.includes("Brazil Serie A")) return "BRAZIL"; // before plain "Serie A"
  for (const [k, keys] of list) if (keys.some((x) => labels.includes(x))) return k;
  return "OTHER";
}
// How close a market is to "the actual game". Sport views and search list them in this order:
// 0 = who wins a match, 1 = main lines (spread, total, both teams score), 2 = futures (who wins the league),
// 3 = props and details (exact score, player stats, quarters, corners). Old games sink to the bottom.
const MAIN_TYPES = new Set(["moneyline", "child_moneyline", "f1_race_winner"]);
const LINE_TYPES = new Set(["spreads", "totals", "both_teams_to_score", "team_totals", "soccer_team_totals", "map_handicap", "tennis_set_handicap",
  "tennis_match_totals", "exact_margin", "soccer_halftime_result", "tennis_first_set_winner", "f1_race_podium", "soccer_team_to_advance"]);
const parseTime = (s) => { if (!s) return 0; const t = Date.parse(String(s).replace(" ", "T").replace(/\+00$/, "Z")); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
function gameInfo(e, m) {
  const type = m.sportsMarketType || "";
  const isGame = !!type || (/\bvs\.?\s/i.test(e.title || "") && !!(m.gameStartTime || e.startTime));
  if (!isGame) return { kind: "future", tier: 2, start: 0 };
  const start = parseTime(m.gameStartTime) || parseTime(e.startTime);
  const tier = !type || MAIN_TYPES.has(type) ? 0 : LINE_TYPES.has(type) ? 1 : 3;
  return { kind: "game", tier, start, mtype: type || null };
}
/** Matches first (soonest kick-off, live games on top), then futures by volume, then props. */
function byMatchFirst(list, now) {
  const tierOf = (i) => (i.kind === "game" && i.start && i.start < now - 4 * 3600 ? 4 : i.tier ?? 2);
  return [...list].sort((a, b) => {
    const ta = tierOf(a), tb = tierOf(b);
    if (ta !== tb) return ta - tb;
    if (ta === 2 || ta === 4) return b.vol24 - a.vol24;
    if ((a.start || 0) !== (b.start || 0)) return (a.start || 0) - (b.start || 0);
    if (a.event !== b.event) return a.event < b.event ? -1 : 1; // keep one match's lines together
    return b.vol24 - a.vol24;
  });
}
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
let worldCache = { at: 0, items: [] };
let worldLoading = null;

/** Every open Polymarket event, refreshed every 5 minutes in the background. */
function fetchWorld() {
  const fresh = Date.now() - worldCache.at < 300_000;
  if (!fresh && !worldLoading) worldLoading = loadAllWorld().then((items) => { worldCache = { at: Date.now(), items }; if (!process.env.VERCEL) loadExtraSports(); }).finally(() => { worldLoading = null; });
  // first call waits; later calls answer from cache while a refresh runs
  return worldCache.items.length ? Promise.resolve(worldCache.items) : worldLoading.then(() => worldCache.items);
}

// Polymarket stops paging at offset 2100, so busy markets crowd out most matches. After the main pass,
// fetch each sport/league on its own (newest first) and merge them in, so every league shows its games.
const SPORT_SLUGS = [["soccer", 2000], ["uel", 400], ["ucl", 400], ["uecl", 300], ["epl", 400], ["la-liga", 400], ["serie-a", 300], ["bundesliga", 300],
  ["ligue-1", 300], ["mls", 200], ["liga-mx", 200], ["eredivisie", 200], ["nba", 600], ["nfl", 800], ["nhl", 400], ["tennis", 600],
  ["esports", 800], ["ufc", 200], ["cfb", 600], ["college-basketball", 400], ["cricket", 300], ["f1", 200], ["mlb", 200], ["golf", 200]];
let extraLoading = null;
function loadExtraSports() {
  if (extraLoading) return extraLoading;
  extraLoading = Promise.all(SPORT_SLUGS.map(async ([slug, max]) => {
    const out = [];
    for (let offset = 0; offset < max; offset += 100) {
      const r = await fetch(`${GAMMA}/events?active=true&closed=false&limit=100&offset=${offset}&tag_slug=${slug}&order=startDate&ascending=false`).catch(() => null);
      if (!r || !r.ok) break;
      const events = await r.json().catch(() => []);
      out.push(...events);
      if (events.length < 100) break;
    }
    return out;
  })).then((lists) => {
    const have = new Set(worldCache.items.map((i) => i.polyId));
    const add = [];
    for (const e of lists.flat()) for (const it of eventItems(e)) if (!have.has(it.polyId)) { have.add(it.polyId); add.push(it); }
    worldCache = { at: worldCache.at, items: [...worldCache.items, ...add].sort((a, b) => b.vol24 - a.vol24) };
  }).catch(() => {}).finally(() => { extraLoading = null; });
  return extraLoading;
}

// Opening a sport or league fetches its own events right then (pages in parallel, cached 5 min), so it works on
// Vercel too, where background work pauses between requests.
const SLUG_FOR = {
  EPL: "epl", LALIGA: "la-liga", SERIEA: "serie-a", BUNDESLIGA: "bundesliga", LIGUE1: "ligue-1", UCL: "ucl", UEL: "uel", UECL: "uecl",
  MLS: "mls", LIGAMX: "liga-mx", EREDIVISIE: "eredivisie",
  SOCCER: "soccer", NBA: "nba", NFL: "nfl", NHL: "nhl", TENNIS: "tennis", CS2: "esports", VALORANT: "esports", LOL: "esports",
  DOTA2: "esports", ESPORTS: "esports", UFC: "ufc", NCAAF: "cfb", NCAAB: "college-basketball", CRICKET: "cricket", F1: "f1", MLB: "mlb", GOLF: "golf",
};
const slugAt = new Map(); // slug -> time loaded
async function ensureSlug(slug, pages = 6) {
  if (!slug || Date.now() - (slugAt.get(slug) || 0) < 300_000) return;
  slugAt.set(slug, Date.now());
  const lists = await Promise.all(Array.from({ length: pages }, (_, k) =>
    fetch(`${GAMMA}/events?active=true&closed=false&limit=100&offset=${k * 100}&tag_slug=${slug}&order=startDate&ascending=false`)
      .then((r) => (r.ok ? r.json() : [])).catch(() => [])));
  const have = new Set(worldCache.items.map((i) => i.polyId));
  const add = [];
  for (const e of lists.flat()) for (const it of eventItems(e)) if (!have.has(it.polyId)) { have.add(it.polyId); add.push(it); }
  if (add.length) worldCache = { at: worldCache.at, items: [...worldCache.items, ...add].sort((a, b) => b.vol24 - a.vol24) };
}

/** One Polymarket event → HUNCH world items (binary, open, not already decided). */
function eventItems(e) {
  const items = [];
  const tag = tagOf(e);
  const sport = sportOf(e);
  const league = sport ? leagueOf(e, sport) : null;
  for (const m of e.markets || []) {
    if (m.closed || !m.active || m.acceptingOrders === false) continue;
    const sides = parse(m.outcomes, []);
    const prices = parse(m.outcomePrices, []).map(Number);
    const endTs = Math.floor(Date.parse(m.endDate) / 1000);
    if (sides.length !== 2 || !(endTs > nowS() + 900) || !(prices[0] > 0.02 && prices[0] < 0.98)) continue;
    const g = sport ? gameInfo(e, m) : { kind: null, tier: 2, start: 0 };
    items.push({
      ...g, polyId: String(m.id), q: m.question, event: e.title, tag: sport && tag === "OTHER" ? "SPORTS" : tag, sport, league, sides, price: prices[0], endTs,
      image: m.icon || m.image || e.image || null, vol24: Number(m.volume24hr || 0), slug: e.slug,
    });
  }
  return items;
}

async function loadAllWorld() {
  const items = [];
  for (let offset = 0; offset < 2100; offset += 100) {
    const r = await fetch(`${GAMMA}/events?active=true&closed=false&limit=100&offset=${offset}&order=volume24hr&ascending=false`, { headers: { "accept-encoding": "gzip" } });
    if (!r.ok) break;
    const events = await r.json();
    for (const e of events) items.push(...eventItems(e));
    if (events.length < 100) break;
  }
  const seen = new Set();
  const unique = items.filter((i) => (seen.has(i.polyId) ? false : seen.add(i.polyId)));
  unique.sort((a, b) => b.vol24 - a.vol24);
  return unique;
}

/** GET /api/world?tag=SPORTS&q=ufc&offset=0&limit=24 */
async function world(query = {}) {
  await fetchWorld();
  const qSport = String(query.sport || "").toUpperCase(), qLeague = String(query.league || "").toUpperCase();
  if (qLeague && SLUG_FOR[qLeague]) await ensureSlug(SLUG_FOR[qLeague], 6);
  else if (qSport && SLUG_FOR[qSport]) await ensureSlug(SLUG_FOR[qSport], qSport === "SOCCER" ? 15 : 8);
  const all = worldCache.items;
  const tag = String(query.tag || "ALL").toUpperCase();
  const q = String(query.q || "").trim().toLowerCase();
  const offset = Math.max(0, Number(query.offset) || 0);
  const limit = Math.min(48, Math.max(1, Number(query.limit) || 24));
  const sport = String(query.sport || "").toUpperCase(); // "" = no sport filter, "ALL" = every sport
  const league = String(query.league || "").toUpperCase(); // "" = every league of that sport
  const now = nowS();
  const live = all.filter((i) => i.endTs > now + 600);
  let hits = live.filter((i) => (tag === "ALL" || i.tag === tag) && (!sport || (sport === "ALL" ? !!i.sport : i.sport === sport)) && (!league || i.league === league) && (!q || `${i.q} ${i.event} ${i.sides.join(" ")}`.toLowerCase().includes(q)));
  if (sport || q || tag !== "ALL" || query.games) hits = byMatchFirst(hits, now); // any filtered view: games first, questions below
  if (query.games) { // "Live & up next": the busiest match winners that are live or start in the next 36 h
    const g = hits.filter((i) => i.kind === "game" && i.tier === 0 && i.mtype !== "child_moneyline" && i.start > now - 3 * 3600 && i.start < now + 36 * 3600);
    const evVol = new Map();
    for (const i of g) evVol.set(i.event, (evVol.get(i.event) || 0) + i.vol24);
    hits = g.sort((a, b) => (evVol.get(b.event) - evVol.get(a.event)) || (a.event < b.event ? -1 : a.event > b.event ? 1 : 0)); // a match's 3 soccer markets stay together
  }
  if (query.sort === "end") hits = hits.filter((i) => i.endTs > now + 900).sort((a, b) => a.endTs - b.endTs); // "Ending soon"
  await Promise.race([teams.ready(), new Promise((r) => setTimeout(r, 2500))]); // logos; first-ever call may answer without them
  const sports = {};
  const leagues = {}, tags = {};
  for (const i of live) {
    tags[i.tag] = (tags[i.tag] || 0) + 1;
    if (!i.sport) continue;
    sports[i.sport] = (sports[i.sport] || 0) + 1;
    if (i.league) { const l = (leagues[i.sport] ||= {}); l[i.league] = (l[i.league] || 0) + 1; }
  }
  const opened = new Map(readMarkets().markets.filter((m) => m.truth?.kind === "polymarket").map((m) => [m.truth.polyId, m.pda]));
  return { status: 200, body: { items: hits.slice(offset, offset + limit).map((i) => ({ ...teams.decorate(i), pda: opened.get(i.polyId) || null })), total: hits.length, everything: all.length, sports, leagues, tags } };
}

// ---------- open a world market on its first bet ----------
const opening = new Map(); // polyId -> promise (no double opens)
async function openWorld(polyId) {
  const data = readMarkets();
  const have = data.markets.find((m) => m.truth?.kind === "polymarket" && m.truth.polyId === polyId);
  if (have) return have;
  const r = await fetch(`${GAMMA}/markets/${encodeURIComponent(polyId)}`);
  if (!r.ok) throw new Error("market not found");
  const m = await r.json();
  const nbaHint = nbaLookup(polyId);
  const sides = sidesFor(m.sportsMarketType || "", parse(m.outcomes, []), m.line ?? null);
  const price = Number(parse(m.outcomePrices, [])[0]);
  const endTs = Math.floor(Date.parse(m.endDate) / 1000);
  if (m.closed || sides.length !== 2 || !(endTs > nowS() + 600)) throw new Error("this market is closing, pick another");
  const ev = (m.events || [])[0] || {};
  const { conn, kp, client } = builderClient();
  let bal = await balances(conn, kp.publicKey);
  if (bal.usdc < WORLD_LIQ) { await faucet(conn, kp.publicKey).catch(() => {}); bal = await balances(conn, kp.publicKey); }
  if (bal.usdc < WORLD_LIQ || bal.sol < 0.05) throw new Error("market maker is out of test funds, try again soon");
  const bps = Math.max(100, Math.min(9900, Math.round(price * 10000)));
  let name = m.question;
  while (Buffer.byteLength(name) > 64) name = name.slice(0, -2);
  if (name !== m.question) name = name.slice(0, -1) + "…";
  const res = await client.send.createMarket({ name, durationSecs: endTs - nowS(), initialPriceBps: bps, depositUsdc: WORLD_LIQ });
  const acc = await client.fetchMarket(new PublicKey(res.marketPda));
  const fresh = readMarkets();
  const entry = {
    key: `world-${polyId}`, id: res.marketId, pda: res.marketPda, cat: "WORLD", tag: nbaHint ? "SPORTS" : worldCache.items.find((i) => i.polyId === polyId)?.tag || tagOf(ev), sport: nbaHint ? "NBA" : worldCache.items.find((i) => i.polyId === polyId)?.sport || null, q: m.question,
    blurb: ev.title && ev.title !== m.question ? ev.title : "", sides, image: m.icon || m.image || null,
    truth: { kind: "polymarket", polyId, slug: ev.slug || m.slug },
    startTs: acc.startTs.toNumber(), endTs: acc.endTs.toNumber(), createdSig: res.signature, resolved: false, depth: WORLD_LIQ,
  };
  fresh.builder = kp.publicKey.toBase58();
  fresh.markets.push(entry);
  writeMarkets(fresh);
  return entry;
}
async function open(body) {
  const polyId = String(body?.polyId || "");
  if (!/^\d+$/.test(polyId)) return { status: 400, body: { error: "bad market id" } };
  if (!opening.has(polyId)) opening.set(polyId, openWorld(polyId).finally(() => setTimeout(() => opening.delete(polyId), 5000)));
  const entry = await opening.get(polyId);
  return { status: 200, body: { ok: true, market: entry } };
}

async function nba() {
  const d = await nbaData();
  if (!d) return { status: 503, body: { error: "NBA feed is loading, try again in a few seconds" } };
  const opened = new Map(readMarkets().markets.filter((m) => m.truth?.kind === "polymarket").map((m) => [m.truth.polyId, m.pda]));
  return { status: 200, body: { ...d, opened: Object.fromEntries(opened) } };
}

async function markets() {
  return { status: 200, body: readMarkets() };
}

module.exports = { devnet, mainnet, gas, world, open, markets, nba, lineup, fetchWorld, openWorld, loadExtraSports };
