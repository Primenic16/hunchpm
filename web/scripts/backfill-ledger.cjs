// One-time: build the per-player trade ledger (for category boards + stats) from trades recorded before it existed.
//   node scripts/backfill-ledger.cjs
const store = require("../server/store.cjs");
const { devnetConn } = require("./lib.cjs");
const { ledgerEntry } = require("../server/boards.cjs");

(async () => {
  await store.load();
  const data = store.get("players");
  const markets = store.get("markets").markets;
  const conn = devnetConn();
  let added = 0, seen = 0;
  for (const [wallet, p] of Object.entries(data.players)) {
    const have = new Set((p.ledger || []).map((x) => x.sig));
    for (const sig of p.sigs || []) {
      if (have.has(sig)) continue;
      seen++;
      const tx = await conn.getParsedTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null);
      if (!tx || tx.meta?.err) continue;
      const e = ledgerEntry(tx, wallet, sig, markets);
      if (e) { p.ledger = [...(p.ledger || []), e]; added++; }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (p.ledger) p.ledger.sort((a, b) => a.at - b.at);
  }
  // re-read just before writing so trades recorded meanwhile are not lost
  await store.load();
  const fresh = store.get("players");
  for (const [w, p] of Object.entries(data.players)) {
    if (!fresh.players[w] || !p.ledger) continue;
    const mine = new Map((fresh.players[w].ledger || []).map((x) => [x.sig, x]));
    for (const e of p.ledger) if (!mine.has(e.sig)) mine.set(e.sig, e);
    fresh.players[w].ledger = [...mine.values()].sort((a, b) => a.at - b.at).slice(-1000);
  }
  store.set("players", fresh);
  await store.flush();
  console.log(`checked ${seen} old trades, added ${added} ledger lines`);
})();
