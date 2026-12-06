// Leaderboards for everything + the bet analytics ("Stats").
// Every verified trade is kept in a small per-player ledger (market, side, dollars in/out, tickets in/out).
// From that ledger: one board per category (sport, esports, politics per country, crypto, Solana, troll...)
// ranked by settled profit, and a personal stats page (ROI, leaks, money management).
const { PublicKey } = require("@solana/web3.js");
const store = require("./store.cjs");
const { readMarkets, builderClient, USDC_MINT } = require("../scripts/lib.cjs");

const ESPORTS = new Set(["CS2", "VALORANT", "LOL", "DOTA2", "ESPORTS"]);

// Politics boards are per country. Words in the question that point at a country.
const COUNTRIES = [
  ["FR", "France", "🇫🇷", /\b(france|french|macron|le pen|bardella|m[ée]lenchon|attal|philippe|retailleau|assembl[ée]e nationale|élysée|elysee)\b/i],
  ["US", "USA", "🇺🇸", /\b(u\.?s\.?a?|united states|america|american|trump|biden|harris|vance|newsom|desantis|congress|senate|house of representatives|republican|democrat|gop|white house|governor|supreme court|fed chair)\b/i],
  ["UK", "UK", "🇬🇧", /\b(uk|u\.k\.|britain|british|england|starmer|farage|labour|tory|tories|reform uk|downing street)\b/i],
  ["DE", "Germany", "🇩🇪", /\b(germany|german|merz|afd|bundestag|scholz)\b/i],
  ["CA", "Canada", "🇨🇦", /\b(canada|canadian|carney|poilievre|trudeau)\b/i],
  ["BR", "Brazil", "🇧🇷", /\b(brazil|brazilian|lula|bolsonaro)\b/i],
  ["JP", "Japan", "🇯🇵", /\b(japan|japanese|takaichi|ishiba)\b/i],
  ["IL", "Israel", "🇮🇱", /\b(israel|israeli|netanyahu|knesset)\b/i],
  ["UA", "Ukraine & Russia", "🇺🇦", /\b(ukrain\w*|zelensky\w*|russia\w*|putin|kremlin)\b/i],
  ["CN", "China", "🇨🇳", /\b(china|chinese|xi jinping|taiwan)\b/i],
  ["IN", "India", "🇮🇳", /\b(india|indian|modi)\b/i],
];

/** Which boards one market counts towards (besides the overall board). */
function boardsOf(m) {
  if (!m) return [];
  if (["PULSE", "DEV", "META"].includes(m.cat)) return ["SOLANA"];
  if (m.cat === "TROLL") return ["TROLL"];
  const sport = m.sport || null;
  if ((sport && ESPORTS.has(sport)) || m.tag === "ESPORTS") return ["ESPORTS"];
  if (sport || m.tag === "SPORTS") return sport ? ["SPORTS", `SPORT:${sport}`] : ["SPORTS"];
  if (m.tag === "POLITICS") {
    const c = COUNTRIES.find(([, , , re]) => re.test(`${m.q} ${m.blurb || ""}`));
    return c ? ["POLITICS", `POL:${c[0]}`] : ["POLITICS"];
  }
  if (m.tag === "CRYPTO") return ["CRYPTO"];
  return ["MORE"];
}

const SPORT_LABEL = { NBA: "🏀 NBA", NFL: "🏈 NFL", SOCCER: "⚽ Soccer", MLB: "⚾ MLB", NHL: "🏒 NHL", NCAAF: "🏟️ College Football", NCAAB: "🎓 College Hoops", UFC: "🥊 UFC & Boxing", TENNIS: "🎾 Tennis", F1: "🏎️ F1", GOLF: "⛳ Golf", CRICKET: "🏏 Cricket" };
function boardLabel(key) {
  if (key === "ALL") return "🏆 Overall";
  if (key === "SPORTS") return "🏟️ All sports";
  if (key === "ESPORTS") return "🎮 Esports";
  if (key === "POLITICS") return "🏛️ All politics";
  if (key === "CRYPTO") return "🪙 Crypto";
  if (key === "SOLANA") return "⚡ Solana originals";
  if (key === "TROLL") return "🧌 Troll markets";
  if (key === "MORE") return "✨ Everything else";
  if (key.startsWith("SPORT:")) return SPORT_LABEL[key.slice(6)] || `🏅 ${key.slice(6)}`;
  if (key.startsWith("POL:")) { const c = COUNTRIES.find((x) => x[0] === key.slice(4)); return c ? `${c[2]} ${c[1]} politics` : key; }
  return key;
}

