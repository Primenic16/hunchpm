// HUNCH players: free test-coin claims (devnet SOL + test USDC) and the Volume / Profit leaderboards.
// Volume = every dollar a wallet traded (buys, sells, combo stakes), checked on-chain.
// Profit = what the wallet is worth now (coins + open tickets + open combos) minus everything HUNCH gave it.
const fs = require("fs");
const path = require("path");
const { PublicKey, Connection, Transaction, SystemProgram, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");
const { loadBuilder, readMarkets, balances, faucet, builderClient, DEVNET_RPC, USDC_MINT, PROGRAM_ID } = require("../scripts/lib.cjs");

const store = require("./store.cjs");
const CLAIM_SOL = 0.05;                 // enough for ~100 bets
const CLAIM_EVERY = 12 * 3600_000;      // one claim per wallet per 12 h
const HOUSE_USDC_FALLBACK = 100;        // if the pm-AMM faucet is dry, the house sends this much
const HOUSE_USDC_FLOOR = 300;           // ...but never below this: the house needs it to back combos
const conn = () => require("../scripts/lib.cjs").devnetConn();
const BOOST_STEP = 0.5, BOOST_MAX = 3;  // each verified post about HUNCH: +0.5x points, up to x3
const boostOf = (p) => Math.min(BOOST_MAX, 1 + BOOST_STEP * (p.posts?.length || 0));

const read = () => store.get("players");
const write = (d) => store.set("players", d);
const cleanHandle = (h) => String(h || "").replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 15);
const validWallet = (w) => { try { return new PublicKey(w).toBase58() === w; } catch { return false; } };

// ---------- what a wallet is worth right now ----------
let marketCache = { at: 0, list: [] };
async function marketValues() {
  if (Date.now() - marketCache.at < 60_000) return marketCache.list;
  const { client } = builderClient();
  const metas = readMarkets().markets;
  const infos = await conn().getMultipleAccountsInfo(metas.map((m) => new PublicKey(m.pda)));
  const list = [];
  metas.forEach((m, i) => {
    if (!infos[i]) return;
    const acc = client.program.coder.accounts.decode("market", infos[i].data);
    const lZero = i80f48ToNumber(acc.lZero);
    const lLast = lZero * Math.sqrt(Math.max(acc.endTs.toNumber() - acc.lastAccrualTs.toNumber(), 1));
    const x = i80f48ToNumber(acc.reserveYes), y = i80f48ToNumber(acc.reserveNo);
    let p = lLast > 0 && (x > 0 || y > 0) ? priceFromReserves(x, y, lLast) : (acc.initialPriceBps || 5000) / 10000;
    const pk = new PublicKey(m.pda);
    let yes = p * 0.98, no = (1 - p) * 0.98; // what you'd get selling now, after the fee
    if (acc.resolved) { yes = acc.winningSide === 1 ? 1 : 0; no = acc.winningSide === 2 ? 1 : 0; }
    list.push({ yesMint: client.yesMint(pk).toBase58(), noMint: client.noMint(pk).toBase58(), yes, no });
  });
  marketCache = { at: Date.now(), list };
  return list;
}

async function netWorth(wallet, combos) {
  const c = conn();
  const owner = new PublicKey(wallet);
  const [usdc, toks, mv] = await Promise.all([
    c.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, owner)).then((b) => Number(b.value.uiAmount || 0)).catch(() => 0),
    c.getParsedTokenAccountsByOwner(owner, { programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA") }).then((r) => r.value).catch(() => []),
    marketValues(),
  ]);
  const byMint = new Map();
  for (const m of mv) { byMint.set(m.yesMint, m.yes); byMint.set(m.noMint, m.no); }
  let tickets = 0;
  for (const t of toks) {
    const info = t.account.data.parsed?.info;
    const v = byMint.get(info?.mint);
    if (v != null) tickets += Number(info.tokenAmount.uiAmount || 0) * v;
  }
  const openCombos = combos.filter((x) => x.wallet === wallet && x.status === "OPEN").reduce((a, x) => a + x.stake, 0);
  return usdc + tickets + openCombos;
}

function comboList() {
  return store.get("combos").combos || [];
}

