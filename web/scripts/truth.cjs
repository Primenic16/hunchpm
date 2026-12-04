// HUNCH truth sources: every market settles from public data a script can read.
// measure(truth, market) -> { value, yes, detail, source }
const { mainnet, github } = require("./lib.cjs");

const HACK_URL = "https://hackathons.solana.com/hackathons/perps-and-prediction-markets";

async function hackCounts() {
  const html = await (await fetch(HACK_URL, { headers: { "user-agent": "hunch-resolver" } })).text();
  const reg = html.match(/registrationCount\\?":(\d+)/);
  const sub = html.match(/submissionCount\\?":(\d+)/);
  if (!reg || !sub) throw new Error("hackathon counters not found");
  return { registered: Number(reg[1]), submissions: Number(sub[1]) };
}

async function perfSamples(n = 60) {
  return mainnet("getRecentPerformanceSamples", [n]);
}

/** Average non-vote TPS over the last `minutes` minutes of mainnet. */
async function tpsNow(minutes = 5) {
  const s = await perfSamples(minutes);
  const tx = s.reduce((a, x) => a + x.numNonVoteTransactions, 0);
  const secs = s.reduce((a, x) => a + x.samplePeriodSecs, 0);
  return tx / secs;
}

async function slotsPerSec(minutes = 10) {
  const s = await perfSamples(minutes);
  return s.reduce((a, x) => a + x.numSlots, 0) / s.reduce((a, x) => a + x.samplePeriodSecs, 0);
}

async function medianPrioFee() {
  const fees = (await mainnet("getRecentPrioritizationFees", [])).map((f) => f.prioritizationFee).sort((a, b) => a - b);
  return fees.length ? fees[Math.floor(fees.length / 2)] : 0;
}

async function measure(truth, m) {
  const now = new Date().toISOString();
  switch (truth.kind) {
    case "tps_window": {
      // samples are 60 s buckets, newest first; keep the ones inside the market window
      const s = await perfSamples(Math.min(720, Math.ceil((Date.now() / 1000 - m.startTs) / 60) + 2));
      // newest sample ends ~now; walk back in time
      let t = Date.now() / 1000, tx = 0, secs = 0;
      for (const x of s) {
        const start = t - x.samplePeriodSecs;
        if (start >= m.startTs - 30 && t <= m.endTs + 30) { tx += x.numNonVoteTransactions; secs += x.samplePeriodSecs; }
        t = start;
      }
      const value = secs ? tx / secs : await tpsNow(5);
      return { value: Math.round(value), yes: value > truth.threshold, detail: `avg non-vote TPS ${Math.round(value)} vs line ${truth.threshold}`, source: "Solana mainnet RPC · getRecentPerformanceSamples", at: now };
    }
    case "slot_by": {
      const value = await mainnet("getSlot", [{ commitment: "finalized" }]);
      return { value, yes: value >= truth.threshold, detail: `mainnet slot ${value.toLocaleString()} vs target ${truth.threshold.toLocaleString()}`, source: "Solana mainnet RPC · getSlot", at: now };
    }
    case "prio_fee": {
      const value = await medianPrioFee();
      return { value, yes: value > truth.threshold, detail: `median priority fee ${value} µL/CU vs line ${truth.threshold}`, source: "Solana mainnet RPC · getRecentPrioritizationFees", at: now };
    }
    case "gh_release": {
      const rel = await github(`repos/${truth.repo}/releases?per_page=10`);
      const hit = rel.find((r) => Date.parse(r.published_at) / 1000 > m.startTs && Date.parse(r.published_at) / 1000 <= m.endTs);
      return { value: hit ? hit.tag_name : "none", yes: !!hit, detail: hit ? `${truth.repo} shipped ${hit.tag_name}` : `no new ${truth.repo} release`, source: `GitHub · ${truth.repo}/releases`, at: now };
    }
    case "gh_stars": {
      const value = (await github(`repos/${truth.repo}`)).stargazers_count;
      return { value, yes: value >= truth.threshold, detail: `${truth.repo} has ${value} stars vs target ${truth.threshold}`, source: `GitHub · ${truth.repo}`, at: now };
    }
    case "hack_count": {
      const c = await hackCounts();
      const value = c[truth.field];
      return { value, yes: value >= truth.threshold, detail: `${value} ${truth.field} vs target ${truth.threshold}`, source: "hackathons.solana.com · Perps and Prediction Markets", at: now };
    }
    case "sol_halt": {
      // YES if Solana mainnet stopped making blocks for 10+ minutes inside the market window.
      // The referee checks every minute and writes what it saw to m.watch; the last 12 h of
      // performance samples (60 s each) cover any time the referee was off.
      if (m.watch?.haltAt) return { value: "halt", yes: true, detail: m.watch.haltDetail, source: "Solana mainnet RPC · getBlockTime / getRecentPerformanceSamples", at: now };
      const s = await perfSamples(720);
      let run = 0, worst = 0, t = Date.now() / 1000;
      for (const x of s) { // newest first
        const inside = t >= m.startTs && t - x.samplePeriodSecs <= m.endTs;
        if (inside && x.numSlots < 10) { run += x.samplePeriodSecs; worst = Math.max(worst, run); } else run = 0;
        t -= x.samplePeriodSecs;
      }
      const yes = worst >= 600;
      return { value: yes ? "halt" : "up", yes, detail: yes ? `mainnet made almost no blocks for ${Math.round(worst / 60)} min` : "no 10-minute halt seen: Solana stayed up", source: "Solana mainnet RPC · getRecentPerformanceSamples", at: now };
    }
    case "polymarket": {
      // settle only once Polymarket's own result is final (one side priced 1, the other 0)
      // the closed=true listing carries the final result first; the single-market endpoint lags behind
      const r = await fetch(`https://gamma-api.polymarket.com/markets?id=${encodeURIComponent(truth.polyId)}&closed=true`);
      if (!r.ok) throw new Error(`polymarket ${r.status}`);
      const pm = (await r.json())[0];
      if (!pm) throw new Error("waiting for Polymarket's final result");
      const p = JSON.parse(pm.outcomePrices || "[]").map(Number);
      const sides = JSON.parse(pm.outcomes || "[]");
      const final = pm.closed && ((p[0] === 1 && p[1] === 0) || (p[0] === 0 && p[1] === 1));
      if (!final) throw new Error("waiting for Polymarket's final result");
      const yes = p[0] === 1;
      return { value: yes ? sides[0] : sides[1], yes, detail: `${yes ? sides[0] : sides[1]} won (final result on Polymarket)`, source: `Polymarket · ${truth.slug || truth.polyId}`, at: now };
    }
    default:
      throw new Error(`unknown truth kind ${truth.kind}`);
  }
}

/** Every referee pass: is mainnet producing blocks right now? Returns minutes since the newest finalized block. */
async function chainStallMins() {
  const slot = await mainnet("getSlot", [{ commitment: "finalized" }]);
  const bt = await mainnet("getBlockTime", [slot]);
  return (Date.now() / 1000 - bt) / 60;
}

module.exports = { chainStallMins, measure, tpsNow, slotsPerSec, medianPrioFee, hackCounts };
