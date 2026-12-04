// Create HUNCH markets on devnet from the builder wallet and record their metadata.
//   node scripts/seed.cjs            -> seed the full board (skips questions already live)
//   node scripts/seed.cjs pulse      -> only (re)create the live PULSE markets
const { PublicKey } = require("@solana/web3.js");
const { builderClient, balances, faucet, readMarkets, writeMarkets, mainnet } = require("./lib.cjs");
const { tpsNow, slotsPerSec, medianPrioFee } = require("./truth.cjs");

const at = (iso) => Math.floor(Date.parse(iso) / 1000);
const nowS = () => Math.floor(Date.now() / 1000);
const LIQ = Number(process.env.LIQ || 60);

async function pulseSpecs() {
  const [tps, sps, slot, fee] = await Promise.all([tpsNow(5), slotsPerSec(10), mainnet("getSlot", [{ commitment: "finalized" }]), medianPrioFee()]);
  const tpsLine = Math.round(tps / 10) * 10;
  const slotTarget = slot + Math.round(sps * 3600);
  const specs = [
    {
      key: "pulse-tps", cat: "PULSE", dur: 1800, bps: 5000,
      q: `Mainnet TPS beats ${tpsLine.toLocaleString()} over the next 30 min?`,
      blurb: `Right now Solana mainnet is doing about ${Math.round(tps).toLocaleString()} real (non-vote) transactions a second. Will the next 30 minutes average more than ${tpsLine.toLocaleString()}?`,
      truth: { kind: "tps_window", threshold: tpsLine },
    },
    {
      key: "pulse-slot", cat: "PULSE", dur: 3600, bps: 5000,
      q: `Mainnet reaches slot ${slotTarget.toLocaleString()} within the hour?`,
      blurb: `Blocks are landing at ${sps.toFixed(2)} slots a second. If that pace holds, slot ${slotTarget.toLocaleString()} lands right at the bell. Faster chain = YES.`,
      truth: { kind: "slot_by", threshold: slotTarget },
    },
  ];
  if (fee > 0) {
    specs.push({
      key: "pulse-fee", cat: "PULSE", dur: 1800, bps: 5000,
      q: `Median priority fee above ${fee.toLocaleString()} µL in 30 min?`,
      blurb: `The median priority fee on mainnet is ${fee.toLocaleString()} micro-lamports per compute unit right now. Will the chain be busier (pricier) when this market closes?`,
      truth: { kind: "prio_fee", threshold: fee },
    });
  }
  return specs;
}

function boardSpecs() {
  const dec5 = at("2026-12-05T23:00:00Z");
  return [
    {
      key: "dev-agave", cat: "DEV", end: at("2026-11-28T23:00:00Z"), bps: 6500,
      q: "Agave ships a new GitHub release by Nov 28?",
      blurb: "Agave is the main Solana validator client. Any new release on anza-xyz/agave (alpha, beta or stable) before the bell settles YES.",
      truth: { kind: "gh_release", repo: "anza-xyz/agave" },
    },
    {
      key: "dev-anchor", cat: "DEV", end: dec5, bps: 4000,
      q: "Anchor tags a new release by Dec 5?",
      blurb: "Anchor is the framework most Solana programs are written in. Will solana-foundation/anchor publish a new release before the hackathon deadline?",
      truth: { kind: "gh_release", repo: "solana-foundation/anchor" },
    },
    {
      key: "dev-pmamm-stars", cat: "DEV", end: dec5, bps: 2500,
      q: "pm-AMM repo hits 25 GitHub stars by Dec 5?",
      blurb: "The engine under every HUNCH market sits at 5 stars. Will hackathon builders push sparkfun-labs/pm-amm to 25 by deadline day?",
      truth: { kind: "gh_stars", repo: "sparkfun-labs/pm-amm", threshold: 25 },
    },
    {
      key: "meta-subs", cat: "META", end: at("2026-12-06T12:00:00Z"), bps: 5000,
      q: "This hackathon gets 150+ project submissions?",
      blurb: "762 builders registered for Perps and Prediction Markets. How many actually ship? Settles off the official counter the day after the deadline.",
      truth: { kind: "hack_count", field: "submissions", threshold: 150 },
    },
    {
      key: "meta-reg", cat: "META", end: dec5, bps: 4500,
      q: "Hackathon registrations pass 1,500 by Dec 5?",
      blurb: "Registrations are at 762 with two weeks to go. Does the crowd double before the deadline?",
      truth: { kind: "hack_count", field: "registered", threshold: 1500 },
    },
  ];
}