async function ensurePlayer(data, wallet, handle) {
  let p = data.players[wallet];
  if (!p) {
    // joining: whatever the wallet already holds counts as given, so profit starts at $0
    const worth = await netWorth(wallet, comboList()).catch(() => 0);
    p = data.players[wallet] = { handle: "", baseline: worth, volume: 0, trades: 0, sigs: [], joined: Date.now(), lastClaim: 0, claimed: 0 };
  }
  if (p.baseline == null) p.baseline = await netWorth(wallet, comboList()).catch(() => 0); // linked X before playing
  if (handle && !p.x) p.handle = cleanHandle(handle); // a linked X account always wins
  return p;
}

// ---------- POST /api/claim { wallet, handle? } ----------
async function claim(body) {
  const wallet = String(body?.wallet || "");
  if (!validWallet(wallet)) return { status: 400, body: { error: "bad wallet" } };
  const data = read();
  const p = await ensurePlayer(data, wallet, body?.handle);
  const wait = p.lastClaim + CLAIM_EVERY - Date.now();
  if (wait > 0) { write(data); return { status: 429, body: { error: `Already claimed. Next claim in ${Math.ceil(wait / 3600_000)}h`, nextAt: p.lastClaim + CLAIM_EVERY } }; }

  const c = conn();
  const kp = loadBuilder();
  const to = new PublicKey(wallet);
  let sol = 0, usdc = 0, solSig = null, usdcNote = null;

  // devnet SOL for fees, from the HUNCH builder wallet
  if ((await c.getBalance(to)) < CLAIM_SOL * LAMPORTS_PER_SOL) {
    if ((await c.getBalance(kp.publicKey)) < 0.5 * LAMPORTS_PER_SOL) return { status: 503, body: { error: "The SOL tank is empty. Ping the HUNCH team." } };
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: to, lamports: Math.round(CLAIM_SOL * LAMPORTS_PER_SOL) }));
    solSig = await c.sendTransaction(tx, [kp]);
    await c.confirmTransaction(solSig, "confirmed");
    sol = CLAIM_SOL;
  }

  // test USDC: pm-AMM faucet first, house as a backup
  const before = await balances(c, to);
  const f = await faucet(c, to).catch((e) => ({ ok: false, error: e.message }));
  if (f.ok) usdc = Math.max(0, (await balances(c, to)).usdc - before.usdc);
  else {
    usdcNote = f.error;
    if ((await balances(c, kp.publicKey)).usdc - HOUSE_USDC_FALLBACK >= HOUSE_USDC_FLOOR) try {
      const { createTransferCheckedInstruction, createAssociatedTokenAccountIdempotentInstruction } = require("@solana/spl-token");
      const dest = getAssociatedTokenAddressSync(USDC_MINT, to);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(kp.publicKey, dest, to, USDC_MINT),
        createTransferCheckedInstruction(getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey), USDC_MINT, dest, kp.publicKey, HOUSE_USDC_FALLBACK * 1e6, 6),
      );
      const s = await c.sendTransaction(tx, [kp]);
      await c.confirmTransaction(s, "confirmed");
      usdc = HOUSE_USDC_FALLBACK; usdcNote = null;
    } catch (e) { usdcNote = usdcNote || e.message; }
  }

  p.baseline += usdc;           // given coins are not profit
  p.claimed += usdc;
  p.lastClaim = Date.now();
  write(data);
  return { status: 200, body: { ok: true, sol, usdc, solSig, note: usdcNote, nextAt: p.lastClaim + CLAIM_EVERY } };
}

