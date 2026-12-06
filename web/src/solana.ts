import { Buffer } from "buffer";
(globalThis as any).Buffer ??= Buffer;

import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient } from "@pm-amm/sdk";
import { i80f48ToNumber, priceFromReserves, estimateSwapOutput } from "@pm-amm/sdk/math";
import bs58 from "bs58";

// Our own relay (Helius devnet behind it) first: the free public server often refuses or errors for players.
export const DEVNET_RPC: string = (import.meta as any).env?.VITE_DEVNET_RPC || (typeof location !== "undefined" ? location.origin + "/api/devnet" : "https://api.devnet.solana.com");

/** fetch that waits and tries again when the Solana server says it is busy (429), instead of failing the bet. */
const BUSY = /"code"\s*:\s*(429|-32429|-32029|-32005)\b|rate limit|too many requests/i;
// Backup server (free, no key, slower): used the moment the main one says busy.
const BACKUP_RPC = ["https://api.devnet.solana.com", "https://solana-devnet.api.onfinality.io/public"]; // free public servers, used when our relay is busy or down
export const rpcFetch: typeof fetch = async (input, init) => {
  let wait = 400;
  const urls = [String(input instanceof Request ? input.url : input), ...BACKUP_RPC];
  for (let i = 0; ; i++) {
    const url = urls[i % urls.length];
    try {
      const r = await fetch(url, init);
      if (r.status < 400) {
        const t = r.status === 200 ? await r.clone().text() : "";
        if (!(t.length < 600 && BUSY.test(t))) return r;
      }
      if (i >= 17) return r; // ~45 s of trying across all servers
      if ((i + 1) % urls.length) continue; // try the next server straight away
    } catch (e) { if (i >= 11) throw e; if ((i + 1) % urls.length) continue; }
    await new Promise((ok) => setTimeout(ok, wait + Math.random() * 300));
    wait = Math.min(wait * 2, 4000);
  }
};
export const RPC_CONFIG = { commitment: "confirmed" as const, fetch: rpcFetch, disableRetryOnRateLimit: true }; // rpcFetch does the waiting; two retry loops would multiply requests
export const MAINNET_RPC = "/api/mainnet"; // relayed: mainnet's public RPC blocks browsers
export const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";
const KEY = "hunch-burner-v1";

export const connection = pollConfirm(new Connection(DEVNET_RPC, RPC_CONFIG));

/**
 * Confirm by asking "did it land?" every 1.5 s over plain requests (which have the backup server),
 * instead of web3's live websocket, which only goes to the busy free server and often never answers:
 * that is what made bets fail with "not confirmed in 30 seconds" even when they went through.
 */
export function pollConfirm(conn: Connection): Connection {
  (conn as any).confirmTransaction = async (strategy: any, commitment?: any) => {
    const sig: string = typeof strategy === "string" ? strategy : strategy.signature;
    const want = (typeof commitment === "string" ? commitment : commitment?.commitment) || "confirmed";
    const lastValid: number | undefined = typeof strategy === "object" ? strategy.lastValidBlockHeight : undefined;
    const t0 = Date.now();
    for (let i = 0; ; i++) {
      const st = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: i > 3 }).catch(() => null))?.value?.[0];
      if (st?.err) return { context: { slot: st.slot }, value: { err: st.err } };
      if (st && (st.confirmationStatus === "finalized" || (want !== "finalized" && st.confirmationStatus === "confirmed") || (want === "processed" && st.confirmationStatus))) {
        return { context: { slot: st.slot }, value: { err: null } };
      }
      if (Date.now() - t0 > 90_000) throw new Error(`Bet sent but not confirmed yet. It may still land: check ${sig.slice(0, 12)}… in My bets in a minute.`);
      if (lastValid && i % 5 === 4) {
        const h = await conn.getBlockHeight("confirmed").catch(() => 0);
        if (h > lastValid) throw new Error("This bet expired before it landed (Solana was busy). Nothing was charged. Try again.");
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  };
  return conn;
}
export const readClient = PmAmmClient.readOnly(connection, PROGRAM_ID, USDC_MINT);

export type Cat = "PULSE" | "DEV" | "META" | "WORLD" | "TROLL";
export interface Truth { kind: string; threshold?: number; repo?: string; field?: string; polyId?: string; slug?: string }
export interface WorldItem {
  polyId: string; q: string; event: string; tag: string; sides: [string, string]; price: number;
  endTs: number; image: string | null; vol24: number; slug: string; pda: string | null; sport?: string | null; league?: string | null; kind?: "game" | "future" | null; start?: number; tier?: number;
  mtype?: string | null;
  vs?: { name: string; logo: string | null; alt?: string | null; color: string | null }[]; // both teams of a match, from the server's team list
  pick?: string | null; // 3-way soccer: which outcome this yes/no market is ("Arsenal", "Draw")
}
export interface Receipt { value: string | number; yes: boolean; detail: string; source: string; at: string; sig?: string }
export interface MarketMeta {
  key: string; id: number; pda: string; cat: Cat; q: string; blurb: string; truth: Truth;
  startTs: number; endTs: number; createdSig: string; resolved: boolean; receipt?: Receipt;
  tag?: string; sides?: [string, string]; image?: string | null;
  polyId?: string; // set on a WORLD market whose pool is not open yet (pda === "")
  vol24?: number;
  sport?: string | null;
  league?: string | null;
  kickoff?: number; // unix secs, for match markets
}

