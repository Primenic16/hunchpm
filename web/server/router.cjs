// One route table for both the Vite dev server and the Vercel function (api/[...route].js).
const store = require("./store.cjs");
const api = require("./api.cjs");
const combo = require("./combo.cjs");
const research = require("./research.cjs");
const players = require("./players.cjs");
const xauth = require("./xauth.cjs");
const social = require("./social.cjs");
const boards = require("./boards.cjs");
const house = require("./rebalance.cjs");
const crypto = require("crypto");

const ROUTES = {
  "/api/mainnet": [api.mainnet, "POST"],
  "/api/devnet": [api.devnet, "POST"],
  "/api/gas": [api.gas, "POST"],
  "/api/open": [api.open, "POST"],
  "/api/world": [api.world, "GET"],
  "/api/markets": [api.markets, "GET"],
  "/api/nba": [api.nba, "GET"],
  "/api/lineup": [api.lineup, "GET"],
  "/api/combo/quote": [combo.quote, "POST"],
  "/api/combo/place": [combo.place, "POST"],
  "/api/combos": [combo.list, "GET"],
  "/api/research": [research.research, "POST"],
  "/api/talk": [research.talk, "POST"],
  "/api/lineups": [research.lineupsRoute, "POST"],
  "/api/claim": [players.claim, "POST"],
  "/api/record": [players.record, "POST"],
  "/api/handle": [players.setHandle, "POST"],
  "/api/leaderboard": [players.leaderboard, "GET"],
  "/api/me": [players.me, "GET"],
  "/api/prefs": [players.savePrefs, "POST"],
  "/api/boost": [players.boost, "POST"],
  "/api/x/start": [xauth.start, "POST"],
  "/api/x/me": [xauth.xme, "GET"],
  "/api/x/unlink": [xauth.unlink, "POST"],
  "/api/feed": [social.feed, "GET"],
  "/api/challenges": [social.challenges, "GET"],
  "/api/challenge": [social.one, "GET"],
  "/api/challenge/create": [social.create, "POST"],
  "/api/challenge/paid": [social.paid, "POST"],
  "/api/boards": [boards.boards, "GET"],
  "/api/stats": [boards.stats, "GET"],
  "/api/hunchboard": [boards.hunchboard, "GET"],
  "/api/house": [house.one, "POST"],
};

/** Node req/res handler. Returns false when the path isn't an API route. */
async function handle(req, res) {
  const url = new URL(req.url ?? "", "http://x");
  const pathname = url.pathname.replace(/\/+$/, "");
  const query = Object.fromEntries(url.searchParams);

  // X sends the browser back here after sign-in: answer with a redirect, not JSON
  if (pathname === "/api/x/callback") {
    await store.load().catch(() => {});
    const out = await xauth.callback(query).catch(() => ({ location: "/?x=error" }));
    await store.flush();
    res.statusCode = 302; res.setHeader("location", out.location); res.end();
    return true;
  }

  // the house spends the builder wallet: only callers holding HOUSE_KEY may trigger it
  if (pathname === "/api/house") {
    const want = store.env ? store.env("HOUSE_KEY") || "" : process.env.HOUSE_KEY || "";
    const got = String(req.headers?.["x-house-key"] || "");
    const ok = want.length >= 32 && got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
    if (!ok) { res.statusCode = 401; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ error: "not allowed" })); return true; }
  }

  const hit = ROUTES[pathname];
  if (!hit) return false;
  const [fn, method] = hit;
  res.setHeader("content-type", "application/json");
  if (req.method !== method) { res.statusCode = 405; res.end(JSON.stringify({ error: `${method} only` })); return true; }
  try {
    let input = query;
    if (method !== "GET") {
      if (req.body !== undefined && req.body !== null && typeof req.body === "object") input = req.body; // Vercel already parsed it
      else {
        let raw = typeof req.body === "string" ? req.body : "";
        if (!raw) for await (const c of req) raw += c;
        input = raw ? JSON.parse(raw) : {};
      }
    }
    await store.load();
    const out = await fn(input);
    await store.flush();
    res.statusCode = out.status; res.end(JSON.stringify(out.body));
  } catch (e) {
    await store.flush().catch(() => {});
    res.statusCode = 400; res.end(JSON.stringify({ error: String(e?.message ?? e).split("\n")[0] }));
  }
  return true;
}

module.exports = { handle, ROUTES };