// The boards always shown as tabs, in this order (others appear once someone bets there).
const MAIN_BOARDS = ["ALL", "SPORTS", "SPORT:NBA", "SPORT:NFL", "SPORT:SOCCER", "SPORT:MLB", "ESPORTS", "POLITICS", "POL:FR", "POL:US", "CRYPTO", "SOLANA", "TROLL"];

// Season prizes, per board: shown on the leaderboard when set. EMPTY on purpose: no prizes are
// promised until the HUNCH team decides them. Example: { "SPORT:NBA": "Top 3: a real Topps NBA card" }
const PRIZES = {};

// ---------- the ledger ----------
const mintCache = new Map();
function mintsOf(pda) {
  if (!mintCache.has(pda)) {
    const { client } = builderClient();
    const pk = new PublicKey(pda);
    mintCache.set(pda, { yes: client.yesMint(pk).toBase58(), no: client.noMint(pk).toBase58() });
  }
  return mintCache.get(pda);
}

/** One ledger line from a parsed swap transaction, or null if it isn't a trade on a HUNCH market. */
function ledgerEntry(tx, wallet, sig, markets = readMarkets().markets) {
  const keys = tx.transaction.message.accountKeys.map((k) => (k.pubkey?.toBase58 ? k.pubkey.toBase58() : String(k.pubkey || k)));
  const m = markets.find((x) => x.pda && keys.includes(x.pda));
  if (!m) return null;
  const { yes, no } = mintsOf(m.pda);
  const amt = (arr, mint) => (arr || []).filter((b) => b.owner === wallet && b.mint === mint).reduce((a, b) => a + Number(b.uiTokenAmount?.uiAmount || 0), 0);
  const d = (mint) => amt(tx.meta.postTokenBalances, mint) - amt(tx.meta.preTokenBalances, mint);
  const usdc = d(USDC_MINT.toBase58()), dy = d(yes), dn = d(no);
  const side = Math.abs(dy) >= Math.abs(dn) ? "yes" : "no";
  const tk = side === "yes" ? dy : dn;
  if (!tk && !usdc) return null;
  const at = tx.blockTime ? tx.blockTime * 1000 : Date.now();
  return { sig, pda: m.pda, side, usdc: Math.round(usdc * 1e6) / 1e6, tk: Math.round(tk * 1e6) / 1e6, at };
}

/** Group a player's ledger into positions (market + side) with their result. */
function positions(ledger, marketsByPda) {
  const map = new Map();
  for (const e of ledger || []) {
    const k = `${e.pda}:${e.side}`;
    const p = map.get(k) || { pda: e.pda, side: e.side, spent: 0, got: 0, tk: 0, bought: 0, first: e.at, last: e.at, stakes: [] };
    if (e.usdc < 0) { p.spent += -e.usdc; p.stakes.push({ usdc: -e.usdc, at: e.at }); }
    else p.got += e.usdc;
    if (e.tk > 0) p.bought += e.tk;
    p.tk += e.tk;
    p.first = Math.min(p.first, e.at); p.last = Math.max(p.last, e.at);
    map.set(k, p);
  }
  const out = [];
  for (const p of map.values()) {
    const m = marketsByPda.get(p.pda);
    const settled = !!(m?.resolved && m.receipt);
    const won = settled ? (p.side === "yes") === !!m.receipt.yes : null;
    const tk = Math.max(0, p.tk);
    const done = settled || tk < 0.01; // sold everything = closed
    const pnl = done ? p.got + (settled && won ? tk : 0) - p.spent : null;
    out.push({
      ...p, tk, q: m?.q || "a market", m, boards: boardsOf(m), settled, won, done, pnl,
      odds: p.bought > 0 ? Math.min(0.99, p.spent / p.bought) : null, // price paid per ticket ~ chance you bought at
      cashed: !settled && tk < 0.01 && p.got > 0,
    });
  }
  return out;
}

