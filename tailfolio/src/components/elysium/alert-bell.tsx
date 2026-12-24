"use client";

import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { useElysiumAlerts, type AlertTarget } from "@/lib/elysium/alerts";
import { AlertSheet } from "./alert-sheet";

/** Bell on a token card or row. Amber when the token already has an active alert. */
export function AlertBell({ token, className = "" }: { token: AlertTarget; className?: string }) {
  const [open, setOpen] = useState(false);
  const { activeCount } = useElysiumAlerts();
  const count = activeCount(token.address);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={count > 0 ? `${count} active alert${count === 1 ? "" : "s"} for ${token.symbol}, add another` : `Set an alert for ${token.symbol}`}
        className={`relative grid size-10 shrink-0 place-items-center rounded-full border border-border transition hover:bg-border active:scale-95 ${count > 0 ? "text-amber-300" : "text-muted hover:text-fg"} ${className}`}
      >
        {count > 0 ? <BellRing className="size-4" /> : <Bell className="size-4" />}
      </button>
      <AlertSheet token={open ? token : null} onClose={() => setOpen(false)} />
    </>
  );
}
