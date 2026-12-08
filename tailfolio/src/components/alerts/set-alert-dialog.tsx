"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, X } from "lucide-react";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";
import { notificationsSupported, requestNotifications } from "@/lib/notify";
import type { PriceAlert, RadarToken } from "@/lib/types";
import { toast } from "@/lib/toast";
import { addAlert } from "@/lib/use-alerts";
import { TokenLogo } from "@/components/tokens/token-card";

type Kind = PriceAlert["condition"];

const KINDS: { id: Kind; label: string }[] = [
  { id: "above", label: "Price above" },
  { id: "below", label: "Price below" },
  { id: "liquidity_below", label: "Liquidity below" },
];
const PRICE_NUDGES = [-25, -10, -5, 5, 10, 25];
const LIQ_NUDGES = [-25, -50, -75];
const MOVES = [5, 10, 25];

/** Rounds to 4 significant digits so prefilled targets stay tidy for tiny prices. */
const tidy = (n: number) => Number(n.toPrecision(4));

export function SetAlertDialog({ token, onClose }: { token: RadarToken | null; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>("above");
  const [value, setValue] = useState("");

  const hasLiquidity = !!token && token.liquidityUsd > 0;
  const isLiq = kind === "liquidity_below";
  const current = token ? (isLiq ? token.liquidityUsd : token.priceUsd) : 0;

  useEffect(() => {
    if (token) {
      setKind("above");
      setValue(String(tidy(token.priceUsd * 1.1)));
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [token, onClose]);

  const target = Number(value);
  const valid = Number.isFinite(target) && target > 0;
  const wrongSide = token && valid && (kind === "above" ? target <= current : target >= current);

  const pick = (k: Kind) => {
    if (!token) return;
    setKind(k);
    setValue(String(tidy(k === "liquidity_below" ? token.liquidityUsd * 0.5 : token.priceUsd * (k === "above" ? 1.1 : 0.9))));
  };

  const nudge = (pct: number) => {
    if (!token) return;
    setValue(String(tidy(current * (1 + pct / 100))));
    if (!isLiq) setKind(pct >= 0 ? "above" : "below");
  };

  /** Ask for permission in the same tap that creates the alert, once, so people know why. */
  const askPermission = async () => {
    if (!notificationsSupported() || Notification.permission !== "default") return Notification.permission;
    return requestNotifications();
  };
  const outcome = (perm: NotificationPermission | "unsupported") =>
    perm === "granted" ? "We'll notify you." : perm === "denied" ? "Notifications are blocked, so check the bell." : "Check the bell for updates.";

  const save = async () => {
    if (!token || !valid) return;
    addAlert(token, kind, target);
    const perm = await askPermission();
    const what = isLiq ? `liquidity below ${formatCompactUsd(target)}` : `${kind} ${formatTokenPrice(target)}`;
    toast(`Alert set: ${token.symbol} ${what}. ${outcome(perm)}`, { action: { label: "Manage", href: "/watchlist" }, durationMs: 5500 });
    onClose();
  };

  /** One tap for both directions: tell me when it moves X% either way from now. */
  const both = async (pct: number) => {
    if (!token) return;
    addAlert(token, "above", tidy(token.priceUsd * (1 + pct / 100)));
    addAlert(token, "below", tidy(token.priceUsd * (1 - pct / 100)));
    const perm = await askPermission();
    toast(`Alerts set: ${token.symbol} ±${pct}%. ${outcome(perm)}`, { action: { label: "Manage", href: "/watchlist" }, durationMs: 5500 });
    onClose();
  };

  return (
    <AnimatePresence>
      {token && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] grid place-items-end overflow-y-auto bg-black/60 backdrop-blur-sm sm:place-items-center sm:p-4" onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label={`Set alert for ${token.symbol}`}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: "spring", damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-3xl"
          >
            <div className="flex items-center gap-3">
              <TokenLogo src={token.logo} symbol={token.symbol} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-tight">Alert for {token.symbol}</p>
                <p className="text-xs text-muted tabular-nums">
                  Now {formatTokenPrice(token.priceUsd)}
                  {hasLiquidity ? ` · ${formatCompactUsd(token.liquidityUsd)} liquidity` : ""}
                </p>
              </div>
              <button onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><X className="size-4" /></button>
            </div>

            {/* Quick: notify me when it moves X% either way */}
            <div className="mt-5">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted">Quick: tell me if it moves</p>
              <div className="grid grid-cols-3 gap-2">
                {MOVES.map((m) => (
                  <button key={m} onClick={() => void both(m)} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-border text-sm font-medium tabular-nums transition hover:bg-border active:scale-95">
                    ±{m}%
                  </button>
                ))}
              </div>
            </div>

            <p className="mb-2 mt-5 text-[11px] font-medium uppercase tracking-wider text-muted">Or set your own</p>
            <div className="grid grid-cols-3 rounded-xl border border-border p-0.5 text-[13px]" role="tablist" aria-label="Alert type">
              {KINDS.map((k) => {
                const disabled = k.id === "liquidity_below" && !hasLiquidity;
                return (
                  <button
                    key={k.id}
                    role="tab"
                    aria-selected={kind === k.id}
                    disabled={disabled}
                    onClick={() => pick(k.id)}
                    className={`min-h-10 rounded-[10px] px-1 transition-colors disabled:opacity-30 ${kind === k.id ? "bg-border text-fg" : "text-muted"}`}
                  >
                    {k.label}
                  </button>
                );
              })}
            </div>

            <label className="mt-3 flex h-12 items-center gap-2 rounded-xl border border-border px-4 focus-within:border-fg/30">
              <span className="text-muted">$</span>
              <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" aria-label={isLiq ? "Liquidity threshold in USD" : "Target price in USD"} className="w-full bg-transparent text-lg tabular-nums outline-none" />
            </label>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(isLiq ? LIQ_NUDGES : PRICE_NUDGES).map((n) => (
                <button key={n} onClick={() => nudge(n)} className="min-h-9 rounded-lg border border-border px-3 text-xs text-muted tabular-nums hover:bg-border hover:text-fg">
                  {n > 0 ? "+" : "−"}{Math.abs(n)}%
                </button>
              ))}
            </div>

            {isLiq && <p className="mt-3 text-xs text-muted">Liquidity is how much money sits in the trading pool. If it drops, selling gets harder, which is often the first sign of trouble.</p>}
            {wrongSide && <p className="mt-3 text-xs text-amber-300">This target is already {kind === "above" ? "below" : "above"} the current {isLiq ? "liquidity" : "price"}, so the alert would fire immediately.</p>}

            <button onClick={() => void save()} disabled={!valid} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-fg text-sm font-medium text-bg transition active:scale-[0.98] disabled:opacity-30">
              <Bell className="size-4" /> Create alert
            </button>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <BellRing className="mt-0.5 size-3 shrink-0" />
              Checked every minute while Tailfolio is open. You get a notification on this device if you allow it, and it always appears in the bell at the top.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