// ---------- POST /api/record { wallet, sig, handle? }: count a trade's volume after checking it on-chain ----------
async function record(body) {
  const wallet = String(body?.wallet || ""), sig = String(body?.sig || "");
  if (!validWallet(wallet) || !sig) return { status: 400, body: { error: "bad input" } };
  const data = read();
  const p = await ensurePlayer(data, wallet, body?.handle);
  if (p.sigs.includes(sig)) { write(data); return { status: 200, body: { ok: true, dup: true } }; }
  let tx = null;
  for (let i = 0; i < 8 && !tx; i++) {
    tx = await conn().getParsedTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null);
    if (!tx) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!tx || tx.meta?.err) { write(data); return { status: 400, body: { error: "trade not found on-chain" } }; }
  const signer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey?.toBase58();
  const usesAmm = tx.transaction.message.accountKeys.some((k) => k.pubkey.toBase58() === PROGRAM_ID.toBase58());
  const isSwap = (tx.meta?.logMessages || []).some((l) => /Instruction: Swap/i.test(l));
  if (signer !== wallet || !usesAmm || !isSwap) { write(data); return { status: 400, body: { error: "not a trade by this wallet" } }; }
  const bal = (arr) => (arr || []).find((b) => b.owner === wallet && b.mint === USDC_MINT.toBase58())?.uiTokenAmount?.uiAmount ?? 0;
  const amount = Math.abs(bal(tx.meta.postTokenBalances) - bal(tx.meta.preTokenBalances));
  p.volume += amount; p.trades += 1; p.sigs.push(sig); p.sigs = p.sigs.slice(-500);
  // ledger line for the category boards and stats (market, side, $ in/out, tickets in/out: all read from the chain)
  try {
    const boards = require("./boards.cjs");
    const e = boards.ledgerEntry(tx, wallet, sig);
    if (e) { p.ledger = [...(p.ledger || []).filter((x) => x.sig !== sig), e].slice(-1000); boards.bust(); }
  } catch (e) { console.log(`ledger: ${e.message}`); }
  // Hunch Check: the player's own chance for this pick, kept with the verified trade for the Sharpest board
  const hb = body?.bet, h = Number(hb?.hunch), o = Number(hb?.odds);
  if (hb?.pda && h > 0 && h < 1 && o > 0 && o < 1) {
    p.hunches = [...(p.hunches || []).filter((x) => x.sig !== sig), { sig, pda: String(hb.pda), side: hb.side === "no" ? "no" : "yes", h, odds: o, at: Date.now() }].slice(-500);
  }
  write(data);
  // a buy on a real pool goes to the live feed (amount is what the chain says, not what the browser says)
  const bet = body?.bet;
  const spent = bal(tx.meta.preTokenBalances) - bal(tx.meta.postTokenBalances);
  if (bet?.pda && spent > 0 && tx.transaction.message.accountKeys.some((k) => k.pubkey.toBase58() === String(bet.pda))) {
    require("./social.cjs").pushFeed({
      id: sig, kind: "bet", wallet, pda: String(bet.pda), q: String(bet.q || "").slice(0, 160), side: bet.side === "no" ? "no" : "yes",
      sideLabel: String(bet.sideLabel || "").slice(0, 60), usdc: Math.round(spent * 100) / 100, odds: Number(bet.odds) || null, sig,
    });
  }
  return { status: 200, body: { ok: true, amount } };
}

/** Called by the combo server once a combo stake is verified on-chain. */
async function addComboVolume(wallet, stake, sig) {
  const data = read();
  const p = await ensurePlayer(data, wallet);
  if (p.sigs.includes(sig)) return;
  p.volume += stake; p.trades += 1; p.sigs.push(sig);
  write(data);
}

