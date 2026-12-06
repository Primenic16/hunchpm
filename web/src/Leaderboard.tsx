import { useEffect, useState } from "react";
import { SharpBoard } from "./Hunch";
import { sfx } from "./sfx";
import { loadHandle, saveHandle } from "./bets";
import { solscanAcct } from "./solana";
import type { Signer } from "./wallet";
import { XButton, type XAccount } from "./XConnect";

export interface BoardRow { wallet: string; handle: string | null; verified?: boolean; avatar?: string | null; volume: number; trades: number; profit: number; rank: number; points: number; boost: number; posts: number }
type Tab = "points" | "volume" | "profit";
interface Board { at: number; players: number; points: BoardRow[]; volume: BoardRow[]; profit: BoardRow[]; me: Record<Tab, BoardRow | null> }
/** A category board (NBA, French politics, troll...): ranked by profit on settled bets, or volume. */
interface CatRow { wallet: string; handle: string | null; verified?: boolean; avatar?: string | null; profit: number; volume: number; settled: number; wins: number; rank: number }
interface CatBoard { board: string; label: string; prize: string | null; boards: { key: string; label: string; players: number; prize: boolean }[]; profit: CatRow[]; volume: CatRow[]; me: { profit: CatRow | null; volume: CatRow | null } }
export type BoardNav = { filter: string; sport?: string; league?: string; wtag?: string; search?: string };
const COUNTRY_WORD: Record<string, string> = { FR: "France", US: "Trump", UK: "UK", DE: "Germany", CA: "Canada", BR: "Brazil", JP: "Japan", IL: "Israel", UA: "Ukraine", CN: "China", IN: "India" };
/** Where the "find markets" button of an empty board takes you. */
function boardNav(key: string): BoardNav {
  if (key === "SPORT:NBA") return { filter: "NBA" };
  if (key.startsWith("SPORT:")) return { filter: "SPORTS", sport: key.slice(6), league: "" };
  if (key === "SPORTS") return { filter: "SPORTS", sport: "ALL", league: "" };
  if (key === "ESPORTS") return { filter: "WORLD", wtag: "ESPORTS" };
  if (key.startsWith("POL:")) return { filter: "WORLD", wtag: "POLITICS", search: COUNTRY_WORD[key.slice(4)] ?? "" };
  if (key === "POLITICS") return { filter: "WORLD", wtag: "POLITICS", search: "" };
  if (key === "CRYPTO") return { filter: "WORLD", wtag: "CRYPTO" };
  if (key === "SOLANA") return { filter: "PULSE" };
  if (key === "TROLL") return { filter: "TROLL" };
  return { filter: "WORLD", wtag: "OTHER" };
}
const plain = (label: string) => label.replace(/^\S+\s/, "");

// ---------- tiny client for the player routes ----------
async function call<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `error ${r.status}`), { data: j });
  return j as T;
}
export const claimCoins = (wallet: string) =>
  call<{ ok: boolean; sol: number; usdc: number; note: string | null; nextAt: number }>("/api/claim", { wallet, handle: loadHandle() || undefined });
/** Count a trade toward the Volume board (the server checks it on-chain). Fire and forget. */
export type FeedBet = { pda: string; side: "yes" | "no"; sideLabel: string; q: string; odds: number; hunch?: number };
export const recordTrade = (wallet: string, sig: string, bet?: FeedBet) => { call("/api/record", { wallet, sig, handle: loadHandle() || undefined, bet }).catch(() => {}); };

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
const medal = (r: number) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `#${r}`);

