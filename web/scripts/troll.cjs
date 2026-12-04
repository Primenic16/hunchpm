// Troll markets: the ones CT loves to bet on for fun.
//   node scripts/troll.cjs
// 1. Solana goes down: settles from mainnet itself (no 10-min halt = STAYS UP).
// 2. Binance goes bust: uses Polymarket's "Major CEX insolvent in 2026?" result.
const { PublicKey } = require("@solana/web3.js");
const store = require("../server/store.cjs");
const { builderClient, readMarkets, writeMarkets, balances } = require("./lib.cjs");
const nowS = () => Math.floor(Date.now() / 1000);
const END = Math.floor(Date.parse("2026-12-31T23:00:00Z") / 1000);

async function main() {
  const { conn, kp, client } = builderClient();
  let data = readMarkets();
  if (!data.markets.some((m) => m.key === "troll-sol-halt" && !m.resolved)) {
    const q = "Solana goes down before 2027?";
    const r = await client.send.createMarket({ name: q, durationSecs: END - nowS(), initialPriceBps: 800, depositUsdc: 60 });
    const m = await client.fetchMarket(new PublicKey(r.marketPda));
    data = readMarkets();
    data.markets.push({
      key: "troll-sol-halt", id: r.marketId, pda: r.marketPda, cat: "TROLL", q,
      blurb: "YES if Solana mainnet stops making blocks for 10+ minutes before Dec 31. The robot ref watches the chain every minute.",
      sides: ["GOES DOWN", "STAYS UP"], truth: { kind: "sol_halt" },
      startTs: m.startTs.toNumber(), endTs: m.endTs.toNumber(), createdSig: r.signature, resolved: false,
    });
    writeMarkets(data);
    console.log(`made troll-sol-halt #${r.marketId}`);
  } else console.log("skip troll-sol-halt (live)");

  const api = require("../server/api.cjs");
  const out = await api.open({ polyId: "1343533" });
  if (out.status !== 200) throw new Error(out.body?.error || "open failed");
  data = readMarkets();
  const b = data.markets.find((m) => m.truth?.kind === "polymarket" && m.truth.polyId === "1343533");
  Object.assign(b, {
    cat: "TROLL", q: "Binance (or another big exchange) goes bust in 2026?", sides: ["GOES BUST", "SURVIVES"],
    blurb: "Settles with Polymarket's \"Major CEX insolvent in 2026?\": Binance, Coinbase, OKX, Bybit and co.",
  });
  writeMarkets(data);
  console.log(`troll binance #${b.id} ${b.pda}`);
  const bal = await balances(conn, kp.publicKey);
  console.log(`builder left ${bal.sol.toFixed(3)} SOL · ${bal.usdc} mUSDC`);
}
store.load().then(main).then(store.flush).catch((e) => { console.error(e.message); process.exit(1); });
