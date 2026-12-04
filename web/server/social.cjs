// Social layer: the live bet feed and 1v1 challenges.
// Feed: every verified bet / combo lands here (players.record and combo.place push into it).
// Challenges: a pm-AMM BET VAULT per challenge. The HUNCH builder wallet creates it and is its resolver;
// the two players commit their own stakes from their own wallets; the referee launches it once the accept window
// closes, then resolves it with the linked market's result. Winner takes the pot; half the pot becomes a pool others can trade.
const { PublicKey } = require("@solana/web3.js");
const store = require("./store.cjs");
const { builderClient, readMarkets } = require("../scripts/lib.cjs");

const FEED_MAX = 300;
const validWallet = (w) => { try { new PublicKey(w); return true; } catch { return false; } };
const nowS = () => Math.floor(Date.now() / 1000);
const cleanHandle = (h) => String(h || "").replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 15);

// ---------- feed ----------
function pushFeed(entry) {
  const f = store.get("feed");
  f.items = [{ ...entry, at: Date.now() }, ...(f.items || []).filter((x) => x.id !== entry.id)].slice(0, FEED_MAX);
  store.set("feed", f);
}

function whoIs(players, wallet) {
  const p = players[wallet];
  return { handle: p?.handle || null, verified: !!p?.x, avatar: p?.x?.avatar || null };
}

// GET /api/feed?limit
async function feed(q) {
  const limit = Math.min(100, Math.max(1, Number(q?.limit) || 40));
  const players = store.get("players").players || {};
  const items = (store.get("feed").items || []).slice(0, limit).map((x) => ({ ...x, ...whoIs(players, x.wallet) }));
  return { status: 200, body: { items } };
}

// ---------- challenges ----------
function list() { return store.get("challenges").list || []; }
function save(all) { store.set("challenges", { list: all.slice(0, 500) }); }

function findWallet(to) {
  const t = String(to || "").trim();
  if (validWallet(t) && t.length >= 32) return { wallet: t, handle: whoIs(store.get("players").players || {}, t).handle };
  const h = cleanHandle(t).toLowerCase();
  if (!h) return null;
  const hit = Object.entries(store.get("players").players || {}).find(([, p]) => (p.handle || "").toLowerCase() === h);
  return hit ? { wallet: hit[0], handle: hit[1].handle } : { wallet: null, handle: cleanHandle(t) };
}

// POST /api/challenge/create { wallet, to, pda, side, stake, acceptMins }
// Makes the bet vault (builder pays the rent). The challenger then commits their stake from their own wallet.
async function create(body) {
  const wallet = String(body?.wallet || "");
  if (!validWallet(wallet)) return { status: 400, body: { error: "bad wallet" } };
  const side = body?.side === "no" ? "no" : "yes";
  const stake = Math.round(Number(body?.stake) * 100) / 100;
  if (!(stake >= 1 && stake <= 1000)) return { status: 400, body: { error: "Stake must be $1 to $1,000" } };
  const m = readMarkets().markets.find((x) => x.pda === String(body?.pda || ""));
  if (!m) return { status: 400, body: { error: "Open this market first (place any bet or tap it once), then challenge." } };
  if (m.resolved) return { status: 400, body: { error: "This market is already settled" } };
  const left = m.endTs - nowS();
  if (left < 15 * 60) return { status: 400, body: { error: "Too close to the end of this market to challenge" } };
  if (left > 45 * 86400) return { status: 400, body: { error: "Challenges work on markets that end within 45 days" } };

  let target = null;
  if (String(body?.to || "").trim()) {
    target = findWallet(body.to);
    if (target?.wallet === wallet) return { status: 400, body: { error: "You can't challenge yourself" } };
  }
  const acceptSecs = Math.max(120, Math.min(Number(body?.acceptMins || 60) * 60, 24 * 3600, left - 10 * 60));
  const marketSecs = Math.max(300, left - acceptSecs + 30 * 60); // the vault's own market outlives the real one by 30 min
  const name = `HUNCH 1v1: ${m.q}`.slice(0, 60);

  const { client } = builderClient();
  const allowlist = target?.wallet ? [new PublicKey(wallet), new PublicKey(target.wallet)] : [];
  const r = await client.send.createBetVault({
    name, commitDurationSecs: Math.floor(acceptSecs), marketDurationSecs: Math.floor(marketSecs), minTotal: 1, lpBps: 5000, allowlist,
    voidGraceSecs: 3 * 86400,
  });
  const players = store.get("players").players || {};
  const c = {
    id: String(r.vaultId), vault: r.betVaultPda, createdSig: r.signature, createdAt: Date.now(),
    by: wallet, byHandle: whoIs(players, wallet).handle, to: target?.wallet || null, toHandle: target?.handle || null,
    pda: m.pda, q: m.q, cat: m.cat, sport: m.sport || null, sides: m.sides || null, truth: m.truth, marketEndTs: m.endTs,
    side, stake, commitEndTs: nowS() + Math.floor(acceptSecs), status: "WAITING_CREATOR", byPaid: false, toPaid: false, acceptedBy: null,
  };
  const all = list(); all.unshift(c); save(all);
  return { status: 200, body: { challenge: c } };
}

