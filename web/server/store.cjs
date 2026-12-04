// Where HUNCH keeps its records (players, combos, markets, X sign-in state).
// Local with no Redis keys: plain JSON files in web/data (same as before).
// With Upstash Redis keys (KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL/_TOKEN):
//   every request calls load() first, handlers read/write a copy in memory, and each write is saved to Redis
//   straight away; flush() waits for those saves. The Vercel site and the referee on the PC share the same Redis.
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "..", "data");
const DEFAULTS = { players: { players: {} }, combos: { combos: [] }, markets: { builder: null, markets: [] }, xpending: {}, feed: { items: [] }, challenges: { list: [] } };
const PREFIX = "hunch:";

function env(name) {
  if (process.env[name]) return process.env[name];
  try {
    const txt = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    const m = txt.match(new RegExp(`^\\s*${name}\\s*=\\s*"?([^"\\r\\n]+)"?`, "m"));
    return m ? m[1].trim() : null;
  } catch { return null; }
}
const redisUrl = () => env("KV_REST_API_URL") || env("UPSTASH_REDIS_REST_URL");
const redisToken = () => env("KV_REST_API_TOKEN") || env("UPSTASH_REDIS_REST_TOKEN");
const remote = () => !process.env.HUNCH_LOCAL_STORE && !!(redisUrl() && redisToken()); // HUNCH_LOCAL_STORE=1 forces the JSON files (tests)

const clone = (v) => JSON.parse(JSON.stringify(v));
const cache = {};
const unsaved = new Set(); // written here but not yet confirmed in Redis: a reload must not overwrite these
let saving = Promise.resolve();

async function redis(args) {
  const r = await fetch(redisUrl(), { method: "POST", headers: { authorization: `Bearer ${redisToken()}` }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`store: ${j.error || r.status}`);
  return j.result;
}

/** Pull the latest records from Redis. No-op with local files. */
async function load() {
  if (!remote()) return;
  const names = Object.keys(DEFAULTS);
  const vals = await redis(["MGET", ...names.map((n) => PREFIX + n)]);
  names.forEach((n, i) => {
    if (unsaved.has(n)) return;
    cache[n] = vals?.[i] ? JSON.parse(vals[i]) : clone(DEFAULTS[n]);
  });
}

/** A private copy of one record set. Change it, then hand it to set(). */
function get(name) {
  if (!remote()) {
    try { return JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), "utf8")); } catch { return clone(DEFAULTS[name]); }
  }
  if (!(name in cache)) throw new Error(`store: "${name}" read before load()`);
  return clone(cache[name]);
}

function set(name, value) {
  if (!remote()) {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(value, null, 2));
    return;
  }
  cache[name] = clone(value);
  unsaved.add(name);
  const body = JSON.stringify(value);
  saving = saving.then(() => redis(["SET", PREFIX + name, body])).then(() => { if (cache[name] && JSON.stringify(cache[name]) === body) unsaved.delete(name); });
  saving = saving.catch((e) => { console.log(e.message); });
}

/** Wait until every write has reached Redis. */
const flush = () => saving;

/** Copy the local JSON files up to Redis (one-time move). */
async function uploadLocal() {
  for (const n of Object.keys(DEFAULTS)) {
    let v;
    try { v = JSON.parse(fs.readFileSync(path.join(DATA, `${n}.json`), "utf8")); } catch { continue; }
    await redis(["SET", PREFIX + n, JSON.stringify(v)]);
    console.log(`uploaded ${n}`);
  }
}

/** Small shared cache entries with an expiry (e.g. AI briefs), so every server copy reuses one answer. No-op without Redis. */
async function cacheGet(key) {
  if (!remote()) return null;
  try { const v = await redis(["GET", PREFIX + "c:" + key]); return v ? JSON.parse(v) : null; } catch { return null; }
}
async function cachePut(key, value, ttlSec) {
  if (!remote()) return;
  try { await redis(["SET", PREFIX + "c:" + key, JSON.stringify(value), "EX", String(Math.max(60, Math.round(ttlSec)))]); } catch {}
}

module.exports = { load, get, set, flush, remote, uploadLocal, env, cacheGet, cachePut };
