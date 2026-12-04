import { useEffect, useRef, useState } from "react";
import type { Signer } from "./wallet";
import { sfx } from "./sfx";
import { solscanTx } from "./solana";
import { type ComboLeg, type ComboQuote, type ComboTicket, estMult, quoteCombo, placeCombo, MAX_LEGS } from "./comboApi";

const fmt = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (p: number) => `${Math.round(p * 100)}%`;
const CHIPS = [1, 5, 10, 25];

/** Floating pill: shows how many picks are in the combo and the multiplier so far. */
export function ComboBar({ legs, onOpen, onClear }: { legs: ComboLeg[]; onOpen: () => void; onClear: () => void }) {
  if (!legs.length) return null;
  const ready = legs.length >= 2;
  return (
    <div className="combo-bar" role="region" aria-label="Combo">
      <button className="combo-pill" onClick={() => { sfx.click(); onOpen(); }}>
        <span className="combo-count">{legs.length}</span>
        <span className="combo-txt">
          <b>COMBO</b>
          <small>{ready ? `x${fmt(estMult(legs), 2)} if all hit` : "add 1 more pick"}</small>
        </span>
        <span className="combo-go">{ready ? "Open ›" : "View ›"}</span>
      </button>
      <button className="combo-clear" aria-label="Clear combo" onClick={() => { sfx.click(); onClear(); }}>✕</button>
    </div>
  );
}

