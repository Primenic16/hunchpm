import { IcX } from "./Icons";
import { useEffect, useState } from "react";
import bs58 from "bs58";
import { sfx } from "./sfx";
import type { Signer } from "./wallet";

export interface XAccount { username: string; name: string; avatar: string | null }

/** Must match server/xauth.cjs linkMessage() exactly. */
const linkMessage = (wallet: string, ts: number) => `HUNCH: link my X account to this wallet\nwallet: ${wallet}\ntime: ${ts}`;

export function useXAccount(wallet: string) {
  const [x, setX] = useState<XAccount | null>(null);
  const [enabled, setEnabled] = useState(false);
  const load = () => fetch(`/api/x/me?wallet=${wallet}`).then((r) => r.json()).then((j) => { setX(j.x); setEnabled(!!j.enabled); }).catch(() => {});
  useEffect(() => { load(); }, [wallet]);
  return { x, enabled, reload: load };
}

/** Sign with the wallet (proves it's yours), then hop to X to prove the account is yours. */
export async function startXLink(signer: Signer) {
  const wallet = signer.publicKey.toBase58(), ts = Date.now();
  const sig = await signer.signMessage(new TextEncoder().encode(linkMessage(wallet, ts)));
  const r = await fetch("/api/x/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet, ts, sig: bs58.encode(sig) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `error ${r.status}`);
  window.location.href = j.url;
}

export function XButton({ signer, x, onError, compact }: { signer: Signer; x: XAccount | null; onError: (msg: string) => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  if (x) {
    return (
      <a className="btn small ghost hb x-linked" href={`https://x.com/${x.username}`} target="_blank" rel="noreferrer" title={`Linked: @${x.username}`}>
        {x.avatar ? <img src={x.avatar} alt="" width={18} height={18} /> : <IcX />}<span className="hb-t">@{x.username}</span>
      </a>
    );
  }
  return (
    <button className="btn small hb x-connect" disabled={busy} onClick={async () => {
      sfx.click(); setBusy(true);
      try { await startXLink(signer); } catch (e: any) { sfx.error(); onError(String(e?.message ?? e)); setBusy(false); }
    }}>
      {busy ? "Opening X…" : <><IcX /><span className="hb-t">{compact ? "Link X" : "Connect X"}</span></>}
    </button>
  );
}
