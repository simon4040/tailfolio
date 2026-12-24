"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, X } from "lucide-react";
import { addElysiumAlert, type AlertTarget, type ElysiumAlert } from "@/lib/elysium/alerts";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";
import { requestNotifications } from "@/lib/notify";
import { toast } from "@/lib/toast";

type Kind = ElysiumAlert["condition"];
const MOVES = [5, 10, 25];

/** Sheet for setting an alert on an Elysium or HyperEVM token. Rendered in a portal so it is never clipped by a card. */
export function AlertSheet({ token, onClose }: { token: AlertTarget | null; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>("above");
  const [value, setValue] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const liq = token?.liquidityUsd ?? 0;
  const price = token?.priceUsd ?? 0;
  useEffect(() => {
    if (!token) return;
    setKind("above");
    setValue(price > 0 ? String(+(price * 1.1).toPrecision(4)) : "");
  }, [token, price]);
  useEffect(() => {
    if (!token) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [token, onClose]);

  const pick = (k: Kind) => {
    setKind(k);
    if (k === "liquidity_below") setValue(liq > 0 ? String(Math.round(liq * 0.5)) : "");
    else setValue(price > 0 ? String(+(price * (k === "above" ? 1.1 : 0.9)).toPrecision(4)) : "");
  };

  const finish = async (message: string) => {
    const perm = await requestNotifications();
    toast(`${message} ${perm === "granted" ? "We'll notify you." : perm === "denied" ? "Notifications are blocked, so check the bell." : "Check the bell for updates."}`);
    onClose();
  };

  const saveMove = (pct: number) => {
    if (!token || price <= 0) return;
    addElysiumAlert(token, "above", price * (1 + pct / 100));
    addElysiumAlert(token, "below", price * (1 - pct / 100));
    void finish(`Alerts set: ${token.symbol} ±${pct}%.`);
  };

  const target = Number(value);
  const valid = Number.isFinite(target) && target > 0 && (kind !== "liquidity_below" || liq > 0);
  const save = () => {
    if (!token || !valid) return;
    addElysiumAlert(token, kind, target);
    void finish(`Alert set for ${token.symbol}.`);
  };

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {token && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-label={`Set an alert for ${token.symbol}`}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-semibold"><BellRing className="size-4 text-amber-300" /> Alert for {token.symbol}</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Now {price > 0 ? formatTokenPrice(price) : "N/A"}
                  {liq > 0 ? ` · liquidity ${formatCompactUsd(liq)}` : ""}
                </p>
              </div>
              <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><X className="size-4" /></button>
            </div>

            {price > 0 && (
              <div className="mt-4">
                <p className="text-xs text-muted">Quick: tell me if it moves</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {MOVES.map((m) => (
                    <button key={m} onClick={() => saveMove(m)} className="min-h-11 rounded-xl border border-border text-sm transition hover:bg-border active:scale-95">±{m}%</button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-border p-1 text-xs">
              {([["above", "Price above"], ["below", "Price below"], ["liquidity_below", "Liquidity below"]] as const).map(([k, label]) => (
                <button
                  key={k}
                  disabled={k === "liquidity_below" && liq <= 0}
                  onClick={() => pick(k)}
                  className={`min-h-10 rounded-lg px-1 transition disabled:opacity-40 ${kind === k ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="mt-3 block text-xs text-muted">
              {kind === "liquidity_below" ? "Liquidity (USD)" : "Price (USD)"}
              <input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                inputMode="decimal"
                className="mt-1 h-11 w-full rounded-xl border border-border bg-bg/60 px-3 text-sm text-fg outline-none focus:border-fg/40"
              />
            </label>
            <button disabled={!valid} onClick={save} className="share-cta mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl text-sm disabled:opacity-50">
              Set alert
            </button>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">Alerts are checked every minute while the Elysium page is open. Prices come from CoinGecko.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
