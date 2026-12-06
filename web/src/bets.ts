// Bet history for the portfolio and share slips. Kept in this browser, per wallet.
// (On-chain balances stay the source of truth for what you hold; this remembers the story of each bet.)
export interface BetRecord {
  id: string;            // tx signature
  wallet: string;
  pda: string;
  q: string;
  cat: string;
  tag?: string;
  sport?: string | null;
  side: "yes" | "no";
  sideLabel: string;
  stake: number;         // mUSDC in
  tickets: number;       // outcome tokens received
  odds: number;          // price paid for the side, 0..1
  endTs: number;
  at: number;            // ms
  cashedOut?: boolean;
  hunch?: number;        // the player's own chance for their side (Hunch Check), 0..1
}

const key = (wallet: string) => `hunch-bets-v1:${wallet}`;

export function loadBets(wallet: string): BetRecord[] {
  try { return JSON.parse(localStorage.getItem(key(wallet)) || "[]"); } catch { return []; }
}
export function saveBet(b: BetRecord) {
  const all = loadBets(b.wallet).filter((x) => x.id !== b.id);
  all.unshift(b);
  try { localStorage.setItem(key(b.wallet), JSON.stringify(all.slice(0, 300))); } catch {}
}
export function markCashedOut(wallet: string, pda: string) {
  const all = loadBets(wallet).map((b) => (b.pda === pda ? { ...b, cashedOut: true } : b));
  try { localStorage.setItem(key(wallet), JSON.stringify(all)); } catch {}
}
export function loadHandle(): string {
  try { return localStorage.getItem("hunch-handle") || ""; } catch { return ""; }
}
export function saveHandle(h: string) {
  try { localStorage.setItem("hunch-handle", h); } catch {}
}
