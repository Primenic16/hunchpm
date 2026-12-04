// Connect X: OAuth 2.0 (PKCE) sign-in that links one X account to one wallet.
// The wallet first signs a message (proves it owns the wallet), then X proves who owns the account.
// Needs X_CLIENT_ID + X_CLIENT_SECRET (an X developer app) in web/.env.local, and X_CALLBACK_URL registered in that app.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bs58 = require("bs58").default || require("bs58");
const { ed25519 } = require("@noble/curves/ed25519");
const { PublicKey } = require("@solana/web3.js");

const store = require("./store.cjs");
const read = () => store.get("players");
const write = (d) => store.set("players", d);

function env(name) {
  if (process.env[name]) return process.env[name];
  try {
    const txt = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    const m = txt.match(new RegExp(`^\\s*${name}\\s*=\\s*"?([^"\\r\\n]+)"?`, "m"));
    return m ? m[1].trim() : null;
  } catch { return null; }
}
const config = () => ({
  id: env("X_CLIENT_ID"), secret: env("X_CLIENT_SECRET"),
  callback: env("X_CALLBACK_URL") || "http://localhost:5173/api/x/callback",
  site: env("SITE_URL") || "http://localhost:5173",
});

/** The exact text the wallet signs. The browser builds the same string. */
const linkMessage = (wallet, ts) => `HUNCH: link my X account to this wallet\nwallet: ${wallet}\ntime: ${ts}`;

// state -> { wallet, verifier, at }, kept in the store so any server instance can finish the sign-in
const pending = {
  get: (k) => store.get("xpending")[k],
  set: (k, v) => { const all = store.get("xpending"); all[k] = v; for (const [s, x] of Object.entries(all)) if (Date.now() - x.at > 15 * 60_000) delete all[s]; store.set("xpending", all); },
  delete: (k) => { const all = store.get("xpending"); delete all[k]; store.set("xpending", all); },
};

// POST /api/x/start { wallet, ts, sig } -> { url }
async function start(body) {
  const c = config();
  if (!c.id) return { status: 503, body: { error: "X sign-in isn't switched on yet (the X app keys are missing on the server)." } };
  const wallet = String(body?.wallet || ""), ts = Number(body?.ts), sig = String(body?.sig || "");
  let pk;
  try { pk = new PublicKey(wallet); } catch { return { status: 400, body: { error: "bad wallet" } }; }
  if (!(Math.abs(Date.now() - ts) < 5 * 60_000)) return { status: 400, body: { error: "Signature expired, try again" } };
  let ok = false;
  try { ok = ed25519.verify(bs58.decode(sig), new TextEncoder().encode(linkMessage(wallet, ts)), pk.toBytes()); } catch {}
  if (!ok) return { status: 400, body: { error: "Wallet signature didn't check out" } };

  const state = crypto.randomBytes(16).toString("hex");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  pending.set(state, { wallet, verifier, at: Date.now() });
  const q = new URLSearchParams({
    response_type: "code", client_id: c.id, redirect_uri: c.callback, scope: "users.read tweet.read",
    state, code_challenge: challenge, code_challenge_method: "S256",
  });
  return { status: 200, body: { url: `https://x.com/i/oauth2/authorize?${q}` } };
}

// GET /api/x/callback?code&state -> redirect back to the site
async function callback(q) {
  const c = config();
  const back = (status, extra = "") => ({ location: `${c.site}/?x=${status}${extra}` });
  if (q.error) return back("cancelled");
  const p = pending.get(String(q.state || ""));
  if (!p || !q.code) return back("error", "&why=expired");
  pending.delete(String(q.state));
  try {
    const tokenRes = await fetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(c.secret ? { authorization: `Basic ${Buffer.from(`${c.id}:${c.secret}`).toString("base64")}` } : {}),
      },
      body: new URLSearchParams({ grant_type: "authorization_code", code: String(q.code), redirect_uri: c.callback, code_verifier: p.verifier, client_id: c.id }),
    });
    const tok = await tokenRes.json();
    if (!tokenRes.ok || !tok.access_token) throw new Error(tok.error_description || tok.error || `token ${tokenRes.status}`);
    const meRes = await fetch("https://api.x.com/2/users/me?user.fields=created_at,public_metrics,profile_image_url", { headers: { authorization: `Bearer ${tok.access_token}` } });
    const me = (await meRes.json()).data;
    if (!me?.id) throw new Error("couldn't read your X profile");

    const data = read();
    const taken = Object.entries(data.players).find(([w, x]) => x.x?.id === me.id && w !== p.wallet);
    if (taken) return back("taken", `&handle=${encodeURIComponent(me.username)}`);
    const pl = data.players[p.wallet] || (data.players[p.wallet] = { handle: "", baseline: null, volume: 0, trades: 0, sigs: [], joined: Date.now(), lastClaim: 0, claimed: 0 });
    pl.x = {
      id: me.id, username: me.username, name: me.name, avatar: me.profile_image_url || null,
      created: me.created_at || null, followers: me.public_metrics?.followers_count ?? null, linkedAt: Date.now(),
    };
    pl.handle = me.username; // verified handle wins over anything typed
    write(data);
    return back("linked", `&handle=${encodeURIComponent(me.username)}`);
  } catch (e) {
    return back("error", `&why=${encodeURIComponent(String(e.message || e).slice(0, 80))}`);
  }
}

// GET /api/x/me?wallet -> linked account (if any)
async function xme(q) {
  const pl = read().players[String(q?.wallet || "")];
  return { status: 200, body: { enabled: !!config().id, x: pl?.x ? { username: pl.x.username, name: pl.x.name, avatar: pl.x.avatar } : null } };
}

// POST /api/x/unlink { wallet, ts, sig }
async function unlink(body) {
  const wallet = String(body?.wallet || ""), ts = Number(body?.ts), sig = String(body?.sig || "");
  let ok = false;
  try { ok = Math.abs(Date.now() - ts) < 5 * 60_000 && ed25519.verify(bs58.decode(sig), new TextEncoder().encode(linkMessage(wallet, ts)), new PublicKey(wallet).toBytes()); } catch {}
  if (!ok) return { status: 400, body: { error: "Wallet signature didn't check out" } };
  const data = read();
  if (data.players[wallet]) { delete data.players[wallet].x; write(data); }
  return { status: 200, body: { ok: true } };
}

module.exports = { start, callback, xme, unlink, linkMessage };
