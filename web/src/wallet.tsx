// One signer for the whole app: either the player's own wallet (Phantom, Solflare, Backpack… via Wallet Standard)
// or the built-in test wallet that lives in this browser. Everything else only talks to `Signer`.
import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import type { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { ed25519 } from "@noble/curves/ed25519";
import { DEVNET_RPC, RPC_CONFIG } from "./solana";

export interface Signer {
  kind: "burner" | "external";
  label: string;              // "Test wallet", "Phantom"…
  icon?: string;
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
  signMessage(msg: Uint8Array): Promise<Uint8Array>;
}

export function burnerSigner(kp: Keypair): Signer {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if ("version" in tx) (tx as VersionedTransaction).sign([kp]); else (tx as Transaction).partialSign(kp);
    return tx;
  };
  return {
    kind: "burner", label: "Test wallet", publicKey: kp.publicKey,
    signTransaction: async (tx) => sign(tx),
    signAllTransactions: async (txs) => txs.map(sign),
    signMessage: async (msg) => ed25519.sign(msg, kp.secretKey.slice(0, 32)),
  };
}

export function WalletProviders({ children }: { children: ReactNode }) {
  // empty list = every installed Wallet Standard wallet shows up on its own (Phantom, Solflare, Backpack…)
  return (
    <ConnectionProvider endpoint={DEVNET_RPC} config={RPC_CONFIG}>
      <WalletProvider wallets={[]} autoConnect>{children}</WalletProvider>
    </ConnectionProvider>
  );
}

/** The connected wallet as a Signer, or null when none is connected (the app then uses the test wallet). */
export function useExternalSigner(): Signer | null {
  const w = useWallet();
  return useMemo(() => {
    if (!w.connected || !w.publicKey || !w.signTransaction || !w.signAllTransactions) return null;
    return {
      kind: "external", label: w.wallet?.adapter.name ?? "Wallet", icon: w.wallet?.adapter.icon,
      publicKey: w.publicKey,
      signTransaction: w.signTransaction as Signer["signTransaction"],
      signAllTransactions: w.signAllTransactions as Signer["signAllTransactions"],
      signMessage: async (msg) => {
        if (!w.signMessage) throw new Error(`${w.wallet?.adapter.name ?? "This wallet"} can't sign messages`);
        return w.signMessage(msg);
      },
    } satisfies Signer;
  }, [w.connected, w.publicKey, w.wallet, w.signTransaction, w.signAllTransactions, w.signMessage]);
}

export { useWallet };