// POST /api/challenge/paid { id, wallet, sig }: a player committed their stake on-chain (we check the vault totals)
async function paid(body) {
  const all = list();
  const c = all.find((x) => x.id === String(body?.id || ""));
  if (!c) return { status: 404, body: { error: "challenge not found" } };
  const wallet = String(body?.wallet || "");
  const { client } = builderClient();
  const pos = await client.fetchBetPosition(new PublicKey(c.vault), new PublicKey(wallet)).catch(() => null);
  const staked = pos ? (Number(pos.yesAmount) + Number(pos.noAmount)) / 1e6 : 0;
  if (!(staked > 0)) return { status: 400, body: { error: "stake not found on-chain yet, try again in a few seconds" } };
  const players = store.get("players").players || {};
  if (wallet === c.by) { c.byPaid = true; c.status = "OPEN"; }
  else {
    c.toPaid = true; c.acceptedBy = wallet; c.acceptStake = staked; c.status = "ACCEPTED";
    if (!c.to) { c.to = wallet; c.toHandle = whoIs(players, wallet).handle; }
  }
  save(all);
  pushFeed({
    id: `ch-${c.id}-${wallet}`, kind: wallet === c.by ? "challenge" : "accept", wallet, pda: c.pda, q: c.q,
    side: wallet === c.by ? c.side : c.side === "yes" ? "no" : "yes", usdc: staked, challengeId: c.id, sig: String(body?.sig || ""),
    vs: wallet === c.by ? c.toHandle || (c.to ? c.to.slice(0, 4) + "…" : null) : c.byHandle || c.by.slice(0, 4) + "…",
  });
  return { status: 200, body: { challenge: c } };
}

// GET /api/challenges?wallet  → mine (sent + received) and open ones anyone can take
async function challenges(q) {
  const w = String(q?.wallet || "");
  const players = store.get("players").players || {};
  const deco = (c) => ({ ...c, by: c.by, byWho: whoIs(players, c.by), toWho: c.to ? whoIs(players, c.to) : null });
  const all = list().filter((c) => c.status !== "WAITING_CREATOR" || c.by === w);
  const mine = all.filter((c) => c.by === w || c.to === w || c.acceptedBy === w).slice(0, 50).map(deco);
  const open = all.filter((c) => c.status === "OPEN" && !c.to && c.by !== w && c.commitEndTs > nowS()).slice(0, 30).map(deco);
  return { status: 200, body: { mine, open } };
}

// GET /api/challenge?id
async function one(q) {
  const c = list().find((x) => x.id === String(q?.id || ""));
  if (!c) return { status: 404, body: { error: "challenge not found" } };
  const players = store.get("players").players || {};
  return { status: 200, body: { challenge: { ...c, byWho: whoIs(players, c.by), toWho: c.to ? whoIs(players, c.to) : null } } };
}

// Referee pass: launch accepted challenges, refund one-sided ones, resolve finished ones.
async function tick(measure) {
  const all = list();
  const { client } = builderClient();
  let changed = false;
  for (const c of all) {
    if (["SETTLED", "REFUND", "VOID", "WAITING_CREATOR"].includes(c.status) && !(c.status === "WAITING_CREATOR" && c.commitEndTs < nowS())) continue;
    try {
      const vault = new PublicKey(c.vault);
      const v = await client.fetchBetVault(vault);
      if (!v) continue;
      if (c.status === "WAITING_CREATOR") { c.status = "VOID"; changed = true; continue; } // creator never paid
      if (!v.launched && nowS() > c.commitEndTs) {
        const yes = Number(v.yesTotal) / 1e6, no = Number(v.noTotal) / 1e6;
        if (yes > 0 && no > 0) { await client.send.launchBetVault(vault); c.status = "LIVE"; console.log(`challenge ${c.id} launched`); }
        else { c.status = "REFUND"; console.log(`challenge ${c.id} not taken: refund`); }
        changed = true;
        continue;
      }
      if (v.launched && !v.settled && c.status !== "SETTLED") {
        const m = readMarkets().markets.find((x) => x.pda === c.pda) || { truth: c.truth, endTs: c.marketEndTs, startTs: 0 };
        if (nowS() < c.marketEndTs) continue;
        if (Number(v.winningSide) === 0) {
          // the referee settles the real market first; use its receipt, else measure the truth directly
          const r = m.resolved && m.receipt ? { yes: !!m.receipt.yes } : await measure(c.truth, m).catch(() => null);
          if (!r) continue;
          const vaultEnd = Number(v.marketEndTs);
          if (nowS() < vaultEnd) continue; // vault's own market still open: wait
          await client.send.resolveBetVault(vault, r.yes ? "yes" : "no");
          c.result = r.yes ? "yes" : "no";
        }
        await client.send.settleBetVault(vault);
        c.status = "SETTLED";
        c.winner = c.result ? (c.result === c.side ? c.by : c.to) : null;
        changed = true;
        console.log(`challenge ${c.id} settled: ${c.result}`);
      }
    } catch (e) {
      console.log(`challenge ${c.id}: ${String(e.message || e).split("\n")[0]}`);
    }
  }
  if (changed) save(all);
}

module.exports = { pushFeed, feed, create, paid, challenges, one, tick };