export function LeaderboardPanel({ wallet, onClose, onClaim, signer, xacc, onXError, onGo }: { wallet: string; onClose: () => void; onClaim: () => void; signer: Signer; xacc: XAccount | null; onXError: (m: string) => void; onGo: (n: BoardNav) => void }) {
  const [tab, setTab] = useState<Tab>("points");
  const [board, setBoard] = useState("ALL");
  const [cb, setCb] = useState<CatBoard | null>(null);
  const [ctab, setCtab] = useState<"profit" | "volume">("profit");
  const [postUrl, setPostUrl] = useState("");
  const [boostMsg, setBoostMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [boosting, setBoosting] = useState(false);
  const [b, setB] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [handle, setHandle] = useState(loadHandle);
  const [saved, setSaved] = useState(false);

  const load = () => call<Board>(`/api/leaderboard?wallet=${wallet}`).then(setB).catch((e) => setErr(e.message));
  useEffect(() => { load(); const t = setInterval(load, 3_600_000); return () => clearInterval(t); }, [wallet]);
  useEffect(() => {
    let dead = false;
    const go = () => call<CatBoard>(`/api/boards?board=${encodeURIComponent(board)}&wallet=${wallet}`).then((x) => { if (!dead) setCb(x); }).catch(() => {});
    go(); const t = setInterval(go, 3_600_000); return () => { dead = true; clearInterval(t); };
  }, [board, wallet]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const saveName = async () => {
    const h = handle.replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 15);
    setHandle(h); saveHandle(h); sfx.chip();
    await call("/api/handle", { wallet, handle: h }).catch(() => {});
    setSaved(true); setTimeout(() => setSaved(false), 1500); load();
  };

  const submitPost = async () => {
    if (!postUrl.trim()) return;
    setBoosting(true); setBoostMsg(null); sfx.click();
    try {
      const r = await call<{ boost: number; posts: number }>("/api/boost", { wallet, url: postUrl.trim() });
      sfx.levelUp(); setBoostMsg({ ok: true, text: `Boost is now x${r.boost} on your points 🔥` }); setPostUrl(""); load();
    } catch (e: any) { sfx.error(); setBoostMsg({ ok: false, text: e.message }); }
    setBoosting(false);
  };
  const postText = encodeURIComponent("prediction markets want you to lose by not giving you enough data on what you're betting on.\n\nso i'm betting on HUNCH: stats, injuries, odds history and an AI brief next to every bet. on solana.");
  const myBoost = b?.me.points?.boost ?? 1;

  const rows = b ? b[tab] : [];
  const mine = b?.me[tab] ?? null;
  const val = (r: BoardRow) => (tab === "points" ? `${r.points.toLocaleString()} pts` : tab === "volume" ? money(r.volume) : money(r.profit));

  return (
    <div className="overlay right" onClick={onClose}>
      <aside className="bag board-panel" onClick={(e) => e.stopPropagation()} aria-label="Leaderboard">
        <div className="bag-head">
          <h2>🏆 Leaderboard</h2>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        {/* the prize, X link, name and boost all fold into one row so the board itself comes first */}
        <details className="lb-earn">
          <summary><span>💸 Count for the $1,000 · boost your points</span><small>{xacc ? `@${xacc.username} ✓` : "X not linked"} · x{myBoost}</small></summary>
          <div className="prize">
            <b>💸 $1,000 for the supporters</b>
            <p>If HUNCH wins the Solana hackathon, $1,000 of the prize gets shared between the people who backed it here. Play, climb the boards, put your X handle on your wallet.</p>
          </div>

          {xacc ? (
            <div className="lb-x ok">
              {xacc.avatar && <img src={xacc.avatar} alt="" width={30} height={30} />}
              <div><b>@{xacc.username} ✓</b><small>X linked · your points count toward the $1,000</small></div>
            </div>
          ) : (
            <div className="lb-x">
              <div><b>Connect X to count for the prize</b><small>Proves the handle is really yours. One X account per wallet.</small></div>
              <XButton signer={signer} x={null} onError={onXError} />
            </div>
          )}
          {!xacc && (
            <div className="lb-name">
              <span>@</span>
              <input placeholder="or just type a display name for now" value={handle} maxLength={16} onChange={(e) => setHandle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveName()} />
              <button className="btn small" onClick={saveName}>{saved ? "Saved ✓" : "Save"}</button>
            </div>
          )}

          <div className="boost-box">
            <div className="boost-top">
              <b>🔥 Post about HUNCH, multiply your points</b>
              <span className="boost-now">x{myBoost}</span>
            </div>
            <p>Every post that mentions HUNCH adds +0.5x to your points, up to x3 (one post per 12h). Save your handle above first.</p>
            <div className="boost-row">
              <a className="btn small" href={`https://x.com/intent/post?text=${postText}`} target="_blank" rel="noreferrer" onClick={() => sfx.click()}>✍️ Write a post</a>
              <input placeholder="paste your post link" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submitPost()} />
              <button className="btn small pink" disabled={boosting || !postUrl.trim()} onClick={submitPost}>{boosting ? "Checking…" : "Boost"}</button>
            </div>
            {boostMsg && <div className={boostMsg.ok ? "boost-ok" : "slip-err"}>{boostMsg.text}</div>}
          </div>
        </details>

        <div className="board-pick" role="tablist" aria-label="Pick a leaderboard">
          {(cb?.boards ?? [{ key: "ALL", label: "🏆 Overall", players: 0, prize: false }]).map((x) => (
            <button key={x.key} className={`subtag ${board === x.key ? "on" : ""}`} onClick={() => { sfx.chip(); setBoard(x.key); }}>
              {x.label}{x.prize && <span className="bp-prize" title="Has a season prize">🎁</span>}{x.players > 0 && <span className="n">{x.players}</span>}
            </button>
          ))}
        </div>

        {board === "ALL" && <SharpBoard wallet={wallet} />}
        {board === "ALL" ? <>
        <div className="pf-tabs">
          <button className={`subtag ${tab === "points" ? "on" : ""}`} onClick={() => { sfx.chip(); setTab("points"); }}>⭐ Points</button>
          <button className={`subtag ${tab === "volume" ? "on" : ""}`} onClick={() => { sfx.chip(); setTab("volume"); }}>📊 Volume</button>
          <button className={`subtag ${tab === "profit" ? "on" : ""}`} onClick={() => { sfx.chip(); setTab("profit"); }}>💰 Profit</button>
        </div>
        <p className="lb-help">{tab === "points" ? "Points = $1 traded is 1 point, times your post boost." : tab === "volume" ? "Every dollar traded: bets, sells and combo stakes, checked on-chain." : "What your wallet is worth now (coins + open tickets + open combos) minus every coin HUNCH gave you."}</p>

        {err && <div className="slip-err">{err}</div>}
        {!b && !err && <div className="rs-loading">Counting the board…</div>}
        {b && rows.length === 0 && (
          <div className="bag-empty"><div className="empty-face">🏁</div><p>Nobody on the board yet. Claim coins, place a bet, and you're #1.</p><button className="btn" onClick={onClaim}>🎁 Claim test coins</button></div>
        )}

        {mine && (
          <div className="lb-row me">
            <span className="lb-rank">{medal(mine.rank)}</span>
            <span className="lb-who">You{mine.handle ? ` · @${mine.handle}` : ""}</span>
            <span className={`lb-val ${tab === "profit" ? (mine.profit >= 0 ? "up" : "down") : ""}`}>{val(mine)}</span>
          </div>
        )}

        <ol className="lb-list">
          {rows.map((r) => (
            <li key={r.wallet} className={`lb-row ${r.wallet === wallet ? "mine" : ""} ${r.rank <= 3 ? "top" : ""}`}>
              <span className="lb-rank">{medal(r.rank)}</span>
              <span className="lb-who">
                {r.handle ? <a href={`https://x.com/${r.handle}`} target="_blank" rel="noreferrer">@{r.handle}{r.verified ? <span className="tick"> ✓</span> : <span className="unverified" title="Typed, not linked with X"> ?</span>}</a> : <a href={solscanAcct(r.wallet)} target="_blank" rel="noreferrer">{short(r.wallet)}</a>}
                <small>{r.trades} trade{r.trades === 1 ? "" : "s"}{r.boost > 1 ? ` · 🔥 x${r.boost}` : ""}</small>
              </span>
              <span className={`lb-val ${tab === "profit" ? (r.profit >= 0 ? "up" : "down") : ""}`}>{val(r)}</span>
            </li>
          ))}
        </ol>
        </> : (() => {
          const rows2 = cb && cb.board === board ? cb[ctab] : null;
          const mine2 = cb && cb.board === board ? cb.me[ctab] : null;
          const v2 = (r: CatRow) => (ctab === "volume" ? money(r.volume) : money(r.profit));
          return <>
            <div className="pf-tabs">
              <button className={`subtag ${ctab === "profit" ? "on" : ""}`} onClick={() => { sfx.chip(); setCtab("profit"); }}>💰 Profit</button>
              <button className={`subtag ${ctab === "volume" ? "on" : ""}`} onClick={() => { sfx.chip(); setCtab("volume"); }}>📊 Volume</button>
            </div>
            <p className="lb-help">{ctab === "profit" ? "Profit on finished bets in this category (settled or cashed out). Open bets count once they finish." : "Every dollar bet and sold in this category, checked on-chain."}</p>
            {!rows2 && <div className="rs-loading">Counting the board…</div>}
            {rows2 && rows2.length === 0 && (
              <div className="bag-empty"><div className="empty-face">🏁</div><p>Nobody on the {plain(cb!.label)} board yet. One bet here and you're #1.</p>
                <button className="btn" onClick={() => { sfx.click(); onGo(boardNav(board)); onClose(); }}>Find {plain(cb!.label)} markets</button></div>
            )}
            {mine2 && (
              <div className="lb-row me">
                <span className="lb-rank">{medal(mine2.rank)}</span>
                <span className="lb-who">You{mine2.handle ? ` · @${mine2.handle}` : ""}</span>
                <span className={`lb-val ${ctab === "profit" ? (mine2.profit >= 0 ? "up" : "down") : ""}`}>{v2(mine2)}</span>
              </div>
            )}
            <ol className="lb-list">
              {(rows2 ?? []).map((r) => (
                <li key={r.wallet} className={`lb-row ${r.wallet === wallet ? "mine" : ""} ${r.rank <= 3 ? "top" : ""}`}>
                  <span className="lb-rank">{medal(r.rank)}</span>
                  <span className="lb-who">
                    {r.handle ? <a href={`https://x.com/${r.handle}`} target="_blank" rel="noreferrer">@{r.handle}{r.verified ? <span className="tick"> ✓</span> : <span className="unverified" title="Typed, not linked with X"> ?</span>}</a> : <a href={solscanAcct(r.wallet)} target="_blank" rel="noreferrer">{short(r.wallet)}</a>}
                    <small>{r.settled} finished · {r.wins} won</small>
                  </span>
                  <span className={`lb-val ${ctab === "profit" ? (r.profit >= 0 ? "up" : "down") : ""}`}>{v2(r)}</span>
                </li>
              ))}
            </ol>
          </>;
        })()}
        {/* season prize sits under the board now: the board comes first */}
        {cb?.prize && cb.board === board && (
          <div className="season-prize"><span>🎁</span><div><b>Season 1 prize · {plain(cb.label)}</b><p>{cb.prize}</p></div></div>
        )}
        {b && <small className="rs-fine">{b.players} player{b.players === 1 ? "" : "s"} · updates every minute · devnet test coins</small>}
      </aside>
    </div>
  );
}