// ---------- GET /api/leaderboard ----------
let board = { at: 0, rows: [] };
async function leaderboard(q) {
  if (Date.now() - board.at > 3_600_000) { // once an hour: pricing every wallet is the costly part
    const data = read(), combos = comboList();
    const rows = [];
    let fixed = false;
    // wallets are priced in parallel batches with a per-wallet timeout and a total time budget; a wallet that
    // isn't priced in time keeps its last known worth, so one slow RPC can't hold the request past Vercel's limit
    const list = Object.entries(data.players), t0 = Date.now(), worths = new Map();
    const timed = (w) => Promise.race([netWorth(w, combos), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
    for (let i = 0; i < list.length && Date.now() - t0 < 12_000; i += 20) {
      const part = list.slice(i, i + 20);
      const got = await Promise.all(part.map(([w]) => timed(w)));
      part.forEach(([w], j) => { if (got[j] != null) worths.set(w, got[j]); });
    }
    for (const [wallet, p] of list) {
      let worth = worths.get(wallet);
      if (worth == null) worth = p.lastWorth;
      else if (p.lastWorth !== worth) { p.lastWorth = worth; fixed = true; }
      if (worth == null) continue;
      const boost = boostOf(p);
      if (p.baseline == null) { p.baseline = worth; fixed = true; }
      rows.push({ wallet, handle: p.handle || null, verified: !!p.x, avatar: p.x?.avatar || null, volume: p.volume, trades: p.trades, profit: worth - p.baseline, joined: p.joined, boost, posts: p.posts?.length || 0, points: Math.round(p.volume * boost) });
    }
    if (fixed) write(data);
    board = { at: Date.now(), rows };
  }
  const me = String(q?.wallet || "");
  const rank = (key) => [...board.rows].sort((a, b) => b[key] - a[key]).map((r, i) => ({ ...r, rank: i + 1 }));
  const vol = rank("volume"), prof = rank("profit"), pts = rank("points");
  const mine = (l) => l.find((r) => r.wallet === me) || null;
  return { status: 200, body: { at: board.at, players: board.rows.length, points: pts.slice(0, 50), volume: vol.slice(0, 50), profit: prof.slice(0, 50), me: { points: mine(pts), volume: mine(vol), profit: mine(prof) } } };
}

/** POST /api/handle { wallet, handle } */
async function setHandle(body) {
  const wallet = String(body?.wallet || "");
  if (!validWallet(wallet)) return { status: 400, body: { error: "bad wallet" } };
  const data = read();
  const p = await ensurePlayer(data, wallet, body?.handle);
  write(data);
  board.at = 0;
  return { status: 200, body: { ok: true, handle: p.handle } };
}

async function me(q) {
  const wallet = String(q?.wallet || "");
  const p = read().players[wallet];
  return { status: 200, body: { joined: !!p, handle: p?.handle || null, nextClaimAt: p ? p.lastClaim + CLAIM_EVERY : 0, prefs: p?.prefs || null } };
}

// ---------- POST /api/prefs { wallet, prefs }: the first-open survey answers, kept on a player who already joined ----------
// Only feed settings (topics / play style / density), so no signature: worst case someone reorders another wallet's chips.
const PREF_TOPICS = ["NBA", "SOCCER", "SPORTS", "ESPORTS", "CRYPTO", "POLITICS", "CULTURE", "TECH", "HUNCH"];
async function savePrefs(body) {
  const wallet = String(body?.wallet || "");
  if (!validWallet(wallet)) return { status: 400, body: { error: "bad wallet" } };
  const x = body?.prefs || {};
  const topics = Array.isArray(x.topics) ? [...new Set(x.topics.map(String).filter((t) => PREF_TOPICS.includes(t)))] : [];
  const prefs = { topics, play: x.play === "deep" ? "deep" : "quick", density: x.density === "detailed" ? "detailed" : "simple", v: 1, at: Date.now() };
  const data = read();
  const p = data.players[wallet];
  if (!p) return { status: 200, body: { ok: false, why: "not joined" } }; // the browser copy is enough until they play
  p.prefs = prefs;
  write(data);
  return { status: 200, body: { ok: true } };
}

// ---------- POST /api/boost { wallet, url }: a post about HUNCH multiplies your points ----------
// Checked with X's public embed data (no API key): the author must be your saved handle and the post must mention HUNCH.
async function boost(body) {
  const wallet = String(body?.wallet || "");
  if (!validWallet(wallet)) return { status: 400, body: { error: "bad wallet" } };
  const id = String(body?.url || "").match(/(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/(\d{5,25})/i)?.[1];
  if (!id) return { status: 400, body: { error: "Paste the link to your post (x.com/you/status/…)" } };
  const data = read();
  const p = data.players[wallet];
  if (!p?.handle) return { status: 400, body: { error: "Save your X handle first" } };
  p.posts = p.posts || [];
  if (Object.values(data.players).some((x) => (x.posts || []).some((q) => q.id === id))) return { status: 400, body: { error: "That post was already counted" } };
  if (boostOf(p) >= BOOST_MAX) return { status: 400, body: { error: `You're already at the max boost (x${BOOST_MAX})` } };
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}`);
  const t = r.ok ? await r.json().catch(() => null) : null;
  if (!t?.text) return { status: 400, body: { error: "Couldn't read that post. Is it public?" } };
  const author = String(t.user?.screen_name || "");
  if (author.toLowerCase() !== p.handle.toLowerCase()) return { status: 400, body: { error: `That post is by @${author}, not @${p.handle}` } };
  if (!/hunch/i.test(t.text)) return { status: 400, body: { error: "The post has to mention HUNCH" } };
  const at = new Date(t.created_at).getTime();
  if (p.posts.length && at - Math.max(...p.posts.map((q) => q.at)) < 12 * 3600_000) return { status: 400, body: { error: "One boost post per 12 hours" } };
  p.posts.push({ id, at, text: t.text.slice(0, 200) });
  write(data);
  board.at = 0;
  return { status: 200, body: { ok: true, boost: boostOf(p), posts: p.posts.length } };
}

module.exports = { claim, record, leaderboard, setHandle, addComboVolume, me, boost, savePrefs };
