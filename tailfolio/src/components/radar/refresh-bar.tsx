"use client";

import { useEffect, useRef, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { formatClock } from "@/lib/format";

const REFRESH_MS = 60_000;
const noopSubscribe = () => () => {};

/**
 * Shows when the feed was last fetched and refreshes it every 60s while the tab is visible
 * (server data is re-requested, filters and sorting stay as they are).
 */
export function RefreshBar({ updatedAt, extra }: { updatedAt: number; extra?: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Times are formatted in the viewer's timezone, so only render them on the client.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const last = useRef(updatedAt);

  useEffect(() => {
    last.current = updatedAt;
  }, [updatedAt]);

  useEffect(() => {
    const refresh = () => startTransition(() => router.refresh());
    const tick = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= REFRESH_MS) refresh();
    };
    const id = setInterval(tick, 5_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);

  return (
    <div className="flex items-center justify-between gap-3 text-xs text-muted">
      <span className="tabular-nums">
        {mounted ? (
          <>
            Updated {formatClock(updatedAt)}
            <span className="hidden sm:inline"> · refreshes every 60s</span>
          </>
        ) : (
          "\u00A0"
        )}
      </span>
      <div className="flex items-center gap-1">
        {extra}
        <button
          type="button"
          onClick={() => startTransition(() => router.refresh())}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 transition hover:bg-border hover:text-fg active:scale-95"
        >
          <RefreshCw className={`size-3.5 ${pending ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
    </div>
  );
}
