// HUNCH research: everything a bettor needs on one market, without leaving the page.
// Facts first (rules, odds and how they moved, money traded, team form, injuries), then an optional
// Gemini brief that searches the web and cites its sources. Gemini needs GEMINI_API_KEY in web/.env.local.
const fs = require("fs");
const path = require("path");
const { readMarkets } = require("../scripts/lib.cjs");
const { nbaData } = require("./nba.cjs");
const store = require("./store.cjs");
const { gameFacts, lineups } = require("./gamefacts.cjs");
const { cryptoFacts } = require("./cryptofacts.cjs");

const GAMMA = "https://gamma-api.polymarket.com";
const CLOB = "https://clob.polymarket.com";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

function geminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try {
    const txt = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    const m = txt.match(/^\s*GEMINI_API_KEY\s*=\s*"?([^"\r\n]+)"?/m);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

const facts = new Map(); // id -> { at, data }
const briefs = new Map(); // id -> { at, data }

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url.split("?")[0]} ${r.status}`);
  return r.json();
}

function teamCard(t) {
  if (!t) return null;
  return {
    name: t.full || t.name, short: t.name, logo: t.logo || null, record: t.w != null ? `${t.w}-${t.l}` : null,
    streak: t.streak || null, diff: t.diff || null, conf: t.conf || null,
    injuries: (t.injuries || []).filter((x) => x.status && !/^$/.test(x.status)).map((x) => ({ name: x.name, status: x.status, note: x.note })),
  };
}

async function polyFacts(polyId) {
  const m = await getJson(`${GAMMA}/markets/${encodeURIComponent(polyId)}`);
  const outcomes = JSON.parse(m.outcomes || "[]");
  const prices = JSON.parse(m.outcomePrices || "[]").map(Number);
  const bid = Number(m.bestBid), ask = Number(m.bestAsk);
  const now = bid > 0 && ask > 0 && ask - bid <= 0.15 ? (bid + ask) / 2 : prices[0];
  let history = [];
  try {
    const token = JSON.parse(m.clobTokenIds || "[]")[0];
    if (token) {
      const h = await getJson(`${CLOB}/prices-history?market=${token}&interval=1w&fidelity=120`);
      const pts = (h.history || []).map((p) => [p.t, p.p]);
      const step = Math.max(1, Math.ceil(pts.length / 48));
      history = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    }
  } catch {}
  const out = {
    kind: "polymarket", q: m.question, sides: outcomes.slice(0, 2), price: now,
    rules: String(m.description || "").replace(/\s+\n/g, "\n").trim().slice(0, 1200),
    source: m.resolutionSource || null, endTs: Math.floor(new Date(m.gameStartTime || m.endDate || 0).getTime() / 1000) || null,
    volume: Number(m.volumeNum || m.volume || 0), vol24: Number(m.volume24hr || 0), liquidity: Number(m.liquidityNum || m.liquidity || 0),
    move: { h1: Number(m.oneHourPriceChange || 0), d1: Number(m.oneDayPriceChange || 0), w1: Number(m.oneWeekPriceChange || 0) },
    history, game: null,
  };
  // NBA: attach both teams' form and injury tags
  try {
    const d = await nbaData();
    for (const g of d.games || []) {
      const items = [g.moneyline, ...(g.spread?.lines || []), ...(g.total?.lines || []), ...(g.extras || []), ...(g.props || []).flatMap((p) => p.list)];
      if (items.some((i) => i && i.polyId === String(polyId))) {
        out.game = { league: "NBA", tip: g.startTs || g.tip || null, away: teamCard(g.away), home: teamCard(g.home) };
        break;
      }
    }
  } catch {}
  return out;
}

function ownFacts(pda) {
  const m = readMarkets().markets.find((x) => x.pda === pda);
  if (!m) throw new Error("unknown market");
  return { kind: m.truth?.kind || "own", q: m.q, sides: m.sides || ["YES", "NO"], price: null, rules: m.blurb || "", source: m.truth ? JSON.stringify(m.truth) : null, endTs: m.endTs, volume: null, vol24: null, liquidity: null, move: null, history: [], game: null };
}

async function getFacts(body) {
  const polyId = body?.polyId ? String(body.polyId) : null;
  const pda = body?.pda ? String(body.pda) : null;
  let id = polyId ? `p${polyId}` : pda ? `m${pda}` : null;
  if (!id) throw new Error("no market");
  if (!polyId && pda) {
    const meta = readMarkets().markets.find((x) => x.pda === pda);
    if (meta?.truth?.kind === "polymarket") return getFacts({ polyId: meta.truth.polyId });
  }
  if (polyId && !/^\d+$/.test(polyId)) throw new Error("bad market id");
  const hit = facts.get(id);
  if (hit && Date.now() - hit.at < 2 * 60_000) return { id, data: hit.data };
  const data = polyId ? await polyFacts(polyId) : ownFacts(pda);
  facts.set(id, { at: Date.now(), data });
  return { id, data };
}

function promptFor(f) {
  const lines = [
    `Market: ${f.q}`,
    f.sides?.length ? `Sides: ${f.sides.join(" vs ")}` : "",
    f.price != null ? `Current market odds: ${f.sides?.[0] || "YES"} ${Math.round(f.price * 100)}%` : "",
    f.move ? `Odds move: 1h ${(f.move.h1 * 100).toFixed(1)} pts, 24h ${(f.move.d1 * 100).toFixed(1)} pts, 7d ${(f.move.w1 * 100).toFixed(1)} pts` : "",
    f.endTs ? `Starts/ends: ${new Date(f.endTs * 1000).toUTCString()}` : "",
    f.rules ? `How it settles: ${f.rules.slice(0, 700)}` : "",
  ];
  if (f.game) for (const k of ["away", "home"]) {
    const t = f.game[k]; if (!t) continue;
    lines.push(`${k === "away" ? "Away" : "Home"} team ${t.name}: record ${t.record ?? "?"}, streak ${t.streak ?? "?"}, point diff ${t.diff ?? "?"}. Injuries: ${t.injuries.map((x) => `${x.name} (${x.status})`).join(", ") || "none listed"}.`);
  }
  return `You are the research desk of HUNCH, a prediction market. A bettor is about to pick a side. Using the facts below plus a fresh web search (news from the last few days matters most), write a short brief in plain words.

