"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, LogOut, Wallet } from "lucide-react";
import { ELYSIUM_MAINNET } from "@/lib/elysium/chains";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";
import { toast } from "@/lib/toast";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** Header button for the Elysium side: connect an EVM wallet, see the network, switch or disconnect. */
export function EvmWalletButton() {
  const w = useEvmWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const onClick = () => {
    if (w.address) return setOpen((o) => !o);
    if (w.wallets.length === 1) return void w.connect();
    setOpen((o) => !o); // none found (shows a hint) or several (lets you pick)
  };

  const copy = async () => {
    if (!w.address) return;
    try {
      await navigator.clipboard.writeText(w.address);
      setCopied(true);
      toast("Address copied", { tone: "success" });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div ref={box} className="relative">
      {w.address ? (
        <button type="button" onClick={onClick} aria-expanded={open} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface/60 px-3 text-sm transition hover:bg-border active:scale-95">
          <span className={`size-2 rounded-full ${w.onElysium ? "bg-emerald-400" : "bg-amber-300"}`} aria-hidden />
          <span className="tabular-nums">{short(w.address)}</span>
          <ChevronDown className={`size-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      ) : (
        <button type="button" onClick={onClick} disabled={w.busy} aria-expanded={open} className="inline-flex h-10 items-center gap-2 rounded-xl bg-fg px-4 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-60">
          <Wallet className="size-4" aria-hidden /> {w.busy ? "Connecting…" : "Connect wallet"}
        </button>
      )}

      {open && (
        <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-border bg-surface p-3 shadow-2xl">
          {w.address ? (
            <>
              <p className="px-1 text-xs text-muted">Connected</p>
              <div className="mt-1 flex items-center justify-between gap-2 px-1">
                <p className="truncate font-mono text-sm">{short(w.address)}</p>
                <button type="button" onClick={copy} aria-label="Copy address" className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-border hover:text-fg">
                  {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
                </button>
              </div>
              <p className={`mt-2 rounded-xl px-3 py-2 text-xs ${w.onElysium ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-300/10 text-amber-200"}`}>
                {w.onElysium ? `On ${ELYSIUM_MAINNET.name} mainnet` : "Your wallet is on another network."}
              </p>
              {!w.onElysium && (
                <button type="button" onClick={() => void w.switchToElysium()} disabled={w.busy} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-fg px-3 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-60">
                  {w.busy ? "Waiting for wallet…" : "Switch to Elysium"}
                </button>
              )}
              {w.error && <p className="mt-2 px-1 text-xs text-rose-300">{w.error}</p>}
              <button type="button" onClick={() => { w.disconnect(); setOpen(false); }} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm text-muted transition hover:text-fg active:scale-95">
                <LogOut className="size-4" /> Disconnect
              </button>
            </>
          ) : w.wallets.length === 0 ? (
            <p className="px-1 py-2 text-sm text-muted">No browser wallet found. Install MetaMask or Rabby, or paste an address on the Portfolio tab to preview it.</p>
          ) : (
            <>
              <p className="px-1 text-xs text-muted">Choose a wallet</p>
              <ul className="mt-1">
                {w.wallets.map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => { void w.connect(x); setOpen(false); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-sm transition hover:bg-border active:scale-[0.99]">
                      {x.icon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={x.icon} alt="" width={28} height={28} className="size-7 rounded-lg" />
                      ) : (
                        <Wallet className="size-5 text-muted" />
                      )}
                      {x.name}
                    </button>
                  </li>
                ))}
              </ul>
              {w.error && <p className="mt-2 px-1 text-xs text-rose-300">{w.error}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