const marketIndex = () => new Map((readMarkets().markets || []).filter((m) => m.pda).map((m) => [m.pda, m]));

// ---------- GET /api/boards?board=&wallet= ----------
let cache = { at: 0, rows: null };
function boardRows() {
  if (cache.rows && Date.now() - cache.at < 30_000) return cache.rows;
  const idx = marketIndex();
  const players = store.get("players").players || {};
  const combos = store.get("combos").combos || [];
  const rows = {}; // board -> wallet -> row
  const add = (board, wallet, p, v) => {
    rows[board] = rows[board] || {};
    const r = rows[board][wallet] = rows[board][wallet] || { wallet, handle: p.handle || null, verified: !!p.x, avatar: p.x?.avatar || null, profit: 0, volume: 0, settled: 0, wins: 0 };
    r.volume += v.volume; r.profit += v.profit; r.settled += v.settled; r.wins += v.wins;
  };
  for (const [wallet, p] of Object.entries(players)) {
    for (const pos of positions(p.ledger, idx)) {
      const v = { volume: pos.spent + pos.got, profit: pos.pnl ?? 0, settled: pos.done ? 1 : 0, wins: pos.done && pos.pnl > 0 ? 1 : 0 };
      for (const b of ["ALL", ...pos.boards]) add(b, wallet, p, v);
    }
    for (const c of combos.filter((x) => x.wallet === wallet)) {
      const done = c.status !== "OPEN";
      const v = { volume: c.stake, profit: done ? (c.status === "WON" ? c.payout - c.stake : c.status === "LOST" ? -c.stake : 0) : 0, settled: done ? 1 : 0, wins: c.status === "WON" ? 1 : 0 };
      add("ALL", wallet, p, v);
    }
  }
  cache = { at: Date.now(), rows };
  return rows;
}

async function boards(q) {
  const board = String(q?.board || "ALL");
  const me = String(q?.wallet || "");
  const rows = boardRows();
  const list = Object.values(rows[board] || {});
  const by = (key) => [...list].sort((a, b) => b[key] - a[key] || b.volume - a.volume).map((r, i) => ({ ...r, profit: Math.round(r.profit * 100) / 100, volume: Math.round(r.volume * 100) / 100, rank: i + 1 }));
  const profit = by("profit"), volume = by("volume");
  const keys = [...new Set([...MAIN_BOARDS, ...Object.keys(rows)])];
  return {
    status: 200,
    body: {
      board, label: boardLabel(board), prize: PRIZES[board] || null,
      boards: keys.map((k) => ({ key: k, label: boardLabel(k), players: Object.keys(rows[k] || {}).length, prize: !!PRIZES[k] })),
      profit: profit.slice(0, 50), volume: volume.slice(0, 50),
      me: { profit: profit.find((r) => r.wallet === me) || null, volume: volume.find((r) => r.wallet === me) || null },
    },
  };
}

