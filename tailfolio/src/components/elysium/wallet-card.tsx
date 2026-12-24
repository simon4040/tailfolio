"use client";

import { useState } from "react";
import { AlertTriangle, Check, Eye, Loader2, LogOut, Wallet } from "lucide-react";
import { ELYSIUM_MAINNET } from "@/lib/elysium/chains";
import type { useEvmWallet } from "@/lib/elysium/use-evm-wallet";

type Wallet = ReturnType<typeof useEvmWallet>;

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function WalletCard({
  wallet,
  preview,
  onPreview,
}: {
  wallet: Wallet;
  preview: `0x${string}` | null;
  onPreview: (address: `0x${string}` | null) => void;
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);

  const submitPreview = (e: React.FormEvent) => {
    e.preventDefault();
    const value = draft.trim();
    if (!ADDRESS.test(value)) return setDraftError("Enter a valid 0x address.");
    setDraftError(null);
    onPreview(value as `0x${string}`);
    setDraft("");
  };

  // Connected
  if (wallet.address) {
    return (
      <section className="rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur sm:p-5" aria-label="Wallet">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-emerald-400/30 to-sky-400/30"><Wallet className="size-5" /></span>
            <div>
              <p className="font-mono text-sm">{short(wallet.address)}</p>
              <p className={`flex items-center gap-1 text-xs ${wallet.onElysium ? "text-emerald-300" : "text-amber-300"}`}>
                {wallet.onElysium ? <Check className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                {wallet.onElysium ? ELYSIUM_MAINNET.name : `Wrong network (chain ${wallet.chainId ?? "?"})`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!wallet.onElysium && (
              <button
                onClick={() => void wallet.switchToElysium()}
                disabled={wallet.busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-fg px-4 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-60"
              >
                {wallet.busy && <Loader2 className="size-4 animate-spin" />} Switch to Elysium
              </button>
            )}
            <button onClick={wallet.disconnect} aria-label="Disconnect wallet" className="grid size-11 place-items-center rounded-xl border border-border text-muted transition hover:bg-border hover:text-fg active:scale-95">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
        {wallet.error && <p className="mt-3 text-sm text-rose-300" role="alert">{wallet.error}</p>}
      </section>
    );
  }

  // Previewing a pasted address
  if (preview) {
    return (
      <section className="flex items-center justify-between gap-3 rounded-3xl border border-border bg-surface/80 p-3.5 backdrop-blur sm:p-4" aria-label="Preview address">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-sky-400/15"><Eye className="size-5 text-sky-300" /></span>
          <div className="min-w-0">
            <p className="truncate font-mono text-sm">{short(preview)}</p>
            <p className="truncate text-xs text-muted">Read-only preview, no signatures</p>
          </div>
        </div>
        <button onClick={() => onPreview(null)} className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-border px-3.5 text-sm transition hover:bg-border active:scale-95">Exit</button>
      </section>
    );
  }

  // Not connected
  return (
    <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Connect wallet">
      <h2 className="text-lg font-semibold">Connect to Elysium</h2>
      <p className="mt-1 text-sm text-muted">Use any EVM wallet. Tailfolio only reads balances and never asks to sign a transaction.</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {wallet.wallets.length > 1 ? (
          wallet.wallets.map((w) => (
            <button key={w.id} onClick={() => void wallet.connect(w)} disabled={wallet.busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-fg px-5 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {w.icon ? <img src={w.icon} alt="" className="size-5 rounded" /> : <Wallet className="size-4" />} {w.name}
            </button>
          ))
        ) : (
          <button onClick={() => void wallet.connect()} disabled={wallet.busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-fg px-6 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-60">
            {wallet.busy ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />} Connect wallet
          </button>
        )}
      </div>
      {wallet.error && <p className="mt-3 text-sm text-rose-300" role="alert">{wallet.error}</p>}

      <form onSubmit={submitPreview} className="mt-5 border-t border-border pt-4">
        <label htmlFor="elysium-preview" className="text-xs text-muted">No wallet handy? Preview any address</label>
        <div className="mt-2 flex gap-2">
          <input
            id="elysium-preview"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="0x…"
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-bg/60 px-3 text-sm outline-none transition focus:border-fg/40"
          />
          <button type="submit" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border px-4 text-sm transition hover:bg-border active:scale-95"><Eye className="size-4" /> Preview</button>
        </div>
        {draftError && <p className="mt-2 text-xs text-rose-300" role="alert">{draftError}</p>}
      </form>
    </section>
  );
}