/** A WORLD market nobody has bet on yet: shown with Polymarket's crowd odds, pool opens on first bet. */
export function worldAsMarket(w: WorldItem): LiveMarket {
  return {
    key: `world-${w.polyId}`, id: 0, pda: "", cat: "WORLD", q: w.q, blurb: w.event !== w.q ? w.event : "",
    truth: { kind: "polymarket", polyId: w.polyId, slug: w.slug }, startTs: 0, endTs: w.endTs, createdSig: "",
    resolved: false, tag: w.tag, sport: w.sport ?? null, league: w.league ?? null, kickoff: w.kind === "game" ? w.start || 0 : 0, sides: w.sides, image: w.image, polyId: w.polyId, vol24: w.vol24,
    price: w.price, x: 0, y: 0, lEff: 0, onchainResolved: false, winningSide: 0, poolUsdc: 0,
  };
}
export interface WorldPage { items: WorldItem[]; total: number; everything: number; sports: Record<string, number>; leagues?: Record<string, Record<string, number>>; tags?: Record<string, number> }
export async function loadWorld(p: { tag: string; q: string; offset: number; limit?: number; sport?: string; league?: string; games?: boolean; sort?: "end" }): Promise<WorldPage> {
  const qs = new URLSearchParams({ tag: p.tag, q: p.q, offset: String(p.offset), limit: String(p.limit ?? 24), sport: p.sport ?? "", league: p.league ?? "" });
  if (p.games) qs.set("games", "1");
  if (p.sort) qs.set("sort", p.sort);
  const r = await fetch(`/api/world?${qs}`);
  if (!r.ok) return { items: [], total: 0, everything: 0, sports: {} };
  return r.json();
}
export async function openWorldMarket(polyId: string): Promise<MarketMeta> {
  const r = await fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ polyId }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "could not open this market");
  return j.market;
}
export interface LiveMarket extends MarketMeta {
  price: number;        // YES probability 0..1
  x: number; y: number; lEff: number;
  onchainResolved: boolean; winningSide: number; // 1 YES, 2 NO (pm-AMM convention)
  poolUsdc: number;
}

// ---------- burner wallet (devnet only, key lives in localStorage) ----------
export function loadBurner(): Keypair {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return Keypair.fromSecretKey(bs58.decode(saved));
  } catch {}
  const kp = Keypair.generate();
  try { localStorage.setItem(KEY, bs58.encode(kp.secretKey)); } catch {}
  return kp;
}
export function resetBurner(): Keypair {
  try { localStorage.removeItem(KEY); } catch {}
  return loadBurner();
}

function keypairWallet(kp: Keypair) {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([kp]); else tx.partialSign(kp);
    return tx;
  };
  return {
    publicKey: kp.publicKey, payer: kp,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => sign(tx),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs.map(sign),
  };
}
export function signingClient(w: Keypair | { publicKey: PublicKey; signTransaction: unknown; signAllTransactions: unknown }) {
  const wallet = w instanceof Keypair ? keypairWallet(w) : w;
  const provider = new AnchorProvider(connection, wallet as any, { commitment: "confirmed" });
  return PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
}

export async function getBalances(owner: PublicKey) {
  const [lamports, usdc] = await Promise.all([
    connection.getBalance(owner),
    connection.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, owner))
      .then((b) => Number(b.value.uiAmount ?? 0)).catch(() => 0),
  ]);
  return { sol: lamports / LAMPORTS_PER_SOL, usdc };
}

/** mUSDC from the pm-AMM faucet, then fee SOL from the HUNCH gas station if still empty. */
export async function fundWallet(owner: PublicKey): Promise<string | null> {
  let note: string | null = null;
  const before = await getBalances(owner).catch(() => ({ sol: 0, usdc: 0 }));
  if (before.usdc < 5) try {
    const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: owner.toBase58(), role: "player" }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) await connection.confirmTransaction(j.signature, "confirmed");
    else note = j.error ?? `faucet ${r.status}`;
  } catch { note = `faucet unreachable`; }
  const mid = await getBalances(owner).catch(() => before);
  if (mid.sol < 0.004) try {
    const r = await fetch("/api/gas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: owner.toBase58() }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.signature) await connection.confirmTransaction(j.signature, "confirmed");
    else if (!r.ok) note = note ?? j.error ?? `gas ${r.status}`;
  } catch {}
  return note;
}