async function main() {
  const only = process.argv[2];
  const { conn, kp, client } = builderClient();
  const data = readMarkets();
  data.builder = kp.publicKey.toBase58();

  let bal = await balances(conn, kp.publicKey);
  console.log(`builder ${data.builder}  ${bal.sol.toFixed(3)} SOL · ${bal.usdc} mUSDC`);
  if (bal.usdc < LIQ * 3 || bal.sol < 0.1) {
    const f = await faucet(conn, kp.publicKey);
    console.log(f.ok ? `faucet +${f.amount} mUSDC +${f.sol} SOL` : `faucet: ${f.error}`);
    bal = await balances(conn, kp.publicKey);
  }

  let specs;
  if (only === "quick") {
    // a 5-minute PULSE round: handy for demos and for testing settle + claim end to end
    const tps = await tpsNow(5);
    const line = Math.round(tps / 10) * 10;
    specs = [{
      key: `pulse-quick-${Date.now()}`, cat: "PULSE", dur: 300, bps: 5000,
      q: `Speed round: mainnet TPS beats ${line.toLocaleString()} for 5 min?`,
      blurb: `Five-minute round. Mainnet is doing about ${Math.round(tps).toLocaleString()} real transactions a second. Will the next 5 minutes average more than ${line.toLocaleString()}?`,
      truth: { kind: "tps_window", threshold: line },
    }];
  } else specs = only === "pulse" ? await pulseSpecs() : [...(await pulseSpecs()), ...boardSpecs()];
  for (const s of specs) {
    const live = data.markets.find((m) => m.key === s.key && !m.resolved && m.endTs > nowS());
    if (live) { console.log(`skip  ${s.key} (live #${live.id})`); continue; }
    bal = await balances(conn, kp.publicKey);
    if (bal.sol < 0.05 || bal.usdc < LIQ) { console.log(`stop: low funds (${bal.sol.toFixed(3)} SOL, ${bal.usdc} mUSDC)`); break; }
    const durationSecs = s.dur || s.end - nowS();
    const name = Buffer.byteLength(s.q) > 64 ? s.q.slice(0, 60) + "…" : s.q;
    try {
      const r = await client.send.createMarket({ name, durationSecs, initialPriceBps: s.bps, depositUsdc: LIQ });
      const m = await client.fetchMarket(new PublicKey(r.marketPda));
      data.markets.push({
        key: s.key, id: r.marketId, pda: r.marketPda, cat: s.cat, q: s.q, blurb: s.blurb, truth: s.truth,
        startTs: m.startTs.toNumber(), endTs: m.endTs.toNumber(), createdSig: r.signature, resolved: false,
      });
      writeMarkets(data);
      console.log(`made  ${s.key} #${r.marketId} ${r.marketPda}`);
    } catch (e) {
      console.log(`fail  ${s.key}: ${e.message?.split("\n")[0]}`);
    }
  }
  writeMarkets(data);
  bal = await balances(conn, kp.publicKey);
  console.log(`done. ${data.markets.length} markets on file · builder left ${bal.sol.toFixed(3)} SOL · ${bal.usdc} mUSDC`);
}

const store = require("../server/store.cjs");
store.load().then(main).then(store.flush).catch((e) => { console.error(e); process.exit(1); });
