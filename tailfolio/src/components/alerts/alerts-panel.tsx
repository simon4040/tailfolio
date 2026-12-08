"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, Trash2 } from "lucide-react";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";
import { alertRule } from "@/lib/alert-text";
import { removeAlert, useAlerts } from "@/lib/use-alerts";
import { TokenLogo } from "@/components/tokens/token-card";

export function AlertsPanel() {
  const { alerts } = useAlerts();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");

  useEffect(() => {
    if (typeof Notification !== "undefined") setPermission(Notification.permission);
  }, []);

  if (alerts.length === 0) return null;

  return (
    <section className="rounded-3xl border border-border bg-surface/80 backdrop-blur">
      <div className="flex items-center justify-between gap-3 border-b border-border p-4">
        <h2 className="flex items-center gap-2 font-medium"><BellRing className="size-4 text-amber-300" /> Price alerts <span className="text-muted">{alerts.length}</span></h2>
        {permission === "default" && (
          <button onClick={() => void Notification.requestPermission().then(setPermission)} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-border">
            Enable notifications
          </button>
        )}
      </div>
      <ul className="divide-y divide-border">
        {alerts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3">
            <TokenLogo src={a.logo} symbol={a.symbol} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{a.symbol} <span className="font-normal text-muted">{alertRule(a)}</span></p>
              <p className="text-xs text-muted">
                {a.triggeredAt ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400"><Check className="size-3" /> Triggered at {a.condition === "liquidity_below" ? formatCompactUsd(a.triggeredPrice ?? a.target) : formatTokenPrice(a.triggeredPrice ?? a.target)}</span>
                ) : (
                  "Watching · checked every minute while Tailfolio is open"
                )}
              </p>
            </div>
            <button onClick={() => removeAlert(a.id)} aria-label={`Delete ${a.symbol} alert`} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border hover:text-rose-400"><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