${lines.filter(Boolean).join("\n")}

Format exactly:
SUMMARY: one sentence on what this bet really comes down to.
FOR ${f.sides?.[0] || "YES"}: 2-3 short bullet points starting with "- ".
FOR ${f.sides?.[1] || "NO"}: 2-3 short bullet points starting with "- ".
WATCH: one sentence on the news or event that could swing it before it settles.
Rules: facts only, name dates, no hype, no guarantees, do not tell the user what to bet, no em dashes, under 170 words.`;
}

function parseBrief(text) {
  const grab = (re) => (text.match(re)?.[1] || "").trim();
  const bullets = (s) => s.split("\n").map((l) => l.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean).slice(0, 4);
  return {
    summary: grab(/SUMMARY:\s*([\s\S]*?)(?=\n\s*FOR |\n\s*WATCH:|$)/i),
    forA: bullets(grab(/FOR [^\n:]*:\s*([\s\S]*?)(?=\n\s*FOR |\n\s*WATCH:|$)/i)),
    forB: bullets(grab(/FOR [^\n:]*:[\s\S]*?\n\s*FOR [^\n:]*:\s*([\s\S]*?)(?=\n\s*WATCH:|$)/i)),
    watch: grab(/WATCH:\s*([\s\S]*)$/i),
  };
}

async function gemini(f, key) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: promptFor(f) }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3, maxOutputTokens: 700 } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `gemini ${r.status}`);
  const cand = j.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned nothing");
  const seen = new Set();
  const sources = (cand?.groundingMetadata?.groundingChunks || []).map((c) => c.web).filter((w) => w?.uri && !seen.has(w.title) && seen.add(w.title)).slice(0, 6).map((w) => ({ title: w.title, url: w.uri }));
  return { model: MODEL, at: Date.now(), ...parseBrief(text), raw: text, sources };
}

/** POST /api/research { polyId | pda, ai?: boolean } */
async function research(body) {
  const { id, data } = await getFacts(body);
  const key = geminiKey();
  let ai = null, aiNote = null;
  if (!key) aiNote = "no-key";
  else if (body?.ai) {
    const hit = briefs.get(id);
    if (hit && Date.now() - hit.at < 30 * 60_000) ai = hit.data;
    else {
      try { ai = await gemini(data, key); briefs.set(id, { at: Date.now(), data: ai }); }
      catch (e) { aiNote = String(e.message || e).slice(0, 160); }
    }
  } else {
    ai = briefs.get(id)?.data ?? null;
  }
  return { status: 200, body: { facts: data, ai, aiNote, aiReady: !!key } };
}

// ---- "the girls talk you through it": one Gemini call per market gives Haiko (the scout) and Iiena (the skeptic) ----
// Facts come from ESPN (free, fresh) and the market itself; Gemini only turns them into the girls' lines,
// so it never needs web search (not in Google's free plan) and never invents scores.
const talks = new Map(); // id -> { at, data }
const TALK_MODELS = (process.env.GEMINI_TALK_MODELS || "gemini-3.1-flash-lite,gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3-flash-preview,gemini-3.6-flash,gemini-3.5-flash,gemini-3.8-flash").split(",");

function factSheet(f, g) {
  const out = [`Market: ${f.q}`, f.sides?.length ? `Sides: ${f.sides.join(" vs ")}` : ""];
  if (f.price != null) out.push(`Market odds now: ${f.sides?.[0] || "YES"} ${Math.round(f.price * 100)}%`);
  if (f.move) out.push(`Odds move: 24h ${(f.move.d1 * 100).toFixed(1)} pts, 7d ${(f.move.w1 * 100).toFixed(1)} pts`);
  if (f.volume) out.push(`Money traded: $${Math.round(f.volume).toLocaleString("en-US")}`);
  if (f.endTs) out.push(`Starts/ends: ${new Date(f.endTs * 1000).toUTCString()}`);
  if (f.rules) out.push(`How it settles: ${f.rules.slice(0, 400)}`);
  if (g) {
    out.push(`\nGAME (${g.league}, kickoff ${g.kickoff}). Starting lineups confirmed: ${g.lineupConfirmed ? "yes" : "not yet"}.`);
    for (const [k, t] of [["Away", g.away], ["Home", g.home]]) {
      out.push(`${k}: ${t.name}. Last 10 games: ${t.last10}. Latest results, newest first: ${t.recent.join("; ")}. This season at home: ${t.homeRecord}; away: ${t.roadRecord}. ` +
        `Days off before this game: ${t.restDays ?? "?"}${t.backToBack ? " (back-to-back)" : ""}. Injuries: ${t.injuries.join(", ") || "none listed"}.`);
    }
    out.push(`Head to head: ${g.h2h.record}. ${g.h2h.games.join("; ")}`);
  }
  if (f.extra) out.push(`\nLIVE DATA (${f.extra.source.title}):`, ...f.extra.lines);
  return out.filter(Boolean).join("\n");
}

// Haiko always speaks for the favourite (better odds), Iiena for the underdog.
const favSide = (f) => ((f.price ?? 0.5) >= 0.5 ? "yes" : "no");
function talkPrompt(f, g) {
  const A = f.sides?.[0] || "YES", B = f.sides?.[1] || "NO";
  const [fav, dog] = favSide(f) === "yes" ? [A, B] : [B, A];
  return `You write the pre-bet chat for HUNCH, a prediction market game with two anime hosts.
