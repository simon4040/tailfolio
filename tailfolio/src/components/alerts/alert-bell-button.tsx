"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bell } from "lucide-react";
import type { RadarToken } from "@/lib/types";
import { useAlerts } from "@/lib/use-alerts";
import { SetAlertDialog } from "@/components/alerts/set-alert-dialog";

/**
 * Small bell for any token card. Opens the alert sheet; filled amber when the token already has active alerts.
 * The sheet is rendered in a portal so card transforms and overflow never clip it.
 */
export function AlertBellButton({ token }: { token: RadarToken }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { activeCount } = useAlerts();
  const count = activeCount(token.mint);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count > 0 ? `${count} active alerts for ${token.symbol}. Add another` : `Set alert for ${token.symbol}`}
        className={`relative grid size-9 place-items-center rounded-full border transition active:scale-90 ${count > 0 ? "border-amber-300/30 bg-amber-300/10 text-amber-300" : "border-border text-muted hover:bg-border hover:text-fg"}`}
      >
        <Bell className={`size-4 ${count > 0 ? "fill-current" : ""}`} />
      </button>
      {mounted &&
        createPortal(
          // Stop clicks from bubbling through the portal into the card, which would open the token page.
          <div onClick={(e) => e.stopPropagation()}>
            <SetAlertDialog token={open ? token : null} onClose={() => setOpen(false)} />
          </div>,
          document.body,
        )}
    </>
  );
}