// ---------- GET /api/stats?wallet ----------
const r2 = (x) => Math.round(x * 100) / 100;
async function stats(q) {
  const wallet = String(q?.wallet || "");
  const p = (store.get("players").players || {})[wallet];
  const combos = (store.get("combos").combos || []).filter((c) => c.wallet === wallet);
  const pos = positions(p?.ledger, marketIndex());
  const done = pos.filter((x) => x.done);
  const open = pos.filter((x) => !x.done);
  const doneCombos = combos.filter((c) => c.status !== "OPEN");
  const comboPnl = doneCombos.reduce((a, c) => a + (c.status === "WON" ? c.payout - c.stake : c.status === "LOST" ? -c.stake : 0), 0);

  const staked = done.reduce((a, x) => a + x.spent, 0);
  const pnl = done.reduce((a, x) => a + x.pnl, 0);
  const wins = done.filter((x) => x.pnl > 0).length;

  // per category
  const cat = {};
  for (const x of done) {
    const k = x.boards.find((b) => b.startsWith("SPORT:") || b.startsWith("POL:")) || x.boards[0] || "MORE";
    const c = cat[k] = cat[k] || { key: k, label: boardLabel(k), n: 0, wins: 0, staked: 0, pnl: 0 };
    c.n++; c.staked += x.spent; c.pnl += x.pnl; if (x.pnl > 0) c.wins++;
  }
  const byCat = Object.values(cat).map((c) => ({ ...c, staked: r2(c.staked), pnl: r2(c.pnl), roi: c.staked ? c.pnl / c.staked : 0 })).sort((a, b) => b.staked - a.staked);

  // favourites vs coin flips vs underdogs (price paid when you bet)
  const bucket = (o) => (o == null ? null : o >= 0.6 ? "fav" : o >= 0.4 ? "flip" : "dog");
  const odds = { fav: { label: "Favourites (60%+)", n: 0, wins: 0, staked: 0, pnl: 0 }, flip: { label: "Coin flips (40-60%)", n: 0, wins: 0, staked: 0, pnl: 0 }, dog: { label: "Underdogs (under 40%)", n: 0, wins: 0, staked: 0, pnl: 0 } };
  for (const x of done) { const b = bucket(x.odds); if (!b) continue; const o = odds[b]; o.n++; o.staked += x.spent; o.pnl += x.pnl; if (x.pnl > 0) o.wins++; }
  const byOdds = Object.entries(odds).map(([k, o]) => ({ key: k, ...o, staked: r2(o.staked), pnl: r2(o.pnl), roi: o.staked ? o.pnl / o.staked : 0 }));

  // money management: stake sizes vs bankroll (coins claimed + profit so far)
  const stakes = pos.flatMap((x) => x.stakes.map((s) => s.usdc)).concat(combos.map((c) => c.stake));
  const bankroll = Math.max(1, (p?.claimed || 0) + pnl + comboPnl);
  const avgStake = stakes.length ? stakes.reduce((a, b) => a + b, 0) / stakes.length : 0;
  const maxStake = stakes.length ? Math.max(...stakes) : 0;
  const bigBets = stakes.filter((s) => s > bankroll * 0.1).length;

  // streak, newest first
  const seq = [...done.map((x) => ({ at: x.last, win: x.pnl > 0 })), ...doneCombos.map((c) => ({ at: c.settledAt || c.at || 0, win: c.status === "WON" }))].sort((a, b) => b.at - a.at);
  let streak = 0;
  for (const s of seq) { if (seq[0] && s.win === seq[0].win) streak++; else break; }
  const best = done.reduce((a, x) => (!a || x.pnl > a.pnl ? x : a), null);
  const worst = done.reduce((a, x) => (!a || x.pnl < a.pnl ? x : a), null);

  // plain-word tips: leaks first
  const tips = [];
  const leaks = byCat.filter((c) => c.n >= 2 && c.roi < -0.15).sort((a, b) => a.pnl - b.pnl);
  for (const l of leaks.slice(0, 2)) tips.push({ kind: "leak", text: `${l.label} is your leak: ${l.n} bets, ${Math.round(l.roi * 100)}% return. Bet smaller there or skip it.` });
  const edge = byCat.filter((c) => c.n >= 2 && c.roi > 0.1).sort((a, b) => b.pnl - a.pnl)[0];
  if (edge) tips.push({ kind: "edge", text: `${edge.label} is where you win: +${Math.round(edge.roi * 100)}% return over ${edge.n} bets.` });
  const dog = byOdds.find((o) => o.key === "dog"), fav = byOdds.find((o) => o.key === "fav");
  if (dog.n >= 3 && dog.roi < -0.3) tips.push({ kind: "leak", text: `Underdogs are costing you (${Math.round(dog.roi * 100)}% return). Long shots feel good, but they're losing you money.` });
  if (fav.n >= 3 && fav.roi < 0) tips.push({ kind: "leak", text: `Your favourites lose money (${Math.round(fav.roi * 100)}%). You're paying too much for "safe" picks.` });
  if (bigBets > 0) tips.push({ kind: "money", text: `${bigBets === 1 ? "One of your bets was" : `${bigBets} of your bets were`} over 10% of your bankroll. Pros keep each bet to 1-5%.` });
  if (doneCombos.length >= 3 && comboPnl < 0) tips.push({ kind: "money", text: `Combos: ${doneCombos.filter((c) => c.status === "WON").length} of ${doneCombos.length} hit, ${comboPnl < 0 ? "-" : "+"}$${Math.abs(r2(comboPnl))}. Fewer picks per combo hit more often.` });
  if (!tips.length) tips.push({ kind: "info", text: done.length < 5 ? "Settle a few more bets and your leaks and strengths show up here." : "No leaks found. Keep your stakes the same size and keep going." });

  return {
    status: 200,
    body: {
      settled: done.length, open: open.length, wins, winRate: done.length ? wins / done.length : 0,
      staked: r2(staked), pnl: r2(pnl), roi: staked ? pnl / staked : 0, openStake: r2(open.reduce((a, x) => a + x.spent - x.got, 0)),
      combos: { n: combos.length, settled: doneCombos.length, won: doneCombos.filter((c) => c.status === "WON").length, pnl: r2(comboPnl) },
      byCat, byOdds,
      money: { bankroll: r2(bankroll), avgStake: r2(avgStake), maxStake: r2(maxStake), avgPct: avgStake / bankroll, bigBets, bets: stakes.length },
      streak: seq.length ? { n: streak, win: seq[0].win } : null,
      best: best && best.pnl > 0 ? { q: best.q, pnl: r2(best.pnl) } : null,
      worst: worst && worst.pnl < 0 ? { q: worst.q, pnl: r2(worst.pnl) } : null,
      tips,
    },
  };
}