Haiko (cheerful, sporty) backs the favourite, ${fav}. Iiena (cool, teasing) backs the underdog, ${dog}.
Use ONLY the facts below. They are fresh from ESPN, Coinbase and the market. Do not add any score, player, injury, price or stat that is not listed. Copy every number and result exactly; "undefeated" or "won X straight" only if the list shows it.

${factSheet(f, g)}

Reply with JSON only, no code fences:
{"haiko":{"say":"one short spoken line in Haiko's voice on why ${fav} is the favourite","facts":["4 to 6 short facts from the list that support ${fav}, with numbers"]},
 "iiena":{"say":"one short spoken line in Iiena's voice on why ${dog} can still win","facts":["3 to 5 short facts from the list that support ${dog}, with numbers"]},
 "lineup":"${g ? "one line on lineups and the key injuries" : ""}",
 "watch":"one line on what could still swing it"}
Rules: never tell the user what to bet, no guarantees, no em dashes, each fact under 14 words.${g ? "" : f.extra ? " This is not a game: lead with the LIVE DATA (price, distance to target, time left, and the History line), then the odds." : " There is no game data: talk about the odds, how they moved, the money traded and how it settles."}`;
}
function parseTalk(text) {
  const raw = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const clean = (x) => String(x || "").replace(/\s*—\s*/g, ", ").replace(/\s+/g, " ").trim().slice(0, 220);
  const side = (o) => ({ say: clean(o?.say), facts: (Array.isArray(o?.facts) ? o.facts : []).map(clean).filter(Boolean).slice(0, 6) });
  return { haiko: side(j.haiko), iiena: side(j.iiena), lineup: clean(j.lineup), watch: clean(j.watch) };
}
const outOfQuota = new Map(); // model -> time it can be tried again
async function geminiTalk(f, g, key) {
  let last; const started = Date.now();
  for (const [n, model] of [...TALK_MODELS, ...TALK_MODELS].entries()) { // busy or retired model: try the next, then one more round
    if ((outOfQuota.get(model) || 0) > Date.now()) continue; // used up its free daily allowance
    if (n === TALK_MODELS.length) await new Promise((ok) => setTimeout(ok, 2500));
    if (Date.now() - started > 40_000) break; // the slip should not wait forever
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(20_000), // a busy model can hang: give up and try the next
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: talkPrompt(f, g) }] }], generationConfig: { temperature: 0.5, maxOutputTokens: 900, responseMimeType: "application/json", ...(/lite/.test(model) ? {} : { thinkingConfig: { thinkingLevel: "low" } }) } }),
      });
    } catch (e) { last = e; continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      last = new Error(j.error?.message || `gemini ${r.status}`);
      if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|API key expired/i.test(JSON.stringify(j))) break; // a dead key fails the same on every model
      if (r.status === 429 && /PerDay/.test(JSON.stringify(j))) outOfQuota.set(model, Date.now() + 6 * 3600_000); // free plan: 20 a day on most models
      continue;
    }
    const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
    if (!text) { last = new Error("Gemini returned nothing"); continue; }
    try {
      const sources = g?.url ? [{ title: "ESPN game page", url: g.url }] : f.extra ? [f.extra.source] : [];
      const out = parseTalk(text);
      if (!g) out.lineup = ""; // lineups only mean something for a real game
      return { model, at: Date.now(), favSide: favSide(f), ...out, sources };
    } catch (e) { last = e; }
  }
  throw last || new Error("no model answered");
}

// ---- no Gemini (no key, dead key, out of quota): the girls still talk, straight from the facts ----
const pctOf = (p) => `${Math.round(p * 100)}%`;
const pctRest = (p) => `${100 - Math.round(p * 100)}%`; // the other side, so the two always add up to 100
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`);
const nameKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2);
function teamFor(g, side) {
  if (!g || !side) return null;
  const want = nameKey(side);
  return [g.away, g.home].find((t) => { const have = nameKey(t?.name); return want.some((w) => have.includes(w)); }) || null;
}
function ruleTalk(f, g) {
  const A = f.sides?.[0] || "YES", B = f.sides?.[1] || "NO";
  const fs = favSide(f), p = f.price ?? 0.5;
  const [fav, dog] = fs === "yes" ? [A, B] : [B, A];
  const yP = Math.round(p * 100); // same rounding as the app's buttons: YES rounded, NO = 100 - YES
  const pf = (fs === "yes" ? yP : 100 - yP) / 100;
  const d1 = (f.move?.d1 || 0) * (fs === "yes" ? 1 : -1), w1 = (f.move?.w1 || 0) * (fs === "yes" ? 1 : -1);
  const hk = [], ii = [];
  hk.push(`Market makes ${fav} ${pctOf(pf)} to win`);
  ii.push(`${dog} still gets ${pctRest(pf)}: pays about ${(1 / Math.max(0.01, 1 - pf)).toFixed(1)}x if it lands`);
  if (Math.abs(d1) >= 0.01) (d1 > 0 ? hk : ii).push(`Odds moved ${Math.abs(Math.round(d1 * 100))} pts toward ${d1 > 0 ? fav : dog} in 24h`);
  if (Math.abs(w1) >= 0.02) (w1 > 0 ? hk : ii).push(`${Math.abs(Math.round(w1 * 100))} pts toward ${w1 > 0 ? fav : dog} this week`);
  if (f.volume) hk.push(`${money(f.volume)} traded on this market so far`);
  if (f.vol24) ii.push(`${money(f.vol24)} traded in the last 24h, so prices are live`);
  let lineup = "", watch = "";
  if (g) {
    const tf = teamFor(g, fav), td = teamFor(g, dog);
    if (tf) { hk.push(`${tf.name}: ${tf.last10} in their last 10`); if (tf.recent?.[0]) hk.push(`Latest: ${tf.recent[0]}`); }
    if (td) { ii.push(`${td.name}: ${td.last10} in their last 10`); if (td.recent?.[0]) ii.push(`Latest: ${td.recent[0]}`); }
    if (tf?.backToBack && td && !td.backToBack) ii.push(`${tf.name} on a back-to-back, ${td.name} rested`);
    if (td?.backToBack && tf && !tf.backToBack) hk.push(`${td.name} on a back-to-back`);
    if (g.h2h?.record) (hk.length <= ii.length ? hk : ii).push(`Head to head: ${g.h2h.record}`);
    const inj = [tf, td].filter(Boolean).map((t) => `${t.name}: ${t.injuries?.length ? t.injuries.slice(0, 3).join(", ") : "no injuries listed"}`);
    lineup = `${g.lineupConfirmed ? "Lineups confirmed." : "Lineups not confirmed yet."} ${inj.join(". ")}`.trim();
  }
  if (f.extra?.lines?.length) { hk.push(...f.extra.lines.slice(0, 2)); ii.push(...f.extra.lines.slice(2, 4)); }
  if (f.endTs) watch = `Settles after ${new Date(f.endTs * 1000).toUTCString().slice(0, 22)} UTC. Read the rules before you bet.`;
  const cut = (a) => a.filter(Boolean).slice(0, 6);
  return {
    model: "facts", at: Date.now(), favSide: fs,
    haiko: { say: pf >= 0.75 ? `${fav} is the clear pick here. The numbers back it.` : `${fav} has the edge, but it's no lock.`, facts: cut(hk) },
    iiena: { say: pf >= 0.75 ? `Everyone's on ${fav}. That's exactly when upsets pay.` : `${dog} at ${pctRest(pf)}? I'll take that price.`, facts: cut(ii) },
    lineup, watch, sources: g?.url ? [{ title: "ESPN game page", url: g.url }] : f.extra ? [f.extra.source] : [],
  };
}

