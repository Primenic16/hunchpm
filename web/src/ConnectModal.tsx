import { useEffect } from "react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { sfx } from "./sfx";
import { useWallet } from "./wallet";

/** Pick a wallet: any installed Solana wallet, or keep playing with the built-in test wallet. */
export function ConnectModal({ onClose, onBurner }: { onClose: () => void; onBurner: () => void }) {
  const { wallets, select, connect, wallet, connecting, connected } = useWallet();
  const installed = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);

  // select() then connect() once the adapter is set
  useEffect(() => { if (wallet && !connected && !connecting) connect().catch(() => {}); }, [wallet]);
  useEffect(() => { if (connected) onClose(); }, [connected]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="connect" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Connect a wallet">
        <div className="bag-head"><h2>Connect a wallet</h2><button className="x" aria-label="Close" onClick={onClose}>✕</button></div>

        {installed.length > 0 ? (
          <div className="wallet-list">
            {installed.map((w) => (
              <button key={w.adapter.name} className="wallet-opt" disabled={connecting} onClick={() => { sfx.click(); select(w.adapter.name); }}>
                <img src={w.adapter.icon} alt="" width={30} height={30} />
                <span>{w.adapter.name}</span>
                <small>{connecting && wallet?.adapter.name === w.adapter.name ? "Connecting…" : "Detected"}</small>
              </button>
            ))}
          </div>
        ) : (
          <div className="no-wallet">
            <p>No Solana wallet found in this browser.</p>
            <div className="row">
              <a className="btn small" href="https://phantom.com/download" target="_blank" rel="noreferrer">Get Phantom</a>
              <a className="btn small ghost" href="https://solflare.com/download" target="_blank" rel="noreferrer">Get Solflare</a>
              <a className="btn small ghost" href="https://backpack.app/downloads" target="_blank" rel="noreferrer">Get Backpack</a>
            </div>
          </div>
        )}

        <div className="devnet-note">
          <b>⚠️ Switch your wallet to devnet first</b>
          <p>HUNCH runs on Solana devnet with free test coins. In Phantom: Settings → Developer Settings → Testnet Mode → Solana Devnet. Solflare / Backpack: pick Devnet in the network menu.</p>
        </div>

        <button className="wallet-opt burner" onClick={() => { sfx.click(); onBurner(); }}>
          <span className="burner-ico">🎮</span>
          <span>Use the built-in test wallet</span>
          <small>No install · lives in this browser</small>
        </button>
      </div>
    </div>
  );
}