// ---------- GET /api/hunchboard?wallet= : the Sharpest board ----------
// Brier score = mean (chance - outcome)^2. Each player is tested twice on the same settled picks:
// once with their own hunch, once with the price they paid. Skill = how much smaller their error is.
function hunchboard(q) {
  const wallet = String(q?.wallet || "");
  const idx = marketIndex();
  const players = store.get("players").players || {};
  const rows = [];
  for (const [w, p] of Object.entries(players)) {
    let you = 0, mkt = 0, n = 0, open = 0;
    for (const x of p.hunches || []) {
      const m = idx.get(x.pda);
      if (!(m?.resolved && m.receipt)) { open++; continue; }
      const won = (x.side === "yes") === !!m.receipt.yes ? 1 : 0;
      you += (x.h - won) ** 2; mkt += (x.odds - won) ** 2; n++;
    }
    if (!n && !open) continue;
    const skill = n && mkt > 0 ? (mkt - you) / mkt : null;
    rows.push({ wallet: w, handle: p.handle || null, verified: !!p.x, avatar: p.x?.avatar || null, n, open, skill, you: n ? you / n : null, mkt: n ? mkt / n : null });
  }
  const ranked = rows.filter((r) => r.n >= 1).sort((a, b) => (b.n >= 3) - (a.n >= 3) || b.skill - a.skill || b.n - a.n);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  return { status: 200, body: { rows: ranked.slice(0, 50), me: rows.find((r) => r.wallet === wallet) || null, players: rows.length } };
}

module.exports = { hunchboard, boardsOf, boardLabel, ledgerEntry, positions, boards, stats, bust: () => { cache.at = 0; } };