export function ComboSlip({ legs, kp, bal, gasLow, onTopUp, onRemove, onClose, onPlaced, onShare, onPortfolio }: {
  legs: ComboLeg[]; kp: Signer; bal: { sol: number; usdc: number } | null; gasLow: boolean; onTopUp: () => void;
  onRemove: (key: string) => void; onClose: () => void; onPlaced: (t: ComboTicket) => void;
  onShare: (t: ComboTicket) => void; onPortfolio: () => void;
}) {
  const [amt, setAmt] = useState(5);
  const [qt, setQt] = useState<ComboQuote | null>(null);
  const [qErr, setQErr] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [ticket, setTicket] = useState<ComboTicket | null>(null);
  const qReq = useRef(0);
  const legsKey = legs.map((l) => l.key + l.side).join("|");

  // ask the server for the real odds whenever the picks change
  useEffect(() => {
    if (ticket) return;
    setQt(null); setQErr(null);
    if (legs.length < 2) return;
    const n = ++qReq.current;
    quoteCombo(legs).then((q) => { if (n === qReq.current) setQt(q); }).catch((e) => { if (n === qReq.current) setQErr(String(e.message ?? e)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legsKey]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const shown = ticket ? ticket.legs : legs.map((l) => ({ ...l, price: qt?.legs.find((x) => x.key === l.key)?.price ?? l.price }));
  const mult = ticket?.mult ?? qt?.mult ?? estMult(legs);
  const payout = ticket?.payout ?? amt * mult;
  const tooMuch = bal !== null && amt > bal.usdc;
  const overCap = !!qt && amt > qt.maxStake;
  const canPlace = legs.length >= 2 && !!qt && amt >= 1 && !tooMuch && !overCap && state !== "sending";

  const place = async () => {
    if (!qt || !canPlace) return;
    sfx.charge(); setState("sending"); setErr(null);
    try {
      const t = await placeCombo(kp, qt, amt);
      setTicket(t); setState("done"); sfx.stamp(); setTimeout(sfx.coin, 250);
      onPlaced(t);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      setErr(/insufficient|0x1\b|lamports/i.test(msg) ? "Not enough gas (test SOL) for the fee. Hit Top up." : /expired/i.test(msg) ? "Odds moved. Tap lock in again." : msg.split("\n")[0].slice(0, 140));
      setState("error"); sfx.error();
      if (/expired/i.test(msg)) quoteCombo(legs).then(setQt).catch(() => {});
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className={`slip combo ${state}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Combo slip">
        <div className="slip-head">
          <span className="slip-title">🔗 COMBO TICKET</span>
          <span className="slip-serial">{shown.length} picks</span>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <ol className="combo-legs">
          {shown.map((l, i) => {
            const res = "result" in l ? (l as any).result as string | null : null;
            return (
              <li key={l.key} className={`combo-leg ${l.side} ${res ?? ""}`}>
                <span className="leg-n">{i + 1}</span>
                <div className="leg-body">
                  <div className="leg-pick"><span className={`tag ${l.side}`}>{l.sideLabel}</span><b>{pct(l.price)}</b></div>
                  <div className="leg-q">{l.q}</div>
                </div>
                {!ticket && state !== "sending" && <button className="leg-x" aria-label={`Remove ${l.sideLabel}`} onClick={() => { sfx.click(); onRemove(l.key); }}>✕</button>}
              </li>
            );
          })}
        </ol>

        {legs.length < 2 && !ticket && <div className="first">Add {2 - legs.length} more pick{legs.length === 1 ? "" : "s"} from any game to build a combo. Open a market and hit <b>➕ Add to combo</b>.</div>}
        {legs.length >= MAX_LEGS && !ticket && <div className="first">That's the max: {MAX_LEGS} picks.</div>}
        {qErr && !ticket && <div className="slip-err">{qErr}</div>}

        {legs.length >= 2 && (
          <>
            <div className="combo-mult">
              <span>MULTIPLIER</span>
              <b className={qt || ticket ? "" : "est"}>x{fmt(mult, 2)}</b>
            </div>

            {!ticket && (
              <div className="stake">
                <div className="stake-row">
                  <span className="lbl">STAKE</span>
                  <div className="amt">
                    <span>$</span>
                    <input type="number" min={1} value={amt} disabled={state === "sending"}
                      onChange={(e) => setAmt(Math.max(0, Math.min(100000, Number(e.target.value) || 0)))} />
                  </div>
                </div>
                <div className="chips">
                  {CHIPS.map((c) => <button key={c} className={`chip ${amt === c ? "on" : ""}`} disabled={state === "sending"} onClick={() => { sfx.chip(); setAmt(c); }}>${c}</button>)}
                  {qt && <button className="chip max" disabled={state === "sending"} onClick={() => { sfx.chip(); setAmt(Math.max(1, Math.floor(Math.min(qt.maxStake, bal?.usdc ?? qt.maxStake)))); }}>MAX</button>}
                </div>
              </div>
            )}

            <div className="perf" />
            <dl className="readout">
              <div><dt>Stake</dt><dd>${fmt(ticket?.stake ?? amt, 2)}</dd></div>
              <div className="loot"><dt>If every pick hits 🏆</dt><dd>${fmt(payout, 2)}</dd></div>
              <div><dt>Chance all hit</dt><dd>{pct(shown.reduce((a, l) => a * l.price, 1))}</dd></div>
              <div><dt>House limit</dt><dd>{qt ? `$${fmt(qt.maxStake, 2)} stake` : "…"}</dd></div>
            </dl>
            <div className="slip-ref">🤖 One miss and the ticket is dead · robot ref grades every pick · house pays winners automatically · 5% house edge</div>
          </>
        )}

        {state === "done" && ticket ? (
          <div className="printed">
            <div className="stamp">COMBO LOCKED!</div>
            <p>{ticket.legs.length} picks · paid ${fmt(ticket.stake, 2)} to the house · wins ${fmt(ticket.payout, 2)}</p>
            <button className="btn huge combo-go-btn" onClick={() => onShare(ticket)}>📸 Share your combo</button>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost" onClick={onPortfolio}>Portfolio</button>
              <a className="btn ghost" href={solscanTx(ticket.id)} target="_blank" rel="noreferrer" onClick={() => sfx.click()}>On-chain ↗</a>
              <button className="btn ghost" onClick={onClose}>Back</button>
            </div>
          </div>
        ) : legs.length >= 2 && (
          <>
            {err && <div className="slip-err">{err}</div>}
            {gasLow ? (
              <button className="btn warn huge" onClick={onTopUp}>⛽ Need gas first: Top up</button>
            ) : (
              <button className="btn huge combo-go-btn" disabled={!canPlace} onClick={place}>
                {state === "sending" ? "Locking combo…" : !qt ? (qErr ? "Fix the picks above" : "Getting odds…") : tooMuch ? "Not enough coins" : overCap ? `Max stake $${fmt(qt.maxStake, 2)}` : amt < 1 ? "Min $1" : `LOCK COMBO · $${fmt(amt, 0)} → $${fmt(payout, 0)}`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
