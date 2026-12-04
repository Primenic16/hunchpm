// House market making: keep every HUNCH pool that copies a Polymarket market close to Polymarket's price.
// Our pools start with ~$40, so one big bet can shove the price far away (a $100 Hawks bet took
// Pistons 55% -> 20%). Each referee pass, the HUNCH builder wallet trades any pool that is more than
// GAP away back toward the world price, like a market maker would. The house then holds those tickets
// and claims its winnings once the market settles.
const { PublicKey } = require("@solana/web3.js");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");
const { builderClient, readMarkets, writeMarkets, balances, faucet } = require("../scripts/lib.cjs");

const GAP = 0.04;            // start fixing when the pool is 4+ points away from the world price
const AIM = 0.01;            // stop when within 1 point
const MAX_PER_MARKET = 120;   // $ per market per pass
const MAX_PER_PASS = 400;    // $ per pass overall
const KEEP_USDC = 150;       // never spend the house below this (it also has to open new pools)
const DEPTH = 200;           // $ a pool should hold so one bet cannot swing it far (they used to open with $40)
const nowS = () => Math.floor(Date.now() / 1000);

async function worldPrice(polyId) {
  const r = await fetch(`https://gamma-api.polymarket.com/markets/${encodeURIComponent(polyId)}`);
  if (!r.ok) return null;
  const m = await r.json();
  if (m.closed || !m.active) return null;
  const bid = Number(m.bestBid), ask = Number(m.bestAsk);
  if (bid > 0 && ask > 0 && ask - bid <= 0.1) return (bid + ask) / 2; // live order book mid
  const p = Number(JSON.parse(m.outcomePrices || "[]")[0]);
  return p > 0 && p < 1 ? p : null;
}

/** Pool state at this second, in the same units the swap math uses (micro-USDC). */
function poolNow(acc) {
  const end = acc.endTs.toNumber(), last = acc.lastAccrualTs.toNumber();
  const lZero = i80f48ToNumber(acc.lZero);
  const lLast = lZero * Math.sqrt(Math.max(end - last, 1));
  const lEff = lZero * Math.sqrt(Math.max(end - nowS(), 1));
  const x0 = i80f48ToNumber(acc.reserveYes), y0 = i80f48ToNumber(acc.reserveNo);
  const k = lLast > 0 ? lEff / lLast : 1;
  return { x: x0 * k, y: y0 * k, lEff, price: priceFromReserves(x0, y0, lLast) };
}

/** Smallest $ amount (<= cap) that moves the price to within AIM of target. */
function sizeTrade(pool, target, cap) {
  const side = target > pool.price ? "yes" : "no";
  const after = (usd) => estimateSwapOutput(pool.x, pool.y, pool.lEff, usd * 1e6 * 0.98, side).priceAfter;
  const close = (p) => (side === "yes" ? p >= target - AIM : p <= target + AIM);
  if (close(after(cap)) === false) return { side, usd: cap };
  let lo = 0.5, hi = cap;
  for (let i = 0; i < 25; i++) { const mid = (lo + hi) / 2; if (close(after(mid))) hi = mid; else lo = mid; }
  return { side, usd: Math.ceil(hi * 100) / 100 };
}

async function pass(log = console.log, only = null) {
  const { conn, kp, client } = builderClient();
  const data = readMarkets();
  let bal = await balances(conn, kp.publicKey);
  if (bal.usdc < 600) { await faucet(conn, kp.publicKey).catch(() => {}); bal = await balances(conn, kp.publicKey); }
  let budget = Math.min(MAX_PER_PASS, bal.usdc - KEEP_USDC);
  let changed = false;
  for (const m of data.markets) {
    if (budget < 1) break;
    if (only && m.key !== only) continue;
    if (m.resolved || !m.pda || m.truth?.kind !== "polymarket" || m.endTs - nowS() < 20 * 60) continue;
    try {
      const target = await worldPrice(m.truth.polyId);
      if (target == null || target < 0.03 || target > 0.97) continue;
      const info = await conn.getAccountInfo(new PublicKey(m.pda));
      if (!info) continue;
      const acc = client.program.coder.accounts.decode("market", info.data);
      if (acc.resolved) continue;
      const pool = poolNow(acc);
      if (Math.abs(pool.price - target) < GAP) {
        // priced right: now make it deep, so the next bet barely moves it
        const add = DEPTH - (m.depth || 40);
        if (add >= 10 && budget >= add) {
          await client.send.depositLiquidity(new PublicKey(m.pda), add);
          budget -= add; m.depth = DEPTH; m.house = { ...(m.house || { yes: 0, no: 0, spent: 0 }), lp: (m.house?.lp || 0) + add };
          changed = true;
          log(`house: deepened "${m.q.slice(0, 40)}" to $${DEPTH}`);
        }
        continue;
      }
      const { side, usd } = sizeTrade(pool, target, Math.min(MAX_PER_MARKET, budget));
      if (usd < 0.5) continue;
      const est = estimateSwapOutput(pool.x, pool.y, pool.lEff, usd * 1e6 * 0.98, side);
      await client.send.swap(new PublicKey(m.pda), side === "yes" ? "usdcToYes" : "usdcToNo", Math.floor(usd * 1e6), Math.floor(est.output * 0.95));
      budget -= usd;
      m.house = { yes: (m.house?.yes || 0) + (side === "yes" ? est.output / 1e6 : 0), no: (m.house?.no || 0) + (side === "no" ? est.output / 1e6 : 0), spent: (m.house?.spent || 0) + usd };
      changed = true;
      log(`house: "${m.q.slice(0, 40)}" ${Math.round(pool.price * 100)}% -> ${Math.round(est.priceAfter * 100)}% (world ${Math.round(target * 100)}%), bought ${side.toUpperCase()} $${usd}`);
    } catch (e) {
      log(`house ${m.key}: ${String(e.message || e).split("\n")[0]}`);
    }
  }
  // settled markets the house traded in: collect the winnings back into the house wallet
  for (const m of data.markets) {
    if (only && m.key !== only) continue;
    if (!m.resolved || !m.house || m.house.claimed) continue;
    try {
      await client.send.claimWinnings(new PublicKey(m.pda));
      m.house.claimed = true; changed = true;
      log(`house: claimed winnings on "${m.q.slice(0, 40)}"`);
    } catch (e) {
      const msg = String(e.message || e);
      if (/nothing|zero|no winning|insufficient/i.test(msg)) { m.house.claimed = true; changed = true; }
      else log(`house claim ${m.key}: ${msg.split("\n")[0]}`);
    }
  }
  if (changed) {
    // write only our own fields onto the latest copy, so nothing recorded meanwhile is lost
    const fresh = readMarkets();
    for (const m of data.markets) if (m.house) { const f = fresh.markets.find((x) => x.pda === m.pda); if (f) { f.house = m.house; if (m.depth) f.depth = m.depth; } }
    writeMarkets(fresh);
  }
}

// one market per call, so it fits in a 60 s server function (runs from the server when the PC's Solana quota is used up)
async function one(body) {
  const key = String(body?.key || "");
  if (!/^world-\d+$/.test(key)) return { status: 400, body: { error: "bad key" } };
  const lines = [];
  await pass((s) => lines.push(s), key);
  return { status: 200, body: { lines } };
}
module.exports = { pass, one, worldPrice, poolNow, sizeTrade };
