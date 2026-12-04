// Every /api/* request on Vercel is rewritten here (vercel.json) and goes through the same router as the dev server.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const router = require("./_server.cjs");

// a failed background fetch must log, not kill the whole function
process.on("unhandledRejection", (e) => console.log("unhandledRejection:", e?.stack || e));
process.on("uncaughtException", (e) => console.log("uncaughtException:", e?.stack || e));

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const u = new URL(req.url ?? "", "http://x");
  const p = u.searchParams.get("__path");
  if (p) { u.searchParams.delete("__path"); req.url = p + (u.search || ""); }
  try {
    if (!(await router.handle(req, res))) { res.statusCode = 404; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ error: "no such route" })); }
  } catch (e) {
    console.log("handler crash:", e?.stack || e);
    if (!res.headersSent) { res.statusCode = 500; res.setHeader("content-type", "application/json"); }
    res.end(JSON.stringify({ error: String(e?.message || e) }));
  }
}
