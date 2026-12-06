// Every /api/* request on Vercel is rewritten here (vercel.json) and goes through the same router as the dev server.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const router = require("./_server.cjs");

// a failed background fetch must log, not kill the whole function
process.on("unhandledRejection", (e) => console.log("unhandledRejection:", e?.stack || e));
process.on("uncaughtException", (e) => console.log("uncaughtException:", e?.stack || e));

export const config = { maxDuration: 60 };

const CACHE = { "/api/mainnet": 30, "/api/devnet": 30, "/api/gas": 60, "/api/markets": 20, "/api/world": 300, "/api/nba": 30,
  "/api/lineups": 300, "/api/lineup": 300, "/api/boards": 3600, "/api/hunchboard": 60, "/api/house": 60, "/api/stats": 60,
  "/api/feed": 20, "/api/leaderboard": 3600, "/api/challenges": 30, "/api/combos": 30 };

export default async function handler(req, res) {
  const u = new URL(req.url ?? "", "http://x");
  const p = u.searchParams.get("__path");
  if (p) { u.searchParams.delete("__path"); req.url = p + (u.search || ""); }
  // public read-only GETs are cached at Vercel's edge so polling clients don't each run the function
  const path = (req.url || "").split("?")[0];
  if (req.method === "GET" && CACHE[path]) res.setHeader("Cache-Control", `public, s-maxage=${CACHE[path]}, stale-while-revalidate=600`);
  try {
    if (!(await router.handle(req, res))) { res.statusCode = 404; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ error: "no such route" })); }
  } catch (e) {
    console.log("handler crash:", e?.stack || e);
    if (!res.headersSent) { res.statusCode = 500; res.setHeader("content-type", "application/json"); }
    res.end(JSON.stringify({ error: String(e?.message || e) }));
  }
}