// ---------- markets ----------
// Reserves on chain are frozen at last_accrual_ts. Price them with L_eff at that time,
// then rescale to L_eff(now): that is the pool the next swap actually trades against
// (accrue shrinks both reserves by the same factor and keeps the price).
export function marketPrice(m: any) {
  const now = Math.floor(Date.now() / 1000);
  const endTs = m.endTs.toNumber();
  const lZero = i80f48ToNumber(m.lZero);
  const lLast = lZero * Math.sqrt(Math.max(endTs - m.lastAccrualTs.toNumber(), 1));
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const x0 = i80f48ToNumber(m.reserveYes), y0 = i80f48ToNumber(m.reserveNo);
  let price = lLast > 0 && (x0 > 0 || y0 > 0) ? priceFromReserves(x0, y0, lLast) : (m.initialPriceBps || 5000) / 10000;
  price = Math.max(0.001, Math.min(0.999, price));
  const k = lLast > 0 ? lEff / lLast : 1;
  return { x: x0 * k, y: y0 * k, lEff, price };
}

export async function loadMarkets(): Promise<{ builder: string | null; markets: LiveMarket[] }> {
  const meta = await fetch(`/api/markets?t=${Date.now()}`).then((r) => (r.ok ? r.json() : { builder: null, markets: [] })).catch(() => ({ builder: null, markets: [] }));
  const list: MarketMeta[] = meta.markets ?? [];
  const accounts = await connection.getMultipleAccountsInfo(list.map((m) => new PublicKey(m.pda)));
  const out: LiveMarket[] = [];
  list.forEach((m, i) => {
    const info = accounts[i];
    if (!info) return;
    const acc: any = readClient.program.coder.accounts.decode("market", info.data);
    const p = marketPrice(acc);
    out.push({
      ...m, ...p,
      onchainResolved: acc.resolved, winningSide: acc.winningSide,
      poolUsdc: 0,
    });
  });
  return { builder: meta.builder, markets: out };
}

export async function positions(owner: PublicKey, markets: LiveMarket[]) {
  const atas = markets.flatMap((m) => {
    const pk = new PublicKey(m.pda);
    return [
      getAssociatedTokenAddressSync(readClient.yesMint(pk), owner),
      getAssociatedTokenAddressSync(readClient.noMint(pk), owner),
    ];
  });
  const infos = await connection.getMultipleParsedAccounts(atas).then((r) => r.value).catch(() => []);
  const res: Record<string, { yes: number; no: number }> = {};
  markets.forEach((m, i) => {
    const amt = (k: number) => Number((infos[k] as any)?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0);
    res[m.pda] = { yes: amt(i * 2), no: amt(i * 2 + 1) };
  });
  return res;
}

/** Quote a buy: tokens out for `usdc` in (fee-aware), new price, payout if right. */
export function quoteBuy(m: LiveMarket, side: "yes" | "no", usdc: number) {
  if (!m.pda && usdc > 0) {
    // pool not open yet: estimate at the opening price (the real quote happens right after it opens)
    const p = side === "yes" ? m.price : 1 - m.price;
    const tokens = (usdc * 0.98) / p;
    return { tokens, priceAfter: p, minOut: 0, avg: usdc / tokens, estimate: true };
  }
  if (!usdc || usdc <= 0 || m.lEff <= 0) return { tokens: 0, priceAfter: side === "yes" ? m.price : 1 - m.price, minOut: 0, avg: 0, estimate: false };
  const raw = usdc * 1e6;
  const { output, priceAfter } = estimateSwapOutput(m.x, m.y, m.lEff, raw * 0.98, side);
  const tokens = output / 1e6;
  return { tokens, priceAfter: side === "yes" ? priceAfter : 1 - priceAfter, minOut: Math.floor(output * 0.97), avg: usdc / Math.max(tokens, 1e-9), estimate: false };
}

export const solscanTx = (sig: string) => `https://solscan.io/tx/${sig}?cluster=devnet`;
export const solscanAcct = (a: string) => `https://solscan.io/account/${a}?cluster=devnet`;

// ---------- live mainnet pulse (read-only) ----------
async function mrpc(method: string, params: unknown[] = []) {
  const r = await fetch(MAINNET_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}
export async function mainnetPulse() {
  const [samples, slot, fees] = await Promise.all([
    mrpc("getRecentPerformanceSamples", [5]),
    mrpc("getSlot", [{ commitment: "finalized" }]),
    mrpc("getRecentPrioritizationFees", []).catch(() => []),
  ]);
  const secs = samples.reduce((a: number, s: any) => a + s.samplePeriodSecs, 0);
  const tps = samples.reduce((a: number, s: any) => a + s.numNonVoteTransactions, 0) / secs;
  const sps = samples.reduce((a: number, s: any) => a + s.numSlots, 0) / secs;
  const f = (fees as any[]).map((x) => x.prioritizationFee).sort((a, b) => a - b);
  return { tps, slot: slot as number, slotMs: 1000 / sps, fee: f.length ? f[Math.floor(f.length / 2)] : 0 };
}
