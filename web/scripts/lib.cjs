// Shared helpers for HUNCH builder scripts (devnet only).
// CommonJS on purpose: @anchor-lang/core is CJS (see pm-AMM HACKATHON.md gotchas).
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");

// RPC_URL must be a devnet endpoint; a Helius mainnet URL pasted here is switched to the same key on devnet,
// and any other mainnet URL is ignored, so test trades can never go to mainnet
const devnetUrl = (u) => {
  if (!u) return "https://api.devnet.solana.com";
  const h = u.match(/^https?:\/\/([^/?]+)/)?.[1] || "";
  if (h.endsWith("helius-rpc.com") && h !== "devnet.helius-rpc.com") return u.replace(h, "devnet.helius-rpc.com"); // any Helius mainnet/beta URL -> same key on devnet
  return /mainnet/i.test(u) ? "https://api.devnet.solana.com" : u;
};
const DEVNET_RPC = devnetUrl(process.env.RPC_URL);
const MAINNET_RPC = process.env.MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com"; // read-only truth source
const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"); // devnet mUSDC

const KEY_FILE = path.join(__dirname, "..", ".keys", "builder.json");

function loadBuilder() {
  if (process.env.BUILDER_KEY) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.BUILDER_KEY))); // on Vercel
  if (fs.existsSync(KEY_FILE)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(KEY_FILE, "utf8"))));
  }
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  const kp = Keypair.generate();
  fs.writeFileSync(KEY_FILE, JSON.stringify(Array.from(kp.secretKey)));
  console.log(`created builder wallet ${kp.publicKey.toBase58()} (devnet only)`);
  return kp;
}

async function balances(conn, owner) {
  const sol = (await conn.getBalance(owner)) / LAMPORTS_PER_SOL;
  let usdc = 0;
  try {
    usdc = Number((await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, owner))).value.uiAmount);
  } catch {}
  return { sol, usdc };
}

async function faucet(conn, owner) {
  const res = await fetch(FAUCET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: owner.toBase58() }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body.error || `faucet ${res.status}` };
  await conn.confirmTransaction(body.signature, "confirmed");
  return { ok: true, ...body };
}

// fetch that waits and tries again when the Solana server says it is busy (429) instead of failing
const BUSY = /"code"\s*:\s*(429|-32429|-32029|-32005)\b|rate limit|too many requests/i;
const BACKUP_RPC = (process.env.BACKUP_RPC_URL || "https://solana-devnet.api.onfinality.io/public,https://solana-devnet.g.alchemy.com/v2/demo").split(",").filter(Boolean); // free, slower: used when the main one is busy
async function rpcFetch(input, init) {
  let wait = 400;
  const urls = [String(input?.url || input), ...BACKUP_RPC];
  for (let i = 0; ; i++) {
    const url = urls[i % urls.length];
    try {
      const r = await fetch(url, init);
      if (r.status !== 429 && r.status !== 503) {
        const t = r.status === 200 ? await r.clone().text() : "";
        if (!(t.length < 600 && BUSY.test(t))) return r;
      }
      if (i >= 17) return r; // ~45 s of trying across all servers
      if ((i + 1) % urls.length) continue; // try the next server straight away
    } catch (e) { if (i >= 11) throw e; if ((i + 1) % urls.length) continue; }
    await new Promise((ok) => setTimeout(ok, wait + Math.random() * 300));
    wait = Math.min(wait * 2, 4000);
  }
}
// confirm by polling over plain requests (they have the backup server) instead of the websocket, which only
// goes to the busy free server and often never answers ("not confirmed in 30 seconds" even when it landed)
function pollConfirm(conn) {
  conn.confirmTransaction = async (strategy, commitment) => {
    const sig = typeof strategy === "string" ? strategy : strategy.signature;
    const want = (typeof commitment === "string" ? commitment : commitment?.commitment) || "confirmed";
    const lastValid = typeof strategy === "object" ? strategy.lastValidBlockHeight : undefined;
    const t0 = Date.now();
    for (let i = 0; ; i++) {
      const st = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: i > 3 }).catch(() => null))?.value?.[0];
      if (st?.err) return { context: { slot: st.slot }, value: { err: st.err } };
      if (st && (st.confirmationStatus === "finalized" || (want !== "finalized" && st.confirmationStatus === "confirmed") || (want === "processed" && st.confirmationStatus))) return { context: { slot: st.slot }, value: { err: null } };
      if (Date.now() - t0 > 90_000) throw new Error(`not confirmed after 90 s: ${sig}`);
      if (lastValid && i % 5 === 4) { const h = await conn.getBlockHeight("confirmed").catch(() => 0); if (h > lastValid) throw new Error(`expired before landing: ${sig}`); }
      await new Promise((r) => setTimeout(r, 1500));
    }
  };
  return conn;
}
const devnetConn = () => pollConfirm(new Connection(DEVNET_RPC, { commitment: "confirmed", fetch: rpcFetch, disableRetryOnRateLimit: true })); // one retry loop only

function builderClient() {
  const conn = devnetConn();
  const kp = loadBuilder();
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  return { conn, kp, client: PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT) };
}

const store = require("../server/store.cjs");
const readMarkets = () => store.get("markets");
const writeMarkets = (data) => store.set("markets", data);

async function rpc(url, method, params = []) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const j = await res.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}
const mainnet = (method, params) => rpc(MAINNET_RPC, method, params);

async function github(pathname) {
  const res = await fetch(`https://api.github.com/${pathname}`, { headers: { "user-agent": "hunch-resolver" } });
  if (!res.ok) throw new Error(`github ${pathname}: ${res.status}`);
  return res.json();
}

module.exports = {
  PROGRAM_ID, USDC_MINT, DEVNET_RPC, MAINNET_RPC, devnetConn, rpcFetch,
  loadBuilder, balances, faucet, builderClient, readMarkets, writeMarkets, mainnet, github,
};
