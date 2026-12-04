// Combo (parlay) client: the cart of picks, server quotes, paying the stake to the house, ticket history.
import { PublicKey, Transaction } from "@solana/web3.js";
import type { Signer } from "./wallet";
import { getAssociatedTokenAddressSync, createTransferCheckedInstruction } from "@solana/spl-token";
import { connection, USDC_MINT, type LiveMarket } from "./solana";

export interface ComboLeg {
  key: string;               // one per market
  event: string;             // one pick per game
  polyId: string | null;
  pda: string | null;
  side: "yes" | "no";
  sideLabel: string;
  q: string;
  price: number;             // chance of the picked side when added (display only; the server re-prices)
  sport?: string | null;
}
export interface ComboQuote {
  id: string; mult: number; maxStake: number; maxPayout: number; house: string;
  legs: { key: string; side: "yes" | "no"; price: number; q: string; sideLabel: string }[];
}
export interface ComboTicket {
  id: string; wallet: string; stake: number; mult: number; payout: number; status: "OPEN" | "WON" | "LOST"; at: number; paySig?: string;
  legs: { key: string; side: "yes" | "no"; price: number; q: string; sideLabel: string; result: "won" | "lost" | null }[];
}

export const MAX_LEGS = 6;
export const EDGE = 0.95;

export function legFrom(m: LiveMarket, side: "yes" | "no", sideLabel: string): ComboLeg {
  const polyId = m.polyId || (m.truth?.kind === "polymarket" ? m.truth.polyId ?? null : null);
  return {
    key: polyId ? `p${polyId}` : `m${m.pda}`, event: m.blurb || m.q, polyId, pda: m.pda || null,
    side, sideLabel, q: m.q, price: side === "yes" ? m.price : 1 - m.price, sport: m.sport ?? null,
  };
}

/** Estimated multiplier from the prices shown (the real one comes back from the server quote). */
export const estMult = (legs: ComboLeg[]) => EDGE * legs.reduce((a, l) => a / Math.max(l.price, 0.01), 1);

const CART = "hunch-combo-cart-v1";
export function loadCart(): ComboLeg[] { try { return JSON.parse(localStorage.getItem(CART) || "[]"); } catch { return []; } }
export function saveCart(c: ComboLeg[]) { try { localStorage.setItem(CART, JSON.stringify(c)); } catch {} }

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `error ${r.status}`);
  return j as T;
}

export const quoteCombo = (legs: ComboLeg[]) =>
  post<ComboQuote>("/api/combo/quote", { legs: legs.map(({ polyId, pda, side, sideLabel }) => ({ polyId, pda, side, sideLabel })) });

/** Pay the stake to the house on-chain, then hand the receipt to the server to print the ticket. */
export async function placeCombo(kp: Signer, qt: ComboQuote, stake: number): Promise<ComboTicket> {
  const house = new PublicKey(qt.house);
  const from = getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey);
  const to = getAssociatedTokenAddressSync(USDC_MINT, house);
  const tx = new Transaction().add(createTransferCheckedInstruction(from, USDC_MINT, to, kp.publicKey, Math.round(stake * 1e6), 6));
  tx.feePayer = kp.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  const signed = await kp.signTransaction(tx);
  const sig = await connection.sendRawTransaction(signed.serialize());
  await connection.confirmTransaction(sig, "confirmed");
  return post<ComboTicket>("/api/combo/place", { quoteId: qt.id, wallet: kp.publicKey.toBase58(), stake, sig });
}

export async function loadCombos(wallet: string): Promise<ComboTicket[]> {
  const r = await fetch(`/api/combos?wallet=${encodeURIComponent(wallet)}&t=${Date.now()}`).catch(() => null);
  if (!r?.ok) return [];
  return (await r.json()).combos ?? [];
}
