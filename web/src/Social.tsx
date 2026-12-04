import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { sfx } from "./sfx";

// ---------- shared ----------
async function call<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `error ${r.status}`);
  return j as T;
}
const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
const ago = (ms: number) => {
  const s = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
};
const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 2 : 0 })}`;
type Who = { handle: string | null; verified: boolean; avatar: string | null };
function Name({ wallet, who }: { wallet: string; who?: Who | null }) {
  return (
    <span className="who">
      {who?.avatar ? <img src={who.avatar} alt="" width={18} height={18} /> : <span className="who-dot">{(who?.handle || wallet).slice(0, 1).toUpperCase()}</span>}
      {who?.handle ? <>@{who.handle}{who.verified && <span className="tick"> ✓</span>}</> : short(wallet)}
    </span>
  );
}
/** Minimal slice of the pm-AMM client the social screens need (signed by the player's own wallet). */
export interface BetVaultClient { send: { betCommit(v: PublicKey, side: "yes" | "no", amount: number): Promise<string>; claimBet(v: PublicKey): Promise<string>; refundBet(v: PublicKey): Promise<string> } }

// ---------- feed ----------
export interface FeedItem {
  id: string; kind: "bet" | "combo" | "challenge" | "accept"; wallet: string; at: number; usdc: number;
  pda?: string; q?: string; side?: "yes" | "no"; sideLabel?: string; odds?: number | null; mult?: number; payout?: number;
  legs?: { q: string; sideLabel: string }[]; challengeId?: string; vs?: string | null; handle: string | null; verified: boolean; avatar: string | null;
}

export function FeedPanel({ me, onClose, onBet, onChallenge, onOpenChallenge, sideNames }: {
  me: string; onClose: () => void;
  onBet: (pda: string, side: "yes" | "no") => void;
  onChallenge: (pda: string, side: "yes" | "no", to: string) => void;
  onOpenChallenge: (id: string) => void;
  sideNames: (pda: string) => [string, string] | null;
}) {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const load = () => call<{ items: FeedItem[] }>("/api/feed?limit=60").then((j) => setItems(j.items ?? [])).catch(() => setItems([]));
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, []);
  useEscape(onClose);

  return (
    <div className="overlay right" onClick={onClose}>
      <aside className="bag social-panel" onClick={(e) => e.stopPropagation()} aria-label="Live feed">
        <div className="bag-head"><h2>🔥 Live feed</h2><button className="x" aria-label="Close" onClick={onClose}>✕</button></div>
        <p className="soc-help">Every bet on HUNCH, live. Think someone's wrong? Bet the other side, or challenge them 1v1.</p>
        {items === null && <div className="bag-empty">Loading…</div>}
        {items?.length === 0 && <div className="bag-empty">No bets yet. Be the first.</div>}
        <ul className="feed-list">
          {items?.map((x) => {
            const names = x.pda ? sideNames(x.pda) : null;
            const other = x.side === "yes" ? "no" : "yes";
            const otherName = names ? names[other === "yes" ? 0 : 1] : other.toUpperCase();
            const mine = x.wallet === me;
            return (
              <li key={x.id} className={`feed-item ${x.kind}`}>
                <div className="fi-top">
                  <Name wallet={x.wallet} who={x} />
                  <span className="fi-ago">{ago(x.at)}</span>
                </div>
                {x.kind === "combo" ? (
                  <div className="fi-body">
                    <b>🔗 {x.legs?.length}-pick combo · {money(x.usdc)} → {money(x.payout ?? 0)}</b>
                    <ul className="fi-legs">{x.legs?.map((l, i) => <li key={i}><span>{l.sideLabel}</span> {l.q}</li>)}</ul>
                  </div>
                ) : (
                  <div className="fi-body">
                    <b>
                      {x.kind === "challenge" ? "⚔️ challenged " + (x.vs ? `@${x.vs.replace(/^@/, "")}` : "anyone") + ": " : x.kind === "accept" ? `🤝 took ${x.vs ? "@" + x.vs.replace(/^@/, "") : ""}'s challenge: ` : ""}
                      <span className={`fi-side ${x.side}`}>{x.sideLabel || (names ? names[x.side === "yes" ? 0 : 1] : x.side?.toUpperCase())}</span> · {money(x.usdc)}
                      {x.odds ? <small> at {Math.round(x.odds * 100)}%</small> : null}
                    </b>
                    <p>{x.q}</p>
                  </div>
                )}
                {!mine && x.pda && x.kind === "bet" && (
                  <div className="fi-actions">
                    <button className="btn small ghost" onClick={() => onBet(x.pda!, x.side!)}>Same side</button>
                    <button className="btn small pink" onClick={() => onBet(x.pda!, other)}>Bet against · {otherName}</button>
                    <button className="btn small" onClick={() => onChallenge(x.pda!, other, x.handle ? `@${x.handle}` : x.wallet)}>⚔️ 1v1</button>
                  </div>
                )}
                {x.challengeId && <div className="fi-actions"><button className="btn small ghost" onClick={() => onOpenChallenge(x.challengeId!)}>See challenge</button></div>}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}