/** How long one chat stays good: 90 min close to the start, 6 h further out. */
function talkTtl(f) {
  const left = f.endTs ? f.endTs - Date.now() / 1000 : 0;
  return left > 6 * 3600 ? 6 * 3600 : 90 * 60; // long on purpose: Google's free plan allows only a few hundred chats a day
}
const inflight = new Map(); // id -> Promise, so ten people opening the same game at once cost one call

/** POST /api/talk { polyId | pda, sport?, league?, title?, kickoff? }: Haiko + Iiena's pre-bet chat. Cached per market. */
async function talk(body) {
  const { id, data } = await getFacts(body);
  const key = geminiKey();
  const facts = async () => {
    const sport = String(body?.sport || (data.game ? "NBA" : "") || "").toUpperCase().slice(0, 20);
    const league = String(body?.league || "").toUpperCase().slice(0, 20);
    const title = String(body?.title || "").slice(0, 200);
    const kickTs = Number(body?.kickoff) || data.endTs || 0;
    const g = sport ? await gameFacts({ sport, league, title: `${title} ${data.q}`, kickTs }).catch(() => null) : null;
    const extra = g ? null : await cryptoFacts({ q: data.q, endTs: data.endTs }).catch(() => null);
    const live = Number(body?.price); // the price the player sees right now (the facts can lag a few minutes in a live game)
    const base = live > 0 && live < 1 ? { ...data, price: live } : data;
    return { f: extra ? { ...base, extra } : base, g };
  };
  if (!key) { const { f, g } = await facts(); return { status: 200, body: { talk: ruleTalk(f, g), note: "no-key" } }; }
  const ttl = talkTtl(data);
  const hit = talks.get(id);
  if (hit && Date.now() - hit.at < ttl * 1000) return { status: 200, body: { talk: hit.data } };
  const shared = await store.cacheGet("talk4:" + id);
  const stale = hit?.data || shared; // older chat, shown if Google is too busy for a fresh one
  if (shared && Date.now() - shared.at < ttl * 1000) { talks.set(id, { at: shared.at, data: shared }); return { status: 200, body: { talk: shared } }; }
  try {
    if (!inflight.has(id)) inflight.set(id, (async () => {
      const { f, g } = await facts();
      try { return await geminiTalk(f, g, key); }
      catch (e) { if (stale) throw e; const t = ruleTalk(f, g); t.note = String(e.message || e).slice(0, 160); return t; }
    })().finally(() => inflight.delete(id)));
    const t = await inflight.get(id);
    if (t.model === "facts") return { status: 200, body: { talk: t, note: t.note || "facts-only" } }; // not cached: Gemini gets another go next time
    talks.set(id, { at: t.at, data: t });
    await store.cachePut("talk4:" + id, t, 24 * 3600); // kept a day as a fallback, refreshed after ttl
    return { status: 200, body: { talk: t } };
  } catch (e) {
    if (stale) return { status: 200, body: { talk: stale, stale: true } };
    return { status: 200, body: { talk: null, note: String(e.message || e).slice(0, 160) } };
  }
}

/** POST /api/lineups { sport, league?, title, kickoff? }: expected or official starters for both teams (ESPN). */
async function lineupsRoute(body) {
  const sport = String(body?.sport || "").toUpperCase().slice(0, 20), league = String(body?.league || "").toUpperCase().slice(0, 20);
  const title = String(body?.title || "").slice(0, 300), kickTs = Number(body?.kickoff) || 0;
  if (!sport || !title) return { status: 200, body: { lineups: null } };
  const l = await lineups({ sport, league, title, kickTs }).catch(() => null);
  return { status: 200, body: { lineups: l } };
}

module.exports = { research, talk, lineupsRoute };
