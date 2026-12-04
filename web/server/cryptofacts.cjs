// Free, live numbers for crypto price markets ("reach $X", "dip to $X", "above $X on <day>"), from Coinbase's public feed.
// The key stat is how often a move that big actually happened within that much time over the last ~300 days.
const CB = "https://api.exchange.coinbase.com/products";
const COINS = [
  [/\b(bitcoin|btc)\b/i, "BTC", "Bitcoin"], [/\b(ethereum|eth|ether)\b/i, "ETH", "Ethereum"], [/\b(solana|sol)\b/i, "SOL", "Solana"],
  [/\b(xrp|ripple)\b/i, "XRP", "XRP"], [/\b(dogecoin|doge)\b/i, "DOGE", "Dogecoin"], [/\b(cardano|ada)\b/i, "ADA", "Cardano"],
  [/\b(avalanche|avax)\b/i, "AVAX", "Avalanche"], [/\b(chainlink|link)\b/i, "LINK", "Chainlink"], [/\b(litecoin|ltc)\b/i, "LTC", "Litecoin"],
  [/\b(sui)\b/i, "SUI", "Sui"], [/\b(shiba|shib)\b/i, "SHIB", "Shiba Inu"], [/\b(pepe)\b/i, "PEPE", "Pepe"],
];

const cache = new Map();
async function getJson(url, ttl) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const r = await fetch(url, { headers: { "user-agent": "hunch-app" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`coinbase ${r.status}`);
  const data = await r.json();
  cache.set(url, { at: Date.now(), data });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return data;
}

/** What the question asks: coin, target price and whether it must touch above, touch below, or close above/below on a day. */
function parse(q) {
  const coin = COINS.find(([re]) => re.test(q));
  const num = q.match(/\$\s?([\d,]+(?:\.\d+)?)\s*(k)?/i);
  if (!coin || !num) return null;
  const target = Number(num[1].replace(/,/g, "")) * (num[2] ? 1000 : 1);
  const kind = /\b(dip|fall|drop|below|under|crash)\b/i.test(q) ? (/\bon\b/i.test(q) && /\bbelow\b/i.test(q) ? "closeBelow" : "touchBelow")
    : /\babove\b.*\bon\b/i.test(q) ? "closeAbove" : "touchAbove";
  return { sym: coin[1], name: coin[2], target, kind };
}

const pct = (a, b) => ((a - b) / b) * 100;
const fmt = (n) => (n >= 100 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toPrecision(4)}`);
const days = (n) => `${n} day${n > 1 ? "s" : ""}`;
function story(kind, need, win) {
  const m = Math.abs(need).toFixed(1);
  if (kind === "touchAbove") return `rose ${m}% at some point within ${days(win)}`;
  if (kind === "touchBelow") return `fell ${m}% at some point within ${days(win)}`;
  if (kind === "closeAbove") return need >= 0 ? `was up at least ${m}% ${days(win)} later` : `was down less than ${m}% ${days(win)} later`;
  return need <= 0 ? `was down at least ${m}% ${days(win)} later` : `was up less than ${m}% ${days(win)} later`;
}
const sgn = (x) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}%`;

/** Facts for one crypto market, or null if it isn't a price question we can read. */
async function cryptoFacts({ q, endTs }) {
  const p = parse(q || "");
  if (!p) return null;
  const prod = `${p.sym}-USD`;
  const [tick, daily] = await Promise.all([
    getJson(`${CB}/${prod}/ticker`, 60_000),
    getJson(`${CB}/${prod}/candles?granularity=86400`, 30 * 60_000), // newest first: [time, low, high, open, close, volume]
  ]);
  const now = Number(tick.price);
  const d = [...daily].sort((a, b) => a[0] - b[0]);
  if (!now || d.length < 40) return null;
  const close = (k) => d[d.length - 1 - k]?.[4];
  const daysLeft = Math.max(0, ((endTs || 0) * 1000 - Date.now()) / 86400_000);
  const win = Math.max(1, Math.ceil(daysLeft));
  const need = pct(p.target, now); // % move needed from here
  // how often, over the past year, a move of that size happened within `win` days (by daily highs / lows)
  let hits = 0, tries = 0;
  for (let i = 0; i + win < d.length; i++) {
    const start = d[i][4];
    const span = d.slice(i + 1, i + 1 + win);
    tries++;
    if (p.kind === "touchAbove" && Math.max(...span.map((x) => x[2])) >= start * (1 + need / 100)) hits++;
    else if (p.kind === "touchBelow" && Math.min(...span.map((x) => x[1])) <= start * (1 + need / 100)) hits++;
    else if (p.kind === "closeAbove" && span[span.length - 1][4] > start * (1 + need / 100)) hits++;
    else if (p.kind === "closeBelow" && span[span.length - 1][4] < start * (1 + need / 100)) hits++;
  }
  const last30 = d.slice(-30);
  const rets = d.slice(-31).map((x, i, a) => (i ? Math.log(x[4] / a[i - 1][4]) : 0)).slice(1);
  const vol = Math.sqrt(rets.reduce((s, r) => s + r * r, 0) / rets.length) * 100;
  const what = { touchAbove: `reach ${fmt(p.target)}`, touchBelow: `dip to ${fmt(p.target)}`, closeAbove: `be above ${fmt(p.target)} at the deadline`, closeBelow: `be below ${fmt(p.target)} at the deadline` }[p.kind];
  return {
    coin: p.name, sym: p.sym, kind: p.kind, target: p.target,
    lines: [
      `${p.name} price now: ${fmt(now)}. To win YES it must ${what}: ${p.kind.startsWith("close") && (p.kind === "closeAbove") === need < 0 ? `already there, with ${Math.abs(need).toFixed(1)}% to spare` : `a ${sgn(need)} move from here`}.`,
      `Time left: ${daysLeft < 1 ? `${Math.round(daysLeft * 24)} hours` : `${daysLeft.toFixed(1)} days`}.`,
      `Change: 24h ${sgn(pct(now, close(1)))}, 7d ${sgn(pct(now, close(7)))}, 30d ${sgn(pct(now, close(30)))}.`,
      `30-day range: low ${fmt(Math.min(...last30.map((x) => x[1])))}, high ${fmt(Math.max(...last30.map((x) => x[2])))}.`,
      `Typical daily swing lately: about ${vol.toFixed(1)}%.`,
      tries ? `History: over the last ${d.length} days, ${p.coin || p.name} ${story(p.kind, need, win)} ${Math.round((hits / tries) * 100)}% of the time (${hits} of ${tries} stretches).` : "",
    ].filter(Boolean),
    source: { title: `Coinbase ${prod}`, url: `https://www.coinbase.com/price/${p.name.toLowerCase().replace(/\s+/g, "-")}` },
  };
}

module.exports = { cryptoFacts, parseCrypto: parse };