// ---------- challenges ----------
export interface Challenge {
  id: string; vault: string; by: string; to: string | null; byHandle: string | null; toHandle: string | null; acceptedBy: string | null;
  pda: string; q: string; sides: [string, string] | null; side: "yes" | "no"; stake: number; acceptStake?: number;
  commitEndTs: number; marketEndTs: number; status: "WAITING_CREATOR" | "OPEN" | "ACCEPTED" | "LIVE" | "SETTLED" | "REFUND" | "VOID";
  result?: "yes" | "no"; winner?: string | null; byWho?: Who; toWho?: Who | null; createdAt: number;
}
const STATUS: Record<Challenge["status"], string> = {
  WAITING_CREATOR: "Not paid", OPEN: "Waiting for a taker", ACCEPTED: "Accepted · starts soon", LIVE: "Live", SETTLED: "Settled", REFUND: "Nobody took it · refund", VOID: "Cancelled",
};
const claimedKey = "hunch-challenge-claimed-v1";
const claimed = (): string[] => { try { return JSON.parse(localStorage.getItem(claimedKey) || "[]"); } catch { return []; } };
const markClaimed = (id: string) => { try { localStorage.setItem(claimedKey, JSON.stringify([...claimed(), id])); } catch {} };

export const challengeLink = (id: string) => `${location.origin}/?c=${id}`;
function xIntent(c: Challenge) {
  const names = c.sides ?? ["YES", "NO"];
  const mine = names[c.side === "yes" ? 0 : 1];
  const who = c.toHandle ? `@${c.toHandle} ` : "";
  const text = `${who}i say ${mine} on "${c.q}"\n\n$${c.stake} says i'm right. take the other side if you dare 👇`;
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(challengeLink(c.id))}`;
}

export function ChallengePanel({ me, client, focusId, onClose, toast, onDone }: {
  me: string; client: BetVaultClient; focusId: string | null; onClose: () => void;
  toast: (t: { kind: "good" | "bad"; text: string }) => void; onDone: () => void;
}) {
  const [data, setData] = useState<{ mine: Challenge[]; open: Challenge[] } | null>(null);
  const [focus, setFocus] = useState<Challenge | null>(null);
  const [tab, setTab] = useState<"mine" | "open">("mine");
  const load = () => {
    call<{ mine: Challenge[]; open: Challenge[] }>(`/api/challenges?wallet=${me}`).then(setData).catch(() => setData({ mine: [], open: [] }));
    if (focusId) call<{ challenge: Challenge }>(`/api/challenge?id=${focusId}`).then((j) => setFocus(j.challenge)).catch(() => setFocus(null));
  };
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, [me, focusId]);
  useEscape(onClose);

  const list = tab === "mine" ? data?.mine ?? [] : data?.open ?? [];
  return (
    <div className="overlay right" onClick={onClose}>
      <aside className="bag social-panel" onClick={(e) => e.stopPropagation()} aria-label="Challenges">
        <div className="bag-head"><h2>⚔️ Challenges</h2><button className="x" aria-label="Close" onClick={onClose}>✕</button></div>
        <p className="soc-help">Bet 1v1 against a friend. Open any market or a bet in the feed and tap <b>⚔️ Challenge</b>. Both stakes go into a pm-AMM bet vault on Solana; the winner takes the pot.</p>
        {focus && <ChallengeCard c={focus} me={me} client={client} toast={toast} onChange={() => { load(); onDone(); }} highlight />}
        <div className="lb-tabs soc-tabs">
          <button className={tab === "mine" ? "on" : ""} onClick={() => { sfx.click(); setTab("mine"); }}>Mine {data?.mine.length ? `· ${data.mine.length}` : ""}</button>
          <button className={tab === "open" ? "on" : ""} onClick={() => { sfx.click(); setTab("open"); }}>Open to anyone {data?.open.length ? `· ${data.open.length}` : ""}</button>
        </div>
        {data === null && <div className="bag-empty">Loading…</div>}
        {data && list.length === 0 && <div className="bag-empty">{tab === "mine" ? "No challenges yet. Open a market and hit ⚔️ Challenge." : "No open challenges right now."}</div>}
        <div className="ch-list">
          {list.filter((c) => c.id !== focus?.id).map((c) => <ChallengeCard key={c.id} c={c} me={me} client={client} toast={toast} onChange={() => { load(); onDone(); }} />)}
        </div>
      </aside>
    </div>
  );
}

function ChallengeCard({ c, me, client, toast, onChange, highlight }: { c: Challenge; me: string; client: BetVaultClient; toast: (t: { kind: "good" | "bad"; text: string }) => void; onChange: () => void; highlight?: boolean }) {
  const [busy, setBusy] = useState(false);
  const names = c.sides ?? ["YES", "NO"];
  const bySide = names[c.side === "yes" ? 0 : 1], toSide = names[c.side === "yes" ? 1 : 0];
  const now = Date.now() / 1000;
  const iAmBy = c.by === me, iAmTo = c.to === me || c.acceptedBy === me;
  const canAccept = c.status === "OPEN" && !iAmBy && c.commitEndTs > now && (!c.to || c.to === me);
  const won = c.status === "SETTLED" && c.winner === me && !claimed().includes(c.id);
  const refund = (c.status === "REFUND" || c.status === "VOID") && (iAmBy || iAmTo) && !claimed().includes(c.id);
  const left = Math.max(0, c.commitEndTs - now);

  const act = async (what: "accept" | "claim" | "refund") => {
    setBusy(true); sfx.click();
    try {
      const v = new PublicKey(c.vault);
      if (what === "accept") {
        const sig = await client.send.betCommit(v, c.side === "yes" ? "no" : "yes", c.stake);
        await call("/api/challenge/paid", { id: c.id, wallet: me, sig });
        sfx.levelUp(); toast({ kind: "good", text: `🤝 Challenge accepted: $${c.stake} on ${toSide}` });
      } else if (what === "claim") {
        await client.send.claimBet(v); markClaimed(c.id);
        sfx.coin(); toast({ kind: "good", text: "🏆 Pot claimed!" });
      } else {
        if (c.status === "VOID") await client.send.claimBet(v); else await client.send.refundBet(v);
        markClaimed(c.id); sfx.coin(); toast({ kind: "good", text: "Stake refunded" });
      }
      onChange();
    } catch (e: any) { sfx.error(); toast({ kind: "bad", text: String(e?.message ?? e).split("\n")[0] }); }
    setBusy(false);
  };

  return (
    <div className={`ch-card ${highlight ? "hl" : ""} st-${c.status.toLowerCase()}`}>
      <div className="ch-top"><span className="ch-status">{STATUS[c.status]}{c.status === "OPEN" && left > 0 ? ` · ${Math.ceil(left / 60)} min left` : ""}</span><span className="ch-pot">pot {money(c.stake + (c.acceptStake ?? (c.status === "OPEN" ? c.stake : 0)))}</span></div>
      <p className="ch-q">{c.q}</p>
      <div className="ch-vs">
        <div className={`ch-side ${c.winner === c.by ? "win" : ""}`}><Name wallet={c.by} who={c.byWho} /><b className={`fi-side ${c.side}`}>{bySide}</b><small>{money(c.stake)}</small></div>
        <span className="ch-x">VS</span>
        <div className={`ch-side ${c.winner && c.winner === (c.acceptedBy || c.to) ? "win" : ""}`}>
          {c.acceptedBy || c.to ? <Name wallet={(c.acceptedBy || c.to)!} who={c.toWho} /> : <span className="who">{c.toHandle ? `@${c.toHandle}` : "Anyone"}</span>}
          <b className={`fi-side ${c.side === "yes" ? "no" : "yes"}`}>{toSide}</b><small>{c.acceptStake ? money(c.acceptStake) : c.status === "OPEN" ? `needs ${money(c.stake)}` : "—"}</small>
        </div>
      </div>
      {c.status === "SETTLED" && c.result && <div className="ch-result">Result: <b>{names[c.result === "yes" ? 0 : 1]}</b> · {c.winner === me ? "you won 🏆" : iAmBy || iAmTo ? "you lost" : ""}</div>}
      <div className="fi-actions">
        {canAccept && <button className="btn small pink" disabled={busy} onClick={() => act("accept")}>{busy ? "Signing…" : `Accept · $${c.stake} on ${toSide}`}</button>}
        {won && <button className="btn small" disabled={busy} onClick={() => act("claim")}>{busy ? "Claiming…" : "🏆 Claim the pot"}</button>}
        {refund && <button className="btn small" disabled={busy} onClick={() => act("refund")}>{busy ? "Refunding…" : "Get my stake back"}</button>}
        {iAmBy && c.status === "OPEN" && <a className="btn small ghost" href={xIntent(c)} target="_blank" rel="noreferrer" onClick={() => sfx.click()}>Post on 𝕏</a>}
        <button className="btn small ghost" onClick={() => { navigator.clipboard?.writeText(challengeLink(c.id)); sfx.chip(); toast({ kind: "good", text: "Challenge link copied" }); }}>Copy link</button>
      </div>
    </div>
  );
}

// ---------- create a challenge ----------
export interface ChallengeDraft { pda?: string; polyId?: string; q: string; sides: [string, string] | null; side: "yes" | "no"; to?: string }

export function ChallengeComposer({ draft, me, client, prepare, onClose, toast, onCreated }: {
  draft: ChallengeDraft; me: string; client: BetVaultClient;
  prepare: () => Promise<string>; // makes sure the market has a pool, returns its address
  onClose: () => void; toast: (t: { kind: "good" | "bad"; text: string }) => void; onCreated: (c: Challenge) => void;
}) {
  const [to, setTo] = useState(draft.to ?? "");
  const [side, setSide] = useState(draft.side);
  const [stake, setStake] = useState(5);
  const [mins, setMins] = useState(60);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Challenge | null>(null);
  const names = draft.sides ?? ["YES", "NO"];
  useEscape(onClose);

  const go = async () => {
    setBusy("Setting up the bet vault…"); sfx.click();
    try {
      const pda = await prepare();
      const { challenge } = await call<{ challenge: Challenge }>("/api/challenge/create", { wallet: me, to: to.trim(), pda, side, stake, acceptMins: mins });
      setBusy("Sign to lock your stake…");
      const sig = await client.send.betCommit(new PublicKey(challenge.vault), side, stake);
      const r = await call<{ challenge: Challenge }>("/api/challenge/paid", { id: challenge.id, wallet: me, sig });
      sfx.levelUp(); setDone({ ...r.challenge, sides: draft.sides }); onCreated(r.challenge);
    } catch (e: any) { sfx.error(); toast({ kind: "bad", text: String(e?.message ?? e).split("\n")[0] }); }
    setBusy(null);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal ch-compose" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Challenge">
        <div className="bag-head"><h2>⚔️ Challenge 1v1</h2><button className="x" aria-label="Close" onClick={onClose}>✕</button></div>
        <p className="ch-q">{draft.q}</p>
        {done ? (
          <div className="ch-done">
            <div className="ch-big">Challenge sent ⚔️</div>
            <p>{done.toHandle ? `@${done.toHandle} has` : "Anyone has"} {mins >= 60 ? `${mins / 60}h` : `${mins} min`} to take the other side. Send them the link:</p>
            <div className="fi-actions">
              <a className="btn" href={xIntent(done)} target="_blank" rel="noreferrer" onClick={() => sfx.click()}>Post on 𝕏</a>
              <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(challengeLink(done.id)); sfx.chip(); toast({ kind: "good", text: "Link copied" }); }}>Copy link</button>
              <button className="btn ghost" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <>
            <label className="ch-field">
              <span>Who are you calling out?</span>
              <input placeholder="@handle or wallet · blank = anyone" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <div className="ch-field"><span>Your side</span>
              <div className="ch-sides">
                <button className={`ch-pick yes ${side === "yes" ? "on" : ""}`} onClick={() => { sfx.pick(true); setSide("yes"); }}>{names[0]}</button>
                <button className={`ch-pick no ${side === "no" ? "on" : ""}`} onClick={() => { sfx.pick(false); setSide("no"); }}>{names[1]}</button>
              </div>
            </div>
            <div className="ch-field"><span>Stake (they match it)</span>
              <div className="chips">{[2, 5, 10, 25, 50, 100].map((v) => <button key={v} className={`chip ${stake === v ? "on" : ""}`} onClick={() => { sfx.chip(); setStake(v); }}>${v}</button>)}</div>
            </div>
            <div className="ch-field"><span>They have</span>
              <div className="chips">{[[15, "15 min"], [60, "1 hour"], [360, "6 hours"], [1440, "24 hours"]].map(([v, l]) => <button key={v} className={`chip ${mins === v ? "on" : ""}`} onClick={() => { sfx.chip(); setMins(v as number); }}>{l}</button>)}</div>
            </div>
            <p className="soc-help">Winner takes the pot (${stake * 2}). If nobody takes it in time, you get your ${stake} back. Half the pot becomes a pool other people can trade, and its fees go back into the pot.</p>
            <button className="btn pink huge" disabled={!!busy} onClick={go}>{busy ?? `Send challenge · $${stake} on ${names[side === "yes" ? 0 : 1]}`}</button>
          </>
        )}
      </div>
    </div>
  );
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
}
