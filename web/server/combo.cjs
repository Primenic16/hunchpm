// HUNCH combos (parlays): 2-6 picks on one ticket, odds multiply, every pick must hit.
// The house (builder wallet) backs them: the player sends the stake to the house on-chain,
// the robot referee checks each pick and the house pays stake x multiplier if all of them win.
// Devnet test coins only.
const fs = require("fs");
const path = require("path");
const { PublicKey, Connection, Transaction } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync, createTransferCheckedInstruction, createAssociatedTokenAccountIdempotentInstruction } = require("@solana/spl-token");
const { i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");
const { loadBuilder, readMarkets, balances, DEVNET_RPC, USDC_MINT, builderClient } = require("../scripts/lib.cjs");
const { measure } = require("../scripts/truth.cjs");

const GAMMA = "https://gamma-api.polymarket.com";
const store = require("./store.cjs");
const EDGE = 0.95;          // house keeps 5% of the fair multiplier
const MAX_LEGS = 6, MIN_LEGS = 2;
const MAX_PAYOUT = 500;     // per combo, test coins
const HOUSE_SHARE = 0.25;   // one combo can never owe more than a quarter of the house
const MAX_DAYS = 30;        // picks must settle within this window
const QUOTE_TTL = 3 * 60_000;
const nowS = () => Math.floor(Date.now() / 1000);
const conn = () => require("../scripts/lib.cjs").devnetConn();

const read = () => store.get("combos");
const write = (d) => store.set("combos", d);

// ---------- fair price of one pick, from the source, never from the browser ----------
async function priceLeg(leg) {
  const side = leg.side === "no" ? "no" : "yes";
  if (leg.polyId) {
    if (!/^\d+$/.test(String(leg.polyId))) throw new Error("bad pick");
    const r = await fetch(`${GAMMA}/markets/${encodeURIComponent(leg.polyId)}`);
    if (!r.ok) throw new Error("market not found");
    const m = await r.json();
    if (m.closed || !m.active) throw new Error(`"${m.question}" is already closed`);
    const bid = Number(m.bestBid), ask = Number(m.bestAsk);
    const mid = bid > 0 && ask > 0 && ask - bid <= 0.15 ? (bid + ask) / 2 : Number(JSON.parse(m.outcomePrices || "[]")[0]);
    if (!(ask - bid <= 0.15)) throw new Error(`"${m.question}" has no real odds yet`);
    const endTs = Math.floor(new Date(m.endDate || m.gameStartTime || 0).getTime() / 1000);
    return { key: `p${leg.polyId}`, polyId: String(leg.polyId), pda: leg.pda || null, side, yesPrice: mid, q: m.question, event: (m.events?.[0]?.title) || m.question, endTs };
  }
  const meta = readMarkets().markets.find((x) => x.pda === leg.pda);
  if (!meta) throw new Error("unknown market");
  if (meta.truth?.kind === "polymarket") return priceLeg({ ...leg, polyId: meta.truth.polyId });
  if (meta.resolved || meta.endTs < nowS() + 120) throw new Error(`"${meta.q}" is about to close`);
  const { client } = builderClient();
  const acc = await client.fetchMarket(new PublicKey(meta.pda));
  const lZero = i80f48ToNumber(acc.lZero);
  const lLast = lZero * Math.sqrt(Math.max(acc.endTs.toNumber() - acc.lastAccrualTs.toNumber(), 1));
  const x = i80f48ToNumber(acc.reserveYes), y = i80f48ToNumber(acc.reserveNo);
  const p = lLast > 0 && (x > 0 || y > 0) ? priceFromReserves(x, y, lLast) : (acc.initialPriceBps || 5000) / 10000;
  return { key: `m${meta.pda}`, polyId: null, pda: meta.pda, side, yesPrice: p, q: meta.q, event: meta.q, endTs: meta.endTs };
}

const quotes = new Map(); // id -> { legs, mult, maxStake, exp }

async function quote(body) {
  const raw = Array.isArray(body?.legs) ? body.legs : [];
  if (raw.length < MIN_LEGS) return { status: 400, body: { error: `A combo needs at least ${MIN_LEGS} picks` } };
  if (raw.length > MAX_LEGS) return { status: 400, body: { error: `Max ${MAX_LEGS} picks in one combo` } };
  const legs = [];
  for (const l of raw) {
    let p;
    try { p = await priceLeg(l); } catch (e) { return { status: 400, body: { error: e.message } }; }
    const sp = p.side === "yes" ? p.yesPrice : 1 - p.yesPrice;
    if (sp < 0.03 || sp > 0.97) return { status: 400, body: { error: `"${p.q}" is already decided (${Math.round(sp * 100)}%)` } };
    if (p.endTs && p.endTs > nowS() + MAX_DAYS * 86400) return { status: 400, body: { error: `"${p.q}" ends too far away for a combo` } };
    if (legs.some((x) => x.key === p.key)) return { status: 400, body: { error: "Same market twice" } };
    if (legs.some((x) => x.event === p.event)) return { status: 400, body: { error: `Only one pick per game: "${p.event}"` } };
    legs.push({ ...p, price: sp, sideLabel: String(l.sideLabel || p.side).slice(0, 60) });
  }
  const mult = EDGE * legs.reduce((a, l) => a / l.price, 1);
  const house = (await balances(conn(), loadBuilder().publicKey)).usdc;
  const open = read().combos.filter((c) => c.status === "OPEN").reduce((a, c) => a + c.payout, 0);
  const cap = Math.max(0, Math.min(MAX_PAYOUT, (house - open) * HOUSE_SHARE));
  const maxStake = Math.floor((cap / mult) * 100) / 100;
  const id = `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  quotes.set(id, { legs, mult, maxStake, exp: Date.now() + QUOTE_TTL });
  for (const [k, v] of quotes) if (v.exp < Date.now()) quotes.delete(k);
  return { status: 200, body: { id, legs: legs.map(({ key, side, price, q, sideLabel }) => ({ key, side, price, q, sideLabel })), mult, maxStake, maxPayout: cap, house: loadBuilder().publicKey.toBase58() } };
}

// ---------- place: check the stake really landed in the house, then write the ticket ----------
async function place(body) {
  const qt = quotes.get(String(body?.quoteId || ""));
  if (!qt || qt.exp < Date.now() - 60_000) return { status: 400, body: { error: "Odds expired. Tap lock in again." } };
  const stake = Number(body?.stake), sig = String(body?.sig || ""), wallet = String(body?.wallet || "");
  if (!(stake >= 1)) return { status: 400, body: { error: "Min stake $1" } };
  if (stake > qt.maxStake + 0.001) return { status: 400, body: { error: `Max stake for this combo is $${qt.maxStake}` } };
  const data = read();
  if (data.combos.some((c) => c.id === sig)) return { status: 400, body: { error: "Already placed" } };

  const c = conn();
  let tx = null;
  for (let i = 0; i < 10 && !tx; i++) {
    tx = await c.getParsedTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null);
    if (!tx) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!tx || tx.meta?.err) return { status: 400, body: { error: "Stake payment not found on-chain" } };
  const houseAta = getAssociatedTokenAddressSync(USDC_MINT, loadBuilder().publicKey).toBase58();
  const raw = Math.round(stake * 1e6);
  const paid = tx.transaction.message.instructions.some((ix) => {
    const info = ix.parsed?.info;
    return ix.program === "spl-token" && ix.parsed?.type === "transferChecked" && info?.destination === houseAta &&
      info?.authority === wallet && info?.mint === USDC_MINT.toBase58() && Number(info?.tokenAmount?.amount) === raw;
  });
  if (!paid) return { status: 400, body: { error: "Stake payment does not match the ticket" } };

  const combo = {
    id: sig, wallet, stake, mult: qt.mult, payout: Math.floor(stake * qt.mult * 100) / 100, status: "OPEN", at: Date.now(),
    legs: qt.legs.map(({ key, polyId, pda, side, price, q, sideLabel, endTs }) => ({ key, polyId, pda, side, price, q, sideLabel, endTs, result: null })),
  };
  data.combos.unshift(combo);
  write(data);
  await require("./players.cjs").addComboVolume(wallet, stake, sig).catch(() => {});
  require("./social.cjs").pushFeed({
    id: sig, kind: "combo", wallet, usdc: stake, mult: combo.mult, payout: combo.payout, sig,
    legs: combo.legs.map((l) => ({ q: l.q, sideLabel: l.sideLabel, pda: l.pda, side: l.side })),
  });
  quotes.delete(String(body.quoteId));
  return { status: 200, body: combo };
}

async function list(query) {
  const w = String(query?.wallet || "");
  return { status: 200, body: { combos: read().combos.filter((c) => c.wallet === w).slice(0, 100) } };
}

// ---------- referee: grade every pick, pay winners ----------
async function legResult(l) {
  if (l.polyId) {
    try { const r = await measure({ kind: "polymarket", polyId: l.polyId }); return r.yes === (l.side === "yes") ? "won" : "lost"; } catch { return null; }
  }
  const m = readMarkets().markets.find((x) => x.pda === l.pda);
  if (!m?.resolved || !m.receipt) return null;
  return m.receipt.yes === (l.side === "yes") ? "won" : "lost";
}

async function settle(log = console.log) {
  const data = read();
  let changed = false;
  for (const c of data.combos) {
    if (c.status !== "OPEN") continue;
    for (const l of c.legs) {
      if (l.result || (!l.polyId && l.endTs > nowS())) continue; // own markets: wait for the bell
      const r = await legResult(l);
      if (r) { l.result = r; changed = true; }
    }
    if (c.legs.some((l) => l.result === "lost")) { c.status = "LOST"; c.settledAt = Date.now(); changed = true; log(`combo ${c.id.slice(0, 8)} lost`); continue; }
    if (c.legs.every((l) => l.result === "won")) {
      try {
        const kp = loadBuilder();
        const to = new PublicKey(c.wallet);
        const from = getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey);
        const dest = getAssociatedTokenAddressSync(USDC_MINT, to);
        const tx = new Transaction().add(
          createAssociatedTokenAccountIdempotentInstruction(kp.publicKey, dest, to, USDC_MINT),
          createTransferCheckedInstruction(from, USDC_MINT, dest, kp.publicKey, Math.round(c.payout * 1e6), 6),
        );
        const k = conn();
        const sig = await k.sendTransaction(tx, [kp]);
        await k.confirmTransaction(sig, "confirmed");
        c.status = "WON"; c.paySig = sig; c.settledAt = Date.now(); changed = true;
        log(`combo ${c.id.slice(0, 8)} WON, paid $${c.payout}`);
      } catch (e) { log(`combo payout error ${c.id.slice(0, 8)}: ${e.message?.split("\n")[0]}`); }
    }
  }
  if (changed) write(data);
}

module.exports = { quote, place, list, settle };
