// HUNCH robot referee: settles every ended market from its truth source and keeps
// fresh PULSE fights on the board.
//   node scripts/referee.cjs          -> one pass
//   node scripts/referee.cjs --watch  -> pass every 60 s
const { PublicKey } = require("@solana/web3.js");
const { execFileSync } = require("child_process");
const path = require("path");
const { builderClient, readMarkets, writeMarkets } = require("./lib.cjs");
const { measure, chainStallMins } = require("./truth.cjs");
const combos = require("../server/combo.cjs");

const nowS = () => Math.floor(Date.now() / 1000);

const store = require("../server/store.cjs");

async function pass() {
  await store.load();
  const { client } = builderClient();
  const data = readMarkets();
  let changed = false;
  // troll market watch: catch a Solana halt the moment it happens (the market settles at its end time)
  for (const m of data.markets) {
    if (m.truth?.kind !== "sol_halt" || m.resolved || m.watch?.haltAt || nowS() < m.startTs || nowS() > m.endTs) continue;
    try {
      const mins = await chainStallMins();
      if (mins >= 10) { m.watch = { haltAt: Date.now(), haltDetail: `mainnet's newest block was ${Math.round(mins)} min old at ${new Date().toISOString().slice(0, 16)} UTC` }; changed = true; console.log(`SOLANA HALT seen: ${m.watch.haltDetail}`); }
    } catch (e) { /* our RPC being down is not Solana being down */ }
  }
  for (const m of data.markets) {
    if (m.resolved || m.endTs > nowS()) continue;
    try {
      const chain = await client.fetchMarket(new PublicKey(m.pda));
      if (!chain) continue;
      const r = await measure(m.truth, m);
      let sig = m.receipt?.sig;
      if (!chain.resolved) sig = await client.send.resolveMarket(new PublicKey(m.pda), r.yes ? "yes" : "no");
      m.resolved = true;
      m.receipt = { ...r, sig };
      changed = true;
      console.log(`settled #${m.id} ${r.yes ? "YES" : "NO"} · ${r.detail}`);
    } catch (e) {
      console.log(`ref error #${m.id}: ${e.message?.split("\n")[0]}`);
    }
  }
  if (changed) writeMarkets(data);
  await combos.settle().catch((e) => console.log(`combo settle error: ${e.message}`)); // after markets, so fresh results count
  await require("../server/social.cjs").tick(measure).catch((e) => console.log(`challenge tick error: ${e.message}`));
  if (process.env.HUNCH_HOUSE === "1") await require("../server/rebalance.cjs").pass().catch((e) => console.log(`house error: ${e.message}`)); // keep pools at the world price
  await store.flush();

  const livePulse = data.markets.filter((m) => m.cat === "PULSE" && !m.resolved && m.endTs > nowS()).length;
  if (livePulse < 2) {
    console.log("pulse board thin: rolling new PULSE fights");
    try { execFileSync(process.execPath, [path.join(__dirname, "seed.cjs"), "pulse"], { stdio: "inherit" }); } catch {}
  }
}

(async () => {
  await pass();
  if (process.argv.includes("--watch")) setInterval(() => pass().catch((e) => console.log(e.message)), 60_000);
})();
